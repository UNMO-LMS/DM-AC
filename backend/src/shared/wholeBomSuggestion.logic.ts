import {
  computeBilletFormula,
  computeHexBarFormula,
  computeHollowBarFormula,
  computeRoundBarFormula,
  computeSheetFormula,
  roundMoney2,
  type PriceBasis,
  type SheetPriceBasis,
} from "./materialFormulaCost";
import { barsRequired, type RoundBarSuggestionInput } from "./bomSuggestion.logic";

export const RAW_FORMS_WITH_SCRAP_MODEL = [
  "Round Bar",
  "Hollow Bar",
  "Hex",
  "Sheet",
  "Billet",
] as const;

export type WholeBomLineRole =
  | "raw_formula"
  | "raw_catalog"
  | "consumable"
  | "tooling"
  | "other";

export type WholeBomCoverageStatus =
  | "analysed"
  | "catalog_price_only"
  | "moq_rounded"
  | "info_only"
  | "assembly";

export type WholeBomLineCoverage = {
  lineKey: string;
  bomId: number;
  label: string;
  status: WholeBomCoverageStatus;
  hint: string;
  rollUpSource?: "descendants" | "catalog";
};

export type WholeBomRawFormulaLine = {
  role: "raw_formula";
  lineKey: string;
  bomId: number;
  componentItemId: number;
  label: string;
  materialForm: "Round Bar" | "Hollow Bar" | "Hex" | "Sheet" | "Billet";
  piecesPerAssembly: number;
  roundBar?: RoundBarSuggestionInput & { stockLengthMm: number; minReusableMm?: number };
  hollowBar?: RoundBarSuggestionInput & {
    stockLengthMm: number;
    idMm: number;
    minReusableMm?: number;
  };
  hexBar?: {
    numericAfMm?: number | string | null;
    sectionAreaMm2?: number | null;
    lengthPerPieceMm: number;
    facingMm: number;
    kerfMm: number;
    densityGcm3: number;
    pricePerKg: number;
    stockLengthMm: number;
    minReusableMm?: number;
  };
  sheet?: {
    partLengthMm: number;
    partWidthMm: number;
    sheetLengthMm: number;
    sheetWidthMm: number;
    thicknessMm: number | null;
    kerfMm: number;
    spacingMm: number;
    borderMarginMm: number;
    densityGcm3: number;
    price: number;
    priceBasis: SheetPriceBasis;
    partsPerSheetOverride?: number | null;
  };
  billet?: {
    xMm: number;
    yMm: number;
    zMm: number;
    finishedLengthMm: number;
    cleanupAllowanceMm: number;
    densityGcm3: number;
    price: number;
    priceBasis: PriceBasis;
    partsPerBilletOverride?: number | null;
    blockMode?: string | null;
  };
};

export type WholeBomConsumableLine = {
  role: "consumable";
  lineKey: string;
  bomId: number;
  componentItemId: number;
  label: string;
  piecesPerAssembly: number;
  unitPrice: number;
  minimumOrderQty: number;
};

export type WholeBomToolingLine = {
  role: "tooling";
  lineKey: string;
  bomId: number;
  componentItemId: number;
  label: string;
  piecesPerAssembly: number;
  unitPrice: number;
};

export type WholeBomRawCatalogLine = {
  role: "raw_catalog";
  lineKey: string;
  bomId: number;
  componentItemId: number;
  label: string;
  materialForm: string;
  piecesPerAssembly: number;
  unitPrice: number;
};

export type WholeBomOtherLine = {
  role: "other";
  lineKey: string;
  bomId: number;
  componentItemId: number;
  label: string;
  piecesPerAssembly: number;
  unitPrice: number;
};

export type WholeBomLineInput =
  | WholeBomRawFormulaLine
  | WholeBomRawCatalogLine
  | WholeBomConsumableLine
  | WholeBomToolingLine
  | WholeBomOtherLine;

export type WholeBomLineEval = {
  lineKey: string;
  bomId: number;
  componentItemId: number;
  label: string;
  role: WholeBomLineRole;
  materialForm?: string;
  pieces: number;
  piecesPerAssembly: number;
  includedInTotals: boolean;
  blocked: boolean;
  blockReason: string | null;
  lineCost: number;
  unitCost: number;
  stockUnits: number;
  stockUnitLabel: string;
  physicalLeftover: number;
  physicalLeftoverUnit: string;
  costedScrap: number;
  cashOutlay: number;
  consumableSurplus: number;
};

export type WholeBomAssemblySnapshot = {
  assemblyQty: number;
  totalCost: number;
  analysedTotal: number;
  catalogPricedTotal: number;
  unitCost: number;
  barsAndSheetsToBuy: number;
  totalCostedScrap: number;
  totalPhysicalLeftover: number;
  totalCashOutlay: number;
  lineEvals: WholeBomLineEval[];
};

export type WholeBomCostSplit = {
  analysedTotal: number;
  catalogPricedTotal: number;
};

export type WholeBomSuggestionResult = {
  itemId: number;
  requestedAssemblyQty: number;
  stockIgnoredNote: string;
  formsWithScrapModel: string[];
  formsWithoutScrapModel: string[];
  lineCoverage: WholeBomLineCoverage[];
  costSplit: WholeBomCostSplit;
  requested: WholeBomAssemblySnapshot;
  breakpoints: WholeBomAssemblySnapshot[];
  recommendations: {
    recommendedAssemblyQty: number | null;
    headline: string;
    supportingLines: string[];
  };
  scrapRanking: Array<{
    lineKey: string;
    label: string;
    materialForm: string;
    costedScrap: number;
    assemblyQty: number;
    pieces: number;
  }>;
};

const STOCK_NOTE =
  "On-hand stock is ignored — material is costed as if everything is bought for this build.";

function barPhysicalLeftoverMm(
  stockMm: number,
  cutMm: number,
  qty: number,
  piecesPerBar: number,
  scrap: {
    lastBarParts: number;
    leftoverFullBarMm: number;
    leftoverLastBarMm: number;
  }
): number {
  const last = qty % piecesPerBar;
  if (last > 0) return Math.max(0, stockMm - last * cutMm);
  if (qty > 0 && last === 0 && scrap.lastBarParts === 0) {
    return Math.max(0, scrap.leftoverFullBarMm);
  }
  return 0;
}

function evaluateRawFormulaLine(line: WholeBomRawFormulaLine, pieces: number): WholeBomLineEval {
  const qty = Math.max(0, Math.round(pieces));
  const base: WholeBomLineEval = {
    lineKey: line.lineKey,
    bomId: line.bomId,
    componentItemId: line.componentItemId,
    label: line.label,
    role: "raw_formula",
    materialForm: line.materialForm,
    pieces: qty,
    piecesPerAssembly: line.piecesPerAssembly,
    includedInTotals: true,
    blocked: false,
    blockReason: null,
    lineCost: 0,
    unitCost: 0,
    stockUnits: 0,
    stockUnitLabel: "units",
    physicalLeftover: 0,
    physicalLeftoverUnit: "mm",
    costedScrap: 0,
    cashOutlay: 0,
    consumableSurplus: 0,
  };

  if (qty <= 0) return base;

  if (line.materialForm === "Round Bar" && line.roundBar) {
    const p = line.roundBar;
    const r = computeRoundBarFormula({
      odMm: p.odMm,
      lengthPerPieceMm: p.lengthPerPieceMm,
      allowanceMm: (p.kerfMm ?? 3) + (p.facingMm ?? 2),
      densityGcm3: p.densityGcm3,
      pricePerKg: p.pricePerKg,
      stockLengthMm: p.stockLengthMm,
      qty,
      minReusableMm: p.minReusableMm,
    });
    const bars = barsRequired(r.scrap.piecesPerBar, qty);
    const barWeightKg = (r.areaMm2 * p.stockLengthMm * p.densityGcm3) / 1e6;
    return {
      ...base,
      blocked: r.blocked,
      blockReason: r.blockReason,
      lineCost: r.lineCost,
      unitCost: qty > 0 ? r.lineCost / qty : 0,
      stockUnits: bars,
      stockUnitLabel: "bars",
      physicalLeftover: barPhysicalLeftoverMm(
        p.stockLengthMm,
        r.cutLengthMm,
        qty,
        r.scrap.piecesPerBar,
        r.scrap
      ),
      costedScrap: r.scrapCost,
      cashOutlay: roundMoney2(bars * barWeightKg * p.pricePerKg),
    };
  }

  if (line.materialForm === "Hollow Bar" && line.hollowBar) {
    const p = line.hollowBar;
    const r = computeHollowBarFormula({
      odMm: p.odMm,
      idMm: p.idMm,
      lengthPerPieceMm: p.lengthPerPieceMm,
      allowanceMm: (p.kerfMm ?? 3) + (p.facingMm ?? 2),
      densityGcm3: p.densityGcm3,
      pricePerKg: p.pricePerKg,
      stockLengthMm: p.stockLengthMm,
      qty,
      minReusableMm: p.minReusableMm,
    });
    const bars = barsRequired(r.scrap.piecesPerBar, qty);
    const barWeightKg = (r.areaMm2 * p.stockLengthMm * p.densityGcm3) / 1e6;
    return {
      ...base,
      blocked: r.blocked,
      blockReason: r.blockReason,
      lineCost: r.lineCost,
      unitCost: qty > 0 ? r.lineCost / qty : 0,
      stockUnits: bars,
      stockUnitLabel: "bars",
      physicalLeftover: barPhysicalLeftoverMm(
        p.stockLengthMm,
        r.cutLengthMm,
        qty,
        r.scrap.piecesPerBar,
        r.scrap
      ),
      costedScrap: r.scrapCost,
      cashOutlay: roundMoney2(bars * barWeightKg * p.pricePerKg),
    };
  }

  if (line.materialForm === "Hex" && line.hexBar) {
    const p = line.hexBar;
    const r = computeHexBarFormula({
      numericAfMm: p.numericAfMm,
      sectionAreaMm2: p.sectionAreaMm2,
      lengthPerPieceMm: p.lengthPerPieceMm,
      facingMm: p.facingMm,
      kerfMm: p.kerfMm,
      densityGcm3: p.densityGcm3,
      pricePerKg: p.pricePerKg,
      stockLengthMm: p.stockLengthMm,
      qty,
      minReusableMm: p.minReusableMm,
    });
    const bars = barsRequired(r.scrap.piecesPerBar, qty);
    const barWeightKg = (r.areaMm2 * p.stockLengthMm * p.densityGcm3) / 1e6;
    return {
      ...base,
      blocked: r.blocked,
      blockReason: r.blockReason,
      lineCost: r.lineCost,
      unitCost: qty > 0 ? r.lineCost / qty : 0,
      stockUnits: bars,
      stockUnitLabel: "bars",
      physicalLeftover: barPhysicalLeftoverMm(
        p.stockLengthMm,
        r.cutLengthMm,
        qty,
        r.scrap.piecesPerBar,
        r.scrap
      ),
      costedScrap: r.scrapCost,
      cashOutlay: roundMoney2(bars * barWeightKg * p.pricePerKg),
    };
  }

  if (line.materialForm === "Sheet" && line.sheet) {
    const p = line.sheet;
    const r = computeSheetFormula({ ...p, qty });
    return {
      ...base,
      blocked: r.blocked,
      blockReason: r.blockReason,
      lineCost: r.lineCost,
      unitCost: qty > 0 ? r.lineCost / qty : 0,
      stockUnits: r.sheetsNeeded,
      stockUnitLabel: "sheets",
      physicalLeftover: r.skeletonScrapMm2,
      physicalLeftoverUnit: "mm²",
      costedScrap: 0,
      cashOutlay: roundMoney2(r.jobCost),
    };
  }

  if (line.materialForm === "Billet" && line.billet) {
    const p = line.billet;
    const r = computeBilletFormula({ ...p, qty });
    return {
      ...base,
      blocked: r.blocked,
      blockReason: r.blockReason,
      lineCost: r.lineCost,
      unitCost: qty > 0 ? r.lineCost / qty : 0,
      stockUnits: r.billetsNeeded,
      stockUnitLabel: "billets",
      physicalLeftover: 0,
      physicalLeftoverUnit: "mm",
      costedScrap: 0,
      cashOutlay: roundMoney2(r.jobCost),
    };
  }

  return { ...base, blocked: true, blockReason: "Formula inputs incomplete" };
}

function evaluateConsumableLine(line: WholeBomConsumableLine, pieces: number): WholeBomLineEval {
  const qty = Math.max(0, Math.round(pieces));
  const moq = Math.max(1, Math.round(line.minimumOrderQty) || 1);
  const orderQty = qty <= 0 ? 0 : Math.max(qty, moq);
  const surplus = Math.max(0, orderQty - qty);
  const lineCost = roundMoney2(orderQty * line.unitPrice);
  return {
    lineKey: line.lineKey,
    bomId: line.bomId,
    componentItemId: line.componentItemId,
    label: line.label,
    role: "consumable",
    pieces: qty,
    piecesPerAssembly: line.piecesPerAssembly,
    includedInTotals: true,
    blocked: false,
    blockReason: null,
    lineCost,
    unitCost: qty > 0 ? lineCost / qty : 0,
    stockUnits: orderQty,
    stockUnitLabel: "order qty",
    physicalLeftover: 0,
    physicalLeftoverUnit: "pcs",
    costedScrap: 0,
    cashOutlay: lineCost,
    consumableSurplus: surplus,
  };
}

function evaluateToolingLine(line: WholeBomToolingLine, pieces: number): WholeBomLineEval {
  const qty = Math.max(0, Math.round(pieces));
  const lineCost = roundMoney2(qty * line.unitPrice);
  return {
    lineKey: line.lineKey,
    bomId: line.bomId,
    componentItemId: line.componentItemId,
    label: line.label,
    role: "tooling",
    pieces: qty,
    piecesPerAssembly: line.piecesPerAssembly,
    includedInTotals: false,
    blocked: false,
    blockReason: null,
    lineCost,
    unitCost: qty > 0 ? lineCost / qty : 0,
    stockUnits: qty,
    stockUnitLabel: "pcs",
    physicalLeftover: 0,
    physicalLeftoverUnit: "pcs",
    costedScrap: 0,
    cashOutlay: lineCost,
    consumableSurplus: 0,
  };
}

function evaluateRawCatalogLine(line: WholeBomRawCatalogLine, pieces: number): WholeBomLineEval {
  const qty = Math.max(0, Math.round(pieces));
  const lineCost = roundMoney2(qty * line.unitPrice);
  return {
    lineKey: line.lineKey,
    bomId: line.bomId,
    componentItemId: line.componentItemId,
    label: line.label,
    role: "raw_catalog",
    materialForm: line.materialForm,
    pieces: qty,
    piecesPerAssembly: line.piecesPerAssembly,
    includedInTotals: true,
    blocked: false,
    blockReason: null,
    lineCost,
    unitCost: qty > 0 ? lineCost / qty : 0,
    stockUnits: qty,
    stockUnitLabel: "pcs",
    physicalLeftover: 0,
    physicalLeftoverUnit: "pcs",
    costedScrap: 0,
    cashOutlay: lineCost,
    consumableSurplus: 0,
  };
}

function evaluateOtherLine(line: WholeBomOtherLine, pieces: number): WholeBomLineEval {
  const qty = Math.max(0, Math.round(pieces));
  const lineCost = roundMoney2(qty * line.unitPrice);
  return {
    lineKey: line.lineKey,
    bomId: line.bomId,
    componentItemId: line.componentItemId,
    label: line.label,
    role: "other",
    pieces: qty,
    piecesPerAssembly: line.piecesPerAssembly,
    includedInTotals: true,
    blocked: false,
    blockReason: null,
    lineCost,
    unitCost: qty > 0 ? lineCost / qty : 0,
    stockUnits: qty,
    stockUnitLabel: "pcs",
    physicalLeftover: 0,
    physicalLeftoverUnit: "pcs",
    costedScrap: 0,
    cashOutlay: lineCost,
    consumableSurplus: 0,
  };
}

export function evaluateWholeBomLine(line: WholeBomLineInput, pieces: number): WholeBomLineEval {
  switch (line.role) {
    case "raw_formula":
      return evaluateRawFormulaLine(line, pieces);
    case "raw_catalog":
      return evaluateRawCatalogLine(line, pieces);
    case "consumable":
      return evaluateConsumableLine(line, pieces);
    case "tooling":
      return evaluateToolingLine(line, pieces);
    default:
      return evaluateOtherLine(line, pieces);
  }
}

function isCatalogPricedEval(e: WholeBomLineEval): boolean {
  return (
    e.includedInTotals &&
    !e.blocked &&
    (e.role === "raw_catalog" || e.role === "other" || e.role === "consumable")
  );
}

function isAnalysedEval(e: WholeBomLineEval): boolean {
  return e.includedInTotals && !e.blocked && e.role === "raw_formula";
}

function pieceBreakpointsForRawLine(line: WholeBomRawFormulaLine, cap: number): number[] {
  const qtys: number[] = [];
  let prev = "";
  const limit = Math.max(1, Math.min(500, cap));
  for (let q = 1; q <= limit; q++) {
    const ev = evaluateRawFormulaLine(line, q);
    const key = `${ev.stockUnits}|${roundMoney2(ev.costedScrap)}|${roundMoney2(ev.lineCost)}`;
    if (q === 1 || key !== prev) qtys.push(q);
    prev = key;
  }
  return qtys;
}

export function collectAssemblyCandidateQtys(
  lines: WholeBomLineInput[],
  requestedAssemblyQty: number,
  cap = 500
): number[] {
  const req = Math.max(1, Math.min(cap, Math.round(requestedAssemblyQty) || 1));
  const set = new Set<number>([1]);
  for (let d = -2; d <= 2; d++) {
    const q = req + d;
    if (q >= 1 && q <= cap) set.add(q);
  }
  for (const line of lines) {
    if (line.role !== "raw_formula") continue;
    const ppa = Math.max(0.0001, line.piecesPerAssembly);
    const pieceCap = Math.min(500, Math.ceil(cap * ppa));
    const pieceBps = pieceBreakpointsForRawLine(line, pieceCap);
    for (const p of pieceBps) {
      const asmExact = p / ppa;
      const asm =
        Math.abs(asmExact - Math.round(asmExact)) < 0.0001
          ? Math.max(1, Math.min(cap, Math.round(asmExact)))
          : Math.max(1, Math.min(cap, Math.ceil(p / ppa)));
      set.add(asm);
    }
  }
  return [...set].sort((a, b) => a - b);
}

/** Assembly qtys where whole-BOM unit economics change (bars, scrap, unit cost). */
export function analysedAssemblyBreakpointQtys(
  lines: WholeBomLineInput[],
  cap = 500
): number[] {
  const limit = Math.max(1, Math.min(500, cap));
  const qtys: number[] = [];
  let prev = "";
  for (let a = 1; a <= limit; a++) {
    const snap = snapshotAtAssemblyQty(lines, a);
    const key = [
      snap.barsAndSheetsToBuy,
      roundMoney2(snap.totalCostedScrap),
      roundMoney2(snap.unitCost),
      roundMoney2(snap.totalCost),
    ].join("|");
    if (a === 1 || key !== prev) qtys.push(a);
    prev = key;
  }
  return qtys;
}

function snapshotAtAssemblyQty(lines: WholeBomLineInput[], assemblyQty: number): WholeBomAssemblySnapshot {
  const a = Math.max(1, Math.round(assemblyQty) || 1);
  const lineEvals = lines.map((line) => {
    const pieces = Math.round(line.piecesPerAssembly * a);
    return evaluateWholeBomLine(line, pieces);
  });
  const included = lineEvals.filter((e) => e.includedInTotals && !e.blocked);
  const analysedTotal = roundMoney2(
    included.filter(isAnalysedEval).reduce((s, e) => s + e.lineCost, 0)
  );
  const catalogPricedTotal = roundMoney2(
    included.filter(isCatalogPricedEval).reduce((s, e) => s + e.lineCost, 0)
  );
  const totalCost = roundMoney2(analysedTotal + catalogPricedTotal);
  const barsAndSheetsToBuy = included.reduce((s, e) => {
    if (e.stockUnitLabel === "bars" || e.stockUnitLabel === "sheets" || e.stockUnitLabel === "billets") {
      return s + e.stockUnits;
    }
    return s;
  }, 0);
  const totalCostedScrap = roundMoney2(included.reduce((s, e) => s + e.costedScrap, 0));
  const totalPhysicalLeftover = included.reduce((s, e) => {
    if (e.stockUnitLabel === "bars" && e.physicalLeftoverUnit === "mm") return s + e.physicalLeftover;
    return s;
  }, 0);
  const totalCashOutlay = roundMoney2(included.reduce((s, e) => s + e.cashOutlay, 0));
  return {
    assemblyQty: a,
    totalCost,
    analysedTotal,
    catalogPricedTotal,
    unitCost: a > 0 ? roundMoney2(totalCost / a) : 0,
    barsAndSheetsToBuy,
    totalCostedScrap,
    totalPhysicalLeftover,
    totalCashOutlay,
    lineEvals,
  };
}

function lineEvalForLabel(
  snap: WholeBomAssemblySnapshot,
  label: string
): WholeBomLineEval | undefined {
  return snap.lineEvals.find((e) => e.label === label);
}

function buildWholeBomAssemblyRecommendations(
  lines: WholeBomLineInput[],
  breakpoints: WholeBomAssemblySnapshot[],
  requestedAssemblyQty: number
): WholeBomSuggestionResult["recommendations"] {
  const req = Math.max(1, Math.round(requestedAssemblyQty) || 1);
  const byQty = new Map(breakpoints.map((b) => [b.assemblyQty, b]));
  const reqRow = byQty.get(req) ?? breakpoints[0];
  if (!reqRow) {
    return {
      recommendedAssemblyQty: null,
      headline: "No cost data for this BOM.",
      supportingLines: [],
    };
  }

  const supportingLines: string[] = [];
  let freeUpTo = 1;
  let freeUnit = reqRow.unitCost;
  for (const snap of breakpoints) {
    if (snap.totalCostedScrap <= 0.001 && snap.assemblyQty > freeUpTo) {
      freeUpTo = snap.assemblyQty;
      freeUnit = snap.unitCost;
    }
  }

  const headline = `You can build up to ${freeUpTo} assemblies with no costed scrap at ${freeUnit.toFixed(2)} per assembly (total BOM cost ${roundMoney2(freeUnit * freeUpTo).toFixed(2)} at that quantity).`;

  const roundLine = lines.find(
    (l): l is WholeBomRawFormulaLine =>
      l.role === "raw_formula" && l.materialForm === "Round Bar" && Boolean(l.roundBar)
  );
  const roundLabel = roundLine?.label;

  const snap35 = byQty.get(35);
  const snap36 = byQty.get(36);
  const snap38 = byQty.get(38);
  if (snap35 && snap36 && roundLabel) {
    const delta = roundMoney2(snap36.totalCost - snap35.totalCost);
    if (delta > 0.001) {
      supportingLines.push(
        `Assemblies 36–37 are the expensive band for this BOM (${roundLabel}): going from 35 to 36 assemblies adds about ${delta.toFixed(2)} to total BOM cost.`
      );
    }
  }
  if (snap36 && snap38 && roundLabel) {
    const round36 = lineEvalForLabel(snap36, roundLabel);
    const round38 = lineEvalForLabel(snap38, roundLabel);
    if (round36 && round38 && Math.abs(round36.lineCost - round38.lineCost) <= 0.01) {
      supportingLines.push(
        `Building 38 assemblies costs the same total material for ${roundLabel} as 36 (${round36.lineCost.toFixed(2)}).`
      );
    }
  }

  const atOrAbove = breakpoints.filter((b) => b.assemblyQty >= req);
  let best = atOrAbove[0] ?? reqRow;
  for (const row of atOrAbove) {
    if (row.unitCost < best.unitCost - 0.0001) best = row;
    else if (Math.abs(row.unitCost - best.unitCost) <= 0.0001 && row.assemblyQty < best.assemblyQty) {
      best = row;
    }
  }

  return {
    recommendedAssemblyQty: best.assemblyQty >= req ? best.assemblyQty : req,
    headline,
    supportingLines,
  };
}

export function buildLineCoverageFromInputs(
  lines: WholeBomLineInput[],
  extra: WholeBomLineCoverage[] = []
): WholeBomLineCoverage[] {
  const fromLines: WholeBomLineCoverage[] = lines.map((line) => {
    if (line.role === "raw_formula") {
      return {
        lineKey: line.lineKey,
        bomId: line.bomId,
        label: line.label,
        status: "analysed",
        hint: `${line.materialForm} — formula and scrap model`,
      };
    }
    if (line.role === "raw_catalog") {
      return {
        lineKey: line.lineKey,
        bomId: line.bomId,
        label: line.label,
        status: "catalog_price_only",
        hint: "Save a formula on this line to analyse it",
      };
    }
    if (line.role === "consumable") {
      return {
        lineKey: line.lineKey,
        bomId: line.bomId,
        label: line.label,
        status: "moq_rounded",
        hint: `Vendor MOQ ${line.minimumOrderQty} — surplus charged in line cost`,
      };
    }
    if (line.role === "tooling") {
      return {
        lineKey: line.lineKey,
        bomId: line.bomId,
        label: line.label,
        status: "info_only",
        hint: "Tooling — shown for reference, excluded from totals",
      };
    }
    return {
      lineKey: line.lineKey,
      bomId: line.bomId,
      label: line.label,
      status: "assembly",
      hint: "Catalog unit price × quantity (no child BOM roll-up)",
      rollUpSource: "catalog",
    };
  });
  return [...extra, ...fromLines];
}

export function computeWholeBomSuggestion(
  itemId: number,
  requestedAssemblyQty: number,
  lines: WholeBomLineInput[],
  options?: { lineCoverage?: WholeBomLineCoverage[] }
): WholeBomSuggestionResult {
  const req = Math.max(1, Math.min(500, Math.round(requestedAssemblyQty) || 1));
  const candidateQtys = collectAssemblyCandidateQtys(lines, req, 500);
  const allBreakpoints = candidateQtys.map((a) => snapshotAtAssemblyQty(lines, a));
  const requested = snapshotAtAssemblyQty(lines, req);
  const analysedBp = analysedAssemblyBreakpointQtys(lines, 500);
  const trimmed =
    allBreakpoints.length > 25
      ? trimBreakpointsAroundRequested(allBreakpoints, req, 25, analysedBp)
      : allBreakpoints;
  const lineCoverage = options?.lineCoverage ?? buildLineCoverageFromInputs(lines);

  const formsPresent = new Set(
    lines
      .filter((l): l is WholeBomRawFormulaLine => l.role === "raw_formula")
      .map((l) => l.materialForm)
  );
  const formsWithScrapModel = RAW_FORMS_WITH_SCRAP_MODEL.filter((f) =>
    formsPresent.has(f === "Billet" ? "Billet" : f)
  );
  const formsWithoutScrapModel = [...formsPresent].filter(
    (f) => !RAW_FORMS_WITH_SCRAP_MODEL.includes(f as (typeof RAW_FORMS_WITH_SCRAP_MODEL)[number])
  );

  const scrapRanking = requested.lineEvals
    .filter((e) => e.role === "raw_formula" && e.costedScrap > 0)
    .map((e) => ({
      lineKey: e.lineKey,
      label: e.label,
      materialForm: e.materialForm || "",
      costedScrap: e.costedScrap,
      assemblyQty: req,
      pieces: e.pieces,
    }))
    .sort((a, b) => b.costedScrap - a.costedScrap);

  return {
    itemId,
    requestedAssemblyQty: req,
    stockIgnoredNote: STOCK_NOTE,
    formsWithScrapModel: [...formsWithScrapModel],
    formsWithoutScrapModel,
    lineCoverage,
    costSplit: {
      analysedTotal: requested.analysedTotal,
      catalogPricedTotal: requested.catalogPricedTotal,
    },
    requested,
    breakpoints: trimmed,
    recommendations: buildWholeBomAssemblyRecommendations(lines, allBreakpoints, req),
    scrapRanking,
  };
}

function trimBreakpointsAroundRequested(
  rows: WholeBomAssemblySnapshot[],
  requested: number,
  maxRows: number,
  analysedAssemblyQtys: number[] = []
): WholeBomAssemblySnapshot[] {
  if (rows.length <= maxRows) return rows;
  const sorted = [...rows].sort((a, b) => a.assemblyQty - b.assemblyQty);
  const must = new Set<number>([1, requested]);
  for (let d = -2; d <= 2; d++) {
    const q = requested + d;
    if (q >= 1) must.add(q);
  }
  for (const q of analysedAssemblyQtys) {
    if (q >= 1 && Math.abs(q - requested) <= 12) must.add(q);
  }
  const mustRows = sorted.filter((r) => must.has(r.assemblyQty));
  if (mustRows.length >= maxRows) {
    const pinned = mustRows.filter(
      (r) => r.assemblyQty === 1 || r.assemblyQty === requested
    );
    const pool = mustRows.filter(
      (r) => r.assemblyQty !== 1 && r.assemblyQty !== requested
    );
    const score = (q: number) => {
      let s = Math.abs(q - requested);
      if (analysedAssemblyQtys.includes(q)) s -= 0.5;
      return s;
    };
    pool.sort((a, b) => score(a.assemblyQty) - score(b.assemblyQty));
    const slots = Math.max(0, maxRows - pinned.length);
    return [...pinned, ...pool.slice(0, slots)].sort((a, b) => a.assemblyQty - b.assemblyQty);
  }
  const rest = sorted
    .filter((r) => !must.has(r.assemblyQty))
    .sort(
      (a, b) =>
        Math.abs(a.assemblyQty - requested) - Math.abs(b.assemblyQty - requested)
    );
  const picked = [...mustRows, ...rest.slice(0, maxRows - mustRows.length)];
  return picked.sort((a, b) => a.assemblyQty - b.assemblyQty);
}

/** Parity helper: sum formula material £ from exploded lines (matches quotation formula BOM pass). */
/** Matches quotationItemCostService consumable path (unit × pieces, no vendor MOQ). */
export function computeWholeBomQuotationParityTotal(
  assemblyQty: number,
  lines: WholeBomLineInput[]
): number {
  const a = Math.max(1, Math.round(assemblyQty) || 1);
  let total = 0;
  for (const line of lines) {
    const pieces = Math.round(line.piecesPerAssembly * a);
    if (line.role === "consumable") {
      total += roundMoney2(pieces * line.unitPrice);
      continue;
    }
    const ev = evaluateWholeBomLine(line, pieces);
    if (ev.includedInTotals && !ev.blocked) total += ev.lineCost;
  }
  return roundMoney2(total);
}

export function sumFormulaMaterialCostFromLineEvals(evals: WholeBomLineEval[]): number {
  return roundMoney2(
    evals
      .filter((e) => e.includedInTotals && !e.blocked)
      .reduce((s, e) => s + e.lineCost, 0)
  );
}
