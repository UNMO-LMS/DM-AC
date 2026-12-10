/** Pure BOM material formula helpers — Round / Hollow / Billet. No React. */

export const PI_DISPLAY_DP = 4;
export const WEIGHT_DISPLAY_DP = 5;
export const UNIT_PRICE_DISPLAY_DP = 4;
export const UNIT_PRICE_STORE_DP = 4;
export const DEFAULT_MIN_REUSABLE_MM = 300;
export const DEFAULT_BAR_FACING_MM = 2;
export const DEFAULT_BAR_KERF_MM = 3;
export const DEFAULT_BILLET_CLEANUP_MM = 3;

export type PriceBasis = "per_kg" | "per_billet" | "per_sheet";
export type SheetPriceBasis = "per_kg" | "per_sheet";

export const DEFAULT_SHEET_KERF_MM = 1.5;
export const DEFAULT_SHEET_SPACING_MM = 5;
export const DEFAULT_SHEET_BORDER_MARGIN_MM = 10;

export function roundDisplay(n: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round((Number(n) || 0) * f) / f;
}

export function storeUnitPrice(unitPrice: number): number {
  return roundDisplay(unitPrice, UNIT_PRICE_STORE_DP);
}

export function formatWeightKg(weightKg: number): string {
  return roundDisplay(weightKg, WEIGHT_DISPLAY_DP).toFixed(WEIGHT_DISPLAY_DP);
}

export function formatUnitPrice(amount: number): string {
  return roundDisplay(amount, UNIT_PRICE_DISPLAY_DP).toFixed(UNIT_PRICE_DISPLAY_DP);
}

export function formatMoney2(amount: number): string {
  return roundDisplay(amount, 2).toFixed(2);
}

export function roundMoney2(n: number): number {
  return roundDisplay(n, 2);
}

export function lineCost(unitPrice: number, qty: number): number {
  return (Number(unitPrice) || 0) * (Number(qty) || 0);
}

export function clampPieceQty(raw: unknown): number {
  const n = Math.round(Number(raw) || 0);
  return Math.max(1, Number.isFinite(n) ? n : 1);
}

export function formatPi(): string {
  return Math.PI.toFixed(PI_DISPLAY_DP);
}

export function isCatalogPricePerKg(uom?: string | null): boolean {
  const v = String(uom || "").trim().toLowerCase();
  if (!v) return false;
  return /^(kg|kgs|kilogram|kilograms)$/i.test(v);
}

export function isCatalogPricePerPiece(uom?: string | null): boolean {
  const v = String(uom || "").trim().toLowerCase();
  if (!v) return false;
  return /^(pcs?|pieces?|ea|each|unit|units|bar|bars)$/i.test(v);
}

export function circleAreaMm2(diameterMm: number): number {
  const r = Math.max(0, Number(diameterMm) || 0) / 2;
  return Math.PI * r * r;
}

export function ringAreaMm2(odMm: number, idMm: number): number {
  return Math.max(0, circleAreaMm2(odMm) - circleAreaMm2(idMm));
}

/** ID = OD − 2 × wall (when wall known). */
export function deriveIdFromWall(odMm: number, wallMm: number): number {
  return Math.max(0, Number(odMm) || 0) - 2 * Math.max(0, Number(wallMm) || 0);
}

/** Wall = (OD − ID) / 2. */
export function deriveWallFromId(odMm: number, idMm: number): number {
  return Math.max(0, (Number(odMm) || 0) - (Number(idMm) || 0)) / 2;
}

/** True for Hex, Hex / Profile Bar, Hex / Structural Profile, etc. */
export function isHexMaterialForm(form: string | null | undefined): boolean {
  const f = String(form || "").toLowerCase();
  return f === "hex" || f.startsWith("hex /");
}

export function isSheetMaterialForm(form: string | null | undefined): boolean {
  const f = String(form || "").toLowerCase().trim();
  return f === "sheet" || f === "sheet / plate" || f.startsWith("sheet/");
}

/** v1: numeric mm only (optional trailing "mm", commas). */
export function parseCatalogDimensionMm(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  const s = String(raw).trim().replace(/,/g, "").replace(/mm$/i, "").trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** @alias parseCatalogDimensionMm */
export function parseThicknessMm(raw: unknown): number | null {
  return parseCatalogDimensionMm(raw);
}

export function sheetGrossPartDimensions(
  partLengthMm: number,
  partWidthMm: number,
  spacingMm: number = DEFAULT_SHEET_SPACING_MM,
  kerfMm: number = DEFAULT_SHEET_KERF_MM
): { grossLength: number; grossWidth: number; footprintMm2: number } {
  const l = Math.max(0, Number(partLengthMm) || 0);
  const w = Math.max(0, Number(partWidthMm) || 0);
  const s = Math.max(0, Number(spacingMm) || 0);
  const k = Math.max(0, Number(kerfMm) || 0);
  const grossLength = l > 0 ? l + s + k : 0;
  const grossWidth = w > 0 ? w + s + k : 0;
  const footprintMm2 = grossLength * grossWidth;
  return { grossLength, grossWidth, footprintMm2 };
}

export function sheetGridFitCount(
  usableLengthMm: number,
  usableWidthMm: number,
  grossLength: number,
  grossWidth: number
): number {
  if (usableLengthMm <= 0 || usableWidthMm <= 0 || grossLength <= 0 || grossWidth <= 0) {
    return 0;
  }
  const count1 =
    Math.floor(usableLengthMm / grossLength) * Math.floor(usableWidthMm / grossWidth);
  const count2 =
    Math.floor(usableLengthMm / grossWidth) * Math.floor(usableWidthMm / grossLength);
  return Math.max(count1, count2);
}

/**
 * Strict numeric A/F (mm). Rejects descriptive profiles such as "IPE 100".
 */
export function parseNumericSectionProfileMm(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  const s = String(raw).trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Regular hexagon area from across-flats: (√3/2) × A/F² */
export function hexAreaMm2FromAf(afMm: number): number {
  const af = Math.max(0, Number(afMm) || 0);
  if (af <= 0) return 0;
  return (Math.sqrt(3) / 2) * af * af;
}

export function resolveHexCrossSectionAreaMm2(opts: {
  numericAfMm?: number | null;
  sectionAreaMm2?: number | null;
}): { areaMm2: number; fromOverride: boolean } {
  const override =
    opts.sectionAreaMm2 != null && Number(opts.sectionAreaMm2) > 0
      ? Number(opts.sectionAreaMm2)
      : 0;
  if (override > 0) return { areaMm2: override, fromOverride: true };
  const af = opts.numericAfMm != null && Number(opts.numericAfMm) > 0 ? Number(opts.numericAfMm) : 0;
  if (af > 0) return { areaMm2: hexAreaMm2FromAf(af), fromOverride: false };
  return { areaMm2: 0, fromOverride: false };
}

export interface BarScrapInput {
  stockLengthMm: number;
  cutLengthMm: number;
  qty: number;
  minReusableMm: number;
  /** Cross-section area mm² (solid or ring). */
  areaMm2: number;
  densityGcm3: number;
  pricePerKg: number;
}

export interface BarScrapResult {
  piecesPerBar: number;
  fullBars: number;
  lastBarParts: number;
  leftoverFullBarMm: number;
  leftoverLastBarMm: number;
  scrapLengthMm: number;
  scrapWeightKg: number;
  scrapCost: number;
  scrapSharePerPiece: number;
  blocked: boolean;
  blockReason: string | null;
}

/**
 * Scrap leftovers shorter than min reusable are charged; longer return to stock (not charged).
 */
export function computeBarScrap(i: BarScrapInput): BarScrapResult {
  const stock = Math.max(0, Number(i.stockLengthMm) || 0);
  const cut = Math.max(0, Number(i.cutLengthMm) || 0);
  const qty = clampPieceQty(i.qty);
  const minReusable = Math.max(0, Number(i.minReusableMm) || 0);
  const area = Math.max(0, Number(i.areaMm2) || 0);
  const density = Math.max(0, Number(i.densityGcm3) || 0);
  const pricePerKg = Math.max(0, Number(i.pricePerKg) || 0);

  if (!(cut > 0) || !(stock > 0)) {
    return {
      piecesPerBar: 0,
      fullBars: 0,
      lastBarParts: 0,
      leftoverFullBarMm: 0,
      leftoverLastBarMm: 0,
      scrapLengthMm: 0,
      scrapWeightKg: 0,
      scrapCost: 0,
      scrapSharePerPiece: 0,
      blocked: true,
      blockReason: "Stock length and cut length required",
    };
  }

  const piecesPerBar = Math.floor(stock / cut);
  if (piecesPerBar < 1) {
    return {
      piecesPerBar: 0,
      fullBars: 0,
      lastBarParts: 0,
      leftoverFullBarMm: 0,
      leftoverLastBarMm: 0,
      scrapLengthMm: 0,
      scrapWeightKg: 0,
      scrapCost: 0,
      scrapSharePerPiece: 0,
      blocked: true,
      blockReason: "Cut length exceeds stock length (P < 1)",
    };
  }

  const fullBars = Math.floor(qty / piecesPerBar);
  const lastBarParts = qty % piecesPerBar;
  const leftoverFullBarMm = stock - piecesPerBar * cut;
  const leftoverLastBarMm = lastBarParts > 0 ? stock - lastBarParts * cut : 0;

  let scrapLengthMm = 0;
  if (fullBars > 0 && leftoverFullBarMm < minReusable) {
    scrapLengthMm += leftoverFullBarMm * fullBars;
  }
  if (lastBarParts > 0 && leftoverLastBarMm < minReusable) {
    scrapLengthMm += leftoverLastBarMm;
  }

  const scrapWeightKg = (scrapLengthMm * area * density) / 1e6;
  const scrapCost = scrapWeightKg * pricePerKg;
  const scrapSharePerPiece = scrapCost / qty;

  return {
    piecesPerBar,
    fullBars,
    lastBarParts,
    leftoverFullBarMm,
    leftoverLastBarMm,
    scrapLengthMm,
    scrapWeightKg,
    scrapCost,
    scrapSharePerPiece,
    blocked: false,
    blockReason: null,
  };
}

export interface RoundBarFormulaInput {
  odMm: number;
  lengthPerPieceMm: number;
  allowanceMm: number;
  densityGcm3: number;
  pricePerKg: number;
  stockLengthMm: number;
  qty: number;
  minReusableMm?: number;
}

export interface RoundBarFormulaResult {
  cutLengthMm: number;
  rMm: number;
  areaMm2: number;
  weightKg: number;
  materialPerPiece: number;
  scrap: BarScrapResult;
  baseUnitPrice: number;
  scrapCost: number;
  unitPrice: number;
  lineCost: number;
  blocked: boolean;
  blockReason: string | null;
}

export function computeRoundBarFormula(i: RoundBarFormulaInput): RoundBarFormulaResult {
  const odMm = Math.max(0, Number(i.odMm) || 0);
  const lengthPerPieceMm = Math.max(0, Number(i.lengthPerPieceMm) || 0);
  const allowanceMm = Math.max(0, Number(i.allowanceMm) || 0);
  const densityGcm3 = Math.max(0, Number(i.densityGcm3) || 0);
  const pricePerKg = Math.max(0, Number(i.pricePerKg) || 0);
  const qty = clampPieceQty(i.qty);
  const minReusableMm =
    i.minReusableMm != null && Number(i.minReusableMm) > 0
      ? Number(i.minReusableMm)
      : DEFAULT_MIN_REUSABLE_MM;

  const cutLengthMm = lengthPerPieceMm + allowanceMm;
  const rMm = odMm / 2;
  const areaMm2 = circleAreaMm2(odMm);
  const weightKg = (areaMm2 * cutLengthMm * densityGcm3) / 1e6;
  const materialPerPiece = weightKg * pricePerKg;

  let blocked = false;
  let blockReason: string | null = null;
  if (!(odMm > 0)) {
    blocked = true;
    blockReason = "OD required";
  } else if (!(lengthPerPieceMm > 0)) {
    blocked = true;
    blockReason = "Length per piece required";
  } else if (!(densityGcm3 > 0)) {
    blocked = true;
    blockReason = "Density required";
  } else if (!(pricePerKg > 0)) {
    blocked = true;
    blockReason = "Price per kg required";
  }

  const scrap = computeBarScrap({
    stockLengthMm: i.stockLengthMm,
    cutLengthMm,
    qty,
    minReusableMm,
    areaMm2,
    densityGcm3,
    pricePerKg,
  });

  if (!blocked && scrap.blocked) {
    blocked = true;
    blockReason = scrap.blockReason;
  }

  const baseUnitPrice = materialPerPiece;
  const scrapCost = scrap.scrapCost;
  const unitPrice = blocked ? 0 : materialPerPiece + scrap.scrapSharePerPiece;
  const line = blocked ? 0 : unitPrice * qty;

  return {
    cutLengthMm,
    rMm,
    areaMm2,
    weightKg,
    materialPerPiece,
    scrap,
    baseUnitPrice,
    scrapCost,
    unitPrice,
    lineCost: line,
    blocked,
    blockReason,
  };
}

export interface HexBarFormulaInput {
  numericAfMm?: number | string | null;
  sectionAreaMm2?: number | null;
  lengthPerPieceMm: number;
  facingMm?: number;
  kerfMm?: number;
  densityGcm3: number;
  pricePerKg: number;
  stockLengthMm: number;
  qty: number;
  minReusableMm?: number;
}

export interface HexBarFormulaResult {
  cutLengthMm: number;
  allowanceMm: number;
  areaMm2: number;
  areaFromOverride: boolean;
  weightKg: number;
  materialPerPiece: number;
  scrap: BarScrapResult;
  baseUnitPrice: number;
  scrapCost: number;
  unitPrice: number;
  lineCost: number;
  blocked: boolean;
  blockReason: string | null;
}

export function computeHexBarFormula(i: HexBarFormulaInput): HexBarFormulaResult {
  const lengthPerPieceMm = Math.max(0, Number(i.lengthPerPieceMm) || 0);
  const facingMm = Math.max(0, Number(i.facingMm ?? 2) || 0);
  const kerfMm = Math.max(0, Number(i.kerfMm ?? 3) || 0);
  const allowanceMm = facingMm + kerfMm;
  const densityGcm3 = Math.max(0, Number(i.densityGcm3) || 0);
  const pricePerKg = Math.max(0, Number(i.pricePerKg) || 0);
  const qty = clampPieceQty(i.qty);
  const minReusableMm =
    i.minReusableMm != null && Number(i.minReusableMm) > 0
      ? Number(i.minReusableMm)
      : DEFAULT_MIN_REUSABLE_MM;

  const numericAf = parseNumericSectionProfileMm(i.numericAfMm);
  const { areaMm2, fromOverride: areaFromOverride } = resolveHexCrossSectionAreaMm2({
    numericAfMm: numericAf,
    sectionAreaMm2: i.sectionAreaMm2,
  });

  const cutLengthMm = lengthPerPieceMm + allowanceMm;
  const weightKg = (areaMm2 * cutLengthMm * densityGcm3) / 1e6;
  const materialPerPiece = weightKg * pricePerKg;

  let blocked = false;
  let blockReason: string | null = null;
  if (numericAf == null && !(Number(i.sectionAreaMm2) > 0)) {
    blocked = true;
    blockReason =
      parseNumericSectionProfileMm(i.numericAfMm) === null &&
        i.numericAfMm != null &&
        String(i.numericAfMm).trim() !== ""
        ? "Section area (mm²) required when A/F is not numeric"
        : "A/F (mm) or section area (mm²) required";
  } else if (!(areaMm2 > 0)) {
    blocked = true;
    blockReason = "Cross-section area required";
  } else if (!(lengthPerPieceMm > 0)) {
    blocked = true;
    blockReason = "Length per piece required";
  } else if (!(densityGcm3 > 0)) {
    blocked = true;
    blockReason = "Density required";
  } else if (!(pricePerKg > 0)) {
    blocked = true;
    blockReason = "Price per kg required";
  }

  const scrap = computeBarScrap({
    stockLengthMm: i.stockLengthMm,
    cutLengthMm,
    qty,
    minReusableMm,
    areaMm2,
    densityGcm3,
    pricePerKg,
  });

  if (!blocked && scrap.blocked) {
    blocked = true;
    blockReason = scrap.blockReason;
  }

  const baseUnitPrice = materialPerPiece;
  const scrapCost = scrap.scrapCost;
  const unitPrice = blocked ? 0 : materialPerPiece + scrap.scrapSharePerPiece;
  const line = blocked ? 0 : unitPrice * qty;

  return {
    cutLengthMm,
    allowanceMm,
    areaMm2,
    areaFromOverride,
    weightKg,
    materialPerPiece,
    scrap,
    baseUnitPrice,
    scrapCost,
    unitPrice,
    lineCost: line,
    blocked,
    blockReason,
  };
}

/** @deprecated use computeRoundBarFormula — kept for older imports */
export function computeRoundBar(i: {
  odMm: number;
  lengthPerPieceMm: number;
  allowanceMm: number;
  densityGcm3: number;
  pricePerKg: number;
}): {
  cutLengthMm: number;
  rMm: number;
  volumeMm3: number;
  weightKg: number;
  unitPrice: number;
} {
  const r = computeRoundBarFormula({
    ...i,
    stockLengthMm: 0,
    qty: 1,
    minReusableMm: DEFAULT_MIN_REUSABLE_MM,
  });
  return {
    cutLengthMm: r.cutLengthMm,
    rMm: r.rMm,
    volumeMm3: r.areaMm2 * r.cutLengthMm,
    weightKg: r.weightKg,
    unitPrice: r.materialPerPiece,
  };
}

export interface HollowBarFormulaInput extends RoundBarFormulaInput {
  idMm: number;
}

export function computeHollowBarFormula(i: HollowBarFormulaInput): RoundBarFormulaResult {
  const odMm = Math.max(0, Number(i.odMm) || 0);
  const idMm = Math.max(0, Number(i.idMm) || 0);
  const lengthPerPieceMm = Math.max(0, Number(i.lengthPerPieceMm) || 0);
  const allowanceMm = Math.max(0, Number(i.allowanceMm) || 0);
  const densityGcm3 = Math.max(0, Number(i.densityGcm3) || 0);
  const pricePerKg = Math.max(0, Number(i.pricePerKg) || 0);
  const qty = clampPieceQty(i.qty);
  const minReusableMm =
    i.minReusableMm != null && Number(i.minReusableMm) > 0
      ? Number(i.minReusableMm)
      : DEFAULT_MIN_REUSABLE_MM;

  const cutLengthMm = lengthPerPieceMm + allowanceMm;
  const rMm = odMm / 2;
  const areaMm2 = ringAreaMm2(odMm, idMm);
  const weightKg = (areaMm2 * cutLengthMm * densityGcm3) / 1e6;
  const materialPerPiece = weightKg * pricePerKg;

  let blocked = false;
  let blockReason: string | null = null;
  if (!(odMm > 0)) {
    blocked = true;
    blockReason = "OD required";
  } else if (!(idMm >= 0) || idMm >= odMm) {
    blocked = true;
    blockReason = "OD must be greater than ID";
  } else if (!(lengthPerPieceMm > 0)) {
    blocked = true;
    blockReason = "Length per piece required";
  } else if (!(densityGcm3 > 0)) {
    blocked = true;
    blockReason = "Density required";
  } else if (!(pricePerKg > 0)) {
    blocked = true;
    blockReason = "Price per kg required";
  }

  // ID = 0 matches Round Bar (solid).
  const scrap = computeBarScrap({
    stockLengthMm: i.stockLengthMm,
    cutLengthMm,
    qty,
    minReusableMm,
    areaMm2,
    densityGcm3,
    pricePerKg,
  });

  if (!blocked && scrap.blocked) {
    blocked = true;
    blockReason = scrap.blockReason;
  }

  const unitPrice = blocked ? 0 : materialPerPiece + scrap.scrapSharePerPiece;
  return {
    cutLengthMm,
    rMm,
    areaMm2,
    weightKg,
    materialPerPiece,
    scrap,
    baseUnitPrice: materialPerPiece,
    scrapCost: scrap.scrapCost,
    unitPrice,
    lineCost: blocked ? 0 : unitPrice * qty,
    blocked,
    blockReason,
  };
}

export interface BilletFormulaInput {
  xMm: number;
  yMm: number;
  zMm: number;
  finishedLengthMm: number;
  cleanupAllowanceMm: number;
  densityGcm3: number;
  price: number;
  priceBasis: PriceBasis;
  qty: number;
  /** Manual override; null = auto floor(X / (finished+allowance)). Ignored when blockMode is discrete. */
  partsPerBilletOverride?: number | null;
  /** discrete → parts per billet forced to 1. cut → nest along X. */
  blockMode?: string | null;
}

export interface BilletFormulaResult {
  finishedWithAllowanceMm: number;
  partsPerBillet: number;
  billetsNeeded: number;
  billetCost: number;
  billetWeightKg: number;
  jobCost: number;
  unitPrice: number;
  lineCost: number;
  blocked: boolean;
  blockReason: string | null;
  cleanupWarn: boolean;
}

export function computeBilletFormula(i: BilletFormulaInput): BilletFormulaResult {
  const xMm = Math.max(0, Number(i.xMm) || 0);
  const yMm = Math.max(0, Number(i.yMm) || 0);
  const zMm = Math.max(0, Number(i.zMm) || 0);
  const finishedLengthMm = Math.max(0, Number(i.finishedLengthMm) || 0);
  const cleanupAllowanceMm = Math.max(0, Number(i.cleanupAllowanceMm) || 0);
  const densityGcm3 = Math.max(0, Number(i.densityGcm3) || 0);
  const price = Math.max(0, Number(i.price) || 0);
  const qty = clampPieceQty(i.qty);
  const finishedWithAllowanceMm = finishedLengthMm + cleanupAllowanceMm;
  const cleanupWarn = cleanupAllowanceMm < 3 || cleanupAllowanceMm > 5;

  let blocked = false;
  let blockReason: string | null = null;

  if (!(xMm > 0)) {
    blocked = true;
    blockReason = "Billet length (X) required";
  } else if (!(finishedLengthMm > 0)) {
    blocked = true;
    blockReason = "Finished part length required";
  } else if (!(price > 0)) {
    blocked = true;
    blockReason = "Price required";
  } else if (finishedWithAllowanceMm > xMm) {
    blocked = true;
    blockReason = "Finished length + allowance exceeds billet X";
  }

  const mode = String(i.blockMode ?? "discrete").trim().toLowerCase();
  const isDiscrete = mode !== "cut";
  const autoP = finishedWithAllowanceMm > 0 ? Math.floor(xMm / finishedWithAllowanceMm) : 0;
  let partsPerBillet: number;
  if (isDiscrete) {
    partsPerBillet = 1;
  } else {
    partsPerBillet =
      i.partsPerBilletOverride != null && Number(i.partsPerBilletOverride) > 0
        ? Math.max(1, Math.floor(Number(i.partsPerBilletOverride)))
        : Math.max(1, autoP);
    if (!blocked && autoP < 1 && !(i.partsPerBilletOverride != null && Number(i.partsPerBilletOverride) > 0)) {
      blocked = true;
      blockReason = "Finished length + allowance exceeds billet X";
      partsPerBillet = 1;
    }
  }

  const billetWeightKg =
    i.priceBasis === "per_kg" ? (xMm * yMm * zMm * densityGcm3) / 1e6 : 0;

  if (!blocked && i.priceBasis === "per_kg") {
    if (!(yMm > 0) || !(zMm > 0)) {
      blocked = true;
      blockReason = "Y and Z required for price per kg";
    } else if (!(densityGcm3 > 0)) {
      blocked = true;
      blockReason = "Density required for price per kg";
    }
  }

  const billetCost =
    i.priceBasis === "per_billet" ? price : billetWeightKg * price;

  const billetsNeeded = Math.ceil(qty / partsPerBillet);
  const jobCost = billetsNeeded * billetCost;
  const unitPrice = blocked || qty <= 0 ? 0 : jobCost / qty;

  return {
    finishedWithAllowanceMm,
    partsPerBillet,
    billetsNeeded: blocked ? 0 : billetsNeeded,
    billetCost,
    billetWeightKg,
    jobCost: blocked ? 0 : jobCost,
    unitPrice,
    lineCost: blocked ? 0 : unitPrice * qty,
    blocked,
    blockReason,
    cleanupWarn,
  };
}

export interface SheetFormulaInput {
  partLengthMm: number;
  partWidthMm: number;
  sheetLengthMm: number;
  sheetWidthMm: number;
  thicknessMm: number | null;
  kerfMm?: number;
  spacingMm?: number;
  borderMarginMm?: number;
  densityGcm3: number;
  price: number;
  priceBasis: SheetPriceBasis;
  qty: number;
  partsPerSheetOverride?: number | null;
}

export interface SheetFormulaResult {
  footprintMm2: number;
  usableAreaMm2: number;
  partsPerSheet: number;
  /** floor(usable ÷ footprint) before max(1, …) pricing clamp. */
  areaPartsPerSheetRaw: number;
  areaPartsPerSheet: number;
  gridFit: number;
  areaOverGridWarning: boolean;
  skeletonScrapMm2: number;
  skeletonScrapPctOfSheet: number;
  sheetCost: number;
  sheetsNeeded: number;
  jobCost: number;
  unitPrice: number;
  lineCost: number;
  blocked: boolean;
  blockReason: string | null;
}

export function computeSheetFormula(i: SheetFormulaInput): SheetFormulaResult {
  const partL = Math.max(0, Number(i.partLengthMm) || 0);
  const partW = Math.max(0, Number(i.partWidthMm) || 0);
  const sheetL = Math.max(0, Number(i.sheetLengthMm) || 0);
  const sheetW = Math.max(0, Number(i.sheetWidthMm) || 0);
  const kerf = i.kerfMm != null ? Math.max(0, Number(i.kerfMm)) : DEFAULT_SHEET_KERF_MM;
  const spacing = i.spacingMm != null ? Math.max(0, Number(i.spacingMm)) : DEFAULT_SHEET_SPACING_MM;
  const margin =
    i.borderMarginMm != null ? Math.max(0, Number(i.borderMarginMm)) : DEFAULT_SHEET_BORDER_MARGIN_MM;
  const density = Math.max(0, Number(i.densityGcm3) || 0);
  const price = Math.max(0, Number(i.price) || 0);
  const qty = clampPieceQty(i.qty);
  const thickness = i.thicknessMm != null ? Number(i.thicknessMm) : null;

  const { grossLength, grossWidth, footprintMm2 } = sheetGrossPartDimensions(
    partL,
    partW,
    spacing,
    kerf
  );
  const usableL = Math.max(0, sheetL - 2 * margin);
  const usableW = Math.max(0, sheetW - 2 * margin);
  const usableAreaMm2 = usableL * usableW;
  const fullSheetArea = sheetL > 0 && sheetW > 0 ? sheetL * sheetW : 0;

  let geometryBlocked = false;
  let geometryBlockReason: string | null = null;

  if (!(partL > 0) || !(partW > 0)) {
    geometryBlocked = true;
    geometryBlockReason = "Part length and width required";
  } else if (!(sheetL > 0) || !(sheetW > 0)) {
    geometryBlocked = true;
    geometryBlockReason = "Sheet length and width required on catalog item";
  } else if (!(footprintMm2 > 0)) {
    geometryBlocked = true;
    geometryBlockReason = "Invalid part footprint";
  }

  const gridFit = geometryBlocked || footprintMm2 <= 0
    ? 0
    : sheetGridFitCount(usableL, usableW, grossLength, grossWidth);

  if (!geometryBlocked && gridFit < 1) {
    geometryBlocked = true;
    geometryBlockReason = "Part does not fit on sheet (either orientation)";
  }

  const areaPartsPerSheetRaw =
    !geometryBlocked && usableAreaMm2 > 0 && footprintMm2 > 0
      ? Math.floor(usableAreaMm2 / footprintMm2)
      : 0;
  const areaPartsPerSheet = geometryBlocked ? 0 : Math.max(1, areaPartsPerSheetRaw);

  let partsPerSheet = areaPartsPerSheet;
  if (
    !geometryBlocked &&
    i.partsPerSheetOverride != null &&
    Number(i.partsPerSheetOverride) > 0
  ) {
    partsPerSheet = Math.max(1, Math.floor(Number(i.partsPerSheetOverride)));
  }

  const areaOverGridWarning =
    !geometryBlocked && partsPerSheet > gridFit && gridFit > 0;

  let pricingBlocked = geometryBlocked;
  let blockReason = geometryBlockReason;

  if (!pricingBlocked && !(price > 0)) {
    pricingBlocked = true;
    blockReason = "Price required";
  }
  if (!geometryBlocked && i.priceBasis === "per_kg") {
    if (thickness == null || !(thickness > 0)) {
      pricingBlocked = true;
      blockReason = "Thickness must be a numeric value in mm for price per kg";
    } else if (!(density > 0)) {
      pricingBlocked = true;
      blockReason = "Density required for price per kg";
    }
  }

  const skeletonScrapMm2 =
    geometryBlocked || partsPerSheet <= 0
      ? 0
      : usableAreaMm2 - partsPerSheet * footprintMm2;
  const skeletonScrapPctOfSheet =
    fullSheetArea > 0 ? (skeletonScrapMm2 / fullSheetArea) * 100 : 0;

  const sheetCost =
    pricingBlocked
      ? 0
      : i.priceBasis === "per_sheet"
        ? price
        : thickness != null && thickness > 0
          ? (thickness * sheetW * sheetL * density) / 1e6 * price
          : 0;

  const sheetsNeeded =
    geometryBlocked || partsPerSheet <= 0 ? 0 : Math.ceil(qty / partsPerSheet);
  const jobCost = pricingBlocked ? 0 : sheetsNeeded * sheetCost;
  const unitPrice = pricingBlocked || qty <= 0 ? 0 : jobCost / qty;

  return {
    footprintMm2,
    usableAreaMm2,
    partsPerSheet: geometryBlocked ? 0 : partsPerSheet,
    areaPartsPerSheetRaw,
    areaPartsPerSheet,
    gridFit,
    areaOverGridWarning,
    skeletonScrapMm2,
    skeletonScrapPctOfSheet,
    sheetCost,
    sheetsNeeded,
    jobCost,
    unitPrice,
    lineCost: pricingBlocked ? 0 : jobCost,
    blocked: pricingBlocked,
    blockReason,
  };
}
