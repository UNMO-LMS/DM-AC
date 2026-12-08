import type { DimensionalRowProposal } from "../dimensionalExtractionEngine";
import type { PdfTextItem } from "../../../shared/pdf/types";
import type { PdfUserSpaceRect } from "../../../shared/pdf/types";
import { bilateralMinMax, formatTrimmedDecimal } from "./decimalMath";
import { isRotatedText, TITLE_BLOCK_IGNORE } from "./stackedLimitRule";
import { textItemUserSpaceBbox } from "./textItemUserSpaceBbox";
import {
  buildCalloutRawText,
  COUNT_PREFIX_RE,
  DECIMAL_LEG,
  DECIMAL_NOMINAL,
  findAdjacentCountItem,
  isLoneBalloonDigit,
  isRejectedPrefixOnlyCallout,
  parseNominalFragment,
  prefixMetaFromLead,
  SYMBOL_PREFIX_RE,
  type CalloutLead,
} from "./prefixCountRule";

export const BILATERAL_FORMAT_RULE = "bilateral" as const;
export const UNILATERAL_FORMAT_RULE = "unilateral" as const;

const BILATERAL_TOL_RE = new RegExp(
  String.raw`\+\s*(${DECIMAL_LEG})\s*/\s*-\s*(${DECIMAL_LEG})`,
  "iu"
);

const BILATERAL_SINGLE_RE = new RegExp(
  String.raw`^${COUNT_PREFIX_RE}${SYMBOL_PREFIX_RE}(${DECIMAL_NOMINAL})\s*\+\s*(${DECIMAL_LEG})\s*/\s*-\s*(${DECIMAL_LEG})\s*$`,
  "iu"
);
const UNI_PLUS_SINGLE_RE = new RegExp(
  String.raw`^${COUNT_PREFIX_RE}${SYMBOL_PREFIX_RE}(${DECIMAL_NOMINAL})\s*\+\s*(${DECIMAL_LEG})\s*/\s*(${DECIMAL_LEG})\s*$`,
  "iu"
);
const UNI_MINUS_SINGLE_RE = new RegExp(
  String.raw`^${COUNT_PREFIX_RE}${SYMBOL_PREFIX_RE}(${DECIMAL_NOMINAL})\s*(${DECIMAL_LEG})\s*/\s*-\s*(${DECIMAL_LEG})\s*$`,
  "iu"
);

const SYMMETRIC_SIGN_RE = /±/;
const TOL_SPLIT_RE = new RegExp(
  String.raw`^\+\s*(${DECIMAL_LEG})\s*/\s*-\s*(${DECIMAL_LEG})\s*$`,
  "iu"
);
const PLUS_STACK_RE = new RegExp(String.raw`^\+\s*(${DECIMAL_LEG})\s*$`, "iu");
const MINUS_STACK_RE = new RegExp(String.raw`^-\s*(${DECIMAL_LEG})\s*$`, "iu");

const BASELINE_DY = 5;
const SPLIT_GAP_MAX_X = 160;
const STACK_GAP_MAX_X = 80;
const STACK_DY_MIN = 3;
const STACK_DY_MAX = 14;

function leadFromGroups(
  countG1: string | undefined,
  countG2: string | undefined,
  symG: string | undefined,
  nominal: string
): CalloutLead {
  const count = countG1 ? parseInt(countG1, 10) : null;
  const countRaw = countG1 && countG2 ? `${countG1}${countG2}` : null;
  const symbol =
    symG === "Ø" || symG === "ø" ? "Ø" : symG === "R" || symG === "r" ? "R" : null;
  return { count, countRaw, symbol, nominal };
}

function hasSymmetricSign(text: string): boolean {
  return /(?:±|\+\/-)/.test(text) && !BILATERAL_TOL_RE.test(text);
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

function makeProposal(
  items: PdfTextItem[],
  rawText: string,
  lead: CalloutLead,
  band: NonNullable<ReturnType<typeof bilateralMinMax>>
): DimensionalRowProposal {
  const prefix = prefixMetaFromLead(lead, rawText);
  const rotated = items.some((i) => isRotatedText(i.rotationDeg));
  let bbox = textItemUserSpaceBbox(items[0]);
  for (let i = 1; i < items.length; i++) {
    bbox = unionBbox(bbox, textItemUserSpaceBbox(items[i]));
  }
  const posKey = `${Math.round(bbox.x)}:${Math.round(bbox.y)}`;
  const rule = band.formatRule === "unilateral" ? UNILATERAL_FORMAT_RULE : BILATERAL_FORMAT_RULE;

  return {
    key: `bil:${band.nominal}+${band.tolerancePlus}-${band.toleranceMinus}@${posKey}`,
    dimensionText: prefix.rawText,
    minValue: band.min,
    maxValue: band.max,
    source: "printed",
    confidence: rotated ? "low" : "high",
    extractionMetaJson: {
      method: "text_layer",
      kind: "bilateral_tol",
      formatRule: rule,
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

function parseSingleBilateral(text: string): { lead: CalloutLead; plus: string; minus: string } | null {
  if (SYMMETRIC_SIGN_RE.test(text) && !BILATERAL_TOL_RE.test(text)) return null;
  if (TOL_SPLIT_RE.test(text)) return null;

  const m = text.match(BILATERAL_SINGLE_RE);
  if (m) {
    return {
      lead: leadFromGroups(m[1], m[2], m[3], m[4]),
      plus: m[5],
      minus: m[6],
    };
  }

  const up = text.match(UNI_PLUS_SINGLE_RE);
  if (up) {
    const tail = up[6];
    if (tail !== "0" && !/^0\.0+$/.test(tail)) return null;
    return { lead: leadFromGroups(up[1], up[2], up[3], up[4]), plus: up[5], minus: "0" };
  }

  const um = text.match(UNI_MINUS_SINGLE_RE);
  if (um) {
    const head = um[5];
    if (head !== "0" && !/^0\.0+$/.test(head)) return null;
    return { lead: leadFromGroups(um[1], um[2], um[3], um[4]), plus: "0", minus: um[6] };
  }
  return null;
}

function absorbAdjacentCount(
  item: PdfTextItem,
  allItems: PdfTextItem[],
  skip: Set<PdfTextItem>,
  lead: CalloutLead,
  rawText: string,
  touchItems: PdfTextItem[]
): { lead: CalloutLead; rawText: string; items: PdfTextItem[]; extra: PdfTextItem[] } {
  if (lead.count != null) return { lead, rawText, items: touchItems, extra: [] };
  const countItem = findAdjacentCountItem(item, allItems, skip);
  if (!countItem) return { lead, rawText, items: touchItems, extra: [] };
  const cm = countItem.str.trim().match(/^(\d+)\s*([xX×])\s*$/);
  if (!cm) return { lead, rawText, items: touchItems, extra: [] };
  return {
    lead: { ...lead, count: parseInt(cm[1], 10), countRaw: `${cm[1]}${cm[2]}` },
    rawText: buildCalloutRawText([countItem.str, rawText]),
    items: [countItem, ...touchItems],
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

  const parsed = parseSingleBilateral(text);
  if (!parsed) return null;

  const band = bilateralMinMax(parsed.lead.nominal, parsed.plus, parsed.minus);
  if (!band) return null;
  const absorbed = absorbAdjacentCount(item, allItems, skip, parsed.lead, text, [item]);
  const prop = makeProposal(absorbed.items, absorbed.rawText, absorbed.lead, band);
  return { prop, extraUsed: absorbed.extra };
}

function mergeCountIntoLead(
  lead: CalloutLead,
  countItem: PdfTextItem | null
): CalloutLead {
  if (!countItem) return lead;
  const cm = countItem.str.trim().match(/^(\d+)\s*([xX×])\s*$/);
  if (!cm) return lead;
  return {
    ...lead,
    count: parseInt(cm[1], 10),
    countRaw: `${cm[1]}${cm[2]}`,
  };
}

function trySplitHorizontal(
  nominalItem: PdfTextItem,
  tolItem: PdfTextItem,
  allItems: PdfTextItem[],
  skip: Set<PdfTextItem>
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
  if (hasSymmetricSign(tolText)) return null;

  const tm = tolText.match(TOL_SPLIT_RE);
  const leadBase = parseNominalFragment(nomText);
  if (!leadBase || !tm) return null;

  const countItem = findAdjacentCountItem(nominalItem, allItems, skip);
  const lead = mergeCountIntoLead(leadBase, countItem);
  const band = bilateralMinMax(lead.nominal, tm[1], tm[2]);
  if (!band) return null;

  const rawParts = countItem ? [countItem.str, nomText, tolText] : [nomText, tolText];
  const rawText = buildCalloutRawText(rawParts);
  const prop = makeProposal(
    countItem ? [countItem, nominalItem, tolItem] : [nominalItem, tolItem],
    rawText,
    lead,
    band
  );
  return { prop, extraUsed: countItem ? [countItem] : [] };
}

function tryVerticalStack(
  nominalItem: PdfTextItem,
  plusItem: PdfTextItem,
  minusItem: PdfTextItem,
  allItems: PdfTextItem[],
  skip: Set<PdfTextItem>
): { prop: DimensionalRowProposal; extraUsed: PdfTextItem[] } | null {
  if (nominalItem.page !== plusItem.page || plusItem.page !== minusItem.page) return null;
  if (Math.abs(nominalItem.rotationDeg - plusItem.rotationDeg) > 15) return null;
  if (Math.abs(plusItem.rotationDeg - minusItem.rotationDeg) > 15) return null;

  const nomText = nominalItem.str.trim();
  if (hasSymmetricSign(nomText)) return null;
  const leadBase = parseNominalFragment(nomText);
  const pm = plusItem.str.trim().match(PLUS_STACK_RE);
  const mm = minusItem.str.trim().match(MINUS_STACK_RE);
  if (!leadBase || !pm || !mm) return null;

  const dxPlus = plusItem.x - nominalItem.x;
  const dxMinus = minusItem.x - nominalItem.x;
  if (dxPlus < 0 || dxPlus > STACK_GAP_MAX_X || dxMinus < 0 || dxMinus > STACK_GAP_MAX_X) return null;

  const dy = plusItem.y - minusItem.y;
  if (dy < STACK_DY_MIN || dy > STACK_DY_MAX) return null;
  if (Math.abs(plusItem.x - minusItem.x) > 8) return null;

  const countItem = findAdjacentCountItem(nominalItem, allItems, skip);
  const lead = mergeCountIntoLead(leadBase, countItem);
  const band = bilateralMinMax(lead.nominal, pm[1], mm[1]);
  if (!band) return null;

  const sym = lead.symbol === "Ø" ? "Ø" : lead.symbol === "R" ? "R" : "";
  const countPrefix = lead.countRaw ? `${lead.countRaw} ` : "";
  const rawText = buildCalloutRawText([
    countPrefix,
    `${sym}${formatTrimmedDecimal(lead.nominal)} +${formatTrimmedDecimal(pm[1])}/-${formatTrimmedDecimal(mm[1])}`,
  ]);

  const prop = makeProposal(
    countItem ? [countItem, nominalItem, plusItem, minusItem] : [nominalItem, plusItem, minusItem],
    rawText,
    lead,
    band
  );
  return { prop, extraUsed: countItem ? [countItem] : [] };
}

export type BilateralRuleResult = {
  proposals: DimensionalRowProposal[];
  usedItems: Set<PdfTextItem>;
};

/**
 * R2 — bilateral / unilateral +a/-b tolerances on unclaimed text (after R0, R1).
 * Count / Ø / R parsing via prefixCountRule (R3).
 */
export function extractBilateralProposals(
  items: PdfTextItem[],
  alreadyUsed: Set<PdfTextItem>
): BilateralRuleResult {
  const usedItems = new Set<PdfTextItem>();
  const proposals: DimensionalRowProposal[] = [];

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
    if (!TOL_SPLIT_RE.test(tolItem.str.trim())) continue;

    let best: { nom: PdfTextItem; prop: DimensionalRowProposal; extra: PdfTextItem[] } | null = null;
    let bestDx = Infinity;
    const skip = new Set([...alreadyUsed, ...usedItems]);

    for (const nomItem of items) {
      if (nomItem === tolItem) continue;
      if (alreadyUsed.has(nomItem) || usedItems.has(nomItem)) continue;
      const parsed = trySplitHorizontal(nomItem, tolItem, items, skip);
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

  for (const nomItem of items) {
    if (alreadyUsed.has(nomItem) || usedItems.has(nomItem)) continue;
    if (!parseNominalFragment(nomItem.str.trim())) continue;
    if (hasSymmetricSign(nomItem.str)) continue;

    const skip = new Set([...alreadyUsed, ...usedItems]);
    const plusCandidates = items.filter(
      (p) =>
        p.page === nomItem.page &&
        !alreadyUsed.has(p) &&
        !usedItems.has(p) &&
        PLUS_STACK_RE.test(p.str.trim())
    );
    const minusCandidates = items.filter(
      (m) =>
        m.page === nomItem.page &&
        !alreadyUsed.has(m) &&
        !usedItems.has(m) &&
        MINUS_STACK_RE.test(m.str.trim())
    );

    for (const plusItem of plusCandidates) {
      for (const minusItem of minusCandidates) {
        if (plusItem === minusItem) continue;
        const parsed = tryVerticalStack(nomItem, plusItem, minusItem, items, skip);
        if (!parsed) continue;
        usedItems.add(nomItem);
        usedItems.add(plusItem);
        usedItems.add(minusItem);
        for (const ex of parsed.extraUsed) usedItems.add(ex);
        proposals.push(parsed.prop);
        break;
      }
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
