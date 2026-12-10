/**
 * Quotation material-formula BOM costing helpers.
 * Prices on piecesNeeded (quote qty × qtyPerUnit through every BOM level), never bar/billet stock demand.
 */
import { AppDataSource } from "../config/data-source";
import { BOM } from "../entity/BOM";
import { Item } from "../entity/Item";
import {
  computeBilletFormula,
  computeHollowBarFormula,
  computeHexBarFormula,
  computeRoundBarFormula,
  computeSheetFormula,
  isHexMaterialForm,
  isSheetMaterialForm,
  parseNumericSectionProfileMm,
  parseCatalogDimensionMm,
  parseThicknessMm,
  type PriceBasis,
  type SheetPriceBasis,
} from "../utils/materialFormulaCost";

export type BomPieceLine = {
  bom: BOM;
  component: Item;
  /** Pieces of this component required for the quoted parent qty. */
  piecesNeeded: number;
};

function materialFormKind(
  form: string | null | undefined
): "Round Bar" | "Hollow Bar" | "Billet" | "Hex" | "Sheet" | null {
  const f = String(form || "").toLowerCase();
  if (isHexMaterialForm(form)) return "Hex";
  if (isSheetMaterialForm(form)) return "Sheet";
  if (f.includes("hollow")) return "Hollow Bar";
  if (f.includes("billet") || f.includes("block")) return "Billet";
  if (f.includes("round")) return "Round Bar";
  return null;
}

/** True when BOM row has formula inputs (not merely a catalog material). */
export function isFormulaConfiguredBom(bom: BOM, component: Item): boolean {
  if (!materialFormKind(component.material_form)) return false;
  if (bom.pricePerKg != null && Number(bom.pricePerKg) > 0) return true;
  if (bom.densityGCm3 != null && Number(bom.densityGCm3) > 0) return true;
  if (bom.formulaQty != null) return true;
  if (bom.baseUnitPrice != null) return true;
  return false;
}

/**
 * Multi-level BOM walk: piecesNeeded = product of quantityPerUnit along the path × rootQty.
 * Does not call stock util (bars/billets).
 */
export async function explodeBomPiecesForPricing(
  rootItemId: number,
  rootQty: number
): Promise<BomPieceLine[]> {
  const bomRepo = AppDataSource.getRepository(BOM);
  const out: BomPieceLine[] = [];
  const visiting = new Set<number>();

  async function walk(parentItemId: number, parentPieces: number): Promise<void> {
    if (parentPieces <= 0) return;
    if (visiting.has(parentItemId)) return;
    visiting.add(parentItemId);

    const entries = await bomRepo.find({
      where: { parentItemId },
      relations: ["componentItem"],
      order: { createdAt: "ASC" },
    });

    for (const bom of entries) {
      const component = bom.componentItem;
      if (!component) continue;
      const qtyPer = Number(bom.quantityPerUnit) || 0;
      const piecesNeeded = parentPieces * qtyPer;
      out.push({ bom, component, piecesNeeded });

      const childHasBom = await bomRepo.count({ where: { parentItemId: component.id } });
      if (childHasBom > 0) {
        await walk(component.id, piecesNeeded);
      }
    }

    visiting.delete(parentItemId);
  }

  await walk(rootItemId, Math.max(0, Number(rootQty) || 0));
  return out;
}

/**
 * Full-precision formula line cost for piecesNeeded.
 * Returns null when formula cannot run (caller falls back to stored unit price).
 */
export function computeFormulaLineCostFull(
  bom: BOM,
  component: Item,
  piecesNeeded: number
): number | null {
  const kind = materialFormKind(component.material_form);
  if (!kind) return null;

  const qty = Math.max(1, Math.round(Number(piecesNeeded) || 0));
  const density =
    bom.densityGCm3 != null && Number(bom.densityGCm3) > 0
      ? Number(bom.densityGCm3)
      : component.material_density != null
        ? Number(component.material_density)
        : 0;
  const price = bom.pricePerKg != null ? Number(bom.pricePerKg) : 0;
  const stockLengthMm =
    bom.stockLengthMm != null && Number(bom.stockLengthMm) > 0
      ? Number(bom.stockLengthMm)
      : component.stock_length != null
        ? Number(component.stock_length)
        : 0;
  const minReusableMm =
    bom.minReusableMm != null && Number(bom.minReusableMm) > 0
      ? Number(bom.minReusableMm)
      : 300;
  const lengthPerPieceMm = bom.cutLength != null ? Number(bom.cutLength) : 0;
  const facing = bom.facingAllowance != null ? Number(bom.facingAllowance) : 2;
  const kerf = bom.kerfAllowance != null ? Number(bom.kerfAllowance) : 3;
  const allowanceMm = facing + kerf;
  const od =
    bom.barOuterDiameter != null
      ? Number(bom.barOuterDiameter)
      : component.outer_diameter != null
        ? Number(component.outer_diameter)
        : 0;
  const id =
    bom.barInnerDiameter != null
      ? Number(bom.barInnerDiameter)
      : component.inner_diameter != null
        ? Number(component.inner_diameter)
        : 0;

  if (kind === "Hex") {
    const numericAf = parseNumericSectionProfileMm(
      bom.sectionProfile != null ? bom.sectionProfile : component.section_profile
    );
    const sectionArea =
      bom.sectionAreaMm2 != null && Number(bom.sectionAreaMm2) > 0
        ? Number(bom.sectionAreaMm2)
        : null;
    if (!(price > 0) || !(lengthPerPieceMm > 0)) return null;
    if (numericAf == null && !(sectionArea != null && sectionArea > 0)) return null;
    const r = computeHexBarFormula({
      numericAfMm: numericAf ?? bom.sectionProfile ?? component.section_profile,
      sectionAreaMm2: sectionArea,
      lengthPerPieceMm,
      facingMm: facing,
      kerfMm: kerf,
      densityGcm3: density,
      pricePerKg: price,
      stockLengthMm,
      qty,
      minReusableMm,
    });
    return r.blocked ? null : r.lineCost;
  }

  if (kind === "Sheet") {
    const partL = bom.partLength != null ? Number(bom.partLength) : 0;
    const partW = bom.partWidth != null ? Number(bom.partWidth) : 0;
    const sheetL = parseCatalogDimensionMm(component.length) ?? 0;
    const sheetW = parseCatalogDimensionMm(component.width) ?? 0;
    const thicknessMm = parseThicknessMm(component.thickness);
    const kerf = bom.kerfAllowance != null ? Number(bom.kerfAllowance) : 1.5;
    const spacing = bom.partSpacing != null ? Number(bom.partSpacing) : 5;
    const margin = bom.borderMargin != null ? Number(bom.borderMargin) : 10;
    const price = bom.pricePerKg != null ? Number(bom.pricePerKg) : 0;
    const priceBasis: SheetPriceBasis =
      bom.priceBasis === "per_sheet" ? "per_sheet" : "per_kg";
    const density =
      bom.densityGCm3 != null && Number(bom.densityGCm3) > 0
        ? Number(bom.densityGCm3)
        : component.material_density != null
          ? Number(component.material_density)
          : 0;
    if (!(partL > 0) || !(partW > 0) || !(price > 0)) return null;
    const r = computeSheetFormula({
      partLengthMm: partL,
      partWidthMm: partW,
      sheetLengthMm: sheetL,
      sheetWidthMm: sheetW,
      thicknessMm,
      kerfMm: kerf,
      spacingMm: spacing,
      borderMarginMm: margin,
      densityGcm3: density,
      price,
      priceBasis,
      qty,
      partsPerSheetOverride:
        bom.partsPerSheetOverride != null && Number(bom.partsPerSheetOverride) > 0
          ? Number(bom.partsPerSheetOverride)
          : null,
    });
    return r.blocked ? null : r.lineCost;
  }

  if (kind === "Round Bar") {
    if (!(price > 0) || !(density > 0) || !(od > 0) || !(lengthPerPieceMm > 0)) return null;
    const r = computeRoundBarFormula({
      odMm: od,
      lengthPerPieceMm,
      allowanceMm,
      densityGcm3: density,
      pricePerKg: price,
      stockLengthMm,
      qty,
      minReusableMm,
    });
    return r.blocked ? null : r.lineCost;
  }

  if (kind === "Hollow Bar") {
    if (!(price > 0) || !(density > 0) || !(od > 0) || !(lengthPerPieceMm > 0)) return null;
    const r = computeHollowBarFormula({
      odMm: od,
      idMm: id,
      lengthPerPieceMm,
      allowanceMm,
      densityGcm3: density,
      pricePerKg: price,
      stockLengthMm,
      qty,
      minReusableMm,
    });
    return r.blocked ? null : r.lineCost;
  }

  // Billet
  const x =
    bom.billetXMm != null
      ? Number(bom.billetXMm)
      : component.length != null
        ? Number(component.length)
        : 0;
  const y =
    bom.billetYMm != null
      ? Number(bom.billetYMm)
      : component.width != null
        ? Number(component.width)
        : 0;
  const z =
    bom.billetZMm != null
      ? Number(bom.billetZMm)
      : component.height != null
        ? Number(component.height)
        : 0;
  const cleanup =
    bom.cleanupAllowance != null ? Number(bom.cleanupAllowance) : 3;
  const priceBasis: PriceBasis =
    bom.priceBasis === "per_billet" ? "per_billet" : "per_kg";
  if (!(price > 0) || !(x > 0) || !(lengthPerPieceMm > 0)) return null;

  const r = computeBilletFormula({
    xMm: x,
    yMm: y,
    zMm: z,
    finishedLengthMm: lengthPerPieceMm,
    cleanupAllowanceMm: cleanup,
    densityGcm3: density,
    price,
    priceBasis,
    qty,
    partsPerBilletOverride:
      bom.partsPerBillet != null && Number(bom.partsPerBillet) > 0
        ? Number(bom.partsPerBillet)
        : null,
    blockMode: bom.blockMode,
  });
  return r.blocked ? null : r.lineCost;
}
