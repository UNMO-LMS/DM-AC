import type { ScheduleAssignment } from "../types/scheduling.types";

const PREFIX = "[Scheduling:reorder]";

function assignmentLabel(a: ScheduleAssignment): string {
  const jn = a.job?.job_number ?? a.job_id;
  const parent = a.parent_job_id != null ? ` parentJob=${a.parent_job_id}` : "";
  return `id=${a.id} Job ${jn}${parent} qp=${a.queue_position ?? "—"} seq=${a.sequence_order ?? "—"} status=${a.scheduling_status}`;
}

/** Job 442 / assignment 275 — highlight in console when reordering this job. */
export function isSchedulingReorderDebugTarget(
  assignmentId: number,
  assignments: ScheduleAssignment[]
): boolean {
  const row = assignments.find((a) => a.id === assignmentId);
  if (!row) return false;
  const jn = String(row.job?.job_number ?? "");
  const parent = row.parent_job_id ?? row.job_id;
  return jn.startsWith("442") || parent === 442 || assignmentId === 275;
}

export function logSchedulingReorder(
  step: string,
  payload: Record<string, unknown>,
  assignments?: ScheduleAssignment[],
  focusAssignmentId?: number
) {
  const highlight =
    focusAssignmentId != null &&
    assignments != null &&
    isSchedulingReorderDebugTarget(focusAssignmentId, assignments);

  const reorderable =
    assignments != null
      ? [...assignments]
          .filter((a) => !["completed", "cancelled"].includes(String(a.scheduling_status || "").toLowerCase()))
          .sort((a, b) => {
            const ap = a.queue_position ?? a.sequence_order ?? 999999;
            const bp = b.queue_position ?? b.sequence_order ?? 999999;
            return ap - bp;
          })
          .map((a) => assignmentLabel(a))
      : undefined;

  const line = `${PREFIX} ${step}${highlight ? " ★ 442" : ""}`;
  const logFn = highlight ? console.warn.bind(console) : console.log.bind(console);
  logFn(line, {
    ...payload,
    reorderableQueue: reorderable,
  });
}
