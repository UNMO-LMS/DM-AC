const UK_TZ = "Europe/London";

const londonYmdFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: UK_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Converts a Date or date-like string into YYYY-MM-DD in Europe/London.
 * Date-only YYYY-MM-DD strings are kept as-is to avoid timezone shifts.
 */
export function toLondonYmd(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return londonYmdFormatter.format(parsed);
  }
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    return londonYmdFormatter.format(raw);
  }
  return null;
}

/**
 * Default date field extractor for dashboard table rows across modules
 * (SO, PO, Quotations, Jobs, Customers, Vendors, Contracts, GRN, QC, etc.).
 */
export function defaultRowDateValue(row: unknown): unknown {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  return (
    r.createdDate ??
    r.created_at ??
    r.createdAt ??
    r.receivedDate ??
    r.inspectionDate ??
    r.quoted_date ??
    r.date ??
    r.updated_at ??
    r.updatedAt ??
    null
  );
}

/**
 * Filters dashboard rows by inclusive YYYY-MM-DD bounds in Europe/London.
 * When both `startDate` and `endDate` are empty, returns `rows` unchanged ("All dates").
 */
export function filterRowsByDateRange<T>(
  rows: T[],
  startDate: string,
  endDate: string,
  getDate?: (row: T) => unknown
): T[] {
  const start = startDate.trim();
  const end = endDate.trim();
  if (!start && !end) return rows;

  return rows.filter((row) => {
    const raw = getDate ? getDate(row) : defaultRowDateValue(row);
    const ymd = toLondonYmd(raw);
    if (!ymd) return false;
    if (start && ymd < start) return false;
    if (end && ymd > end) return false;
    return true;
  });
}
