import type { DimensionalRowProposal } from "../dimensionalExtractionEngine";
import type { DimensionalExclusionRegion } from "./exclusionRegions";
import { proposalUsesExcludedText } from "./exclusionRegions";

export type GroundTruthRow = {
  ref: number;
  characteristic: string;
  nominal: string;
  tol: string;
  min: string;
  max: string;
  style: string;
  note?: string;
};

export type GroundTruthPage = {
  page: number;
  drawingId: string;
  mode: string;
  rows: GroundTruthRow[];
};

export type BalloonGroundTruthFile = {
  sourcePdf: string;
  tableExclusionPerPage: Omit<DimensionalExclusionRegion, "page">;
  pages: GroundTruthPage[];
};

/** Table tol is symmetric ± only (excludes bilateral +a/-b rows — PR-2). */
export function isSymmetricPlusMinusTol(tol: string): boolean {
  const t = tol.trim();
  if (!t.startsWith("±")) return false;
  if (/\/\s*-/.test(t)) return false;
  if (/\+/.test(t.replace(/^±/, ""))) return false;
  return true;
}

/** Rows in scope for PR-1 R1 benchmark (22 of 36 in synthetic fixture). */
export function pr1SymmetricRows(gt: BalloonGroundTruthFile): GroundTruthRow[] {
  return gt.pages.flatMap((p) => p.rows.filter((r) => isSymmetricPlusMinusTol(r.tol)));
}

/** Ratchet floor — measured on balloon text-layer harness (PR-1 symmetric ± rows only). */
export const PR1_BALLOON_MIN_MATCHED = 22;

/** Table tol is bilateral / unilateral +a/-b (excludes symmetric ± — PR-1). */
export function isBilateralRowTol(tol: string): boolean {
  if (isSymmetricPlusMinusTol(tol)) return false;
  const t = tol.trim();
  return /\+/.test(t) && /\//.test(t);
}

/** Rows in scope for PR-2 R2 benchmark (14 of 36 in synthetic fixture). */
export function pr2BilateralRows(gt: BalloonGroundTruthFile): GroundTruthRow[] {
  return gt.pages.flatMap((p) => p.rows.filter((r) => isBilateralRowTol(r.tol)));
}

/** Ratchet floor — measured PR-2 bilateral rows (set after harness run). */
export const PR2_BALLOON_MIN_MATCHED = 14;

/** Full balloon fixture — all 36 rows matched (PR-3 ratchet, prefix-aware R1/R2). */
export const PR3_BALLOON_FULL_MIN_MATCHED = 36;

/** Vector balloon numbers detected (1–6 per page × 6 pages). PR-6b ratchet. */
export const PR6_BALLOON_VECTOR_MIN_DETECTED = 36;

/** Linked proposal balloonRef matches GT ref (PR-6d/e). */
export const PR6_BALLOON_REF_MIN_MATCHED = 36;

export function exclusionRegionsForBalloonFixture(gt: BalloonGroundTruthFile): DimensionalExclusionRegion[] {
  const { x0, y0, x1, y1, label } = gt.tableExclusionPerPage;
  return gt.pages.map((p) => ({
    page: p.page,
    x0,
    y0,
    x1,
    y1,
    label,
  }));
}

function normNum(s: string | null | undefined): number | null {
  if (s == null || s === "") return null;
  const n = Number(String(s).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function rowDimLabel(row: GroundTruthRow): string {
  return [row.nominal, row.tol].filter(Boolean).join(" ").trim();
}

export type HarnessMatchStatus = "match" | "partial" | "missing";

export type HarnessRowResult = {
  ref: number;
  status: HarnessMatchStatus;
  groundTruth: GroundTruthRow;
  proposal?: DimensionalRowProposal;
};

export type HarnessPageReport = {
  page: number;
  drawingId: string;
  matched: number;
  partial: number;
  missing: number;
  extras: DimensionalRowProposal[];
  tableLeaks: DimensionalRowProposal[];
  circledDigitFalsePositives: DimensionalRowProposal[];
  balloonNumbersDetected: number[];
  rowResults: HarnessRowResult[];
};

export type HarnessReport = {
  pages: HarnessPageReport[];
  totals: {
    matched: number;
    partial: number;
    missing: number;
    extras: number;
    tableLeaks: number;
    circledDigitFalsePositives: number;
  };
};

function proposalMatchesRow(prop: DimensionalRowProposal, row: GroundTruthRow): {
  dimOk: boolean;
  minOk: boolean;
  maxOk: boolean;
} {
  const pDim = (prop.dimensionText || "").toLowerCase();
  const rDim = rowDimLabel(row).toLowerCase();
  const pMin = normNum(prop.minValue);
  const pMax = normNum(prop.maxValue);
  const rMin = normNum(row.min);
  const rMax = normNum(row.max);

  let dimOk =
    pDim.includes(rDim) ||
    rDim.includes(pDim) ||
    pDim.includes(row.nominal.toLowerCase().replace(/ø/g, "Ø"));

  const minOk = pMin != null && rMin != null ? Math.abs(pMin - rMin) <= 0.02 : pMin == null && rMin == null;
  const maxOk = pMax != null && rMax != null ? Math.abs(pMax - rMax) <= 0.02 : pMax == null && rMax == null;

  if (!dimOk) {
    for (const part of [row.nominal, row.tol, rowDimLabel(row)]) {
      if (part && pDim.includes(part.toLowerCase())) dimOk = true;
    }
  }

  return { dimOk, minOk, maxOk };
}

function isCircledDigitFalsePositive(prop: DimensionalRowProposal): boolean {
  const d = String(prop.dimensionText || "").trim();
  if (!/^\d{1,2}$/.test(d)) return false;
  if (prop.minValue != null || prop.maxValue != null) return false;
  const n = Number(d);
  return n >= 1 && n <= 99;
}

/** Compare proposals to per-page ground truth (benchmark harness). */
export function compareProposalsToGroundTruth(
  proposals: DimensionalRowProposal[],
  groundRows: GroundTruthRow[],
  exclusionRegions: DimensionalExclusionRegion[] | undefined,
  page: number
): Omit<HarnessPageReport, "page" | "drawingId"> {
  const pageRegions = exclusionRegions?.filter((r) => r.page === page) ?? [];
  const tableLeaks = proposals.filter(
    (p) => p.source === "limit_stack" && proposalUsesExcludedText(p.extractionMetaJson, pageRegions)
  );

  const matchedRows: HarnessRowResult[] = [];
  const used = new Set<number>();

  for (const row of groundRows) {
    let best: { idx: number; prop: DimensionalRowProposal; dimOk: boolean; minOk: boolean; maxOk: boolean } | null =
      null;
    let bestScore = 0;
    proposals.forEach((prop, idx) => {
      if (used.has(idx)) return;
      const m = proposalMatchesRow(prop, row);
      const score = (m.dimOk ? 2 : 0) + (m.minOk ? 1 : 0) + (m.maxOk ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { idx, prop, ...m };
      }
    });

    if (best && bestScore >= 3) {
      used.add(best.idx);
      matchedRows.push({ ref: row.ref, status: "match", groundTruth: row, proposal: best.prop });
    } else if (best && bestScore >= 2) {
      used.add(best.idx);
      matchedRows.push({ ref: row.ref, status: "partial", groundTruth: row, proposal: best.prop });
    } else {
      matchedRows.push({ ref: row.ref, status: "missing", groundTruth: row });
    }
  }

  const extras = proposals.filter((_, idx) => !used.has(idx));
  const circledDigitFalsePositives = proposals.filter(isCircledDigitFalsePositive);

  return {
    matched: matchedRows.filter((r) => r.status === "match").length,
    partial: matchedRows.filter((r) => r.status === "partial").length,
    missing: matchedRows.filter((r) => r.status === "missing").length,
    extras,
    tableLeaks,
    circledDigitFalsePositives,
    balloonNumbersDetected: [],
    rowResults: matchedRows,
  };
}

export function summarizeHarness(report: HarnessReport): string {
  const lines = [
    `Harness totals: match=${report.totals.matched} partial=${report.totals.partial} missing=${report.totals.missing} extras=${report.totals.extras} tableLeaks=${report.totals.tableLeaks}`,
  ];
  for (const p of report.pages) {
    lines.push(
      `  p${p.page} ${p.drawingId}: match=${p.matched} partial=${p.partial} missing=${p.missing} leaks=${p.tableLeaks.length} falseDigits=${p.circledDigitFalsePositives.length}`
    );
  }
  return lines.join("\n");
}

export type BalloonRefHarnessRow = {
  ref: number;
  balloonRef: number | null;
  linkMethod: string | null;
  status: HarnessMatchStatus;
};

export function compareBalloonRefsOnMatchedRows(
  proposals: DimensionalRowProposal[],
  groundRows: GroundTruthRow[],
  exclusionRegions: DimensionalExclusionRegion[] | undefined,
  page: number
): { matched: number; mismatches: { ref: number; expected: number; got: number | null }[] } {
  const slice = compareProposalsToGroundTruth(proposals, groundRows, exclusionRegions, page);
  let matched = 0;
  const mismatches: { ref: number; expected: number; got: number | null }[] = [];

  for (const rr of slice.rowResults) {
    if (rr.status !== "match" || !rr.proposal) continue;
    const got = rr.proposal.extractionMetaJson?.balloonRef;
    const gotNum = typeof got === "number" ? got : null;
    if (gotNum === rr.ref) matched += 1;
    else mismatches.push({ ref: rr.ref, expected: rr.ref, got: gotNum });
  }

  return { matched, mismatches };
}
