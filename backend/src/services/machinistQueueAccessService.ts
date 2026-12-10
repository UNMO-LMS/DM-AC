import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import {
  getActiveOperatorFromNotes,
  isAwaitingLaborStart,
  isMachineOccupyingAssignment,
  isSetupAwaitingLabor,
} from "./schedulingAssignmentMeta";
import { computeRoutingLockedStatus } from "./machinistRoutingLockService";
import { isSwitchedProductionPartAssignment } from "./productionPartSwitchService";

const TERMINAL = new Set(["completed", "cancelled"]);
const STARTABLE_PENDING = new Set(["pending", "scheduled", "setup_pending"]);

export function isAssignmentTerminal(a: JobScheduleAssignment): boolean {
  if (TERMINAL.has(statusKey(a.schedulingStatus))) return true;
  const jobStatus = String(a.job?.status || "").toLowerCase();
  if (["completed", "cancelled", "canceled"].includes(jobStatus)) return true;
  const parentJobStatus = String(a.job?.parentJob?.status || "").toLowerCase();
  if (["completed", "cancelled", "canceled"].includes(parentJobStatus)) return true;
  return false;
}

export type QueueBlockingDetail = {
  job_label: string;
  scheduling_status: string;
  /** True when setup_ready / running / paused is holding the machine. */
  machine_busy: boolean;
  setup_timer_running: boolean;
  run_timer_running: boolean;
  active_operator_name: string | null;
};

export type QueueAccessInfo = {
  can_start: boolean;
  is_queue_locked: boolean;
  queue_locked_reason: string | null;
  is_head_of_queue: boolean;
  queue_blocking_detail?: QueueBlockingDetail | null;
};

function statusKey(status: string | null | undefined): string {
  return String(status || "pending").toLowerCase();
}

function statusExecutionTier(status: string | null | undefined): number {
  const s = statusKey(status);
  if (s === "running" || s === "setup_ready") return 0;
  if (s === "paused") return 1;
  return 2;
}

export function sortAssignmentsByQueue(a: JobScheduleAssignment, b: JobScheduleAssignment): number {
  const tierA = statusExecutionTier(a.schedulingStatus);
  const tierB = statusExecutionTier(b.schedulingStatus);
  if (tierA !== tierB) return tierA - tierB;

  if (a.queuePosition && b.queuePosition) return a.queuePosition - b.queuePosition;
  if (a.queuePosition) return -1;
  if (b.queuePosition) return 1;
  return (a.sequenceOrder || 0) - (b.sequenceOrder || 0);
}

/** Non-terminal assignments for a machine in queue order. */
export function orderedMachineQueue(queue: JobScheduleAssignment[]): JobScheduleAssignment[] {
  return [...queue]
    .filter((a) => !isAssignmentTerminal(a))
    .sort(sortAssignmentsByQueue);
}

function opSequenceFromJobNotes(notes?: string | null): number | null {
  if (!notes) return null;
  const m = notes.match(/Sequence:\s*(\d+)/i);
  return m ? parseInt(m[1], 10) : null;
}

function sameAssignmentId(a: { id?: number | string | null }, b: { id?: number | string | null }): boolean {
  const left = Number(a.id);
  const right = Number(b.id);
  return Number.isFinite(left) && left > 0 && left === right;
}

/**
 * Remainder vs switched batch on the same scheduling operation job (same op job row).
 * Do not match on job_number alone — parent jobs (e.g. "442") share a display number
 * across OP1 / OP2 and must still compete in the machine queue.
 */
function sameOperationAssignment(a: JobScheduleAssignment, b: JobScheduleAssignment): boolean {
  if (sameAssignmentId(a, b)) return true;
  const aJobId = Number(a.job?.id);
  const bJobId = Number(b.job?.id);
  return Number.isFinite(aJobId) && aJobId > 0 && aJobId === bJobId;
}

function queuePeersForAssignment(
  assignment: JobScheduleAssignment,
  ordered: JobScheduleAssignment[]
): JobScheduleAssignment[] {
  return ordered.filter(
    (a) => sameAssignmentId(a, assignment) || !sameOperationAssignment(a, assignment)
  );
}

/**
 * First peer ahead of `target` in machine queue order that still holds the slot.
 * Unlike {@link findAssignmentBlockingQueueStart}, setup-complete / awaiting-labor rows
 * ahead of you still block — only jobs behind them may start another setup.
 */
function findAssignmentBlockingAhead(
  target: JobScheduleAssignment,
  ordered: JobScheduleAssignment[],
  routingLockedIds: Set<number>
): JobScheduleAssignment | null {
  const targetStatus = statusKey(target.schedulingStatus);
  const targetAwaitingLabor = isNonBlockingAwaitingLabor(target);
  const targetNeedsQueueTurn =
    targetAwaitingLabor ||
    Boolean(target.isSetupBroken) ||
    targetStatus === "paused" ||
    isSwitchedProductionPartAssignment(target);

  for (const a of ordered) {
    if (a.id === target.id) return null;
    if (isAssignmentTerminal(a)) continue;
    const s = statusKey(a.schedulingStatus);
    if (routingLockedIds.has(a.id) && STARTABLE_PENDING.has(s)) continue;
    if (isNonBlockingAwaitingLabor(a) && !targetNeedsQueueTurn) continue;
    if (isMachineOccupyingAssignment(a)) return a;
    if (STARTABLE_PENDING.has(s)) return a;
    if (s === "setup_ready" || s === "running" || s === "paused") return a;
  }
  return null;
}

function blockingForAssignment(
  assignment: JobScheduleAssignment,
  ordered: JobScheduleAssignment[],
  routingLockedIds: Set<number>
): { blocking: JobScheduleAssignment | null; isNextRunnable: boolean } {
  const peers = queuePeersForAssignment(assignment, ordered);
  const ahead = findAssignmentBlockingAhead(assignment, peers, routingLockedIds);
  return { blocking: ahead, isNextRunnable: !ahead };
}

export function queueJobLabel(assignment: JobScheduleAssignment): string {
  const job = assignment.job;
  const rawNum = String(job?.job_number || "").trim();
  const dotted = rawNum.match(/^#?(\d+\.\d+)$/);
  if (dotted) return `Job ${dotted[1]}`;

  const parentId =
    job?.parentJobId != null
      ? Number(job.parentJobId)
      : job?.job_type === "Production" && job.id
        ? Number(job.id)
        : null;
  // Prefer operation sequence from notes — never use queue sequence_order (machine order).
  const seq = opSequenceFromJobNotes(job?.job_notes);

  if (parentId && seq) {
    return `Job ${parentId}.${seq}`;
  }

  const jobNumber = rawNum || (job?.id ? `Job ${job.id}` : null);
  const opName =
    (job as { operation_name?: string })?.operation_name ||
    (seq ? `OP${seq}` : null);

  if (jobNumber && opName) return `${jobNumber} (${opName})`;
  if (jobNumber) return jobNumber.startsWith("Job ") ? jobNumber : `Job ${jobNumber}`;
  if (opName) return `Operation ${opName}`;
  return `another job (queue slot #${assignment.queuePosition ?? "?"})`;
}

/** @deprecated internal alias */
const jobLabel = queueJobLabel;

export function summarizeQueueBlockingJob(
  blocking: JobScheduleAssignment | null | undefined
): QueueBlockingDetail | null {
  if (!blocking) return null;
  const st = statusKey(blocking.schedulingStatus);
  const op = getActiveOperatorFromNotes(blocking.notes);
  const occupying = isMachineOccupyingAssignment(blocking);
  const setupTimerRunning =
    occupying &&
    (st === "setup_ready" ||
      (Boolean(blocking.actualSetupStartTime) && !isSetupAwaitingLabor(blocking) && !blocking.actualOperationStartTime));
  const runTimerRunning =
    occupying && (st === "running" || (st === "paused" && Boolean(blocking.actualOperationStartTime)));
  return {
    job_label: queueJobLabel(blocking),
    scheduling_status: st,
    machine_busy: occupying,
    setup_timer_running: setupTimerRunning,
    run_timer_running: runTimerRunning,
    active_operator_name: op.name?.trim() || null,
  };
}

export function findMachineSetupActivity(
  machineQueue: JobScheduleAssignment[],
  routingLockedIds: Set<number> = new Set()
): QueueBlockingDetail | null {
  const ordered = orderedMachineQueue(machineQueue);
  const occupying = ordered.find((a) => isMachineOccupyingAssignment(a));
  if (occupying) return summarizeQueueBlockingJob(occupying);
  const head = findAssignmentBlockingQueueStart(ordered, routingLockedIds);
  return summarizeQueueBlockingJob(head);
}

/** Jobs that finished setup and await labor do not hold the machine — they must not block the next setup. */
function isNonBlockingAwaitingLabor(assignment: JobScheduleAssignment): boolean {
  return isSetupAwaitingLabor(assignment) || isAwaitingLaborStart(assignment);
}

/**
 * Always resolve which machine-queue rows are waiting on a prior routing op.
 * Used by every live queue-access path so routing-locked peers never block runnable work.
 */
export async function resolveRoutingLockedAssignmentIds(
  machineQueue: JobScheduleAssignment[]
): Promise<Set<number>> {
  if (!machineQueue.length) return new Set();
  const locks = await computeRoutingLockedStatus(machineQueue);
  const ids = new Set<number>();
  for (const [id, info] of locks) {
    if (info.is_locked) ids.add(id);
  }
  return ids;
}

/**
 * First assignment on this machine that must run before others may start fresh setup.
 * Skips setup-complete / awaiting-labor rows and routing-locked pending ops (waiting on a
 * prior machine) — matching the scheduling board, which hides those until they are runnable.
 */
export function findAssignmentBlockingQueueStart(
  ordered: JobScheduleAssignment[],
  routingLockedIds: Set<number>
): JobScheduleAssignment | null {
  for (const a of ordered) {
    if (isAssignmentTerminal(a)) continue;
    const s = statusKey(a.schedulingStatus);
    if (routingLockedIds.has(a.id) && STARTABLE_PENDING.has(s)) continue;
    if (isNonBlockingAwaitingLabor(a)) continue;
    if (isMachineOccupyingAssignment(a)) return a;
    if (STARTABLE_PENDING.has(s)) return a;
    if (s === "setup_ready" || s === "running" || s === "paused") return a;
  }
  return null;
}

/** Position among runnable (non-routing-locked) jobs only — matches what scheduling shows. */
function runnableQueueDisplayPosition(
  ordered: JobScheduleAssignment[],
  assignmentId: number,
  routingLockedIds: Set<number>
): number | null {
  let pos = 0;
  for (const a of ordered) {
    if (isAssignmentTerminal(a)) continue;
    const s = statusKey(a.schedulingStatus);
    if (routingLockedIds.has(a.id) && STARTABLE_PENDING.has(s)) continue;
    if (isNonBlockingAwaitingLabor(a)) continue;
    pos += 1;
    if (a.id === assignmentId) return pos;
  }
  return null;
}

/**
 * Sync queue access. Prefer {@link resolveQueueAccessForAssignment} in production —
 * it always loads routing locks so callers cannot forget.
 */
export function computeQueueAccessForAssignment(
  assignment: JobScheduleAssignment,
  machineQueue: JobScheduleAssignment[],
  routingLocked: boolean,
  routingLockedIds: Set<number> = new Set()
): QueueAccessInfo {
  const ordered = orderedMachineQueue(machineQueue);
  const head = ordered[0] ?? null;
  const displayPos =
    runnableQueueDisplayPosition(ordered, assignment.id, routingLockedIds) ??
    assignment.queuePosition ??
    null;
  const status = statusKey(assignment.schedulingStatus);

  // Finished cards are not in the live queue — never show QUEUE LOCKED against a later job.
  if (isAssignmentTerminal(assignment)) {
    return {
      can_start: false,
      is_queue_locked: false,
      queue_locked_reason: null,
      is_head_of_queue: false,
    };
  }

  // Prior routing op incomplete: shop-floor start is blocked by routing, not by machine queue.
  if (routingLocked) {
    return {
      can_start: false,
      is_queue_locked: false,
      queue_locked_reason: null,
      is_head_of_queue: false,
    };
  }

  // Another card of this same operation (remainder vs switched batch, both "Job 451.2")
  // must not count as a different job the machine is busy with.
  const liveActive = ordered.find(
    (a) =>
      isMachineOccupyingAssignment(a) &&
      (sameAssignmentId(a, assignment) || !sameOperationAssignment(a, assignment))
  );

  const { blocking, isNextRunnable } = blockingForAssignment(
    assignment,
    ordered,
    routingLockedIds
  );

  // Switched batches may start when the machine is free and this card is next among runnable peers.
  if (
    isSwitchedProductionPartAssignment(assignment) &&
    !liveActive &&
    (STARTABLE_PENDING.has(status) || status === "setup_ready")
  ) {
    if (!isNextRunnable && blocking) {
      const blockingMsg = ` Machine is reserved for ${jobLabel(blocking)} which is next in queue.`;
      return {
        can_start: false,
        is_queue_locked: true,
        queue_locked_reason: `Queue #${displayPos || "?"}.${blockingMsg}`,
        is_head_of_queue: false,
      };
    }
    return {
      can_start: true,
      is_queue_locked: false,
      queue_locked_reason: null,
      is_head_of_queue: isNextRunnable,
    };
  }

  if (liveActive && !sameAssignmentId(liveActive, assignment)) {
    return {
      can_start: false,
      is_queue_locked: true,
      queue_locked_reason: `Machine is busy with ${jobLabel(liveActive)}. Wait for it to finish or pause before starting another job.`,
      is_head_of_queue: head?.id === assignment.id,
    };
  }

  if (liveActive && sameAssignmentId(liveActive, assignment)) {
    return {
      can_start: true,
      is_queue_locked: false,
      queue_locked_reason: null,
      is_head_of_queue: true,
    };
  }

  // Broken assignment pending restart — still respect machine queue vs other operations.
  if (assignment.isSetupBroken && status === "pending" && !liveActive) {
    if (!isNextRunnable && blocking) {
      const blockingMsg = ` Machine is reserved for ${jobLabel(blocking)} which is next in queue.`;
      return {
        can_start: false,
        is_queue_locked: true,
        queue_locked_reason: `Queue #${displayPos || "?"}.${blockingMsg}`,
        is_head_of_queue: false,
      };
    }
    return {
      can_start: true,
      is_queue_locked: false,
      queue_locked_reason: null,
      is_head_of_queue: isNextRunnable,
    };
  }

  if (isNonBlockingAwaitingLabor(assignment)) {
    return {
      can_start: !liveActive,
      is_queue_locked: false,
      queue_locked_reason: null,
      is_head_of_queue: head?.id === assignment.id,
    };
  }

  if (!isNextRunnable && blocking) {
    const blockingMsg = ` Machine is reserved for ${jobLabel(blocking)} which is next in queue.`;
    return {
      can_start: false,
      is_queue_locked: true,
      queue_locked_reason: `Queue #${displayPos || "?"}.${blockingMsg}`,
      is_head_of_queue: false,
    };
  }

  if (status === "paused" || STARTABLE_PENDING.has(status)) {
    return {
      can_start: true,
      is_queue_locked: false,
      queue_locked_reason: null,
      is_head_of_queue: isNextRunnable,
    };
  }

  if (status === "setup_ready" || status === "running") {
    return {
      can_start: true,
      is_queue_locked: false,
      queue_locked_reason: null,
      is_head_of_queue: isNextRunnable,
    };
  }

  return {
    can_start: false,
    is_queue_locked: false,
    queue_locked_reason: null,
    is_head_of_queue: head?.id === assignment.id,
  };
}

/**
 * Production entry point: always resolves routing locks for the full machine queue
 * before deciding can_start. Use this (or {@link assertQueueRunnable}) on live paths.
 */
export async function resolveQueueAccessForAssignment(
  assignment: JobScheduleAssignment,
  machineQueue: JobScheduleAssignment[]
): Promise<QueueAccessInfo & { routing_locked: boolean; routing_locked_ids: Set<number> }> {
  const routingLockedIds = await resolveRoutingLockedAssignmentIds(machineQueue);
  const routingLocked = routingLockedIds.has(assignment.id);
  const base = computeQueueAccessForAssignment(
    assignment,
    machineQueue,
    routingLocked,
    routingLockedIds
  );
  let queue_blocking_detail: QueueBlockingDetail | null = null;
  if (base.is_queue_locked) {
    const ordered = orderedMachineQueue(machineQueue);
    const { blocking } = blockingForAssignment(assignment, ordered, routingLockedIds);
    queue_blocking_detail = summarizeQueueBlockingJob(blocking);
  }
  return {
    ...base,
    queue_blocking_detail,
    routing_locked: routingLocked,
    routing_locked_ids: routingLockedIds,
  };
}

/**
 * Throws if the assignment cannot start/resume. Always loads routing locks for the
 * machine queue so routing-locked peers never falsely block a runnable job (live-safe).
 */
export async function assertQueueRunnable(
  assignment: JobScheduleAssignment,
  machineQueue: JobScheduleAssignment[],
  action: "start" | "resume" = "start"
): Promise<void> {
  const access = await resolveQueueAccessForAssignment(assignment, machineQueue);
  if (access.can_start) return;

  if (access.routing_locked) {
    throw new Error(
      "Cannot start or resume while a prior routing operation is incomplete."
    );
  }

  const msg =
    access.queue_locked_reason ||
    (action === "resume"
      ? "This paused job is not first in the machine queue."
      : "This job is not next in the machine queue.");

  throw new Error(msg);
}
