/** Clock in/out times are stored and interpreted in UK local time (matches backend). */
export const CLOCK_TZ = "Europe/London";

export function formatClockTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: CLOCK_TZ,
  });
}

/** Convert stored ISO instant to HH:mm for `<input type="time">` in UK local time. */
export function isoToClockTimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: CLOCK_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

export function todayInClockTz(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: CLOCK_TZ });
}
