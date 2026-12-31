import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { resolveAssignmentFirstOff } from "./assignmentFirstOffResolver";
import { isFoRunPieceRuleEnabled } from "../config/foRunPieceRule";
import {
  isProcessWorkcenter,
  readSetupPieceCredited,
  markNotesSetupPieceCredited,
  SETUP_PIECE_CREDITED_KEY,
} from "./operationTimePlan";
import {
  finalizeSessionsOnBreak,
  getTimeSessionsFromNotes,
  isSetupCompleteOnAssignment,
  mergeAssignmentNotes,
  parseAssignmentNotes,
} from "./schedulingAssignmentMeta";

function isRuleEligible(
  job: SalesOrderItemJob | null | undefined,
  assignment?: { machine?: { category?: string | null } | null } | null
): boolean {
  return (
    isFoRunPieceRuleEnabled() &&
    !Boolean(job?.is_fully_subcontracted)
  );
}

export function clearSetupPieceCreditMarker(notes: string | null | undefined): string {
  const meta = parseAssignmentNotes(notes);
  delete meta[SETUP_PIECE_CREDITED_KEY];
  delete meta._foPieceCredited;
  delete meta._setupPieceCreditedAt;
  return JSON.stringify(meta);
}

/** Planned setup minutes on card (setup × attempts) when FO_RUN_PIECE_RULE is ON. */
export function plannedSetupMinutesTotal(assignment: {
  setupTimeMinutes?: number | null;
  setupAttemptCount?: number | null;
}): number {
  const per = Math.max(0, Number(assignment.setupTimeMinutes || 0));
  const attemptsRaw = Number(assignment.setupAttemptCount);
  const attempts =
    Number.isFinite(attemptsRaw) && attemptsRaw >= 1 ? Math.floor(attemptsRaw) : 1;
  if (!isFoRunPieceRuleEnabled()) return per;
  return per * attempts;
}

/**
 * Credit exactly one good piece to the operation job (idempotent via `_setupPieceCredited`).
 */
/** Persist missing setup/FO piece credit when rule is ON and the op has earned it. */
export async function healSetupPieceCreditIfDue(
  assignment: JobScheduleAssignment,
  job: SalesOrderItemJob
): Promise<boolean> {
  if (!isRuleEligible(job, assignment)) return false;
  if (readSetupPieceCredited(assignment.notes)) return false;

  const fo = resolveAssignmentFirstOff({
    firstOffRequired: assignment.firstOffRequired,
    firstOffDurationMinutes: assignment.firstOffDurationMinutes,
    firstOffCost: assignment.firstOffCost,
    firstOffStatus: assignment.firstOffStatus,
    schedulingStatus: assignment.schedulingStatus,
    job,
  });
  const earned =
    (fo.required && String(assignment.firstOffStatus || "").toLowerCase() === "approved") ||
    (!fo.required && isSetupCompleteOnAssignment(assignment));
  if (!earned) return false;

  // Qty=1 / zero planned run: wait until labor/runtime has started so setup alone
  // does not mark the only unit as produced.
  const { isZeroRunShopFloorAssignment } = require("./operationTimePlan") as typeof import("./operationTimePlan");
  const { laborStartedForSetupCreditSwitch } = require("./schedulingAssignmentMeta") as typeof import("./schedulingAssignmentMeta");
  if (isZeroRunShopFloorAssignment(assignment) && !laborStartedForSetupCreditSwitch(assignment)) {
    return false;
  }

  return applySetupPieceCreditOnce(assignment, job);
}

export function applySetupPieceCreditOnce(
  assignment: JobScheduleAssignment,
  job: SalesOrderItemJob
): boolean {
  if (!isRuleEligible(job, assignment)) return false;
  if (readSetupPieceCredited(assignment.notes)) return false;

  const ordered = Math.max(
    0,
    Number(job.ordered_qty || assignment.assignedQuantity || 0)
  );
  const prior = Math.max(0, Number(job.produced_qty || 0));
  job.produced_qty = ordered > 0 ? Math.min(ordered, prior + 1) : prior + 1;
  assignment.notes = markNotesSetupPieceCredited(assignment.notes);
  return true;
}

export function reverseSetupPieceCreditIfPresent(
  assignment: JobScheduleAssignment,
  job: SalesOrderItemJob
): boolean {
  if (!readSetupPieceCredited(assignment.notes)) return false;
  const prior = Math.max(0, Number(job.produced_qty || 0));
  job.produced_qty = Math.max(0, prior - 1);
  assignment.notes = clearSetupPieceCreditMarker(assignment.notes);
  return true;
}

function clearLiveSetupAndLaborMarkers(notes: string | null | undefined): string {
  const meta = parseAssignmentNotes(notes);
  delete meta._setupCompletedAt;
  delete meta._setupCompleted;
  // Also a "setup done" signal (priorSegmentSetupIsComplete / isSetupCompleteOnAssignment):
  // left in place, the reworked card could never restart setup after a First-Off reject.
  delete meta._setupCompletedByUserId;
  delete meta._setupElapsedSeconds;
  delete meta._setupActualMinutesEntered;
  delete meta._pausedMsAtRuntimeStart;
  delete meta._runtimeActualSeconds;
  delete meta._activeOperator;
  delete meta.activeOperatorId;
  delete meta._pause;
  return JSON.stringify(meta);
}

/**
 * FO reject → setup rework (flag ON, FO required only). Flag OFF is a no-op here — callers keep legacy path.
 */
export function applyFoRejectedRework(
  assignment: JobScheduleAssignment,
  job: SalesOrderItemJob
): boolean {
  if (!isFoRunPieceRuleEnabled()) return false;

  const fo = resolveAssignmentFirstOff({
    firstOffRequired: assignment.firstOffRequired,
    firstOffDurationMinutes: assignment.firstOffDurationMinutes,
    firstOffCost: assignment.firstOffCost,
    firstOffStatus: assignment.firstOffStatus,
    schedulingStatus: assignment.schedulingStatus,
    job,
  });
  if (!fo.required) return false;

  const nextFoAttempt = Math.max(0, Number(assignment.foAttemptCount || 0)) + 1;

  let notes = finalizeSessionsOnBreak(assignment.notes ?? null);
  const sessions = getTimeSessionsFromNotes(notes);
  const archiveKey = `fo_rejected_attempt_${nextFoAttempt}`;
  const priorMeta = parseAssignmentNotes(notes);
  notes = mergeAssignmentNotes(notes, {
    [archiveKey]: sessions,
    _foRejectedReworkAt: new Date().toISOString(),
    // Kept so the reject notification still reaches the operator who ran setup.
    _foRejectedSetupByUserId: priorMeta._setupCompletedByUserId ?? null,
    _timeSessionsLog: [],
  });

  assignment.notes = notes;
  reverseSetupPieceCreditIfPresent(assignment, job);
  notes = assignment.notes;
  notes = clearLiveSetupAndLaborMarkers(notes);

  assignment.setupAttemptCount = Math.max(1, Number(assignment.setupAttemptCount || 1)) + 1;
  assignment.foAttemptCount = nextFoAttempt;
  assignment.schedulingStatus = "setup_pending";
  assignment.firstOffStatus = "pending";
  assignment.firstOffApprovedByUserId = null;
  assignment.firstOffApprovedByName = null;
  assignment.firstOffApprovedAt = null;
  assignment.firstOffRejectedByUserId = null;
  assignment.firstOffRejectedByName = null;
  assignment.firstOffRejectedAt = null;

  assignment.actualSetupStartTime = null;
  assignment.actualOperationStartTime = null;
  assignment.actualEndTime = null;
  assignment.actualRuntimeMinutes = null;
  assignment.actualStartTime = null;
  assignment.startedAt = null;

  assignment.notes = notes;
  return true;
}