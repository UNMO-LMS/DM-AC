import type { Repository } from "typeorm";
import { JobDimensionalPlanRow } from "../../entity/JobDimensionalPlanRow";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";
import {
  persistRowsWithAssignedRefs,
  persistRowsWithContiguousRefs,
} from "./dimensionalInspectionPlanService";

const STAGING_REF_MIN = 1_000_000;

export function versionHasBalloonRefs(rows: JobDimensionalPlanRow[]): boolean {
  return rows.some((r) => {
    const v = r.extractionMetaJson?.balloonRef;
    return typeof v === "number" && Number.isFinite(v);
  });
}

export function rowsHaveAnomalousStagingRefs(rows: JobDimensionalPlanRow[]): boolean {
  return rows.some((r) => r.ref >= STAGING_REF_MIN);
}

function metaBalloonRef(row: JobDimensionalPlanRow): number | null {
  const v = row.extractionMetaJson?.balloonRef;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function nextFreeRef(used: Set<number>, start = 1): number {
  let n = Math.max(1, start);
  while (used.has(n)) n++;
  return n;
}

/**
 * Repair refs left at persistence staging values (1_000_000+ / 2_000_000+) or re-apply balloon numbering.
 */
function repairBalloonAwareRefs(sorted: JobDimensionalPlanRow[]): void {
  const used = new Set<number>();
  const linked = sorted.filter((r) => metaBalloonRef(r) != null);
  const unlinked = sorted.filter((r) => metaBalloonRef(r) == null);

  for (const row of linked) {
    const desired = metaBalloonRef(row)!;
    let ref = row.ref >= STAGING_REF_MIN || !Number.isFinite(row.ref) ? desired : row.ref;
    if (used.has(ref)) ref = nextFreeRef(used, desired);
    used.add(ref);
    row.ref = ref;
  }

  const maxLinked = linked.length ? Math.max(...linked.map((r) => r.ref)) : 0;
  const gaps: number[] = [];
  for (let r = 1; r <= maxLinked; r++) if (!used.has(r)) gaps.push(r);

  for (const row of unlinked) {
    let ref: number;
    if (row.ref >= 1 && row.ref < STAGING_REF_MIN && !used.has(row.ref)) ref = row.ref;
    else if (gaps.length) ref = gaps.shift()!;
    else ref = nextFreeRef(used, maxLinked + 1);
    used.add(ref);
    row.ref = ref;
  }

  sorted.sort((a, b) => a.ref - b.ref || a.sortIndex - b.sortIndex);
  sorted.forEach((row, idx) => {
    row.sortIndex = idx;
  });
}

export function normalizeRowRefsInPlace(rows: JobDimensionalPlanRow[]): void {
  const sorted = [...rows].sort((a, b) => a.sortIndex - b.sortIndex || a.id - b.id);
  if (!sorted.length) return;

  if (rowsHaveAnomalousStagingRefs(sorted)) {
    if (!versionHasBalloonRefs(sorted)) {
      sorted.forEach((row, idx) => {
        row.sortIndex = idx;
        row.ref = idx + 1;
      });
    } else {
      repairBalloonAwareRefs(sorted);
    }
    return;
  }

  if (!versionHasBalloonRefs(sorted)) {
    sorted.forEach((row, idx) => {
      row.sortIndex = idx;
      row.ref = idx + 1;
    });
    return;
  }

  sorted.forEach((row, idx) => {
    row.sortIndex = idx;
  });
}

/**
 * Finalize-only: repair staging refs (>= 1_000_000). Non-balloon versions renumber 1..n;
 * balloon-linked versions only fix staging values, preserving customer balloon ref numbers.
 */
export function repairStagingRefsForFinalize(rows: JobDimensionalPlanRow[]): boolean {
  if (!rowsHaveAnomalousStagingRefs(rows)) return false;
  const sorted = [...rows].sort((a, b) => a.sortIndex - b.sortIndex || a.id - b.id);
  if (!versionHasBalloonRefs(sorted)) {
    sorted.forEach((row, idx) => {
      row.sortIndex = idx;
      row.ref = idx + 1;
    });
  } else {
    repairBalloonAwareRefs(sorted);
  }
  return true;
}

export async function persistVersionRows(
  rowRepo: Repository<JobDimensionalPlanRow>,
  rows: JobDimensionalPlanRow[],
  opts?: { forceContiguous?: boolean }
): Promise<void> {
  if (!rows.length) return;
  if (opts?.forceContiguous) {
    await persistRowsWithContiguousRefs(rowRepo, rows);
    return;
  }
  normalizeRowRefsInPlace(rows);
  if (versionHasBalloonRefs(rows)) {
    await persistRowsWithAssignedRefs(rowRepo, rows);
  } else {
    await persistRowsWithContiguousRefs(rowRepo, rows);
  }
}

export function assertFinalizeRowRefs(rows: JobDimensionalPlanRow[]): void {
  const sorted = [...rows].sort((a, b) => a.sortIndex - b.sortIndex || a.id - b.id);
  if (!sorted.length) {
    throw new DimensionalInspectionError("At least one row is required to finalize", 400, "ROWS_REQUIRED");
  }

  const refs = sorted.map((r) => r.ref);
  const seen = new Set<number>();
  for (const ref of refs) {
    if (!Number.isInteger(ref) || ref < 1) {
      throw new DimensionalInspectionError(
        `Row refs must be positive integers (invalid ref ${ref})`,
        400,
        "INVALID_REFS"
      );
    }
    if (seen.has(ref)) {
      throw new DimensionalInspectionError(
        `Row refs must be unique (duplicate ref ${ref})`,
        400,
        "INVALID_REFS"
      );
    }
    seen.add(ref);
  }

  const balloonAware = versionHasBalloonRefs(sorted);
  if (!balloonAware) {
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].ref !== i + 1) {
        throw new DimensionalInspectionError(
          `Row refs must be contiguous integers 1..n (missing or duplicate ref ${i + 1})`,
          400,
          "INVALID_REFS"
        );
      }
    }
  }
}

export function nextFreeRowRef(rows: JobDimensionalPlanRow[]): number {
  const used = new Set(rows.map((r) => r.ref).filter((n) => Number.isInteger(n) && n >= 1));
  return nextFreeRef(used, 1);
}
