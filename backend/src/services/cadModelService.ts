import fs from "fs";
import path from "path";
import { In, EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { ItemCadModel } from "../entity/ItemCadModel";
import { CadMeasurement } from "../entity/CadMeasurement";
import { resolveUploadOnDisk } from "../utils/uploadsPath";

export const CAD_MODEL_PREFIX = "/uploads/items-cad/";
export const CAD_THUMB_PREFIX = "/uploads/items-cad/thumbs/";
export const CAD_ALLOWED_EXTENSIONS = new Set([".step", ".stp"]);

export function inferRevisionFromFileName(fileName: string): string | null {
  const base = fileName.replace(/\.(step|stp)$/i, "");
  const match = base.match(/\b(rev\s*[\w.-]+|r\d+)\b/i);
  return match ? match[0] : null;
}

export function resolveCadStepOnDisk(stepPath: string): string | null {
  if (!stepPath || !stepPath.startsWith(CAD_MODEL_PREFIX) || stepPath.includes("..")) {
    return null;
  }
  return resolveUploadOnDisk(stepPath);
}

export function resolveCadThumbOnDisk(thumbnailPath: string): string | null {
  if (!thumbnailPath || !thumbnailPath.startsWith(CAD_THUMB_PREFIX) || thumbnailPath.includes("..")) {
    return null;
  }
  return resolveUploadOnDisk(thumbnailPath);
}

export function deleteCadFiles(model: ItemCadModel): void {
  const step = resolveCadStepOnDisk(model.stepPath);
  if (step && fs.existsSync(step)) fs.unlinkSync(step);
  if (model.thumbnailPath) {
    const thumb = resolveCadThumbOnDisk(model.thumbnailPath);
    if (thumb && fs.existsSync(thumb)) fs.unlinkSync(thumb);
  }
}

export function serializeCadModel(model: ItemCadModel, itemId: number) {
  return {
    id: model.id,
    itemId: model.itemId,
    fileName: model.fileName,
    stepPath: model.stepPath,
    revision: model.revision,
    fileSize: Number(model.fileSize),
    uploadedAt: model.uploadedAt,
    uploadedBy: model.uploadedBy,
    thumbnailUrl: model.thumbnailPath
      ? `/api/items/${itemId}/cad-models/${model.id}/thumbnail`
      : null,
    rawUrl: `/api/items/${itemId}/cad-models/${model.id}/raw`,
  };
}

export async function listCadModelsForItem(itemId: number): Promise<ItemCadModel[]> {
  const repo = AppDataSource.getRepository(ItemCadModel);
  return repo.find({
    where: { itemId },
    order: { uploadedAt: "DESC" },
  });
}

export async function getCadModelForItem(
  itemId: number,
  modelId: number
): Promise<ItemCadModel | null> {
  const repo = AppDataSource.getRepository(ItemCadModel);
  return repo.findOne({ where: { id: modelId, itemId } });
}

export async function addCadModel(
  itemId: number,
  file: Express.Multer.File,
  userId?: number,
  revision?: string,
  manager?: EntityManager
): Promise<ItemCadModel> {
  const itemRepo = manager ? manager.getRepository(Item) : AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { id: itemId } });
  if (!item) throw new Error("ITEM_NOT_FOUND");

  const stepPath = `${CAD_MODEL_PREFIX}${file.filename}`;
  const stat = fs.statSync(file.path);
  const repo = manager ? manager.getRepository(ItemCadModel) : AppDataSource.getRepository(ItemCadModel);
  const row = repo.create({
    itemId,
    fileName: file.originalname,
    stepPath,
    revision: revision?.trim() || inferRevisionFromFileName(file.originalname),
    fileSize: stat.size,
    uploadedBy: userId ?? null,
  });
  return repo.save(row);
}

export async function replaceCadModelFile(
  model: ItemCadModel,
  file: Express.Multer.File
): Promise<ItemCadModel> {
  deleteCadFiles(model);
  const stepPath = `${CAD_MODEL_PREFIX}${file.filename}`;
  const stat = fs.statSync(file.path);
  model.stepPath = stepPath;
  model.fileName = file.originalname;
  model.fileSize = stat.size;
  model.revision = model.revision || inferRevisionFromFileName(file.originalname);
  model.thumbnailPath = null;
  const repo = AppDataSource.getRepository(ItemCadModel);
  return repo.save(model);
}

export async function updateCadModelRevision(
  model: ItemCadModel,
  revision: string
): Promise<ItemCadModel> {
  model.revision = revision.trim() || null;
  return AppDataSource.getRepository(ItemCadModel).save(model);
}

export async function setCadModelThumbnail(
  model: ItemCadModel,
  thumbDiskPath: string
): Promise<ItemCadModel> {
  if (model.thumbnailPath && model.thumbnailPath !== thumbDiskPath) {
    const old = resolveCadThumbOnDisk(model.thumbnailPath);
    if (old && fs.existsSync(old)) fs.unlinkSync(old);
  }
  model.thumbnailPath = thumbDiskPath;
  return AppDataSource.getRepository(ItemCadModel).save(model);
}

export async function deleteCadModel(itemId: number, modelId: number): Promise<void> {
  const model = await getCadModelForItem(itemId, modelId);
  if (!model) throw new Error("MODEL_NOT_FOUND");
  deleteCadFiles(model);
  await AppDataSource.getRepository(ItemCadModel).remove(model);
}

export async function migrateLegacyCadModelJson(item: Item): Promise<void> {
  const legacy = item.cadModel as {
    stepPath?: string;
    fileName?: string;
    uploadedAt?: string;
    uploadedBy?: number;
  } | null;
  if (!legacy?.stepPath) return;

  const repo = AppDataSource.getRepository(ItemCadModel);
  const existing = await repo.findOne({ where: { itemId: item.id, stepPath: legacy.stepPath } });
  if (existing) return;

  const resolved = resolveCadStepOnDisk(legacy.stepPath);
  let fileSize = 0;
  if (resolved && fs.existsSync(resolved)) {
    fileSize = fs.statSync(resolved).size;
  }

  await repo.save(
    repo.create({
      itemId: item.id,
      fileName: legacy.fileName || "model.stp",
      stepPath: legacy.stepPath,
      revision: inferRevisionFromFileName(legacy.fileName || ""),
      fileSize,
      uploadedAt: legacy.uploadedAt ? new Date(legacy.uploadedAt) : new Date(),
      uploadedBy: legacy.uploadedBy ?? null,
    })
  );
}

export async function ensureLegacyMigrated(itemId: number): Promise<void> {
  const itemRepo = AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { id: itemId } });
  if (!item) return;
  const count = await AppDataSource.getRepository(ItemCadModel).count({ where: { itemId } });
  if (count === 0 && item.cadModel) {
    await migrateLegacyCadModelJson(item);
  }
}

export type CadItemSummary = {
  itemId: number;
  cadModelCount: number;
  thumbnailUrl: string | null;
  latestModelId: number | null;
};

export async function getCadSummaryByItemIds(itemIds: number[]): Promise<Map<number, CadItemSummary>> {
  const map = new Map<number, CadItemSummary>();
  if (!itemIds.length) return map;

  const repo = AppDataSource.getRepository(ItemCadModel);
  const models = await repo.find({
    where: { itemId: In(itemIds) },
    order: { uploadedAt: "DESC" },
  });

  for (const m of models) {
    let entry = map.get(m.itemId);
    if (!entry) {
      entry = {
        itemId: m.itemId,
        cadModelCount: 0,
        thumbnailUrl: m.thumbnailPath
          ? `/api/items/${m.itemId}/cad-models/${m.id}/thumbnail`
          : null,
        latestModelId: m.id,
      };
      map.set(m.itemId, entry);
    }
    entry.cadModelCount += 1;
  }
  return map;
}

export async function listMeasurementsForModel(cadModelId: number) {
  const repo = AppDataSource.getRepository(CadMeasurement);
  return repo.find({
    where: { cadModelId },
    order: { measuredAt: "DESC" },
    take: 50,
  });
}

export async function saveMeasurement(
  itemId: number,
  modelId: number,
  data: {
    point1: { x: number; y: number; z: number };
    point2: { x: number; y: number; z: number };
    distanceMm: number;
  },
  userId?: number
) {
  const model = await getCadModelForItem(itemId, modelId);
  if (!model) throw new Error("MODEL_NOT_FOUND");
  const repo = AppDataSource.getRepository(CadMeasurement);
  const row = repo.create({
    cadModelId: modelId,
    mode: "point_to_point",
    point1: data.point1,
    point2: data.point2,
    distanceMm: data.distanceMm,
    measuredBy: userId ?? null,
  });
  return repo.save(row);
}
