import type { QuotationLineItem } from "../types/quotation.types";
import { getSubconItemsMissingVendor } from "../pages/quotations/ItemRowTags";

export function isWonFamilyQuotationStatus(status: string | null | undefined): boolean {
  const s = String(status || "").toLowerCase().trim();
  return s === "won" || s === "partially won";
}

/** Status that triggers vendor requirement (loaded or in-flight UI status). */
export function quotationStatusRequiringSubconVendor(
  loadedStatus: string | null | undefined,
  currentStatus: string | null | undefined
): string | null {
  const loaded = String(loadedStatus || "").toLowerCase().trim();
  const current = String(currentStatus || "").toLowerCase().trim();
  if (isWonFamilyQuotationStatus(current)) return current;
  if (isWonFamilyQuotationStatus(loaded)) return loaded;
  return null;
}

/** User-facing message when save must be blocked; null when OK to save. */
export function subconVendorBlockMessage(
  items: QuotationLineItem[],
  gateStatus: string | null
): string | null {
  if (!gateStatus) return null;
  const onlyWonLines = gateStatus === "partially won";
  const missing = getSubconItemsMissingVendor(items, { onlyWonLines });
  if (missing.length === 0) return null;
  const names = missing.map((i) => i.item_title || "Sub-contract line").join(", ");
  return `Select a vendor for: ${names}. The quotation cannot be saved until this is done.`;
}
