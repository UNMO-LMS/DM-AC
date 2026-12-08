/** Toast text when local invoice exists but Xero sync failed. */
export function formatInvoiceSavedLocallyXeroWarning(xeroWarning: string): string {
  const msg = String(xeroWarning || "").trim();
  if (!msg) return "Invoice saved locally. Xero sync did not complete.";
  if (/^xero /i.test(msg)) return `Invoice saved locally. ${msg}`;
  return `Invoice saved locally. Xero: ${msg}`;
}
