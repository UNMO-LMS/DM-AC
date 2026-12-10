import { alignCalculatorLineAmounts } from "../shared/calculatorLineCost";
import {
  distributeMarkupInPdfItems as distributeMarkupInPdfItemsShared,
  roundMarkupMoney,
  type DistributeMarkupOptions,
  type PdfMarkupLine,
} from "../shared/lineMarkupDisplay";

/** Round to 2 decimal places for currency display in PDFs. */
export function roundPdfMoney(n: number): number {
  return roundMarkupMoney(n);
}

export { type DistributeMarkupOptions, type PdfMarkupLine };

/** Calculator lines: total-first (round total, unit = total ÷ qty). */
export function alignPdfLineAmounts(
  rawTotal: number,
  qty: number
): { unitPrice: number; total: number } {
  return alignCalculatorLineAmounts(rawTotal, qty);
}

/** @deprecated Use alignPdfLineAmounts — same total-first rule. */
export function alignPdfLineAmountsFromFullPrecision(
  rawTotal: number,
  qty: number
): { unitPrice: number; total: number } {
  return alignCalculatorLineAmounts(rawTotal, qty);
}

/** Match quotation/SO UI: persisted line `total` when set; else unit × qty. */
export function resolvePdfLineRawTotal(item: {
  price?: number | string | null;
  quantity?: number | string | null;
  total?: number | string | null;
}): number {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const unit = Number(item.price) || 0;
  if (unit > 0 && qty > 0) {
    return roundPdfMoney(roundPdfMoney(unit) * qty);
  }
  const stored = Number(item.total);
  if (Number.isFinite(stored) && stored > 0) {
    return roundPdfMoney(stored);
  }
  return roundPdfMoney(unit * qty);
}

export function sumPdfLineSubtotals<T extends { subtotal?: number }>(items: T[]): number {
  return roundPdfMoney(items.reduce((sum, row) => sum + Number(row.subtotal || 0), 0));
}

/** @see shared/lineMarkupDisplay.ts */
export function distributeMarkupInPdfItems<T extends PdfMarkupLine>(
  items: T[],
  targetSubtotal: number,
  options?: DistributeMarkupOptions<T>
): T[] {
  return distributeMarkupInPdfItemsShared(items, targetSubtotal, options);
}
