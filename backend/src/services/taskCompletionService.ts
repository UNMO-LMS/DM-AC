import { In, Not } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { Vendor } from "../entity/Vendor";
import { TaskQueueService } from "./taskQueueService";
import { TaskTimerService } from "./taskTimerService";
import { JobStatusSyncService } from "./jobStatusSyncService";
import { JobCompletionService } from "./jobCompletionService";
import { SalesOrderStatusSyncService } from "./salesOrderStatusSyncService";
import { JobStatusNotificationService } from "./jobStatusNotificationService";
import {
  breakProducedQtyAfterSwitch,
  getSwitchedOutQty,
} from "./productionPartSwitchService";
import {
  getActiveOperatorFromNotes,
  getActiveToolBreakageBlock,
  getActiveMachineIssueFromNotes,
  getActiveMachineIssuesFromNotes,
  hasHaltingMachineIssue,
  isSetupAwaitingLabor,
  isSetupCompleteOnAssignment,
  priorSegmentSetupIsComplete,
  isMachineOccupyingAssignment,
  mergeAssignmentNotes,
  parseAssignmentNotes,
  creditProducedQtyForCompletedCard,
  recordSessionStart,
  recordSessionStop,
  getTimeSessionsFromNotes,
  finalizeSessionsOnBreak,
  sumCompletedSessionSeconds,
  resolveSetupResponsibleUserId,
} from "./schedulingAssignmentMeta";
import { getPendingTimeAppeal } from "./operationTimeApprovalService";
import { computeRoutingLockedStatus, validateOperationTimestamps } from "./machinistRoutingLockService";
import { normalizeWholeMinutes, normalizeWholeSeconds, calculateWorkDurationSeconds } from "../utils/timeInputUtils";
import {
  applyResolvedFirstOffToAssignment,
  resolveAssignmentFirstOff,
} from "./assignmentFirstOffResolver";
import { rollupProductionJobLaborCostForAssignment } from "./jobLaborCostService";
import { assertQueueRunnable } from "./machinistQueueAccessService";
import { ensureResponsibleAvailableForAssignment } from "./workflow/leaveJobRerouteService";
import { assertUserCanOperateAssignment } from "./workflow/resourceTagAccess";
import {
  applyTimeAdjustmentImmediately,
  queueLaborTimeApproval,
  queueSetupTimeApproval,
  userRoleBypassesOperationTimeApproval,
} from "./operationTimeApprovalService";
import { assertMachineNotBroken, isMachineBroken } from "./machineBreakdownService";

export type TimeAppealPayload = {
  phase: string;
  clockSeconds: number;
  requestedSeconds: number;
  note: string;
};

/** Machine Down + Halt must block setup/labor start and resume — machine-wide, not only this op. */
async function assertNoHaltingMachineIssue(
  assignment: { notes?: string | null; machine?: { id?: number; name?: string | null; activeBreakdown?: unknown } | null },
  actionLabel: string
): Promise<void> {
  const machineId = assignment.machine?.id;
  if (machineId) {
    if (isMachineBroken(assignment.machine as any)) {
      throw new Error(
        `Cannot ${actionLabel}: ${assignment.machine?.name || "Machine"} is broken / down. Resolve the machine break before continuing.`
      );
    }
    await assertMachineNotBroken(machineId, actionLabel, assignment.machine?.name);
  }

  // Legacy: assignment-level halt still blocks if machine flag was never set.
  const issues = getActiveMachineIssuesFromNotes(assignment.notes);
  const primary = getActiveMachineIssueFromNotes(assignment.notes);
  if (!hasHaltingMachineIssue(issues, primary)) return;
  throw new Error(
    `Cannot ${actionLabel}: Machine Down (Halt) is open. Resolve the machine break before continuing.`
  );
}

function applyBreakPendingFinalize(
  assignment: JobScheduleAssignment,
  pQty: number,
  sQty: number,
  now: Date
): void {
  const inLabor = Boolean(assignment.actualOperationStartTime);
  assignment.notes = finalizeSessionsOnBreak(assignment.notes, now);
  const meta = parseAssignmentNotes(assignment.notes);

  meta._historicSetupSeconds = sumCompletedSessionSeconds(assignment.notes, "setup");
  meta._historicLaborSeconds = sumCompletedSessionSeconds(assignment.notes, "labor");
  meta._brokenAt = now.toISOString();
  const switchedOut = getSwitchedOutQty(assignment.notes);
  const assignedQty = Math.max(
    1,
    Number(assignment.assignedQuantity || assignment.job?.ordered_qty || 1)
  );
  const priorBreakGross = Math.max(0, Number(meta._breakProducedQty ?? 0) || 0);
  const calculatedBreakQty =
    assignment.productionPartId != null
      ? Math.min(assignedQty, Math.max(0, pQty))
      : breakProducedQtyAfterSwitch(pQty, switchedOut);
  // Switched batch cards track only what's finished on qty still on this card.
  // Breaking an operation should never reduce previously recorded gross produced units.
  meta._breakProducedQty = Math.max(priorBreakGross, calculatedBreakQty);
  meta._breakScrappedQty = sQty;

  const setupOwnerId = resolveSetupResponsibleUserId(assignment);
  if (setupOwnerId) {
    meta._setupResponsibleUserId = setupOwnerId;
    assignment.responsibleUserId = setupOwnerId;
  }
  delete meta._activeOperator;

  if (assignment.job && pQty > 0) {
    assignment.job.produced_qty = Math.max(Number(assignment.job.produced_qty || 0), pQty);
    assignment.job.status = "Active";
  }

  delete meta._setupCompletedAt;
  delete meta._setupCompletedByUserId;
  delete meta._setupElapsedSeconds;
  delete meta._setupAppealFrozenClockSeconds;
  delete meta._setupTimeAwaitingManagerApproval;
  delete meta._laborTimeAwaitingManagerApproval;
  delete meta._laborAppealFrozenClockSeconds;
  delete meta._heldLaborCompletion;
  delete meta._runtimeActualSeconds;
  meta._pause = { totalPausedMs: 0, pauseCount: assignment.pauseCount || 0 };

  assignment.notes = JSON.stringify(meta);
  assignment.actualSetupStartTime = null;
  assignment.actualOperationStartTime = null;
  assignment.actualEndTime = null;
  assignment.schedulingStatus = "pending";
  assignment.isSetupBroken = true;
  assignment.totalPauseDurationMinutes = 0;

  if (!inLabor && assignment.firstOffRequired) {
    assignment.firstOffStatus = "pending";
    assignment.firstOffApprovedByUserId = null;
    assignment.firstOffApprovedByName = null;
    assignment.firstOffApprovedAt = null;
    assignment.firstOffRejectedByUserId = null;
    assignment.firstOffRejectedByName = null;
    assignment.firstOffRejectedAt = null;
  }
}

import {
  assertFreeIssueMaterialReadyForOperation,
  assertFreeIssueJobProgressReady,
  isFreeIssueAssignmentJob,
} from "./freeIssueMaterialService";
import { assertResourcesAllocatedForShopFloor } from "./assertResourcesAllocatedForShopFloor";

/** Check if target machine is already occupied by another active job (running or in setup). */
export async function assertMachineNotOccupiedByOtherJob(
  assignment: JobScheduleAssignment,
  actionName = "start"
): Promise<void> {
  const machineId = assignment.machine?.id;
  if (!machineId) return;

  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const candidates = await assignmentRepo.find({
    where: {
      machine: { id: machineId },
      schedulingStatus: In(["running", "setup_ready"]),
      id: Not(assignment.id),
    },
    relations: ["job", "machine"],
  });

  const activeAssignment = candidates.find((a) => isMachineOccupyingAssignment(a));

  if (activeAssignment) {
    const activeJobId = activeAssignment.job?.id || activeAssignment.id;
    const activeJobNumber = activeAssignment.job?.job_number || `Job #${activeJobId}`;
    const machineName = assignment.machine?.name || activeAssignment.machine?.name || "this machine";
    const statusLabel =
      activeAssignment.schedulingStatus === "setup_ready" ? "in setup on" : "running on";

    throw new Error(
      `Machine "${machineName}" is currently ${statusLabel} ${activeJobNumber} (Task #${activeAssignment.id}). Please pause or complete ${activeJobNumber} before attempting to ${actionName} this job.`
    );
  }
}

async function recordActiveOperator(
  assignment: JobScheduleAssignment,
  userId?: number,
  options?: { assignSetupResponsible?: boolean }
): Promise<void> {
  if (!userId) return;
  const meta = parseAssignmentNotes(assignment.notes);
  if (options?.assignSetupResponsible) {
    assignment.responsibleUserId = userId;
    meta._setupResponsibleUserId = userId;
  }
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["id", "fullName", "email", "profileImage", "avatarPresetId"],
  });
  const name = user?.fullName || user?.email || `User #${userId}`;
  const history = Array.isArray(meta._operatorHistory) ? (meta._operatorHistory as any[]) : [];

  const nowIso = new Date().toISOString();
  const newOpEntry = {
    userId,
    name,
    avatarUrl: user?.profileImage || null,
    avatarPresetId: user?.avatarPresetId || null,
    startedAt: nowIso,
  };

  const lastOp = history[history.length - 1];
  if (!lastOp || Number(lastOp.userId) !== Number(userId)) {
    history.push(newOpEntry);
  }

  assignment.notes = mergeAssignmentNotes(assignment.notes, {
    _activeOperator: newOpEntry,
    _operatorHistory: history,
    ...(options?.assignSetupResponsible ? { _setupResponsibleUserId: userId } : {}),
  });
}

function opSequenceFromNotes(notes: string | null | undefined): number | null {
  if (!notes) return null;
  const m = notes.match(/Sequence:\s*(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

function opNameFromNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const m = notes.match(/Operation:\s*(.+?)\s*\(/);
  return m ? m[1].trim() : null;
}

function formatOpLabel(seq: number | null, name: string | null, jobId?: number | null): string {
  if (seq != null) return name ? `OP${seq} (${name})` : `OP${seq}`;
  if (name) return name;
  return jobId ? `Job #${jobId}` : "Operation";
}

/**
 * After an operation completes: clearer message + nudge for next op / subcontract PO.
 */
async function notifyOperationFinishedAndNextSteps(
  assignment: JobScheduleAssignment
): Promise<void> {
  const machineName = assignment.machine?.name || "Machine";
  const itemId = assignment.job?.item?.id;
  const completedJobId = assignment.job?.id;
  const seq = opSequenceFromNotes(assignment.job?.job_notes);
  const opName = opNameFromNotes(assignment.job?.job_notes);
  const finishedLabel = formatOpLabel(seq, opName, completedJobId);

  // Resolve production job id for clearer copy
  let productionJobId: number | null = null;
  if (itemId) {
    const prod = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
      where: { item: { id: itemId }, job_type: "Production" as any },
      select: ["id", "job_number"],
    });
    productionJobId = prod?.id ?? null;
  }
  const jobRef = productionJobId ? `Job ${productionJobId}` : `Job #${completedJobId ?? "—"}`;

  let nextMessage: string | null = null;
  if (itemId) {
    const opJobs = await AppDataSource.getRepository(SalesOrderItemJob).find({
      where: { item: { id: itemId }, job_type: "Scheduling" as any },
    });
    const sequenced = opJobs
      .filter((j) => j.job_type === "Scheduling" || !!(j as any).parent_job_id || j.job_notes?.includes("Operation:"))
      .map((j) => ({
        job: j,
        sequence: opSequenceFromNotes(j.job_notes) ?? 0,
        name: opNameFromNotes(j.job_notes),
      }))
      .sort((a, b) => a.sequence - b.sequence);

    const currentSeq = seq ?? 0;
    const next = sequenced.find((x) => x.sequence > currentSeq);
    if (next) {
      const nextLabel = formatOpLabel(next.sequence, next.name, next.job.id);
      if (next.job.is_fully_subcontracted) {
        let vendorLabel = "the subcontract vendor";
        if (next.job.vendor_id) {
          const v = await AppDataSource.getRepository(Vendor).findOne({
            where: { id: next.job.vendor_id },
            select: ["id", "vendorName"],
          });
          if (v?.vendorName) vendorLabel = v.vendorName;
        }
        nextMessage = `${finishedLabel} on ${jobRef} is finished. Next is ${nextLabel} (subcontract) — please create a Purchase Order for ${vendorLabel}.`;
      } else {
        nextMessage = `${finishedLabel} on ${jobRef} is finished. Please move on to ${nextLabel}.`;
      }
    } else {
      nextMessage = `${finishedLabel} on ${jobRef} is finished on ${machineName}. All operations are complete — please open the sales order and ship the produced quantity when ready.`;
    }
  } else {
    nextMessage = `${finishedLabel} finished on ${machineName}.`;
  }

  await JobStatusNotificationService.broadcastJobStatusChange(assignment, "completed", {
    message: nextMessage,
    type: "operation_finished",
    icon: "✅",
  });
}

/**
 * Task Completion Service
 * Handles task completion logic and triggers next task
 */
export class TaskCompletionService {
  /**
   * Complete a task (mark as completed, update times, update job quantities)
   */
  static async completeTask(assignmentId: number, userId?: number): Promise<void> {
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const now = new Date();
    let completedJobId: number | null = null;
    let completedItemId: number | null = null;
    let completedSalesOrderId: number | null = null;

    await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
      const assignment = await transactionalEntityManager.findOne(JobScheduleAssignment, {
        where: { id: assignmentId },
        relations: ["job", "machine", "job.item"],
      });

      if (!assignment) {
        throw new Error(`Assignment ${assignmentId} not found`);
      }

      await assertFreeIssueMaterialReadyForOperation(transactionalEntityManager, assignment, "setup");
      await assertResourcesAllocatedForShopFloor(transactionalEntityManager, assignment, "complete");

      const toolBlock = getActiveToolBreakageBlock(assignment.notes);
      if (toolBlock?.isBlocked) {
        throw new Error(
          `Cannot complete: Operation is locked due to broken tool (${toolBlock.toolName || "Tool"}). Admin must provide a replacement before completing.`
        );
      }
      await assertNoHaltingMachineIssue(assignment, "complete");

      if (!assignment.actualOperationStartTime) {
        throw new Error(
          "Cannot complete: Run Time must be started (even briefly) before completing the operation. Completing Setup alone is not enough."
        );
      }

      if (userId) {
        const inLabor = Boolean(assignment.actualOperationStartTime);
        await assertUserCanOperateAssignment(userId, assignment, {
          phase: inLabor ? "labor" : "setup",
        });
      }

      // Ensure prior operation sequence step is complete
      const routingLocks = await computeRoutingLockedStatus([assignment]);
      const lockInfo = routingLocks.get(assignment.id);
      if (lockInfo?.is_locked) {
        throw new Error(lockInfo.locked_reason || "Cannot complete operation while prior operation in sequence is incomplete.");
      }

      // Mark assignment as completed and close active labor/setup sessions
      assignment.schedulingStatus = "completed";
      assignment.actualEndTime = now;
      assignment.completedAt = now;
      assignment.notes = recordSessionStop(assignment.notes, "completed", now);

      // Persist pause tracking from notes (if not already in columns)
      let totalPausedMs = 0;
      let pauseCount = assignment.pauseCount ?? 0;
      try {
        const meta = assignment.notes ? JSON.parse(assignment.notes) : {};
        const p = (meta._pause || {}) as { totalPausedMs?: number; pauseCount?: number };
        totalPausedMs = p.totalPausedMs ?? 0;
        if (p.pauseCount != null) pauseCount = p.pauseCount;
      } catch {
        /* ignore */
      }
      assignment.pauseCount = pauseCount;
      assignment.totalPauseDurationMinutes = Math.round(totalPausedMs / 60000);

      // Record full labor runtime (including time past plan) when labor was started
      const opStart = assignment.actualOperationStartTime;
      if (opStart) {
        let meta: Record<string, unknown> = {};
        try {
          if (assignment.notes) meta = JSON.parse(assignment.notes);
        } catch {
          /* ignore */
        }
        const pausedMsAtRuntimeStart = Number(meta._pausedMsAtRuntimeStart ?? 0) || 0;
        const pauseAfterOp = Math.max(0, totalPausedMs - pausedMsAtRuntimeStart);
        const runtimeSeconds = Math.max(
          0,
          Math.floor((now.getTime() - new Date(opStart).getTime() - pauseAfterOp) / 1000)
        );
        meta._runtimeActualSeconds = runtimeSeconds;
        assignment.notes = JSON.stringify(meta);
        assignment.actualRuntimeMinutes = Math.round(runtimeSeconds / 60);
      }

      // Set started_at if not already set
      if (!assignment.startedAt && assignment.actualStartTime) {
        assignment.startedAt = assignment.actualStartTime;
      } else if (!assignment.startedAt && assignment.actualSetupStartTime) {
        assignment.startedAt = assignment.actualSetupStartTime;
      }

      await transactionalEntityManager.save(assignment);

      // Update job produced_qty if applicable (skip for fully subcontracted - produced_qty comes from PO receipt only)
      if (assignment.job && assignment.assignedQuantity && !assignment.job.is_fully_subcontracted) {
        const job = await transactionalEntityManager.findOne(SalesOrderItemJob, {
          where: { id: assignment.job.id },
        });

        if (job) {
          job.produced_qty = creditProducedQtyForCompletedCard({
            currentProduced: job.produced_qty || 0,
            assignedQuantity: assignment.assignedQuantity,
            notes: assignment.notes,
            orderedQty: job.ordered_qty,
          });
          await transactionalEntityManager.save(job);
        }
      }
      completedJobId = assignment.job?.id ?? null;
      completedItemId = assignment.job?.item?.id ?? null;
      completedSalesOrderId = assignment.job?.item?.salesOrder?.id ?? null;

      console.log(`[TaskCompletion] Task ${assignmentId} marked as completed`);
    });

    const completedAssignment = await assignmentRepo.findOne({
      where: { id: assignmentId },
      relations: ["job", "job.item", "machine"],
    });
    if (completedAssignment) {
      await rollupProductionJobLaborCostForAssignment(completedAssignment);
    }

    const runPostCompletionSideEffects = async () => {
      if (completedJobId) {
        await JobStatusSyncService.syncOperationStatus(completedJobId, "completed");
      }

      if (completedItemId) {
        const completionStatus = await JobStatusSyncService.checkParentJobCompletion(completedItemId);
        if (completionStatus.allComplete && completionStatus.parentJobId) {
          await JobCompletionService.checkAndTriggerCompletionAlarm(completionStatus.parentJobId);
        }
      }

      if (completedSalesOrderId) {
        await SalesOrderStatusSyncService.syncOnAllJobsComplete(completedSalesOrderId);
      }
    };
    void runPostCompletionSideEffects().catch((err) =>
      console.error("[TaskCompletion] Post-completion side effects failed", err)
    );

    // Notify users about job completion (after transaction)
    const assignment = await assignmentRepo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine", "job.item"],
    });
    if (assignment?.machine?.id) {
      void notifyOperationFinishedAndNextSteps(assignment).catch((err) =>
        console.error("[TaskCompletion] Completion notification failed", err)
      );
    }
    if (assignment) {
      try {
        const { maybeConsolidateNextOpAfterPriorOpFinished } = await import(
          "./productionPartSwitchService"
        );
        await maybeConsolidateNextOpAfterPriorOpFinished(assignment);
      } catch (consolidateErr) {
        console.warn("[TaskCompletion] Next-op remaining consolidate failed", consolidateErr);
      }
    }
  }

  /**
   * Mark task for completion if current time >= estimated completion time
   */
  static async markTaskForCompletion(assignmentId: number): Promise<boolean> {
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

    const assignment = await assignmentRepo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });

    if (!assignment) {
      return false;
    }

    // Only complete when status is running. Do NOT auto-complete setup_ready tasks -
    // the machinist must confirm "Start Runtime" before runtime begins.
    if (assignment.schedulingStatus !== "running") {
      return false;
    }

    if (!TaskTimerService.hasPlannedRuntimeElapsed(assignment)) {
      return false;
    }

    await this.completeTask(assignmentId);
    return true;
  }

  /**
   * Prepare next task in queue (set to setup_ready or running, send notification)
   */
  static async prepareNextTask(machineId: number): Promise<JobScheduleAssignment | null> {
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const userRepo = AppDataSource.getRepository(User);

    // Get next task in queue
    const nextTask = await TaskQueueService.getNextTaskInQueue(machineId);

    if (!nextTask) {
      console.log(`[TaskCompletion] No next task in queue for machine ${machineId}`);
      return null;
    }

    // If priority machinist is on leave, pass the job to the next available teammate first
    try {
      await ensureResponsibleAvailableForAssignment(nextTask.id);
    } catch (e) {
      console.warn("[TaskCompletion] leave reassignment before prepareNextTask skipped:", e);
    }

    // Check if notification already sent
    if (nextTask.nextTaskReadyNotificationSent) {
      console.log(
        `[TaskCompletion] Next task notification already sent for assignment ${nextTask.id}`
      );
      return nextTask;
    }

    await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
      const assignment = await transactionalEntityManager.findOne(JobScheduleAssignment, {
        where: { id: nextTask.id },
        relations: ["job", "machine", "job.item", "job.item.salesOrder"],
      });

      if (!assignment) {
        return;
      }

      // Set status based on setup time or first-off requirement
      const fo = resolveAssignmentFirstOff({
        firstOffRequired: assignment.firstOffRequired,
        firstOffDurationMinutes: assignment.firstOffDurationMinutes,
        firstOffCost: assignment.firstOffCost,
        firstOffStatus: assignment.firstOffStatus,
        schedulingStatus: assignment.schedulingStatus,
        job: assignment.job,
      });
      applyResolvedFirstOffToAssignment(assignment, fo);
      if ((assignment.setupTimeMinutes && assignment.setupTimeMinutes > 0) || (fo.required && fo.status !== "approved")) {
        assignment.schedulingStatus = "setup_ready";
      } else {
        assignment.schedulingStatus = "running";
        assignment.actualStartTime = new Date();
        assignment.startedAt = new Date();
      }

      // Mark notification as sent
      assignment.nextTaskReadyNotificationSent = true;

      await transactionalEntityManager.save(assignment);

      // Send notification to all users
      const users = await userRepo.find({ select: ["id"] });

      if (users.length > 0) {
        const jobTitle =
          assignment.job?.item?.itemTitle ||
          assignment.job?.job_notes?.match(/Operation:\s*(.+?)\s*\(/)?.[1] ||
          "Task";

        const machineName = assignment.machine?.name || "Machine";

        const message = `✅ Task "${jobTitle}" completed. Next task is ready to start on ${machineName}.`;

        const notifications = users.map((user) =>
          notificationRepo.create({
            userId: user.id,
            message,
            type: "next_task_ready",
            icon: "✅",
            meta: {
              assignmentId: assignment.id,
              machineId: machineId,
              jobId: assignment.job?.id,
              action: "next_task_ready",
            },
          })
        );

        await notificationRepo.save(notifications);

        console.log(
          `[TaskCompletion] Prepared next task ${assignment.id} for machine ${machineId}. Notified ${users.length} user(s).`
        );
      }
    });

    // Return updated task
    const updatedTask = await assignmentRepo.findOne({
      where: { id: nextTask.id },
      relations: ["job", "machine"],
    });

    return updatedTask;
  }

  /**
   * Start the next task (called when user confirms)
   */
  static async startNextTask(assignmentId: number, userId?: number): Promise<void> {
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const now = new Date();

    try {
      await ensureResponsibleAvailableForAssignment(assignmentId);
    } catch (e) {
      console.warn("[TaskCompletion] leave reassignment before startNextTask skipped:", e);
    }

    let precheck = await assignmentRepo.findOne({
      where: { id: assignmentId },
      relations: ["job", "job.item", "machine"],
    });
    if (!precheck) {
      throw new Error(`Assignment ${assignmentId} not found`);
    }

    if (
      precheck.isSetupBroken &&
      precheck.schedulingStatus !== "pending" &&
      precheck.schedulingStatus !== "completed" &&
      precheck.schedulingStatus !== "cancelled"
    ) {
      const healed = await this.healStaleBrokenAssignment(assignmentId);
      if (healed) precheck = healed;
    }

    const toolBlock = getActiveToolBreakageBlock(precheck.notes);
    if (toolBlock?.isBlocked) {
      throw new Error(`Operation is locked due to broken tool (${toolBlock.toolName || "Tool"}). A replacement tool must be assigned by Admin before resuming.`);
    }
    await assertNoHaltingMachineIssue(precheck, "start setup");
    await assertResourcesAllocatedForShopFloor(AppDataSource.manager, precheck, "setup");

    if (
      precheck.schedulingStatus !== "setup_ready" &&
      precheck.schedulingStatus !== "pending" &&
      precheck.schedulingStatus !== "scheduled" &&
      precheck.schedulingStatus !== "setup_pending"
    ) {
      throw new Error(
        `Cannot start task with status ${precheck.schedulingStatus}. Must be setup_ready, pending, scheduled, or setup_pending.`
      );
    }
    if (precheck.machine?.id) {
      const queue = await TaskQueueService.buildMachineQueue(precheck.machine.id);
      await assertQueueRunnable(precheck, queue, "start");
      await assertMachineNotOccupiedByOtherJob(precheck, "start");
    }

    await assertUserCanOperateAssignment(userId, precheck, { phase: "setup" });

    let startedAssignment: JobScheduleAssignment | null = null;

    await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
      const assignment = await transactionalEntityManager.findOne(JobScheduleAssignment, {
        where: { id: assignmentId },
        relations: ["job", "job.item", "machine"],
      });

      if (!assignment) {
        throw new Error(`Assignment ${assignmentId} not found`);
      }

      await assertFreeIssueMaterialReadyForOperation(transactionalEntityManager, assignment, "setup");
      await assertResourcesAllocatedForShopFloor(transactionalEntityManager, assignment, "setup");

      // Only allow starting if status is setup_ready or pending
      if (
        assignment.schedulingStatus !== "setup_ready" &&
        assignment.schedulingStatus !== "pending" &&
        assignment.schedulingStatus !== "scheduled" &&
        assignment.schedulingStatus !== "setup_pending"
      ) {
        throw new Error(
          `Cannot start task with status ${assignment.schedulingStatus}. Must be setup_ready, pending, scheduled, or setup_pending.`
        );
      }

      if (assignment.isSetupBroken) {
        assignment.isSetupBroken = false;
      }

      // Heal stale First-Off flags before deciding setup vs labor.
      const fo = resolveAssignmentFirstOff({
        firstOffRequired: assignment.firstOffRequired,
        firstOffDurationMinutes: assignment.firstOffDurationMinutes,
        firstOffCost: assignment.firstOffCost,
        firstOffStatus: assignment.firstOffStatus,
        schedulingStatus: assignment.schedulingStatus,
        job: assignment.job,
      });
      applyResolvedFirstOffToAssignment(assignment, fo);

      // Setup is done only after Complete Setup (or labor already started) — not merely
      // because planned setup minutes are 0. Otherwise "Start setup" with 0 planned
      // minutes incorrectly jumps to the labor/FO gate and blocks the machinist.
      const isSetupDone =
        isSetupAwaitingLabor(assignment) ||
        !!assignment.actualOperationStartTime ||
        priorSegmentSetupIsComplete(assignment.notes, assignment.schedulingStatus);

      if (!isSetupDone) {
        assignment.schedulingStatus = "setup_ready";
        assignment.actualOperationStartTime = null;
        if (!assignment.actualSetupStartTime) {
          assignment.actualSetupStartTime = now;
        }
        if (!assignment.actualStartTime) {
          assignment.actualStartTime = now;
        }
      } else {
        if (fo.required && fo.status !== "approved") {
          throw new Error(
            `Cannot start labor: First-Off inspection is required and currently in status "${fo.status}". An Admin or Director must approve the First-Off before labor can begin.`
          );
        }
        assignment.schedulingStatus = "running";
        if (!assignment.actualOperationStartTime) {
          assignment.actualOperationStartTime = now;
        }
      }

      if (!assignment.actualStartTime) {
        assignment.actualStartTime = now;
      }
      if (!assignment.startedAt) {
        assignment.startedAt = now;
      }

      const startPhase = !isSetupDone ? "setup" : "labor";
      await recordActiveOperator(assignment, userId, {
        assignSetupResponsible: startPhase === "setup",
      });
      const activeOp = getActiveOperatorFromNotes(assignment.notes);
      if (startPhase === "labor") {
        assignment.notes = recordSessionStop(assignment.notes, "completed", now);
      }
      assignment.notes = recordSessionStart(assignment.notes, startPhase, activeOp.name, userId, now);

      // Recalculate completion time
      const completionTime = TaskTimerService.calculateTaskCompletionTime(assignment);
      if (completionTime) {
        assignment.estimatedCompletionTime = completionTime;
      }

      if (startPhase === "labor" && assignment.job?.id) {
        const job =
          assignment.job ??
          (await transactionalEntityManager.findOne(SalesOrderItemJob, {
            where: { id: assignment.job.id },
          }));
        if (job) {
          const { applySetupPieceCreditOnce } = await import("./foRunPieceCreditService");
          const { isZeroRunShopFloorAssignment } = await import("./operationTimePlan");
          if (isZeroRunShopFloorAssignment(assignment) && applySetupPieceCreditOnce(assignment, job)) {
            await transactionalEntityManager.save(job);
          }
        }
      }

      await transactionalEntityManager.save(assignment);
      startedAssignment = assignment;

      console.log(`[TaskCompletion] Task ${assignmentId} started by user ${userId}`);
    });

    if (startedAssignment) {
      const sa = startedAssignment as JobScheduleAssignment;
      // Sync operation status outside transaction to avoid lock-wait contention
      if (sa.job?.id) {
        try {
          await JobStatusSyncService.syncOperationStatus(sa.job.id, "running");
        } catch (e) {
          console.warn("[TaskCompletion] syncOperationStatus non-fatal error:", e);
        }
      }

      // Sync sales order status when operation starts outside transaction
      if (sa.job?.item?.salesOrder?.id) {
        try {
          await SalesOrderStatusSyncService.syncOnOperationStart(
            sa.job.item.salesOrder.id
          );
        } catch (e) {
          console.warn("[TaskCompletion] syncOnOperationStart non-fatal error:", e);
        }
      }
    }

    // If start skipped setup and planned runtime is 0, complete immediately
    const started = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
      where: { id: assignmentId },
    });
    if (started && TaskTimerService.hasPlannedRuntimeElapsed(started)) {
      await this.completeTask(assignmentId);
      console.log(
        `[TaskCompletion] Task ${assignmentId} auto-completed on start (planned runtime is 0)`
      );
    }
  }

  /**
   * Mark setup as complete without starting runtime.
   * User clicked "Mark as Finished" but chose not to start runtime yet.
   * Stays in setup_ready; UI will show "Start Runtime" button.
   */
  static async markSetupComplete(
    assignmentId: number,
    options?: {
      actualSetupMinutes?: number;
      actualSetupSeconds?: number;
      actualSetupStartTime?: Date;
      actualSetupEndTime?: Date;
      userId?: number;
    }
  ): Promise<void> {
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const now = new Date();

    const assignment = await assignmentRepo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });

    if (!assignment) {
      throw new Error(`Assignment ${assignmentId} not found`);
    }

    await assertFreeIssueMaterialReadyForOperation(AppDataSource.manager, assignment, "setup");
    await assertResourcesAllocatedForShopFloor(AppDataSource.manager, assignment, "setup");

    if (assignment.schedulingStatus !== "setup_ready") {
      throw new Error(
        `Cannot mark setup complete: status is ${assignment.schedulingStatus}. Must be setup_ready.`
      );
    }

    const toolBlock = getActiveToolBreakageBlock(assignment.notes);
    if (toolBlock?.isBlocked) {
      throw new Error(
        `Cannot complete setup: Operation is locked due to broken tool (${toolBlock.toolName || "Tool"}). Admin must provide a replacement before continuing.`
      );
    }
    await assertNoHaltingMachineIssue(assignment, "complete setup");

    await assertUserCanOperateAssignment(options?.userId, assignment, { phase: "setup" });

    if (getPendingTimeAppeal(assignment.notes, "Setup")) {
      throw new Error(
        "Setup is locked while a time adjustment appeal is waiting for line manager approval."
      );
    }

    if (options?.actualSetupStartTime) {
      assignment.actualSetupStartTime = options.actualSetupStartTime;
      if (!assignment.actualStartTime) assignment.actualStartTime = options.actualSetupStartTime;
      if (!assignment.startedAt) assignment.startedAt = options.actualSetupStartTime;
    }

    if (options?.actualSetupEndTime) {
      assignment.actualEndTime = options.actualSetupEndTime;
    }

    let meta: Record<string, unknown> = {};
    try {
      if (assignment.notes) meta = JSON.parse(assignment.notes);
    } catch {
      /* ignore */
    }

    const p = (meta._pause || {}) as { totalPausedMs?: number; pausedAt?: string };
    let totalPausedMs = p.totalPausedMs || 0;
    if (p.pausedAt) {
      totalPausedMs += now.getTime() - new Date(p.pausedAt).getTime();
    }
    const setupStart =
      assignment.actualSetupStartTime || assignment.actualStartTime || assignment.scheduledStartTime;

    if (options?.actualSetupSeconds != null && Number(options.actualSetupSeconds) >= 0) {
      const setupSec = normalizeWholeSeconds(options.actualSetupSeconds);
      meta._setupActualMinutesEntered = Math.round(setupSec / 60);
      meta._setupElapsedSeconds = setupSec;
    } else if (options?.actualSetupMinutes != null && Number(options.actualSetupMinutes) >= 0) {
      const setupMin = normalizeWholeMinutes(options.actualSetupMinutes);
      const setupSec = setupMin * 60;
      meta._setupActualMinutesEntered = setupMin;
      meta._setupElapsedSeconds = setupSec;
    } else if (setupStart && meta._setupElapsedSeconds == null) {
      const actualElapsed = Math.max(
        0,
        Math.floor((now.getTime() - new Date(setupStart).getTime() - totalPausedMs) / 1000)
      );
      meta._setupActualMinutesEntered = Math.round(actualElapsed / 60);
      meta._setupElapsedSeconds = actualElapsed;
    }

    const confirmedSetupSec = Math.max(0, Number(meta._setupElapsedSeconds ?? 0) || 0);

    const finishMeta = meta;
    finishMeta._setupCompletedAt = now.toISOString();
    finishMeta._pausedMsAtRuntimeStart = totalPausedMs;
    const setupOperator = getActiveOperatorFromNotes(assignment.notes);
    if (setupOperator.id) {
      finishMeta._setupCompletedByUserId = setupOperator.id;
      finishMeta._setupResponsibleUserId = setupOperator.id;
    } else if (assignment.responsibleUserId) {
      finishMeta._setupCompletedByUserId = assignment.responsibleUserId;
      finishMeta._setupResponsibleUserId = assignment.responsibleUserId;
    }
    // Close the live setup session now with the confirmed duration. Otherwise starting labor
    // later closes it by wall-clock and that inflated time wrongly appears as PRIOR.
    assignment.notes = JSON.stringify(finishMeta);
    assignment.notes = recordSessionStop(assignment.notes, "completed", now);
    if (confirmedSetupSec >= 0) {
      const closedMeta = parseAssignmentNotes(assignment.notes);
      const history = Array.isArray(closedMeta._timeSessionsLog)
        ? [...(closedMeta._timeSessionsLog as Array<Record<string, unknown>>)]
        : [];
      for (let i = history.length - 1; i >= 0; i--) {
        const row = history[i];
        if (row?.phase === "setup" && row?.status === "completed") {
          history[i] = { ...row, durationSeconds: confirmedSetupSec, endedAt: now.toISOString() };
          break;
        }
      }
      assignment.notes = JSON.stringify({ ...closedMeta, _timeSessionsLog: history });
    }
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

    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    if (assignment.job?.id) {
      const job =
        assignment.job.id != null
          ? assignment.job
          : await jobRepo.findOne({ where: { id: assignment.job.id } });
      if (job && !fo.required) {
        const { applySetupPieceCreditOnce } = await import("./foRunPieceCreditService");
        const { isZeroRunShopFloorAssignment } = await import("./operationTimePlan");
        // Qty=1 (zero planned run pieces): do not credit produced_qty on setup alone —
        // credit when labor/runtime starts so the op is not marked complete early.
        if (!isZeroRunShopFloorAssignment(assignment)) {
          if (applySetupPieceCreditOnce(assignment, job)) {
            await jobRepo.save(job);
          }
        }
      }
    }

    await assignmentRepo.save(assignment);

    console.log(`[TaskCompletion] Task ${assignmentId} setup marked complete (runtime not started)`);

    await rollupProductionJobLaborCostForAssignment(assignment);

    const refreshed = await assignmentRepo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine", "job.item"],
    });
    if (refreshed?.machine?.id) {
      const plannedMin = refreshed.setupTimeMinutes || 0;
      const actualMin =
        options?.actualSetupSeconds != null
          ? Math.round(normalizeWholeSeconds(options.actualSetupSeconds) / 60)
          : options?.actualSetupMinutes != null
            ? normalizeWholeMinutes(options.actualSetupMinutes)
            : plannedMin;
      void JobStatusNotificationService.broadcastJobStatusChange(refreshed, "setup_complete", {
        message: plannedMin
          ? `Setup finished for Job #${refreshed.job?.id ?? assignmentId} on ${refreshed.machine.name} (planned ${plannedMin} min, actual ${actualMin} min). Waiting for labor to start runtime.`
          : `Setup finished for Job #${refreshed.job?.id ?? assignmentId} on ${refreshed.machine.name}. Waiting for labor to start runtime.`,
        type: "setup_complete",
        icon: "🛠️",
      }).catch((err) => console.error("[TaskCompletion] Setup-complete notification failed", err));
    }

    try {
      await this.tryAutoFinishZeroRunLabor(assignmentId, options?.userId);
    } catch (autoErr) {
      console.warn("[TaskCompletion] zero-run auto finish skipped:", autoErr);
    }
  }

  /**
   * Auto-finishing zero-run labor is disabled: even for qty = 1 (or 0 planned runtime),
   * setup only credits the setup piece and runtime must be started and stopped manually.
   */
  static async tryAutoFinishZeroRunLabor(
    _assignmentId: number,
    _userId?: number
  ): Promise<boolean> {
    return false;
  }

  /**
   * Finish setup and start runtime (transition setup_ready → running)
   */
  static async finishSetupAndStartRuntime(assignmentId: number, userId?: number): Promise<void> {
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const now = new Date();

    await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
      const assignment = await transactionalEntityManager.findOne(JobScheduleAssignment, {
        where: { id: assignmentId },
        relations: ["job", "machine", "job.item", "job.item.salesOrder"],
      });

      if (!assignment) {
        throw new Error(`Assignment ${assignmentId} not found`);
      }

      await assertFreeIssueMaterialReadyForOperation(transactionalEntityManager, assignment, "runtime");
      await assertResourcesAllocatedForShopFloor(transactionalEntityManager, assignment, "runtime");

      await assertUserCanOperateAssignment(userId, assignment, { phase: "labor" });

      const toolBlock = getActiveToolBreakageBlock(assignment.notes);
      if (toolBlock?.isBlocked) {
        throw new Error(`Cannot start labor: Operation is locked due to broken tool (${toolBlock.toolName || "Tool"}). A replacement tool must be assigned by Admin before resuming.`);
      }
      await assertNoHaltingMachineIssue(assignment, "start labor");

      const fo = resolveAssignmentFirstOff({
        firstOffRequired: assignment.firstOffRequired,
        firstOffDurationMinutes: assignment.firstOffDurationMinutes,
        firstOffCost: assignment.firstOffCost,
        firstOffStatus: assignment.firstOffStatus,
        schedulingStatus: assignment.schedulingStatus,
        job: assignment.job,
      });
      applyResolvedFirstOffToAssignment(assignment, fo);
      if (fo.required && fo.status !== "approved") {
        throw new Error(
          `Cannot start labor: First-Off inspection is required and currently in status "${fo.status}". An Admin or Director must approve the First-Off before labor can begin.`
        );
      }

      if (assignment.schedulingStatus !== "setup_ready") {
        throw new Error(
          `Cannot finish setup: status is ${assignment.schedulingStatus}. Must be setup_ready.`
        );
      }

      await assertMachineNotOccupiedByOtherJob(assignment, "start labor on");

      let meta: Record<string, unknown> = {};
      try {
        if (assignment.notes) meta = JSON.parse(assignment.notes);
      } catch {
        /* ignore */
      }
      const p = (meta._pause || {}) as { totalPausedMs?: number; pausedAt?: string; pauseCount?: number };
      let totalPausedMs = p.totalPausedMs || 0;
      if (p.pausedAt) {
        totalPausedMs += now.getTime() - new Date(p.pausedAt).getTime();
      }
      // Clear any in-progress pause when entering runtime so labor starts cleanly at 0
      if (p.pausedAt) {
        meta._pause = { totalPausedMs, pauseCount: p.pauseCount || 0 };
      }
      const setupStart =
        assignment.actualSetupStartTime || assignment.actualStartTime || assignment.scheduledStartTime;
      if (setupStart && meta._setupElapsedSeconds == null) {
        const actualElapsed = Math.max(
          0,
          Math.floor((now.getTime() - new Date(setupStart).getTime() - totalPausedMs) / 1000)
        );
        meta._setupElapsedSeconds = actualElapsed;
      }
      if (!meta._setupCompletedAt) {
        meta._setupCompletedAt = now.toISOString();
      }
      meta._pausedMsAtRuntimeStart = totalPausedMs;
      assignment.notes = JSON.stringify(meta);

      assignment.schedulingStatus = "running";
      assignment.actualOperationStartTime = now;

      await recordActiveOperator(assignment, userId);
      const activeOp = getActiveOperatorFromNotes(assignment.notes);
      assignment.notes = recordSessionStop(assignment.notes, "completed", now);
      assignment.notes = recordSessionStart(assignment.notes, "labor", activeOp.name, userId, now);

      const completionTime = TaskTimerService.calculateTaskCompletionTime(assignment);
      if (completionTime) {
        assignment.estimatedCompletionTime = completionTime;
      }

      if (assignment.job?.id) {
        const job =
          assignment.job ??
          (await transactionalEntityManager.findOne(SalesOrderItemJob, {
            where: { id: assignment.job.id },
          }));
        if (job) {
          const { applySetupPieceCreditOnce } = await import("./foRunPieceCreditService");
          const { isZeroRunShopFloorAssignment } = await import("./operationTimePlan");
          if (isZeroRunShopFloorAssignment(assignment) && applySetupPieceCreditOnce(assignment, job)) {
            await transactionalEntityManager.save(job);
          }
        }
      }

      await transactionalEntityManager.save(assignment);
      console.log(`[TaskCompletion] Task ${assignmentId} setup finished, runtime started`);
    });

    try {
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item", "job.item.salesOrder", "machine"],
      });
      if (assignment?.job?.id) {
        await JobStatusSyncService.syncOperationStatus(assignment.job.id, "running");
      }
      if (assignment?.job?.item?.salesOrder?.id) {
        await SalesOrderStatusSyncService.syncOnOperationStart(
          assignment.job.item.salesOrder.id
        );
      }
    } catch (e) {
      console.warn("[TaskCompletion] finishSetup sync non-fatal error:", e);
    }

    // Runtime must remain active until manually stopped/completed by the machinist,
    // even when planned/remaining runtime is 0 (e.g., qty = 1 under FO_RUN_PIECE_RULE).
    const assignment = await assignmentRepo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine", "job.item"],
    });
    if (assignment?.machine?.id) {
      await JobStatusNotificationService.broadcastJobStatusChange(assignment, "running", {
        message: `Job #${assignment.job?.id ?? ""} status changed to Runtime Running on ${assignment.machine?.name || "Machine"}.`,
      });
    }
  }

  static async pauseTask(
    assignmentId: number,
    userId?: number,
    options?: { reason?: "operator" | "safety_halt" }
  ): Promise<void> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const now = new Date();
    const safetyHalt = options?.reason === "safety_halt";

    const assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });

    if (!assignment) {
      throw new Error(`Assignment ${assignmentId} not found`);
    }

    if (!safetyHalt) {
      await assertFreeIssueMaterialReadyForOperation(AppDataSource.manager, assignment, "resume");
    }

    if (assignment.schedulingStatus !== "setup_ready" && assignment.schedulingStatus !== "running") {
      throw new Error(`Cannot pause: status is ${assignment.schedulingStatus}. Must be setup_ready or running.`);
    }

    if (getPendingTimeAppeal(assignment.notes, "Setup")) {
      throw new Error("Setup is locked while a time adjustment appeal is awaiting line manager approval.");
    }
    if (getPendingTimeAppeal(assignment.notes, "Labor")) {
      throw new Error("Labor is locked while a time adjustment appeal is awaiting line manager approval.");
    }

    if (!safetyHalt) {
      const pausePhase =
        assignment.schedulingStatus === "running" || assignment.actualOperationStartTime
          ? "labor"
          : "setup";
      await assertUserCanOperateAssignment(userId, assignment, { phase: pausePhase });
    }

    let meta: Record<string, unknown> = {};
    try {
      if (assignment.notes) meta = JSON.parse(assignment.notes);
    } catch {
      /* ignore */
    }
    const prevPause = (meta._pause || {}) as { pausedAt?: string; totalPausedMs?: number; pauseCount?: number };
    const pauseCount = (prevPause.pauseCount || assignment.pauseCount || 0) + 1;
    meta._pause = { pausedAt: now.toISOString(), totalPausedMs: prevPause.totalPausedMs || 0, pauseCount };
    if (safetyHalt) {
      meta._safetyHaltAt = now.toISOString();
      if (userId) meta._safetyHaltByUserId = userId;
    }
    // Safety halt must not steal the active operator — only they can resume later.
    if (userId && !safetyHalt) {
      await recordActiveOperator(assignment, userId);
    }
    assignment.notes = JSON.stringify(meta);
    assignment.notes = recordSessionStop(assignment.notes, "paused", now);
    assignment.schedulingStatus = "paused";
    await repo.save(assignment);

    if (assignment.job) {
      await JobStatusSyncService.syncOperationStatus(assignment.job.id, "paused");
    }

    console.log(
      `[TaskCompletion] Task ${assignmentId} paused${safetyHalt ? " (safety halt)" : ""}`
    );
  }

  static async resumeTask(assignmentId: number, userId?: number): Promise<void> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const now = new Date();

    const assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });

    if (!assignment) {
      throw new Error(`Assignment ${assignmentId} not found`);
    }

    if (assignment.schedulingStatus !== "paused") {
      throw new Error(`Cannot resume: status is ${assignment.schedulingStatus}. Must be paused.`);
    }

    if (getPendingTimeAppeal(assignment.notes, "Setup")) {
      throw new Error("Setup is locked while a time adjustment appeal is awaiting line manager approval.");
    }
    if (getPendingTimeAppeal(assignment.notes, "Labor")) {
      throw new Error("Labor is locked while a time adjustment appeal is awaiting line manager approval.");
    }

    const setupDone = isSetupCompleteOnAssignment(assignment);
    const resumePhase: "setup" | "labor" =
      assignment.actualOperationStartTime || setupDone ? "labor" : "setup";
    await assertUserCanOperateAssignment(userId, assignment, { phase: resumePhase });

    if (resumePhase === "labor") {
      const fo = resolveAssignmentFirstOff({
        firstOffRequired: assignment.firstOffRequired,
        firstOffDurationMinutes: assignment.firstOffDurationMinutes,
        firstOffCost: assignment.firstOffCost,
        firstOffStatus: assignment.firstOffStatus,
        schedulingStatus: assignment.schedulingStatus,
        job: assignment.job,
      });
      applyResolvedFirstOffToAssignment(assignment, fo);
      if (fo.required && fo.status !== "approved") {
        throw new Error(
          `Cannot start labor: First-Off inspection is required and currently in status "${fo.status}". An Admin or Director must approve the First-Off before labor can begin.`
        );
      }
    }

    const toolBlock = getActiveToolBreakageBlock(assignment.notes);
    if (toolBlock?.isBlocked) {
      throw new Error(`Operation is locked due to broken tool (${toolBlock.toolName || "Tool"}). A replacement tool must be assigned by Admin before resuming.`);
    }
    await assertNoHaltingMachineIssue(assignment, "resume");
    await assertResourcesAllocatedForShopFloor(AppDataSource.manager, assignment, "resume");

    if (assignment.machine?.id) {
      const queue = await TaskQueueService.buildMachineQueue(assignment.machine.id);
      await assertQueueRunnable(assignment, queue, "resume");
      await assertMachineNotOccupiedByOtherJob(assignment, "resume");
    }

    if (userId) {
      await recordActiveOperator(assignment, userId);
    }

    let meta: Record<string, unknown> = {};
    try {
      if (assignment.notes) meta = JSON.parse(assignment.notes);
    } catch {
      /* ignore */
    }
    const p = (meta._pause || {}) as { pausedAt?: string; totalPausedMs?: number; pauseCount?: number };
    let totalPausedMs = p.totalPausedMs || 0;
    if (p.pausedAt) {
      totalPausedMs += now.getTime() - new Date(p.pausedAt).getTime();
    }
    const pauseCount = p.pauseCount ?? assignment.pauseCount ?? 0;
    meta._pause = { totalPausedMs, pauseCount };
    assignment.notes = JSON.stringify(meta);
    const sessionPhase = resumePhase;
    const activeOp = getActiveOperatorFromNotes(assignment.notes);
    if (resumePhase === "labor" && !assignment.actualOperationStartTime) {
      assignment.actualOperationStartTime = now;
    }
    assignment.notes = recordSessionStart(assignment.notes, sessionPhase, activeOp.name, userId, now);
    assignment.pauseCount = pauseCount;
    assignment.totalPauseDurationMinutes = Math.round(totalPausedMs / 60000);
    assignment.schedulingStatus = resumePhase === "labor" ? "running" : "setup_ready";
    await repo.save(assignment);

    if (assignment.job) {
      await JobStatusSyncService.syncOperationStatus(assignment.job.id, assignment.schedulingStatus as "running");
    }

    console.log(`[TaskCompletion] Task ${assignmentId} resumed`);
  }

  /**
   * Break marked completed by legacy split-on-break while units remain — restore to pending queue.
   */
  static needsMiscompletedBreakHeal(assignment: JobScheduleAssignment): boolean {
    const meta = parseAssignmentNotes(assignment.notes);
    const assignedCap = Number(assignment.assignedQuantity || 0);
    const ordered = Number(assignment.job?.ordered_qty || 0);
    const produced = Number(assignment.job?.produced_qty || 0);

    if (assignment.schedulingStatus !== "completed") return false;

    // Switched part cards and cards with switched quantities manage their own batch lifecycle
    if (
      assignment.productionPartId != null ||
      Boolean(meta._switchedPart || meta._productionPartTag || meta._switchedOutQty)
    ) {
      return false;
    }

    // Card completed its assigned capacity
    if (assignedCap > 0 && produced >= assignedCap) return false;

    const targetQty = Math.max(assignedCap, ordered, 1);
    if (produced <= 0) return false;
    if (produced >= targetQty) return false;

    const hasBreakHistory =
      Boolean(meta._brokenAt) ||
      Number(meta._historicSetupSeconds || 0) > 0 ||
      Number(meta._historicLaborSeconds || 0) > 0;

    if (hasBreakHistory) return true;

    // Legacy split-on-break: job shrunk to produced count but assignment still carries full batch qty
    if (assignedCap > ordered && produced === ordered) return true;

    return false;
  }

  static async healMiscompletedBreakAssignment(
    assignmentId: number
  ): Promise<JobScheduleAssignment | null> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    let assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });
    if (!assignment || !this.needsMiscompletedBreakHeal(assignment)) {
      return assignment;
    }

    const assignedCap = Number(assignment.assignedQuantity || 0);
    const ordered = Number(assignment.job?.ordered_qty || 0);
    const produced = Number(assignment.job?.produced_qty || 0);
    const targetQty = Math.max(assignedCap, ordered, 1);
    const remainderQty = Math.max(0, targetQty - produced);

    assignment.schedulingStatus = "pending";
    assignment.isSetupBroken = true;
    assignment.completedAt = null;
    assignment.actualEndTime = null;

    if (assignment.job) {
      if (assignment.job.ordered_qty < targetQty) {
        assignment.job.ordered_qty = targetQty;
      }
      assignment.job.status = "Active";
      await jobRepo.save(assignment.job);
    }

    await repo.save(assignment);

    if (assignment.machine?.id && assignment.job?.job_notes && remainderQty > 0) {
      const orphans = await repo.find({
        where: {
          machine: { id: assignment.machine.id },
          schedulingStatus: In(["pending", "scheduled", "setup_pending"]),
          id: Not(assignment.id),
        },
        relations: ["job"],
      });
      for (const orphan of orphans) {
        if (
          orphan.job?.job_notes === assignment.job!.job_notes &&
          Number(orphan.job?.produced_qty || 0) === 0 &&
          Number(orphan.job?.ordered_qty || 0) === remainderQty
        ) {
          orphan.schedulingStatus = "cancelled";
          await repo.save(orphan);
          if (orphan.job) {
            orphan.job.status = "Cancelled";
            await jobRepo.save(orphan.job);
          }
          console.log(
            `[TaskCompletion] Cancelled orphan split assignment ${orphan.id} after healing ${assignmentId}`
          );
        }
      }
    }

    if (assignment.job?.id) {
      await JobStatusSyncService.syncOperationStatus(assignment.job.id, "pending");
    }

    console.log(
      `[TaskCompletion] Healed mis-completed break assignment ${assignmentId} → pending broken (${produced}/${targetQty} produced)`
    );

    return repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });
  }

  /** Heal all assignments wrongly completed after break-with-partial-production (scheduling board load). */
  static async healAllMiscompletedBreakAssignments(): Promise<number> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const rows = await repo.find({
      where: { schedulingStatus: "completed" },
      relations: ["job", "machine"],
      take: 200,
      order: { updatedAt: "DESC" },
    });
    let healed = 0;
    for (const row of rows) {
      if (!this.needsMiscompletedBreakHeal(row)) continue;
      const fixed = await this.healMiscompletedBreakAssignment(row.id);
      if (fixed?.schedulingStatus === "pending") healed += 1;
    }
    return healed;
  }

  /**
   * Fix assignments marked broken before finalize completed (still setup_ready/running/paused).
   */
  static async healStaleBrokenAssignment(assignmentId: number): Promise<JobScheduleAssignment | null> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    let assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });
    if (!assignment?.isSetupBroken) return assignment;
    if (assignment.schedulingStatus === "pending") return assignment;
    if (assignment.schedulingStatus === "completed" || assignment.schedulingStatus === "cancelled") {
      if (this.needsMiscompletedBreakHeal(assignment)) {
        return this.healMiscompletedBreakAssignment(assignmentId);
      }
      assignment.isSetupBroken = false;
      await repo.save(assignment);
      return assignment;
    }

    const meta = parseAssignmentNotes(assignment.notes);
    const pQty = Number(meta._breakProducedQty ?? 0) || 0;
    const sQty = Number(meta._breakScrappedQty ?? 0) || 0;

    if (assignment.schedulingStatus === "running" || assignment.schedulingStatus === "setup_ready") {
      try {
        await this.pauseTask(assignmentId);
      } catch {
        /* best effort */
      }
      assignment = await repo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine"],
      });
      if (!assignment) return null;
    }

    applyBreakPendingFinalize(assignment, pQty, sQty, new Date());
    await repo.save(assignment);
    if (assignment.job?.id) {
      await JobStatusSyncService.syncOperationStatus(assignment.job.id, "pending");
    }
    await rollupProductionJobLaborCostForAssignment(assignment);
    console.log(`[TaskCompletion] Healed stale broken assignment ${assignmentId} → pending`);
    return assignment;
  }

  /**
   * Break an in-progress setup or labor run: stop timers, persist session history, return job to pending queue.
   */
  static async breakOperationForQueue(
    assignmentId: number,
    producedQty: number,
    scrappedQty: number,
    userId?: number
  ): Promise<{ splitAssignment: JobScheduleAssignment | null }> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    let assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });

    if (!assignment) {
      throw new Error(`Assignment ${assignmentId} not found`);
    }

    const staleBroken =
      assignment.isSetupBroken &&
      assignment.schedulingStatus !== "pending" &&
      assignment.schedulingStatus !== "completed" &&
      assignment.schedulingStatus !== "cancelled";

    if (assignment.isSetupBroken && !staleBroken) {
      throw new Error("This operation is already broken and waiting in the queue.");
    }

    if (staleBroken) {
      assignment = await this.healStaleBrokenAssignment(assignmentId);
      if (!assignment) throw new Error(`Assignment ${assignmentId} not found`);
      return { splitAssignment: null };
    }

    const inLabor = Boolean(assignment.actualOperationStartTime);
    await assertUserCanOperateAssignment(userId, assignment, { phase: inLabor ? "labor" : "setup" });

    if (getPendingTimeAppeal(assignment.notes, "Setup") || getPendingTimeAppeal(assignment.notes, "Labor")) {
      throw new Error(
        "Cannot break while a time adjustment appeal is awaiting line manager approval."
      );
    }

    const breakable = new Set(["paused", "setup_ready", "running"]);
    if (!breakable.has(String(assignment.schedulingStatus))) {
      throw new Error("Break is only available while setup or labor is in progress.");
    }

    if (assignment.schedulingStatus === "running" || assignment.schedulingStatus === "setup_ready") {
      await this.pauseTask(assignmentId, userId);
      assignment = await repo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine"],
      });
      if (!assignment) {
        throw new Error(`Assignment ${assignmentId} not found`);
      }
    }

    if (assignment.schedulingStatus !== "paused") {
      throw new Error("Could not pause the job before breaking.");
    }

    const assignedQty = Math.max(1, Number(assignment.assignedQuantity || assignment.job?.ordered_qty || 1));
    const pQty = Math.max(0, Number(producedQty) || 0);
    const sQty = Math.max(0, Number(scrappedQty) || 0);

    if (pQty >= assignedQty) {
      throw new Error(
        "Produced quantity cannot be equal or greater than the quantity for this operation. Please mark as completed instead."
      );
    }

    const now = new Date();
    applyBreakPendingFinalize(assignment, pQty, sQty, now);

    await repo.save(assignment);
    if (assignment.job?.id) {
      await AppDataSource.getRepository(SalesOrderItemJob).save(assignment.job);
    }

    if (assignment.job?.id) {
      await JobStatusSyncService.syncOperationStatus(assignment.job.id, "pending");
    }

    await rollupProductionJobLaborCostForAssignment(assignment);

    if (assignment.machine?.id) {
      try {
        await TaskQueueService.buildMachineQueue(assignment.machine.id);
      } catch (e) {
        console.warn("[TaskCompletion] buildMachineQueue after break skipped:", e);
      }
    }

    console.log(
      `[TaskCompletion] Assignment ${assignmentId} broken (produced ${pQty}, setup historic ${parseAssignmentNotes(assignment.notes)._historicSetupSeconds}s)`
    );

    return { splitAssignment: null };
  }

  /**
   * Submit a time adjustment appeal without completing setup or labor.
   * Line manager approval is only triggered through this path (not normal time confirmation).
   */
  static async submitOperationTimeAppeal(
    assignmentId: number,
    payload: {
      phase: "Setup" | "Labor";
      clockSeconds: number;
      requestedSeconds: number;
      note: string;
      workDate?: string;
      workStartTime?: string;
      workEndTime?: string;
    },
    userId?: number
  ): Promise<void> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });

    if (!assignment) {
      throw new Error(`Assignment ${assignmentId} not found`);
    }

    if (assignment.schedulingStatus === "completed" || assignment.schedulingStatus === "cancelled") {
      throw new Error(`Cannot submit appeal: assignment is ${assignment.schedulingStatus}`);
    }

    await assertUserCanOperateAssignment(userId, assignment, {
      phase: payload.phase === "Setup" ? "setup" : "labor",
    });
 
    if ((!payload.requestedSeconds || payload.requestedSeconds <= 0) && payload.workStartTime && payload.workEndTime) {
      const parsed = calculateWorkDurationSeconds(payload.workStartTime, payload.workEndTime);
      if (parsed.seconds > 0) {
        payload.requestedSeconds = parsed.seconds;
      }
    }
    payload.requestedSeconds = normalizeWholeSeconds(payload.requestedSeconds);

    const noteParts = [payload.note.trim()];
    if (payload.workDate) noteParts.push(`Date: ${payload.workDate}`);
    if (payload.workStartTime && payload.workEndTime) {
      const reqMin = Math.round(payload.requestedSeconds / 60);
      const durLabel = reqMin >= 60
        ? `${Math.floor(reqMin / 60)}h${reqMin % 60 > 0 ? ` ${reqMin % 60}m` : ""}`
        : `${reqMin}m`;
      noteParts.push(`Worked: ${payload.workStartTime} – ${payload.workEndTime} (${durLabel})`);
    }
    const fullNote = noteParts.filter(Boolean).join("\n");
    const directorBypass = await userRoleBypassesOperationTimeApproval(userId);

    if (payload.phase === "Setup") {
      const plannedSec = Math.max(0, Number(assignment.setupTimeMinutes || 0) * 60);
      const appeal = {
        id: `ta-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        phase: "Setup" as const,
        plannedSeconds: plannedSec,
        clockSeconds: payload.clockSeconds,
        requestedSeconds: payload.requestedSeconds,
        note: fullNote || "Actual setup time differs from the routing plan.",
        status: "pending" as const,
        requestedByUserId: userId ?? null,
        requestedAt: new Date().toISOString(),
      };

      if (directorBypass && userId) {
        await applyTimeAdjustmentImmediately(assignment, appeal, userId);
      } else {
        await queueSetupTimeApproval(assignment, {
          plannedSeconds: plannedSec,
          requestedSeconds: payload.requestedSeconds,
          clockSeconds: payload.clockSeconds,
          note: fullNote,
          userId,
        });

        const now = new Date();
        let meta = parseAssignmentNotes(assignment.notes);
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
        await repo.save(assignment);
      }
    } else {
      const plannedSec = Math.max(0, Number(assignment.estimatedRuntimeMinutes || 0) * 60);
      const priorMeta = parseAssignmentNotes(assignment.notes);
      const priorRuntime = Number(priorMeta._runtimeActualSeconds ?? 0) || 0;
      const appeal = {
        id: `ta-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        phase: "Labor" as const,
        plannedSeconds: plannedSec,
        clockSeconds: payload.clockSeconds,
        requestedSeconds: payload.requestedSeconds,
        note: fullNote || "Actual labor time differs from the routing plan.",
        status: "pending" as const,
        requestedByUserId: userId ?? null,
        requestedAt: new Date().toISOString(),
        heldLaborCompletion: {
          priorRuntimeSeconds: priorRuntime,
          is_partial_completion: false,
        },
        priorRuntimeSeconds: priorRuntime,
      };

      if (directorBypass && userId) {
        await applyTimeAdjustmentImmediately(assignment, appeal, userId);
      } else {
        await queueLaborTimeApproval(assignment, {
          plannedSeconds: plannedSec,
          requestedSeconds: payload.requestedSeconds,
          clockSeconds: payload.clockSeconds,
          note: fullNote,
          userId,
          heldLaborCompletion: {
            priorRuntimeSeconds: priorRuntime,
            is_partial_completion: false,
          },
        });
        await repo.save(assignment);
      }
    }

    await rollupProductionJobLaborCostForAssignment(assignment);
  }

  /**
   * Complete a task with manual/backdated entry (for historical jobs completed outside the system)
   */
  static async completeTaskWithManualEntry(
    assignmentId: number,
    payload: {
      actual_start_time?: string;
      actual_end_time?: string;
      pause_count?: number;
      total_pause_duration_minutes?: number;
      actual_runtime_minutes?: number;
      actual_runtime_seconds?: number;
      produced_qty?: number;
      is_partial_completion?: boolean;
      time_appeal?: TimeAppealPayload;
    },
    userId?: number
  ): Promise<void> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    let completedJobId: number | null = null;
    let completedItemId: number | null = null;
    let completedSalesOrderId: number | null = null;

    const assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine", "job.item"],
    });

    if (!assignment) {
      throw new Error(`Assignment ${assignmentId} not found`);
    }

    if (payload.produced_qty != null && Number(payload.produced_qty) > 0) {
      await assertFreeIssueJobProgressReady(
        AppDataSource.manager,
        assignment.job?.id || assignmentId,
        isFreeIssueAssignmentJob(assignment),
        { schedulingStatus: assignment.schedulingStatus }
      );
    }

    if (assignment.schedulingStatus === "completed" || assignment.schedulingStatus === "cancelled") {
      throw new Error(`Cannot complete: assignment is already ${assignment.schedulingStatus}`);
    }

    const toolBlock = getActiveToolBreakageBlock(assignment.notes);
    if (toolBlock?.isBlocked) {
      throw new Error(
        `Cannot complete: Operation is locked due to broken tool (${toolBlock.toolName || "Tool"}). Admin must provide a replacement before completing.`
      );
    }
    await assertNoHaltingMachineIssue(assignment, "complete");
    await assertResourcesAllocatedForShopFloor(AppDataSource.manager, assignment, "complete");

    if (!assignment.actualOperationStartTime) {
      throw new Error(
        "Cannot complete: Run Time must be started (even briefly) before completing the operation. Completing Setup alone is not enough."
      );
    }

    if (userId) {
      const inLabor = Boolean(assignment.actualOperationStartTime);
      await assertUserCanOperateAssignment(userId, assignment, {
        phase: inLabor ? "labor" : "setup",
      });
    }

    // Ensure prior sequence operations are complete before allowing manual completion
    const routingLocks = await computeRoutingLockedStatus([assignment]);
    const lockInfo = routingLocks.get(assignment.id);
    if (lockInfo?.is_locked) {
      throw new Error(lockInfo.locked_reason || "Cannot complete operation while prior operation in sequence is incomplete.");
    }

    const startDt = payload.actual_start_time ? new Date(payload.actual_start_time) : assignment.actualStartTime || assignment.actualSetupStartTime || assignment.startedAt;
    const endDt = payload.actual_end_time ? new Date(payload.actual_end_time) : new Date();

    // Validate timestamps against prior operations in sequence
    await validateOperationTimestamps(assignment, startDt ?? undefined, endDt);

    const now = new Date();

    const isPartialEarly = payload.is_partial_completion === true;
    const batchQtyEarly =
      payload.produced_qty != null && payload.produced_qty > 0
        ? payload.produced_qty
        : assignment.assignedQuantity || 1;
    const runtimeSecondsEarly =
      payload.actual_runtime_seconds != null
        ? normalizeWholeSeconds(payload.actual_runtime_seconds)
        : payload.actual_runtime_minutes != null
          ? normalizeWholeMinutes(payload.actual_runtime_minutes) * 60
          : 0;

    if (!isPartialEarly && payload.time_appeal) {
      const directorBypass = await userRoleBypassesOperationTimeApproval(userId);
      if (!directorBypass) {
        const priorMeta = parseAssignmentNotes(assignment.notes);
        const priorRuntime = Number(priorMeta._runtimeActualSeconds ?? 0) || 0;
        const plannedSec = Math.max(0, Number(assignment.estimatedRuntimeMinutes || 0) * 60);
        await queueLaborTimeApproval(assignment, {
          plannedSeconds: plannedSec,
          requestedSeconds: payload.time_appeal.requestedSeconds,
          clockSeconds: payload.time_appeal.clockSeconds,
          note: payload.time_appeal.note,
          userId,
          heldLaborCompletion: {
            ...payload,
            batchQty: batchQtyEarly,
            priorRuntimeSeconds: priorRuntime,
            is_partial_completion: false,
          },
        });
        await repo.save(assignment);
        await rollupProductionJobLaborCostForAssignment(assignment);
        return;
      }
      payload = {
        ...payload,
        actual_runtime_seconds: payload.time_appeal.requestedSeconds,
        time_appeal: undefined,
      };
    }

    // Partial completion + time appeal: queue properly (do not write incomplete appeal rows).
    if (isPartialEarly && payload.time_appeal) {
      const directorBypass = await userRoleBypassesOperationTimeApproval(userId);
      if (!directorBypass) {
        const priorMeta = parseAssignmentNotes(assignment.notes);
        const priorRuntime = Number(priorMeta._runtimeActualSeconds ?? 0) || 0;
        const plannedSec = Math.max(0, Number(assignment.estimatedRuntimeMinutes || 0) * 60);
        await queueLaborTimeApproval(assignment, {
          plannedSeconds: plannedSec,
          requestedSeconds: payload.time_appeal.requestedSeconds,
          clockSeconds: payload.time_appeal.clockSeconds,
          note: payload.time_appeal.note,
          userId,
          heldLaborCompletion: {
            ...payload,
            batchQty: batchQtyEarly,
            priorRuntimeSeconds: priorRuntime,
            is_partial_completion: true,
          },
        });
        await repo.save(assignment);
        await rollupProductionJobLaborCostForAssignment(assignment);
        return;
      }
      payload = {
        ...payload,
        actual_runtime_seconds: payload.time_appeal.requestedSeconds,
        time_appeal: undefined,
      };
    }

    await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
      const isPartial = payload.is_partial_completion === true;
      const batchQty = payload.produced_qty != null && payload.produced_qty > 0
        ? payload.produced_qty
        : (assignment.assignedQuantity || 1);

      if (isPartial) {
        // Partial batch completion: record produced_qty, deduct from assignedQuantity, reset to setup_ready
        const remainingQty = Math.max(1, (assignment.assignedQuantity || 1) - batchQty);
        assignment.assignedQuantity = remainingQty;
        assignment.schedulingStatus = "setup_ready";
        assignment.actualOperationStartTime = null; // reset runtime timer for next batch
        assignment.notes = recordSessionStop(assignment.notes, "paused", now);
      } else {
        // Full completion or short-close
        assignment.schedulingStatus = "completed";
        assignment.actualEndTime = payload.actual_end_time ? new Date(payload.actual_end_time) : now;
        assignment.completedAt = payload.actual_end_time ? new Date(payload.actual_end_time) : now;
        assignment.notes = recordSessionStop(assignment.notes, "completed", now);
      }

      if (payload.actual_start_time) {
        const startDt = new Date(payload.actual_start_time);
        if (!isPartial) {
          assignment.actualOperationStartTime = startDt;
        }
        if (!assignment.actualSetupStartTime || assignment.actualSetupStartTime.getTime() > startDt.getTime()) {
          assignment.actualSetupStartTime = startDt;
        }
        assignment.actualStartTime = assignment.actualSetupStartTime;
      }
      if (!assignment.startedAt && assignment.actualStartTime) {
        assignment.startedAt = assignment.actualStartTime;
      } else if (!assignment.startedAt && assignment.actualSetupStartTime) {
        assignment.startedAt = assignment.actualSetupStartTime;
      }

      if (payload.pause_count != null) assignment.pauseCount = payload.pause_count;
      if (payload.total_pause_duration_minutes != null) assignment.totalPauseDurationMinutes = payload.total_pause_duration_minutes;
      if (payload.actual_runtime_seconds != null || payload.actual_runtime_minutes != null) {
        const runtimeSeconds =
          payload.actual_runtime_seconds != null
            ? normalizeWholeSeconds(payload.actual_runtime_seconds)
            : normalizeWholeMinutes(payload.actual_runtime_minutes) * 60;
        let meta: Record<string, unknown> = {};
        try {
          if (assignment.notes) meta = JSON.parse(assignment.notes);
        } catch {
          /* ignore */
        }
        const priorSeconds = Number(meta._runtimeActualSeconds ?? 0) || 0;
        const finalRuntimeSeconds = isPartial ? priorSeconds + runtimeSeconds : Math.max(priorSeconds, runtimeSeconds);
        meta._runtimeActualSeconds = finalRuntimeSeconds;
        assignment.notes = JSON.stringify(meta);
        // Seconds in notes are source of truth; do not floor positive sub-minute work up to 1.
        assignment.actualRuntimeMinutes =
          finalRuntimeSeconds > 0 ? Math.max(0, Math.round(finalRuntimeSeconds / 60)) : 0;
      }

      // time_appeal must go through queueLaborTimeApproval / queueSetupTimeApproval above.
      // Never write incomplete _timeAppeals rows (missing id / plannedSeconds) here.

      await transactionalEntityManager.save(assignment);

      // Credit op-job produced_qty for normal and switched-part completions so the
      // machinist UI (Units Produced / operationFullyComplete) reflects this card.
      if (assignment.job && !assignment.job.is_fully_subcontracted) {
        const job = await transactionalEntityManager.findOne(SalesOrderItemJob, {
          where: { id: assignment.job.id },
        });
        if (job) {
          job.produced_qty = isPartial
            ? (job.ordered_qty != null && Number(job.ordered_qty) > 0
                ? Math.min(Number(job.ordered_qty), (job.produced_qty || 0) + batchQty)
                : (job.produced_qty || 0) + batchQty)
            : creditProducedQtyForCompletedCard({
                currentProduced: job.produced_qty || 0,
                assignedQuantity: batchQty,
                notes: assignment.notes,
                orderedQty: job.ordered_qty,
              });
          await transactionalEntityManager.save(job);
        }
      }
      if (!isPartial) {
        // Split batches share one operation job. Do not close that job, or the
        // parent completion alarm, while another card on it is still open.
        let shouldSyncOpJob = true;
        if (assignment.job?.id) {
          const openSiblings = await transactionalEntityManager.count(JobScheduleAssignment, {
            where: {
              job: { id: assignment.job.id },
              id: Not(assignmentId),
              schedulingStatus: Not(In(["completed", "cancelled"])),
            },
          });
          shouldSyncOpJob = openSiblings === 0;
        }
        if (shouldSyncOpJob) {
          completedJobId = assignment.job?.id ?? null;
          completedItemId = assignment.job?.item?.id ?? null;
          completedSalesOrderId = assignment.job?.item?.salesOrder?.id ?? null;
        }
      }

      console.log(`[TaskCompletion] Task ${assignmentId} ${isPartial ? `partial batch (${batchQty} units) logged` : "completed"} by user ${userId}`);
    });

    const runPostCompletionSideEffects = async () => {
      if (completedJobId) {
        await JobStatusSyncService.syncOperationStatus(completedJobId, "completed");
      }

      if (completedItemId) {
        const completionStatus = await JobStatusSyncService.checkParentJobCompletion(completedItemId);
        if (completionStatus.allComplete && completionStatus.parentJobId) {
          await JobCompletionService.checkAndTriggerCompletionAlarm(completionStatus.parentJobId);
        }
      }

      if (completedSalesOrderId) {
        await SalesOrderStatusSyncService.syncOnAllJobsComplete(completedSalesOrderId);
      }
    };
    void runPostCompletionSideEffects().catch((err) =>
      console.error("[TaskCompletion] Post-completion side effects failed", err)
    );

    const updatedAssignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine", "job.item"],
    });
    if (updatedAssignment?.productionPartId && payload.is_partial_completion !== true) {
      try {
        const {
          advanceCompletedPartToNextOperation,
          creditParentJobWhenPartCompletesFinalOp,
        } = await import("./productionPartSwitchService");
        await advanceCompletedPartToNextOperation(updatedAssignment);
        await creditParentJobWhenPartCompletesFinalOp(updatedAssignment);
      } catch (partErr) {
        console.error("[TaskCompletion] Production part final credit failed", partErr);
      }
    }
    // When another batch on this operation is still open, the completion alarm does not run.
    // Still credit finished goods for a card that has reached the last operation.
    if (
      updatedAssignment?.job &&
      payload.is_partial_completion !== true &&
      !completedItemId
    ) {
      try {
        const { resolveNextMachinistOperation } = await import("./resolveNextMachinistOperation");
        const nextOp = await resolveNextMachinistOperation(updatedAssignment);
        if (!nextOp?.job_id) {
          const opJob = updatedAssignment.job;
          let parentId: number | null =
            opJob.job_type === "Production" ? opJob.id : opJob.parentJobId || null;
          if (!parentId && opJob.item?.id) {
            const parent = await jobRepo.findOne({
              where: { item: { id: opJob.item.id }, job_type: "Production" },
            });
            parentId = parent?.id ?? null;
          }
          if (parentId) {
            await JobCompletionService.updateParentProducedQty(parentId);
          }
        }
      } catch (fgErr) {
        console.error("[TaskCompletion] Final-operation finished goods credit failed", fgErr);
      }
    }
    if (updatedAssignment?.machine?.id) {
      void notifyOperationFinishedAndNextSteps(updatedAssignment).catch((err) =>
        console.error("[TaskCompletion] Completion notification failed", err)
      );
    }
    if (updatedAssignment) {
      await rollupProductionJobLaborCostForAssignment(updatedAssignment);
      try {
        const { maybeConsolidateNextOpAfterPriorOpFinished } = await import(
          "./productionPartSwitchService"
        );
        await maybeConsolidateNextOpAfterPriorOpFinished(updatedAssignment);
      } catch (consolidateErr) {
        console.warn("[TaskCompletion] Next-op remaining consolidate failed", consolidateErr);
      }
      if (payload.time_appeal) {
        const clockMin = Math.round(Number(payload.time_appeal.clockSeconds || 0) / 60);
        const reqMin = Math.round(Number(payload.time_appeal.requestedSeconds || 0) / 60);
        void JobStatusNotificationService.broadcastJobStatusChange(
          updatedAssignment,
          "time_appeal_pending",
          {
            type: "time_appeal",
            icon: "clock",
            message: `${payload.time_appeal.phase} time review requested on ${updatedAssignment.machine?.name || "machine"}: clocked ~${clockMin} min, entered ${reqMin} min. Reason: ${payload.time_appeal.note}`,
          }
        ).catch((err) => console.error("[TaskCompletion] Time appeal notification failed", err));
      }
    }
  }

  /**
   * Auto-freeze setup when planned setup minutes have elapsed (or plan is 0).
   * Does NOT start labor — machinist must start runtime manually.
   * Runs server-side even if the machinist closed the screen.
   */
  static async autoCompleteElapsedSetups(): Promise<number> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const candidates = await repo.find({
      where: { schedulingStatus: "setup_ready" },
      relations: ["job", "machine", "job.item"],
    });

    let count = 0;
    for (const assignment of candidates) {
      try {
        if (!TaskTimerService.hasPlannedSetupElapsed(assignment)) continue;

        let meta: Record<string, unknown> = {};
        try {
          if (assignment.notes) meta = JSON.parse(assignment.notes);
        } catch {
          /* ignore */
        }
        if (meta._setupCompletedAt) continue;

        await this.markSetupComplete(assignment.id);
        count += 1;
        const plannedMin = Number(assignment.setupTimeMinutes || 0);
        console.log(
          `[TaskCompletion] Auto-completed setup for assignment ${assignment.id}` +
          (plannedMin > 0 ? ` after ${plannedMin} planned minutes` : " (0 planned setup minutes)")
        );
      } catch (err: any) {
        console.error(
          `[TaskCompletion] autoCompleteElapsedSetups failed for ${assignment.id}:`,
          err?.message
        );
      }
    }
    return count;
  }

  static async takeoverTask(assignmentId: number, userId: number): Promise<void> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const assignment = await repo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });

    if (!assignment) {
      throw new Error(`Assignment ${assignmentId} not found`);
    }

    const setupStillRunning =
      !assignment.actualOperationStartTime &&
      !isSetupAwaitingLabor(assignment) &&
      (assignment.schedulingStatus === "setup_ready" || assignment.schedulingStatus === "paused");

    if (setupStillRunning) {
      const activeOp = getActiveOperatorFromNotes(assignment.notes);
      if (activeOp.id && activeOp.id !== userId) {
        throw new Error(
          `Only ${activeOp.name || "the machinist running setup"} can control this setup until it is marked complete.`
        );
      }
    }

    await recordActiveOperator(assignment, userId);
    assignment.responsibleUserId = userId;
    await repo.save(assignment);

    console.log(`[TaskCompletion] Task ${assignmentId} taken over by user ${userId}`);
  }
}
