/**
 * Markup-inclusive line amounts for UI footers and PDFs (single source of truth).
 * Inline line markup and global/document markup use the same steps as PDF distribution.
 */

export function roundMarkupMoney(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/** @deprecated Prefer roundMarkupMoney — kept for PDF module naming. */
export const roundPdfMoney = roundMarkupMoney;

export interface PdfMarkupLine {
  price: number;
  quantity: number;
  subtotal: number;
  markup_pct?: number | null;
}

export interface DistributeMarkupOptions<T> {
  shouldSkipMarkup?: (item: T, index: number) => boolean;
}

export interface LineMarkupDisplay {
  lineTotalAfterMarkup: number;
  unitAfterMarkup: number;
}

const formatCalcOperand = (n: number): string =>
  (Number(n) || 0).toLocaleString("en-GB", { maximumFractionDigits: 2 });

/** Inline per-line markup_pct only (same steps as distributeMarkupInPdfItems inline branch). */
export function computeInlineMarkupLineDisplay(
  rawSubtotal: number,
  qty: number,
  markupPct: number
): LineMarkupDisplay {
  const raw = roundMarkupMoney(rawSubtotal);
  const quantity = Math.max(0, Number(qty) || 0);
  const pct = Number(markupPct) || 0;
  if (pct <= 0) {
    const lineTotalAfterMarkup = raw;
    const unitAfterMarkup =
      quantity > 0 ? roundMarkupMoney(lineTotalAfterMarkup / quantity) : roundMarkupMoney(Number(rawSubtotal) || 0);
    return { lineTotalAfterMarkup, unitAfterMarkup };
  }
  const explicitMarkupAmount = roundMarkupMoney(raw * (pct / 100));
  const lineTotalAfterMarkup = roundMarkupMoney(raw + explicitMarkupAmount);
  const unitAfterMarkup =
    quantity > 0 ? roundMarkupMoney(lineTotalAfterMarkup / quantity) : roundMarkupMoney(0);
  return { lineTotalAfterMarkup, unitAfterMarkup };
}

/**
 * Spreads the gap between raw line totals and the document subtotal (markup)
 * proportionally across eligible lines. Updates each line's subtotal and unit
 * price so PDFs show markup-inclusive figures with no separate markup row.
 */
export function distributeMarkupInPdfItems<T extends PdfMarkupLine>(
  items: T[],
  targetSubtotal: number,
  options?: DistributeMarkupOptions<T>
): T[] {
  if (!items.length) return items;

  const target = roundMarkupMoney(targetSubtotal);
  const rawTotal = roundMarkupMoney(
    items.reduce((sum, item) => sum + Number(item.subtotal || 0), 0)
  );
  const fallbackMarkupAmount = roundMarkupMoney(target - rawTotal);
  if (fallbackMarkupAmount <= 0.0001) return items;

  const eligibleIndexes: number[] = [];
  items.forEach((item, index) => {
    if (!options?.shouldSkipMarkup?.(item, index)) eligibleIndexes.push(index);
  });

  const result = items.map((item) => ({ ...item }));
  let distributed = 0;

  const inlineMarkupIndexes = eligibleIndexes.filter((i) => Number(items[i].markup_pct ?? 0) > 0);
  const noMarkupIndexes = eligibleIndexes.filter((i) => Number(items[i].markup_pct ?? 0) <= 0);
  const sortedIndexes = [...inlineMarkupIndexes, ...noMarkupIndexes];

  sortedIndexes.forEach((index) => {
    const rawSubtotal = Number(items[index].subtotal || 0);
    const hasInlineMarkup = Number(items[index].markup_pct ?? 0) > 0;
    const explicitMarkupAmount = hasInlineMarkup
      ? roundMarkupMoney(rawSubtotal * (Number(items[index].markup_pct ?? 0) / 100))
      : 0;
    const lineTotal = roundMarkupMoney(rawSubtotal + explicitMarkupAmount);
    const lineMarkupAmount = hasInlineMarkup ? roundMarkupMoney(lineTotal - rawSubtotal) : 0;

    if (hasInlineMarkup) {
      distributed = roundMarkupMoney(distributed + lineMarkupAmount);
      result[index] = {
        ...result[index],
        subtotal: lineTotal,
        price: roundMarkupMoney(lineTotal / (Number(items[index].quantity) || 1)),
      };
      return;
    }

    const remainingTarget = roundMarkupMoney(target - rawTotal - distributed);
    const share =
      noMarkupIndexes.indexOf(index) === noMarkupIndexes.length - 1
        ? roundMarkupMoney(remainingTarget)
        : roundMarkupMoney((rawSubtotal / Math.max(1, rawTotal)) * remainingTarget);

    distributed = roundMarkupMoney(distributed + share);

    const newSubtotal = roundMarkupMoney(rawSubtotal + share);
    const quantity = Number(items[index].quantity) || 1;
    result[index] = {
      ...result[index],
      subtotal: newSubtotal,
      price: roundMarkupMoney(newSubtotal / quantity),
    };
  });

  return result;
}

export type LineMarkupDisplayInput = {
  key: string;
  price: number;
  quantity: number;
  rawSubtotal: number;
  markup_pct?: number | null;
};

/** Map canvas/PDF line keys to markup-inclusive unit and line totals (matches PDF output). */
export function buildLineMarkupDisplayByKey(
  entries: LineMarkupDisplayInput[],
  targetSubtotalWithMarkup: number,
  options?: { shouldSkipIndex?: (index: number) => boolean }
): Map<string, LineMarkupDisplay> {
  const pdfLines: PdfMarkupLine[] = entries.map((e) => ({
    price: Number(e.price) || 0,
    quantity: Math.max(0, Number(e.quantity) || 0),
    subtotal: roundMarkupMoney(e.rawSubtotal),
    markup_pct: e.markup_pct,
  }));

  const distributed = distributeMarkupInPdfItems(pdfLines, targetSubtotalWithMarkup, {
    shouldSkipMarkup: (_item, index) => options?.shouldSkipIndex?.(index) ?? false,
  });

  const map = new Map<string, LineMarkupDisplay>();
  entries.forEach((entry, index) => {
    const row = distributed[index];
    const qty = Math.max(0, Number(entry.quantity) || 0);
    const raw = roundMarkupMoney(entry.rawSubtotal);
    if (row) {
      map.set(entry.key, {
        lineTotalAfterMarkup: roundMarkupMoney(row.subtotal),
        unitAfterMarkup: roundMarkupMoney(row.price),
      });
    } else {
      const inline = computeInlineMarkupLineDisplay(raw, qty, Number(entry.markup_pct) || 0);
      map.set(entry.key, inline);
    }
  });
  return map;
}

export function formatPerUnitAfterMarkupSuffix(
  unitAfterMarkup: number,
  currency = "£"
): string {
  const formatted = (Number(unitAfterMarkup) || 0).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return ` · 1 qty = ${currency}${formatted}`;
}

/**
 * Footer: "25.73 x 30 + 50% = 1,157.85 · 1 qty = £38.60"
 * Pass `display` from buildLineMarkupDisplayByKey when global/document markup applies.
 */
export function formatItemCalculationExpression(
  price: number,
  quantity: number,
  rawLineTotal: number,
  markupPct: number,
  display?: LineMarkupDisplay,
  currency = "£"
): string {
  const pct = Number(markupPct) || 0;
  const unit = roundMarkupMoney(price);
  const qty = Number(quantity) || 0;
  const rawTotal = qty > 0 ? roundMarkupMoney(unit * qty) : roundMarkupMoney(rawLineTotal);
  const base = `${formatCalcOperand(unit)} × ${formatCalcOperand(qty)}`;
  if (pct <= 0 && !display) {
    return `${base} = ${formatCalcOperand(rawTotal)}`;
  }
  const resolved =
    display ??
    computeInlineMarkupLineDisplay(rawTotal, qty, pct);
  const withMarkupPart =
    pct > 0
      ? `${base} + ${formatCalcOperand(pct)}% = ${formatCalcOperand(resolved.lineTotalAfterMarkup)}`
      : `${base} = ${formatCalcOperand(resolved.lineTotalAfterMarkup)}`;
  return `${withMarkupPart}${formatPerUnitAfterMarkupSuffix(resolved.unitAfterMarkup, currency)}`;
}
