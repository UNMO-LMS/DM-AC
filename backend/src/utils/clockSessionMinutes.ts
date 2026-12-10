import { ClockSession } from "../entity/ClockSession";

/** Raw elapsed minutes between clock-in and clock-out (no break deduction). */
export function rawSessionMinutes(s: Pick<ClockSession, "clockInAt" | "clockOutAt">): number {
  if (!s.clockOutAt) return 0;
  const inMs = new Date(s.clockInAt).getTime();
  const outMs = new Date(s.clockOutAt).getTime();
  if (outMs <= inMs) return 0;
  return Math.floor((outMs - inMs) / 60000);
}

/**
 * Worked minutes after applying break_minutes_applied (floored at 0).
 * Sessions without break_minutes_applied return raw duration.
 */
export function sessionMinutesWithBreak(
  s: Pick<ClockSession, "clockInAt" | "clockOutAt"> & { breakMinutesApplied?: number | null }
): number {
  const raw = rawSessionMinutes(s);
  const applied = Number(s.breakMinutesApplied ?? 0) || 0;
  return Math.max(0, raw - applied);
}
