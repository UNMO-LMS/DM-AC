import type { ScheduleAssignment } from "../types/scheduling.types";
import { isZeroRunLaborPlan } from "./operationTimePlanDisplay";

/** Labor (runtime) progress for kanban cards — 0% during setup/pending. */
export function computeScheduleLaborProgressPercent(assignment: ScheduleAssignment): number {
  if (assignment.job?.is_fully_subcontracted) {
    const ds = String(assignment.display_status || "").trim();
    if (ds === "Completed") return 100;
    const backend = Number(assignment.operation_progress ?? 0);
    if (backend > 0) return Math.min(100, Math.round(backend));
    if (ds === "Subcontract in progress") return 65;
    if (ds === "Awaiting PO approval") return 35;
    if (ds === "Waiting for PO") return 15;
    return 0;
  }

  const st = String(assignment.scheduling_status || "").toLowerCase();
  const laborStarted = Boolean(assignment.actual_operation_start_time);
  const inLabor =
    st === "running" || st === "completed" || (st === "paused" && laborStarted);

  if (!inLabor) return 0;
  if (st === "completed") return 100;

  if (isZeroRunLaborPlan(assignment)) return 100;

  const backend = Number(assignment.operation_progress ?? 0);
  if (backend > 0) return Math.min(100, Math.round(backend));

  const elapsed = Number(assignment.runtime_elapsed_seconds ?? 0);
  const planSec = Math.max(1, Number(assignment.estimated_runtime_minutes ?? 0) * 60);
  return Math.min(100, Math.round((elapsed / planSec) * 100));
}
