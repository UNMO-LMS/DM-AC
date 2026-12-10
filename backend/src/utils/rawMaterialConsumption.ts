/**
 * Raw Material Round Bar consumption and cutting allowance helpers.
 */

export const DEFAULT_ROUND_BAR_KERF_MM = 3.0;
export const DEFAULT_ROUND_BAR_FACING_MM = 2.0;

/**
 * Auto-detects density in g/cm³ from material grade string.
 * Fallback is 7.85 g/cm³ (Standard Steel).
 */
export function resolveMaterialDensity(grade?: string | null): number {
  if (!grade) return 7.85;
  const clean = grade.trim().toUpperCase();

  // Stainless Steels (~8.00 g/cm³)
  if (/\b(316|316L|304|304L|303|17-4|17-4PH|321|310|DUPLEX|2205|2507)\b/i.test(clean) || clean.includes("STAINLESS")) {
    return 8.0;
  }

  // Aluminum Alloys (~2.70 g/cm³)
  if (/\b(6082|6082-T6|6061|6061-T6|7075|7075-T6|2024|5083|6063)\b/i.test(clean) || clean.includes("ALUMIN") || clean.includes("ALU")) {
    return 2.7;
  }

  // Brass (~8.50 g/cm³)
  if (/\b(CZ121|C360|C36000)\b/i.test(clean) || clean.includes("BRASS")) {
    return 8.5;
  }

  // Copper (~8.96 g/cm³)
  if (/\b(C101|C106)\b/i.test(clean) || clean.includes("COPPER")) {
    return 8.96;
  }

  // Titanium (~4.43 g/cm³)
  if (/\b(TI-6AL-4V|GRADE 5|GRADE 2)\b/i.test(clean) || clean.includes("TITANIUM")) {
    return 4.43;
  }

  // Engineering Plastics (~1.41 g/cm³)
  if (/\b(DELRIN|POM|ACETAL|NYLON|PEEK|PTFE|TEFLON)\b/i.test(clean)) {
    return 1.41;
  }

  // Carbon / Mild / Tool Steels (EN8, EN19, EN24, 1018, 1045, 4140, etc.)
  return 7.85;
}

/**
 * Gross Cut Length = Finished Part Length + Kerf Allowance (3mm) + Facing Allowance (2mm)
 */
export function calculateRoundBarGrossLength(
  cutLength: number,
  kerf: number = DEFAULT_ROUND_BAR_KERF_MM,
  facing: number = DEFAULT_ROUND_BAR_FACING_MM
): number {
  const c = Math.max(0, Number(cutLength) || 0);
  const k = Math.max(0, Number(kerf) || 0);
  const f = Math.max(0, Number(facing) || 0);
  return c + k + f;
}

/**
 * Formula: π × r² × cut_length × density
 * Dimensions in mm, density in g/cm³.
 * Result in kg: mm³ × (g / 1000 mm³) × (1 kg / 1000 g) = volume_mm³ × density × 1e-6.
 */
export function calculateRoundBarWeightKg(
  outerDiameter: number,
  grossCutLength: number,
  densityGPerCm3: number = 7.85
): number {
  const od = Math.max(0, Number(outerDiameter) || 0);
  const l = Math.max(0, Number(grossCutLength) || 0);
  const d = Math.max(0, Number(densityGPerCm3) || 7.85);

  if (od <= 0 || l <= 0 || d <= 0) return 0;

  const radius = od / 2;
  const volumeMm3 = Math.PI * Math.pow(radius, 2) * l;
  const weightKg = volumeMm3 * d * 1e-6;

  return Math.round(weightKg * 10000) / 10000;
}

export interface RoundBarStockDemand {
  grossCutLength: number;
  piecesPerBar: number;
  barsRequired: number;
  remnantPerBar: number;
  weightPerPieceKg: number;
  totalWeightKg: number;
}

/**
 * Calculates stock demand for Round Bar given parent job quantity and stock dimensions.
 */
export function calculateRoundBarStockDemand(params: {
  jobQuantity: number;
  cutLength: number;
  outerDiameter: number;
  stockLength?: number | null;
  kerf?: number | null;
  facing?: number | null;
  density?: number | null;
}): RoundBarStockDemand {
  const jobQty = Math.max(1, Number(params.jobQuantity) || 1);
  const cutL = Math.max(0, Number(params.cutLength) || 0);
  const od = Math.max(0, Number(params.outerDiameter) || 0);
  const stockL = Math.max(0, Number(params.stockLength) || 0);
  const kerf = params.kerf != null ? Number(params.kerf) : DEFAULT_ROUND_BAR_KERF_MM;
  const facing = params.facing != null ? Number(params.facing) : DEFAULT_ROUND_BAR_FACING_MM;
  const density = params.density != null && Number(params.density) > 0 ? Number(params.density) : 7.85;

  const grossCutLength = calculateRoundBarGrossLength(cutL, kerf, facing);
  const weightPerPieceKg = calculateRoundBarWeightKg(od, grossCutLength, density);
  const totalWeightKg = Math.round(weightPerPieceKg * jobQty * 10000) / 10000;

  let piecesPerBar = 0;
  let barsRequired = 0;
  let remnantPerBar = 0;

  if (stockL > 0 && grossCutLength > 0) {
    piecesPerBar = Math.floor(stockL / grossCutLength);
    if (piecesPerBar > 0) {
      barsRequired = Math.ceil(jobQty / piecesPerBar);
      remnantPerBar = Math.max(0, stockL - (piecesPerBar * grossCutLength));
    } else {
      // Piece length exceeds single stock bar length
      barsRequired = jobQty;
      remnantPerBar = 0;
    }
  }

  return {
    grossCutLength,
    piecesPerBar,
    barsRequired,
    remnantPerBar,
    weightPerPieceKg,
    totalWeightKg,
  };
}

export const DEFAULT_HOLLOW_BAR_KERF_MM = 3.0;
export const DEFAULT_HOLLOW_BAR_FACING_MM = 2.0;

/**
 * Metal cross-sectional area: π × (R_outer² - r_inner²)
 * Dimensions in mm. Result in mm².
 */
export function calculateHollowBarArea(outerDiameter: number, innerDiameter: number): number {
  const od = Math.max(0, Number(outerDiameter) || 0);
  const id = Math.max(0, Number(innerDiameter) || 0);
  if (od <= 0) return 0;
  const outerR = od / 2;
  const innerR = Math.min(outerR, id / 2);
  return Math.PI * Math.max(0, Math.pow(outerR, 2) - Math.pow(innerR, 2));
}

/**
 * Formula: Area × Gross Cut Length × Density
 * Area in mm², Length in mm, density in g/cm³.
 * Volume (mm³) × density × 1e-6 = weight in kg.
 */
export function calculateHollowBarWeightKg(
  outerDiameter: number,
  innerDiameter: number,
  grossCutLength: number,
  densityGPerCm3: number = 7.85
): number {
  const od = Math.max(0, Number(outerDiameter) || 0);
  const id = Math.max(0, Number(innerDiameter) || 0);
  const l = Math.max(0, Number(grossCutLength) || 0);
  const d = Math.max(0, Number(densityGPerCm3) || 7.85);

  if (od <= 0 || l <= 0 || d <= 0) return 0;

  const areaMm2 = calculateHollowBarArea(od, id);
  const volumeMm3 = areaMm2 * l;
  const weightKg = volumeMm3 * d * 1e-6;

  return Math.round(weightKg * 10000) / 10000;
}

export interface HollowBarStockDemand {
  grossCutLength: number;
  piecesPerBar: number;
  barsRequired: number;
  remnantPerBar: number;
  weightPerPieceKg: number;
  totalWeightKg: number;
}

export function calculateHollowBarStockDemand(params: {
  jobQuantity: number;
  cutLength: number;
  outerDiameter: number;
  innerDiameter: number;
  stockLength?: number | null;
  kerf?: number | null;
  facing?: number | null;
  density?: number | null;
}): HollowBarStockDemand {
  const jobQty = Math.max(1, Number(params.jobQuantity) || 1);
  const cutL = Math.max(0, Number(params.cutLength) || 0);
  const od = Math.max(0, Number(params.outerDiameter) || 0);
  const id = Math.max(0, Number(params.innerDiameter) || 0);
  const stockL = Math.max(0, Number(params.stockLength) || 0);
  const kerf = params.kerf != null ? Number(params.kerf) : DEFAULT_HOLLOW_BAR_KERF_MM;
  const facing = params.facing != null ? Number(params.facing) : DEFAULT_HOLLOW_BAR_FACING_MM;
  const density = params.density != null && Number(params.density) > 0 ? Number(params.density) : 7.85;

  const grossCutLength = calculateRoundBarGrossLength(cutL, kerf, facing);
  const weightPerPieceKg = calculateHollowBarWeightKg(od, id, grossCutLength, density);
  const totalWeightKg = Math.round(weightPerPieceKg * jobQty * 10000) / 10000;

  let piecesPerBar = 0;
  let barsRequired = 0;
  let remnantPerBar = 0;

  if (stockL > 0 && grossCutLength > 0) {
    piecesPerBar = Math.floor(stockL / grossCutLength);
    if (piecesPerBar > 0) {
      barsRequired = Math.ceil(jobQty / piecesPerBar);
      remnantPerBar = Math.max(0, stockL - (piecesPerBar * grossCutLength));
    } else {
      barsRequired = jobQty;
      remnantPerBar = 0;
    }
  }

  return {
    grossCutLength,
    piecesPerBar,
    barsRequired,
    remnantPerBar,
    weightPerPieceKg,
    totalWeightKg,
  };
}

export const DEFAULT_SHEET_KERF_MM = 1.5;
export const DEFAULT_SHEET_SPACING_MM = 5.0;
export const DEFAULT_SHEET_BORDER_MARGIN_MM = 10.0;

/**
 * Nest cell = finished part + web spacing + beam kerf (per axis).
 * Spec defaults: spacing 5 mm, kerf 1.5 mm.
 */
export function calculateSheetGrossPartDimensions(
  partLength: number,
  partWidth: number,
  spacingMm: number = DEFAULT_SHEET_SPACING_MM,
  kerfMm: number = DEFAULT_SHEET_KERF_MM
): { grossLength: number; grossWidth: number; grossAreaMm2: number } {
  const l = Math.max(0, Number(partLength) || 0);
  const w = Math.max(0, Number(partWidth) || 0);
  const s = Math.max(0, Number(spacingMm) || 0);
  const k = Math.max(0, Number(kerfMm) || 0);

  const grossLength = l > 0 ? l + s + k : 0;
  const grossWidth = w > 0 ? w + s + k : 0;
  const grossAreaMm2 = Math.round(grossLength * grossWidth * 100) / 100;

  return { grossLength, grossWidth, grossAreaMm2 };
}

/**
 * Weight in kg = Gross Area (mm²) × Thickness (mm) × Density (g/cm³) × 1e-6
 */
export function calculateSheetWeightKg(
  grossAreaMm2: number,
  thicknessMm: number,
  densityGPerCm3: number = 7.85
): number {
  const area = Math.max(0, Number(grossAreaMm2) || 0);
  const thk = Math.max(0, Number(thicknessMm) || 0);
  const d = Math.max(0, Number(densityGPerCm3) || 7.85);

  if (area <= 0 || thk <= 0 || d <= 0) return 0;

  const volumeMm3 = area * thk;
  const weightKg = volumeMm3 * d * 1e-6;
  return Math.round(weightKg * 10000) / 10000;
}

export interface SheetStockDemand {
  grossPartLength: number;
  grossPartWidth: number;
  grossAreaMm2: number;
  partsPerSheet: number;
  sheetsRequired: number;
  weightPerPieceKg: number;
  totalWeightKg: number;
}

export function calculateSheetStockDemand(params: {
  jobQuantity: number;
  partLength: number;
  partWidth: number;
  thickness: number;
  sheetLength?: number | null;
  sheetWidth?: number | null;
  spacing?: number | null;
  borderMargin?: number | null;
  kerf?: number | null;
  density?: number | null;
}): SheetStockDemand {
  const jobQty = Math.max(1, Number(params.jobQuantity) || 1);
  const partL = Math.max(0, Number(params.partLength) || 0);
  const partW = Math.max(0, Number(params.partWidth) || 0);
  const thk = Math.max(0, Number(params.thickness) || 0);
  const sheetL = Math.max(0, Number(params.sheetLength) || 0);
  const sheetW = Math.max(0, Number(params.sheetWidth) || 0);
  const spacing = params.spacing != null ? Number(params.spacing) : DEFAULT_SHEET_SPACING_MM;
  const margin = params.borderMargin != null ? Number(params.borderMargin) : DEFAULT_SHEET_BORDER_MARGIN_MM;
  const kerf = params.kerf != null ? Number(params.kerf) : DEFAULT_SHEET_KERF_MM;
  const density = params.density != null && Number(params.density) > 0 ? Number(params.density) : 7.85;

  const { grossLength, grossWidth, grossAreaMm2 } = calculateSheetGrossPartDimensions(
    partL,
    partW,
    spacing,
    kerf
  );
  const weightPerPieceKg = calculateSheetWeightKg(grossAreaMm2, thk, density);
  const totalWeightKg = Math.round(weightPerPieceKg * jobQty * 10000) / 10000;

  let partsPerSheet = 0;
  let sheetsRequired = 0;

  if (sheetL > 0 && sheetW > 0 && grossLength > 0 && grossWidth > 0) {
    const usableL = Math.max(0, sheetL - 2 * margin);
    const usableW = Math.max(0, sheetW - 2 * margin);

    const fitL1 = Math.floor(usableL / grossLength);
    const fitW1 = Math.floor(usableW / grossWidth);
    const count1 = fitL1 * fitW1;

    const fitL2 = Math.floor(usableL / grossWidth);
    const fitW2 = Math.floor(usableW / grossLength);
    const count2 = fitL2 * fitW2;

    partsPerSheet = Math.max(count1, count2);

    if (partsPerSheet > 0) {
      sheetsRequired = Math.ceil(jobQty / partsPerSheet);
    } else {
      sheetsRequired = jobQty;
    }
  }

  return {
    grossPartLength: grossLength,
    grossPartWidth: grossWidth,
    grossAreaMm2,
    partsPerSheet,
    sheetsRequired,
    weightPerPieceKg,
    totalWeightKg,
  };
}

export const DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM = 3.0;
export const DEFAULT_BLOCK_KERF_MM = 3.0;
export const DEFAULT_BLOCK_FACING_MM = 2.0;

/**
 * Formula: Length × Width × Height × Density
 * Dimensions in mm. Volume in mm³.
 * Weight in kg: Volume (mm³) × Density (g/cm³) × 1e-6
 */
export function calculateBlockWeightKg(
  lengthMm: number,
  widthMm: number,
  heightMm: number,
  densityGPerCm3: number = 7.85
): number {
  const l = Math.max(0, Number(lengthMm) || 0);
  const w = Math.max(0, Number(widthMm) || 0);
  const h = Math.max(0, Number(heightMm) || 0);
  const d = Math.max(0, Number(densityGPerCm3) || 7.85);
  const volumeMm3 = l * w * h;
  return Math.round(volumeMm3 * d * 1e-6 * 10000) / 10000;
}

export function calculateBlockGrossDimensions(
  lengthMm: number,
  widthMm: number,
  heightMm: number,
  cleanupAllowanceMm: number = DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM
): {
  grossLength: number;
  grossWidth: number;
  grossHeight: number;
  volumeMm3: number;
} {
  const l = Math.max(0, Number(lengthMm) || 0);
  const w = Math.max(0, Number(widthMm) || 0);
  const h = Math.max(0, Number(heightMm) || 0);
  const c = Math.max(0, Number(cleanupAllowanceMm) || 0);

  // Spec: clean-up allowance applied to each face → +2 × cleanup per axis
  const grossLength = Math.round((l + 2 * c) * 10) / 10;
  const grossWidth = Math.round((w + 2 * c) * 10) / 10;
  const grossHeight = Math.round((h + 2 * c) * 10) / 10;
  const volumeMm3 = Math.round(grossLength * grossWidth * grossHeight * 100) / 100;

  return { grossLength, grossWidth, grossHeight, volumeMm3 };
}

export interface BlockStockDemand {
  grossLength: number;
  grossWidth: number;
  grossHeight: number;
  weightPerPieceKg: number;
  totalWeightKg: number;
  partsPerBillet: number;
  billetsRequired: number;
}

export function calculateBlockStockDemand(params: {
  jobQuantity: number;
  length: number;
  width: number;
  height: number;
  cleanupAllowance?: number | null;
  mode?: "discrete" | "cut";
  cutLength?: number | null;
  kerf?: number | null;
  facing?: number | null;
  density?: number | null;
}): BlockStockDemand {
  const jobQty = Math.max(1, Number(params.jobQuantity) || 1);
  const l = Math.max(0, Number(params.length) || 0);
  const w = Math.max(0, Number(params.width) || 0);
  const h = Math.max(0, Number(params.height) || 0);
  const cleanup = params.cleanupAllowance != null ? Number(params.cleanupAllowance) : DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM;
  const density = params.density != null && Number(params.density) > 0 ? Number(params.density) : 7.85;
  const mode = params.mode || "discrete";

  const { grossLength, grossWidth, grossHeight } = calculateBlockGrossDimensions(l, w, h, cleanup);

  if (mode === "cut" && params.cutLength && Number(params.cutLength) > 0) {
    const cutL = Number(params.cutLength);
    const kerf = params.kerf != null ? Number(params.kerf) : DEFAULT_BLOCK_KERF_MM;
    const facing = params.facing != null ? Number(params.facing) : DEFAULT_BLOCK_FACING_MM;
    const grossPieceLength = cutL + kerf + facing;
    const weightPerPieceKg = calculateBlockWeightKg(grossPieceLength, grossWidth, grossHeight, density);
    const totalWeightKg = Math.round(weightPerPieceKg * jobQty * 10000) / 10000;
    const partsPerBillet = grossPieceLength > 0 && l > 0 ? Math.floor(l / grossPieceLength) : 1;
    const billetsRequired = partsPerBillet > 0 ? Math.ceil(jobQty / partsPerBillet) : jobQty;

    return {
      grossLength: grossPieceLength,
      grossWidth,
      grossHeight,
      weightPerPieceKg,
      totalWeightKg,
      partsPerBillet: Math.max(1, partsPerBillet),
      billetsRequired,
    };
  }

  // Discrete block consumption: 1 block = 1 part
  const weightPerPieceKg = calculateBlockWeightKg(grossLength, grossWidth, grossHeight, density);
  const totalWeightKg = Math.round(weightPerPieceKg * jobQty * 10000) / 10000;

  return {
    grossLength,
    grossWidth,
    grossHeight,
    weightPerPieceKg,
    totalWeightKg,
    partsPerBillet: 1,
    billetsRequired: jobQty,
  };
}

export const DEFAULT_HEX_KERF_MM = 3.0;
export const DEFAULT_HEX_FACING_MM = 2.0;

/**
 * For a regular hexagon with Across Flats / A/F distance S:
 * Area = (sqrt(3) / 2) * S^2 ≈ 0.8660254 * S^2
 */
export function calculateHexAreaMm2(afMm: number): number {
  if (afMm <= 0) return 0;
  return (Math.sqrt(3) / 2) * afMm * afMm;
}

/**
 * Hex Bar Weight (kg):
 * Area (mm²) × Length (mm) × Density (g/cm³) × 1e-6
 */
export function calculateHexWeightKg(
  afMm: number,
  lengthMm: number,
  densityGPerCm3: number = 7.85
): number {
  if (afMm <= 0 || lengthMm <= 0 || densityGPerCm3 <= 0) return 0;
  const area = calculateHexAreaMm2(afMm);
  const weight = area * lengthMm * densityGPerCm3 * 1e-6;
  return Math.round(weight * 10000) / 10000;
}

export function calculateHexGrossPieceLength(
  cutLengthMm: number,
  kerfMm: number = DEFAULT_HEX_KERF_MM,
  facingMm: number = DEFAULT_HEX_FACING_MM
): number {
  return Math.max(0, cutLengthMm) + Math.max(0, kerfMm) + Math.max(0, facingMm);
}

export interface HexStockDemand {
  grossPieceLength: number;
  partsPerBar: number;
  totalBarsRequired: number;
  weightPerPieceKg: number;
  totalWeightKg: number;
  scrapMm: number;
  scrapPercent: number;
}

export function calculateHexStockDemand(params: {
  jobQuantity: number;
  stockLength: number;
  cutLength: number;
  sectionProfile: number;
  kerf?: number | null;
  facing?: number | null;
  density?: number | null;
}): HexStockDemand {
  const jobQty = Math.max(1, Number(params.jobQuantity) || 1);
  const stockL = Math.max(0, Number(params.stockLength) || 0);
  const cutL = Math.max(0, Number(params.cutLength) || 0);
  const af = Math.max(0, Number(params.sectionProfile) || 0);
  const kerf = params.kerf != null ? Number(params.kerf) : DEFAULT_HEX_KERF_MM;
  const facing = params.facing != null ? Number(params.facing) : DEFAULT_HEX_FACING_MM;
  const density = params.density != null && Number(params.density) > 0 ? Number(params.density) : 7.85;

  const grossPieceLength = calculateHexGrossPieceLength(cutL, kerf, facing);
  const weightPerPieceKg = calculateHexWeightKg(af, grossPieceLength, density);
  const totalWeightKg = Math.round(weightPerPieceKg * jobQty * 10000) / 10000;

  if (stockL <= 0 || grossPieceLength <= 0) {
    return {
      grossPieceLength,
      partsPerBar: 0,
      totalBarsRequired: 0,
      weightPerPieceKg,
      totalWeightKg,
      scrapMm: 0,
      scrapPercent: 0,
    };
  }

  const partsPerBar = Math.floor(stockL / grossPieceLength);
  if (partsPerBar <= 0) {
    // Piece longer than one stock bar — same as Round/Hollow: one bar per part
    return {
      grossPieceLength,
      partsPerBar: 0,
      totalBarsRequired: jobQty,
      weightPerPieceKg,
      totalWeightKg,
      scrapMm: stockL,
      scrapPercent: 100,
    };
  }

  const totalBarsRequired = Math.ceil(jobQty / partsPerBar);
  const usedPerBar = partsPerBar * grossPieceLength;
  const scrapPerBar = Math.max(0, stockL - usedPerBar);
  const scrapPercent = Math.round((scrapPerBar / stockL) * 1000) / 10;

  return {
    grossPieceLength,
    partsPerBar,
    totalBarsRequired,
    weightPerPieceKg,
    totalWeightKg,
    scrapMm: Math.round(scrapPerBar * 100) / 100,
    scrapPercent,
  };
}

function normalizeMaterialFormName(form?: string | null): string {
  const f = String(form || "").trim();
  const lower = f.toLowerCase();
  if (lower === "sheet / plate" || lower === "sheet/plate") return "Sheet";
  if (
    lower === "billet / block / flat" ||
    lower === "block / billet / flat" ||
    lower === "billet"
  ) {
    return "Block";
  }
  if (
    lower === "hex / profile bar" ||
    lower === "hex / structural profile" ||
    lower === "hex / profile"
  ) {
    return "Hex";
  }
  return f;
}

/**
 * Stock units (bars / sheets / billets) for a Raw Material BOM line.
 * Falls back to pieces (qty × parent) when dimensions/cut data are incomplete.
 */
export function resolveRawMaterialStockDemand(params: {
  inventoryCategory?: string | null;
  materialForm?: string | null;
  quantityPerUnit: number;
  parentQuantity: number;
  cutLength?: number | null;
  kerf?: number | null;
  facing?: number | null;
  outerDiameter?: number | null;
  innerDiameter?: number | null;
  stockLength?: number | null;
  sectionProfile?: number | null;
  partLength?: number | null;
  partWidth?: number | null;
  thickness?: number | null;
  sheetLength?: number | null;
  sheetWidth?: number | null;
  spacing?: number | null;
  borderMargin?: number | null;
  blockMode?: string | null;
  cleanupAllowance?: number | null;
  blockLength?: number | null;
  blockWidth?: number | null;
  blockHeight?: number | null;
  density?: number | null;
}): number {
  const qtyPer = Number(params.quantityPerUnit) || 0;
  const parentQty = Number(params.parentQuantity) || 0;
  const piecesNeeded = qtyPer * parentQty;
  if (String(params.inventoryCategory || "").trim() !== "Raw Material") {
    return piecesNeeded;
  }
  if (piecesNeeded <= 0) return 0;

  const form = normalizeMaterialFormName(params.materialForm);
  const jobQty = Math.max(1, Math.ceil(piecesNeeded));
  const density =
    params.density != null && Number(params.density) > 0 ? Number(params.density) : 7.85;

  if (form === "Round Bar") {
    const cut = Number(params.cutLength) || 0;
    const od = Number(params.outerDiameter) || 0;
    if (cut <= 0 || od <= 0) return piecesNeeded;
    const d = calculateRoundBarStockDemand({
      jobQuantity: jobQty,
      cutLength: cut,
      outerDiameter: od,
      stockLength: params.stockLength,
      kerf: params.kerf,
      facing: params.facing,
      density,
    });
    return d.barsRequired > 0 ? d.barsRequired : jobQty;
  }

  if (form === "Hollow Bar") {
    const cut = Number(params.cutLength) || 0;
    const od = Number(params.outerDiameter) || 0;
    const id = Number(params.innerDiameter) || 0;
    if (cut <= 0 || od <= 0) return piecesNeeded;
    const d = calculateHollowBarStockDemand({
      jobQuantity: jobQty,
      cutLength: cut,
      outerDiameter: od,
      innerDiameter: id,
      stockLength: params.stockLength,
      kerf: params.kerf,
      facing: params.facing,
      density,
    });
    return d.barsRequired > 0 ? d.barsRequired : jobQty;
  }

  if (form === "Hex") {
    const cut = Number(params.cutLength) || 0;
    const af = Number(params.sectionProfile) || 0;
    if (cut <= 0 || af <= 0) return piecesNeeded;
    const d = calculateHexStockDemand({
      jobQuantity: jobQty,
      stockLength: Number(params.stockLength) || 0,
      cutLength: cut,
      sectionProfile: af,
      kerf: params.kerf,
      facing: params.facing,
      density,
    });
    return d.totalBarsRequired > 0 ? d.totalBarsRequired : jobQty;
  }

  if (form === "Sheet") {
    const partL = Number(params.partLength) || Number(params.cutLength) || 0;
    const partW = Number(params.partWidth) || 0;
    const thk = Number(params.thickness) || 0;
    if (partL <= 0 || partW <= 0 || thk <= 0) return piecesNeeded;
    const d = calculateSheetStockDemand({
      jobQuantity: jobQty,
      partLength: partL,
      partWidth: partW,
      thickness: thk,
      sheetLength: params.sheetLength,
      sheetWidth: params.sheetWidth,
      spacing: params.spacing,
      borderMargin: params.borderMargin,
      kerf: params.kerf,
      density,
    });
    return d.sheetsRequired > 0 ? d.sheetsRequired : jobQty;
  }

  if (form === "Block") {
    const l = Number(params.blockLength) || 0;
    const w = Number(params.blockWidth) || 0;
    const h = Number(params.blockHeight) || 0;
    if (l <= 0 || w <= 0 || h <= 0) return piecesNeeded;
    const mode = params.blockMode === "cut" ? "cut" : "discrete";
    const d = calculateBlockStockDemand({
      jobQuantity: jobQty,
      length: l,
      width: w,
      height: h,
      cleanupAllowance: params.cleanupAllowance,
      mode,
      cutLength: params.cutLength,
      kerf: params.kerf,
      facing: params.facing,
      density,
    });
    return d.billetsRequired > 0 ? d.billetsRequired : jobQty;
  }

  return piecesNeeded;
}

/** Validate catalog dimensions for a Raw Material form. Returns error message or null. */
export function validateRawMaterialCatalogFields(params: {
  materialForm: string;
  outerDiameter?: number | null;
  innerDiameter?: number | null;
  stockLength?: number | null;
  sectionProfile?: number | null;
  thickness?: number | null | string;
  width?: number | null | string;
  length?: number | null | string;
  height?: number | null | string;
}): string | null {
  const form = normalizeMaterialFormName(params.materialForm);
  const num = (v: unknown) => {
    if (v == null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  if (form === "Round Bar") {
    const od = num(params.outerDiameter);
    const stock = num(params.stockLength);
    if (od == null || od <= 0) return "Outer Diameter (mm) is required for Round Bar";
    if (stock == null || stock <= 0) return "Stock Length (mm) is required for Round Bar";
    return null;
  }
  if (form === "Hollow Bar") {
    const od = num(params.outerDiameter);
    const id = num(params.innerDiameter);
    const stock = num(params.stockLength);
    if (od == null || od <= 0) return "Outer Diameter (mm) is required for Hollow Bar";
    if (id == null || id <= 0) return "Inner Diameter (mm) is required for Hollow Bar";
    if (od <= id) return "Outer Diameter must be greater than Inner Diameter for Hollow Bar";
    if (stock == null || stock <= 0) return "Stock Length (mm) is required for Hollow Bar";
    return null;
  }
  if (form === "Hex") {
    const af = num(params.sectionProfile);
    const stock = num(params.stockLength);
    if (af == null || af <= 0) return "Section Profile / Across Flats (mm) is required for Hex";
    if (stock == null || stock <= 0) return "Stock Length (mm) is required for Hex";
    return null;
  }
  if (form === "Sheet") {
    const thk = num(params.thickness);
    const w = num(params.width);
    const l = num(params.length);
    if (thk == null || thk <= 0) return "Thickness (mm) is required for Sheet";
    if (w == null || w <= 0) return "Width (mm) is required for Sheet";
    if (l == null || l <= 0) return "Length (mm) is required for Sheet";
    return null;
  }
  if (form === "Block") {
    const l = num(params.length);
    const w = num(params.width);
    const h = num(params.height);
    if (l == null || l <= 0) return "Length (mm) is required for Block";
    if (w == null || w <= 0) return "Width (mm) is required for Block";
    if (h == null || h <= 0) return "Height (mm) is required for Block";
    return null;
  }
  return null;
}


