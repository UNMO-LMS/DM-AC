import type { KeyboardEvent } from "react";

/** Whole-minute values for planned setup/runtime (routing, scheduling). */
export function parseWholeMinutes(value: string | number | null | undefined): number {
  const n = typeof value === "string" ? Number(value) : Number(value ?? 0);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

/** Whole-second values for actual time entry (0–59 in the seconds field). */
export function parseWholeSeconds(value: string | number | null | undefined, max = 59): number {
  const n = typeof value === "string" ? parseInt(value, 10) : Math.round(Number(value ?? 0));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, n);
}

/** Block decimal/scientific notation keys in integer time inputs. */
export function blockNonIntegerTimeKeys(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key === "." || e.key === "," || e.key === "e" || e.key === "E" || e.key === "+" || e.key === "-") {
    e.preventDefault();
  }
}

export function formatDurationShort(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m <= 0) return `${s}s`;
  if (s === 0) return `${m} min`;
  return `${m}m ${s}s`;
}
