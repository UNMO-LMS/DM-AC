export function normalizeInvoiceRevisionInput(raw: string): string {
  const str = (raw || "").trim();
  if (!str) return "01";
  if (/^\d+$/.test(str)) {
    return String(Math.max(1, parseInt(str, 10))).padStart(2, "0");
  }
  return str;
}

export function formatInvoiceRevisionLabel(revisionNo?: string | null): string {
  const rev = normalizeInvoiceRevisionInput(revisionNo || "01");
  return `Rev -${rev}`;
}
