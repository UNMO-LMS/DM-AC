import type { ScheduleAssignment, ScheduleMachine, SchedulingCategory } from "../types/scheduling.types";
import { formatAssignmentJobReference } from "./jobUtils";

export const fmtScheduleDate = (d?: string | null) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : "—";

export const fmtScheduleDateTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

export const machineRank = (machine: ScheduleMachine) => {
  const s = `${machine.name || ""} ${machine.machineType || ""}`.toLowerCase();
  if (s.includes("shipping") || s.includes("dispatch")) return 5;
  if (s.includes("inspection") || s.includes("qa")) return 4;
  if (s.includes("debur")) return 3;
  if (s.includes("mill")) return 2;
  return 1;
};

export const sortMachines = (machines: ScheduleMachine[]) =>
  [...machines].sort((a, b) => {
    const r = machineRank(a) - machineRank(b);
    return r !== 0 ? r : (a.name || "").localeCompare(b.name || "");
  });

export const filterMachinesByCategory = (machines: ScheduleMachine[], category: SchedulingCategory) =>
  machines.filter((m) => (m.category || "machine") === category);

export const getMachineAvailability = (machine: ScheduleMachine, assignments: ScheduleAssignment[]) => {
  if (machine.activeBreakdown?.operationHalted || machine.availabilityStatus === "broken") {
    return {
      status: "broken",
      label: machine.availabilityText || "Machine Broken",
    };
  }
  if (machine.activeBreakdown || machine.availabilityStatus === "issue") {
    const sev = machine.activeBreakdown?.severity;
    return {
      status: "issue",
      label:
        machine.availabilityText ||
        (sev === "quality" ? "Quality Alert" : sev === "critical" ? "Machine Down" : "Warning"),
    };
  }
  const mine = assignments.filter((a) => a.machine_id === machine.id);
  if ((machine.category || "") === "subcontractor") {
    if (mine.some((a) => String(a.display_status || "") === "Subcontract in progress")) {
      return { status: "running", label: "In progress" };
    }
    if (
      mine.some((a) => {
        const ds = String(a.display_status || "");
        return ds === "Waiting for PO" || ds === "Awaiting PO approval";
      })
    ) {
      return { status: "available", label: "Waiting for PO" };
    }
  }
  if (mine.some((a) => a.scheduling_status === "running")) return { status: "running", label: "Running" };
  if (mine.some((a) => a.scheduling_status === "paused")) return { status: "paused", label: "Paused" };
  if (
    mine.some(
      (a) =>
        String(a.scheduling_status) === "setup_ready" && !isSetupAwaitingLaborAssignment(a)
    )
  ) {
    return { status: "running", label: "Setup" };
  }
  if (machine.availabilityStatus === "off") return { status: "off", label: machine.availabilityText || "Off" };
  return { status: "available", label: "Available" };
};

export const groupAssignmentsByDate = (assignments: ScheduleAssignment[]) => {
  const groups: Record<string, ScheduleAssignment[]> = {};
  for (const a of assignments) {
    const raw =
      a.job?.earliest_start_date ||
      a.scheduled_start_time ||
      a.production_due_date ||
      null;
    const key = raw
      ? new Date(raw).toLocaleDateString("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : "Unscheduled";
    if (!groups[key]) groups[key] = [];
    groups[key].push(a);
  }
  return groups;
};

export const sortAssignmentsInColumn = (list: ScheduleAssignment[]) =>
  [...list].sort((a, b) => {
    if (a.queue_position != null && b.queue_position != null) return a.queue_position - b.queue_position;
    if (a.queue_position != null) return -1;
    if (b.queue_position != null) return 1;
    return (a.sequence_order || 0) - (b.sequence_order || 0);
  });

export const formatJobLabel = (a: ScheduleAssignment) => {
  const productionId = a.parent_job_id || a.job_id;
  return productionId ? `Job ${productionId}` : a.job?.job_number || "—";
};

export const formatDurationHours = (setupMin = 0, runtimeMin = 0) => {
  const total = setupMin + runtimeMin;
  if (total <= 0) return "—";
  const hrs = total / 60;
  if (hrs < 1) return `${Math.round(total)}m`;
  return `${hrs.toFixed(1)}h`;
};

export function parseAssignmentNotesMeta(notes?: string | null): Record<string, unknown> {
  if (!notes?.trim()) return {};
  try {
    const parsed = JSON.parse(notes);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export {
  resolveAssignmentPlanSeconds,
  plannedSetupMinutesTotal,
  plannedOperationMinutesTotal,
  formatPlannedDurationHours,
  isZeroRunLaborPlan,
  isFoRunPieceRuleEnabledOnAssignment,
  foPlanAssumesApprovedLabel,
  isFoReworkAwaitingSetup,
  isLegacyFoRejectedSetupReady,
} from "./operationTimePlanDisplay";

/** Actual setup/runtime seconds from API fields or assignment notes (completed jobs). */
export function resolveAssignmentActualSeconds(assignment: Record<string, unknown>): {
  setupSec: number;
  runtimeSec: number;
} {
  const meta = parseAssignmentNotesMeta(assignment.notes as string | undefined);
  const setupSec =
    Number(assignment.setup_elapsed_seconds ?? assignment.setupElapsedSeconds ?? 0) ||
    Number(meta._setupElapsedSeconds ?? 0) ||
    Number(meta._historicSetupSeconds ?? 0) ||
    Math.max(0, Number(assignment.actual_setup_minutes ?? 0) * 60);
  const runtimeSec =
    Number(assignment.runtime_elapsed_seconds ?? assignment.runtimeElapsedSeconds ?? 0) ||
    Number(meta._runtimeActualSeconds ?? 0) ||
    Number(meta._historicLaborSeconds ?? 0) ||
    Math.max(0, Number(assignment.actual_runtime_minutes ?? 0) * 60);
  return {
    setupSec: Math.max(0, Math.round(setupSec)),
    runtimeSec: Math.max(0, Math.round(runtimeSec)),
  };
}

/** Map scheduling-board assignment into OperationDetailModal initialData. */
export function mapScheduleAssignmentToDetailInitial(op: ScheduleAssignment): Record<string, unknown> {
  return {
    ...op,
    id: op.id,
    assignmentId: op.id,
    assignment_id: op.id,
    jobId: op.job_id,
    job_id: op.job_id,
    parentJobId: op.parent_job_id,
    parent_job_id: op.parent_job_id,
    schedulingStatus: op.scheduling_status,
    scheduling_status: op.scheduling_status,
    displayStatus: op.display_status,
    display_status: op.display_status,
    setup_time_minutes: op.setup_time_minutes,
    setupTimeMinutes: op.setup_time_minutes,
    estimated_runtime_minutes: op.estimated_runtime_minutes,
    estimatedRuntimeMinutes: op.estimated_runtime_minutes,
    setup_elapsed_seconds: op.setup_elapsed_seconds,
    runtime_elapsed_seconds: op.runtime_elapsed_seconds,
    timer_phase: op.timer_phase,
    timerPhase: op.timer_phase,
    setup_completed: op.setup_completed,
    setupCompleted: op.setup_completed,
    operation_name: op.operation_name,
    operation_sequence: op.operation_sequence,
    job_number: op.job?.job_number,
    jobIdLabel: formatJobIdDisplay(op),
    machine_name: op.machine_name,
    assigned_quantity: op.assigned_quantity,
    assignedQuantity: op.assigned_quantity,
    item_name: op.item?.item_title,
    title: op.item?.item_title || op.operation_name,
    notes: op.notes,
    completed: String(op.scheduling_status || "").toLowerCase() === "completed",
  };
}

export const formatTimer = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
};

/**
 * Pieces the stored run total was planned against.
 * FO/setup-piece rule: planned run = (qty − 1) × min/pc, so divide by qty − 1.
 */
export function plannedRunPieceDivisor(
  assignedQty: number,
  foRunPieceRule: boolean
): number {
  const qty = Math.max(1, Number(assignedQty) || 1);
  if (foRunPieceRule && qty > 1) return qty - 1;
  return qty;
}

/** Routing runtime on assignments is stored as total minutes (per-unit × planned run pieces). */
export function resolveRuntimePerUnitMinutes(
  totalRuntimeMinutes: number | null | undefined,
  quantity: number
): number {
  const qty = Math.max(1, Number(quantity) || 1);
  const total = Number(totalRuntimeMinutes || 0);
  if (total <= 0) return 0;
  return Math.round((total / qty) * 100) / 100;
}

/**
 * Live units on the card from labor elapsed time.
 * Remaining plan is per-unit × units still to make — not stored total ÷ assigned qty
 * (that halves remaining time after setup has already credited 1 piece).
 */
export function laborUnitsCompletedFromElapsed(opts: {
  elapsedSec: number;
  perUnitSec: number;
  alreadyOnCard: number;
  cardQty: number;
}): number {
  const cardQty = Math.max(0, Number(opts.cardQty) || 0);
  const already = Math.min(cardQty, Math.max(0, Number(opts.alreadyOnCard) || 0));
  const stillToMake = Math.max(0, cardQty - already);
  if (stillToMake <= 0 || cardQty <= 0) return already;
  const perUnitSec = Math.max(1, Number(opts.perUnitSec) || 0);
  const remainingPlanSec = perUnitSec * stillToMake;
  const elapsed = Math.max(0, Number(opts.elapsedSec) || 0);
  const clockUnits =
    remainingPlanSec > 0 && elapsed + 0.05 >= remainingPlanSec
      ? stillToMake
      : Math.min(stillToMake, Math.floor(elapsed / perUnitSec));
  return Math.min(cardQty, already + clockUnits);
}

/** Labor/run plan line — shows per-unit routing time and total batch time when qty > 1. */
export function formatRuntimePlanSub(
  elapsedSec: number,
  totalPlanSec: number,
  perUnitPlanMin: number,
  quantity: number,
  opts?: { completed?: boolean }
): string {
  const qty = Math.max(1, Number(quantity) || 1);
  const timing = formatTimerPlanSub(elapsedSec, totalPlanSec, {
    completed: opts?.completed,
    plannedMinutes: Math.round(totalPlanSec / 60),
  });

  if (perUnitPlanMin > 0 && qty > 1) {
    const totalMin = Math.round(totalPlanSec / 60);
    const per =
      perUnitPlanMin % 1 === 0 ? String(perUnitPlanMin) : perUnitPlanMin.toFixed(1);
    return `${per} min/pc (${totalMin} min for ${qty} pcs) · ${timing}`;
  }
  if (perUnitPlanMin > 0) {
    const per =
      perUnitPlanMin % 1 === 0 ? String(perUnitPlanMin) : perUnitPlanMin.toFixed(1);
    return `${per} min/pc · ${timing}`;
  }
  return timing;
}

/** Sub-label for setup/runtime cards — shows planned time and overtime when elapsed exceeds plan. */
export function formatTimerPlanSub(
  elapsedSec: number,
  planSec: number,
  opts?: { completed?: boolean; plannedMinutes?: number; emptyLabel?: string }
): string {
  const completed = opts?.completed ?? false;
  if (planSec <= 0) return opts?.emptyLabel ?? (completed ? "Recorded" : "Elapsed");
  if (completed) {
    const mins = opts?.plannedMinutes ?? Math.round(planSec / 60);
    return `Planned: ${mins} mins`;
  }
  if (elapsedSec > planSec) {
    return `${formatTimer(planSec)} planned (+${formatTimer(elapsedSec - planSec)} over)`;
  }
  return `of ${formatTimer(planSec)} planned`;
}

export type AssignmentStatusSection = "pending" | "in_progress" | "completed" | "other";

/** Setup finished, labor not started — machine can take another job / reorder. */
export function isSetupAwaitingLaborAssignment(
  assignment: Pick<
    ScheduleAssignment,
    | "scheduling_status"
    | "setup_completed"
    | "actual_operation_start_time"
    | "display_status"
    | "setup_time_minutes"
    | "setup_elapsed_seconds"
  >
): boolean {
  const s = String(assignment.scheduling_status || "").toLowerCase();
  if (s !== "setup_ready") return false;
  if (assignment.actual_operation_start_time) return false;
  if (Boolean(assignment.setup_completed)) return true;
  if (String(assignment.display_status || "").toLowerCase() === "setup complete") return true;
  return false;
}

export function isAssignmentQueuePinned(
  assignment: Pick<
    ScheduleAssignment,
    | "scheduling_status"
    | "setup_completed"
    | "actual_operation_start_time"
    | "display_status"
    | "setup_time_minutes"
    | "setup_elapsed_seconds"
  >
): boolean {
  const s = String(assignment.scheduling_status || "").toLowerCase();
  if (s === "running") return true;
  if (s === "setup_ready") return !isSetupAwaitingLaborAssignment(assignment);
  return false;
}

/** Setup-complete (awaiting labor) belongs in Pending — not In Progress. */
function subcontractStatusSection(assignment: ScheduleAssignment): AssignmentStatusSection | null {
  if (!assignment.job?.is_fully_subcontracted) return null;
  const ds = String(assignment.display_status || "").trim();
  if (ds === "Completed") return "completed";
  if (ds === "Cancelled") return "other";
  if (ds === "Subcontract in progress") return "in_progress";
  if (
    ds === "Waiting for PO" ||
    ds === "Awaiting PO approval" ||
    ds === "Pending subcontract PO"
  ) {
    return "pending";
  }
  return null;
}

export function assignmentStatusSection(assignment: ScheduleAssignment | string): AssignmentStatusSection {
  if (typeof assignment !== "string") {
    const sub = subcontractStatusSection(assignment);
    if (sub) return sub;
  }

  if (typeof assignment === "string") {
    const s = String(assignment || "pending").toLowerCase();
    if (["pending", "scheduled", "setup_pending"].includes(s)) return "pending";
    if (["setup_ready", "running", "paused"].includes(s)) return "in_progress";
    if (s === "completed") return "completed";
    return "other";
  }

  const s = String(assignment.scheduling_status || "pending").toLowerCase();
  if (["pending", "scheduled", "setup_pending"].includes(s)) return "pending";
  if (s === "setup_ready" && isSetupAwaitingLaborAssignment(assignment)) return "pending";
  if (["setup_ready", "running", "paused"].includes(s)) return "in_progress";
  if (s === "completed") return "completed";
  return "other";
}

/** Group column jobs with In Progress first, then Pending, then Completed, ordered strictly by queue position. */
export function groupAssignmentsByStatusSection(assignments: ScheduleAssignment[]) {
  const buckets: Record<AssignmentStatusSection, ScheduleAssignment[]> = {
    pending: [],
    in_progress: [],
    completed: [],
    other: [],
  };
  for (const a of sortAssignmentsInColumn(assignments)) {
    buckets[assignmentStatusSection(a)].push(a);
  }

  const sortByQueue = (a: ScheduleAssignment, b: ScheduleAssignment) => {
    const aPos = a.queue_position ?? (a.sequence_order || 999999);
    const bPos = b.queue_position ?? (b.sequence_order || 999999);
    return aPos - bPos;
  };

  buckets.pending.sort(sortByQueue);
  buckets.in_progress.sort(sortByQueue);

  return [
    { key: "in_progress" as const, label: "In Progress", items: buckets.in_progress },
    { key: "pending" as const, label: "Pending", items: buckets.pending },
    { key: "completed" as const, label: "Completed", items: buckets.completed },
    { key: "other" as const, label: "Other", items: buckets.other },
  ].filter((g) => g.items.length > 0);
}

export function formatJobIdDisplay(a: ScheduleAssignment, isFullyCompleted = false): string {
  const parentId = a.parent_job_id ?? a.job_id;
  if (isFullyCompleted) {
    return `Job ${parentId}`;
  }
  return formatAssignmentJobReference({
    parent_job_id: a.parent_job_id,
    job_id: parentId,
    operation_sequence: a.operation_sequence,
    job: a.job,
  });
}

