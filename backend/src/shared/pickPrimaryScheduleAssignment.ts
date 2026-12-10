import type { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { getActiveToolBreakageBlock } from "../services/schedulingAssignmentMeta";

/** Higher = more representative of shop-floor reality for job display / traveler. */
const STATUS_RANK: Record<string, number> = {
  cancelled: 0,
  pending: 1,
  scheduled: 2,
  setup_pending: 3,
  setup_ready: 4,
  paused: 5,
  running: 6,
  completed: 7,
};

function rank(status: string | null | undefined): number {
  return STATUS_RANK[String(status || "").toLowerCase()] ?? 1;
}

/**
 * When an operation has multiple schedule rows (re-assign, proof runs, cancelled retries),
 * pick the row that reflects what ran — not a newer idle pending row.
 */
export function pickPrimaryScheduleAssignment(
  assignments: JobScheduleAssignment[]
): JobScheduleAssignment | null {
  if (!assignments.length) return null;
  const nonCancelled = assignments.filter((a) => a.schedulingStatus !== "cancelled");
  const pool = nonCancelled.length ? nonCancelled : assignments;

  let best: JobScheduleAssignment | null = null;
  for (const a of pool) {
    if (!best) {
      best = a;
      continue;
    }
    const existingBlock = getActiveToolBreakageBlock(best.notes);
    const nextBlock = getActiveToolBreakageBlock(a.notes);
    if (existingBlock?.isBlocked && !nextBlock?.isBlocked) continue;
    if (!existingBlock?.isBlocked && nextBlock?.isBlocked) {
      best = a;
      continue;
    }
    const rA = rank(a.schedulingStatus);
    const rB = rank(best.schedulingStatus);
    if (rA > rB) best = a;
    else if (rA === rB && Number(a.id) > Number(best.id)) best = a;
  }
  return best;
}
