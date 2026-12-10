import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { User } from "../entity/User";
import {
  creditProducedQtyForCompletedCard,
  parseAssignmentNotes,
  recordSessionStop,
} from "./schedulingAssignmentMeta";
import {
  applyResolvedFirstOffToAssignment,
  resolveAssignmentFirstOff,
} from "./assignmentFirstOffResolver";
import { notifyUser } from "./teamOpsService";
import { JobStatusNotificationService } from "./jobStatusNotificationService";
import { rollupProductionJobLaborCostForAssignment } from "./jobLaborCostService";
import { JobStatusSyncService } from "./jobStatusSyncService";
import { JobCompletionService } from "./jobCompletionService";
import { SalesOrderStatusSyncService } from "./salesOrderStatusSyncService";
import { normalizeWholeSeconds } from "../utils/timeInputUtils";

export type StoredTimeAppeal = {
  id: string;
  phase: "Setup" | "Labor";
  plannedSeconds: number;
  clockSeconds: number;
  requestedSeconds: number;
  note: string;
  status: "pending" | "approved" | "rejected";
  requestedByUserId: number | null;
  requestedAt: string;
  reviewedByUserId?: number | null;
  reviewedAt?: string | null;
  heldLaborCompletion?: Record<string, unknown> | null;
  priorRuntimeSeconds?: number;
};

const APPROVAL_TOLERANCE_SEC = 30;

export function timeDiffNeedsManagerApproval(actualSeconds: number, plannedMinutes: number | null | undefined): boolean {
  const planned = Math.max(0, Number(plannedMinutes || 0));
  if (planned <= 0) return false;
  const plannedSec = planned * 60;
  return Math.abs(normalizeWholeSeconds(actualSeconds) - plannedSec) > APPROVAL_TOLERANCE_SEC;
}

export function getTimeAppealsFromNotes(notes: string | null | undefined): StoredTimeAppeal[] {
  const meta = parseAssignmentNotes(notes);
  const list = (meta as any)._timeAppeals;
  return Array.isArray(list) ? (list as StoredTimeAppeal[]) : [];
}

export function getPendingTimeAppeal(
  notes: string | null | undefined,
  phase?: "Setup" | "Labor"
): StoredTimeAppeal | null {
  const appeals = getTimeAppealsFromNotes(notes).filter((a) => a.status === "pending");
  if (phase) return appeals.find((a) => a.phase === phase) || null;
  return appeals[0] || null;
}

export function summarizeTimeApprovalForApi(notes: string | null | undefined) {
  const pendingSetup = getPendingTimeAppeal(notes, "Setup");
  const pendingLabor = getPendingTimeAppeal(notes, "Labor");
  return {
    setup_pending: !!pendingSetup,
    labor_pending: !!pendingLabor,
    pending_setup: pendingSetup,
    pending_labor: pendingLabor,
  };
}

function newAppealId(): string {
  return `ta-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Repair legacy / incomplete pending appeals (missing id or plannedSeconds) and persist. */
function repairPendingTimeAppeals(
  assignment: JobScheduleAssignment
): { list: StoredTimeAppeal[]; changed: boolean } {
  const meta = parseAssignmentNotes(assignment.notes);
  const list = getTimeAppealsFromNotes(assignment.notes);
  let changed = false;

  for (const appeal of list) {
    if (appeal.status !== "pending") continue;

    if (!appeal.id || String(appeal.id).trim() === "" || String(appeal.id) === "undefined") {
      appeal.id = newAppealId();
      changed = true;
    }

    if (!Number.isFinite(Number(appeal.plannedSeconds))) {
      const plannedMin =
        appeal.phase === "Setup"
          ? Number(assignment.setupTimeMinutes || 0)
          : Number(assignment.estimatedRuntimeMinutes || 0);
      appeal.plannedSeconds = normalizeWholeSeconds(
        Number.isFinite(plannedMin) ? plannedMin * 60 : 0
      );
      changed = true;
    } else {
      appeal.plannedSeconds = normalizeWholeSeconds(appeal.plannedSeconds);
    }

    if (!appeal.requestedAt) {
      appeal.requestedAt = new Date().toISOString();
      changed = true;
    }
  }

  if (changed) {
    (meta as any)._timeAppeals = list;
    assignment.notes = JSON.stringify(meta);
  }

  return { list, changed };
}

async function notifyLineManagerForAppeal(
  assignment: JobScheduleAssignment,
  appeal: StoredTimeAppeal,
  machinistUserId?: number | null
): Promise<void> {
  let managerId: number | null = null;
  let machinistName = "Machinist";
  if (machinistUserId) {
    const u = await AppDataSource.getRepository(User).findOne({
      where: { id: machinistUserId },
      select: ["id", "fullName", "email", "managerId"],
    });
    managerId = u?.managerId ?? null;
    machinistName = u?.fullName || u?.email || machinistName;
  }

  const plannedMin = Math.round(appeal.plannedSeconds / 60);
  const reqMin = Math.round(appeal.requestedSeconds / 60);
  const machineName = assignment.machine?.name || "machine";
  const message = `${machinistName} — ${appeal.phase} time on ${machineName} needs your approval (planned ${plannedMin} min, reported ${reqMin} min).`;

  if (managerId) {
    await notifyUser(managerId, message, "operation_time_approval", {
      assignmentId: assignment.id,
      appealId: appeal.id,
      phase: appeal.phase,
      actionUrl: "/team-ops",
    });
  }

  void JobStatusNotificationService.broadcastJobStatusChange(assignment, "time_appeal_pending", {
    type: "operation_time_approval",
    icon: "clock",
    message,
    adminsOnly: !managerId,
  });
}

/** Queue setup time review; books planned seconds until approved. */
export async function queueSetupTimeApproval(
  assignment: JobScheduleAssignment,
  opts: {
    plannedSeconds: number;
    requestedSeconds: number;
    clockSeconds: number;
    note?: string;
    userId?: number;
  }
): Promise<StoredTimeAppeal> {
  const meta = parseAssignmentNotes(assignment.notes);
  const list = getTimeAppealsFromNotes(assignment.notes).filter(
    (a) => !(a.phase === "Setup" && a.status === "pending")
  );

  const appeal: StoredTimeAppeal = {
    id: newAppealId(),
    phase: "Setup",
    plannedSeconds: normalizeWholeSeconds(opts.plannedSeconds),
    clockSeconds: normalizeWholeSeconds(opts.clockSeconds),
    requestedSeconds: normalizeWholeSeconds(opts.requestedSeconds),
    note: String(opts.note || "").trim() || "Actual setup time differs from the routing plan.",
    status: "pending",
    requestedByUserId: opts.userId ?? null,
    requestedAt: new Date().toISOString(),
  };
  list.push(appeal);
  (meta as any)._timeAppeals = list;
  meta._setupElapsedSeconds = appeal.plannedSeconds;
  meta._setupActualMinutesEntered = Math.round(appeal.plannedSeconds / 60);
  meta._setupTimeAwaitingManagerApproval = true;
  meta._setupAppealFrozenClockSeconds = normalizeWholeSeconds(opts.clockSeconds);
  assignment.notes = JSON.stringify(meta);

  await notifyLineManagerForAppeal(assignment, appeal, opts.userId);
  return appeal;
}

/** Hold labor completion until line manager approves reported runtime. */
export async function queueLaborTimeApproval(
  assignment: JobScheduleAssignment,
  opts: {
    plannedSeconds: number;
    requestedSeconds: number;
    clockSeconds: number;
    note?: string;
    userId?: number;
    heldLaborCompletion: Record<string, unknown>;
  }
): Promise<StoredTimeAppeal> {
  const meta = parseAssignmentNotes(assignment.notes);
  const list = getTimeAppealsFromNotes(assignment.notes).filter(
    (a) => !(a.phase === "Labor" && a.status === "pending")
  );

  const appeal: StoredTimeAppeal = {
    id: newAppealId(),
    phase: "Labor",
    plannedSeconds: normalizeWholeSeconds(opts.plannedSeconds),
    clockSeconds: normalizeWholeSeconds(opts.clockSeconds),
    requestedSeconds: normalizeWholeSeconds(opts.requestedSeconds),
    note: String(opts.note || "").trim() || "Actual labor time differs from the routing plan.",
    status: "pending",
    requestedByUserId: opts.userId ?? null,
    requestedAt: new Date().toISOString(),
    heldLaborCompletion: opts.heldLaborCompletion,
  };
  const priorRuntime = Number(meta._runtimeActualSeconds ?? 0) || 0;
  appeal.priorRuntimeSeconds = priorRuntime;
  list.push(appeal);
  (meta as any)._timeAppeals = list;
  meta._laborTimeAwaitingManagerApproval = true;
  meta._laborAppealFrozenClockSeconds = normalizeWholeSeconds(opts.clockSeconds);
  meta._heldLaborCompletion = opts.heldLaborCompletion;
  meta._runtimeActualSeconds = priorRuntime + appeal.plannedSeconds;

  // Pause while awaiting approval so reject cannot jump the clock by the wait duration.
  const now = new Date();
  const prevPause = (meta._pause || {}) as {
    pausedAt?: string;
    totalPausedMs?: number;
    pauseCount?: number;
  };
  meta._pause = {
    pausedAt: now.toISOString(),
    totalPausedMs: prevPause.totalPausedMs || 0,
    pauseCount: (prevPause.pauseCount || assignment.pauseCount || 0) + 1,
  };
  assignment.notes = JSON.stringify(meta);
  assignment.notes = recordSessionStop(assignment.notes, "paused", now);
  assignment.schedulingStatus = "paused";
  assignment.pauseCount = (meta._pause as { pauseCount?: number }).pauseCount ?? assignment.pauseCount;

  await notifyLineManagerForAppeal(assignment, appeal, opts.userId);
  return appeal;
}

function canReviewForEmployee(reviewerId: number, reviewerRole: string, employeeId: number): Promise<boolean> {
  if (reviewerRole === "admin" || reviewerRole === "director") return Promise.resolve(true);
  return AppDataSource.getRepository(User)
    .findOne({ where: { id: employeeId }, select: ["id", "managerId"] })
    .then((emp) => emp?.managerId === reviewerId);
}

/** Directors adjusting time in the machinist portal book time immediately (no line-manager queue). */
export async function userRoleBypassesOperationTimeApproval(userId?: number | null): Promise<boolean> {
  if (!userId) return false;
  const u = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["role"],
  });
  return String(u?.role || "").toLowerCase() === "director";
}

/** Record an auto-approved appeal and apply booked time (setup or labor). */
export async function applyTimeAdjustmentImmediately(
  assignment: JobScheduleAssignment,
  appeal: StoredTimeAppeal,
  reviewerUserId: number
): Promise<void> {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  appeal.status = "approved";
  appeal.reviewedByUserId = reviewerUserId;
  appeal.reviewedAt = new Date().toISOString();

  const meta = parseAssignmentNotes(assignment.notes);
  const list = getTimeAppealsFromNotes(assignment.notes).filter(
    (a) => !(a.phase === appeal.phase && a.status === "pending")
  );
  list.push(appeal);
  (meta as any)._timeAppeals = list;
  assignment.notes = JSON.stringify(meta);
  await repo.save(assignment);

  if (appeal.phase === "Setup") {
    await applySetupAppealDecision(assignment, appeal, true);
  } else {
    await applyLaborAppealDecision(assignment, appeal, true);
  }
}

export async function listPendingOperationTimeApprovals(
  reviewerId: number,
  reviewerRole: string
): Promise<
  Array<{
    assignmentId: number;
    appealId: string;
    phase: string;
    plannedSeconds: number;
    requestedSeconds: number;
    clockSeconds: number;
    note: string;
    requestedAt: string;
    employeeId: number | null;
    employeeName: string;
    jobId: number | null;
    jobNumber: string | null;
    operationName: string;
    machineName: string;
  }>
> {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const rows = await repo
    .createQueryBuilder("a")
    .leftJoinAndSelect("a.job", "job")
    .leftJoinAndSelect("a.machine", "machine")
    .where("a.notes LIKE :key", { key: "%_timeAppeals%" })
    .getMany();

  const out: Awaited<ReturnType<typeof listPendingOperationTimeApprovals>> = [];
  for (const a of rows) {
    const { list: repaired, changed } = repairPendingTimeAppeals(a);
    if (changed) {
      try {
        await repo.save(a);
      } catch (err) {
        console.warn(`[TimeApproval] Failed to persist repaired appeals for assignment ${a.id}`, err);
      }
    }
    const pending = repaired.filter((x) => x.status === "pending");
    for (const appeal of pending) {
      const employeeId = appeal.requestedByUserId;
      if (employeeId && !(await canReviewForEmployee(reviewerId, reviewerRole, employeeId))) continue;
      if (!employeeId && reviewerRole !== "admin" && reviewerRole !== "director") continue;

      let employeeName = "Machinist";
      if (employeeId) {
        const u = await AppDataSource.getRepository(User).findOne({
          where: { id: employeeId },
          select: ["fullName", "email"],
        });
        employeeName = u?.fullName || u?.email || employeeName;
      }

      out.push({
        assignmentId: a.id,
        appealId: appeal.id,
        phase: appeal.phase,
        plannedSeconds: Number(appeal.plannedSeconds) || 0,
        requestedSeconds: Number(appeal.requestedSeconds) || 0,
        clockSeconds: Number(appeal.clockSeconds) || 0,
        note: appeal.note,
        requestedAt: appeal.requestedAt,
        employeeId,
        employeeName,
        jobId: a.job?.id ?? null,
        jobNumber: a.job?.job_number ?? null,
        operationName: (a.job as any)?.operation_name || (a.sequenceOrder ? `OP${a.sequenceOrder}` : "Operation"),
        machineName: a.machine?.name || "Machine",
      });
    }
  }
  return out.sort((x, y) => String(y.requestedAt || "").localeCompare(String(x.requestedAt || "")));
}

function resolveBookedAppealSeconds(appeal: StoredTimeAppeal): number {
  const requested = normalizeWholeSeconds(appeal.requestedSeconds);
  if (requested > 0) return requested;
  const clock = normalizeWholeSeconds(appeal.clockSeconds);
  if (clock > 0) return clock;
  return normalizeWholeSeconds(appeal.plannedSeconds);
}

function resolveLaborPriorSeconds(
  appeal: StoredTimeAppeal,
  held: Record<string, unknown> | undefined
): number {
  // Never fall back to meta._runtimeActualSeconds — while pending it is provisionally
  // set to prior + planned and would corrupt (or zero) the booked total on approve.
  if (appeal.priorRuntimeSeconds != null && Number.isFinite(Number(appeal.priorRuntimeSeconds))) {
    return Math.max(0, Math.floor(Number(appeal.priorRuntimeSeconds)));
  }
  const heldPrior = held?.priorRuntimeSeconds;
  if (heldPrior != null && Number.isFinite(Number(heldPrior))) {
    return Math.max(0, Math.floor(Number(heldPrior)));
  }
  return 0;
}

async function applySetupAppealDecision(
  assignment: JobScheduleAssignment,
  appeal: StoredTimeAppeal,
  approved: boolean
): Promise<void> {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const now = new Date();
  const meta = parseAssignmentNotes(assignment.notes);

  delete meta._setupTimeAwaitingManagerApproval;
  delete meta._setupAppealFrozenClockSeconds;

  if (approved) {
    const bookedSec = resolveBookedAppealSeconds(appeal);
    meta._setupElapsedSeconds = bookedSec;
    meta._setupActualMinutesEntered = Math.round(bookedSec / 60);
    meta._setupCompletedAt = now.toISOString();

    const p = (meta._pause || {}) as {
      totalPausedMs?: number;
      pausedAt?: string;
      pauseCount?: number;
    };
    let totalPausedMs = p.totalPausedMs || 0;
    if (p.pausedAt) {
      totalPausedMs += now.getTime() - new Date(p.pausedAt).getTime();
    }
    meta._pause = { totalPausedMs, pauseCount: p.pauseCount || assignment.pauseCount || 0 };
    meta._pausedMsAtRuntimeStart = totalPausedMs;

    assignment.notes = JSON.stringify(meta);
    assignment.notes = recordSessionStop(assignment.notes, "completed", now);
    // Prefer appealed/booked duration over wall-clock wait for manager approval.
    try {
      const stopped = parseAssignmentNotes(assignment.notes);
      const sessions = Array.isArray(stopped._timeSessionsLog)
        ? [...(stopped._timeSessionsLog as Array<Record<string, unknown>>)]
        : [];
      for (let i = sessions.length - 1; i >= 0; i--) {
        const s = sessions[i];
        if (s?.phase === "setup" && (s.status === "completed" || s.status === "paused")) {
          sessions[i] = { ...s, status: "completed", durationSeconds: bookedSec };
          stopped._timeSessionsLog = sessions;
          assignment.notes = JSON.stringify(stopped);
          break;
        }
      }
    } catch {
      /* ignore */
    }
    assignment.schedulingStatus = "setup_ready";
    assignment.pauseCount = (meta._pause as { pauseCount?: number }).pauseCount ?? assignment.pauseCount;
    assignment.totalPauseDurationMinutes = Math.round(totalPausedMs / 60000);

    const fo = resolveAssignmentFirstOff({
      firstOffRequired: assignment.firstOffRequired,
      firstOffDurationMinutes: assignment.firstOffDurationMinutes,
      firstOffCost: assignment.firstOffCost,
      firstOffStatus: assignment.firstOffStatus,
      schedulingStatus: assignment.schedulingStatus,
      job: assignment.job,
    });
    applyResolvedFirstOffToAssignment(assignment, fo);
    if (fo.required && assignment.firstOffStatus !== "approved") {
      assignment.firstOffStatus = "pending";
    }

    await repo.save(assignment);
    await rollupProductionJobLaborCostForAssignment(assignment);

    const plannedMin = Number(assignment.setupTimeMinutes || 0);
    const actualMin = Math.round(bookedSec / 60);
    void JobStatusNotificationService.broadcastJobStatusChange(assignment, "setup_complete", {
      message: plannedMin
        ? `Setup finished (appeal approved) for Job #${assignment.job?.id ?? assignment.id} on ${assignment.machine?.name || "machine"} (planned ${plannedMin} min, booked ${actualMin} min).`
        : `Setup finished (appeal approved) for Job #${assignment.job?.id ?? assignment.id}. Waiting for labor.`,
      type: "setup_complete",
      icon: "🛠️",
    }).catch((err) => console.error("[TimeApproval] Setup-complete notification failed", err));
    return;
  }

  // Rejected: restore live setup clock; clear provisional planned booking.
  delete meta._setupElapsedSeconds;
  delete meta._setupActualMinutesEntered;
  assignment.notes = JSON.stringify(meta);
  await repo.save(assignment);
  await rollupProductionJobLaborCostForAssignment(assignment);
}

async function applyLaborAppealDecision(
  assignment: JobScheduleAssignment,
  appeal: StoredTimeAppeal,
  approved: boolean
): Promise<void> {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  let held = (appeal.heldLaborCompletion || parseAssignmentNotes(assignment.notes)._heldLaborCompletion) as
    | Record<string, unknown>
    | undefined;

  const meta = parseAssignmentNotes(assignment.notes);
  delete meta._laborTimeAwaitingManagerApproval;
  delete meta._laborAppealFrozenClockSeconds;
  delete meta._heldLaborCompletion;

  const prior = resolveLaborPriorSeconds(appeal, held);

  if (!approved) {
    // Restore pre-appeal runtime booking (pending state had prior + planned).
    meta._runtimeActualSeconds = prior;
    // Close the appeal-wait pause so the approval wait is excluded from the clock.
    const p = (meta._pause || {}) as {
      totalPausedMs?: number;
      pausedAt?: string;
      pauseCount?: number;
    };
    let totalPausedMs = p.totalPausedMs || 0;
    if (p.pausedAt) {
      totalPausedMs += Date.now() - new Date(p.pausedAt).getTime();
    }
    meta._pause = { totalPausedMs, pauseCount: p.pauseCount || assignment.pauseCount || 0 };
    assignment.totalPauseDurationMinutes = Math.round(totalPausedMs / 60000);
    assignment.pauseCount = (meta._pause as { pauseCount?: number }).pauseCount ?? assignment.pauseCount;
    assignment.schedulingStatus = "running";
    assignment.notes = JSON.stringify(meta);
    await repo.save(assignment);
    await rollupProductionJobLaborCostForAssignment(assignment);
    return;
  }

  const now = new Date();
  const bookedSec = resolveBookedAppealSeconds(appeal);

  // Close any open pause from the appeal wait before booking completion.
  {
    const p = (meta._pause || {}) as {
      totalPausedMs?: number;
      pausedAt?: string;
      pauseCount?: number;
    };
    let totalPausedMs = p.totalPausedMs || 0;
    if (p.pausedAt) {
      totalPausedMs += now.getTime() - new Date(p.pausedAt).getTime();
    }
    meta._pause = { totalPausedMs, pauseCount: p.pauseCount || assignment.pauseCount || 0 };
    assignment.totalPauseDurationMinutes = Math.round(totalPausedMs / 60000);
    assignment.pauseCount = (meta._pause as { pauseCount?: number }).pauseCount ?? assignment.pauseCount;
  }

  if (!held || held.is_partial_completion == null) {
    held = {
      ...(held || {}),
      is_partial_completion: false,
      batchQty: assignment.assignedQuantity || assignment.job?.ordered_qty || 1,
      actual_runtime_seconds: bookedSec,
      actual_end_time: now.toISOString(),
    };
  } else if (held.actual_runtime_seconds == null || Number(held.actual_runtime_seconds) <= 0) {
    held = { ...held, actual_runtime_seconds: bookedSec };
  }

  // Segment seconds only (historic prior is tracked separately via _historicLaborSeconds).
  meta._runtimeActualSeconds = prior + bookedSec;
  assignment.notes = JSON.stringify(meta);
  assignment.notes = recordSessionStop(assignment.notes, "completed", now);
  try {
    const stopped = parseAssignmentNotes(assignment.notes);
    const sessions = Array.isArray(stopped._timeSessionsLog)
      ? [...(stopped._timeSessionsLog as Array<Record<string, unknown>>)]
      : [];
    for (let i = sessions.length - 1; i >= 0; i--) {
      const s = sessions[i];
      if (s?.phase === "labor" && (s.status === "completed" || s.status === "paused" || s.status === "active")) {
        sessions[i] = { ...s, status: "completed", durationSeconds: bookedSec };
        stopped._timeSessionsLog = sessions;
        assignment.notes = JSON.stringify(stopped);
        break;
      }
    }
  } catch {
    /* ignore */
  }
  // Keep minute field for legacy readers. Seconds in notes are source of truth —
  // do not floor positive sub-minute work up to 1.
  const totalRuntimeSec = Math.max(0, Number(meta._runtimeActualSeconds) || 0);
  assignment.actualRuntimeMinutes =
    totalRuntimeSec > 0 ? Math.max(0, Math.round(totalRuntimeSec / 60)) : 0;

  const isPartial = held.is_partial_completion === true;
  const batchQty = Number(held.batchQty || assignment.assignedQuantity || assignment.job?.ordered_qty || 1);

  if (assignment.job && !assignment.job.is_fully_subcontracted && batchQty > 0) {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const job = await jobRepo.findOne({
      where: { id: assignment.job.id },
    });
    if (job) {
      job.produced_qty = isPartial
        ? (job.produced_qty || 0) + batchQty
        : creditProducedQtyForCompletedCard({
            currentProduced: job.produced_qty || 0,
            assignedQuantity: batchQty,
            notes: assignment.notes,
            orderedQty: job.ordered_qty,
          });
      if (isPartial) {
        const remainingQty = Math.max(1, (assignment.assignedQuantity || 1) - batchQty);
        assignment.assignedQuantity = remainingQty;
      }
      await jobRepo.save(job);
    }
  }

  if (isPartial) {
    assignment.schedulingStatus = "setup_ready";
    assignment.actualOperationStartTime = null;
  } else {
    assignment.schedulingStatus = "completed";
    assignment.completedAt = held.actual_end_time ? new Date(String(held.actual_end_time)) : now;
    assignment.actualEndTime = assignment.completedAt;
  }

  await repo.save(assignment);

  const jobId = assignment.job?.id;
  if (jobId && !isPartial) {
    await JobStatusSyncService.syncOperationStatus(jobId, "completed");
    const completionStatus = await JobStatusSyncService.checkParentJobCompletion(assignment.job!.item!.id);
    if (completionStatus.allComplete && completionStatus.parentJobId) {
      await JobCompletionService.checkAndTriggerCompletionAlarm(completionStatus.parentJobId);
    }
    const soId = assignment.job?.item?.salesOrder?.id;
    if (soId) await SalesOrderStatusSyncService.syncOnAllJobsComplete(soId);
  }

  await rollupProductionJobLaborCostForAssignment(assignment);

  void JobStatusNotificationService.broadcastJobStatusChange(assignment, "completed", {
    message: `Labor time appeal approved — Job #${assignment.job?.id ?? assignment.id} marked complete on ${assignment.machine?.name || "machine"}.`,
    type: "operation_complete",
    icon: "✅",
  }).catch((err) => console.error("[TimeApproval] Labor-complete notification failed", err));
}

export async function reviewOperationTimeApproval(opts: {
  assignmentId: number;
  appealId: string;
  approved: boolean;
  reviewerId: number;
  reviewerRole: string;
}): Promise<void> {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const assignment = await repo.findOne({
    where: { id: opts.assignmentId },
    relations: ["job", "job.item", "job.item.salesOrder", "machine"],
  });
  if (!assignment) throw Object.assign(new Error("Assignment not found"), { status: 404 });

  repairPendingTimeAppeals(assignment);

  const meta = parseAssignmentNotes(assignment.notes);
  const list = getTimeAppealsFromNotes(assignment.notes);
  const appealId = String(opts.appealId || "").trim();
  let idx = list.findIndex((a) => a.id === appealId && a.status === "pending");
  // Legacy incomplete appeals had no id — allow match by sole pending row / phase when id is missing.
  if (idx < 0 && (!appealId || appealId === "undefined" || appealId === "null")) {
    const pendingIdxs = list
      .map((a, i) => (a.status === "pending" ? i : -1))
      .filter((i) => i >= 0);
    if (pendingIdxs.length === 1) idx = pendingIdxs[0];
  }
  if (idx < 0) throw Object.assign(new Error("Pending time approval not found"), { status: 404 });

  const appeal = list[idx];
  if (!appeal.id) {
    appeal.id = newAppealId();
  }
  if (!Number.isFinite(Number(appeal.plannedSeconds))) {
    const plannedMin =
      appeal.phase === "Setup"
        ? Number(assignment.setupTimeMinutes || 0)
        : Number(assignment.estimatedRuntimeMinutes || 0);
    appeal.plannedSeconds = normalizeWholeSeconds(Number.isFinite(plannedMin) ? plannedMin * 60 : 0);
  }
  if (appeal.requestedByUserId) {
    const ok = await canReviewForEmployee(opts.reviewerId, opts.reviewerRole, appeal.requestedByUserId);
    if (!ok) throw Object.assign(new Error("Only the line manager (or admin/director) can review this"), { status: 403 });
  } else if (opts.reviewerRole !== "admin" && opts.reviewerRole !== "director") {
    throw Object.assign(new Error("Not authorized"), { status: 403 });
  }

  appeal.status = opts.approved ? "approved" : "rejected";
  appeal.reviewedByUserId = opts.reviewerId;
  appeal.reviewedAt = new Date().toISOString();
  list[idx] = appeal;
  (meta as any)._timeAppeals = list;
  assignment.notes = JSON.stringify(meta);
  await repo.save(assignment);

  if (appeal.phase === "Setup") {
    await applySetupAppealDecision(assignment, appeal, opts.approved);
  } else {
    await applyLaborAppealDecision(assignment, appeal, opts.approved);
  }

  if (appeal.requestedByUserId) {
    await notifyUser(
      appeal.requestedByUserId,
      opts.approved
        ? `Your ${appeal.phase.toLowerCase()} time was approved (${Math.round(appeal.requestedSeconds / 60)} min booked).`
        : `Your ${appeal.phase.toLowerCase()} time was adjusted to the planned ${Math.round(appeal.plannedSeconds / 60)} min.`,
      "operation_time_approval_result",
      { assignmentId: assignment.id, appealId: appeal.id }
    );
  }
}
