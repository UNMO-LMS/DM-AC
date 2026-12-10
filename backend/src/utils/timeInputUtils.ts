/** Normalize user-entered minutes to whole minutes (no fractional decimals). */
export function normalizeWholeMinutes(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

/** Normalize user-entered seconds to a non-negative integer. */
export function normalizeWholeSeconds(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

/** Calculate duration in seconds from start and end times (HH:mm format). Handles overnight shifts across midnight. */
export function calculateWorkDurationSeconds(
  startTime?: string | null,
  endTime?: string | null
): { seconds: number; isOvernight?: boolean } {
  if (!startTime || !endTime) return { seconds: 0 };
  const [shStr, smStr] = startTime.split(":");
  const [ehStr, emStr] = endTime.split(":");
  const sh = parseInt(shStr, 10);
  const sm = parseInt(smStr, 10);
  const eh = parseInt(ehStr, 10);
  const em = parseInt(emStr, 10);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return { seconds: 0 };

  const startTotalMinutes = sh * 60 + sm;
  const endTotalMinutes = eh * 60 + em;

  if (startTotalMinutes === endTotalMinutes) return { seconds: 0 };

  // Case 1: Standard same-day range (end is after start)
  if (endTotalMinutes > startTotalMinutes) {
    return { seconds: (endTotalMinutes - startTotalMinutes) * 60 };
  }

  // Case 2: Overnight / next-day shift crossing midnight
  const overnightMinutes = (endTotalMinutes + 24 * 60) - startTotalMinutes;
  return { seconds: overnightMinutes * 60, isOvernight: true };
}
