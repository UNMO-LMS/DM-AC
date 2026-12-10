import { AppDataSource } from "../config/data-source";
import { CadDimension } from "../entity/CadDimension";
import { ItemCadModel } from "../entity/ItemCadModel";
import {
  extractDimensionsFromStepFile,
  type ExtractedDimensionRow,
  type DimensionExtractionResult,
} from "./cadDimensionExtractor";
import { resolveCadStepOnDisk } from "./cadModelService";

export type SerializedDimensions = {
  holes: SerializedDimensionItem[];
  edges: SerializedDimensionItem[];
  radii: SerializedDimensionItem[];
  faces: SerializedDimensionItem[];
  thickness: SerializedDimensionItem[];
  bounding: SerializedDimensionItem[];
  material: SerializedDimensionItem[];
  annotations: SerializedDimensionItem[];
  properties: DimensionExtractionResult["properties"];
  warnings: string[];
};

export type SerializedDimensionItem = {
  id: number;
  value: number;
  unit: string;
  count: number;
  location: string | null;
  tolerance: string | null;
  featureName: string | null;
  source: string;
  meta: Record<string, unknown> | null;
};

function serializeRow(row: CadDimension): SerializedDimensionItem {
  return {
    id: row.id,
    value: Number(row.value),
    unit: row.unit,
    count: row.count,
    location: row.location,
    tolerance: row.tolerance,
    featureName: row.featureName,
    source: row.source,
    meta: row.meta,
  };
}

export function groupDimensions(rows: CadDimension[]): SerializedDimensions {
  const grouped: SerializedDimensions = {
    holes: [],
    edges: [],
    radii: [],
    faces: [],
    thickness: [],
    bounding: [],
    material: [],
    annotations: [],
    properties: {
      boundingBox: null,
      surfaceAreaMm2: null,
      volumeMm3: null,
      meshCount: 0,
      units: "mm",
    },
    warnings: [],
  };

  for (const row of rows) {
    const item = serializeRow(row);
    switch (row.type) {
      case "hole":
        grouped.holes.push(item);
        break;
      case "edge":
        grouped.edges.push(item);
        break;
      case "radius":
        grouped.radii.push(item);
        break;
      case "face":
        grouped.faces.push(item);
        break;
      case "thickness":
        grouped.thickness.push(item);
        break;
      case "bounding":
        grouped.bounding.push(item);
        break;
      case "material":
        grouped.material.push(item);
        break;
      case "volume":
      case "area":
        grouped.properties.surfaceAreaMm2 =
          row.type === "area" ? Number(row.value) : grouped.properties.surfaceAreaMm2;
        grouped.properties.volumeMm3 =
          row.type === "volume" ? Number(row.value) : grouped.properties.volumeMm3;
        break;
      case "annotation":
        grouped.annotations.push(item);
        break;
      default:
        break;
    }
  }

  const bbox = grouped.bounding;
  if (bbox.length >= 3) {
    const w = bbox.find((b) => b.location === "width");
    const h = bbox.find((b) => b.location === "height");
    const d = bbox.find((b) => b.location === "depth");
    if (w && h && d) {
      grouped.properties.boundingBox = {
        width: w.value,
        height: h.value,
        depth: d.value,
      };
    }
  }

  return grouped;
}

export async function listDimensionsForModel(modelId: number): Promise<CadDimension[]> {
  const repo = AppDataSource.getRepository(CadDimension);
  return repo.find({
    where: { cadModelId: modelId },
    order: { type: "ASC", value: "DESC" },
  });
}

export async function replaceDimensionsForModel(
  modelId: number,
  extracted: ExtractedDimensionRow[],
  warnings: string[]
): Promise<CadDimension[]> {
  const repo = AppDataSource.getRepository(CadDimension);
  await repo.delete({ cadModelId: modelId });

  const entities = extracted.map((row) =>
    repo.create({
      cadModelId: modelId,
      type: row.type,
      value: row.value,
      unit: row.unit || "mm",
      count: row.count ?? 1,
      location: row.location ?? null,
      tolerance: row.tolerance ?? null,
      featureName: row.featureName ?? null,
      source: row.source,
      meta: row.meta ?? null,
    })
  );

  if (warnings.length) {
    entities.push(
      repo.create({
        cadModelId: modelId,
        type: "annotation",
        value: 0,
        unit: "mm",
        count: 1,
        featureName: warnings.join(" "),
        source: "geometry",
        meta: { kind: "warnings", warnings },
      })
    );
  }

  return repo.save(entities);
}

export async function extractAndStoreDimensions(model: ItemCadModel): Promise<SerializedDimensions> {
  const diskPath = resolveCadStepOnDisk(model.stepPath);
  if (!diskPath) {
    return groupDimensions([]);
  }
  const result = await extractDimensionsFromStepFile(diskPath);
  const saved = await replaceDimensionsForModel(model.id, result.rows, result.warnings);
  const grouped = groupDimensions(saved);
  grouped.warnings = result.warnings;
  grouped.properties = { ...grouped.properties, ...result.properties };
  return grouped;
}

export async function getGroupedDimensionsForModel(
  modelId: number
): Promise<SerializedDimensions> {
  const rows = await listDimensionsForModel(modelId);
  const grouped = groupDimensions(rows);
  const warnRow = rows.find((r) => r.meta && (r.meta as any).kind === "warnings");
  if (warnRow?.meta && Array.isArray((warnRow.meta as any).warnings)) {
    grouped.warnings = (warnRow.meta as any).warnings;
  }
  return grouped;
}

export async function addManualDimension(
  modelId: number,
  body: Partial<ExtractedDimensionRow>
): Promise<CadDimension> {
  const repo = AppDataSource.getRepository(CadDimension);
  const row = repo.create({
    cadModelId: modelId,
    type: (body.type as CadDimension["type"]) || "annotation",
    value: Number(body.value) || 0,
    unit: body.unit || "mm",
    count: body.count ?? 1,
    location: body.location ?? null,
    tolerance: body.tolerance ?? null,
    featureName: body.featureName ?? null,
    source: "manual",
    meta: body.meta ?? null,
  });
  return repo.save(row);
}
