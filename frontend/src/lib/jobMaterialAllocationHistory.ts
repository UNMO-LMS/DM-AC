import type { JobMaterialAllocation } from "../types/job.types";

export type JobComponentAllocationHistory = {
  onJob: number;
  used: number;
  returned: number;
  broken: number;
};

function allocItemId(a: JobMaterialAllocation): number {
  return Number(a.itemId ?? a.item?.id ?? 0);
}

/** Historical BOM usage after job completion / warehouse return. */
export function jobComponentAllocationHistory(
  allocs: JobMaterialAllocation[] | null | undefined,
  componentItemId: number
): JobComponentAllocationHistory {
  const rows = (allocs || []).filter((a) => allocItemId(a) === Number(componentItemId));
  let onJob = 0;
  let returned = 0;
  let broken = 0;
  let original = 0;
  for (const a of rows) {
    const allocated = Number(a.quantityAllocated ?? a.quantity ?? 0);
    const reused = Number(a.quantityReused ?? 0);
    const destroyed = Number(a.quantityDestroyed ?? 0);
    onJob += allocated;
    returned += reused;
    broken += destroyed;
    original += Number(a.originalQuantityAllocated || 0);
  }
  const reconstructed = onJob + returned + broken;
  const used = Math.max(original, reconstructed);
  return { onJob, used, returned, broken };
}

export function completedJobComponentSatisfied(required: number, used: number): boolean {
  return required <= 0 || used >= required;
}
