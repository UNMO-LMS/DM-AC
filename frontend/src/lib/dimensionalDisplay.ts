import type { DimensionalPlanRow, DimensionalRowSource } from "../api/jobDimensionalInspectionApi";

/** Trim numeric strings for display (max 4 decimal places, no trailing zeros). */
export function formatDimensionalNumber(value: string | null | undefined): string {
  if (value == null || value === "") return "—";
  const n = Number(String(value).replace(/,/g, ""));
  if (!Number.isFinite(n)) return String(value);
  return n.toFixed(4).replace(/\.?0+$/, "");
}

/** Format angle dimension text for readability (e.g. 56°40' → 56° 40'). */
export function formatDimensionDisplayText(text: string | null | undefined): string {
  const raw = (text || "").trim();
  if (!raw) return "—";
  const angle = raw.match(/^(\d{1,3})\s*°\s*(\d{1,2})\s*['′"]?$/);
  if (angle) {
    return `${angle[1]}° ${angle[2]}′`;
  }
  return raw.replace(/(\d)°(\d)/g, "$1° $2");
}

export function rowMissingMinMax(row: DimensionalPlanRow): boolean {
  const empty = (v: string | null | undefined) => v == null || String(v).trim() === "";
  return empty(row.minValue) || empty(row.maxValue);
}

/**
 * Angle callouts are stored as general_tolerance when title block lists angular rules;
 * display as Printed per product rule (stored value unchanged).
 */
export function displayRowSource(row: DimensionalPlanRow): DimensionalRowSource {
  const kind = row.extractionMetaJson?.kind;
  if (kind === "angle" && row.source === "general_tolerance") return "printed";
  return row.source;
}

export const DIMENSIONAL_SOURCE_LABELS: Record<DimensionalRowSource, string> = {
  printed: "Printed",
  limit_stack: "Limit stack",
  general_tolerance: "Gen. tol.",
  note_derived: "Note",
  manual: "Manual",
};
