const UK_TZ = "Europe/London";

function formatLondonYmd(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: UK_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function parseYmd(dateStr: string): { y: number; m: number; d: number } {
  const [y, m, d] = dateStr.split("-").map((x) => Number(x));
  return { y, m, d };
}

/** Shift a London calendar date by `delta` days (approximate via UTC noon anchor). */
export function shiftLondonDays(dateStr: string, delta: number): string {
  const { y, m, d } = parseYmd(dateStr);
  const anchor = new Date(Date.UTC(y, m - 1, d + delta, 12, 0, 0));
  return formatLondonYmd(anchor);
}

export function todayLondon(): string {
  return formatLondonYmd(new Date());
}

export function startOfThisMonthLondon(): string {
  const today = todayLondon();
  return `${today.slice(0, 7)}-01`;
}

export type ReportPeriodPreset = "last3" | "last7" | "last14" | "thisMonth" | "custom";

export function resolvePresetRange(
  preset: ReportPeriodPreset,
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string } {
  const today = todayLondon();
  switch (preset) {
    case "last3":
      return { startDate: shiftLondonDays(today, -2), endDate: today };
    case "last7":
      return { startDate: shiftLondonDays(today, -6), endDate: today };
    case "last14":
      return { startDate: shiftLondonDays(today, -13), endDate: today };
    case "thisMonth":
      return { startDate: startOfThisMonthLondon(), endDate: today };
    case "custom": {
      const end = customEnd && customEnd > today ? today : customEnd || today;
      return { startDate: customStart || shiftLondonDays(today, -6), endDate: end };
    }
    default:
      return { startDate: shiftLondonDays(today, -6), endDate: today };
  }
}
