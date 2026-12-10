/** Normalize API/DB date values to YYYY-MM-DD (never throws). */
export function normalizeDateOnlyYmd(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }
  const str = String(value).trim();
  if (!str || str === "-" || str === "—" || str === "Invalid Date") return null;
  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export function todayDateOnlyYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function clampNetDays(days: number): number {
  if (!Number.isFinite(days)) return 30;
  return Math.min(365, Math.max(0, Math.trunc(days)));
}

/** Parse "Net 30", "30 days", or a bare 1–3 digit term; avoid SO numbers like 947317. */
export function parseNetDaysFromPaymentTerms(terms: string | null | undefined): number {
  const raw = String(terms ?? "").trim();
  if (!raw) return 30;
  const net = raw.match(/\bnet\s*(\d{1,3})\b/i);
  if (net) return clampNetDays(parseInt(net[1], 10));
  const daysWord = raw.match(/\b(\d{1,3})\s*days?\b/i);
  if (daysWord) return clampNetDays(parseInt(daysWord[1], 10));
  if (/^\d{1,3}$/.test(raw)) return clampNetDays(parseInt(raw, 10));
  return 30;
}

/** Add calendar days to a date-only value; returns YYYY-MM-DD (never throws). */
export function addDaysToDateOnlyYmd(ymd: unknown, days: number, fallbackYmd?: string): string {
  const base = normalizeDateOnlyYmd(ymd) || fallbackYmd || todayDateOnlyYmd();
  const add = Number.isFinite(days) ? Math.trunc(days) : 30;
  const d = new Date(`${base}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return base;
  d.setUTCDate(d.getUTCDate() + add);
  if (Number.isNaN(d.getTime())) return base;
  return d.toISOString().slice(0, 10);
}
