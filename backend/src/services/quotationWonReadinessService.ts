import { QuotationItem } from "../entity/QuotationItem";

export function isQuotationLineSubcontracted(line: {
  is_subcontracted?: boolean | null;
  pricing_mode?: string | null;
}): boolean {
  const mode = String(line.pricing_mode || "").toLowerCase().trim();
  if (mode === "subcon") return true;
  return Boolean(line.is_subcontracted);
}

export function quotationLineHasVendor(line: { vendor_id?: number | null }): boolean {
  const id = Number(line.vendor_id);
  return Number.isFinite(id) && id > 0;
}

/** Sub-contract lines that must have a vendor before Won / Partially Won. */
export function listSubconLinesMissingVendor(
  items: QuotationItem[],
  opts?: { onlyWonLines?: boolean }
): QuotationItem[] {
  return items.filter((line) => {
    if (!isQuotationLineSubcontracted(line)) return false;
    if (opts?.onlyWonLines && line.isWon === false) return false;
    return !quotationLineHasVendor(line);
  });
}

export function assertQuotationExpiryForSalesOrder(quotation: {
  expiration_date?: string | Date | null;
}): { ok: true } | { ok: false; message: string } {
  const raw = quotation.expiration_date;
  const text =
    raw == null
      ? ""
      : raw instanceof Date
        ? raw.toISOString().slice(0, 10)
        : String(raw).trim();
  if (!text || text.startsWith("0000") || text === "Invalid Date") {
    return {
      ok: false,
      message: "Expiry date is required before creating or updating a Sales Order from this quotation.",
    };
  }
  return { ok: true };
}

export function assertQuotationReadyForWonStatus(
  items: QuotationItem[],
  nextStatus: string,
  quotation?: { expiration_date?: string | Date | null }
): { ok: true } | { ok: false; message: string } {
  const status = String(nextStatus || "").toLowerCase().trim();
  if (status !== "won" && status !== "partially won") return { ok: true };
  if (quotation) {
    const expiry = assertQuotationExpiryForSalesOrder(quotation);
    if (!expiry.ok) return expiry;
  }
  const onlyWonLines = status === "partially won";
  const missing = listSubconLinesMissingVendor(items, { onlyWonLines });
  if (missing.length === 0) return { ok: true };
  const titles = missing
    .map((l) => l.item_title || "Sub-contract line")
    .slice(0, 3)
    .join(", ");
  const suffix = missing.length > 3 ? ` (+${missing.length - 3} more)` : "";
  return {
    ok: false,
    message: `Select a vendor for sub-contract item(s) before marking this quotation as ${status}: ${titles}${suffix}.`,
  };
}
