import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { JobProductionPart } from "../entity/JobProductionPart";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Machine } from "../entity/Machine";
import { MachineWorkCategory } from "../entity/MachineWorkCategory";
import { Routing } from "../entity/Routing";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { JobStatusSyncService } from "../services/jobStatusSyncService";
import { JobCompletionService } from "../services/jobCompletionService";
import { TaskQueueService } from "../services/taskQueueService";
import { TaskTimerService } from "../services/taskTimerService";
import { TaskCompletionService, assertMachineNotOccupiedByOtherJob } from "../services/taskCompletionService";
import { ScheduleEtaService } from "../services/scheduleEtaService";
import { In, Not } from "typeorm";
import { User } from "../entity/User";
import {
  displayStatusForAssignment,
  getActiveOperatorFromNotes,
  getActiveMachineIssueFromNotes,
  getActiveMachineIssuesFromNotes,
  getMachineIssueHistoryFromNotes,
  getActiveToolBreakageBlock,
  getActiveToolBreakageAlert,
  getToolBreakageHistoryFromNotes,
  getLatestCommentFromNotes,
  isSetupAwaitingLabor,
  mergeAssignmentNotes,
  originalStatusLabel,
  parseAssignmentNotes,
  getBaselineProducedQty,
  getAssignedOperationQuantity,
  estimateProducedFromRuntimeElapsed,
  unitsFromProgressPercent,
} from "../services/schedulingAssignmentMeta";
import {
  applyActualRateOnMachineMove,
  applyCodedRatesToNewAssignment,
  snapshotActualHourlyRateOnRunning,
} from "../shared/assignmentHourlyRates";
import { notifyResourceTagOnMachineChange, getVisibleMachineIdsForUser, resolveResponsibleUserIdForMachine, getCandidateMachineIdsForUser, machinistCanViewAssignment, getTagsForResource } from "../services/workflow/resourceTagAccess";
import { describeLeaveAwareAssignment, ensureResponsibleAvailableForAssignment } from "../services/workflow/leaveJobRerouteService";
import { getTagMembersOrdered } from "../services/workflow/workflowAvailability";
import { JobStatusNotificationService } from "../services/jobStatusNotificationService";
import { resolveJobDisplayRef } from "../services/workflow/jobDisplayRef";
import { Notification } from "../entity/Notification";
import { computeRoutingLockedStatus, validateOperationTimestamps } from "../services/machinistRoutingLockService";
import { RoutingService } from "../services/routingService";
import { resolveAssignmentFirstOff, applyResolvedFirstOffToAssignment } from "../services/assignmentFirstOffResolver";
import {
  summarizeTimeApprovalForApi,
  userRoleBypassesOperationTimeApproval,
} from "../services/operationTimeApprovalService";
import { assertFreeIssueMaterialReadyForOperation } from "../services/freeIssueMaterialService";
import {
  isSubcontractAssignmentInProgress,
  subcontractPoDisplayLabel,
  subcontractPoProgressPercent,
} from "../utils/schedulingBoardFilters";
import { backfillMissingSchedulingAssignments } from "../services/schedulingAssignmentBackfillService";
import { unassignedReasonForCategoryJob } from "../services/schedulingCategoryBackfillService";

type MachinistAccessResult = { ok: false; status: number; message: string } | { ok: true };

async function ensureMachinistAccessToAssignment(req: Request, assignmentId: number): Promise<MachinistAccessResult> {
  const userId = (req as any).userId;
  const userRole = (req as any).userRole;
  if (!userId || userRole !== "machinist") return { ok: true };

  const { ownedMachineIds } = await getCandidateMachineIdsForUser(userId);

  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const assignment = await repo.findOne({ where: { id: assignmentId }, relations: ["machine"] });
  if (!assignment) return { ok: false, status: 404, message: "Assignment not found" };
  if (!(await machinistCanViewAssignment(userId, assignment, new Set(ownedMachineIds))))
    return { ok: false, status: 403, message: "Access denied to this assignment" };
  return { ok: true };
}

function isMachinistAccessError(r: MachinistAccessResult): r is { ok: false; status: number; message: string } {
  return !r.ok;
}

/** Same read, once per distinct key, a few at a time. Does not write. */
async function mapUniqueReads<T>(items: T[], fn: (item: T) => Promise<void>): Promise<void> {
  if (items.length === 0) return;
  let cursor = 0;
  const workers = Array.from({ length: Math.min(8, items.length) }, async () => {
    while (cursor < items.length) {
      const item = items[cursor++];
      await fn(item);
    }
  });
  await Promise.all(workers);
}

export const schedulingController = {
  // Get all scheduled assignments
  async listAll(req: Request, res: Response) {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    try {
      await backfillMissingSchedulingAssignments();
      const board = String(req.query.board || "machines").toLowerCase();
      const bothBoards = board === "both";
      const isSubcontractBoard = board === "subcontractors";
      if (isSubcontractBoard || bothBoards) {
        try {
          const { syncAllFullySubcontractSchedulingCards } = await import(
            "../services/fullySubcontractSchedulingService"
          );
          await syncAllFullySubcontractSchedulingCards();
        } catch (syncErr) {
          console.warn("[Scheduling] Subcontract card sync failed:", syncErr);
        }
      }
      const repo = AppDataSource.getRepository(JobScheduleAssignment);

      const { TaskCompletionService } = await import("../services/taskCompletionService");
      const healedBreakCount = await TaskCompletionService.healAllMiscompletedBreakAssignments();
      if (healedBreakCount > 0) {
        console.log(`[Scheduling] listAll: Healed ${healedBreakCount} mis-completed break assignment(s)`);
      }

      try {
        const {
          healCancelledSwitchedPartAssignments,
          healMergeableSwitchedCardsAcrossShopFloor,
        } = await import("../services/productionPartSwitchService");
        const healedSwitched = await healCancelledSwitchedPartAssignments();
        if (healedSwitched > 0) {
          console.log(`[Scheduling] listAll: Restored ${healedSwitched} switched-part queue card(s)`);
        }
        const healedDupes = await healMergeableSwitchedCardsAcrossShopFloor();
        if (healedDupes > 0) {
          console.log(
            `[Scheduling] listAll: Folded ${healedDupes} unit(s) from duplicate switched cards (Part B/C) into single OP cards`
          );
        }
      } catch {
        /* ignore */
      }

      try {
        const { reconcileMissingWipForActiveProductionJobs } = await import(
          "../services/jobProductionWipReconciliation"
        );
        const restoredWip = await reconcileMissingWipForActiveProductionJobs();
        if (restoredWip > 0) {
          console.log(
            `[Scheduling] listAll: Restored ${restoredWip} missing unit(s) onto OP1 main-line card(s)`
          );
        }
      } catch (wipErr) {
        console.warn("[Scheduling] WIP reconciliation failed:", wipErr);
      }

      try {
        const healedCompleted = await TaskQueueService.healAllCompletedJobAssignments();
        if (healedCompleted > 0) {
          console.log(`[Scheduling] listAll: Healed ${healedCompleted} orphaned completed/cancelled assignment(s)`);
        }
      } catch {
        /* ignore */
      }

      // Use find() with relations to ensure we get ALL assignments
      // This is more reliable than QueryBuilder for getting all records
      const allAssignmentsRaw = await repo.find({
        relations: ["job", "machine", "job.item", "job.item.salesOrder"],
        order: {
          scheduledStartTime: "ASC",
          createdAt: "DESC",
        },
      });

      console.log(`[Scheduling] listAll: Found ${allAssignmentsRaw.length} total assignments in database`);

      // Filter by board and deduplicate so each operation job appears once per board
      const statusWeight: Record<string, number> = {
        running: 10,
        paused: 9,
        setup_ready: 8,
        setup_pending: 7,
        scheduled: 6,
        pending: 5,
        completed: 4,
        cancelled: 0,
      };

      const deduplicatedMap = new Map<string, JobScheduleAssignment>();
      for (const a of allAssignmentsRaw) {
        if (a.schedulingStatus === "cancelled") continue;
        const isSubOp = !!(
          a.job?.is_fully_subcontracted ||
          a.job?.sourceType === "subcontract_full" ||
          (a.job as any)?.vendor_id
        );
        if (!bothBoards && isSubcontractBoard !== isSubOp) continue;

        const jobId = a.job?.id ?? (a as any).job_id;
        if (!jobId) {
          deduplicatedMap.set(`assignment_${a.id}`, a);
          continue;
        }

        const canSplit = Boolean(a.job?.can_split);
        const partId = a.productionPartId;
        const boardKey = bothBoards ? (isSubOp ? "s:" : "m:") : "";
        const key =
          boardKey +
          (partId != null && partId > 0
            ? `part_${partId}`
            : canSplit && a.machine?.id
              ? `job_${jobId}_m_${a.machine.id}`
              : `job_${jobId}`);

        const existing = deduplicatedMap.get(key);
        if (!existing) {
          deduplicatedMap.set(key, a);
        } else {
          const existingW = statusWeight[String(existing.schedulingStatus).toLowerCase()] ?? 1;
          const currentW = statusWeight[String(a.schedulingStatus).toLowerCase()] ?? 1;
          if (currentW > existingW || (currentW === existingW && a.id > existing.id)) {
            deduplicatedMap.set(key, a);
          }
        }
      }

      // scope=active: the live machine board never renders completed cards (they live in the
      // "Completed only" archive, which loads without this flag). Skipping them cuts the payload
      // and the per-row work below. Subcontract board is small and keeps its display rules.
      const activeOnly =
        String(req.query.scope || "").toLowerCase() === "active" && !isSubcontractBoard && !bothBoards;
      const assignments = Array.from(deduplicatedMap.values()).filter(
        (a) => !activeOnly || String(a.schedulingStatus || "").toLowerCase() !== "completed"
      );

      console.log(`[Scheduling] listAll: After filtering & deduplication, ${assignments.length} assignments remain`);

      // Log assignments without machine relation (shouldn't happen, but debug if it does)
      const assignmentsWithoutMachine = assignments.filter(a => !a.machine || !a.machine.id);
      if (assignmentsWithoutMachine.length > 0) {
        console.error(`[Scheduling] listAll: ⚠️ Found ${assignmentsWithoutMachine.length} assignments without machine relation:`,
          assignmentsWithoutMachine.map(a => ({ id: a.id, job_id: a.job?.id })));
      }

      const now = new Date();
      const routingRepo = AppDataSource.getRepository(Routing);

      // Build queues for all machines to get queue positions
      // Filter out assignments without machine (shouldn't happen, but safety check)
      const validAssignments = assignments.filter(
        (a) => a.machine && a.machine.id && a.job && a.job.id
      );
      if (validAssignments.length !== assignments.length) {
        console.warn(
          `[Scheduling] listAll: Filtered out ${assignments.length - validAssignments.length} assignments without machine or job`
        );
      }

      const machineIds = [...new Set(validAssignments.map((a) => a.machine.id))];
      console.log(`[Scheduling] listAll: Found assignments for ${machineIds.length} machines: ${machineIds.join(', ')}`);
      const queueMap = new Map<number, Map<number, number>>(); // machineId -> assignmentId -> queuePosition

      for (const machineId of machineIds) {
        const queue = await TaskQueueService.buildMachineQueue(machineId);
        const positionMap = new Map<number, number>();
        queue.forEach((a) => {
          if (a.queuePosition) {
            positionMap.set(a.id, a.queuePosition);
          }
        });
        queueMap.set(machineId, positionMap);
      }

      // Use validAssignments instead of assignments for payload
      const assignmentsToProcess = validAssignments;

      const operatorIds = new Set<number>();
      for (const row of assignmentsToProcess) {
        const op = getActiveOperatorFromNotes(row.notes);
        if (op.id) operatorIds.add(op.id);
        if (row.responsibleUserId) operatorIds.add(row.responsibleUserId);
        try {
          const meta = parseAssignmentNotes(row.notes);
          if (Array.isArray(meta._operatorHistory)) {
            for (const h of meta._operatorHistory) {
              if (h?.userId) operatorIds.add(h.userId);
            }
          }
        } catch {
          /* ignore */
        }
      }
      const operatorUsers =
        operatorIds.size > 0
          ? await AppDataSource.getRepository(User).find({
            where: { id: In([...operatorIds]) },
            select: ["id", "profileImage", "avatarPresetId", "fullName", "email"],
          })
          : [];
      const operatorUserMap = new Map(operatorUsers.map((u) => [u.id, u]));
      const routingLocks = await computeRoutingLockedStatus(assignmentsToProcess);

      const productionPartIds = [
        ...new Set(
          assignmentsToProcess
            .map((a) => a.productionPartId)
            .filter((id): id is number => typeof id === "number" && id > 0)
        ),
      ];
      const productionParts =
        productionPartIds.length > 0
          ? await AppDataSource.getRepository(JobProductionPart).find({
              where: { id: In(productionPartIds) },
              select: ["id", "partLabel"],
            })
          : [];
      const productionPartMap = new Map(productionParts.map((p) => [p.id, p]));

      const routingImageByKey = new Map<string, string | null>();
      const routingLookups: Array<{ key: string; itemId: number; operationName: string }> = [];
      const seenRoutingKeys = new Set<string>();
      for (const assignment of assignmentsToProcess) {
        if (!assignment.job?.job_notes?.includes("Operation:") || !assignment.job?.item?.itemId) continue;
        const operationMatch = assignment.job.job_notes.match(/Operation:\s*(.+?)\s*\(/);
        const operationName = operationMatch ? operationMatch[1].trim() : null;
        if (!operationName) continue;
        const key = `${assignment.job.item.itemId}::${operationName}`;
        if (seenRoutingKeys.has(key)) continue;
        seenRoutingKeys.add(key);
        routingLookups.push({ key, itemId: assignment.job.item.itemId, operationName });
      }
      await mapUniqueReads(routingLookups, async (lookup) => {
        try {
          const routingOp = await routingRepo.findOne({
            where: { itemId: lookup.itemId, operationName: lookup.operationName },
          });
          routingImageByKey.set(lookup.key, routingOp?.imageUrl ? routingOp.imageUrl : null);
        } catch (err) {
          console.warn(`[Scheduling] Error getting routing image for ${lookup.key}:`, err);
          routingImageByKey.set(lookup.key, null);
        }
      });

      const prodJobByItemId = new Map<number, { id: number; earliest_start_date: string | null } | null>();
      const salesOrderItemIds = [
        ...new Set(
          assignmentsToProcess
            .map((a) => a.job?.item?.id)
            .filter((id): id is number => typeof id === "number" && id > 0)
        ),
      ];
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      await mapUniqueReads(salesOrderItemIds, async (itemId) => {
        const prodJob = await jobRepo.findOne({
          where: { item: { id: itemId }, job_type: "Production" as any },
          select: ["id", "earliest_start_date"],
        });
        prodJobByItemId.set(itemId, prodJob ?? null);
      });

      const poByJobId = new Map<number, PurchaseOrder | null>();
      const poFailedJobIds = new Set<number>();
      const subcontractJobIds = [
        ...new Set(
          assignmentsToProcess
            .filter((a) => a.job?.is_fully_subcontracted || (a.job as any)?.vendor_id)
            .map((a) => a.job.id)
        ),
      ];
      const poRepo = AppDataSource.getRepository(PurchaseOrder);
      await mapUniqueReads(subcontractJobIds, async (jobId) => {
        try {
          const linkedPo = await poRepo.findOne({
            where: { salesOrderItemJobId: jobId } as any,
            select: ["id", "receivingStatus", "status"],
            order: { id: "DESC" },
          });
          poByJobId.set(jobId, linkedPo ?? null);
        } catch (err) {
          console.warn(`[Scheduling] Failed to get linked PO for fully subcontracted job ${jobId}:`, err);
          poFailedJobIds.add(jobId);
        }
      });

      const { getOrAssignJobColorIndex } = await import("../services/scheduleColorService");
      const colorByOwnerId = new Map<number, number>();
      const colorOwnerIds: number[] = [];
      const seenColorOwners = new Set<number>();
      for (const assignment of assignmentsToProcess) {
        if (!assignment.job?.id) continue;
        const isOperationJob =
          assignment.job.job_type === "Scheduling" && assignment.job.job_notes?.includes("Operation:");
        let parentJobId: number | null = null;
        if (assignment.job.item?.id) {
          const prodJob = prodJobByItemId.get(assignment.job.item.id);
          if (prodJob && isOperationJob) parentJobId = prodJob.id;
        }
        const ownerId = assignment.job.parentJobId ?? parentJobId ?? assignment.job.id;
        if (seenColorOwners.has(ownerId)) continue;
        seenColorOwners.add(ownerId);
        colorOwnerIds.push(ownerId);
      }
      for (const ownerId of colorOwnerIds) {
        colorByOwnerId.set(ownerId, await getOrAssignJobColorIndex(ownerId));
      }

      const payload = await Promise.all(assignmentsToProcess.map(async (assignment) => {
        const routingLock = routingLocks.get(assignment.id) || { is_locked: false, locked_reason: null };
        // Calculate time information for setup guidance
        const effectiveStartTime = assignment.actualStartTime ||
          assignment.actualSetupStartTime ||
          assignment.scheduledStartTime;
        const setupTimeMinutes = assignment.setupTimeMinutes || 0;
        const runtimeMinutes = assignment.estimatedRuntimeMinutes || 0;

        let setupStartTime: Date | null = null;
        let setupEndTime: Date | null = null;
        let operationEndTime: Date | null = null;
        let setupTimeRemaining: number | null = null;
        let setupProgress: number = 0;
        let operationTimeRemaining: number | null = null;
        let operationProgress: number = 0;

        if (effectiveStartTime) {
          setupStartTime = new Date(effectiveStartTime);
          setupEndTime = new Date(setupStartTime.getTime() + setupTimeMinutes * 60000);
          operationEndTime = new Date(setupEndTime.getTime() + runtimeMinutes * 60000);

          if (assignment.schedulingStatus === "setup_ready" || assignment.schedulingStatus === "running") {
            setupTimeRemaining = Math.max(0, setupEndTime.getTime() - now.getTime());
            const setupElapsed = now.getTime() - setupStartTime.getTime();
            const setupTotal = setupTimeMinutes * 60000;
            setupProgress = setupTotal > 0 ? Math.min(100, (setupElapsed / setupTotal) * 100) : 0;
          }

          if (assignment.schedulingStatus === "running") {
            operationTimeRemaining = Math.max(0, operationEndTime.getTime() - now.getTime());
            const operationElapsed = now.getTime() - setupEndTime.getTime();
            const operationTotal = runtimeMinutes * 60000;
            operationProgress = operationTotal > 0 ? Math.min(100, (operationElapsed / operationTotal) * 100) : 0;
          }
        }

        // Routing image was loaded once per item + operation name above.
        let routingImageUrl: string | null = null;
        if (assignment.job?.job_notes?.includes("Operation:") && assignment.job?.item?.itemId) {
          const operationMatch = assignment.job.job_notes.match(/Operation:\s*(.+?)\s*\(/);
          const operationName = operationMatch ? operationMatch[1].trim() : null;
          if (operationName) {
            routingImageUrl = routingImageByKey.get(`${assignment.job.item.itemId}::${operationName}`) ?? null;
          }
        }

        // Safety check: ensure machine exists
        if (!assignment.machine || !assignment.machine.id) {
          console.error(`[Scheduling] Assignment ${assignment.id} has no machine! Skipping...`);
          return null;
        }

        if (!assignment.job || !assignment.job.id) {
          console.error(`[Scheduling] Assignment ${assignment.id} has no job! Skipping...`);
          return null;
        }

        // Live / tracked setup + runtime (accurate pause handling)
        let effectiveOperationProgress = operationProgress;
        let setupElapsedSeconds = 0;
        let runtimeElapsedSeconds = 0;
        let timerPhase: "setup" | "runtime" | null = null;
        const statusForTimer = assignment.schedulingStatus;
        if (
          statusForTimer === "setup_ready" ||
          statusForTimer === "running" ||
          statusForTimer === "paused" ||
          statusForTimer === "completed" ||
          assignment.actualSetupStartTime ||
          assignment.actualOperationStartTime
        ) {
          try {
            const timerInfo = await TaskTimerService.getTaskTimerInfo(assignment.id);
            setupElapsedSeconds = timerInfo.setup_elapsed_seconds ?? 0;
            runtimeElapsedSeconds = timerInfo.runtime_elapsed_seconds ?? 0;
            timerPhase = timerInfo.phase ?? null;
            if (statusForTimer === "running" || statusForTimer === "paused") {
              effectiveOperationProgress = timerInfo.operationProgress || effectiveOperationProgress;
            }
            if (statusForTimer === "setup_ready" && timerInfo.setupProgress != null) {
              setupProgress = timerInfo.setupProgress;
            }
          } catch {
            /* ignore timer errors */
          }
        }

        // Fallback: get earliest_start_date from production job when operation job lacks it
        // Also get parent_job_id for operation jobs (for Job #X – Item hierarchy display)
        let earliestStartDate = assignment.job.earliest_start_date;
        let parentJobId: number | null = null;
        const isOperationJob = assignment.job.job_type === "Scheduling" && assignment.job.job_notes?.includes("Operation:");
        if (assignment.job.item?.id) {
          const prodJob = prodJobByItemId.get(assignment.job.item.id);
          if (prodJob) {
            if (!earliestStartDate) earliestStartDate = prodJob.earliest_start_date || null;
            if (isOperationJob) parentJobId = prodJob.id;
          }
        }

        // Extract operation info for operation jobs (for OP #N display)
        let operationName: string | null = null;
        let operationSequence: number | null = null;
        if (isOperationJob && assignment.job.job_notes) {
          const opMatch = assignment.job.job_notes.match(/Operation:\s*(.+?)\s*\(/);
          operationName = opMatch ? opMatch[1].trim() : null;
          operationSequence = RoutingService.extractSequenceFromNotes(assignment.job.job_notes);
          if (!operationSequence && assignment.job.job_number) {
            const dotted = assignment.job.job_number.trim().match(/^(\d+)\.([\d.]+)$/);
            if (dotted) operationSequence = parseInt(dotted[2], 10);
          }
        }

        // For fully subcontracted jobs: get linked PO and use PO status for display
        let linkedPoId: number | null = null;
        let poReceivingStatus: string | null = null;
        let displayStatusForFullySubcontracted: string | null = null;
        if (assignment.job?.is_fully_subcontracted || (assignment.job as any)?.vendor_id) {
          if (poFailedJobIds.has(assignment.job.id)) {
            displayStatusForFullySubcontracted = subcontractPoDisplayLabel(null);
            effectiveOperationProgress = subcontractPoProgressPercent(null);
          } else {
            const linkedPo = poByJobId.get(assignment.job.id) ?? null;
            if (linkedPo) {
              linkedPoId = linkedPo.id;
              poReceivingStatus = linkedPo.receivingStatus;
              displayStatusForFullySubcontracted = subcontractPoDisplayLabel(linkedPo);
              effectiveOperationProgress = subcontractPoProgressPercent(linkedPo);
            } else {
              displayStatusForFullySubcontracted = subcontractPoDisplayLabel(null);
              effectiveOperationProgress = subcontractPoProgressPercent(null);
            }
          }
        }

        const scheduleColorOwnerId =
          assignment.job.parentJobId ?? parentJobId ?? assignment.job.id;
        const scheduleColorIndex =
          colorByOwnerId.get(scheduleColorOwnerId) ?? (await getOrAssignJobColorIndex(scheduleColorOwnerId));

        return {
          id: assignment.id,
          job_id: assignment.job.id,
          machine_id: assignment.machine.id,
          machine_name: assignment.machine.name || `Machine ${assignment.machine.id}`,
          machine_code: assignment.machine.code || null,
          scheduled_start_time: assignment.scheduledStartTime,
          scheduled_end_time: assignment.scheduledEndTime,
          actual_start_time: assignment.actualStartTime,
          actual_end_time: assignment.actualEndTime,
          actual_setup_start_time: assignment.actualSetupStartTime,
          actual_operation_start_time: assignment.actualOperationStartTime,
          setup_time_minutes: assignment.setupTimeMinutes,
          estimated_runtime_minutes: assignment.estimatedRuntimeMinutes,
          actual_runtime_minutes: assignment.actualRuntimeMinutes,
          setup_elapsed_seconds: setupElapsedSeconds,
          runtime_elapsed_seconds: runtimeElapsedSeconds,
          timer_phase: timerPhase,
          actual_setup_minutes: Math.round(setupElapsedSeconds / 60),
          pause_count: assignment.pauseCount ?? (() => {
            try {
              const m = assignment.notes ? JSON.parse(assignment.notes) : {};
              return (m._pause as any)?.pauseCount ?? 0;
            } catch { return 0; }
          })(),
          total_pause_duration_minutes: assignment.totalPauseDurationMinutes ?? (() => {
            try {
              const m = assignment.notes ? JSON.parse(assignment.notes) : {};
              const ms = (m._pause as any)?.totalPausedMs ?? 0;
              return Math.round(ms / 60000);
            } catch { return 0; }
          })(),
          assigned_quantity: assignment.assignedQuantity,
          scheduling_status: assignment.schedulingStatus,
          setup_completed: isSetupAwaitingLabor(assignment) || !!assignment.actualOperationStartTime,
          display_status: displayStatusForFullySubcontracted ?? displayStatusForAssignment(assignment),
          linked_po_id: linkedPoId ?? undefined,
          sequence_order: assignment.sequenceOrder,
          queue_position: queueMap.get(assignment.machine.id)?.get(assignment.id) ?? assignment.queuePosition ?? null,
          estimated_completion_time: assignment.estimatedCompletionTime,
          notes: assignment.notes,
          latest_comment: getLatestCommentFromNotes(assignment.notes),
          ...(() => {
            const meta = parseAssignmentNotes(assignment.notes);
            const transfer = meta._machineTransfer as Record<string, unknown> | undefined;
            const handoff = meta._handoff as Record<string, unknown> | undefined;
            return {
              previous_machine_name: transfer?.fromName ? String(transfer.fromName) : null,
              transfer_to_machine_name: transfer?.toName ? String(transfer.toName) : null,
              transfer_message: transfer?.message ? String(transfer.message) : null,
              handoff_from_name: handoff?.fromName ? String(handoff.fromName) : null,
              handoff_to_name: handoff?.toName ? String(handoff.toName) : null,
              handoff_message: handoff?.message ? String(handoff.message) : null,
            };
          })(),
          ...(() => {
            const meta = parseAssignmentNotes(assignment.notes);
            const op = getActiveOperatorFromNotes(assignment.notes);
            let opUser = op.id ? operatorUserMap.get(op.id) : undefined;
            if (!opUser && assignment.responsibleUserId) {
              opUser = operatorUserMap.get(assignment.responsibleUserId);
            }
            if (!opUser && Array.isArray(meta._operatorHistory) && meta._operatorHistory.length > 0) {
              const lastOp = meta._operatorHistory[meta._operatorHistory.length - 1];
              if (lastOp?.userId) opUser = operatorUserMap.get(lastOp.userId);
            }
            const handoff = meta._handoff as Record<string, unknown> | undefined;
            const activeOpName =
              opUser?.fullName ||
              op.name ||
              (handoff?.toName ? String(handoff.toName) : null) ||
              (handoff?.fromName ? String(handoff.fromName) : null) ||
              null;
            const activeOpAvatarUrl = opUser?.profileImage || op.avatarUrl || null;
            const activeOpAvatarPresetId = opUser?.avatarPresetId || op.avatarPresetId || null;
            const respUser = assignment.responsibleUserId ? operatorUserMap.get(assignment.responsibleUserId) : undefined;

            return {
              responsible_user_id: assignment.responsibleUserId ?? null,
              responsible_user_name: respUser?.fullName || null,
              setup_responsible_avatar_url: respUser?.profileImage || null,
              setup_responsible_avatar_preset_id: respUser?.avatarPresetId || null,
              active_operator_id: op.id || assignment.responsibleUserId || null,
              active_operator_name: activeOpName,
              active_operator_avatar_url: activeOpAvatarUrl,
              active_operator_avatar_preset_id: activeOpAvatarPresetId,
            };
          })(),
          ...(() => {
            const fo = resolveAssignmentFirstOff({
              firstOffRequired: assignment.firstOffRequired,
              firstOffDurationMinutes: assignment.firstOffDurationMinutes,
              firstOffCost: assignment.firstOffCost,
              firstOffStatus: assignment.firstOffStatus,
              schedulingStatus: assignment.schedulingStatus,
              job: assignment.job,
            });
            if (applyResolvedFirstOffToAssignment(assignment, fo)) {
              // Persist heal so labor gates and board stay in sync (fire-and-forget save later batch)
              void AppDataSource.getRepository(JobScheduleAssignment).save(assignment).catch(() => undefined);
            }
            const {
              foPlanAssumesApproved,
              foRunPieceRuleApiFields,
            } = require("../services/operationTimePlan") as typeof import("../services/operationTimePlan");
            return {
              first_off_required: fo.required,
              first_off_duration_minutes: fo.durationMinutes,
              first_off_cost: fo.cost,
              first_off_status: fo.status,
              firstOffRequired: fo.required,
              firstOffStatus: fo.status,
              fo_plan_assumes_approved: foPlanAssumesApproved({
                firstOffRequired: assignment.firstOffRequired,
                firstOffStatus: assignment.firstOffStatus,
                firstOffDurationMinutes: assignment.firstOffDurationMinutes,
                firstOffCost: assignment.firstOffCost,
                schedulingStatus: assignment.schedulingStatus,
                job: assignment.job,
              }),
              ...foRunPieceRuleApiFields(assignment),
            };
          })(),
          active_machine_issue: getActiveMachineIssueFromNotes(assignment.notes),
          active_machine_issues: getActiveMachineIssuesFromNotes(assignment.notes),
          machine_issue_history: getMachineIssueHistoryFromNotes(assignment.notes),
          machine_active_breakdown: assignment.machine?.activeBreakdown || null,
          active_tool_breakage_block: getActiveToolBreakageBlock(assignment.notes),
          active_tool_breakage_alert: getActiveToolBreakageAlert(assignment.notes),
          tool_breakage_history: getToolBreakageHistoryFromNotes(assignment.notes),
          time_approval: summarizeTimeApprovalForApi(assignment.notes),
          base_scheduling_status: assignment.schedulingStatus,
          original_status_label: originalStatusLabel(assignment.schedulingStatus),
          created_at: assignment.createdAt,
          updated_at: assignment.updatedAt,
          // Time calculations for frontend
          setup_start_time: setupStartTime,
          setup_end_time: setupEndTime,
          operation_end_time: operationEndTime,
          setup_time_remaining: setupTimeRemaining,
          setup_progress: setupProgress,
          operation_time_remaining: operationTimeRemaining,
          operation_progress: effectiveOperationProgress,

          // Task end alarm calculations
          task_end_time: operationEndTime,
          time_until_task_end: operationEndTime ? Math.max(0, operationEndTime.getTime() - now.getTime()) : null,
          task_end_warning_10min: operationEndTime && (operationEndTime.getTime() - now.getTime()) <= 10 * 60000 && (operationEndTime.getTime() - now.getTime()) > 2 * 60000,
          task_end_alarm_2min: operationEndTime && (operationEndTime.getTime() - now.getTime()) <= 2 * 60000 && (operationEndTime.getTime() - now.getTime()) > 0,

          // Live produced quantity during runtime (from timer service for accuracy, incl. pause)
          estimated_produced:
            (assignment.schedulingStatus === "running" || assignment.schedulingStatus === "paused") &&
              effectiveOperationProgress > 0
              ? unitsFromProgressPercent(
                  effectiveOperationProgress,
                  assignment.assignedQuantity ?? assignment.job?.ordered_qty ?? 0
                )
              : null,

          // Production due date sync
          production_due_date: assignment.job?.item?.production_due_date || null,
          time_until_due_date: assignment.job?.item?.production_due_date
            ? Math.max(0, new Date(assignment.job.item.production_due_date).getTime() - now.getTime())
            : null,
          is_overdue: assignment.job?.item?.production_due_date
            ? (operationEndTime ? operationEndTime > new Date(assignment.job.item.production_due_date) : false)
            : false,
          due_date_urgent: assignment.job?.item?.production_due_date
            ? (new Date(assignment.job.item.production_due_date).getTime() - now.getTime()) < 24 * 3600000
            : false,

          // Routing operation image
          routing_image_url: routingImageUrl,
          parent_job_id: parentJobId,
          schedule_color_index: scheduleColorIndex,
          ...(() => {
            const partId = assignment.productionPartId ?? null;
            const meta = parseAssignmentNotes(assignment.notes);
            const tag = meta._productionPartTag ? String(meta._productionPartTag) : null;
            const part = partId ? productionPartMap.get(partId) : undefined;
            const isSwitched = Boolean(partId || (tag && /switched/i.test(tag)));
            return {
              production_part_id: partId,
              switched_part_label: part?.partLabel ?? null,
              switched_part_tag: tag,
              is_switched_part: isSwitched,
            };
          })(),
          operation_name: operationName,
          operation_sequence: operationSequence,
          is_routing_locked:
            assignment.productionPartId || parseAssignmentNotes(assignment.notes)._switchedPart
              ? false
              : routingLock.is_locked,
          routing_locked_reason:
            assignment.productionPartId || parseAssignmentNotes(assignment.notes)._switchedPart
              ? null
              : routingLock.locked_reason,
          job: assignment.job ? {
            id: assignment.job.id,
            job_number: assignment.job.job_number,
            status: assignment.job.status,
            priority: assignment.job.priority,
            due_date: assignment.job.due_date,
            ordered_qty: assignment.job.ordered_qty,
            produced_qty: assignment.job.produced_qty,
            shipped_qty: assignment.job.shipped_qty,
            can_split: assignment.job.can_split,
            earliest_start_date: earliestStartDate,
            latest_completion_date: assignment.job.latest_completion_date,
            job_notes: assignment.job.job_notes || null,
            parent_job_id: parentJobId,
            schedule_color_index: scheduleColorIndex,
            is_fully_subcontracted: !!assignment.job.is_fully_subcontracted,
            fully_subcontracted_at: assignment.job.fully_subcontracted_at || null,
            sourceType: (assignment.job as any).sourceType || null,
          } : null,
          item: assignment.job?.item ? {
            id: assignment.job.item.id,
            item_title: assignment.job.item.itemTitle,
            item_subtitle: assignment.job.item.itemSubtitle,
            item_quantity: Number(assignment.job.item.quantity || 0),
            free_issue: Boolean((assignment.job.item as any).free_issue),
          } : null,
          sales_order: assignment.job?.item?.salesOrder ? {
            id: assignment.job.item.salesOrder.id,
            sales_order_number: assignment.job.item.salesOrder.sales_order_number,
            customer_name: assignment.job.item.salesOrder.customer_name,
            customer_id: assignment.job.item.salesOrder.customer_id ?? null,
          } : null,
        };
      }));

      // Filter out null assignments (those that failed validation)
      let validPayload = payload.filter((a): a is NonNullable<typeof a> => a !== null);

      if (isSubcontractBoard) {
        validPayload = validPayload.filter((a) =>
          isSubcontractAssignmentInProgress(a.scheduling_status, a.display_status)
        );
      }

      console.log(`[Scheduling] listAll: Returning ${validPayload.length} valid assignments (${payload.length - validPayload.length} filtered out)`);

      return res.json({ ok: true, assignments: validPayload });
    } catch (err: any) {
      console.error("[Scheduling] listAll error", err);
      console.error("[Scheduling] Error stack:", err.stack);
      return res.status(500).json({ ok: false, message: err.message || "Internal server error" });
    }
  },

  // Get assignments for a specific machine
  async getByMachine(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.machineId);
      const repo = AppDataSource.getRepository(JobScheduleAssignment);

      const assignments = await repo
        .createQueryBuilder("assignment")
        .leftJoinAndSelect("assignment.job", "job")
        .leftJoinAndSelect("assignment.machine", "machine")
        .leftJoinAndSelect("job.item", "item")
        .leftJoinAndSelect("item.salesOrder", "order")
        .where("assignment.machine_id = :machineId", { machineId })
        .orderBy("assignment.sequence_order", "ASC")
        .addOrderBy("assignment.scheduled_start_time", "ASC")
        .getMany();

      const payload = assignments.map((assignment) => ({
        id: assignment.id,
        job_id: assignment.job.id,
        machine_id: assignment.machine.id,
        scheduled_start_time: assignment.scheduledStartTime,
        scheduled_end_time: assignment.scheduledEndTime,
        actual_start_time: assignment.actualStartTime,
        actual_end_time: assignment.actualEndTime,
        setup_time_minutes: assignment.setupTimeMinutes,
        estimated_runtime_minutes: assignment.estimatedRuntimeMinutes,
        actual_runtime_minutes: assignment.actualRuntimeMinutes,
        scheduling_status: assignment.schedulingStatus,
        sequence_order: assignment.sequenceOrder,
        notes: assignment.notes,
        job: {
          id: assignment.job.id,
          job_number: assignment.job.job_number,
          status: assignment.job.status,
          priority: assignment.job.priority,
          due_date: assignment.job.due_date,
          ordered_qty: assignment.job.ordered_qty,
          produced_qty: assignment.job.produced_qty,
          shipped_qty: assignment.job.shipped_qty,
          can_split: assignment.job.can_split,
          is_fully_subcontracted: !!assignment.job.is_fully_subcontracted,
          fully_subcontracted_at: assignment.job.fully_subcontracted_at || null,
        },
        item: {
          id: assignment.job.item?.id,
          item_title: assignment.job.item?.itemTitle,
          item_subtitle: assignment.job.item?.itemSubtitle,
          item_quantity: Number(assignment.job.item?.quantity || 0),
        },
        sales_order: {
          id: assignment.job.item?.salesOrder?.id,
          sales_order_number: assignment.job.item?.salesOrder?.sales_order_number,
          customer_name: assignment.job.item?.salesOrder?.customer_name,
        },
      }));

      return res.json({ ok: true, assignments: payload });
    } catch (err: any) {
      console.error("[Scheduling] getByMachine error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Get assignment by ID
  async getById(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const repo = AppDataSource.getRepository(JobScheduleAssignment);

      const assignment = await repo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine", "job.item", "job.item.salesOrder"],
      });

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      return res.json({ ok: true, assignment });
    } catch (err: any) {
      console.error("[Scheduling] getById error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Assign job to machine
  async assignJob(req: Request, res: Response) {
    try {
      const {
        job_id,
        machine_id,
        scheduled_start_time,
        scheduled_end_time,
        setup_time_minutes,
        estimated_runtime_minutes,
        scheduling_status,
        sequence_order,
        notes,
        assigned_quantity,
        override_machine_type_warning,
      } = req.body;

      if (!job_id || !machine_id) {
        return res.status(400).json({ ok: false, message: "job_id and machine_id are required" });
      }

      const jobId = Number(job_id);
      const machineId = Number(machine_id);

      let savedAssignmentId: number = 0;

      await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
        const jobRepo = transactionalEntityManager.getRepository(SalesOrderItemJob);
        const machineRepo = transactionalEntityManager.getRepository(Machine);
        const assignmentRepo = transactionalEntityManager.getRepository(JobScheduleAssignment);

        // Verify job exists
        const job = await jobRepo.findOne({ where: { id: jobId }, relations: ["item"] });
        if (!job) throw new Error("Job not found");

        // Verify machine exists and LOCK it to prevent race conditions on scheduling
        const machine = await machineRepo.findOne({
          where: { id: machineId },
          lock: { mode: "pessimistic_write" }
        });
        if (!machine) throw new Error("Machine not found");

        // MACHINE TYPE VALIDATION
        const jobMachineType = job.required_machine_type?.toLowerCase().trim();
        const machineType = machine.machineType?.toLowerCase().trim();
        let machineTypeValidated = false;

        if (jobMachineType && machineType && jobMachineType !== machineType) {
          if (!override_machine_type_warning) {
            // Must throw to exit transaction (caught below to return JSON)
            const error: any = new Error(`Machine type mismatch: Job requires "${job.required_machine_type}" but selected machine is "${machine.machineType}"`);
            error.isWarning = true;
            error.data = {
              warning: true,
              message: error.message,
              allow_override: true,
              job_machine_type: job.required_machine_type,
              selected_machine_type: machine.machineType,
              job_id: job.id,
              machine_id: machine.id,
            };
            throw error;
          } else {
            machineTypeValidated = true;
          }
        } else {
          machineTypeValidated = true;
        }

        // Check for existing assignments overlap on SAME machine
        const existingAssignmentsToSameMachine = await assignmentRepo.find({
          where: {
            machine: { id: machineId } // Check ALL jobs on this machine, not just this job
          },
        });

        // Check for duplicate assignment of THIS job to THIS machine
        // And mostly check for TIME OVERLAPS for ANY job on this machine if we are stricter (not implemented yet, assuming infinite capacity or visual check).
        // BUT: The original code checked "existingAssignmentsToSameMachine" filtering by job: { id: jobId } AND machine: { id: machineId }.
        // Let's preserve original logic but be safe.

        const assignmentsOfThisJobToThisMachine = existingAssignmentsToSameMachine.filter(a => a.job?.id === jobId);

        if (assignmentsOfThisJobToThisMachine.length > 0) {
          if (scheduled_start_time && scheduled_end_time) {
            const newStart = new Date(scheduled_start_time);
            const newEnd = new Date(scheduled_end_time);

            const hasOverlap = assignmentsOfThisJobToThisMachine.some(existing => {
              if (!existing.scheduledStartTime || !existing.scheduledEndTime) return true;
              const existingStart = new Date(existing.scheduledStartTime);
              const existingEnd = new Date(existing.scheduledEndTime);
              return (newStart < existingEnd && newEnd > existingStart);
            });

            if (hasOverlap) throw new Error("Job is already assigned to this machine with overlapping time slot.");
          } else {
            throw new Error("Job is already assigned to this machine. Specify a time slot to allow duplicate.");
          }
        }

        // Check if job is assigned to DIFFERENT machine (prevent split if not allowed)
        const existingAssignmentToDifferentMachine = await assignmentRepo.findOne({
          where: { job: { id: jobId } },
          relations: ["machine"]
        });

        if (existingAssignmentToDifferentMachine && existingAssignmentToDifferentMachine.machine.id !== machineId && !job.can_split) {
          throw new Error("Job is already assigned to another machine and cannot be split");
        }

        // Calculate quantities
        let finalAssignedQuantity = assigned_quantity ? Number(assigned_quantity) : null;
        let finalRuntime = estimated_runtime_minutes ? Number(estimated_runtime_minutes) : null;

        let assignRunRulePlanned: boolean | null = null;
        let assignNotes: string | null = notes || null;
        if (finalAssignedQuantity && job.ordered_qty > 0 && job.estimated_runtime_minutes) {
          const {
            isFoRunPieceRuleEnabled,
            isProcessWorkcenter,
            markNotesRunRulePlanned,
            plannedEstimatedRuntimeMinutes,
            runPerPieceFromStoredTotal,
          } = await import("../services/operationTimePlan");
          const isSub = Boolean(job.is_fully_subcontracted);
          const isProc = isProcessWorkcenter(machine);
          const runtimePerUnit = runPerPieceFromStoredTotal(
            Number(job.estimated_runtime_minutes),
            Number(job.ordered_qty),
            {
              isSubcontracted: isSub,
              runRulePlanned: Boolean((job as any).runRulePlanned),
            }
          );
          finalRuntime = plannedEstimatedRuntimeMinutes({
            qty: Number(finalAssignedQuantity),
            runPerPieceMinutes: runtimePerUnit,
            isSubcontracted: isSub,
            isProcess: isProc,
          });
          if (isFoRunPieceRuleEnabled() && !isSub && !isProc) {
            assignRunRulePlanned = true;
            assignNotes = markNotesRunRulePlanned(assignNotes);
          }
        } else if (!finalAssignedQuantity) {
          finalAssignedQuantity = job.ordered_qty;
        }

        // Create assignment — responsible = priority #1 available in Machine|Process tag
        const responsibleUserId = await resolveResponsibleUserIdForMachine(machineId);
        const assignment = assignmentRepo.create({
          job,
          machine,
          scheduledStartTime: scheduled_start_time ? new Date(scheduled_start_time) : null,
          scheduledEndTime: scheduled_end_time ? new Date(scheduled_end_time) : null,
          setupTimeMinutes: setup_time_minutes ? Number(setup_time_minutes) : null,
          estimatedRuntimeMinutes: finalRuntime,
          firstOffRequired: Boolean(job?.first_off_required || req.body.firstOffRequired),
          firstOffDurationMinutes: Number(job?.first_off_duration_minutes || req.body.firstOffDurationMinutes || 0),
          firstOffCost: Number(job?.first_off_cost || req.body.firstOffCost || 0),
          firstOffStatus: (job?.first_off_required || req.body.firstOffRequired) ? "pending" : "not_required",
          assignedQuantity: finalAssignedQuantity,
          schedulingStatus: scheduling_status || "pending",
          sequenceOrder: sequence_order ? Number(sequence_order) : null,
          assignedBy: (req as any).userId || null,
          responsibleUserId,
          runRulePlanned: assignRunRulePlanned,
          notes: assignNotes,
          machineTypeValidated: machineTypeValidated,
        });

        await applyCodedRatesToNewAssignment(assignment, job, transactionalEntityManager);
        await snapshotActualHourlyRateOnRunning(
          assignment,
          null,
          transactionalEntityManager
        );

        await assignmentRepo.save(assignment);
        savedAssignmentId = assignment.id;

        // Verify the assignment was saved with machine relation
        const verifyAssignment = await assignmentRepo.findOne({
          where: { id: savedAssignmentId },
          relations: ["machine", "job"],
        });

        if (verifyAssignment && verifyAssignment.machine && verifyAssignment.machine.id === machineId) {
          console.log(`[Scheduling] ✅ Created assignment ${savedAssignmentId} for job ${jobId} on machine ${machineId} (${verifyAssignment.machine.name}), scheduled_start_time: ${assignment.scheduledStartTime || 'null'}, status: ${assignment.schedulingStatus}`);
        } else {
          console.error(`[Scheduling] ⚠️ Assignment ${savedAssignmentId} created but machine relation verification failed! machine_id expected: ${machineId}, got: ${verifyAssignment?.machine?.id || 'null'}`);
        }
      });

      // Fetch outside transaction for clean response
      const savedAssignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
        where: { id: savedAssignmentId! },
        relations: ["job", "machine", "job.item", "job.item.salesOrder"],
      });

      if (!savedAssignment) {
        console.error(`[Scheduling] ERROR: Assignment ${savedAssignmentId} was created but not found when fetching`);
        return res.status(500).json({ ok: false, message: "Assignment created but could not be retrieved" });
      }

      // Verify machine relation is loaded
      if (!savedAssignment.machine || !savedAssignment.machine.id) {
        console.error(`[Scheduling] ERROR: Assignment ${savedAssignmentId} has no machine relation! machine_id should be ${machineId}`);
        // Try to reload with explicit machine relation
        const reloaded = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
          where: { id: savedAssignmentId! },
          relations: ["job", "machine", "job.item", "job.item.salesOrder"],
        });
        if (reloaded && reloaded.machine) {
          console.log(`[Scheduling] Successfully reloaded assignment ${savedAssignmentId} with machine relation`);
          Object.assign(savedAssignment, reloaded);
        }
      }

      console.log(`[Scheduling] Successfully assigned job ${jobId} to machine ${machineId}, assignment ID: ${savedAssignmentId}, machine: ${savedAssignment.machine?.name || 'null'}, status: ${savedAssignment.schedulingStatus}`);

      try {
        await TaskQueueService.buildMachineQueue(machineId);
        await ScheduleEtaService.recalculateMachineQueueEtas(machineId);
      } catch (etaErr) {
        console.warn("[Scheduling] ETA recalc after assign skipped:", etaErr);
      }

      try {
        const machineName = savedAssignment.machine?.name || `machine #${machineId}`;
        const display = await resolveJobDisplayRef(savedAssignment.job);
        const jobLabel = display.jobLabel || `Job #${jobId}`;
        const leaveNote = await describeLeaveAwareAssignment(
          machineId,
          savedAssignment.responsibleUserId ?? null,
          jobLabel
        );
        const assignMessage = leaveNote
          ? leaveNote
          : `${jobLabel} assigned to ${machineName}`;
        await notifyResourceTagOnMachineChange({
          machineId,
          message: assignMessage,
          type: leaveNote ? "job_leave_reroute" : "job_assigned",
          preferFirstAvailableOnly: true,
          responsibleUserId: savedAssignment.responsibleUserId,
          meta: {
            assignmentId: savedAssignmentId,
            jobId,
            machineId,
            actionUrl: "/machinist-portal",
            fromLeaveReroute: !!leaveNote,
          },
        });
        // Also notify the higher-priority machinist who is on leave
        if (leaveNote && savedAssignment.responsibleUserId) {
          const tags = await getTagsForResource(machineId);
          for (const tag of tags) {
            const members = await getTagMembersOrdered(tag.id);
            const priorityOne = members[0];
            if (
              priorityOne &&
              priorityOne.employeeId !== savedAssignment.responsibleUserId
            ) {
              const notifRepo = AppDataSource.getRepository(Notification);
              await notifRepo.save(
                notifRepo.create({
                  userId: priorityOne.employeeId,
                  message: leaveNote,
                  type: "job_leave_reroute",
                  icon: "alert",
                  meta: {
                    assignmentId: savedAssignmentId,
                    jobId,
                    machineId,
                    fromLeaveReroute: true,
                    actionUrl: "/machinist-portal",
                  },
                  isRead: 0,
                })
              );
              break;
            }
          }
        }
        // Machinist already notified above — only ping admin/director here to avoid duplicates.
        await JobStatusNotificationService.broadcastJobStatusChange(
          savedAssignment,
          savedAssignment.schedulingStatus,
          {
            message: assignMessage,
            type: leaveNote ? "job_leave_reroute" : "job_assigned",
            adminsOnly: true,
          }
        );
      } catch (notifyErr) {
        console.warn("[Scheduling] assign notify skipped:", notifyErr);
      }

      return res.json({
        ok: true,
        message: "Job assigned to machine successfully",
        assignment: savedAssignment,
      });

    } catch (err: any) {
      if (err.isWarning) {
        return res.status(400).json({ ok: false, ...err.data });
      }
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Update assignment
  async updateAssignment(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const insertBeforeFromBody = (req.body as { insert_before_assignment_id?: number | null })
        .insert_before_assignment_id;
      const { override_break_setup, producedQty, scrappedQty } = req.body;

      let updatedAssignmentId: number = 0;
      let previousMachineId: number | null = null;
      let newMachineId: number | null = null;
      let operationJobId: number | null = null;
      let newMachineName: string | null = null;
      let insertBeforeId: number | null | undefined = undefined;
      let previousSchedulingStatus: string | null = null;
      let nextSchedulingStatus: string | null = null;
      let categoryMoveWarning: string | undefined;

      await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
        const assignmentRepo = transactionalEntityManager.getRepository(JobScheduleAssignment);
        const machineRepo = transactionalEntityManager.getRepository(Machine);
        const jobRepo = transactionalEntityManager.getRepository(SalesOrderItemJob);

        const assignment = await assignmentRepo.findOne({
          where: { id: assignmentId },
          relations: ["job", "job.item", "machine"],
          lock: { mode: "pessimistic_write" }
        });

        if (!assignment) throw new Error("Assignment not found");

        if (assignment.schedulingStatus === "completed") {
          throw new Error("Completed assignments are read-only");
        }

        previousMachineId = assignment.machine?.id ?? null;
        previousSchedulingStatus = assignment.schedulingStatus || null;
        operationJobId = assignment.job?.id ?? null;

        const {
          machine_id,
          scheduled_start_time,
          scheduled_end_time,
          actual_start_time,
          actual_end_time,
          setup_time_minutes,
          estimated_runtime_minutes,
          actual_runtime_minutes,
          scheduling_status,
          sequence_order,
          notes,
          status_comment,
        } = req.body;

        if (scheduling_status !== undefined && ["setup_ready", "running"].includes(String(scheduling_status).toLowerCase())) {
          await assertFreeIssueMaterialReadyForOperation(
            transactionalEntityManager,
            assignment,
            String(scheduling_status).toLowerCase() === "running" ? "runtime" : "setup"
          );
        }

        const ACTIVE_MACHINE_STATUSES = ["setup_ready", "running", "paused"];

        if (scheduling_status !== undefined && ACTIVE_MACHINE_STATUSES.includes(String(scheduling_status))) {
          const otherActive = await assignmentRepo.findOne({
            where: {
              machine: { id: assignment.machine.id },
              schedulingStatus: In(ACTIVE_MACHINE_STATUSES),
              id: Not(assignmentId),
            },
            relations: ["job"],
          });
          if (otherActive) {
            const opName =
              otherActive.job?.job_notes?.match(/Operation:\s*(.+?)\s*\(/)?.[1] ||
              `Job #${otherActive.job?.id || otherActive.id}`;
            const err: any = new Error(
              `Only one job can be active on ${assignment.machine.name} at a time. "${opName}" is currently ${otherActive.schedulingStatus.replace(/_/g, " ")}.`
            );
            err.details = `Machine "${assignment.machine.name}" already has an active assignment (ID ${otherActive.id}).`;
            err.resolution =
              "Wait for the current job to finish or pause it before starting another, or move this job to a different machine.";
            throw err;
          }
        }

        if (scheduling_status === "completed" && assignment.schedulingStatus !== "completed") {
          throw new Error("Use the shop-floor complete action to finish a job");
        }

        // Update machine if provided
        if (machine_id && machine_id !== assignment.machine.id) {
          const previousName = assignment.machine?.name || `#${assignment.machine?.id}`;
          const machine = await machineRepo.findOne({
            where: { id: Number(machine_id) },
            lock: { mode: "pessimistic_write" }
          });
          if (!machine) throw new Error("Machine not found");

          const jobCategoryId = assignment.job?.machineWorkCategoryId;
          if (
            jobCategoryId != null &&
            Number(jobCategoryId) > 0 &&
            machine.workCategoryId !== Number(jobCategoryId)
          ) {
            categoryMoveWarning =
              "This operation is routed to a work category; the selected machine is not in that category. The move was saved, but automatic assignment rules may not apply.";
          }

          applyActualRateOnMachineMove(assignment);
          assignment.machine = machine;
          newMachineId = machine.id;
          newMachineName = machine.name;
          // New machine → reset responsibility to that tag's priority #1
          assignment.responsibleUserId = await resolveResponsibleUserIdForMachine(machine.id);
          assignment.notes = mergeAssignmentNotes(assignment.notes, {
            _machineTransfer: {
              fromMachineId: previousMachineId,
              fromName: previousName,
              toMachineId: machine.id,
              toName: machine.name,
              at: new Date().toISOString(),
              byUserId: (req as any).userId ?? null,
            },
          });

          // Update operation job assigned machine (not item routing)
          if (assignment.job) {
            assignment.job.required_machine_type = machine.name;
            await jobRepo.save(assignment.job);
          }
        }

        if (scheduled_start_time !== undefined)
          assignment.scheduledStartTime = scheduled_start_time ? new Date(scheduled_start_time) : null;
        if (scheduled_end_time !== undefined)
          assignment.scheduledEndTime = scheduled_end_time ? new Date(scheduled_end_time) : null;

        const prospectiveStart = actual_start_time !== undefined ? (actual_start_time ? new Date(actual_start_time) : null) : assignment.actualStartTime;
        const prospectiveEnd = actual_end_time !== undefined ? (actual_end_time ? new Date(actual_end_time) : null) : assignment.actualEndTime;

        if (
          (scheduling_status !== undefined && ["running", "setup_ready", "completed"].includes(String(scheduling_status).toLowerCase())) ||
          actual_start_time !== undefined ||
          actual_end_time !== undefined
        ) {
          if (scheduling_status !== undefined && ["running", "setup_ready", "completed"].includes(String(scheduling_status).toLowerCase())) {
            const routingLocks = await computeRoutingLockedStatus([assignment]);
            const lockInfo = routingLocks.get(assignment.id);
            if (lockInfo?.is_locked) {
              throw new Error(lockInfo.locked_reason || "Cannot start or complete operation while prior operation is incomplete.");
            }
            if (["running", "setup_ready"].includes(String(scheduling_status).toLowerCase())) {
              await assertMachineNotOccupiedByOtherJob(assignment, "start or update");
            }
          }
          await validateOperationTimestamps(assignment, prospectiveStart, prospectiveEnd);
        }

        if (actual_start_time !== undefined)
          assignment.actualStartTime = actual_start_time ? new Date(actual_start_time) : null;
        if (actual_end_time !== undefined)
          assignment.actualEndTime = actual_end_time ? new Date(actual_end_time) : null;
        if (setup_time_minutes !== undefined)
          assignment.setupTimeMinutes = setup_time_minutes ? Number(setup_time_minutes) : null;
        if (estimated_runtime_minutes !== undefined)
          assignment.estimatedRuntimeMinutes = estimated_runtime_minutes ? Number(estimated_runtime_minutes) : null;
        if (actual_runtime_minutes !== undefined)
          assignment.actualRuntimeMinutes = actual_runtime_minutes ? Number(actual_runtime_minutes) : null;

        if (scheduling_status !== undefined) {
          assignment.schedulingStatus = scheduling_status;
          nextSchedulingStatus = String(scheduling_status);
        }
        if (sequence_order !== undefined)
          assignment.sequenceOrder = sequence_order ? Number(sequence_order) : null;
        if (notes !== undefined) assignment.notes = notes;

        await snapshotActualHourlyRateOnRunning(
          assignment,
          previousSchedulingStatus,
          transactionalEntityManager
        );

        if (status_comment && String(status_comment).trim()) {
          const byUserId = (req as any).userId as number | undefined;
          assignment.notes = mergeAssignmentNotes(assignment.notes, {
            _latestComment: String(status_comment).trim(),
            _latestCommentAt: new Date().toISOString(),
            _latestCommentBy: byUserId ?? null,
          });
        }

        await assignmentRepo.save(assignment);

        if (scheduling_status !== undefined && assignment.job) {
          await JobStatusSyncService.syncOperationStatus(assignment.job.id, scheduling_status);
        }

        updatedAssignmentId = assignment.id;
      });

      if (insertBeforeFromBody !== undefined) {
        insertBeforeId =
          insertBeforeFromBody == null ? null : Number(insertBeforeFromBody);
      }

      const machineIdsToRefresh = new Set<number>();
      if (previousMachineId) machineIdsToRefresh.add(previousMachineId);
      if (newMachineId) machineIdsToRefresh.add(newMachineId);

      for (const mid of machineIdsToRefresh) {
        await TaskQueueService.buildMachineQueue(mid);
      }

      const targetMachineForInsert = newMachineId ?? previousMachineId;
      if (targetMachineForInsert && insertBeforeId !== undefined) {
        const queue = await TaskQueueService.buildMachineQueue(targetMachineForInsert);
        const orderedIds = TaskQueueService.buildOrderedIds(
          queue,
          updatedAssignmentId!,
          insertBeforeId
        );

        const onBreakSetup = async (brokenJob: JobScheduleAssignment) => {
          try {
            const { ShopFloorAlertNotificationService } = await import("../services/shopFloorAlertNotificationService");
            await ShopFloorAlertNotificationService.sendSetupBrokenEmail(brokenJob);
          } catch (e) {
            console.error("Failed to send setup broken email:", e);
          }
        };

        await TaskQueueService.reorderQueue(
          targetMachineForInsert,
          orderedIds,
          override_break_setup,
          onBreakSetup,
          Number(producedQty) || 0,
          Number(scrappedQty) || 0
        );
      }

      for (const mid of machineIdsToRefresh) {
        await ScheduleEtaService.recalculateMachineQueueEtas(mid);
      }

      const updatedAssignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
        where: { id: updatedAssignmentId! },
        relations: ["job", "machine", "job.item", "job.item.salesOrder"],
      });

      // Pending/scheduled → active: re-check leave hierarchy and notify if higher-priority is away
      const PENDING_STATUSES = new Set(["pending", "scheduled", "setup_pending"]);
      const ACTIVATING_STATUSES = new Set(["setup_ready", "running", "paused", "in_progress", "In Progress"]);
      if (
        nextSchedulingStatus &&
        PENDING_STATUSES.has(String(previousSchedulingStatus || "").toLowerCase()) &&
        (ACTIVATING_STATUSES.has(nextSchedulingStatus) ||
          ACTIVATING_STATUSES.has(String(nextSchedulingStatus).toLowerCase()))
      ) {
        try {
          await ensureResponsibleAvailableForAssignment(updatedAssignmentId!);
        } catch (leaveErr) {
          console.warn("[Scheduling] leave reassignment on activate skipped:", leaveErr);
        }
      }

      if (newMachineId && previousMachineId && previousMachineId !== newMachineId) {
        try {
          const display = await resolveJobDisplayRef(updatedAssignment?.job);
          const fromName =
            (await AppDataSource.getRepository(Machine).findOne({ where: { id: previousMachineId } }))?.name ||
            `#${previousMachineId}`;
          const toName = newMachineName || updatedAssignment?.machine?.name || `#${newMachineId}`;
          const actorId = (req as any).userId ? Number((req as any).userId) : null;
          let actorName = "Admin";
          if (actorId) {
            const actor = await AppDataSource.getRepository(User).findOne({
              where: { id: actorId },
              select: ["id", "fullName"],
            });
            if (actor?.fullName) actorName = actor.fullName;
          }
          const opPart = display.opLabel ? ` (${display.opLabel})` : "";
          const message = `${display.jobLabel}${opPart} was moved from ${fromName} to ${toName} by ${actorName}.`;

          // Persist readable transfer summary for admin + machinist UIs
          if (updatedAssignment) {
            const existingTransfer =
              (parseAssignmentNotes(updatedAssignment.notes)._machineTransfer as Record<string, unknown>) ||
              {};
            updatedAssignment.notes = mergeAssignmentNotes(updatedAssignment.notes, {
              _machineTransfer: {
                ...existingTransfer,
                fromMachineId: previousMachineId,
                fromName,
                toMachineId: newMachineId,
                toName,
                at: existingTransfer.at || new Date().toISOString(),
                byUserId: actorId,
                byName: actorName,
                productionJobId: display.productionJobId,
                operationJobId: display.operationJobId,
                message,
              },
            });
            await AppDataSource.getRepository(JobScheduleAssignment).save(updatedAssignment);
          }

          const metaBase = {
            assignmentId: updatedAssignmentId,
            jobId: display.productionJobId ?? display.operationJobId,
            productionJobId: display.productionJobId,
            operationJobId: display.operationJobId,
            fromMachineId: previousMachineId,
            toMachineId: newMachineId,
            fromName,
            toName,
            byUserId: actorId,
            byName: actorName,
          };

          await notifyResourceTagOnMachineChange({
            machineId: previousMachineId,
            message,
            type: "machine_transfer",
            meta: { ...metaBase, actionUrl: "/scheduling" },
          });
          await notifyResourceTagOnMachineChange({
            machineId: newMachineId,
            message: `${display.jobLabel}${opPart} was moved onto ${toName} from ${fromName} by ${actorName}.`,
            type: "machine_transfer",
            preferFirstAvailableOnly: true,
            responsibleUserId: updatedAssignment?.responsibleUserId,
            meta: {
              ...metaBase,
              actionUrl: `/machinist-portal/jobs/${updatedAssignmentId}`,
            },
          });

          // Also notify directors/admins so the move shows on the admin UI bell
          try {
            const adminIds = await JobStatusNotificationService.getRecipientUserIds(newMachineId);
            const notifRepo = AppDataSource.getRepository(Notification);
            const already = new Set<number>();
            if (updatedAssignment?.responsibleUserId) already.add(updatedAssignment.responsibleUserId);
            const payloads = adminIds
              .filter((id) => !already.has(id))
              .map((userId) =>
                notifRepo.create({
                  userId,
                  message,
                  type: "machine_transfer",
                  icon: "alert",
                  meta: { ...metaBase, actionUrl: "/scheduling" },
                  isRead: 0,
                })
              );
            if (payloads.length) await notifRepo.save(payloads);
          } catch (adminNotifyErr) {
            console.warn("[Scheduling] admin transfer notify skipped:", adminNotifyErr);
          }
        } catch (notifyErr) {
          console.warn("[Scheduling] transfer notify skipped:", notifyErr);
        }
      }

      return res.json({
        ok: true,
        message: newMachineId
          ? `Job moved to ${newMachineName}. Estimated completion recalculated.`
          : "Assignment updated successfully",
        assignment: updatedAssignment,
        operation_job_id: operationJobId,
        categoryMoveWarning,
      });

    } catch (err: any) {
      if (err.isWarning) {
        return res.status(400).json({ ok: false, ...err.data });
      }

      const status =
        err.message === "Assignment not found" || err.message === "Machine not found"
          ? 404
          : err.message.includes("read-only") ||
            err.message.includes("Use the shop-floor") ||
            err.message.includes("Only one job") ||
            err.message.includes("Produced quantity")
            ? 400
            : 500;
      return res.status(status).json({
        ok: false,
        message: err.message,
        details: err.details,
        resolution: err.resolution,
      });
    }
  },

  // Unassign job (delete assignment)
  async unassignJob(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);

      await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
        const assignmentRepo = transactionalEntityManager.getRepository(JobScheduleAssignment);
        const assignment = await assignmentRepo.findOne({
          where: { id: assignmentId },
          lock: { mode: "pessimistic_write" }
        });

        if (!assignment) throw new Error("Assignment not found");

        // Don't allow unassignment if job is running or completed
        if (assignment.schedulingStatus === "running" || assignment.schedulingStatus === "completed") {
          throw new Error("Cannot unassign job that is running or completed");
        }

        await assignmentRepo.remove(assignment);
      });

      return res.json({ ok: true, message: "Job unassigned successfully" });
    } catch (err: any) {
      console.error("[Scheduling] unassignJob error", err);
      const status = err.message === "Assignment not found" ? 404 : (err.message.includes("Cannot unassign") ? 400 : 500);
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  // Get unassigned jobs (jobs not yet scheduled)
  // IMPORTANT: Only returns operation jobs (Scheduling type with "Operation:" in notes)
  // This aligns with Fulcrum Pro's model where operations are the schedulable units
  async getUnassignedJobs(req: Request, res: Response) {
    try {
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

      // Get all operation jobs (Scheduling type with "Operation:" in job_notes)
      // These are the individual routing operations that need to be scheduled
      const allOperationJobs = await jobRepo
        .createQueryBuilder("job")
        .leftJoinAndSelect("job.item", "item")
        .leftJoinAndSelect("item.salesOrder", "order")
        .where("job.job_type = :jobType", { jobType: "Scheduling" })
        .andWhere("job.job_notes LIKE :pattern", { pattern: "%Operation:%" })
        .orderBy("job.created_at", "DESC")
        .getMany();

      console.log(`[Scheduling] Found ${allOperationJobs.length} operation jobs (before filtering assigned)`);

      const categoryIds = [
        ...new Set(
          allOperationJobs
            .map((j) => j.machineWorkCategoryId)
            .filter((id): id is number => id != null && Number(id) > 0)
        ),
      ];
      const categoryNameById = new Map<number, string>();
      if (categoryIds.length) {
        const cats = await AppDataSource.getRepository(MachineWorkCategory).find({
          where: { id: In(categoryIds) },
        });
        for (const c of cats) categoryNameById.set(c.id, c.name);
      }
      const allCatRows = await AppDataSource.getRepository(MachineWorkCategory).find();
      for (const c of allCatRows) categoryNameById.set(c.id, c.name);

      // Get all assigned job IDs (skip orphan assignments whose job row was deleted)
      const assignments = await assignmentRepo.find({ relations: ["job"] });
      const assignedJobIds = new Set<number>();
      for (const row of assignments) {
        if (row.job?.id != null) assignedJobIds.add(row.job.id);
      }

      // Helper function to extract operation information from job notes
      const extractOperationName = (jobNotes: string | null): string => {
        if (!jobNotes) return "Unknown Operation";
        const match = jobNotes.match(/Operation:\s*(.+?)\s*\(/);
        return match ? match[1].trim() : "Unknown Operation";
      };

      const extractSequence = (jobNotes: string | null): number => {
        if (!jobNotes) return 0;
        const match = jobNotes.match(/Sequence:\s*(\d+)/);
        return match ? parseInt(match[1]) : 0;
      };

      // Filter out assigned jobs and find parent Production Job for each operation
      const unassignedOperationJobs = (
        await Promise.all(
          allOperationJobs
            .filter((job) => !assignedJobIds.has(job.id))
            .map(async (job) => {
              const itemId = job.item?.id;
              let parentProductionJob: SalesOrderItemJob | null = null;
              if (itemId) {
                parentProductionJob = await jobRepo.findOne({
                  where: {
                    item: { id: itemId },
                    job_type: "Production",
                  },
                  order: { created_at: "ASC" },
                });
              }

            const qty = Number(job.item?.quantity || 0);
            const price = Number(job.item?.price || 0);
            const operationName = extractOperationName(job.job_notes);
            const sequence = extractSequence(job.job_notes);

            let unassigned_reason: string | null = null;
            if (job.machineWorkCategoryId != null && Number(job.machineWorkCategoryId) > 0) {
              unassigned_reason = await unassignedReasonForCategoryJob(
                Number(job.machineWorkCategoryId),
                categoryNameById.get(Number(job.machineWorkCategoryId)) ?? null
              );
            }

            return {
              id: job.id,
              job_number: job.job_number,
              status: job.status,
              priority: job.priority,
              due_date: job.due_date,
              ordered_qty: job.ordered_qty,
              produced_qty: job.produced_qty,
              item_id: job.item?.id || null,
              item_title: job.item?.itemTitle || null,
              item_subtitle: job.item?.itemSubtitle || null,
              item_price: price,
              item_quantity: qty,
              customer_name:
                job.item?.salesOrder?.customer_name ||
                job.item?.salesOrder?.customer?.customerName ||
                null,
              sales_order_id: job.item?.salesOrder?.id || null,
              sales_order_number: job.item?.salesOrder?.sales_order_number || null,
              estimated_setup_time_minutes: job.estimated_setup_time_minutes,
              estimated_runtime_minutes: job.estimated_runtime_minutes,
              required_machine_type: job.required_machine_type,
              machine_work_category_id: job.machineWorkCategoryId ?? null,
              machine_work_category_name: job.machineWorkCategoryId
                ? categoryNameById.get(job.machineWorkCategoryId) ?? null
                : null,
              unassigned_reason,
              scheduling_priority: job.scheduling_priority,
              can_split: job.can_split,
              // Operation-specific fields
              operation_name: operationName,
              operation_sequence: sequence,
              job_type: job.job_type,
              job_notes: job.job_notes,
              // Parent Production Job context
              parent_job_id: parentProductionJob?.id || null,
              parent_job_status: parentProductionJob?.status || null,
            };
          })
        )
      );

      console.log(`[Scheduling] Returning ${unassignedOperationJobs.length} unassigned operation jobs`);

      return res.json({ ok: true, jobs: unassignedOperationJobs });
    } catch (err: any) {
      console.error("[Scheduling] getUnassignedJobs error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Update sequence order for multiple assignments (for drag-and-drop reordering)
  async updateSequence(req: Request, res: Response) {
    try {
      const { assignments } = req.body; // Array of { id, sequence_order }

      if (!Array.isArray(assignments)) {
        return res.status(400).json({ ok: false, message: "assignments must be an array" });
      }

      await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
        const assignmentRepo = transactionalEntityManager.getRepository(JobScheduleAssignment);
        // Optimize: Update all in parallel within transaction
        // Note: TypeORM doesn't support bulk update with different values easily in one query except via CASE or multiple queries.
        // Multiple queries inside a transaction is fine and safe.
        const updatePromises = assignments.map(({ id, sequence_order }: { id: number; sequence_order: number }) =>
          assignmentRepo.update({ id }, { sequenceOrder: sequence_order })
        );
        await Promise.all(updatePromises);
      });

      return res.json({ ok: true, message: "Sequence updated successfully" });
    } catch (err: any) {
      console.error("[Scheduling] updateSequence error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Complete a Production Job (mark as finished)
  async completeJob(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const userId = (req as any).userId || null;

      await JobCompletionService.completeJob(jobId, userId);

      return res.json({
        ok: true,
        message: "Production Job completed successfully",
        jobId,
      });
    } catch (err: any) {
      console.error("[Scheduling] completeJob error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Get completed jobs
  async getCompletedJobs(req: Request, res: Response) {
    try {
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

      const completedAssignments = await assignmentRepo
        .createQueryBuilder("assignment")
        .leftJoinAndSelect("assignment.job", "job")
        .leftJoinAndSelect("assignment.machine", "machine")
        .leftJoinAndSelect("job.item", "item")
        .leftJoinAndSelect("item.salesOrder", "order")
        .where("assignment.scheduling_status = :status", { status: "completed" })
        .orderBy("assignment.actual_end_time", "DESC")
        .getMany();

      const payload = completedAssignments.map((assignment) => ({
        id: assignment.id,
        job_id: assignment.job.id,
        machine_id: assignment.machine.id,
        machine_name: assignment.machine.name,
        machine_code: assignment.machine.code,
        scheduled_start_time: assignment.scheduledStartTime,
        scheduled_end_time: assignment.scheduledEndTime,
        actual_start_time: assignment.actualStartTime,
        actual_end_time: assignment.actualEndTime,
        setup_time_minutes: assignment.setupTimeMinutes,
        estimated_runtime_minutes: assignment.estimatedRuntimeMinutes,
        actual_runtime_minutes: assignment.actualRuntimeMinutes,
        assigned_quantity: assignment.assignedQuantity,
        scheduling_status: assignment.schedulingStatus,
        sequence_order: assignment.sequenceOrder,
        is_setup_broken: assignment.isSetupBroken || false,
        created_at: assignment.createdAt,
        updated_at: assignment.updatedAt,
        job: {
          id: assignment.job.id,
          job_number: assignment.job.job_number,
          status: assignment.job.status,
          priority: assignment.job.priority,
          due_date: assignment.job.due_date,
          ordered_qty: assignment.job.ordered_qty,
          produced_qty: assignment.job.produced_qty,
          shipped_qty: assignment.job.shipped_qty,
        },
        item: {
          id: assignment.job.item?.id,
          item_title: assignment.job.item?.itemTitle,
          item_subtitle: assignment.job.item?.itemSubtitle,
          item_quantity: Number(assignment.job.item?.quantity || 0),
        },
        sales_order: {
          id: assignment.job.item?.salesOrder?.id,
          sales_order_number: assignment.job.item?.salesOrder?.sales_order_number,
          customer_name: assignment.job.item?.salesOrder?.customer_name,
        },
      }));

      return res.json({ ok: true, jobs: payload });
    } catch (err: any) {
      console.error("[Scheduling] getCompletedJobs error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Get timeline data for an assignment
  async getTimeline(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine", "job.item", "job.item.salesOrder"],
      });

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const now = new Date();
      const setupTimeMinutes = assignment.setupTimeMinutes || 0;
      const runtimeMinutes = assignment.estimatedRuntimeMinutes || 0;

      // Get effective start time
      const effectiveStartTime =
        assignment.actualStartTime ||
        assignment.actualSetupStartTime ||
        assignment.scheduledStartTime;

      if (!effectiveStartTime) {
        return res.json({
          ok: true,
          timeline: {
            hasStartTime: false,
            message: "No start time scheduled yet",
          },
        });
      }

      const startTime = new Date(effectiveStartTime);
      const setupEndTime = new Date(startTime.getTime() + setupTimeMinutes * 60000);
      const operationEndTime = new Date(setupEndTime.getTime() + runtimeMinutes * 60000);

      // Determine current phase
      let currentPhase = "pending";
      if (now < startTime) {
        currentPhase = "pending";
      } else if (now >= startTime && now < setupEndTime) {
        currentPhase = "setup";
      } else if (now >= setupEndTime && now < operationEndTime) {
        currentPhase = "running";
      } else {
        currentPhase = "completed";
      }

      // Calculate time remaining for each phase
      const setupTimeRemaining = Math.max(0, setupEndTime.getTime() - now.getTime());
      const operationTimeRemaining = Math.max(0, operationEndTime.getTime() - now.getTime());
      const totalTimeRemaining = Math.max(0, operationEndTime.getTime() - now.getTime());

      // Calculate progress percentages
      const setupProgress =
        setupTimeMinutes > 0 && now >= startTime
          ? Math.min(100, ((now.getTime() - startTime.getTime()) / (setupTimeMinutes * 60000)) * 100)
          : 0;
      const operationProgress =
        runtimeMinutes > 0 && now >= setupEndTime
          ? Math.min(100, ((now.getTime() - setupEndTime.getTime()) / (runtimeMinutes * 60000)) * 100)
          : 0;

      // Get production due date
      const productionDueDate = assignment.job.item?.production_due_date
        ? new Date(assignment.job.item.production_due_date)
        : null;
      const isOverdue = productionDueDate && operationEndTime > productionDueDate;
      const timeUntilDueDate = productionDueDate
        ? productionDueDate.getTime() - now.getTime()
        : null;

      // Extract operation name and sequence from job notes
      let operationName = null;
      let operationSequence = null;
      let parentJobId: number | null = null;
      if (assignment.job.job_notes?.includes("Operation:") && assignment.job.item?.id) {
        const operationMatch = assignment.job.job_notes.match(/Operation:\s*(.+?)\s*\(/);
        operationName = operationMatch ? operationMatch[1].trim() : null;
        const sequenceMatch = assignment.job.job_notes.match(/Sequence:\s*(\d+)/);
        operationSequence = sequenceMatch ? parseInt(sequenceMatch[1]) : null;
        const prodJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
          where: { item: { id: assignment.job.item.id }, job_type: "Production" as any },
          select: ["id"],
        });
        parentJobId = prodJob?.id || null;
      }

      // Get routing image if available (skip for fully subcontracted - no routing)
      const routingImage = assignment.job?.is_fully_subcontracted
        ? null
        : await getRoutingImageForTimeline(assignment);

      const timeline = {
        assignment_id: assignment.id,
        job_id: assignment.job.id,
        current_phase: currentPhase,
        job: {
          id: assignment.job.id,
          job_number: assignment.job.job_number,
          operation_name: operationName,
          operation_sequence: operationSequence,
          parent_job_id: parentJobId,
          item_title: assignment.job.item?.itemTitle || null,
          item_subtitle: assignment.job.item?.itemSubtitle || null,
        },
        phases: {
          setup: {
            name: "Setup",
            start_time: startTime,
            end_time: setupEndTime,
            duration_minutes: setupTimeMinutes,
            time_remaining_ms: setupTimeRemaining,
            progress: setupProgress,
            status: currentPhase === "setup" ? "active" : now < startTime ? "upcoming" : "completed",
          },
          operation: {
            name: "Operation",
            start_time: setupEndTime,
            end_time: operationEndTime,
            duration_minutes: runtimeMinutes,
            time_remaining_ms: operationTimeRemaining,
            progress: operationProgress,
            status:
              currentPhase === "running"
                ? "active"
                : now < setupEndTime
                  ? "upcoming"
                  : "completed",
          },
          // Also include "running" key for backward compatibility
          running: {
            name: "Operation",
            start_time: setupEndTime,
            end_time: operationEndTime,
            duration_minutes: runtimeMinutes,
            time_remaining_ms: operationTimeRemaining,
            progress: operationProgress,
            status:
              currentPhase === "running"
                ? "active"
                : now < setupEndTime
                  ? "upcoming"
                  : "completed",
          },
        },
        completion: {
          target_time: operationEndTime,
          time_remaining_ms: totalTimeRemaining,
        },
        production_due_date: {
          date: productionDueDate,
          time_until_due_ms: timeUntilDueDate,
          is_overdue: isOverdue,
          sync_status: isOverdue ? "overdue" : timeUntilDueDate && timeUntilDueDate < 24 * 3600000 ? "urgent" : "on_track",
        },
        item: {
          id: assignment.job.item?.id,
          item_title: assignment.job.item?.itemTitle,
          item_subtitle: assignment.job.item?.itemSubtitle,
        },
        machine: {
          id: assignment.machine.id,
          name: assignment.machine.name,
          code: assignment.machine.code,
          type: assignment.machine.machineType || null,
        },
        routing_image: routingImage,
      };

      return res.json({ ok: true, timeline });
    } catch (err: any) {
      console.error("[Scheduling] getTimeline error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Check for status updates (for polling)
  async checkStatusUpdates(req: Request, res: Response) {
    try {
      const { lastUpdate } = req.query;
      const lastUpdateTime = lastUpdate ? new Date(lastUpdate as string) : new Date(Date.now() - 60000); // Default to 1 minute ago

      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

      // Get assignments that were updated since last check
      const updatedAssignments = await assignmentRepo
        .createQueryBuilder("assignment")
        .leftJoinAndSelect("assignment.job", "job")
        .leftJoinAndSelect("assignment.machine", "machine")
        .leftJoinAndSelect("job.item", "item")
        .where("assignment.updated_at > :lastUpdate", { lastUpdate: lastUpdateTime })
        .getMany();

      const updates = updatedAssignments.map((assignment) => ({
        id: assignment.id,
        job_id: assignment.job?.id,
        scheduling_status: assignment.schedulingStatus,
        setup_completed: isSetupAwaitingLabor(assignment) || !!assignment.actualOperationStartTime,
        display_status: displayStatusForAssignment(assignment),
        updated_at: assignment.updatedAt,
      }));

      // Also return live produced quantity for all running/paused assignments
      const runningAssignments = await assignmentRepo
        .createQueryBuilder("assignment")
        .leftJoinAndSelect("assignment.job", "job")
        .where("assignment.scheduling_status IN (:...statuses)", { statuses: ["running", "paused"] })
        .getMany();

      const runningTimers: { id: number; estimated_produced: number }[] = [];
      for (const a of runningAssignments) {
        const timer = await TaskTimerService.getTaskTimerInfo(a.id);
        const qty = a.assignedQuantity ?? a.job?.ordered_qty ?? 0;
        if (timer.operationProgress > 0 && qty > 0) {
          runningTimers.push({
            id: a.id,
            estimated_produced: unitsFromProgressPercent(timer.operationProgress, qty),
          });
        }
      }

      return res.json({
        ok: true,
        updates,
        running_timers: runningTimers,
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      console.error("[Scheduling] checkStatusUpdates error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /**
   * Helper: Get routing image for assignment
   */
  async getRoutingImageForAssignment(assignment: JobScheduleAssignment): Promise<string | null> {
    try {
      if (!assignment.job.job_notes?.includes("Operation:") || !assignment.job.item?.itemId) {
        return null;
      }

      const routingRepo = AppDataSource.getRepository(Routing);
      const operationMatch = assignment.job.job_notes.match(/Operation:\s*(.+?)\s*\(/);
      const operationName = operationMatch ? operationMatch[1].trim() : null;

      if (operationName) {
        const routingOp = await routingRepo.findOne({
          where: {
            itemId: assignment.job.item.itemId,
            operationName: operationName,
          },
        });
        return routingOp?.imageUrl || null;
      }
      return null;
    } catch (err) {
      console.warn(`[Scheduling] Error getting routing image:`, err);
      return null;
    }
  },

  // ===============================
  // Queue Management Endpoints
  // ===============================

  // Get queue for a specific machine
  async getMachineQueue(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.machineId);
      const dateParam = req.query.date as string | undefined;
      const date = dateParam ? new Date(dateParam) : undefined;

      if (isNaN(machineId)) {
        return res.status(400).json({ ok: false, message: "Invalid machine ID" });
      }

      const queue = await TaskQueueService.buildMachineQueue(machineId, date);

      const payload = queue.map((assignment) => ({
        id: assignment.id,
        job_id: assignment.job.id,
        machine_id: assignment.machine.id,
        queue_position: assignment.queuePosition,
        sequence_order: assignment.sequenceOrder,
        scheduling_status: assignment.schedulingStatus,
        scheduled_start_time: assignment.scheduledStartTime,
        estimated_completion_time: assignment.estimatedCompletionTime,
        job: {
          id: assignment.job.id,
          status: assignment.job.status,
          priority: assignment.job.priority,
          due_date: assignment.job.due_date,
        },
        item: {
          id: assignment.job.item?.id,
          item_title: assignment.job.item?.itemTitle,
        },
      }));

      return res.json({ ok: true, queue: payload });
    } catch (err: any) {
      console.error("[Scheduling] getMachineQueue error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Reorder queue for a machine
  async reorderQueue(req: Request, res: Response) {
    const movedId = req.body.movedAssignmentId != null ? Number(req.body.movedAssignmentId) : null;
    const ids = Array.isArray(req.body.assignmentIds) ? req.body.assignmentIds.map(Number) : [];
    const machineIdNum = req.body.machineId != null ? Number(req.body.machineId) : NaN;
    const touches442 =
      ids.includes(275) ||
      movedId === 275 ||
      ids.some((id: number) => id === 275 || id === 276);

    try {
      const { machineId, assignmentIds, override_break_setup, producedQty, scrappedQty } = req.body;
      if (touches442 || Number(machineId) === 18) {
        console.warn("[Scheduling:reorder] reorderQueue request", {
          machineId,
          movedAssignmentId: movedId,
          assignmentIds: ids,
          override_break_setup: Boolean(override_break_setup),
        });
      }

      if (!machineId || !Array.isArray(assignmentIds)) {
        return res.status(400).json({
          ok: false,
          message: "machineId and assignmentIds array are required",
        });
      }

      const orderedIds = assignmentIds.map(Number);

      const onBreakSetup = async (brokenJob: JobScheduleAssignment) => {
        try {
          const { ShopFloorAlertNotificationService } = await import("../services/shopFloorAlertNotificationService");
          await ShopFloorAlertNotificationService.sendSetupBrokenEmail(brokenJob);
        } catch (e) {
          console.error("Failed to send setup broken email:", e);
        }
      };

      await TaskQueueService.reorderQueue(Number(machineId), orderedIds, override_break_setup, onBreakSetup, Number(producedQty) || 0, Number(scrappedQty) || 0);
      const { resolveQueueColorCollisions } = await import("../services/scheduleColorService");
      await resolveQueueColorCollisions(
        Number(machineId),
        orderedIds,
        req.body.movedAssignmentId != null ? Number(req.body.movedAssignmentId) : null
      );
      await ScheduleEtaService.recalculateMachineQueueEtas(Number(machineId));

      // When a job is promoted to queue head, re-check leave hierarchy and notify.
      const headId = orderedIds[0];
      if (headId) {
        try {
          await ensureResponsibleAvailableForAssignment(headId);
        } catch (leaveErr) {
          console.warn("[Scheduling] leave reassignment on reorder skipped:", leaveErr);
        }
      }

      if (touches442 || Number(machineId) === 18) {
        const afterQueue = await TaskQueueService.buildMachineQueue(Number(machineId));
        console.warn(
          "[Scheduling:reorder] reorderQueue success — queue now:",
          afterQueue.map((a) => ({
            id: a.id,
            job: (a.job as { job_number?: string } | undefined)?.job_number ?? a.job?.id,
            qp: a.queuePosition,
            seq: a.sequenceOrder,
            status: a.schedulingStatus,
          }))
        );
      }

      return res.json({ ok: true, message: "Queue reordered successfully" });
    } catch (err: any) {
      console.error("[Scheduling] reorderQueue error", err);
      if (touches442 || machineIdNum === 18) {
        console.warn("[Scheduling:reorder] reorderQueue failed", err?.message, err?.data);
      }
      if (err.isWarning) {
        return res.status(400).json({ ok: false, ...err.data });
      }
      const status =
        err.message?.includes("in progress") || err.message?.includes("Produced quantity") ? 400 : 500;
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  // ===============================
  // Task Timer Endpoints
  // ===============================

  // Get tasks completing today
  async getTasksCompletingToday(req: Request, res: Response) {
    try {
      const machineIdParam = req.query.machineId as string | undefined;
      const dateParam = req.query.date as string | undefined;

      const machineId = machineIdParam ? Number(machineIdParam) : undefined;
      const date = dateParam ? new Date(dateParam) : undefined;

      if (machineIdParam && isNaN(machineId!)) {
        return res.status(400).json({ ok: false, message: "Invalid machine ID" });
      }

      const tasks = await TaskTimerService.getTasksCompletingToday(machineId, date);

      const payload = tasks.map((assignment) => {
        const timerInfo = TaskTimerService.calculateTaskCompletionTime(assignment);
        const now = new Date();
        const timeRemaining = timerInfo
          ? Math.max(0, timerInfo.getTime() - now.getTime())
          : null;

        return {
          id: assignment.id,
          job_id: assignment.job.id,
          machine_id: assignment.machine.id,
          machine_name: assignment.machine.name,
          estimated_completion_time: assignment.estimatedCompletionTime || timerInfo,
          time_remaining: timeRemaining,
          scheduling_status: assignment.schedulingStatus,
          job: {
            id: assignment.job.id,
            status: assignment.job.status,
            priority: assignment.job.priority,
            due_date: assignment.job.due_date,
          },
          item: {
            id: assignment.job.item?.id,
            item_title: assignment.job.item?.itemTitle,
            item_subtitle: assignment.job.item?.itemSubtitle,
          },
        };
      });

      return res.json({ ok: true, tasks: payload });
    } catch (err: any) {
      console.error("[Scheduling] getTasksCompletingToday error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Get timer info for a specific task
  async getTaskTimer(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      // Enforce planned caps logic has been removed. 
      // The timers will continue until the machinist manually marks setup/runtime as completed.

      const timerInfo = await TaskTimerService.getTaskTimerInfo(assignmentId);

      // Add produced quantity and job info for live display
      const repo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await repo.findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item"],
      });
      const produced = getBaselineProducedQty(assignment!);
      const assigned = getAssignedOperationQuantity(assignment!);
      const schedulingStatus = assignment?.schedulingStatus ?? null;
      const runtimeSec = timerInfo.runtime_elapsed_seconds ?? 0;
      let estimatedProduced = produced;
      if (schedulingStatus === "running" || schedulingStatus === "paused") {
        estimatedProduced = estimateProducedFromRuntimeElapsed(assignment!, runtimeSec);
      }

      return res.json({
        ok: true,
        timer: {
          ...timerInfo,
          produced_qty: produced,
          assigned_quantity: assigned,
          scheduling_status: schedulingStatus,
          estimated_produced: estimatedProduced,
        },
      });
    } catch (err: any) {
      console.error("[Scheduling] getTaskTimer error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // ===============================
  // Task Completion Endpoints
  // ===============================

  // Manually complete a task
  async completeTask(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const userId = (req as any).userId;

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      await TaskCompletionService.completeTask(assignmentId, userId);

      // Get next task if available
      const repo = AppDataSource.getRepository(JobScheduleAssignment);
      const completedAssignment = await repo.findOne({
        where: { id: assignmentId },
        relations: ["machine"],
      });

      let nextTask = null;
      if (completedAssignment?.machine?.id) {
        nextTask = await TaskQueueService.getNextTaskInQueue(completedAssignment.machine.id);
      }

      return res.json({
        ok: true,
        message: "Task completed successfully",
        next_task: nextTask
          ? {
            id: nextTask.id,
            job_id: nextTask.job.id,
            scheduling_status: nextTask.schedulingStatus,
          }
          : null,
      });
    } catch (err: any) {
      console.error("[Scheduling] completeTask error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Complete task with manual/backdated entry (for historical jobs)
  async completeTaskManual(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const userId = (req as any).userId;
      const body = req.body || {};

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      await TaskCompletionService.completeTaskWithManualEntry(assignmentId, {
        actual_start_time: body.actual_start_time,
        actual_end_time: body.actual_end_time,
        pause_count: body.pause_count != null ? Number(body.pause_count) : undefined,
        total_pause_duration_minutes: body.total_pause_duration_minutes != null ? Number(body.total_pause_duration_minutes) : undefined,
        actual_runtime_minutes: body.actual_runtime_minutes != null ? Number(body.actual_runtime_minutes) : undefined,
        actual_runtime_seconds: body.actual_runtime_seconds != null ? Number(body.actual_runtime_seconds) : undefined,
        produced_qty: body.produced_qty != null ? Number(body.produced_qty) : undefined,
        is_partial_completion: body.is_partial_completion === true,
        time_appeal: body.time_appeal
          ? {
              phase: String(body.time_appeal.phase || "Labor"),
              clockSeconds: Number(body.time_appeal.clockSeconds || 0),
              requestedSeconds: Number(body.time_appeal.requestedSeconds || 0),
              note: String(body.time_appeal.note || "").trim(),
            }
          : undefined,
      }, userId);

      const repo = AppDataSource.getRepository(JobScheduleAssignment);
      const completedAssignment = await repo.findOne({
        where: { id: assignmentId },
        relations: ["machine"],
      });
      let nextTask = null;
      if (completedAssignment?.machine?.id) {
        nextTask = await TaskQueueService.getNextTaskInQueue(completedAssignment.machine.id);
      }

      return res.json({
        ok: true,
        message: "Task completed with manual entry",
        next_task: nextTask
          ? { id: nextTask.id, job_id: nextTask.job.id, scheduling_status: nextTask.schedulingStatus }
          : null,
      });
    } catch (err: any) {
      console.error("[Scheduling] completeTaskManual error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async takeoverTask(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const userId = (req as any).userId;

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      await TaskCompletionService.takeoverTask(assignmentId, userId);
      return res.json({ ok: true, message: "Task taken over successfully" });
    } catch (err: any) {
      console.error("[Scheduling] takeoverTask error", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to takeover task" });
    }
  },

  // Break setup / pause job for queue reorder (setup or labor, including 0 produced)
  async breakSetup(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const userId = (req as any).userId;
      const { producedQty, scrappedQty } = req.body;

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const before = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine"],
      });

      if (!before) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const assignedQty = Math.max(1, Number(before.assignedQuantity || before.job?.ordered_qty || 1));
      const baseline = getBaselineProducedQty(before);
      let pQty =
        producedQty !== undefined && producedQty !== null && String(producedQty).trim() !== ""
          ? Number(producedQty)
          : NaN;

      if (!Number.isFinite(pQty) && before.actualOperationStartTime) {
        const timerInfo = await TaskTimerService.getTaskTimerInfo(before.id);
        const runtimeSec = Number(timerInfo?.runtime_elapsed_seconds ?? 0);
        const estimated = estimateProducedFromRuntimeElapsed(before, runtimeSec);
        pQty = Math.min(Math.max(0, assignedQty - 1), estimated);
      } else if (!Number.isFinite(pQty)) {
        pQty = baseline;
      }
      if (!Number.isFinite(pQty)) pQty = 0;
      const sQty = Number(scrappedQty) || 0;

      const { splitAssignment } = await TaskCompletionService.breakOperationForQueue(
        assignmentId,
        pQty,
        sQty,
        userId
      );

      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine"],
      });

      if (assignment?.machine?.id) {
        await ScheduleEtaService.recalculateMachineQueueEtas(assignment.machine.id);
      }

      try {
        const { ShopFloorAlertNotificationService } = await import("../services/shopFloorAlertNotificationService");
        if (assignment) await ShopFloorAlertNotificationService.sendSetupBrokenEmail(assignment);
      } catch (e) {
        console.error("Failed to send setup broken email:", e);
      }

      return res.json({
        ok: true,
        message: "Job broken — timers stopped and moved to pending queue.",
        assignment,
        split_assignment: splitAssignment,
      });
    } catch (err: any) {
      console.error("[Scheduling] breakSetup error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Start the next task in queue
  async startNextTask(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const userId = (req as any).userId;

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      await TaskCompletionService.startNextTask(assignmentId, userId);

      // Get updated assignment
      const repo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await repo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine", "job.item"],
      });

      return res.json({
        ok: true,
        message: "Task started successfully",
        assignment: assignment
          ? {
            id: assignment.id,
            scheduling_status: assignment.schedulingStatus,
            estimated_completion_time: assignment.estimatedCompletionTime,
          }
          : null,
      });
    } catch (err: any) {
      console.error("[Scheduling] startNextTask error", err);
      const isAuthError = err.message?.includes("assigned") || err.message?.includes("Only");
      return res.status(isAuthError ? 403 : 500).json({ ok: false, message: err.message });
    }
  },

  async finishSetup(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const userId = (req as any).userId;

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      await TaskCompletionService.finishSetupAndStartRuntime(assignmentId, userId);

      const repo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await repo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine", "job.item"],
      });

      return res.json({
        ok: true,
        message: "Setup finished, runtime started",
        assignment: assignment
          ? {
            id: assignment.id,
            scheduling_status: assignment.schedulingStatus,
            estimated_completion_time: assignment.estimatedCompletionTime,
          }
          : null,
      });
    } catch (err: any) {
      console.error("[Scheduling] finishSetup error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async markSetupComplete(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      await TaskCompletionService.markSetupComplete(assignmentId, {
        actualSetupSeconds:
          req.body?.actual_setup_seconds != null
            ? Number(req.body.actual_setup_seconds)
            : undefined,
        actualSetupMinutes:
          req.body?.actual_setup_minutes != null
            ? Number(req.body.actual_setup_minutes)
            : undefined,
        actualSetupStartTime: req.body?.actual_setup_start_time
          ? new Date(req.body.actual_setup_start_time)
          : undefined,
        actualSetupEndTime: req.body?.actual_setup_end_time
          ? new Date(req.body.actual_setup_end_time)
          : undefined,
        userId: (req as any).userId || undefined,
      });

      return res.json({
        ok: true,
        message: "Setup marked complete. Click Start Runtime when ready.",
      });
    } catch (err: any) {
      console.error("[Scheduling] markSetupComplete error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async submitTimeAppeal(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const userId = (req as any).userId;
      const body = req.body || {};

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      const phase = String(body.phase || "Labor") === "Setup" ? "Setup" : "Labor";

      const directorBypass = await userRoleBypassesOperationTimeApproval(userId);

      await TaskCompletionService.submitOperationTimeAppeal(
        assignmentId,
        {
          phase,
          clockSeconds: Number(body.clock_seconds ?? body.clockSeconds ?? 0),
          requestedSeconds: Number(body.requested_seconds ?? body.requestedSeconds ?? 0),
          note: String(body.note || body.reason || "").trim(),
          workDate: body.work_date ? String(body.work_date) : undefined,
          workStartTime: body.work_start_time ? String(body.work_start_time) : undefined,
          workEndTime: body.work_end_time ? String(body.work_end_time) : undefined,
        },
        userId
      );

      return res.json({
        ok: true,
        autoApproved: directorBypass,
        message: directorBypass
          ? "Time adjustment applied."
          : "Time adjustment appeal submitted to your line manager.",
      });
    } catch (err: any) {
      console.error("[Scheduling] submitTimeAppeal error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async pauseTask(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const userId = (req as any).userId || (req as any).user?.id;

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      await TaskCompletionService.pauseTask(assignmentId, userId);

      return res.json({ ok: true, message: "Task paused" });
    } catch (err: any) {
      console.error("[Scheduling] pauseTask error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async resumeTask(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const userId = (req as any).userId || (req as any).user?.id;

      if (isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const access = await ensureMachinistAccessToAssignment(req, assignmentId);
      if (isMachinistAccessError(access)) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }

      await TaskCompletionService.resumeTask(assignmentId, userId);

      return res.json({ ok: true, message: "Task resumed" });
    } catch (err: any) {
      console.error("[Scheduling] resumeTask error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};

async function getRoutingImageForTimeline(assignment: JobScheduleAssignment): Promise<string | null> {
  try {
    if (!assignment.job?.job_notes?.includes("Operation:") || !assignment.job?.item?.itemId) {
      return null;
    }
    const routingRepo = AppDataSource.getRepository(Routing);
    const operationMatch = assignment.job.job_notes.match(/Operation:\s*(.+?)\s*\(/);
    const operationName = operationMatch ? operationMatch[1].trim() : null;
    if (operationName) {
      const routingOp = await routingRepo.findOne({
        where: {
          itemId: assignment.job.item.itemId,
          operationName: operationName,
        },
      });
      return routingOp?.imageUrl || null;
    }
    return null;
  } catch (err) {
    console.warn(`[Scheduling] Error getting routing image:`, err);
    return null;
  }
}

