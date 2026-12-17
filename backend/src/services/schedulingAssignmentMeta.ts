/** Parse assignment.notes JSON (also tolerates plain text). */
export function parseAssignmentNotes(notes: string | null | undefined): Record<string, unknown> {
  if (!notes?.trim()) return {};
  try {
    const parsed = JSON.parse(notes);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return { _plain: notes };
  }
}

/**
 * A later segment is waiting (pending) but setup was already finished on this
 * card — typical after a partial switch. Play should start labor, not setup.
 */
export function priorSegmentSetupIsComplete(
  notes: string | null | undefined,
  schedulingStatus?: string | null,
  isSetupBroken?: boolean | null
): boolean {
  if (isSetupBroken) return false;
  const status = String(schedulingStatus || "").toLowerCase();
  if (!["pending", "scheduled", "setup_pending", "paused"].includes(status)) return false;
  const meta = parseAssignmentNotes(notes);
  if (meta._setupCompletedAt || meta._setupCompleted || meta._setupCompletedByUserId) return true;
  // After a partial switch the card is paused with timers reset but setup must not repeat.
  if (status === "paused" && meta._segmentSwitchedAt) {
    if (Number(meta._historicSetupSeconds ?? 0) > 0) return true;
    if (Number(meta._historicLaborSeconds ?? 0) > 0) return true;
  }
  return false;
}

/**
 * True once setup or labor has actually started on this assignment (not merely carried metadata).
 * Used to decide whether a later switch can fold qty into this card or must create a new card.
 */
export function cardHasStartedSetupOrLaborOnThisOperation(assignment: {
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  actualSetupStartTime?: Date | string | null;
  isSetupBroken?: boolean;
  notes?: string | null;
}): boolean {
  if (assignment.isSetupBroken) return false;
  const status = String(assignment.schedulingStatus || "").toLowerCase();
  if (status === "running") return true;
  if (assignment.actualOperationStartTime) return true;
  if ((assignment as { actualSetupStartTime?: Date | string | null }).actualSetupStartTime) return true;
  const sessionLabor = sumCompletedSessionSeconds(assignment.notes, "labor");
  if (sessionLabor > 0) return true;
  if (status === "setup_ready" || status === "paused") {
    if (sumCompletedSessionSeconds(assignment.notes, "setup") > 0) return true;
  }
  return false;
}

/** Setup on this assignment is finished (labor may start or resume without re-setup). */
export function isSetupCompleteOnAssignment(assignment: {
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  actualSetupEndTime?: Date | string | null;
  isSetupBroken?: boolean | null;
  notes?: string | null;
}): boolean {
  if ((assignment as { isSetupBroken?: boolean | null }).isSetupBroken) return false;
  if (assignment.actualOperationStartTime) return true;
  if ((assignment as { actualSetupEndTime?: Date | string | null }).actualSetupEndTime) return true;
  const meta = parseAssignmentNotes(assignment.notes);
  if (meta._setupCompletedAt || meta._setupCompleted || meta._setupCompletedByUserId != null) {
    return true;
  }
  if (
    priorSegmentSetupIsComplete(
      assignment.notes,
      assignment.schedulingStatus,
      (assignment as { isSetupBroken?: boolean | null }).isSetupBroken
    )
  ) {
    return true;
  }
  return false;
}

/** Setup finished but labor/runtime has not started yet. */
export function isSetupAwaitingLabor(assignment: {
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  actualSetupEndTime?: Date | string | null;
  notes?: string | null;
  setupTimeMinutes?: number | null;
}): boolean {
  const status = String(assignment.schedulingStatus || "").toLowerCase();
  if (!["setup_ready", "paused"].includes(status)) return false;
  if ((assignment as { isSetupBroken?: boolean }).isSetupBroken) return false;
  if (assignment.actualOperationStartTime) return false;
  return isSetupCompleteOnAssignment(assignment);
}

/** True when setup is done, First-Off is satisfied, and eligible operators may start labor. */
export function isAwaitingLaborStart(assignment: {
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  firstOffRequired?: boolean | null;
  firstOffStatus?: string | null;
  notes?: string | null;
  setupTimeMinutes?: number | null;
}): boolean {
  if (assignment.actualOperationStartTime) return false;

  const status = String(assignment.schedulingStatus || "").toLowerCase();
  if (!["paused", "setup_ready"].includes(status)) return false;

  const setupDone = isSetupCompleteOnAssignment(assignment);

  if (!setupDone) return false;

  if (assignment.firstOffRequired && assignment.firstOffStatus !== "approved") {
    return false;
  }

  return true;
}

/** Labor runtime has started (running or paused mid-run). */
export function isInActiveLaborPhase(assignment: {
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
}): boolean {
  if (!assignment.actualOperationStartTime) return false;
  const status = String(assignment.schedulingStatus || "").toLowerCase();
  return status === "running" || status === "paused";
}

/** User who owns setup on this assignment (survives labor / break by other machinists). */
export function resolveSetupResponsibleUserId(assignment: {
  responsibleUserId?: number | null;
  notes?: string | null;
}): number | null {
  const meta = parseAssignmentNotes(assignment.notes);
  const fromMeta = meta._setupResponsibleUserId ?? meta._setupCompletedByUserId;
  if (fromMeta != null && Number(fromMeta) > 0) return Number(fromMeta);
  if (assignment.responsibleUserId != null) return assignment.responsibleUserId;
  const sessions = getTimeSessionsFromNotes(assignment.notes).filter(
    (s) => s.phase === "setup" && s.status === "completed" && s.operatorId != null
  );
  if (sessions.length > 0) return Number(sessions[0].operatorId);
  return null;
}

/** True when Operator would show Unassigned (no current responsible or active operator). */
export function isAssignmentOperatorUnclaimed(assignment: {
  responsibleUserId?: number | null;
  notes?: string | null;
}): boolean {
  if (assignment.responsibleUserId != null) return false;
  if (getActiveOperatorFromNotes(assignment.notes).id != null) return false;
  return true;
}

export function getAssignedOperationQuantity(assignment: {
  assignedQuantity?: number | null;
  job?: { ordered_qty?: number | null } | null;
}): number {
  return Math.max(1, Number(assignment.assignedQuantity || assignment.job?.ordered_qty || 1));
}

/**
 * This card shares an operation job with another batch (a switched part, or the
 * remainder left after units were peeled onto a part). Job produced_qty includes
 * those other units and must not pre-fill this card.
 */
export function assignmentProducedIsCardLocal(assignment: {
  productionPartId?: number | null;
  notes?: string | null;
}): boolean {
  if (assignment.productionPartId != null) return true;
  const meta = parseAssignmentNotes(assignment.notes);
  if (meta._switchedPart || meta._productionPartTag || meta._remainingAfterPartialSwitch) return true;
  if (
    Number(meta._switchedOutQty ?? 0) > 0 &&
    (meta._brokenAt || meta._segmentSwitchedAt)
  ) {
    return true;
  }
  return Number(meta._switchedOutToPartQty ?? 0) > 0;
}

function applyFoRunPieceSetupCreditBaselineFloor(
  assignment: {
    assignedQuantity?: number | null;
    productionPartId?: number | null;
    firstOffRequired?: boolean | null;
    firstOffStatus?: string | null;
    schedulingStatus?: string | null;
    actualOperationStartTime?: Date | string | null;
    isSetupBroken?: boolean | null;
    notes?: string | null;
    machine?: { category?: string | null } | null;
    job?: {
      ordered_qty?: number | null;
      first_off_required?: boolean | null;
      is_fully_subcontracted?: boolean | null;
    } | null;
  },
  assigned: number,
  baseline: number
): number {
  if (assignment.productionPartId != null || assignmentProducedIsCardLocal(assignment)) {
    return baseline;
  }
  const { isFoRunPieceRuleEnabled } = require("../config/foRunPieceRule") as typeof import("../config/foRunPieceRule");
  if (!isFoRunPieceRuleEnabled()) return baseline;
  if (assignment.job?.is_fully_subcontracted) return baseline;

  const {
    isProcessWorkcenter,
    readSetupPieceCredited,
    isZeroRunShopFloorAssignment,
  } = require("./operationTimePlan") as typeof import("./operationTimePlan");
  if (isProcessWorkcenter((assignment as any).machine)) return baseline;
  const foRequired = Boolean(assignment.firstOffRequired || assignment.job?.first_off_required);
  const foStatus = String(assignment.firstOffStatus ?? "").toLowerCase();

  const setupCredited =
    readSetupPieceCredited(assignment.notes) ||
    (foRequired && foStatus === "approved") ||
    (!foRequired && isSetupCompleteOnAssignment(assignment));

  if (!setupCredited) return baseline;

  // Qty=1 (zero planned run): do not treat the setup piece as produced until labor starts.
  if (isZeroRunShopFloorAssignment(assignment) && !laborStartedForSetupCreditSwitch(assignment)) {
    return baseline;
  }

  return Math.min(assigned, Math.max(baseline, 1));
}

/** Good units already finished (incl. qty logged at break before restart). */
export function getBaselineProducedQty(assignment: {
  assignedQuantity?: number | null;
  productionPartId?: number | null;
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  firstOffRequired?: boolean | null;
  firstOffStatus?: string | null;
  isSetupBroken?: boolean | null;
  job?: {
    ordered_qty?: number | null;
    produced_qty?: number | null;
    is_fully_subcontracted?: boolean | null;
    first_off_required?: boolean | null;
  } | null;
  notes?: string | null;
}): number {
  const assigned = getAssignedOperationQuantity(assignment);
  const meta = parseAssignmentNotes(assignment.notes);
  const fromBreak = Math.max(0, Number(meta._breakProducedQty ?? 0) || 0);
  // Units moved to the next op are no longer "produced remaining" on this card.
  const switchedOut = Math.max(0, Number(meta._switchedOutQty ?? 0) || 0);
  let baseline: number;
  if (assignment.productionPartId != null) {
    // Switched batch: _breakProducedQty is only what's finished on the qty still on this card.
    // _switchedOutQty is how many were forwarded — not subtracted again here.
    baseline = Math.min(assigned, fromBreak);
  } else if (assignmentProducedIsCardLocal(assignment)) {
    baseline = Math.min(assigned, Math.max(0, fromBreak - switchedOut));
  } else {
    const fromJob = Number(assignment.job?.produced_qty ?? 0);
    baseline = Math.min(assigned, Math.max(0, Math.max(fromJob, fromBreak) - switchedOut));
  }
  return applyFoRunPieceSetupCreditBaselineFloor(assignment, assigned, baseline);
}

/**
 * Labor has started for purposes of counting the setup/FO credit as switchable production.
 */
export function laborStartedForSetupCreditSwitch(assignment: {
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  notes?: string | null;
}): boolean {
  const status = String(assignment.schedulingStatus || "").toLowerCase();
  if (status === "running" || status === "paused" || status === "completed") return true;
  if (assignment.actualOperationStartTime) return true;
  if (sumCompletedSessionSeconds(assignment.notes, "labor") > 0) return true;
  return false;
}

/**
 * Part-switch baseline: hide the setup/FO credit until labor has started so early switch
 * cannot peel the setup piece (4a decision).
 */
export function getBaselineProducedQtyForPartSwitch(assignment: {
  assignedQuantity?: number | null;
  productionPartId?: number | null;
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  job?: {
    ordered_qty?: number | null;
    produced_qty?: number | null;
    is_fully_subcontracted?: boolean | null;
  } | null;
  notes?: string | null;
}): number {
  const baseline = getBaselineProducedQty(assignment);
  // Switched / card-local cards never share the op-job setup credit rule.
  if (assignment.productionPartId != null || assignmentProducedIsCardLocal(assignment)) {
    return baseline;
  }
  const { isFoRunPieceRuleEnabled } = require("../config/foRunPieceRule") as typeof import("../config/foRunPieceRule");
  const { isProcessWorkcenter, readSetupPieceCredited } = require("./operationTimePlan") as typeof import("./operationTimePlan");
  if (!isFoRunPieceRuleEnabled()) return baseline;
  if (assignment.job?.is_fully_subcontracted) return baseline;
  if (isProcessWorkcenter((assignment as any).machine)) return baseline;
  if (!readSetupPieceCredited(assignment.notes)) return baseline;
  if (laborStartedForSetupCreditSwitch(assignment)) return baseline;
  return Math.max(0, baseline - 1);
}

/** Live total produced = baseline before this run + units implied by current labor segment time. */
export function estimateProducedFromRuntimeElapsed(
  assignment: {
    assignedQuantity?: number | null;
    productionPartId?: number | null;
    estimatedRuntimeMinutes?: number | null;
    firstOffRequired?: boolean | null;
    firstOffStatus?: string | null;
    schedulingStatus?: string | null;
    actualOperationStartTime?: Date | string | null;
    job?: {
      ordered_qty?: number | null;
      produced_qty?: number | null;
      is_fully_subcontracted?: boolean | null;
    } | null;
    notes?: string | null;
  },
  runtimeElapsedSeconds: number,
  opts?: { baseline?: number }
): number {
  const assigned = getAssignedOperationQuantity(assignment);
  const baseline = opts?.baseline ?? getBaselineProducedQty(assignment);
  const remaining = Math.max(0, assigned - baseline);
  if (remaining <= 0) return baseline;
  const runtimeMin = Number(assignment.estimatedRuntimeMinutes ?? 0);
  if (runtimeMin <= 0) return baseline;

  const { foRuleLaborRuntimePlan } = require("./operationTimePlan") as typeof import("./operationTimePlan");
  const foPlan = foRuleLaborRuntimePlan({
    estimatedRuntimeMinutes: assignment.estimatedRuntimeMinutes,
    assignedQuantity: assignment.assignedQuantity,
    firstOffRequired: assignment.firstOffRequired,
    firstOffStatus: assignment.firstOffStatus,
    notes: assignment.notes,
    job: assignment.job,
    baselineProduced: baseline,
  });

  const secPerUnit =
    foPlan != null && foPlan.runPieces > 0
      ? (runtimeMin * 60) /
        Math.max(
          1,
          foPlan.remainingRunPieces > 0 ? foPlan.remainingRunPieces : foPlan.runPieces
        )
      : (runtimeMin * 60) / assigned;
  if (secPerUnit <= 0) return baseline;
  const elapsed = Math.max(0, runtimeElapsedSeconds);
  const segmentPlanSec = secPerUnit * remaining;
  // Reaching the planned runtime finishes every unit still on this card.
  // Plain floor() is one short when per-unit seconds do not divide the plan evenly.
  const unitsThisSegment =
    elapsed + 1e-4 >= segmentPlanSec
      ? remaining
      : Math.min(remaining, Math.floor(elapsed / secPerUnit));
  return Math.min(assigned, baseline + unitsThisSegment);
}

/** Progress percent → whole units, counting the last unit once the plan is finished. */
export function unitsFromProgressPercent(progressPercent: number, quantity: number): number {
  const qty = Math.max(0, Number(quantity) || 0);
  if (qty <= 0) return 0;
  const progress = Math.max(0, Number(progressPercent) || 0);
  if (progress >= 100) return Math.floor(qty);
  const scaled = (progress / 100) * qty;
  if (scaled >= qty - 0.001) return Math.floor(qty);
  return Math.floor(scaled);
}

/**
 * Op-job produced total after this card finishes.
 * Switched-out units stay in the total so the remaining card is not left one short.
 */
export function creditProducedQtyForCompletedCard(opts: {
  currentProduced: number;
  assignedQuantity: number;
  notes?: string | null;
  orderedQty?: number | null;
}): number {
  const assigned = Math.max(0, Math.floor(Number(opts.assignedQuantity) || 0));
  const switchedOut = Math.max(
    0,
    Math.floor(Number(parseAssignmentNotes(opts.notes)._switchedOutQty ?? 0) || 0)
  );
  const current = Math.max(0, Number(opts.currentProduced) || 0);
  const meta = parseAssignmentNotes(opts.notes);
  const isSwitchedBatchCard = Boolean(meta._switchedPart || meta._productionPartTag);
  const next = isSwitchedBatchCard
    ? current + assigned
    : Math.max(current + assigned, switchedOut + assigned);
  const ordered = Number(opts.orderedQty ?? 0);
  if (ordered > 0) return Math.min(ordered, next);
  return next;
}

/** User appears in session log or is the recorded active operator. */
export function userIsInvolvedInAssignment(
  userId: number,
  notes: string | null | undefined
): boolean {
  const active = getActiveOperatorFromNotes(notes);
  if (active.id != null && active.id === userId) return true;
  const sessions = getTimeSessionsFromNotes(notes);
  return sessions.some((s) => s.operatorId != null && Number(s.operatorId) === userId);
}

/** Shop-floor job is open for labor (awaiting start or actively running). */
export function isLaborPhaseOpenForShopFloor(assignment: {
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  firstOffRequired?: boolean | null;
  firstOffStatus?: string | null;
  notes?: string | null;
  setupTimeMinutes?: number | null;
}): boolean {
  return isAwaitingLaborStart(assignment) || isInActiveLaborPhase(assignment);
}

/**
 * True when this assignment holds the machine — setup actively in progress, labor running,
 * or paused mid-setup / mid-run. Setup complete awaiting labor does NOT hold the machine
 * (queue order decides who starts next; avoids deadlock when multiple ops finished setup).
 */
export function isMachineOccupyingAssignment(assignment: {
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  actualSetupEndTime?: Date | string | null;
  notes?: string | null;
  setupTimeMinutes?: number | null;
  isSetupBroken?: boolean | null;
}): boolean {
  if (assignment.isSetupBroken) return false;
  const status = String(assignment.schedulingStatus || "").toLowerCase();
  if (status === "running") return true;
  if (status === "setup_ready") {
    if (isSetupAwaitingLabor(assignment)) return false;
    return true;
  }
  if (status === "paused") {
    if (assignment.actualOperationStartTime) return true;
    if (isSetupAwaitingLabor(assignment)) return false;
    return true;
  }
  return false;
}

export function displayStatusForAssignment(assignment: {
  schedulingStatus?: string | null;
  actualOperationStartTime?: Date | string | null;
  notes?: string | null;
  isSetupBroken?: boolean | null;
}): string {
  const status = String(assignment.schedulingStatus || "").toLowerCase();
  if (assignment.isSetupBroken && status === "pending") return "Broken (Pending)";
  if (assignment.isSetupBroken) return "Broken";
  if (status === "setup_ready") {
    return isSetupAwaitingLabor(assignment) ? "Setup Complete" : "Setup Running";
  }
  if (status === "running") return "Runtime Running";
  if (status === "paused") return "Paused";
  if (status === "completed") return "Completed";
  if (status === "cancelled") return "Cancelled";
  return "Pending";
}

export function getActiveOperatorFromNotes(notes: string | null | undefined): {
  id: number | null;
  name: string | null;
  startedAt: string | null;
  avatarUrl: string | null;
  avatarPresetId: string | null;
} {
  const meta = parseAssignmentNotes(notes);
  const op = meta._activeOperator as Record<string, unknown> | undefined;
  if (!op) {
    return { id: null, name: null, startedAt: null, avatarUrl: null, avatarPresetId: null };
  }
  return {
    id: op.userId != null ? Number(op.userId) : null,
    name: op.name != null ? String(op.name) : null,
    startedAt: op.startedAt != null ? String(op.startedAt) : null,
    avatarUrl: op.avatarUrl != null ? String(op.avatarUrl) : null,
    avatarPresetId: op.avatarPresetId != null ? String(op.avatarPresetId) : null,
  };
}

export function getLatestCommentFromNotes(notes: string | null | undefined): string | null {
  const meta = parseAssignmentNotes(notes);
  const c = meta._latestComment;
  return c != null && String(c).trim() ? String(c).trim() : null;
}

export function mergeAssignmentNotes(
  notes: string | null | undefined,
  patch: Record<string, unknown>
): string {
  const meta = parseAssignmentNotes(notes);
  return JSON.stringify({ ...meta, ...patch });
}

export function originalStatusLabel(status: string): string {
  const key = String(status || "pending").toLowerCase();
  if (key === "pending" || key === "scheduled" || key === "setup_pending") return "Pending";
  if (key === "setup_ready") return "Setup";
  if (key === "running") return "Running";
  if (key === "paused") return "Paused";
  if (key === "completed") return "Completed";
  if (key === "cancelled") return "Cancelled";
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export type TimeSessionEntry = {
  id: string;
  phase: "setup" | "labor";
  startedAt: string;
  endedAt?: string | null;
  durationSeconds?: number | null;
  operatorName?: string | null;
  operatorId?: number | null;
  status: "active" | "paused" | "completed";
};

export function getTimeSessionsFromNotes(notes: string | null | undefined): TimeSessionEntry[] {
  const meta = parseAssignmentNotes(notes);
  return Array.isArray(meta._timeSessionsLog) ? (meta._timeSessionsLog as TimeSessionEntry[]) : [];
}

export function recordSessionStart(
  notes: string | null | undefined,
  phase: "setup" | "labor",
  operatorName?: string | null,
  operatorId?: number | null,
  now: Date = new Date()
): string {
  const meta = parseAssignmentNotes(notes);
  const history = Array.isArray(meta._timeSessionsLog) ? [...(meta._timeSessionsLog as TimeSessionEntry[])] : [];

  const openSessionIndex = history.findIndex((s) => s.status === "active");
  if (openSessionIndex >= 0) {
    const prev = { ...history[openSessionIndex] };
    prev.endedAt = now.toISOString();
    prev.status = "paused";
    if (prev.startedAt) {
      prev.durationSeconds = Math.max(
        0,
        Math.floor((now.getTime() - new Date(prev.startedAt).getTime()) / 1000)
      );
    }
    history[openSessionIndex] = prev;
  }

  const newSession: TimeSessionEntry = {
    id: `sess_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    phase,
    startedAt: now.toISOString(),
    operatorName: operatorName || null,
    operatorId: operatorId || null,
    status: "active",
  };
  history.push(newSession);

  return mergeAssignmentNotes(notes, { _timeSessionsLog: history });
}

export function recordSessionStop(
  notes: string | null | undefined,
  finalStatus: "paused" | "completed" = "paused",
  now: Date = new Date()
): string {
  const meta = parseAssignmentNotes(notes);
  const history = Array.isArray(meta._timeSessionsLog) ? [...(meta._timeSessionsLog as TimeSessionEntry[])] : [];

  const openSessionIndex = history.findIndex((s) => s.status === "active");
  if (openSessionIndex >= 0) {
    const prev = { ...history[openSessionIndex] };
    prev.endedAt = now.toISOString();
    prev.status = finalStatus;
    if (prev.startedAt) {
      prev.durationSeconds = Math.max(
        0,
        Math.floor((now.getTime() - new Date(prev.startedAt).getTime()) / 1000)
      );
    }
    history[openSessionIndex] = prev;
  }

  return mergeAssignmentNotes(notes, { _timeSessionsLog: history });
}

/** Close active or paused sessions when breaking an operation (timer must stop). */
export function finalizeSessionsOnBreak(
  notes: string | null | undefined,
  now: Date = new Date()
): string {
  const meta = parseAssignmentNotes(notes);
  const history = Array.isArray(meta._timeSessionsLog) ? [...(meta._timeSessionsLog as TimeSessionEntry[])] : [];

  for (let i = history.length - 1; i >= 0; i--) {
    const s = history[i];
    if (s.status === "completed") continue;
    if (s.status !== "active" && s.status !== "paused") continue;
    const prev = { ...s };
    const endAt = prev.endedAt ? new Date(prev.endedAt) : now;
    prev.endedAt = endAt.toISOString();
    prev.status = "completed";
    if (prev.startedAt) {
      prev.durationSeconds = Math.max(
        0,
        Math.floor((endAt.getTime() - new Date(prev.startedAt).getTime()) / 1000)
      );
    }
    history[i] = prev;
    break;
  }

  return mergeAssignmentNotes(notes, { _timeSessionsLog: history });
}

export function sumCompletedSessionSeconds(
  notes: string | null | undefined,
  phase: "setup" | "labor"
): number {
  return getTimeSessionsFromNotes(notes)
    .filter((s) => s.phase === phase && s.status === "completed")
    .reduce((acc, s) => acc + (Number(s.durationSeconds) || 0), 0);
}

/** Completed + paused sessions (used to recover PRIOR after older partial switches). */
export function sumClosedSessionSeconds(
  notes: string | null | undefined,
  phase: "setup" | "labor"
): number {
  return getTimeSessionsFromNotes(notes)
    .filter((s) => s.phase === phase && (s.status === "completed" || s.status === "paused"))
    .reduce((acc, s) => acc + (Number(s.durationSeconds) || 0), 0);
}

export interface AssignmentMachineIssue {
  id: string;
  title: string;
  severity: "warning" | "critical" | "quality";
  description: string;
  reportedByUserId: number | null;
  reportedByName: string | null;
  reportedAt: string;
  status: "open" | "resolved";
  /** True only when Machine Down was reported with Halt Operation. */
  operationHalted?: boolean;
  resolvedByUserId?: number | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  resolutionNotes?: string | null;
}

/** Open machine issues that should show Halted (red) — Machine Down + halt only. */
export function isHaltingMachineIssue(issue: AssignmentMachineIssue | null | undefined): boolean {
  if (!issue || issue.status !== "open") return false;
  return issue.severity === "critical" && Boolean(issue.operationHalted);
}

export function hasHaltingMachineIssue(
  issues: AssignmentMachineIssue[] | null | undefined,
  primary?: AssignmentMachineIssue | null
): boolean {
  if (isHaltingMachineIssue(primary)) return true;
  if (!Array.isArray(issues)) return false;
  return issues.some((i) => isHaltingMachineIssue(i));
}

export function getActiveMachineIssueFromNotes(notes: string | null | undefined): AssignmentMachineIssue | null {
  const meta = parseAssignmentNotes(notes);
  const issue = meta._activeMachineIssue as AssignmentMachineIssue | undefined;
  if (!issue || issue.status !== "open") return null;
  return issue;
}

export function getActiveMachineIssuesFromNotes(notes: string | null | undefined): AssignmentMachineIssue[] {
  const meta = parseAssignmentNotes(notes);
  const issues = Array.isArray(meta._activeMachineIssues) ? meta._activeMachineIssues : (meta._activeMachineIssue ? [meta._activeMachineIssue] : []);
  return issues.filter((i: any) => i && i.status === "open");
}

export function getMachineIssueHistoryFromNotes(notes: string | null | undefined): AssignmentMachineIssue[] {
  const meta = parseAssignmentNotes(notes);
  const list = meta._machineIssuesHistory;
  return Array.isArray(list) ? (list as AssignmentMachineIssue[]) : [];
}

export interface ToolBreakageInfo {
  id?: string;
  isBlocked?: boolean;
  hasAlert?: boolean;
  toolItemId?: number | null;
  toolName: string;
  brokenQuantity: number;
  reason?: string | null;
  reportedByUserId: number | null;
  reportedByName: string | null;
  reportedAt: string;
  continuedRunning?: boolean;
  isOutOfStock?: boolean;
  resolvedByUserId?: number | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  resolutionNotes?: string | null;
}

export function getActiveToolBreakageBlock(notes: string | null | undefined): ToolBreakageInfo | null {
  const meta = parseAssignmentNotes(notes);
  const block = meta._toolBreakageBlock as ToolBreakageInfo | undefined;
  if (block) {
    if (
      block.isBlocked ||
      block.reason === "material_shortage" ||
      (block as any).status === "active"
    ) {
      return { ...block, isBlocked: true };
    }
  }
  const alert = meta._toolBreakageAlert as ToolBreakageInfo | undefined;
  if (alert && alert.hasAlert && alert.continuedRunning === false) {
    return { ...alert, isBlocked: true };
  }
  return null;
}

export function getActiveToolBreakageBlocks(notes: string | null | undefined): ToolBreakageInfo[] {
  const meta = parseAssignmentNotes(notes);
  const blocks = Array.isArray(meta._toolBreakageBlocks) ? meta._toolBreakageBlocks : (meta._toolBreakageBlock ? [meta._toolBreakageBlock] : []);
  return blocks.filter((b: any) => b && b.isBlocked);
}

export function getActiveToolBreakageAlert(notes: string | null | undefined): ToolBreakageInfo | null {
  const meta = parseAssignmentNotes(notes);
  const alert = meta._toolBreakageAlert as ToolBreakageInfo | undefined;
  if (!alert || !alert.hasAlert) return null;
  if (alert.continuedRunning) return alert;
  return null;
}

export function getToolBreakageHistoryFromNotes(notes: string | null | undefined): ToolBreakageInfo[] {
  const meta = parseAssignmentNotes(notes);
  const list = meta._toolBreakageHistory;
  return Array.isArray(list) ? (list as ToolBreakageInfo[]) : [];
}

export interface ToolBreakageResolutionRequest {
  id: string;
  toolItemId?: number | null;
  toolName: string;
  requestedByUserId: number | null;
  requestedByName: string | null;
  requestedAt: string;
  resolutionNotes?: string | null;
  status: "pending_admin_approval" | "approved" | "rejected";
}

export function getPendingToolResolutionRequestFromNotes(notes: string | null | undefined): ToolBreakageResolutionRequest | null {
  const meta = parseAssignmentNotes(notes);
  const req = meta._pendingToolResolutionRequest as ToolBreakageResolutionRequest | undefined;
  if (!req || req.status !== "pending_admin_approval") return null;
  return req;
}

