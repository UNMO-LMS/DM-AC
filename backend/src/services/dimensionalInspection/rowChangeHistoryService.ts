import { AppDataSource } from "../../config/data-source";
import { JobDimensionalPlan } from "../../entity/JobDimensionalPlan";
import { JobDimensionalPlanRow } from "../../entity/JobDimensionalPlanRow";
import { JobDimensionalPlanVersion } from "../../entity/JobDimensionalPlanVersion";
import {
  JobDimensionalRowChangeHistory,
  type DimensionalLinkMethod,
} from "../../entity/JobDimensionalRowChangeHistory";
import { JobDimensionalClickRegion } from "../../entity/JobDimensionalClickRegion";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";
import {
  clearNeedsMeasurementRerun,
  computeGeneratedBalloonCircle,
  ensureBalloonCircleOnMeta,
} from "./balloonPlacement";
import { getVersionDetail } from "./dimensionalInspectionPlanService";
import { normalizeUserBbox } from "../../shared/balloonLeaderGeometry";

export type ApplyLinkEntry = {
  action: "link" | "add" | "rerun";
  rowId?: number;
  balloonRef?: number;
  dimensionText: string;
  minValue: string | null;
  maxValue: string | null;
  method: DimensionalLinkMethod;
  bbox?: { x0: number; y0: number; x1: number; y1: number } | null;
  /** Full callout block (inch + [mm] + THRU, etc.) for leaders. */
  measurementBlock?: { x0: number; y0: number; x1: number; y1: number } | null;
  balloonCircle?: { centerX: number; centerY: number; radius: number } | null;
  page?: number;
  rect?: { x: number; y: number; width: number; height: number } | null;
  /** User confirmed clearing existing inspection values on this row. */
  clearConfirmed?: boolean;
};

function rowHasInspectionValues(row: JobDimensionalPlanRow): boolean {
  return Boolean(
    (row.dimensionText && row.dimensionText.trim()) ||
      row.minValue != null ||
      row.maxValue != null ||
      row.locked
  );
}

function serializeHistory(h: JobDimensionalRowChangeHistory) {
  return {
    id: h.id,
    planRowId: h.planRowId,
    balloonRef: h.balloonRef,
    oldDimensionText: h.oldDimensionText,
    newDimensionText: h.newDimensionText,
    oldMinValue: h.oldMinValue,
    oldMaxValue: h.oldMaxValue,
    newMinValue: h.newMinValue,
    newMaxValue: h.newMaxValue,
    method: h.method,
    userId: h.userId,
    note: h.note,
    createdAt: h.createdAt,
  };
}

export async function listRowChangeHistory(jobId: number, versionId: number, rowId?: number) {
  const plan = await AppDataSource.getRepository(JobDimensionalPlan).findOne({
    where: { salesOrderItemJobId: jobId },
  });
  if (!plan) throw new DimensionalInspectionError("Dimensional plan not found for this job", 404);
  const version = await AppDataSource.getRepository(JobDimensionalPlanVersion).findOne({
    where: { id: versionId, planId: plan.id },
  });
  if (!version) throw new DimensionalInspectionError("Plan version not found", 404);

  const where: { planVersionId: number; planRowId?: number } = { planVersionId: version.id };
  if (rowId != null) where.planRowId = rowId;

  const rows = await AppDataSource.getRepository(JobDimensionalRowChangeHistory).find({
    where,
    order: { createdAt: "DESC", id: "DESC" },
    take: 200,
  });
  return rows.map(serializeHistory);
}

export async function applyMeasurementLinks(
  jobId: number,
  versionId: number,
  userId: number | null,
  entries: ApplyLinkEntry[]
) {
  const plan = await AppDataSource.getRepository(JobDimensionalPlan).findOne({
    where: { salesOrderItemJobId: jobId },
  });
  if (!plan) throw new DimensionalInspectionError("Dimensional plan not found for this job", 404);
  const version = await AppDataSource.getRepository(JobDimensionalPlanVersion).findOne({
    where: { id: versionId, planId: plan.id },
  });
  if (!version) throw new DimensionalInspectionError("Plan version not found", 404);
  if (version.status === "final") {
    throw new DimensionalInspectionError(
      "Finalized dimensional versions are immutable",
      409,
      "VERSION_FINAL"
    );
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new DimensionalInspectionError("No link entries to apply", 400);
  }

  const rowRepo = AppDataSource.getRepository(JobDimensionalPlanRow);
  const histRepo = AppDataSource.getRepository(JobDimensionalRowChangeHistory);
  const clickRepo = AppDataSource.getRepository(JobDimensionalClickRegion);

  const existing = await rowRepo.find({ where: { planVersionId: version.id } });
  let maxRef = existing.reduce((m, r) => Math.max(m, r.ref), 0);
  let maxSort = existing.reduce((m, r) => Math.max(m, r.sortIndex), -1);

  for (const entry of entries) {
    const method = entry.method === "ocr" || entry.method === "manual" ? entry.method : "text_layer";

    if (entry.action === "add") {
      maxRef += 1;
      maxSort += 1;
      const meta: Record<string, unknown> = {
        page: entry.page ?? version.drawingPage ?? 1,
        balloonGenerated: true,
        source: "manual_link",
      };
      if (entry.bbox) meta.bbox = entry.bbox;
      const block =
        normalizeUserBbox(entry.measurementBlock ?? undefined) ||
        normalizeUserBbox(entry.bbox ?? undefined) ||
        (entry.rect
          ? normalizeUserBbox({
              x0: entry.rect.x,
              y0: entry.rect.y,
              x1: entry.rect.x + entry.rect.width,
              y1: entry.rect.y + entry.rect.height,
            })
          : null);
      if (block) meta.measurementBlock = block;
      delete meta.leaderTipPdf;
      if (entry.balloonCircle) meta.balloonCircle = entry.balloonCircle;
      const ensured = ensureBalloonCircleOnMeta(meta);
      const row = rowRepo.create({
        planVersionId: version.id,
        ref: maxRef,
        sortIndex: maxSort,
        dimensionText: entry.dimensionText || "",
        minValue: entry.minValue,
        maxValue: entry.maxValue,
        source: "manual",
        confidence: method === "manual" ? "manual" : "medium",
        locked: true,
        extractionMetaJson: ensured,
      });
      const saved = await rowRepo.save(row);
      await histRepo.save(
        histRepo.create({
          planVersionId: version.id,
          planRowId: saved.id,
          balloonRef: saved.ref,
          oldDimensionText: null,
          newDimensionText: saved.dimensionText,
          oldMinValue: null,
          oldMaxValue: null,
          newMinValue: saved.minValue,
          newMaxValue: saved.maxValue,
          method,
          userId,
          note: "add_balloon",
        })
      );
      if (entry.rect) {
        await clickRepo.save(
          clickRepo.create({
            planVersionId: version.id,
            planRowId: saved.id,
            page: entry.page ?? version.drawingPage ?? 1,
            rectX: String(entry.rect.x),
            rectY: String(entry.rect.y),
            rectWidth: String(entry.rect.width),
            rectHeight: String(entry.rect.height),
            purpose: "add",
          })
        );
      }
      continue;
    }

    const rowId = entry.rowId;
    if (!rowId) throw new DimensionalInspectionError("rowId required for link/rerun", 400);
    const row = existing.find((r) => r.id === rowId);
    if (!row) throw new DimensionalInspectionError(`Row ${rowId} not found`, 404);

    if (rowHasInspectionValues(row) && !entry.clearConfirmed) {
      const changing =
        (entry.dimensionText || "") !== (row.dimensionText || "") ||
        String(entry.minValue ?? "") !== String(row.minValue ?? "") ||
        String(entry.maxValue ?? "") !== String(row.maxValue ?? "");
      if (changing) {
        throw new DimensionalInspectionError(
          "Confirm clearing existing inspection values before applying",
          409,
          "CLEAR_CONFIRM_REQUIRED"
        );
      }
    }

    const old = {
      dimensionText: row.dimensionText,
      minValue: row.minValue,
      maxValue: row.maxValue,
    };

    let meta = { ...(row.extractionMetaJson ?? {}) } as Record<string, unknown>;
    delete meta.leaderTipPdf;
    if (entry.bbox) meta.bbox = entry.bbox;
    else if (entry.rect) {
      meta.bbox = {
        x0: entry.rect.x,
        y0: entry.rect.y,
        x1: entry.rect.x + entry.rect.width,
        y1: entry.rect.y + entry.rect.height,
      };
    }
    const block =
      normalizeUserBbox(entry.measurementBlock ?? undefined) ||
      normalizeUserBbox(entry.bbox ?? undefined) ||
      normalizeUserBbox(meta.bbox as { x0: number; y0: number; x1: number; y1: number } | undefined);
    if (block) meta.measurementBlock = block;
    if (entry.balloonCircle) {
      meta.balloonCircle = entry.balloonCircle;
      meta.balloonGenerated = true;
      meta.balloonUserMoved = entry.action === "link";
    } else if (block) {
      meta.balloonCircle = computeGeneratedBalloonCircle(block);
      meta.balloonGenerated = true;
      if (entry.action === "link") meta.balloonUserMoved = true;
    }
    if (entry.page) meta.page = entry.page;
    meta = clearNeedsMeasurementRerun(meta);
    meta = ensureBalloonCircleOnMeta(meta);

    row.dimensionText = entry.dimensionText || "";
    row.minValue = entry.minValue;
    row.maxValue = entry.maxValue;
    row.source = "manual";
    row.confidence = method === "manual" ? "manual" : "medium";
    row.locked = true;
    row.extractionMetaJson = meta;
    await rowRepo.save(row);

    await histRepo.save(
      histRepo.create({
        planVersionId: version.id,
        planRowId: row.id,
        balloonRef: row.ref,
        oldDimensionText: old.dimensionText,
        newDimensionText: row.dimensionText,
        oldMinValue: old.minValue,
        oldMaxValue: old.maxValue,
        newMinValue: row.minValue,
        newMaxValue: row.maxValue,
        method,
        userId,
        note: entry.action,
      })
    );

    if (entry.rect) {
      await clickRepo.save(
        clickRepo.create({
          planVersionId: version.id,
          planRowId: row.id,
          page: entry.page ?? version.drawingPage ?? 1,
          rectX: String(entry.rect.x),
          rectY: String(entry.rect.y),
          rectWidth: String(entry.rect.width),
          rectHeight: String(entry.rect.height),
          purpose: entry.action,
        })
      );
    }
  }

  return getVersionDetail(jobId, versionId);
}
