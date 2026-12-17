/**
 * Vendor NDA approval gate (purchase orders only when enabled).
 * Default OFF — identical behaviour to legacy until VENDOR_NDA_REQUIRED is set.
 */
export function isVendorNdaRequiredEnabled(): boolean {
  const raw = String(process.env.VENDOR_NDA_REQUIRED ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on" || raw === "yes";
}

export function vendorNdaLinkExpiryDays(): number {
  const n = Number(process.env.VENDOR_NDA_LINK_EXPIRY_DAYS ?? 14);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 14;
}

export function vendorNdaReminderDays(): number {
  const n = Number(process.env.VENDOR_NDA_REMINDER_DAYS ?? 7);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 7;
}