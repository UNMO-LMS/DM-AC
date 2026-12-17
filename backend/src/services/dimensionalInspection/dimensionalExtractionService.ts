import fs from "fs";
import path from "path";
import { In } from "typeorm";
import { AppDataSource } from "../../config/data-source";
import { JobDimensionalPlan } from "../../entity/JobDimensionalPlan";
import { JobDimensionalPlanVersion } from "../../entity/JobDimensionalPlanVersion";
import { JobDimensionalPlanRow } from "../../entity/JobDimensionalPlanRow";
import { JobDimensionalExtractionRun } from "../../entity/JobDimensionalExtractionRun";
import { rasterizePdfPage, readPdfPageRasterMeta, type PdfPageRasterMeta } from "../../shared/pdf";
import {
  assertResolvedPathWithinUploadRoots,
  resolveUploadOnDisk,
} from "../../utils/uploadsPath";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";
import { resolveJobDrawingAttachment } from "./dimensionalDrawingResolution";
import {
  extractDimensionalProposalsFromPdf,
  type DimensionalHeaderProposal,
  type DimensionalRowProposal,
} from "./dimensionalExtractionEngine";
import { persistVersionRows } from "./balloonRowPersist";
import {
  ensureBalloonCircleOnMeta,
  nudgeOverlappingGeneratedCircles,
} from "./balloonPlacement";
import {
  persistRowsWithAssignedRefs,
  persistRowsWithContiguousRefs,
} from "./dimensionalInspectionPlanService";
import {
  planBalloonAwareRowRefs,
  proposalsHaveVectorBalloonLinks,
} from "./extraction/balloonRefAssignment";

export const EXTRACTION_MAX_CONCURRENCY = Math.max(
  1,
  Number(process.env.DIMENSIONAL_EXTRACTION_CONCURRENCY) || 2
);

export const EXTRACTION_TIMEOUT_MS = Math.max(
  5000,
  Number(process.env.DIMENSIONAL_EXTRACTION_TIMEOUT_MS) || 60_000
);

let activeCount = 0;
const waitQueue: Array<() => void> = [];

function acquireSlot(): Promise<void> {
  if (activeCount < EXTRACTION_MAX_CONCURRENCY) {
    activeCount++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waitQueue.push(() => {
      activeCount++;
      resolve();
    });
  });
}

function releaseSlot(): void {
  activeCount = Math.max(0, activeCount - 1);
  const next = waitQueue.shift();
  if (next) next();
}

export function isExtractionRunStale(
  run: { status: string; startedAt: Date | null; createdAt: Date },
  nowMs: number,
  timeoutMs = EXTRACTION_TIMEOUT_MS
): boolean {
  if (run.status !== "pending" && run.status !== "running") return false;
  const anchor = run.startedAt ?? run.createdAt;
  return nowMs - anchor.getTime() > timeoutMs;
}

function extractionRunDurationMs(run: {
  startedAt: Date | null;
  createdAt: Date;
  completedAt: Date | null;
}): number {
  const startMs = (run.startedAt ?? run.createdAt).getTime();
  const endMs = (run.completedAt ?? new Date()).getTime();
  return Math.max(0, endMs - startMs);
}

/**
 * Marks extraction runs stuck in `pending` / `running` past {@link EXTRACTION_TIMEOUT_MS} as failed.
 * Called on server startup and before enqueueing a new run so restarts never block a version.
 */
export async function failStaleDimensionalExtractionRuns(
  reason: "startup" | "before_new_run" = "before_new_run"
): Promise<number> {
  const runRepo = AppDataSource.getRepository(JobDimensionalExtractionRun);
  const active = await runRepo.find({
    where: { status: In(["pending", "running"]) },
  });
  const nowMs = Date.now();
  let failed = 0;
  for (const run of active) {
    if (!isExtractionRunStale(run, nowMs)) continue;
    const ageMs = nowMs - (run.startedAt ?? run.createdAt).getTime();
    const priorStatus = run.status;
    run.status = "failed";
    run.completedAt = new Date();
    const durationMs = extractionRunDurationMs({ ...run, completedAt: run.completedAt });
    run.statsJson = {
      ...(run.statsJson && typeof run.statsJson === "object" ? run.statsJson : {}),
      durationMs,
      staleMarkedAt: run.completedAt.toISOString(),
      staleReason: reason,
    };
    run.logJson = {
      error: `Extraction run exceeded timeout (${EXTRACTION_TIMEOUT_MS}ms) while ${priorStatus}; marked failed on ${reason}`,
      stale: true,
      reason,
      timeoutMs: EXTRACTION_TIMEOUT_MS,
      ageMs,
    };
    await runRepo.save(run);
    console.warn(
      `[dimensional-extraction] Stale run #${run.id} (version ${run.planVersionId}) marked failed (${reason}, age=${ageMs}ms, timeout=${EXTRACTION_TIMEOUT_MS}ms)`
    );
    failed++;
  }
  if (failed > 0) {
    console.warn(
      `[dimensional-extraction] Failed ${failed} stale extraction run(s) on ${reason} (concurrency=${EXTRACTION_MAX_CONCURRENCY}, timeoutMs=${EXTRACTION_TIMEOUT_MS})`
    );
  }
  return failed;
}

export function withExtractionTimeout<T>(promise: Promise<T>, timeoutMs = EXTRACTION_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Dimensional extraction timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function resolveVersionPdfOnDisk(
  jobId: number,
  version: JobDimensionalPlanVersion
): Promise<string> {
  if (version.drawingAttachmentRef) {
    const resolved = await resolveJobDrawingAttachment(jobId, version.drawingAttachmentRef);
    return resolved.absolutePath;
  }

  if (version.drawingFilePath) {
    const onDisk = resolveUploadOnDisk(version.drawingFilePath);
    if (!onDisk) {
      throw new DimensionalInspectionError(
        "Drawing PDF file not found on server",
        404,
        "DRAWING_NOT_FOUND"
      );
    }
    let safePath: string;
    try {
      safePath = assertResolvedPathWithinUploadRoots(onDisk);
    } catch {
      throw new DimensionalInspectionError(
        "Drawing path is outside the allowed uploads directory",
        400,
        "DRAWING_PATH_FORBIDDEN"
      );
    }
    if (path.extname(safePath).toLowerCase() !== ".pdf") {
      throw new DimensionalInspectionError(
        "Dimensional extraction requires a PDF drawing",
        400,
        "DRAWING_UNSUPPORTED_TYPE"
      );
    }
    return safePath;
  }

  throw new DimensionalInspectionError(
    "Select a PDF drawing attachment on this version before running extraction or rasterizing",
    400,
    "DRAWING_REQUIRED"
  );
}

function normalizeDimKey(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[ø⌀©\s]/g, "")
    .trim();
}

function proposalMatchesLockedRow(proposal: DimensionalRowProposal, lockedRow: JobDimensionalPlanRow): boolean {
  const metaKey = (lockedRow.extractionMetaJson as any)?.proposalKey;
  if (metaKey && metaKey === proposal.key) return true;
  const pNorm = normalizeDimKey(proposal.dimensionText);
  const rNorm = normalizeDimKey(lockedRow.dimensionText);
  if (pNorm && rNorm && (pNorm === rNorm || rNorm.includes(pNorm) || pNorm.includes(rNorm))) {
    return true;
  }
  return false;
}

/**
 * Pure merge helper (also used in unit tests):
 * - Locked rows (`row.locked === true`) are NEVER modified or deleted.
 * - Unlocked rows (`row.locked === false`) are replaced/updated with proposals that don't duplicate a locked row.
 * - Version `units` is only filled if currently null/empty and title block detected units.
 */
/** Pure row builder for balloon service tests (no DB). */
export function buildDraftRowsFromExtraction(
  lockedKept: JobDimensionalPlanRow[],
  proposalsToInsert: DimensionalRowProposal[]
): JobDimensionalPlanRow[] {
  const balloonMode = proposalsHaveVectorBalloonLinks(proposalsToInsert);
  if (!balloonMode) {
    const rows = proposalsToInsert.map((p, idx) =>
      Object.assign(new JobDimensionalPlanRow(), {
        planVersionId: 0,
        sortIndex: lockedKept.length + idx,
        ref: 0,
        dimensionText: p.dimensionText,
        minValue: p.minValue,
        maxValue: p.maxValue,
        source: p.source,
        confidence: p.confidence,
        locked: false,
        extractionMetaJson: { ...p.extractionMetaJson, proposalKey: p.key },
      })
    );
    const combined = [...lockedKept.map((r) => ({ ...r })), ...rows];
    combined.forEach((r, idx) => {
      r.sortIndex = idx;
      r.ref = idx + 1;
    });
    return combined as JobDimensionalPlanRow[];
  }
  const refPlans = planBalloonAwareRowRefs(proposalsToInsert, lockedKept)!;
  const planByKey = new Map(refPlans.map((pl) => [pl.proposalKey, pl]));
  const rows = proposalsToInsert.map((p) => {
    const pl = planByKey.get(p.key)!;
    return Object.assign(new JobDimensionalPlanRow(), {
      planVersionId: 0,
      sortIndex: lockedKept.length + pl.sortIndex,
      ref: pl.ref,
      dimensionText: p.dimensionText,
      minValue: p.minValue,
      maxValue: p.maxValue,
      source: p.source,
      confidence: p.confidence,
      locked: false,
      extractionMetaJson: { ...p.extractionMetaJson, proposalKey: p.key },
    });
  });
  return [...lockedKept.map((r) => ({ ...r })), ...rows] as JobDimensionalPlanRow[];
}

export function computeMergedRowsForDraft(
  existingRows: JobDimensionalPlanRow[],
  proposals: DimensionalRowProposal[]
): {
  lockedKept: JobDimensionalPlanRow[];
  unlockedToRemove: JobDimensionalPlanRow[];
  proposalsToInsert: DimensionalRowProposal[];
  skippedLockedCount: number;
} {
  const sortedExisting = [...existingRows].sort((a, b) => a.sortIndex - b.sortIndex || a.id - b.id);
  const lockedKept = sortedExisting.filter((r) => r.locked);
  const unlockedToRemove = sortedExisting.filter((r) => !r.locked);

  let skippedLockedCount = 0;
  const proposalsToInsert: DimensionalRowProposal[] = [];

  for (const prop of proposals) {
    const alreadyInLocked = lockedKept.some((lr) => proposalMatchesLockedRow(prop, lr));
    if (alreadyInLocked) {
      skippedLockedCount++;
      continue;
    }
    proposalsToInsert.push(prop);
  }

  return {
    lockedKept,
    unlockedToRemove,
    proposalsToInsert,
    skippedLockedCount,
  };
}

export async function applyExtractionToDraftVersion(
  versionId: number,
  header: DimensionalHeaderProposal,
  proposals: DimensionalRowProposal[]
): Promise<{
  rowsCreated: number;
  rowsRemovedUnlocked: number;
  lockedPreserved: number;
  skippedLockedCount: number;
  unitsSeeded: string | null;
}> {
  return AppDataSource.transaction(async (manager) => {
    const versionRepo = manager.getRepository(JobDimensionalPlanVersion);
    const rowRepo = manager.getRepository(JobDimensionalPlanRow);

    const version = await versionRepo.findOne({
      where: { id: versionId },
      relations: ["rows"],
    });
    if (!version) {
      throw new DimensionalInspectionError("Plan version not found", 404, "VERSION_NOT_FOUND");
    }
    if (version.status === "final") {
      throw new DimensionalInspectionError(
        "Finalized dimensional versions are immutable",
        409,
        "VERSION_FINAL"
      );
    }

    let unitsSeeded: string | null = null;
    if (!version.units?.trim() && header.units) {
      version.units = header.units;
      unitsSeeded = header.units;
    }

    const prevHeader =
      version.headerSnapshotJson && typeof version.headerSnapshotJson === "object"
        ? { ...version.headerSnapshotJson }
        : {};
    version.headerSnapshotJson = {
      ...prevHeader,
      extractedHeader: {
        ...(header.drawingNo ? { drawingNo: header.drawingNo } : {}),
        ...(header.revision ? { revision: header.revision } : {}),
        ...(header.title ? { title: header.title } : {}),
        ...(header.material ? { material: header.material } : {}),
        ...(header.hardness ? { hardness: header.hardness } : {}),
        generalTolerances: header.generalTolerances,
      },
    };
    await versionRepo.save(version);

    const existingRows = await rowRepo.find({ where: { planVersionId: versionId } });
    const { lockedKept, unlockedToRemove, proposalsToInsert, skippedLockedCount } =
      computeMergedRowsForDraft(existingRows, proposals);

    if (unlockedToRemove.length > 0) {
      await rowRepo.remove(unlockedToRemove);
    }

    const balloonMode = proposalsHaveVectorBalloonLinks(proposalsToInsert);

    const withPlacementMeta = (raw: Record<string, unknown>) =>
      ensureBalloonCircleOnMeta(raw);

    if (!balloonMode) {
      const metaList = nudgeOverlappingGeneratedCircles(
        proposalsToInsert.map((p) =>
          withPlacementMeta({
            ...p.extractionMetaJson,
            proposalKey: p.key,
          })
        )
      );
      const newEntities = proposalsToInsert.map((p, idx) =>
        rowRepo.create({
          planVersionId: versionId,
          sortIndex: lockedKept.length + idx,
          ref: 1_000_000 + idx,
          dimensionText: p.dimensionText,
          minValue: p.minValue,
          maxValue: p.maxValue,
          source: p.source,
          confidence: p.confidence,
          locked: false,
          extractionMetaJson: metaList[idx],
        })
      );
      const combined = [...lockedKept, ...newEntities];
      combined.forEach((r, idx) => {
        r.sortIndex = idx;
      });
      await persistVersionRows(rowRepo, combined);
    } else {
      const refPlans = planBalloonAwareRowRefs(proposalsToInsert, lockedKept)!;
      const planByKey = new Map(refPlans.map((pl) => [pl.proposalKey, pl]));
      const metaList = nudgeOverlappingGeneratedCircles(
        proposalsToInsert.map((p) => {
          const pl = planByKey.get(p.key)!;
          return withPlacementMeta({
            ...pl.extractionMetaJson,
            proposalKey: p.key,
          });
        })
      );
      const newEntities = proposalsToInsert.map((p, idx) => {
        const pl = planByKey.get(p.key)!;
        return rowRepo.create({
          planVersionId: versionId,
          sortIndex: lockedKept.length + pl.sortIndex,
          ref: pl.ref,
          dimensionText: p.dimensionText,
          minValue: p.minValue,
          maxValue: p.maxValue,
          source: p.source,
          confidence: p.confidence,
          locked: false,
          extractionMetaJson: metaList[idx],
        });
      });
      const combined = [...lockedKept, ...newEntities];
      await persistVersionRows(rowRepo, combined);
    }

    return {
      rowsCreated: proposalsToInsert.length,
      rowsRemovedUnlocked: unlockedToRemove.length,
      lockedPreserved: lockedKept.length,
      skippedLockedCount,
      unitsSeeded,
    };
  });
}

async function loadPlanAndVersion(
  jobId: number,
  versionId: number
): Promise<{ plan: JobDimensionalPlan; version: JobDimensionalPlanVersion }> {
  const plan = await AppDataSource.getRepository(JobDimensionalPlan).findOne({
    where: { salesOrderItemJobId: jobId },
  });
  if (!plan) {
    throw new DimensionalInspectionError("Dimensional plan not found for this job", 404);
  }
  const version = await AppDataSource.getRepository(JobDimensionalPlanVersion).findOne({
    where: { id: versionId, planId: plan.id },
  });
  if (!version) {
    throw new DimensionalInspectionError("Plan version not found", 404);
  }
  return { plan, version };
}

export function serializeExtractionRun(run: JobDimensionalExtractionRun) {
  if (!run || typeof run.id !== "number") {
    throw new DimensionalInspectionError("Invalid extraction run record", 500, "RUN_SERIALIZE_ERROR");
  }
  return {
    id: run.id,
    planVersionId: run.planVersionId,
    status: run.status,
    mode: run.mode,
    dpi: run.dpi,
    drawingPage: run.drawingPage,
    statsJson: run.statsJson,
    logJson: run.logJson,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
    createdAt: run.createdAt,
  };
}

async function executeBackgroundExtractionRun(
  runId: number,
  versionId: number,
  pdfPath: string,
  pageNo: number
): Promise<void> {
  await acquireSlot();
  const runRepo = AppDataSource.getRepository(JobDimensionalExtractionRun);
  try {
    const run = await runRepo.findOne({ where: { id: runId } });
    if (!run) return;

    run.status = "running";
    run.startedAt = new Date();
    await runRepo.save(run);

    const result = await withExtractionTimeout(
      extractDimensionalProposalsFromPdf(pdfPath, { page: pageNo, ocrDpi: 300 }),
      EXTRACTION_TIMEOUT_MS
    );

    const mergeStats = await applyExtractionToDraftVersion(
      versionId,
      result.header,
      result.proposals
    );

    run.mode = result.mode;
    run.dpi = result.dpi;
    run.status = "completed";
    run.completedAt = new Date();
    const durationMs = extractionRunDurationMs(run);
    run.statsJson = {
      textItemCount: result.textItemCount,
      ocrWordCount: result.ocrWordCount,
      proposalsCount: result.proposals.length,
      durationMs,
      concurrencyLimit: EXTRACTION_MAX_CONCURRENCY,
      timeoutMs: EXTRACTION_TIMEOUT_MS,
      ...mergeStats,
    };
    await runRepo.save(run);
  } catch (err: any) {
    try {
      const run = await runRepo.findOne({ where: { id: runId } });
      if (run) {
        run.status = "failed";
        run.completedAt = new Date();
        const durationMs = extractionRunDurationMs(run);
        run.statsJson = {
          ...(run.statsJson && typeof run.statsJson === "object" ? run.statsJson : {}),
          durationMs,
          concurrencyLimit: EXTRACTION_MAX_CONCURRENCY,
          timeoutMs: EXTRACTION_TIMEOUT_MS,
        };
        run.logJson = {
          error: err?.message || String(err),
          code: err instanceof DimensionalInspectionError ? err.code : undefined,
        };
        await runRepo.save(run);
      }
    } catch {
      /* ignore secondary failure */
    }
  } finally {
    releaseSlot();
  }
}

/**
 * Starts an async extraction run on a draft version (`202 Accepted` + run record).
 * Validates drawing attachment and mutability synchronously before queuing background execution.
 */
export async function startVersionExtractionRun(jobId: number, versionId: number) {
  const { version } = await loadPlanAndVersion(jobId, versionId);
  if (version.status === "final") {
    throw new DimensionalInspectionError(
      "Finalized dimensional versions are immutable",
      409,
      "VERSION_FINAL"
    );
  }

  await failStaleDimensionalExtractionRuns("before_new_run");

  const pdfPath = await resolveVersionPdfOnDisk(jobId, version);
  const pageNo = Math.max(1, version.drawingPage || 1);

  const runRepo = AppDataSource.getRepository(JobDimensionalExtractionRun);
  const activeRuns = await runRepo.find({
    where: {
      planVersionId: version.id,
      status: In(["pending", "running"]),
    },
    order: { id: "DESC" },
  });
  if (activeRuns.length > 0) {
    return serializeExtractionRun(activeRuns[0]);
  }

  const pendingRun = runRepo.create({
    planVersionId: version.id,
    status: "pending",
    mode: "text_layer",
    dpi: null,
    drawingPage: pageNo,
    statsJson: null,
    logJson: null,
    startedAt: null,
    completedAt: null,
  });

  const savedRun = await runRepo.save(pendingRun);

  setImmediate(() => {
    void executeBackgroundExtractionRun(savedRun.id, version.id, pdfPath, pageNo);
  });

  return serializeExtractionRun(savedRun);
}

export async function getVersionExtractionRun(
  jobId: number,
  versionId: number,
  runId: number
) {
  const { version } = await loadPlanAndVersion(jobId, versionId);
  const run = await AppDataSource.getRepository(JobDimensionalExtractionRun).findOne({
    where: { id: runId, planVersionId: version.id },
  });
  if (!run) {
    throw new DimensionalInspectionError("Extraction run not found", 404, "RUN_NOT_FOUND");
  }
  return serializeExtractionRun(run);
}

export async function listVersionExtractionRuns(jobId: number, versionId: number) {
  const { version } = await loadPlanAndVersion(jobId, versionId);
  const runs = await AppDataSource.getRepository(JobDimensionalExtractionRun).find({
    where: { planVersionId: version.id },
    order: { id: "DESC" },
    take: 20,
  });
  return runs.filter((r): r is JobDimensionalExtractionRun => r != null && typeof r.id === "number").map(serializeExtractionRun);
}

/**
 * Rasterizes the selected PDF page at 300 DPI (or cached PNG keyed by file hash + page + 300 DPI).
 */
export async function getVersionPageRasterPng(
  jobId: number,
  versionId: number,
  pageOverride?: number,
  options?: { useCache?: boolean }
): Promise<{ pngPath: string; width: number; height: number; dpi: number; page: number; fromCache: boolean }> {
  const { version } = await loadPlanAndVersion(jobId, versionId);
  const pdfPath = await resolveVersionPdfOnDisk(jobId, version);
  const pageNo = Math.max(1, Math.floor(pageOverride ?? version.drawingPage ?? 1));
  if (!fs.existsSync(pdfPath)) {
    throw new DimensionalInspectionError("Drawing PDF not found", 404, "DRAWING_NOT_FOUND");
  }
  const raster = await rasterizePdfPage(pdfPath, {
    dpi: 300,
    page: pageNo,
    useCache: options?.useCache ?? true,
  });
  return {
    pngPath: raster.pngPath,
    width: raster.width,
    height: raster.height,
    dpi: raster.dpi,
    page: raster.page,
    fromCache: raster.fromCache,
  };
}

export type VersionPageRasterMetaResponse = PdfPageRasterMeta & {
  drawingFileSha256: string | null;
};

/**
 * PDF page viewport metadata for balloon overlay (no PNG body).
 */
export async function getVersionSourceDrawingPdfPath(
  jobId: number,
  versionId: number
): Promise<{ absolutePath: string; downloadName: string }> {
  const { version } = await loadPlanAndVersion(jobId, versionId);
  const pdfPath = await resolveVersionPdfOnDisk(jobId, version);
  if (!fs.existsSync(pdfPath)) {
    throw new DimensionalInspectionError("Drawing PDF not found", 404, "DRAWING_NOT_FOUND");
  }
  const base = path.basename(pdfPath);
  const downloadName = base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`;
  return { absolutePath: pdfPath, downloadName };
}

export async function getVersionPageRasterMeta(
  jobId: number,
  versionId: number,
  pageOverride?: number
): Promise<VersionPageRasterMetaResponse> {
  const { version } = await loadPlanAndVersion(jobId, versionId);
  const pdfPath = await resolveVersionPdfOnDisk(jobId, version);
  const pageNo = Math.max(1, Math.floor(pageOverride ?? version.drawingPage ?? 1));
  if (!fs.existsSync(pdfPath)) {
    throw new DimensionalInspectionError("Drawing PDF not found", 404, "DRAWING_NOT_FOUND");
  }
  const meta = await readPdfPageRasterMeta(pdfPath, { dpi: 300, page: pageNo });
  return {
    ...meta,
    drawingFileSha256: version.drawingFileSha256 ?? null,
  };
}
