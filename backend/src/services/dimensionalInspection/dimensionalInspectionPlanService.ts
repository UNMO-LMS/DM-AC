import { QueryFailedError, Repository } from "typeorm";
import { AppDataSource } from "../../config/data-source";
import { SalesOrderItemJob } from "../../entity/SalesOrderItemJob";
import { JobDimensionalPlan } from "../../entity/JobDimensionalPlan";
import {
  DIMENSIONAL_DRAFT_SLOT,
  JobDimensionalPlanVersion,
} from "../../entity/JobDimensionalPlanVersion";
import { JobDimensionalPlanRow } from "../../entity/JobDimensionalPlanRow";
import type { DimensionalDrawingAttachmentRef } from "../../entity/dimensionalInspection.types";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";
import {
  assertFinalizeRowRefs,
  nextFreeRowRef,
  persistVersionRows,
  repairStagingRefsForFinalize,
} from "./balloonRowPersist";
import {
  resolveJobDrawingAttachment,
  sha256FromStoredUploadLogicalPath,
} from "./dimensionalDrawingResolution";
import { enrichVersionMeasurementBlocks } from "./measurementBlockEnrichment";

export { DimensionalInspectionError };

async function applyVersionDrawingFromRef(
  jobId: number,
  ref: DimensionalDrawingAttachmentRef
): Promise<Pick<JobDimensionalPlanVersion, "drawingAttachmentRef" | "drawingFilePath" | "drawingFileSha256">> {
  const resolved = await resolveJobDrawingAttachment(jobId, ref);
  return {
    drawingAttachmentRef: resolved.attachmentRef,
    drawingFilePath: resolved.logicalPath,
    drawingFileSha256: resolved.sha256,
  };
}

export function renumberRowsInPlace(rows: JobDimensionalPlanRow[]): JobDimensionalPlanRow[] {
  const sorted = [...rows].sort((a, b) => a.sortIndex - b.sortIndex || a.id - b.id);
  sorted.forEach((row, idx) => {
    row.sortIndex = idx;
    row.ref = idx + 1;
  });
  return sorted;
}

/** Persist rows with contiguous refs 1..n, avoiding unique (version, ref) collisions when swapping. */
export async function persistRowsWithContiguousRefs(
  rowRepo: Repository<JobDimensionalPlanRow>,
  rows: JobDimensionalPlanRow[]
): Promise<void> {
  if (!rows.length) return;

  const withId = rows.filter((r) => r.id);
  if (withId.length) {
    for (const row of withId) row.ref = -row.id;
    await rowRepo.save(withId);
  }

  const withoutId = rows.filter((r) => !r.id);
  if (withoutId.length) {
    withoutId.forEach((row, idx) => {
      row.ref = 1_000_000 + idx;
    });
    await rowRepo.save(withoutId);
  }

  renumberRowsInPlace(rows);
  await rowRepo.save(rows);
}

/** Persist rows using pre-assigned ref/sortIndex (balloon-aware extraction). */
export async function persistRowsWithAssignedRefs(
  rowRepo: Repository<JobDimensionalPlanRow>,
  rows: JobDimensionalPlanRow[]
): Promise<void> {
  if (!rows.length) return;

  const intended = rows.map((r) => ({ ref: r.ref, sortIndex: r.sortIndex }));

  try {
    await rowRepo.manager.transaction(async (manager) => {
    const txRepo = manager.getRepository(JobDimensionalPlanRow);

    const withId = rows.filter((r) => r.id);
    if (withId.length) {
      for (const row of withId) row.ref = -row.id;
      await txRepo.save(withId);
    }

    const withoutId = rows.filter((r) => !r.id);
    if (withoutId.length) {
      withoutId.forEach((row, idx) => {
        row.ref = 2_000_000 + idx;
      });
      await txRepo.save(withoutId);
    }

    rows.forEach((row, i) => {
      row.ref = intended[i].ref;
      row.sortIndex = intended[i].sortIndex;
    });
    await txRepo.save(rows);
    });
  } catch (err) {
    rows.forEach((row, i) => {
      row.ref = intended[i].ref;
      row.sortIndex = intended[i].sortIndex;
    });
    throw err;
  }
}

export function assertContiguousRefs(rows: JobDimensionalPlanRow[]): void {
  const sorted = [...rows].sort((a, b) => a.ref - b.ref);
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].ref !== i + 1) {
      throw new DimensionalInspectionError(
        `Row refs must be contiguous integers 1..n (missing or duplicate ref ${i + 1})`,
        400,
        "INVALID_REFS"
      );
    }
  }
}

export function assertMinMaxParseable(rows: JobDimensionalPlanRow[]): void {
  for (const row of rows) {
    for (const [label, val] of [
      ["min_value", row.minValue],
      ["max_value", row.maxValue],
    ] as const) {
      if (val === null || val === undefined || val === "") continue;
      const n = Number(val);
      if (!Number.isFinite(n)) {
        throw new DimensionalInspectionError(
          `Row ref ${row.ref}: ${label} is not a valid number`,
          400,
          "INVALID_MIN_MAX"
        );
      }
    }
    if (
      row.minValue != null &&
      row.minValue !== "" &&
      row.maxValue != null &&
      row.maxValue !== "" &&
      Number(row.minValue) > Number(row.maxValue)
    ) {
      throw new DimensionalInspectionError(
        `Row ref ${row.ref}: min_value cannot exceed max_value`,
        400,
        "INVALID_MIN_MAX"
      );
    }
  }
}

async function assertJobExists(jobId: number): Promise<SalesOrderItemJob> {
  const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
    where: { id: jobId },
  });
  if (!job) throw new DimensionalInspectionError("Job not found", 404, "JOB_NOT_FOUND");
  return job;
}

export async function getOrCreatePlan(
  jobId: number,
  createdByUserId?: number | null
): Promise<JobDimensionalPlan> {
  await assertJobExists(jobId);
  const repo = AppDataSource.getRepository(JobDimensionalPlan);
  let plan = await repo.findOne({ where: { salesOrderItemJobId: jobId } });
  if (plan) return plan;
  plan = repo.create({
    salesOrderItemJobId: jobId,
    createdByUserId: createdByUserId ?? null,
    notes: null,
  });
  try {
    return await repo.save(plan);
  } catch (e) {
    if (e instanceof QueryFailedError && String((e as any).message).includes("Duplicate")) {
      const again = await repo.findOne({ where: { salesOrderItemJobId: jobId } });
      if (again) return again;
    }
    throw e;
  }
}

export async function getPlanSummary(jobId: number, userId?: number | null) {
  const plan = await getOrCreatePlan(jobId, userId);
  const versionRepo = AppDataSource.getRepository(JobDimensionalPlanVersion);
  const versions = await versionRepo.find({
    where: { planId: plan.id },
    order: { versionNo: "DESC" },
  });
  const draft = versions.find((v) => v.status === "draft") ?? null;
  const finals = versions.filter((v) => v.status === "final");
  const { resolveJobContext } = await import("./dimensionalFinalReportsService");
  const { buildDimensionalReportDisplayFilename } = await import("./dimensionalReportNaming");
  const ctx = await resolveJobContext(jobId);

  const enrich = (v: JobDimensionalPlanVersion) => {
    const base = summarizeVersion(v);
    if (v.status !== "final") return base;
    return {
      ...base,
      reportDisplayName: buildDimensionalReportDisplayFilename({
        jobNumber: ctx.jobNumber,
        itemCode: ctx.itemCode,
        versionNo: v.versionNo,
        finalizedAt: v.finalizedAt,
        pdfGeneratedAt: v.pdfGeneratedAt,
      }),
    };
  };

  return {
    plan: {
      id: plan.id,
      salesOrderItemJobId: plan.salesOrderItemJobId,
      notes: plan.notes,
      createdAt: plan.createdAt,
      updatedAt: plan.updatedAt,
    },
    draft: draft ? summarizeVersion(draft) : null,
    finals: finals.map(enrich),
    versions: versions.map(enrich),
  };
}

function summarizeVersion(v: JobDimensionalPlanVersion) {
  return {
    id: v.id,
    planId: v.planId,
    versionNo: v.versionNo,
    status: v.status,
    drawingPage: v.drawingPage,
    drawingFilePath: v.drawingFilePath,
    drawingFileSha256: v.drawingFileSha256,
    units: v.units,
    finalizedAt: v.finalizedAt,
    sourceSupersedesVersionId: v.sourceSupersedesVersionId,
    pdfPath: v.pdfPath,
    pdfGeneratedAt: v.pdfGeneratedAt,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  };
}

async function loadVersionForJob(
  jobId: number,
  versionId: number,
  relations: string[] = []
): Promise<{ plan: JobDimensionalPlan; version: JobDimensionalPlanVersion }> {
  const plan = await AppDataSource.getRepository(JobDimensionalPlan).findOne({
    where: { salesOrderItemJobId: jobId },
  });
  if (!plan) throw new DimensionalInspectionError("Dimensional plan not found for this job", 404);
  const version = await AppDataSource.getRepository(JobDimensionalPlanVersion).findOne({
    where: { id: versionId, planId: plan.id },
    relations,
  });
  if (!version) throw new DimensionalInspectionError("Plan version not found", 404);
  return { plan, version };
}

function assertDraftMutable(version: JobDimensionalPlanVersion): void {
  if (version.status === "final") {
    throw new DimensionalInspectionError(
      "Finalized dimensional versions are immutable",
      409,
      "VERSION_FINAL"
    );
  }
}

export async function getVersionDetail(jobId: number, versionId: number) {
  const { version } = await loadVersionForJob(jobId, versionId, ["rows"]);
  let rows = [...(version.rows || [])]
    .filter((r): r is JobDimensionalPlanRow => r != null && typeof r.id === "number")
    .sort((a, b) => a.sortIndex - b.sortIndex);
  try {
    rows = await enrichVersionMeasurementBlocks(version, jobId, rows);
  } catch {
    // Leaders still work from bbox/items if text-layer heal fails.
  }
  return {
    ...summarizeVersion(version),
    drawingAttachmentRef: version.drawingAttachmentRef,
    headerSnapshotJson: version.headerSnapshotJson,
    rows: rows.map(serializeRow),
  };
}

function serializeRow(r: JobDimensionalPlanRow) {
  return {
    id: r.id,
    ref: r.ref,
    sortIndex: r.sortIndex,
    dimensionText: r.dimensionText,
    minValue: r.minValue,
    maxValue: r.maxValue,
    source: r.source,
    confidence: r.confidence,
    locked: r.locked,
    extractionMetaJson: r.extractionMetaJson,
  };
}

export type CreateVersionInput = {
  fromVersionId?: number;
  drawingAttachmentRef?: DimensionalDrawingAttachmentRef | null;
  drawingPage?: number;
  headerSnapshotJson?: Record<string, unknown> | null;
  units?: string | null;
};

export async function createPlanVersion(jobId: number, userId: number | null, input: CreateVersionInput) {
  const plan = await getOrCreatePlan(jobId, userId);
  const versionRepo = AppDataSource.getRepository(JobDimensionalPlanVersion);
  const existingDraft = await versionRepo.findOne({
    where: { planId: plan.id, status: "draft" },
  });
  if (existingDraft) {
    if (process.env.DIMENSIONAL_BALLOONING_DEBUG === "1") {
      console.warn("[Ballooning] createPlanVersion blocked: DRAFT_EXISTS", {
        jobId,
        planId: plan.id,
        existingDraftId: existingDraft.id,
      });
    }
    throw new DimensionalInspectionError(
      "A draft version already exists. Finalize or delete it before creating another.",
      409,
      "DRAFT_EXISTS"
    );
  }

  const maxRow = await versionRepo
    .createQueryBuilder("v")
    .select("MAX(v.version_no)", "maxNo")
    .where("v.plan_id = :planId", { planId: plan.id })
    .getRawOne<{ maxNo: string | null }>();
  const versionNo = (Number(maxRow?.maxNo) || 0) + 1;

  let sourceVersion: JobDimensionalPlanVersion | null = null;
  if (input.fromVersionId) {
    sourceVersion = await versionRepo.findOne({
      where: { id: input.fromVersionId, planId: plan.id },
      relations: ["rows"],
    });
    if (!sourceVersion) {
      throw new DimensionalInspectionError("Source version not found on this plan", 404);
    }
  }

  const attachmentRef: DimensionalDrawingAttachmentRef | null =
    input.drawingAttachmentRef !== undefined
      ? input.drawingAttachmentRef
      : sourceVersion?.drawingAttachmentRef ?? null;

  let drawingFields: Pick<
    JobDimensionalPlanVersion,
    "drawingAttachmentRef" | "drawingFilePath" | "drawingFileSha256"
  > = {
    drawingAttachmentRef: attachmentRef,
    drawingFilePath: sourceVersion?.drawingFilePath ?? null,
    drawingFileSha256: sourceVersion?.drawingFileSha256 ?? null,
  };
  if (attachmentRef) {
    drawingFields = await applyVersionDrawingFromRef(jobId, attachmentRef);
  } else if (drawingFields.drawingFilePath) {
    drawingFields.drawingFileSha256 = await sha256FromStoredUploadLogicalPath(drawingFields.drawingFilePath);
  }

  const version = versionRepo.create({
    planId: plan.id,
    versionNo,
    status: "draft",
    draftSlot: DIMENSIONAL_DRAFT_SLOT,
    drawingAttachmentRef: drawingFields.drawingAttachmentRef,
    drawingPage: input.drawingPage ?? sourceVersion?.drawingPage ?? 1,
    drawingFilePath: drawingFields.drawingFilePath,
    drawingFileSha256: drawingFields.drawingFileSha256,
    units: input.units !== undefined ? input.units : sourceVersion?.units ?? null,
    headerSnapshotJson: input.headerSnapshotJson ?? sourceVersion?.headerSnapshotJson ?? null,
    sourceSupersedesVersionId: sourceVersion?.id ?? null,
  });

  const newVersionId = await AppDataSource.transaction(async (manager) => {
    const saved = await manager.getRepository(JobDimensionalPlanVersion).save(version);
    if (sourceVersion?.rows?.length) {
      const rowRepo = manager.getRepository(JobDimensionalPlanRow);
      const copies = sourceVersion.rows
        .slice()
        .sort((a, b) => a.sortIndex - b.sortIndex)
        .map((r, idx) =>
          rowRepo.create({
            planVersionId: saved.id,
            sortIndex: idx,
            ref: r.ref,
            dimensionText: r.dimensionText,
            minValue: r.minValue,
            maxValue: r.maxValue,
            source: r.source,
            confidence: r.confidence,
            locked: r.locked,
            extractionMetaJson: r.extractionMetaJson,
          })
        );
      await rowRepo.save(copies);
    }
    return saved.id;
  });
  return getVersionDetail(jobId, newVersionId);
}

export type PatchVersionInput = {
  units?: string | null;
  drawingAttachmentRef?: DimensionalDrawingAttachmentRef | null;
  drawingPage?: number;
  headerSnapshotJson?: Record<string, unknown> | null;
};

export async function patchPlanVersion(
  jobId: number,
  versionId: number,
  input: PatchVersionInput
) {
  const { version } = await loadVersionForJob(jobId, versionId);
  assertDraftMutable(version);

  if (input.units !== undefined) version.units = input.units;
  if (input.drawingPage !== undefined) version.drawingPage = input.drawingPage;
  if (input.headerSnapshotJson !== undefined) version.headerSnapshotJson = input.headerSnapshotJson;
  if (input.drawingAttachmentRef !== undefined) {
    if (input.drawingAttachmentRef === null) {
      version.drawingAttachmentRef = null;
      version.drawingFilePath = null;
      version.drawingFileSha256 = null;
    } else {
      const drawingFields = await applyVersionDrawingFromRef(jobId, input.drawingAttachmentRef);
      version.drawingAttachmentRef = drawingFields.drawingAttachmentRef;
      version.drawingFilePath = drawingFields.drawingFilePath;
      version.drawingFileSha256 = drawingFields.drawingFileSha256;
    }
  }

  await AppDataSource.getRepository(JobDimensionalPlanVersion).save(version);
  return getVersionDetail(jobId, versionId);
}

export type RowUpsertPayload = {
  id?: number;
  ref?: number;
  sortIndex?: number;
  dimensionText?: string;
  minValue?: string | null;
  maxValue?: string | null;
  source?: JobDimensionalPlanRow["source"];
  confidence?: JobDimensionalPlanRow["confidence"];
  locked?: boolean;
  extractionMetaJson?: Record<string, unknown> | null;
  /** When true, marks row as user-edited (locked + manual confidence). */
  userEdited?: boolean;
};

export async function replaceVersionRows(
  jobId: number,
  versionId: number,
  payloads: RowUpsertPayload[]
) {
  const { version } = await loadVersionForJob(jobId, versionId, ["rows"]);
  assertDraftMutable(version);

  const safePayloads = payloads.filter((p): p is RowUpsertPayload => p != null && typeof p === "object");

  await AppDataSource.transaction(async (manager) => {
    const rowRepo = manager.getRepository(JobDimensionalPlanRow);
    const existing = await rowRepo.find({ where: { planVersionId: versionId } });
    const payloadIds = new Set(safePayloads.map((p) => p.id).filter((id): id is number => !!id));

    const toRemove = existing.filter((r) => !payloadIds.has(r.id));
    if (toRemove.length) await rowRepo.remove(toRemove);

    const toSave: JobDimensionalPlanRow[] = [];
    safePayloads.forEach((p, idx) => {
      const sortIndex = p.sortIndex ?? idx;
      let row: JobDimensionalPlanRow;
      if (p.id) {
        const found = existing.find((e) => e.id === p.id);
        if (!found) {
          throw new DimensionalInspectionError(`Row id ${p.id} not found on this version`, 404);
        }
        row = found;
      } else {
        row = rowRepo.create({
          planVersionId: versionId,
          sortIndex,
          ref: 1,
          dimensionText: "",
          locked: false,
          source: "manual",
          confidence: "manual",
        });
      }

      if (p.userEdited) {
        row.locked = true;
        row.confidence = "manual";
      } else if (p.locked !== undefined) {
        row.locked = p.locked;
      }

      if (p.dimensionText !== undefined) row.dimensionText = p.dimensionText;
      if (p.minValue !== undefined) row.minValue = p.minValue;
      if (p.maxValue !== undefined) row.maxValue = p.maxValue;
      if (p.source !== undefined) row.source = p.source;
      if (p.confidence !== undefined && !p.userEdited) row.confidence = p.confidence;
      if (p.extractionMetaJson !== undefined) row.extractionMetaJson = p.extractionMetaJson;
      row.sortIndex = sortIndex;
      toSave.push(row);
    });

    const hasExplicitRefs = safePayloads.every(
      (p) => p.ref != null && Number.isInteger(p.ref) && Number(p.ref) >= 1
    );
    if (hasExplicitRefs) {
      const refs = safePayloads.map((p) => Number(p.ref));
      const sorted = [...refs].sort((a, b) => a - b);
      for (let i = 0; i < sorted.length; i++) {
        if (sorted[i] !== i + 1) {
          throw new DimensionalInspectionError(
            `Row refs must be contiguous integers 1..n (got ${sorted.join(",")})`,
            400,
            "INVALID_REFS"
          );
        }
      }
      toSave.forEach((row, idx) => {
        row.ref = Number(safePayloads[idx].ref);
        row.sortIndex = safePayloads[idx].sortIndex ?? idx;
      });
      await persistRowsWithAssignedRefs(rowRepo, toSave);
    } else {
      // Preserve printed balloon refs when only meta/text changes; extract path still balloon-aware.
      await persistVersionRows(rowRepo, toSave);
    }
  });
  return getVersionDetail(jobId, versionId);
}

export type AddRowInput = Omit<RowUpsertPayload, "id">;

export async function addPlanRow(jobId: number, versionId: number, input: AddRowInput) {
  const { version } = await loadVersionForJob(jobId, versionId, ["rows"]);
  assertDraftMutable(version);
  const rowRepo = AppDataSource.getRepository(JobDimensionalPlanRow);
  const maxSort =
    version.rows?.reduce((m, r) => Math.max(m, r.sortIndex), -1) ?? -1;
  const existing = version.rows ?? [];
  const balloonAware = existing.some((r) => {
    const v = r.extractionMetaJson?.balloonRef;
    return typeof v === "number" && Number.isFinite(v);
  });
  const row = rowRepo.create({
    planVersionId: versionId,
    sortIndex: input.sortIndex ?? maxSort + 1,
    ref: balloonAware ? nextFreeRowRef(existing) : (existing.reduce((m, r) => Math.max(m, r.ref), 0) ?? 0) + 1,
    dimensionText: input.dimensionText ?? "",
    minValue: input.minValue ?? null,
    maxValue: input.maxValue ?? null,
    source: input.source ?? "manual",
    confidence: input.userEdited ? "manual" : input.confidence ?? "manual",
    locked: input.userEdited || input.locked ? true : false,
    extractionMetaJson: input.extractionMetaJson ?? null,
  });
  await rowRepo.save(row);
  const all = await rowRepo.find({ where: { planVersionId: versionId } });
  await persistVersionRows(rowRepo, all, { forceContiguous: true });
  return getVersionDetail(jobId, versionId);
}

export async function deletePlanRow(jobId: number, versionId: number, rowId: number) {
  const { version } = await loadVersionForJob(jobId, versionId, ["rows"]);
  assertDraftMutable(version);
  const rowRepo = AppDataSource.getRepository(JobDimensionalPlanRow);
  const row = await rowRepo.findOne({ where: { id: rowId, planVersionId: versionId } });
  if (!row) throw new DimensionalInspectionError("Row not found", 404);
  await rowRepo.remove(row);
  const remaining = await rowRepo.find({ where: { planVersionId: versionId } });
  await persistVersionRows(rowRepo, remaining, { forceContiguous: true });
  return getVersionDetail(jobId, versionId);
}

export async function finalizePlanVersion(jobId: number, versionId: number, userId: number | null) {
  const { version } = await loadVersionForJob(jobId, versionId, ["rows"]);
  assertDraftMutable(version);

  if (!version.units?.trim()) {
    throw new DimensionalInspectionError(
      "Units must be set before finalize (no default applied)",
      400,
      "UNITS_REQUIRED"
    );
  }

  const rows = [...(version.rows || [])].sort((a, b) => a.sortIndex - b.sortIndex);
  if (rows.length === 0) {
    throw new DimensionalInspectionError("At least one row is required to finalize", 400, "ROWS_REQUIRED");
  }

  const rowRepo = AppDataSource.getRepository(JobDimensionalPlanRow);
  if (repairStagingRefsForFinalize(rows)) {
    console.warn(
      `[dimensional-inspection] Repaired staging row refs before finalize (versionId=${versionId}, jobId=${jobId})`
    );
    await rowRepo.save(rows);
  }

  assertFinalizeRowRefs(rows);
  assertMinMaxParseable(rows);

  version.status = "final";
  version.draftSlot = null;
  version.finalizedAt = new Date();
  version.finalizedByUserId = userId;

  await AppDataSource.getRepository(JobDimensionalPlanVersion).save(version);
  return getVersionDetail(jobId, versionId);
}
