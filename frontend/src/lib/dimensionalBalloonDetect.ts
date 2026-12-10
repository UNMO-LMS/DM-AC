import type { DimensionalPlanRow } from "../api/jobDimensionalInspectionApi";

export function rowHasBalloonMeta(meta: Record<string, unknown> | null | undefined): boolean {
  if (!meta) return false;
  return meta.balloonBbox != null || meta.balloonCircle != null || meta.balloonRef != null;
}

/** True when any row on this version was linked to a printed vector balloon. */
export function versionHasPrintedBalloons(rows: DimensionalPlanRow[]): boolean {
  return rows.some((r) => rowHasBalloonMeta(r.extractionMetaJson));
}
