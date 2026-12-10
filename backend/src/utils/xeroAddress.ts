/**
 * Build Xero Contact Addresses from AmpraCore free-text billing/shipping fields.
 * Xero invoices use the contact POBOX (billing) address; STREET is the physical/delivery address.
 */

const UK_POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i;
const COUNTRY_RE = /^(united kingdom|uk|u\.k\.|great britain|england|scotland|wales|ireland|republic of ireland)$/i;

export type XeroAddressType = "POBOX" | "STREET";

export function freeTextToXeroAddress(
  text: string | null | undefined,
  addressType: XeroAddressType
): Record<string, string> | null {
  const raw = String(text || "").trim();
  if (!raw) return null;

  const newlineParts = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parts =
    newlineParts.length > 1
      ? newlineParts
      : raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

  let postal: string | null = null;
  let country: string | null = null;
  const remaining: string[] = [];

  for (const part of parts) {
    const pc = part.match(UK_POSTCODE);
    if (pc && !postal) {
      postal = pc[1].toUpperCase().replace(/\s+/g, " ");
      const without = part.replace(pc[0], "").trim().replace(/^,+|,+$/g, "").trim();
      if (without) remaining.push(without);
      continue;
    }
    if (COUNTRY_RE.test(part)) {
      country = /^(uk|u\.k\.)$/i.test(part) ? "United Kingdom" : part;
      continue;
    }
    remaining.push(part);
  }

  const addr: Record<string, string> = { AddressType: addressType };
  if (remaining[0]) addr.AddressLine1 = remaining[0].slice(0, 500);
  if (remaining[1]) addr.AddressLine2 = remaining[1].slice(0, 500);
  if (remaining[2]) addr.AddressLine3 = remaining[2].slice(0, 500);
  if (remaining[3]) addr.AddressLine4 = remaining.slice(3).join(", ").slice(0, 500);
  if (!addr.AddressLine1) addr.AddressLine1 = raw.slice(0, 500);
  if (postal) addr.PostalCode = postal;
  if (country) addr.Country = country;
  return addr;
}

/** Build Addresses array for a Xero Contact from AmpraCore billing + shipping text. */
export function buildXeroContactAddresses(opts: {
  billingAddress?: string | null;
  shippingAddress?: string | null;
  /** Fallback when billing/shipping empty (e.g. legacy single address field). */
  fallbackAddress?: string | null;
}): Array<Record<string, string>> | null {
  const billing =
    freeTextToXeroAddress(opts.billingAddress, "POBOX") ||
    freeTextToXeroAddress(opts.fallbackAddress, "POBOX");
  const shipping =
    freeTextToXeroAddress(opts.shippingAddress, "STREET") ||
    freeTextToXeroAddress(opts.billingAddress, "STREET") ||
    freeTextToXeroAddress(opts.fallbackAddress, "STREET");

  const addresses: Array<Record<string, string>> = [];
  if (billing) addresses.push(billing);
  if (shipping) addresses.push(shipping);
  return addresses.length ? addresses : null;
}
