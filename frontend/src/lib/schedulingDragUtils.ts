import type { ScheduleAssignment } from "../types/scheduling.types";
import {
  isAssignmentQueuePinned,
  isSetupAwaitingLaborAssignment,
  sortAssignmentsInColumn,
} from "./schedulingUtils";

export const SCHEDULING_DRAG_MIME = "application/x-scheduling-assignment";

const TERMINAL_STATUSES = new Set(["completed", "cancelled"]);

export { isAssignmentQueuePinned, isSetupAwaitingLaborAssignment };

/** @deprecated Prefer isAssignmentQueuePinned — kept for simple status-only checks. */
export function isQueuePinnedStatus(status: string | undefined | null): boolean {
  const s = String(status || "").toLowerCase();
  return s === "setup_ready" || s === "running";
}

export function isAssignmentDraggable(assignment: ScheduleAssignment): boolean {
  const status = String(assignment.scheduling_status || "").toLowerCase();
  if (TERMINAL_STATUSES.has(status)) return false;
  if (isAssignmentQueuePinned(assignment)) return false;
  return true;
}

export function getReorderableAssignments(machineAssignments: ScheduleAssignment[]): ScheduleAssignment[] {
  return sortAssignmentsInColumn(
    machineAssignments.filter((a) => !TERMINAL_STATUSES.has(String(a.scheduling_status || "").toLowerCase()))
  );
}

export function countPinnedPrefix(list: ScheduleAssignment[]): number {
  let count = 0;
  for (const a of list) {
    if (isAssignmentQueuePinned(a)) count += 1;
    else break;
  }
  return count;
}

/** Build a new queue order after dropping `draggedId` before `beforeId` (or at end when null). */
export function buildReorderedIds(
  machineAssignments: ScheduleAssignment[],
  draggedId: number,
  beforeId?: number | null
): number[] {
  const sorted = getReorderableAssignments(machineAssignments);
  const dragged = sorted.find((a) => a.id === draggedId);

  if (dragged && isAssignmentQueuePinned(dragged)) {
    return sorted.map((a) => a.id);
  }

  // Dropping before self preserves the current queue position
  if (beforeId === draggedId) {
    return sorted.map((a) => a.id);
  }

  const ids = sorted.map((a) => a.id).filter((id) => id !== draggedId);

  let insertIdx = beforeId == null ? ids.length : ids.indexOf(beforeId);
  if (insertIdx === -1) insertIdx = ids.length;
  // Allow insert above in-progress; API soft-prompts Break Job when needed.

  ids.splice(insertIdx, 0, draggedId);
  return ids;
}

export function canMoveQueueItem(
  machineAssignments: ScheduleAssignment[],
  assignmentId: number,
  direction: "up" | "down"
): boolean {
  const reorderable = getReorderableAssignments(machineAssignments);
  const idx = reorderable.findIndex((a) => a.id === assignmentId);
  if (idx === -1) return false;

  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= reorderable.length) return false;
  // In-progress jobs stay pinned; others may move above them (triggers Break Job confirm).
  if (isAssignmentQueuePinned(reorderable[idx])) return false;

  return true;
}

/** True when another job cannot sit ahead without Break Job (paused, active setup/run, or setup-complete awaiting labor). */
export function assignmentRequiresBreakToPass(
  assignment: Pick<
    ScheduleAssignment,
    | "scheduling_status"
    | "is_setup_broken"
    | "setup_completed"
    | "actual_operation_start_time"
    | "display_status"
    | "setup_time_minutes"
    | "setup_elapsed_seconds"
  >
): boolean {
  if (assignment.is_setup_broken) return false;
  const status = String(assignment.scheduling_status || "").toLowerCase();
  if (status === "paused") return true;
  if (isSetupAwaitingLaborAssignment(assignment)) return true;
  return isAssignmentQueuePinned(assignment);
}

/** Jobs that must be broken because a pending job was placed ahead of them. */
export function assignmentsRequiringBreak(
  machineAssignments: ScheduleAssignment[],
  orderedIds: number[]
): ScheduleAssignment[] {
  const byId = new Map(machineAssignments.map((a) => [a.id, a]));
  const targets: ScheduleAssignment[] = [];
  let seenPending = false;

  for (const id of orderedIds) {
    const row = byId.get(id);
    if (!row) continue;
    const status = String(row.scheduling_status || "").toLowerCase();
    if (["pending", "scheduled", "setup_pending"].includes(status)) {
      seenPending = true;
      continue;
    }
    if (!seenPending || row.is_setup_broken) continue;
    if (assignmentRequiresBreakToPass(row)) {
      targets.push(row);
    }
  }

  return targets;
}

/** Operation quantity of the job being paused — not the job being moved in front of it. */
export function breakProducedQtyLimit(targets: ScheduleAssignment[]): number | undefined {
  if (!targets.length) return undefined;
  const quantities = targets.map((row) => {
    const raw = Number(row.assigned_quantity ?? row.job?.ordered_qty ?? row.ordered_qty ?? 1);
    return Number.isFinite(raw) && raw > 0 ? raw : 1;
  });
  return Math.min(...quantities);
}

/** True when any break target has entered labor — produced/scrapped qty must be collected. Setup-only → confirm only. */
export function breakTargetsNeedProducedQty(targets: ScheduleAssignment[]): boolean {
  return targets.some((row) => {
    if (row.actual_operation_start_time) return true;
    return String(row.scheduling_status || "").toLowerCase() === "running";
  });
}

/** True when proposed order places a pending job ahead of paused/in-progress/setup-complete that still needs Break Job. */
export function wouldRequireBreakSetup(
  machineAssignments: ScheduleAssignment[],
  orderedIds: number[]
): { needsBreak: boolean; hasInProgress: boolean; setupOnly: boolean } {
  const targets = assignmentsRequiringBreak(machineAssignments, orderedIds);
  return {
    needsBreak: targets.length > 0,
    hasInProgress: targets.some(
      (row) => isAssignmentQueuePinned(row) || isSetupAwaitingLaborAssignment(row)
    ),
    setupOnly: targets.length > 0 && !breakTargetsNeedProducedQty(targets),
  };
}

export function breakSetupPromptMessage(hasInProgress: boolean, setupOnly = false): string {
  if (setupOnly) {
    return hasInProgress
      ? "This will break the setup for the job currently occupying this machine so another can run above it. Continue?"
      : "This will break the paused setup so another job can run above it. Continue?";
  }
  return hasInProgress
    ? "This will break the in-progress / setup-complete job so another can run above it (same as Break Job on the machinist portal). Setup and runtime costs may double. Continue?"
    : "This will break the setup for the paused job, doubling its setup and runtime costs. Continue?";
}

export function machineAssignmentsFor(
  assignments: ScheduleAssignment[],
  machineId: number
): ScheduleAssignment[] {
  return assignments.filter((a) => a.machine_id === machineId);
}

/** Shop-floor rule: only head-of-queue pending (or active setup/running) is runnable. */
export function isMachineQueueLocked(
  assignment: ScheduleAssignment,
  machineAssignments: ScheduleAssignment[]
): boolean {
  const reorderable = getReorderableAssignments(machineAssignments);
  const head = reorderable[0];
  if (!head) return false;

  const status = String(assignment.scheduling_status || "").toLowerCase();
  const liveActive = reorderable.find((a) => isAssignmentQueuePinned(a));
  if (liveActive) {
    return assignment.id !== liveActive.id && ["pending", "scheduled", "setup_pending", "paused"].includes(status);
  }
  if (["pending", "scheduled", "setup_pending"].includes(status)) {
    return head.id !== assignment.id;
  }
  if (status === "paused") {
    return head.id !== assignment.id;
  }
  return false;
}

export function machineQueueLockedReason(
  assignment: ScheduleAssignment,
  machineAssignments: ScheduleAssignment[]
): string | null {
  if (!isMachineQueueLocked(assignment, machineAssignments)) return null;
  const pos = assignment.queue_position;
  return pos
    ? `Queue #${pos} — only the first job on this machine can be started.`
    : "Waiting in machine queue.";
}
