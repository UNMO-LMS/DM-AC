import type { QuotationLineItem } from "../types/quotation.types";

export function isCatalogQuotationLine(item: QuotationLineItem): boolean {
  if (item.is_subcontracted || item.pricingMode === "subcon") return false;
  if (item.isManual || item.pricingMode === "manual") return false;
  if (
    item.isTemporary ||
    item.temporary_item_id ||
    item.item?.status === "Draft" ||
    (item as { pricingMode?: string }).pricingMode === "temporary"
  ) {
    return false;
  }
  return Boolean(item.itemId) || item.pricingMode === "calculator";
}

export function isManualQuotationLine(item: QuotationLineItem): boolean {
  if (item.is_subcontracted || item.pricingMode === "subcon") return false;
  if (item.isTemporary || item.temporary_item_id) return false;
  if ((item as { pricingMode?: string }).pricingMode === "temporary") return false;
  return Boolean(item.isManual) || item.pricingMode === "manual";
}

export function isSubcontractQuotationLine(item: QuotationLineItem): boolean {
  return Boolean(item.is_subcontracted) || item.pricingMode === "subcon";
}

export function isTemporaryQuotationCanvasLine(item: QuotationLineItem): boolean {
  if (item.pricingMode === "manual" || item.isManual) return false;
  // Active catalog rows are permanent even if pricing_mode was left as "temporary".
  if (String(item.item?.status || "").trim() === "Active") return false;
  return Boolean(
    item.isTemporary ||
    item.temporary_item_id ||
    item.pricingMode === "temporary" ||
    item.item?.status === "Draft"
  );
}

/** Catalog, manual, temporary, and subcontract lines use the right-rail inspector. */
export function usesQuotationLineInspector(item: QuotationLineItem): boolean {
  return (
    isCatalogQuotationLine(item) ||
    isManualQuotationLine(item) ||
    isSubcontractQuotationLine(item) ||
    isTemporaryQuotationCanvasLine(item)
  );
}

/** Permanent catalog-backed lines (calculator or manual) — not temporary or subcontract. */
export function quotationLineSupportsBomRouting(item: QuotationLineItem): boolean {
  if (isSubcontractQuotationLine(item)) return false;
  if (item.isTemporary || item.temporary_item_id) return false;
  if ((item as { pricingMode?: string }).pricingMode === "temporary") return false;
  if (isManualQuotationLine(item)) return Boolean(item.itemId);
  return Boolean(item.itemId);
}