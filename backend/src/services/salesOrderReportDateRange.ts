import { addDays, differenceInCalendarDays, parseISO } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const UK_TZ = "Europe/London";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Anchor at noon London to avoid DST / UTC parseISO drift. */
export function londonDateAnchor(dateStr: string): Date {
  return fromZonedTime(`${dateStr} 12:00:00.000`, UK_TZ);
}

export function shiftLondonDate(dateStr: string, deltaDays: number): string {
  return formatInTimeZone(addDays(londonDateAnchor(dateStr), deltaDays), UK_TZ, "yyyy-MM-dd");
}

export function eachLondonDateInclusive(startDate: string, endDate: string): string[] {
  const out: string[] = [];
  let cur = startDate;
  while (cur <= endDate) {
    out.push(cur);
    cur = shiftLondonDate(cur, 1);
  }
  return out;
}

export function londonDateKeyFromInstant(d: Date | string): string {
  return formatInTimeZone(new Date(d), UK_TZ, "yyyy-MM-dd");
}

export function isValidDateOnly(s: string): boolean {
  if (!DATE_ONLY.test(s)) return false;
  const d = parseISO(s);
  return !Number.isNaN(d.getTime());
}

export function todayLondonDateString(): string {
  return formatInTimeZone(new Date(), UK_TZ, "yyyy-MM-dd");
}

/** First calendar day of the current month in Europe/London (YYYY-MM-DD). */
export function startOfCurrentMonthLondon(): string {
  return formatInTimeZone(new Date(), UK_TZ, "yyyy-MM-01");
}

export function londonInclusiveBounds(startDate: string, endDate: string): { startUtc: Date; endUtc: Date } {
  const startUtc = fromZonedTime(`${startDate} 00:00:00.000`, UK_TZ);
  const endUtc = fromZonedTime(`${endDate} 23:59:59.999`, UK_TZ);
  return { startUtc, endUtc };
}

export function orderCreatedInLondonRange(createdAt: Date | string, startDate: string, endDate: string): boolean {
  const t = new Date(createdAt).getTime();
  const { startUtc, endUtc } = londonInclusiveBounds(startDate, endDate);
  return t >= startUtc.getTime() && t <= endUtc.getTime();
}

export function validateReportDateRange(
  startDate: string,
  endDate: string
): { startDate: string; endDate: string } | { error: string } {
  if (!isValidDateOnly(startDate) || !isValidDateOnly(endDate)) {
    return { error: "start_date and end_date must be YYYY-MM-DD" };
  }

  let end = endDate;
  const today = todayLondonDateString();
  if (end > today) {
    end = today;
  }

  if (startDate > end) {
    return { error: "start_date must not be after end_date" };
  }

  const days = eachLondonDateInclusive(startDate, end).length;
  if (days > 366) {
    return { error: "Date range must not exceed 366 days" };
  }

  return { startDate, endDate: end };
}

export function previousPeriodDates(startDate: string, endDate: string): { prevStart: string; prevEnd: string } {
  const days = eachLondonDateInclusive(startDate, endDate).length;
  const prevEnd = shiftLondonDate(startDate, -1);
  const prevStart = shiftLondonDate(prevEnd, -(days - 1));
  return { prevStart, prevEnd };
}

export function formatComparisonPeriodLabel(prevStart: string, prevEnd: string): string {
  const d1 = formatInTimeZone(londonDateAnchor(prevStart), UK_TZ, "d");
  const d2 = formatInTimeZone(londonDateAnchor(prevEnd), UK_TZ, "d");
  const month = formatInTimeZone(londonDateAnchor(prevEnd), UK_TZ, "MMM");
  if (prevStart === prevEnd) return `vs ${d1} ${month}`;
  return `vs ${d1}-${d2} ${month}`;
}

/** Benchmark range for summary header (e.g. "12–18 Oct"). */
export function formatBenchmarkRangeLabel(prevStart: string, prevEnd: string): string {
  const d1 = formatInTimeZone(londonDateAnchor(prevStart), UK_TZ, "d");
  const d2 = formatInTimeZone(londonDateAnchor(prevEnd), UK_TZ, "d");
  const month = formatInTimeZone(londonDateAnchor(prevEnd), UK_TZ, "MMM");
  if (prevStart === prevEnd) return `${d1} ${month}`;
  return `${d1}–${d2} ${month}`;
}

export function formatReportPeriodLabel(startDate: string, endDate: string): string {
  const fmt = (d: string) => formatInTimeZone(londonDateAnchor(d), UK_TZ, "d MMM yyyy");
  if (startDate === endDate) return fmt(startDate);
  return `${fmt(startDate)} – ${fmt(endDate)}`;
}

export function formatGeneratedAtLondon(now = new Date()): string {
  return formatInTimeZone(now, UK_TZ, "d MMM yyyy, HH:mm");
}

export function periodDayCount(startDate: string, endDate: string): number {
  return eachLondonDateInclusive(startDate, endDate).length;
}
