/** Default internal note on Draft catalog rows created from manual quote/SO lines. */
export const TEMPORARY_CATALOG_ITEM_DESCRIPTION =
  "Temporary item created from a manual quotation or sales order line.";

export function isTemporaryCatalogBoilerplate(text: string | null | undefined): boolean {
  const trimmed = String(text || "").trim();
  if (!trimmed) return false;
  return trimmed.toLowerCase() === TEMPORARY_CATALOG_ITEM_DESCRIPTION.toLowerCase();
}

export function stripTemporaryCatalogBoilerplate(text: string | null | undefined): string {
  if (isTemporaryCatalogBoilerplate(text)) return "";
  return String(text || "").trim();
}

/**
 * Omit temporary-item boilerplate from customer-facing UI/PDF for any catalog status
 * (Draft and Active alike). Exact boilerplate only — never user-written text.
 */
export function shouldOmitTemporaryCatalogBoilerplate(
  _catalogStatus: string | null | undefined,
  text: string | null | undefined
): boolean {
  return isTemporaryCatalogBoilerplate(text);
}

export function resolveCustomerFacingCatalogDescription(input: {
  itemSubtitle?: string | null;
  description?: string | null;
  catalogStatus?: string | null;
}): string {
  const status = input.catalogStatus;
  const subtitle = String(input.itemSubtitle || "").trim();
  if (subtitle && !shouldOmitTemporaryCatalogBoilerplate(status, subtitle)) {
    return subtitle;
  }
  const notes = String(input.description || "").trim();
  if (notes && !shouldOmitTemporaryCatalogBoilerplate(status, notes)) {
    return notes;
  }
  return "";
}

export function sanitizeQuotationLineSubtitle(
  subtitle: string | null | undefined,
  catalogStatus?: string | null
): string {
  const trimmed = String(subtitle || "").trim();
  if (!trimmed) return "";
  if (shouldOmitTemporaryCatalogBoilerplate(catalogStatus, trimmed)) return "";
  return trimmed;
}

export type TemporaryLineRowInput = {
  itemId?: number | null;
  item?: { id?: number; status?: string | null } | null;
  item_subtitle?: string | null;
  itemSubtitle?: string | null;
  pricing_mode?: string | null;
  pricingMode?: string | null;
  is_won?: boolean;
  isWon?: boolean;
};

export function isTemporaryCustomerLineRow(item: TemporaryLineRowInput): boolean {
  const subtitle = item.item_subtitle ?? item.itemSubtitle;
  if (subtitle === "__ADDITIONAL_COST__") return false;
  if (item.is_won === false || item.isWon === false) return false;
  const mode = String(item.pricing_mode ?? item.pricingMode ?? "").toLowerCase();
  const catalogId = Number(item.itemId ?? item.item?.id ?? 0);
  if (mode === "manual" || !Number.isFinite(catalogId) || catalogId <= 0) return true;
  if (String(item.item?.status || "").trim() === "Draft") return true;
  return false;
}

/** Line notes on quotation/SO PDFs and previews — user-entered line notes only. */
export function formatCustomerFacingLineNotes(
  _item: TemporaryLineRowInput,
  rawNotes?: string | null
): string | null {
  const userNotes = rawNotes ? String(rawNotes).trim() : "";
  return userNotes || null;
}

/** @deprecated Use formatCustomerFacingLineNotes — kept for backend import name. */
export function customerFacingLineNotes(
  item: TemporaryLineRowInput,
  rawNotes?: string | null
): string | null {
  return formatCustomerFacingLineNotes(item, rawNotes);
}
