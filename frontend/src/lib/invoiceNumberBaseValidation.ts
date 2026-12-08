/** Keep in sync with backend `utils/invoiceNumberBaseValidation.ts`. */
export const USER_INVOICE_NUMBER_MIN_LENGTH = 9;
export const USER_INVOICE_NUMBER_MAX_LENGTH = 100;

function isLegacyAutoShipmentInvoiceBase(base: string): boolean {
  const b = base.trim();
  if (!b) return false;
  if (/^INV-SO-/i.test(b)) return true;
  if (/^INV-[A-Z0-9-]+$/i.test(b) && !b.includes(".")) {
    const token = b.replace(/^INV-/i, "");
    if (/^SO-/i.test(token)) return true;
  }
  return false;
}

/** Returns a user-facing error message, or null when the base is acceptable. */
export function validateUserInvoiceNumberBase(raw: string | null | undefined): string | null {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return "Enter an invoice number before creating this dispatch note.";
  }
  if (trimmed.length < USER_INVOICE_NUMBER_MIN_LENGTH) {
    return `Invoice number must be at least ${USER_INVOICE_NUMBER_MIN_LENGTH} characters (for example INV-79911). "${trimmed}" is only ${trimmed.length} character${trimmed.length === 1 ? "" : "s"} — use your real Xero invoice ID, not a short placeholder like INV-9911.`;
  }
  if (trimmed.length > USER_INVOICE_NUMBER_MAX_LENGTH) {
    return `Invoice number must be ${USER_INVOICE_NUMBER_MAX_LENGTH} characters or fewer.`;
  }
  if (isLegacyAutoShipmentInvoiceBase(trimmed)) {
    return `Do not use system-generated invoice numbers (such as INV-SO-…). Enter your Xero invoice ID (at least ${USER_INVOICE_NUMBER_MIN_LENGTH} characters, e.g. INV-79911).`;
  }
  return null;
}
