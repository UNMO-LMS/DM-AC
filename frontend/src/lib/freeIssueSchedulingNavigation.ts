import type { ToolBreakageReport } from "../types/machinist.types";

/** Free-issue material halt / destroyed-component replacement — resolve on the job, not in scheduling. */
export function isMaterialReplacementBlock(block?: ToolBreakageReport | null): boolean {
  if (!block) return false;
  if (block.reason === "material_shortage") return true;
  if (block.toolName === "Material Shortage") return true;
  return (
    Array.isArray(block.shortageItems) &&
    block.shortageItems.length > 0 &&
    !block.toolItemId
  );
}

/** True when this assignment belongs to a customer free-issue (or hybrid) job. */
export function isFreeIssueSchedulingAssignment(assignment: Record<string, unknown> | null | undefined): boolean {
  if (!assignment) return false;
  const job = (assignment.job as Record<string, unknown> | null | undefined) || undefined;
  const item = (assignment.item as Record<string, unknown> | null | undefined) ||
    (job?.item as Record<string, unknown> | null | undefined);
  return Boolean(
    assignment.free_issue ||
      job?.sourceType === "free_issue" ||
      job?.source_type === "free_issue" ||
      item?.free_issue ||
      item?.item_free_issue
  );
}

/**
 * Material / free-issue replacement must use the Job GRN Allocation modal
 * (Assign Material, Create Blank PO, Create PO) — same UI as Job detail.
 */
export function shouldResolveOnJobGrn(
  block?: ToolBreakageReport | null,
  assignment?: Record<string, unknown> | null
): boolean {
  if (isMaterialReplacementBlock(block)) return true;
  if (isFreeIssueSchedulingAssignment(assignment)) return true;
  return false;
}

export function resolveSchedulingMaterialJobId(assignment: Record<string, unknown>): number | null {
  const candidates = [
    assignment.parent_job_id,
    assignment.parentJobId,
    (assignment.job as any)?.parentJobId,
    (assignment.job as any)?.parent_job_id,
    (assignment.job as any)?.id,
    assignment.job_id,
    assignment.jobId,
  ];
  for (const candidate of candidates) {
    const parsed = Number(candidate);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

export function buildJobComponentConditionPath(jobId: number | string): string {
  return `/jobs/edit/${jobId}?openComponentCondition=1`;
}

/** Opens Job detail and the GRN Allocation Details modal (Assign Material, Blank PO, Create PO). */
export function buildJobGrnDetailsPath(
  jobId: number | string,
  componentItemId?: number | null
): string {
  const params = new URLSearchParams({ openGrn: "1" });
  if (componentItemId != null && Number.isFinite(componentItemId) && componentItemId > 0) {
    params.set("grnComponent", String(componentItemId));
  }
  return `/jobs/edit/${jobId}?${params.toString()}`;
}
