import {
  computeRoundBarFormula,
  DEFAULT_BAR_FACING_MM,
  DEFAULT_BAR_KERF_MM,
  DEFAULT_MIN_REUSABLE_MM,
  roundDisplay,
  roundMoney2,
  type RoundBarFormulaResult,
} from "./materialFormulaCost";

export type RoundBarSuggestionRow = {
  qty: number;
  piecesPerBar: number;
  bars: number;
  leftoverMm: number;
  physicalLeftoverMm: number;
  scrapLengthMm: number;
  scrapCost: number;
  unitPrice: number;
  lineCost: number;
  classification: "off-cut" | "scrap" | "none";
};

export type StockLengthComparison = {
  stockLengthMm: number;
  odMm: number;
  sizeItemId?: number;
  sizeLabel?: string | null;
  piecesPerBar: number;
  unitPrice: number;
  scrapCost: number;
  bars: number;
  blocked: boolean;
  blockReason: string | null;
};

export type RoundBarSuggestionInput = {
  odMm: number;
  lengthPerPieceMm: number;
  kerfMm?: number;
  facingMm?: number;
  densityGcm3: number;
  pricePerKg: number;
  minReusableMm?: number;
};

export type RoundBarLengthCandidate = {
  stockLengthMm: number;
  odMm?: number;
  sizeItemId?: number;
  sizeLabel?: string | null;
};

export type RoundBarMetricKind = "costed_unit" | "physical_leftover" | "bars_purchased";

export type RoundBarMetricHighlight = {
  kind: RoundBarMetricKind;
  label: string;
  /** Advisory qty (may be below requested — informational only). */
  qty: number;
  detail: string;
};

export type RoundBarHeadlineRecommendation = {
  /** Primary advisory qty >= requestedQty when possible. */
  recommendedQty: number | null;
  headline: string;
  supportingLines: string[];
  metrics: RoundBarMetricHighlight[];
  /** Informational only — qty below requested with better economics. */
  belowRequestedInfo: string[];
};

const UNIT_EPS = 0.0001;
const LINE_COST_EPS = 0.02;

export function barsRequired(piecesPerBar: number, qty: number): number {
  if (piecesPerBar < 1) return 0;
  const full = Math.floor(qty / piecesPerBar);
  const last = qty % piecesPerBar;
  return full + (last > 0 ? 1 : 0);
}

function allowanceMm(base: RoundBarSuggestionInput): number {
  return (base.kerfMm ?? DEFAULT_BAR_KERF_MM) + (base.facingMm ?? DEFAULT_BAR_FACING_MM);
}

function leftoverOnLastBar(stockMm: number, cutMm: number, qty: number, piecesPerBar: number): number {
  const last = qty % piecesPerBar;
  if (last === 0) return 0;
  return Math.max(0, stockMm - last * cutMm);
}

function physicalLeftoverMm(
  stockMm: number,
  cutMm: number,
  qty: number,
  piecesPerBar: number,
  scrap: { leftoverFullBarMm: number; lastBarParts: number }
): number {
  if (scrap.lastBarParts > 0) {
    return leftoverOnLastBar(stockMm, cutMm, qty, piecesPerBar);
  }
  if (qty > 0 && qty % piecesPerBar === 0) {
    return Math.max(0, scrap.leftoverFullBarMm);
  }
  return 0;
}

function formulaRow(
  stockLengthMm: number,
  base: RoundBarSuggestionInput,
  qty: number
): RoundBarSuggestionRow {
  const minReusable = base.minReusableMm ?? DEFAULT_MIN_REUSABLE_MM;
  const r = computeRoundBarFormula({
    odMm: base.odMm,
    lengthPerPieceMm: base.lengthPerPieceMm,
    allowanceMm: allowanceMm(base),
    densityGcm3: base.densityGcm3,
    pricePerKg: base.pricePerKg,
    stockLengthMm,
    qty,
    minReusableMm: minReusable,
  });
  const p = r.scrap.piecesPerBar;
  const leftover = leftoverOnLastBar(stockLengthMm, r.cutLengthMm, qty, p);
  const phys = physicalLeftoverMm(stockLengthMm, r.cutLengthMm, qty, p, r.scrap);
  let classification: RoundBarSuggestionRow["classification"] = "none";
  if (r.scrap.scrapLengthMm > 0) classification = "scrap";
  else if (leftover >= minReusable) classification = "off-cut";
  return {
    qty,
    piecesPerBar: p,
    bars: barsRequired(p, qty),
    leftoverMm: leftover,
    physicalLeftoverMm: phys,
    scrapLengthMm: r.scrap.scrapLengthMm,
    scrapCost: r.scrapCost,
    unitPrice: r.unitPrice,
    lineCost: r.lineCost,
    classification,
  };
}

export function buildRoundBarQtyTable(
  stockLengthMm: number,
  base: RoundBarSuggestionInput,
  qtyMax: number
): RoundBarSuggestionRow[] {
  const cap = Math.max(1, Math.min(500, Math.round(qtyMax)));
  const rows: RoundBarSuggestionRow[] = [];
  for (let qty = 1; qty <= cap; qty++) {
    rows.push(formulaRow(stockLengthMm, base, qty));
  }
  return rows;
}

function rowBreakpointKey(row: RoundBarSuggestionRow): string {
  return `${row.bars}|${row.scrapLengthMm.toFixed(3)}|${row.classification}|${roundDisplay(row.unitPrice, 4)}`;
}

/** Breakpoint quantities (bar/scrap/unit changes) plus requested qty and neighbours, max 25 rows. */
export function buildRoundBarBreakpointQtyTable(
  stockLengthMm: number,
  base: RoundBarSuggestionInput,
  requestedQty: number,
  qtyMax: number,
  maxRows = 25
): RoundBarSuggestionRow[] {
  const cap = Math.max(requestedQty + 2, Math.min(500, Math.round(qtyMax)));
  const full = buildRoundBarQtyTable(stockLengthMm, base, cap);
  const breakpointQtys = new Set<number>();
  for (let i = 0; i < full.length; i++) {
    if (i === 0 || rowBreakpointKey(full[i]) !== rowBreakpointKey(full[i - 1])) {
      breakpointQtys.add(full[i].qty);
    }
  }
  const req = Math.max(1, Math.round(requestedQty) || 1);
  for (let d = -2; d <= 2; d++) {
    const q = req + d;
    if (q >= 1 && q <= cap) breakpointQtys.add(q);
  }
  const sorted = [...breakpointQtys].sort((a, b) => a - b);
  const byQty = new Map(full.map((r) => [r.qty, r]));
  const rows = sorted.map((q) => byQty.get(q)!).filter(Boolean);
  if (rows.length <= maxRows) return rows;
  const reqIdx = rows.findIndex((r) => r.qty === req);
  const half = Math.floor(maxRows / 2);
  let start = Math.max(0, reqIdx - half);
  let end = Math.min(rows.length, start + maxRows);
  start = Math.max(0, end - maxRows);
  return rows.slice(start, end);
}

export function filterRoundBarLengthSiblings(
  candidates: RoundBarLengthCandidate[],
  lineOdMm: number
): RoundBarLengthCandidate[] {
  const target = roundDisplay(lineOdMm, 4);
  return candidates.filter((c) => {
    const od = c.odMm != null ? roundDisplay(c.odMm, 4) : target;
    return Math.abs(od - target) < 0.0001;
  });
}

export function compareRoundBarStockLengths(
  lengths: RoundBarLengthCandidate[],
  base: RoundBarSuggestionInput,
  qty: number
): StockLengthComparison[] {
  const minReusable = base.minReusableMm ?? DEFAULT_MIN_REUSABLE_MM;
  return lengths.map((len) => {
    const odMm = len.odMm != null && len.odMm > 0 ? len.odMm : base.odMm;
    const r = computeRoundBarFormula({
      odMm,
      lengthPerPieceMm: base.lengthPerPieceMm,
      allowanceMm: allowanceMm(base),
      densityGcm3: base.densityGcm3,
      pricePerKg: base.pricePerKg,
      stockLengthMm: len.stockLengthMm,
      qty,
      minReusableMm: minReusable,
    });
    return {
      stockLengthMm: len.stockLengthMm,
      odMm,
      sizeItemId: len.sizeItemId,
      sizeLabel: len.sizeLabel,
      piecesPerBar: r.scrap.piecesPerBar,
      unitPrice: r.unitPrice,
      scrapCost: r.scrapCost,
      bars: barsRequired(r.scrap.piecesPerBar, qty),
      blocked: r.blocked,
      blockReason: r.blockReason,
    };
  });
}

function localMinimaQtys(
  table: RoundBarSuggestionRow[],
  value: (row: RoundBarSuggestionRow) => number,
  compare: (a: number, b: number) => boolean = (a, b) => a < b - UNIT_EPS
): number[] {
  const out: number[] = [];
  for (let i = 0; i < table.length; i++) {
    const v = value(table[i]);
    const prev = i > 0 ? value(table[i - 1]) : Infinity;
    const next = i < table.length - 1 ? value(table[i + 1]) : Infinity;
    if (compare(v, prev) && compare(v, next)) out.push(table[i].qty);
  }
  return out;
}

/** Highest qty on the cheapest unit-price plateau (ties on unit price). */
export function highestQtyOnCheapestUnitPlateau(
  table: RoundBarSuggestionRow[],
  qtyMax: number
): number {
  const cap = Math.min(table.length, qtyMax);
  if (cap < 1) return 1;
  let bestUnit = table[0].unitPrice;
  for (let i = 0; i < cap; i++) {
    if (table[i].unitPrice < bestUnit - UNIT_EPS) bestUnit = table[i].unitPrice;
  }
  let highest = 1;
  for (let i = 0; i < cap; i++) {
    if (Math.abs(table[i].unitPrice - bestUnit) <= UNIT_EPS) {
      highest = table[i].qty;
    }
  }
  return highest;
}

export function findCostedUnitLocalMinima(
  stockLengthMm: number,
  base: RoundBarSuggestionInput,
  qtyMax: number
): number[] {
  const table = buildRoundBarQtyTable(stockLengthMm, base, qtyMax);
  return localMinimaQtys(table, (r) => r.unitPrice);
}

/**
 * Best rack leftover qty within each distinct bar-purchase count (not local minima on the
 * full curve — partial last-bar qtys can look like minima e.g. 48 with 2950 mm leftover).
 */
export function findPhysicalLeftoverMinima(
  stockLengthMm: number,
  base: RoundBarSuggestionInput,
  qtyMax: number
): number[] {
  const table = buildRoundBarQtyTable(stockLengthMm, base, qtyMax);
  const byBars = new Map<number, { qty: number; leftover: number }>();
  for (const row of table) {
    const prev = byBars.get(row.bars);
    if (!prev || row.physicalLeftoverMm < prev.leftover - UNIT_EPS) {
      byBars.set(row.bars, { qty: row.qty, leftover: row.physicalLeftoverMm });
    } else if (
      prev &&
      Math.abs(row.physicalLeftoverMm - prev.leftover) <= UNIT_EPS &&
      row.qty < prev.qty
    ) {
      byBars.set(row.bars, { qty: row.qty, leftover: row.physicalLeftoverMm });
    }
  }
  return [...byBars.values()].map((v) => v.qty).sort((a, b) => a - b);
}

export function findBarsPurchasedBreakpoints(
  stockLengthMm: number,
  base: RoundBarSuggestionInput,
  qtyMax: number
): number[] {
  const table = buildRoundBarQtyTable(stockLengthMm, base, qtyMax);
  const out: number[] = [1];
  for (let i = 1; i < table.length; i++) {
    if (table[i].bars !== table[i - 1].bars) out.push(table[i].qty);
  }
  return out;
}

/** @deprecated Use metric helpers instead. */
export function findRoundBarSweetSpotQtys(
  stockLengthMm: number,
  base: RoundBarSuggestionInput,
  qtyMax: number
): number[] {
  return findCostedUnitLocalMinima(stockLengthMm, base, qtyMax);
}

export function roundBarFormulaAtQty(
  stockLengthMm: number,
  base: RoundBarSuggestionInput,
  qty: number
): RoundBarFormulaResult {
  return computeRoundBarFormula({
    odMm: base.odMm,
    lengthPerPieceMm: base.lengthPerPieceMm,
    allowanceMm: allowanceMm(base),
    densityGcm3: base.densityGcm3,
    pricePerKg: base.pricePerKg,
    stockLengthMm,
    qty,
    minReusableMm: base.minReusableMm ?? DEFAULT_MIN_REUSABLE_MM,
  });
}

function pickBestQtyAtOrAbove(
  table: RoundBarSuggestionRow[],
  requestedQty: number,
  score: (row: RoundBarSuggestionRow) => number,
  lowerIsBetter: boolean
): number | null {
  const candidates = table.filter((r) => r.qty >= requestedQty);
  if (candidates.length === 0) return null;
  let best = candidates[0];
  for (const row of candidates) {
    if (lowerIsBetter) {
      if (score(row) < score(best) - UNIT_EPS) best = row;
      else if (Math.abs(score(row) - score(best)) <= UNIT_EPS && row.qty < best.qty) best = row;
    } else if (score(row) > score(best) + UNIT_EPS) {
      best = row;
    } else if (Math.abs(score(row) - score(best)) <= UNIT_EPS && row.qty > best.qty) {
      best = row;
    }
  }
  return best.qty;
}

function formatAboutMoney(n: number): string {
  return roundMoney2(n).toFixed(2);
}

function marginalLineText(fromQty: number, toQty: number, fromLine: number, toLine: number): string {
  const delta = roundMoney2(toLine - fromLine);
  const pieces = toQty - fromQty;
  if (pieces <= 0) return "";
  return `going from ${fromQty} to ${toQty} adds about ${formatAboutMoney(delta)} for ${pieces} piece${pieces === 1 ? "" : "s"}`;
}

export function buildRoundBarHeadlineRecommendation(
  stockLengthMm: number,
  base: RoundBarSuggestionInput,
  requestedQty: number,
  qtyMax = 80
): RoundBarHeadlineRecommendation {
  const req = Math.max(1, Math.round(requestedQty) || 1);
  const cap = Math.max(req + 5, Math.min(500, qtyMax));
  const table = buildRoundBarQtyTable(stockLengthMm, base, cap);
  const byQty = new Map(table.map((r) => [r.qty, r]));
  const reqRow = byQty.get(req) ?? formulaRow(stockLengthMm, base, req);
  const reqBars = reqRow.bars;

  const freeUpTo = highestQtyOnCheapestUnitPlateau(table, cap);
  const sameBarCandidates = table.filter((r) => r.qty >= req && r.bars === reqBars);
  const bestUnitAtOrAbove =
    sameBarCandidates.length > 0
      ? pickBestQtyAtOrAbove(sameBarCandidates, req, (r) => r.unitPrice, true)
      : pickBestQtyAtOrAbove(table, req, (r) => r.unitPrice, true);

  const physicalMinima = findPhysicalLeftoverMinima(stockLengthMm, base, cap);
  const physicalNearReq = physicalMinima.filter(
    (q) => q >= Math.max(1, req - 40) && q <= req + 40
  );
  const barBreakpoints = findBarsPurchasedBreakpoints(stockLengthMm, base, cap);

  const plateauUnit = byQty.get(freeUpTo)?.unitPrice ?? reqRow.unitPrice;
  const metrics: RoundBarMetricHighlight[] = [
    {
      kind: "costed_unit",
      label: "Costed unit price",
      qty: freeUpTo,
      detail: `Lowest £/piece plateau — free up to qty ${freeUpTo} at ${formatUnitPriceShort(plateauUnit)}`,
    },
    {
      kind: "physical_leftover",
      label: "Physical leftover",
      qty: physicalMinima[0] ?? req,
      detail: physicalNearReq.length
        ? `Least rack leftover per bar count near qty ${physicalNearReq.slice(0, 3).join(", ")}`
        : physicalMinima.length
          ? `Least rack leftover per bar count at qty ${physicalMinima.slice(0, 3).join(", ")}`
          : "No distinct leftover minima in range",
    },
    {
      kind: "bars_purchased",
      label: "Bars purchased",
      qty: barBreakpoints[barBreakpoints.length - 1] ?? req,
      detail: `Bar count steps at qty ${barBreakpoints.slice(0, 6).join(", ")}${barBreakpoints.length > 6 ? "…" : ""}`,
    },
  ];

  const belowRequestedInfo: string[] = [];
  if (freeUpTo < req && freeUpTo >= 1) {
    const freeRow = byQty.get(freeUpTo);
    if (freeRow) {
      belowRequestedInfo.push(
        `Qty ${freeUpTo} has the same unit price (${formatUnitPriceShort(freeRow.unitPrice)}) but is below your requested ${req} pieces.`
      );
    }
  }

  const supportingLines: string[] = [];
  let recommendedQty: number | null = bestUnitAtOrAbove;
  let headline = "";

  if (recommendedQty != null) {
    const recRow = byQty.get(recommendedQty)!;
    headline = `Lowest costed unit at or above ${req} pieces: qty ${recommendedQty} (${formatUnitPriceShort(recRow.unitPrice)} / piece, line about ${formatAboutMoney(recRow.lineCost)}).`;
  } else {
    headline = `No quantities at or above ${req} in the scanned range.`;
  }

  if (freeUpTo >= req) {
    supportingLines.push(`Same £/piece as qty ${req} through qty ${freeUpTo} (free up to ${freeUpTo}).`);
  } else if (freeUpTo < req) {
    supportingLines.push(`Cheapest £/piece on this bar was qty ${freeUpTo}; your request is above that plateau.`);
  }

  const plateauUnitPrice = byQty.get(freeUpTo)?.unitPrice ?? reqRow.unitPrice;
  let bandStart: number | null = null;
  for (const row of table) {
    if (row.qty <= freeUpTo) continue;
    if (row.unitPrice > plateauUnitPrice + UNIT_EPS) {
      bandStart = row.qty;
      break;
    }
  }
  if (bandStart != null) {
    const bandEnd = bandStart + 1 <= cap ? bandStart + 1 : bandStart;
    const prev = byQty.get(bandStart - 1);
    const startRow = byQty.get(bandStart);
    if (prev && startRow) {
      const bandLabel =
        bandEnd > bandStart ? `Qty ${bandStart} and ${bandEnd}` : `Qty ${bandStart}`;
      const infoOnly = bandEnd < req;
      const prefix = infoOnly ? `${bandLabel} (below request) — expensive band:` : `${bandLabel} are the expensive band:`;
      supportingLines.push(`${prefix} ${marginalLineText(prev.qty, bandStart, prev.lineCost, startRow.lineCost)}.`);
    }
  }

  if (recommendedQty != null && recommendedQty > req) {
    const recRow = byQty.get(recommendedQty)!;
    const reqLine = reqRow.lineCost;
    if (Math.abs(recRow.lineCost - reqLine) <= LINE_COST_EPS) {
      supportingLines.push(
        `Building ${recommendedQty} instead of ${req} costs about the same total material (${formatAboutMoney(recRow.lineCost)}) for ${recommendedQty - req} more piece${recommendedQty - req === 1 ? "" : "s"}.`
      );
    }
  }

  let bestSameTotalAlt: number | null = null;
  for (let alt = req + 1; alt <= cap; alt++) {
    const altRow = byQty.get(alt);
    if (!altRow) continue;
    if (Math.abs(altRow.lineCost - reqRow.lineCost) <= LINE_COST_EPS) {
      if (bestSameTotalAlt == null || alt > bestSameTotalAlt) bestSameTotalAlt = alt;
    }
  }
  if (bestSameTotalAlt != null) {
    const altRow = byQty.get(bestSameTotalAlt)!;
    supportingLines.push(
      `Building ${bestSameTotalAlt} instead of ${req} costs about the same total material (${formatAboutMoney(altRow.lineCost)}) for ${bestSameTotalAlt - req} more piece${bestSameTotalAlt - req === 1 ? "" : "s"}.`
    );
  }

  return {
    recommendedQty,
    headline,
    supportingLines: [...new Set(supportingLines)],
    metrics,
    belowRequestedInfo,
  };
}

function formatUnitPriceShort(amount: number): string {
  return roundDisplay(amount, 4).toFixed(4);
}
