import { Request, Response } from "express";
import fs from "fs";
import path from "path";
import {
  addCadModel,
  deleteCadModel,
  ensureLegacyMigrated,
  getCadModelForItem,
  listCadModelsForItem,
  replaceCadModelFile,
  resolveCadStepOnDisk,
  resolveCadThumbOnDisk,
  serializeCadModel,
  setCadModelThumbnail,
  CAD_THUMB_PREFIX,
  updateCadModelRevision,
  getCadSummaryByItemIds,
  listMeasurementsForModel,
  saveMeasurement,
  type CadItemSummary,
} from "../services/cadModelService";
import {
  addManualDimension,
  extractAndStoreDimensions,
  getGroupedDimensionsForModel,
} from "../services/cadDimensionService";

function parseItemId(req: Request): number | null {
  const id = Number(req.params.id);
  return Number.isNaN(id) ? null : id;
}

function parseModelId(req: Request): number | null {
  const id = Number(req.params.modelId);
  return Number.isNaN(id) ? null : id;
}

export const listItemCadModels = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    if (!itemId) return res.status(400).json({ ok: false, message: "Invalid item id" });

    await ensureLegacyMigrated(itemId);
    const models = await listCadModelsForItem(itemId);
    return res.json({
      ok: true,
      cadModels: models.map((m) => serializeCadModel(m, itemId)),
    });
  } catch (err: any) {
    console.error("listItemCadModels:", err);
    return res.status(500).json({ ok: false, message: "Failed to list CAD models" });
  }
};

export const uploadItemCadModelFile = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    if (!itemId) return res.status(400).json({ ok: false, message: "Invalid item id" });
    if (!req.file) return res.status(400).json({ ok: false, message: "No file uploaded" });

    const userId = (req as any).userId as number | undefined;
    const revision = typeof req.body?.revision === "string" ? req.body.revision : undefined;
    const model = await addCadModel(itemId, req.file, userId, revision);
    let dimensions = null;
    try {
      dimensions = await extractAndStoreDimensions(model);
    } catch (extractErr) {
      console.warn("CAD dimension extraction failed on upload:", extractErr);
    }
    return res.json({
      ok: true,
      cadModel: serializeCadModel(model, itemId),
      dimensions,
      dimensionWarnings: dimensions?.warnings || [],
    });
  } catch (err: any) {
    if (err.message === "ITEM_NOT_FOUND") {
      if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(404).json({ ok: false, message: "Item not found" });
    }
    console.error("uploadItemCadModelFile:", err);
    return res.status(500).json({ ok: false, message: "Failed to upload CAD model" });
  }
};

export const replaceItemCadModelFile = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }
    if (!req.file) return res.status(400).json({ ok: false, message: "No file uploaded" });

    const model = await getCadModelForItem(itemId, modelId);
    if (!model) {
      if (req.file.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(404).json({ ok: false, message: "CAD model not found" });
    }

    const updated = await replaceCadModelFile(model, req.file);
    let dimensions = null;
    try {
      dimensions = await extractAndStoreDimensions(updated);
    } catch (extractErr) {
      console.warn("CAD dimension extraction failed on replace:", extractErr);
    }
    return res.json({
      ok: true,
      cadModel: serializeCadModel(updated, itemId),
      dimensions,
      dimensionWarnings: dimensions?.warnings || [],
    });
  } catch (err: any) {
    console.error("replaceItemCadModelFile:", err);
    return res.status(500).json({ ok: false, message: "Failed to replace CAD model" });
  }
};

export const getItemCadModelRawById = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }

    const model = await getCadModelForItem(itemId, modelId);
    if (!model) return res.status(404).json({ ok: false, message: "CAD model not found" });

    const resolved = resolveCadStepOnDisk(model.stepPath);
    if (!resolved || !fs.existsSync(resolved)) {
      return res.status(404).json({ ok: false, message: "CAD file not found" });
    }

    const ext = path.extname(resolved).toLowerCase();
    const mime = ext === ".stp" || ext === ".step" ? "application/step" : "application/octet-stream";
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Disposition", `inline; filename="${model.fileName || "model.stp"}"`);
    return res.sendFile(resolved);
  } catch (err: any) {
    console.error("getItemCadModelRawById:", err);
    return res.status(500).json({ ok: false, message: "Failed to load CAD model" });
  }
};

export const getItemCadModelThumbnail = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }

    const model = await getCadModelForItem(itemId, modelId);
    if (!model?.thumbnailPath) {
      return res.status(404).json({ ok: false, message: "Thumbnail not found" });
    }

    const resolved = resolveCadThumbOnDisk(model.thumbnailPath);
    if (!resolved || !fs.existsSync(resolved)) {
      return res.status(404).json({ ok: false, message: "Thumbnail file not found" });
    }

    res.setHeader("Content-Type", "image/png");
    return res.sendFile(resolved);
  } catch (err: any) {
    console.error("getItemCadModelThumbnail:", err);
    return res.status(500).json({ ok: false, message: "Failed to load thumbnail" });
  }
};

export const uploadItemCadModelThumbnail = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }
    if (!req.file) return res.status(400).json({ ok: false, message: "No thumbnail uploaded" });

    const model = await getCadModelForItem(itemId, modelId);
    if (!model) {
      if (req.file.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(404).json({ ok: false, message: "CAD model not found" });
    }

    const thumbPath = `${CAD_THUMB_PREFIX}${req.file.filename}`;
    const updated = await setCadModelThumbnail(model, thumbPath);
    return res.json({ ok: true, cadModel: serializeCadModel(updated, itemId) });
  } catch (err: any) {
    console.error("uploadItemCadModelThumbnail:", err);
    return res.status(500).json({ ok: false, message: "Failed to save thumbnail" });
  }
};

export const deleteItemCadModelById = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }

    await deleteCadModel(itemId, modelId);
    return res.json({ ok: true });
  } catch (err: any) {
    if (err.message === "MODEL_NOT_FOUND") {
      return res.status(404).json({ ok: false, message: "CAD model not found" });
    }
    console.error("deleteItemCadModelById:", err);
    return res.status(500).json({ ok: false, message: "Failed to delete CAD model" });
  }
};

export const getItemsCadSummary = async (req: Request, res: Response) => {
  try {
    const raw = String(req.query.ids || "");
    const itemIds = raw
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0);
    if (!itemIds.length) {
      return res.json({ ok: true, summary: {} });
    }
    const map = await getCadSummaryByItemIds(itemIds);
    const summary: Record<string, CadItemSummary> = {};
    map.forEach((v, k) => {
      summary[String(k)] = v;
    });
    return res.json({ ok: true, summary });
  } catch (err: any) {
    console.error("getItemsCadSummary:", err);
    return res.status(500).json({ ok: false, message: "Failed to load CAD summary" });
  }
};

export const listCadModelMeasurements = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }
    const model = await getCadModelForItem(itemId, modelId);
    if (!model) return res.status(404).json({ ok: false, message: "CAD model not found" });

    const rows = await listMeasurementsForModel(modelId);
    return res.json({
      ok: true,
      measurements: rows.map((r) => ({
        id: r.id,
        mode: r.mode,
        point1: r.point1,
        point2: r.point2,
        distanceMm: Number(r.distanceMm),
        measuredAt: r.measuredAt,
      })),
    });
  } catch (err: any) {
    console.error("listCadModelMeasurements:", err);
    return res.status(500).json({ ok: false, message: "Failed to list measurements" });
  }
};

export const createCadModelMeasurement = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }
    const { point1, point2, distance_mm: distanceMm } = req.body || {};
    if (!point1 || !point2 || distanceMm == null) {
      return res.status(400).json({ ok: false, message: "point1, point2, and distance_mm are required" });
    }
    const userId = (req as any).userId as number | undefined;
    const row = await saveMeasurement(
      itemId,
      modelId,
      { point1, point2, distanceMm: Number(distanceMm) },
      userId
    );
    return res.json({
      ok: true,
      measurement: {
        id: row.id,
        distanceMm: Number(row.distanceMm),
        point1: row.point1,
        point2: row.point2,
        measuredAt: row.measuredAt,
      },
    });
  } catch (err: any) {
    if (err.message === "MODEL_NOT_FOUND") {
      return res.status(404).json({ ok: false, message: "CAD model not found" });
    }
    console.error("createCadModelMeasurement:", err);
    return res.status(500).json({ ok: false, message: "Failed to save measurement" });
  }
};

export const getCadModelDimensions = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }
    const model = await getCadModelForItem(itemId, modelId);
    if (!model) return res.status(404).json({ ok: false, message: "CAD model not found" });

    let dimensions = await getGroupedDimensionsForModel(modelId);
    const hasFeatures =
      dimensions.holes.length +
        dimensions.edges.length +
        dimensions.radii.length +
        dimensions.bounding.length >
      0;
    if (!hasFeatures) {
      try {
        dimensions = await extractAndStoreDimensions(model);
      } catch (e) {
        console.warn("Lazy CAD dimension extract failed:", e);
      }
    }
    return res.json({ ok: true, dimensions });
  } catch (err: any) {
    console.error("getCadModelDimensions:", err);
    return res.status(500).json({ ok: false, message: "Failed to load dimensions" });
  }
};

export const reparseCadModelDimensions = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }
    const model = await getCadModelForItem(itemId, modelId);
    if (!model) return res.status(404).json({ ok: false, message: "CAD model not found" });

    const dimensions = await extractAndStoreDimensions(model);
    return res.json({ ok: true, dimensions });
  } catch (err: any) {
    console.error("reparseCadModelDimensions:", err);
    return res.status(500).json({ ok: false, message: "Failed to extract dimensions" });
  }
};

export const upsertCadModelDimension = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }
    const model = await getCadModelForItem(itemId, modelId);
    if (!model) return res.status(404).json({ ok: false, message: "CAD model not found" });

    const row = await addManualDimension(modelId, req.body || {});
    const dimensions = await getGroupedDimensionsForModel(modelId);
    return res.json({
      ok: true,
      dimension: {
        id: row.id,
        type: row.type,
        value: Number(row.value),
        unit: row.unit,
        count: row.count,
        featureName: row.featureName,
      },
      dimensions,
    });
  } catch (err: any) {
    console.error("upsertCadModelDimension:", err);
    return res.status(500).json({ ok: false, message: "Failed to save dimension" });
  }
};

export const patchItemCadModel = async (req: Request, res: Response) => {
  try {
    const itemId = parseItemId(req);
    const modelId = parseModelId(req);
    if (!itemId || !modelId) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }

    const model = await getCadModelForItem(itemId, modelId);
    if (!model) return res.status(404).json({ ok: false, message: "CAD model not found" });

    if (typeof req.body?.revision === "string") {
      const updated = await updateCadModelRevision(model, req.body.revision);
      return res.json({ ok: true, cadModel: serializeCadModel(updated, itemId) });
    }

    return res.status(400).json({ ok: false, message: "No valid fields to update" });
  } catch (err: any) {
    console.error("patchItemCadModel:", err);
    return res.status(500).json({ ok: false, message: "Failed to update CAD model" });
  }
};
