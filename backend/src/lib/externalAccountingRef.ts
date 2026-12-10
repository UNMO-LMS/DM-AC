/**
 * Xero/QuickBooks entity IDs were historically stuffed into user-facing
 * fields (quote_ref, vendor_code, customer_code). Those IDs belong in
 * AccountingEntityMap / xero_po_id — never on PDFs or forms.
 */

const XERO_UUID_REF = /^XERO-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}(?:-\d+)?$/i;
const QB_ID_REF = /^QB-\d+(?:-\d+)?$/i;

export function isExternalAccountingRef(value?: string | null): boolean {
  const s = String(value || "").trim();
  if (!s) return false;
  return XERO_UUID_REF.test(s) || QB_ID_REF.test(s);
}

/** Drop integration IDs from quote-ref / display fields; keep real quote numbers. */
export function sanitizeUserFacingRef(value?: string | null): string {
  const s = String(value || "").trim();
  if (!s || isExternalAccountingRef(s)) return "";
  return s;
}
