export const INVALID_PHONE_MESSAGE =
  "Phone number must contain only digits (optional leading + country code) and 7-15 digits.";

/**
 * Validates that an optional phone number contains only allowed phone characters
 * (digits, optional leading +, spaces, hyphens, parentheses) and 7-15 digits
 * in the subscriber portion after an optional country code prefix.
 * Empty/null values return true; callers enforce requiredness separately.
 */
export function isValidPhoneNumber(value: unknown): boolean {
  if (value == null) return true;
  const raw = String(value).trim();
  if (!raw) return true;
  if (!/^\+?[\d\s\-()]+$/.test(raw)) return false;

  const match = raw.match(/^(\+\d{1,4})\s+(.*)$/);
  const digits = (match ? match[2] : raw).replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Inspects a pointsOfContact list (array or JSON string) and returns the first
 * invalid non-empty contact phone number, or null if all are valid.
 */
export function findInvalidPocPhone(pocs: unknown): string | null {
  let list: unknown = pocs;
  if (typeof pocs === "string") {
    const trimmed = pocs.trim();
    if (!trimmed) return null;
    try {
      list = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(list)) return null;

  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const raw = rec.phoneNumber ?? rec.phone;
    if (raw == null) continue;
    const str = String(raw).trim();
    if (!str) continue;
    if (!isValidPhoneNumber(str)) return str;
  }
  return null;
}
