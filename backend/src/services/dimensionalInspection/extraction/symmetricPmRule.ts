import type { DimensionalRowProposal } from "../dimensionalExtractionEngine";
import type { PdfTextItem } from "../../../shared/pdf/types";
import type { PdfUserSpaceRect } from "../../../shared/pdf/types";
import { symmetricMinMax } from "./decimalMath";
import { isRotatedText } from "./stackedLimitRule";
import { textItemUserSpaceBbox } from "./textItemUserSpaceBbox";
import { TITLE_BLOCK_IGNORE } from "./stackedLimitRule";
import {
  buildCalloutRawText,
  COUNT_PREFIX_RE,
  DECIMAL_NOMINAL,
  findAdjacentCountItem,
  isLoneBalloonDigit,
  isRejectedPrefixOnlyCallout,
  parseNominalFragment,
  prefixMetaFromLead,
  SYMBOL_PREFIX_RE,
  type CalloutLead,
} from "./prefixCountRule";

export const SYMMETRIC_PM_FORMAT_RULE = "symmetric_pm" as const;

const BILATERAL_RE = /\+\s*[\d.]+\s*\/\s*-\s*[\d.]+/i;
const SYMMETRIC_SINGLE_RE = new RegExp(
  String.raw`^${COUNT_PREFIX_RE}${SYMBOL_PREFIX_RE}(${DECIMAL_NOMINAL})\s*(?:±|\+\/-)\s*(${DECIMAL_NOMINAL})\s*$`,
  "iu"
);
const TOL_ONLY_RE = /^(?:±|\+\/-)\s*(\d+\.\d{1,3})\s*$/;

const BASELINE_DY = 5;
const SPLIT_GAP_MAX_X = 140;

function hasBilateralShape(text: string): boolean {
  return BILATERAL_RE.test(text);
}

function unionBbox(a: PdfUserSpaceRect, b: PdfUserSpaceRect): PdfUserSpaceRect {
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.width, b.x + b.width);
  const y1 = Math.max(a.y + a.height, b.y + b.height);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

function bboxToMeta(bbox: PdfUserSpaceRect) {
  return {
    x: bbox.x,
    y: bbox.y,
    width: bbox.width,
    height: bbox.height,
    x1: bbox.x + bbox.width,
    y1: bbox.y + bbox.height,
  };
}

function leadFromSingleMatch(m: RegExpMatchArray): CalloutLead {
  const count = m[1] ? parseInt(m[1], 10) : null;
  const countRaw = m[1] && m[2] ? `${m[1]}${m[2]}` : null;
  const sym = m[3];
  const symbol = sym === "Ø" || sym === "ø" ? "Ø" : sym === "R" || sym === "r" ? "R" : null;
  return { count, countRaw, symbol, nominal: m[4] };
}

function makeProposal(
  items: PdfTextItem[],
  rawText: string,
  lead: CalloutLead,
  tol: string,
  band: ReturnType<typeof symmetricMinMax>
): DimensionalRowProposal | null {
  if (!band) return null;
  const prefix = prefixMetaFromLead(lead, rawText);
  const rotated = items.some((i) => isRotatedText(i.rotationDeg));
  let bbox = textItemUserSpaceBbox(items[0]);
  for (let i = 1; i < items.length; i++) {
    bbox = unionBbox(bbox, textItemUserSpaceBbox(items[i]));
  }
  const posKey = `${Math.round(bbox.x)}:${Math.round(bbox.y)}`;

  return {
    key: `sym:${band.nominal}±${band.tolerancePlus}@${posKey}`,
    dimensionText: prefix.rawText,
    minValue: band.min,
    maxValue: band.max,
    source: "printed",
    confidence: rotated ? "low" : "high",
    extractionMetaJson: {
      method: "text_layer",
      kind: "symmetric_pm",
      formatRule: SYMMETRIC_PM_FORMAT_RULE,
      rawText: prefix.rawText,
      count: prefix.count,
      symbol: prefix.symbol,
      nominal: prefix.nominal,
      tolerancePlus: band.tolerancePlus,
      toleranceMinus: band.toleranceMinus,
      page: items[0].page,
      bbox: bboxToMeta(bbox),
      rotationDeg: items[0].rotationDeg,
      items: items.map((i) => ({
        str: i.str,
        x: i.x,
        y: i.y,
        rotationDeg: i.rotationDeg,
      })),
    },
  };
}

function absorbAdjacentCount(
  item: PdfTextItem,
  allItems: PdfTextItem[],
  skip: Set<PdfTextItem>,
  lead: CalloutLead,
  rawText: string,
  items: PdfTextItem[]
): { lead: CalloutLead; rawText: string; items: PdfTextItem[]; extra: PdfTextItem[] } {
  if (lead.count != null) return { lead, rawText, items, extra: [] };
  const countItem = findAdjacentCountItem(item, allItems, skip);
  if (!countItem) return { lead, rawText, items, extra: [] };
  const cm = countItem.str.trim().match(/^(\d+)\s*([xX×])\s*$/);
  if (!cm) return { lead, rawText, items, extra: [] };
  return {
    lead: { ...lead, count: parseInt(cm[1], 10), countRaw: `${cm[1]}${cm[2]}` },
    rawText: buildCalloutRawText([countItem.str, rawText]),
    items: [countItem, ...items],
    extra: [countItem],
  };
}

function trySingleItem(
  item: PdfTextItem,
  allItems: PdfTextItem[],
  skip: Set<PdfTextItem>
): { prop: DimensionalRowProposal; extraUsed: PdfTextItem[] } | null {
  const text = item.str.trim();
  if (TITLE_BLOCK_IGNORE.test(text)) return null;
  if (isLoneBalloonDigit(text)) return null;
  if (isRejectedPrefixOnlyCallout(text)) return null;
  if (hasBilateralShape(text)) return null;

  const m = text.match(SYMMETRIC_SINGLE_RE);
  if (!m) return null;
  if (TOL_ONLY_RE.test(text)) return null;

  const lead = leadFromSingleMatch(m);
  const tol = m[5];
  const band = symmetricMinMax(lead.nominal, tol);
  if (!band) return null;
  const absorbed = absorbAdjacentCount(item, allItems, skip, lead, text, [item]);
  const prop = makeProposal(absorbed.items, absorbed.rawText, absorbed.lead, tol, band);
  if (!prop) return null;
  return { prop, extraUsed: absorbed.extra };
}

function trySplitPair(
  nominalItem: PdfTextItem,
  tolItem: PdfTextItem,
  allItems: PdfTextItem[],
  pool: Set<PdfTextItem>
): { prop: DimensionalRowProposal; extraUsed: PdfTextItem[] } | null {
  if (nominalItem.page !== tolItem.page) return null;
  if (Math.abs(nominalItem.y - tolItem.y) > BASELINE_DY) return null;
  if (Math.abs(nominalItem.rotationDeg - tolItem.rotationDeg) > 15) return null;
  const dx = tolItem.x - nominalItem.x;
  if (dx < 0 || dx > SPLIT_GAP_MAX_X) return null;

  const nomText = nominalItem.str.trim();
  const tolText = tolItem.str.trim();
  if (isLoneBalloonDigit(nomText) || isLoneBalloonDigit(tolText)) return null;
  if (isRejectedPrefixOnlyCallout(nomText)) return null;
  if (hasBilateralShape(`${nomText} ${tolText}`)) return null;
  if (!TOL_ONLY_RE.test(tolText)) return null;

  const countItem = findAdjacentCountItem(nominalItem, allItems, pool);
  const lead = parseNominalFragment(nomText);
  if (!lead) return null;

  if (countItem) {
    const cm = countItem.str.trim().match(/^(\d+)\s*([xX×])\s*$/);
    if (cm) {
      lead.count = parseInt(cm[1], 10);
      lead.countRaw = `${cm[1]}${cm[2]}`;
    }
  }

  const tol = tolText.match(TOL_ONLY_RE)![1];
  const band = symmetricMinMax(lead.nominal, tol);
  if (!band) return null;

  const rawParts = countItem ? [countItem.str, nomText, tolText] : [nomText, tolText];
  const rawText = buildCalloutRawText(rawParts);
  const prop = makeProposal(
    countItem ? [countItem, nominalItem, tolItem] : [nominalItem, tolItem],
    rawText,
    lead,
    tol,
    band
  );
  if (!prop) return null;
  return { prop, extraUsed: countItem ? [countItem] : [] };
}

export type SymmetricPmRuleResult = {
  proposals: DimensionalRowProposal[];
  usedItems: Set<PdfTextItem>;
};

/**
 * R1 — symmetric ± tolerances on unclaimed text items (after R0 stacked limits).
 * Count / Ø / R parsing via prefixCountRule (R3).
 */
export function extractSymmetricPmProposals(
  items: PdfTextItem[],
  alreadyUsed: Set<PdfTextItem>
): SymmetricPmRuleResult {
  const usedItems = new Set<PdfTextItem>();
  const proposals: DimensionalRowProposal[] = [];
  const pool = new Set<PdfTextItem>([...alreadyUsed, ...usedItems]);

  for (const item of items) {
    if (alreadyUsed.has(item) || usedItems.has(item)) continue;
    const skip = new Set([...alreadyUsed, ...usedItems]);
    const parsed = trySingleItem(item, items, skip);
    if (parsed) {
      usedItems.add(item);
      for (const ex of parsed.extraUsed) usedItems.add(ex);
      proposals.push(parsed.prop);
    }
  }

  for (const tolItem of items) {
    if (alreadyUsed.has(tolItem) || usedItems.has(tolItem)) continue;
    if (!TOL_ONLY_RE.test(tolItem.str.trim())) continue;

    let best: { nom: PdfTextItem; prop: DimensionalRowProposal; extra: PdfTextItem[] } | null = null;
    let bestDx = Infinity;
    const skip = new Set([...alreadyUsed, ...usedItems]);

    for (const nomItem of items) {
      if (nomItem === tolItem) continue;
      if (alreadyUsed.has(nomItem) || usedItems.has(nomItem)) continue;
      const parsed = trySplitPair(nomItem, tolItem, items, skip);
      if (!parsed) continue;
      const dx = tolItem.x - nomItem.x;
      if (dx >= 0 && dx < bestDx) {
        bestDx = dx;
        best = { nom: nomItem, prop: parsed.prop, extra: parsed.extraUsed };
      }
    }
    if (best) {
      usedItems.add(best.nom);
      usedItems.add(tolItem);
      for (const ex of best.extra) usedItems.add(ex);
      proposals.push(best.prop);
    }
  }

  const seen = new Set<string>();
  const deduped = proposals.filter((p) => {
    if (seen.has(p.key)) return false;
    seen.add(p.key);
    return true;
  });

  return { proposals: deduped, usedItems };
}
