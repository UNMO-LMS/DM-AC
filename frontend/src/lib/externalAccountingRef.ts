const XERO_UUID_REF = /^XERO-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}(?:-\d+)?$/i;
const QB_ID_REF = /^QB-\d+(?:-\d+)?$/i;

export function isExternalAccountingRef(value?: string | null): boolean {
  const s = String(value || "").trim();
  if (!s) return false;
  return XERO_UUID_REF.test(s) || QB_ID_REF.test(s);
}

export function sanitizeUserFacingRef(value?: string | null): string {
  const s = String(value || "").trim();
  if (!s || isExternalAccountingRef(s)) return "";
  return s;
}
