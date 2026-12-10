import type { JobDimensionalPlanRow } from "../../entity/JobDimensionalPlanRow";

const INCH_UNIT = "IN";

/** Trim numeric strings for report (max 4 decimal places, no trailing zeros). */
export function formatReportNumber(value: string | null | undefined): string {
  if (value == null || String(value).trim() === "") return "";
  const n = Number(String(value).replace(/,/g, ""));
  if (!Number.isFinite(n)) return String(value).trim();
  return n.toFixed(4).replace(/\.?0+$/, "");
}

export function formatReportToleranceNumber(
  value: string | null | undefined,
  units: string | null | undefined
): string {
  const core = formatReportNumber(value);
  if (!core) return "";
  if (String(units || "").toUpperCase() === INCH_UNIT) return `${core}"`;
  return core;
}

/** Angles: 56°40' → 56° 10' style spacing in sample (preserve minutes). */
export function formatReportAngleText(text: string): string {
  const raw = text.trim();
  const angle = raw.match(/^(\d{1,3})\s*°\s*(\d{1,2})\s*['′"]?$/);
  if (angle) return `${angle[1]}° ${angle[2]}′`;
  return raw.replace(/(\d)°(\d)/g, "$1° $2");
}

function addInchQuotesToBareNumbers(segment: string, units: string | null | undefined): string {
  if (String(units || "").toUpperCase() !== INCH_UNIT) return segment;
  return segment.replace(/(\d+\.\d+)(?!\s*")/g, `$1"`);
}

/**
 * Dimension column for SI-QC-043 (e.g. Ø0.745" / 0.755", 56° 10′).
 */
export function formatReportDimensionText(
  dimensionText: string | null | undefined,
  units: string | null | undefined
): string {
  const raw = (dimensionText || "").trim();
  if (!raw) return "—";

  if (/°/.test(raw)) {
    return formatReportAngleText(raw);
  }

  const limit = raw.match(/^(.*?[Ø⌀]?\s*[\d.]+\s*)\/\s*([\d.]+)\s*$/i);
  if (limit) {
    const left = addInchQuotesToBareNumbers(limit[1].trim(), units);
    const right = addInchQuotesToBareNumbers(limit[2].trim(), units);
    return `${left} / ${right}`;
  }

  return addInchQuotesToBareNumbers(raw, units);
}

export function mapRowForReport(row: JobDimensionalPlanRow, units: string | null | undefined) {
  return {
    ref: row.ref,
    dimensions: formatReportDimensionText(row.dimensionText, units),
    toleranceMin: formatReportToleranceNumber(row.minValue, units),
    toleranceMax: formatReportToleranceNumber(row.maxValue, units),
  };
}
