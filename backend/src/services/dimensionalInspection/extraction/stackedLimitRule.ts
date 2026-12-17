import type { DimensionalRowProposal } from "../dimensionalExtractionEngine";
import type { DimensionalRowConfidence, DimensionalRowSource } from "../../../entity/dimensionalInspection.types";
import type { PdfTextItem } from "../../../shared/pdf/types";
import { isNearTitleBlockAnchor, unionItemsBboxMeta } from "./titleBlockExclusion";

/** Frozen R0 — stacked limit pairs (horizontal & ~90° rotated). Do not change matching logic without explicit approval. */
export const STACKED_LIMIT_FORMAT_RULE = "stacked_limit" as const;

export const TITLE_BLOCK_IGNORE =
  /UNLESS OTHERWISE|TOLERANCES|THIRD ANGLE|DRAWN TO SCALE|REMOVE ALL|IF IN DOUBT|SECTION\s+[A-Z]|FIRST ISSUE|DRAWING\s*NO|TITLE:|MATERIAL:|HARDNESS:|REV\s*DESCRIPTION|HASTELLOY|HRB/i;

export function parseDecimalToken(str: string): number | null {
  const m = str.trim().match(/^[Ø⌀]?\s*(\d+\.\d{2,4})$/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

export function hasDiameterSymbolNearby(items: PdfTextItem[], target: PdfTextItem, maxDist = 25): boolean {
  if (/[Ø⌀]/.test(target.str)) return true;
  return items.some(
    (other) =>
      other !== target &&
      other.page === target.page &&
      /^[Ø⌀]\s*$/.test(other.str.trim()) &&
      Math.hypot(other.x - target.x, other.y - target.y) <= maxDist
  );
}

export function isRotatedText(rotationDeg: number): boolean {
  const norm = ((Math.round(rotationDeg) % 360) + 360) % 360;
  return norm !== 0 && norm !== 360;
}

export type StackedLimitRuleResult = {
  horizStacks: DimensionalRowProposal[];
  rotatedStacks: DimensionalRowProposal[];
  usedItems: Set<PdfTextItem>;
};

/**
 * R0 — Pair stacked numeric limits on the same page (verbatim behavior from pre–PR-0 engine).
 */
export function extractStackedLimitProposals(items: PdfTextItem[]): StackedLimitRuleResult {
  const usedItems = new Set<PdfTextItem>();
  const decimalItems = items.filter((item) => {
    if (TITLE_BLOCK_IGNORE.test(item.str)) return false;
    return parseDecimalToken(item.str) !== null;
  });

  const candidatePairs: Array<{
    a: PdfTextItem;
    b: PdfTextItem;
    dist: number;
  }> = [];

  for (let i = 0; i < decimalItems.length; i++) {
    for (let j = i + 1; j < decimalItems.length; j++) {
      const a = decimalItems[i];
      const b = decimalItems[j];
      if (a.page !== b.page) continue;
      if (Math.abs(a.rotationDeg - b.rotationDeg) > 15) continue;
      const dx = Math.abs(a.x - b.x);
      const dy = Math.abs(a.y - b.y);
      const alignedHorizStack = dx <= 8 && dy > 2 && dy <= 45;
      const alignedRotStack = isRotatedText(a.rotationDeg) && dy <= 8 && dx > 2 && dx <= 45;
      if (alignedHorizStack || alignedRotStack) {
        candidatePairs.push({ a, b, dist: Math.hypot(dx, dy) });
      }
    }
  }

  candidatePairs.sort((p1, p2) => p1.dist - p2.dist);

  const horizStacks: DimensionalRowProposal[] = [];
  const rotatedStacks: DimensionalRowProposal[] = [];

  for (const pair of candidatePairs) {
    if (usedItems.has(pair.a) || usedItems.has(pair.b)) continue;
    if (isNearTitleBlockAnchor(pair.a, items) || isNearTitleBlockAnchor(pair.b, items)) continue;
    const valA = parseDecimalToken(pair.a.str)!;
    const valB = parseDecimalToken(pair.b.str)!;
    if (valA === valB) continue;

    usedItems.add(pair.a);
    usedItems.add(pair.b);

    const minNum = Math.min(valA, valB);
    const maxNum = Math.max(valA, valB);
    const minStr =
      valA <= valB ? pair.a.str.replace(/^[Ø⌀]\s*/, "").trim() : pair.b.str.replace(/^[Ø⌀]\s*/, "").trim();
    const maxStr =
      valA <= valB ? pair.b.str.replace(/^[Ø⌀]\s*/, "").trim() : pair.a.str.replace(/^[Ø⌀]\s*/, "").trim();

    const hasDiam = hasDiameterSymbolNearby(items, pair.a) || hasDiameterSymbolNearby(items, pair.b);
    const prefix = hasDiam ? "Ø" : "";
    const rotated = isRotatedText(pair.a.rotationDeg) || isRotatedText(pair.b.rotationDeg);

    const prop: DimensionalRowProposal = {
      key: `stack:${prefix}${minStr}/${maxStr}`,
      dimensionText: `${prefix}${minStr} / ${maxStr}`,
      minValue: String(minNum),
      maxValue: String(maxNum),
      source: "limit_stack" as DimensionalRowSource,
      confidence: (rotated ? "low" : "high") as DimensionalRowConfidence,
      extractionMetaJson: {
        method: "text_layer",
        kind: "limit_stack",
        formatRule: STACKED_LIMIT_FORMAT_RULE,
        page: pair.a.page,
        rotationDeg: pair.a.rotationDeg,
        bbox: unionItemsBboxMeta([pair.a, pair.b]),
        items: [
          { str: pair.a.str, x: pair.a.x, y: pair.a.y, width: pair.a.width, height: pair.a.height, rotationDeg: pair.a.rotationDeg },
          { str: pair.b.str, x: pair.b.x, y: pair.b.y, width: pair.b.width, height: pair.b.height, rotationDeg: pair.b.rotationDeg },
        ],
      },
    };

    if (rotated) {
      rotatedStacks.push(prop);
    } else {
      horizStacks.push(prop);
    }
  }

  return { horizStacks, rotatedStacks, usedItems };
}
