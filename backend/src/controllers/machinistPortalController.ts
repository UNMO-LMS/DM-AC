import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItemAttachment } from "../entity/SalesOrderItemAttachment";
import { UserMachine } from "../entity/UserMachine";
import { Machine } from "../entity/Machine";
import { MachinistAbsence } from "../entity/MachinistAbsence";
import { JobComponentConditionLog } from "../entity/JobComponentConditionLog";
import {
  getPendingMachineIdsForUser,
  requestMachineAssignments,
} from "../services/machineAssignmentRequestService";
import { Routing } from "../entity/Routing";
import { TaskQueueService } from "../services/taskQueueService";
import { TaskTimerService } from "../services/taskTimerService";
import { JobComponentAvailabilityService } from "../services/jobComponentAvailabilityService";
import { computeRoutingLockedStatus } from "../services/machinistRoutingLockService";
import { backfillMissingSchedulingAssignments } from "../services/schedulingAssignmentBackfillService";
import { resolveAssignmentFirstOff, applyResolvedFirstOffToAssignment } from "../services/assignmentFirstOffResolver";
import {
  buildShopFloorProgress,
  pickPrimaryShopFloorAssignment,
  resolveShopFloorCardStatus,
  sortShopFloorCards,
} from "../services/shopFloorCardBuilder";
import { resolveNextMachinistOperation } from "../services/resolveNextMachinistOperation";
import { summarizeTimeApprovalForApi } from "../services/operationTimeApprovalService";
import {
  foRuleLaborRuntimePlan,
  foPlanAssumesApproved,
  foRunPieceRuleApiFields,
} from "../services/operationTimePlan";
import {
  computeQueueAccessForAssignment,
  resolveQueueAccessForAssignment,
  resolveRoutingLockedAssignmentIds,
} from "../services/machinistQueueAccessService";
import {
  allocateFreeIssueReplacementAndUnlock,
  getBomRequiredQtyForComponent,
  getFreeIssueReplacementAvailability,
  markDestroyedReplacementsResolvedForItem,
} from "../services/freeIssueMaterialService";
import {
  isMachinistAuthorizedForSetup,
  loadSetupAuthCache,
  setupPendingReasonForAssignee,
} from "../services/machinistSetupAuthorization";
import { getVisibleMachineIdsForUser, getCandidateMachineIdsForUser, userCanSeeAssignment, machinistCanViewAssignment, resolveResponsibleUserIdForMachine, handoffAssignmentResponsibility, canHandoffAssignment, getTagsForResource } from "../services/workflow/resourceTagAccess";
import {
  canPerformFirstOffInspection,
  getSetupCompletedByUserId,
  loadUserForWorkflowCheck,
  buildWorkflowTeamSummary,
} from "../services/workflow/assignmentWorkflowAccess";
import { ensureResponsibleAvailableForAssignment } from "../services/workflow/leaveJobRerouteService";
import { WorkflowTagMembership } from "../entity/WorkflowTagMembership";
import { In, IsNull, Not } from "typeorm";
import { ItemTag } from "../entity/ItemTag";
import { Item } from "../entity/Item";
import { resolveMachineDisplayImage } from "../utils/machineDisplayImage";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { getItemCategoryFromTags } from "../utils/itemCategoryUtils";
import { User } from "../entity/User";
import { ItemInventory } from "../entity/ItemInventory";
import {
  extractRoutingLookupFromJobNotes,
  isFoRunPieceRuleEnabled,
  isProcessWorkcenter,
  isRuntimePlanBackfillEligible,
  resolveAssignmentPlanningQty,
  runtimePlanFromRouting,
} from "../services/operationTimePlan";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { PurchaseComment } from "../entity/PurchaseComment";
import { Vendor } from "../entity/Vendor";
import { generatePurchaseOrderNumber } from "./purchaseOrder.controller";
import {
  getComponentConditionHistory,
  getComponentConditionSummary,
  submitComponentCondition,
} from "../services/jobComponentConditionService";
import {
  getActiveOperatorFromNotes,
  getActiveMachineIssueFromNotes,
  getActiveMachineIssuesFromNotes,
  getMachineIssueHistoryFromNotes,
  getActiveToolBreakageBlock,
  getActiveToolBreakageAlert,
  getToolBreakageHistoryFromNotes,
  getPendingToolResolutionRequestFromNotes,
  parseAssignmentNotes,
  recordSessionStop,
  isAwaitingLaborStart,
  isLaborPhaseOpenForShopFloor,
  userIsInvolvedInAssignment,
  resolveSetupResponsibleUserId,
  getBaselineProducedQty,
  getAssignedOperationQuantity,
  AssignmentMachineIssue,
  ToolBreakageInfo,
  ToolBreakageResolutionRequest,
  isHaltingMachineIssue,
  isSetupCompleteOnAssignment,
} from "../services/schedulingAssignmentMeta";
import { ShopFloorAlertNotificationService } from "../services/shopFloorAlertNotificationService";
import { MachineMaintenance } from "../entity/MachineMaintenance";
import { JobStatusNotificationService } from "../services/jobStatusNotificationService";
import { notifyFreeIssueMaterialDestroyed } from "../services/freeIssueNotificationService";
import { TaskCompletionService } from "../services/taskCompletionService";
import path from "path";
import fs from "fs";
import { resolveUploadOnDisk, normalizeUploadUrlPath } from "../utils/uploadsPath";
import { getCadModelForItem, resolveCadStepOnDisk } from "../services/cadModelService";
import {
  isFreeIssueAssignmentJob,
  resolveMaterialJobIdForAssignment,
} from "../services/freeIssueMaterialService";
import { getResourcesAllocationBlockForAssignment } from "../services/assertResourcesAllocatedForShopFloor";
import { generateCustomerFreeIssueGrnNumber } from "../services/freeIssueGrnService";
import {
  buildMachineBreakdownFromIssue,
  hasMachineActiveIssue,
  isMachineBroken,
  resolveMachineBreakdown,
  setMachineActiveBreakdown,
} from "../services/machineBreakdownService";

/** Pause live clocks and freeze setup seconds at halt (tool breakage / machine issue / admin lock).
 * Open to any reporter — does not require being the active operator, and does not steal that lock.
 */
async function freezeAssignmentTimersForToolHalt(assignmentId: number, userId?: number): Promise<void> {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  let row = await repo.findOne({ where: { id: assignmentId } });
  if (!row) return;

  if (row.schedulingStatus === "running" || row.schedulingStatus === "setup_ready") {
    try {
      await TaskCompletionService.pauseTask(assignmentId, userId, { reason: "safety_halt" });
    } catch (err) {
      console.warn(
        `[MachinistPortal] safety halt pause failed for assignment ${assignmentId}:`,
        (err as Error)?.message || err
      );
    }
  }

  row = await repo.findOne({ where: { id: assignmentId } });
  if (!row) return;

  const now = new Date();
  const timerInfo = await TaskTimerService.getTaskTimerInfo(assignmentId);
  const setupSec = Math.max(0, Number(timerInfo.setup_elapsed_seconds ?? 0));
  const meta = parseAssignmentNotes(row.notes);
  const prevPause = (meta._pause || {}) as {
    pausedAt?: string;
    totalPausedMs?: number;
    pauseCount?: number;
  };

  // Already paused with an open pause clock — only freeze elapsed setup for timer display.
  if (row.schedulingStatus === "paused" && prevPause.pausedAt) {
    meta._setupElapsedSeconds = setupSec;
    if (userId) meta._safetyHaltByUserId = userId;
    meta._safetyHaltAt = meta._safetyHaltAt || now.toISOString();
    row.notes = JSON.stringify(meta);
    await repo.save(row);
    return;
  }

  if (!prevPause.pausedAt) {
    prevPause.pausedAt = now.toISOString();
    prevPause.pauseCount = Number(prevPause.pauseCount || row.pauseCount || 0) + 1;
  }
  meta._pause = prevPause;
  meta._setupElapsedSeconds = setupSec;
  meta._safetyHaltAt = now.toISOString();
  if (userId) meta._safetyHaltByUserId = userId;
  row.schedulingStatus = "paused";
  row.notes = recordSessionStop(JSON.stringify(meta), "paused", now);
  await repo.save(row);
}

async function assertMachinistAssignmentAccess(userId: number, assignmentId: number) {
  const assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
    where: { id: assignmentId },
    relations: ["job", "job.item", "machine"],
  });
  if (!assignment) {
    return { ok: false as const, status: 404, message: "Assignment not found" };
  }
  if (assignment.machine?.id) {
    const { ownedMachineIds } = await getCandidateMachineIdsForUser(userId);
    const canView = await machinistCanViewAssignment(userId, assignment, new Set(ownedMachineIds));
    if (!canView) {
      return { ok: false as const, status: 403, message: "Forbidden" };
    }
  }
  // Stock jobs (and their operation jobs) have no SO line — fall back to the job's catalog item,
  // then the parent stock job's, so drawings / CAD previews work on the shop floor too.
  let catalogItemId: number | null =
    assignment.job?.item?.itemId ?? (assignment.job as any)?.catalogItemId ?? null;
  if (!catalogItemId && assignment.job?.parentJobId) {
    const parent = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
      where: { id: assignment.job.parentJobId },
      relations: ["item"],
    });
    catalogItemId = parent?.item?.itemId ?? (parent as any)?.catalogItemId ?? null;
  }
  return { ok: true as const, assignment, catalogItemId: catalogItemId ? Number(catalogItemId) : null };
}

function parseCatalogAttachmentPaths(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((a) => (typeof a === "string" ? a : (a as any)?.path || (a as any)?.url || ""))
      .map((p) => String(p || "").trim().replace(/\\/g, "/"))
      .filter(Boolean);
  }
  if (typeof raw === "string") {
    const t = raw.trim();
    if (!t) return [];
    try {
      const parsed = JSON.parse(t);
      if (Array.isArray(parsed)) return parseCatalogAttachmentPaths(parsed);
    } catch {
      /* csv */
    }
    return t.split(",").map((p) => p.trim().replace(/\\/g, "/")).filter(Boolean);
  }
  return [];
}

async function computeLockedStatus(assignments: JobScheduleAssignment[]) {
  return computeRoutingLockedStatus(assignments);
}

export const machinistPortalController = {
  async getJobs(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const { ownedMachineIds, allMachineIds: machineIds } = await getCandidateMachineIdsForUser(userId);
      const ownedSet = new Set(ownedMachineIds);

      const status = req.query.status as string | undefined;
      const search = (req.query.search as string)?.trim();
      const machineIdParam = req.query.machineId as string | undefined;
      const machineIdFilter = machineIdParam ? Number(machineIdParam) : null;
      const runnableOnly = String(req.query.runnableOnly || "") === "true";
      // Fire backfill in background if 60s cooldown elapsed
      backfillMissingSchedulingAssignments().catch(() => {});

      const repo = AppDataSource.getRepository(JobScheduleAssignment);

      let qb = repo
        .createQueryBuilder("assignment")
        .leftJoinAndSelect("assignment.job", "job")
        .leftJoinAndSelect("assignment.machine", "machine")
        .leftJoinAndSelect("job.item", "item")
        .leftJoinAndSelect("item.salesOrder", "salesOrder")
        .where(
          "(assignment.scheduling_status != :cancelled OR assignment.notes LIKE :subconInProgress)",
          { cancelled: "cancelled", subconInProgress: "%_subcontractedWhileInProgress%" }
        )
        .andWhere(
          "(job.is_fully_subcontracted IS NULL OR job.is_fully_subcontracted = 0 OR job.produced_qty > 0 OR assignment.scheduling_status = 'completed')"
        )
        .andWhere(
          "(job.sourceType IS NULL OR job.sourceType != 'subcontract_full' OR job.produced_qty > 0 OR assignment.scheduling_status = 'completed')"
        )
        .andWhere(
          "(item.is_subcontracted IS NULL OR item.is_subcontracted = 0 OR job.is_fully_subcontracted = 0 OR job.produced_qty > 0 OR assignment.scheduling_status = 'completed' OR assignment.notes LIKE :subconInProgress)"
        )
        .andWhere("(machine.category IS NULL OR machine.category != 'subcontractor')")
        .orderBy("assignment.scheduled_start_time", "ASC")
        .addOrderBy("assignment.created_at", "DESC");

      // We remove the machineIds filter so every person can see all jobs.
      // If a specific machine filter is provided via query param, apply it:
      if (machineIdFilter) {
        qb = qb.andWhere("assignment.machine_id = :mid", { mid: machineIdFilter });
      }

      if (search) {
        const cleanSearch = search.trim();
        const searchPat = `%${cleanSearch}%`;

        // Parse numeric job ID or number query (e.g. "Job 87", "#87", "87", "87.2")
        const jobNumMatch = cleanSearch.match(/^(?:job\s*#?|#)?\s*(\d+)(?:\.(\d+))?$/i);
        const parsedJobId = jobNumMatch ? Number(jobNumMatch[1]) : (isNaN(Number(cleanSearch)) ? -1 : Number(cleanSearch));
        const hasJobNum = !isNaN(parsedJobId) && parsedJobId > 0;
        const jobPrefixPat = hasJobNum ? `${parsedJobId}.%` : null;

        // Check if query is an operation code like "OP2" or "OP 2"
        const opMatch = cleanSearch.match(/^op\s*(\d+)$/i);
        const opSeq = opMatch ? parseInt(opMatch[1], 10) : null;
        const opSeqPat = opSeq ? `%.${opSeq}` : null;
        const opNotePat = opSeq ? `%Sequence: ${opSeq}%` : null;

        // Check matching operator users
        const matchingUsers = await AppDataSource.getRepository(User)
          .createQueryBuilder("u")
          .where("u.fullName LIKE :namePat", { namePat: searchPat })
          .select(["u.id"])
          .getMany()
          .catch(() => []);
        const operatorUserIds = matchingUsers.map((u) => u.id);

        const conditions: string[] = [
          "item.item_title LIKE :searchPat",
          "salesOrder.customer_name LIKE :searchPat",
          "salesOrder.sales_order_number LIKE :searchPat",
          "machine.name LIKE :searchPat",
          "job.job_number = :cleanSearch",
        ];

        const params: Record<string, any> = {
          searchPat,
          cleanSearch,
        };

        if (hasJobNum) {
          conditions.push(
            "job.id = :parsedJobId",
            "job.parent_job_id = :parsedJobId",
            "job.job_number = :jobNumStr",
            "job.job_number LIKE :jobPrefixPat"
          );
          params.parsedJobId = parsedJobId;
          params.jobNumStr = String(parsedJobId);
          params.jobPrefixPat = jobPrefixPat;
        }

        if (opSeq) {
          conditions.push("job.job_number LIKE :opSeqPat");
          params.opSeqPat = opSeqPat;
          if (opNotePat) {
            conditions.push("job.job_notes LIKE :opNotePat");
            params.opNotePat = opNotePat;
          }
        }

        if (operatorUserIds.length > 0) {
          conditions.push("assignment.responsibleUserId IN (:...operatorUserIds)");
          params.operatorUserIds = operatorUserIds;
        }

        qb = qb.andWhere(`(${conditions.join(" OR ")})`, params);
      }

      let rawAssignments = await qb.getMany();

      // Deduplicate assignments by operation job ID so each operation appears EXACTLY ONCE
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
      const duplicateIdsToCancel: number[] = [];

      for (const a of rawAssignments) {
        const jobId = a.job?.id ?? (a as any).job_id;
        if (!jobId) {
          deduplicatedMap.set(`assignment_${a.id}`, a);
          continue;
        }

        const canSplit = Boolean(a.job?.can_split);
        const partId = a.productionPartId;
        const key =
          partId != null && partId > 0
            ? `job_${jobId}_part_${partId}`
            : canSplit && a.machine?.id
              ? `job_${jobId}_m_${a.machine.id}`
              : `job_${jobId}`;

        const existing = deduplicatedMap.get(key);
        if (!existing) {
          deduplicatedMap.set(key, a);
        } else {
          const existingWeight = statusWeight[String(existing.schedulingStatus).toLowerCase()] ?? 1;
          const currentWeight = statusWeight[String(a.schedulingStatus).toLowerCase()] ?? 1;

          let keepCurrent = false;
          if (currentWeight > existingWeight) {
            keepCurrent = true;
          } else if (currentWeight === existingWeight) {
            const existingTime = existing.updatedAt ? new Date(existing.updatedAt).getTime() : existing.id;
            const currentTime = a.updatedAt ? new Date(a.updatedAt).getTime() : a.id;
            if (currentTime > existingTime) {
              keepCurrent = true;
            }
          }

          const isProductionPartRow = (row: JobScheduleAssignment) =>
            Boolean(row.productionPartId && row.productionPartId > 0);

          if (keepCurrent) {
            if (
              !isProductionPartRow(existing) &&
              ["pending", "scheduled"].includes(String(existing.schedulingStatus).toLowerCase())
            ) {
              duplicateIdsToCancel.push(existing.id);
            }
            deduplicatedMap.set(key, a);
          } else {
            if (
              !isProductionPartRow(a) &&
              ["pending", "scheduled"].includes(String(a.schedulingStatus).toLowerCase())
            ) {
              duplicateIdsToCancel.push(a.id);
            }
          }
        }
      }

      let allAssignments = Array.from(deduplicatedMap.values());

      if (duplicateIdsToCancel.length > 0) {
        repo.update({ id: In(duplicateIdsToCancel) }, { schedulingStatus: "cancelled" }).catch(() => {});
      }

      // Since all non-subcontracted assignments are fetched above regardless of machine ownership,
      // we no longer need the secondary laborQb fetch. We just map allAssignments.

      // If an assignee is on leave, pass open ops to the next available tag member (notifies both)
      const today = new Date().toISOString().slice(0, 10);
      const activeAbsenceCount = await AppDataSource.getRepository(MachinistAbsence)
        .createQueryBuilder("a")
        .where("a.approval_status = :st", { st: "approved" })
        .andWhere("a.start_date <= :today", { today })
        .andWhere("a.end_date >= :today", { today })
        .getCount()
        .catch(() => 0);

      const openStatuses = new Set([
        "pending",
        "scheduled",
        "setup_pending",
        "setup_ready",
        "running",
        "paused",
      ]);
      let leaveChecks = 0;
      for (const a of allAssignments) {
        if (leaveChecks >= 40) break;
        if (!openStatuses.has(a.schedulingStatus)) continue;
        if (activeAbsenceCount === 0 && a.responsibleUserId != null) continue;
        leaveChecks += 1;
        try {
          const result = await ensureResponsibleAvailableForAssignment(a.id);
          if (result.reassigned && result.toUserId != null) {
            a.responsibleUserId = result.toUserId;
          }
        } catch {
          /* ignore per-assignment leave check errors */
        }
      }

      // Setup & labor: any assigned operator on the machine (not priority #1 only).
      const authCache = await loadSetupAuthCache(
        userId,
        allAssignments.map((a) => a.machine?.id).filter((id): id is number => !!id)
      );
      const visible: (JobScheduleAssignment & { _isUserAuthorized?: boolean })[] = [];
      for (const a of allAssignments) {
        let isUserAuthorized = await isMachinistAuthorizedForSetup(userId, a, ownedSet, authCache);
        (a as any)._isUserAuthorized = isUserAuthorized;

        if (
          !isLaborPhaseOpenForShopFloor(a) &&
          a.responsibleUserId == null &&
          a.machine?.id &&
          ownedSet.has(a.machine.id) // Only auto-assign if they own it
        ) {
          a.responsibleUserId = userId;
          try {
            await repo.save(a);
          } catch {
            /* ignore backfill errors */
          }
        }
        visible.push(a);
      }
      allAssignments = visible as any;

      const lockedMap = await computeLockedStatus(allAssignments);

      // All candidate visible assignments will be mapped so statusCounts are global to the user
      const assignments = allAssignments;

      const now = new Date();
      const routingRepo = AppDataSource.getRepository(Routing);
      const queueMap = new Map<number, Map<number, number>>();
      const machineQueueById = new Map<number, JobScheduleAssignment[]>();
      const machineRoutingLockedIds = new Map<number, Set<number>>();
      const queueMachineIds = Array.from(
        new Set<number>([
          ...machineIds,
          ...allAssignments.map((a) => a.machine?.id).filter((id): id is number => !!id),
        ])
      );
      await Promise.all(
        queueMachineIds.map(async (mid) => {
          const queue = await TaskQueueService.buildMachineQueue(mid);
          machineQueueById.set(mid, queue);
          const pm = new Map<number, number>();
          queue.forEach((a) => {
            if (a.queuePosition) pm.set(a.id, a.queuePosition);
          });
          queueMap.set(mid, pm);
          machineRoutingLockedIds.set(mid, await resolveRoutingLockedAssignmentIds(queue));
        })
      );

      // Pre-fetch tags for all items
      let catalogItemIds = Array.from(
        new Set(
          allAssignments
            .flatMap((a) => [a.job?.item?.itemId, a.job?.catalogItemId])
            .filter((id): id is number => Number.isFinite(Number(id)) && Number(id) > 0)
            .map(Number)
        )
      );
      const missingTitles = Array.from(
        new Set(
          allAssignments
            .filter((a) => !a.job?.item?.itemId && a.job?.item?.itemTitle)
            .map((a) => String(a.job!.item!.itemTitle).trim())
            .filter(Boolean)
        )
      );
      if (missingTitles.length > 0) {
        try {
          const matchedByTitle = await AppDataSource.getRepository(Item)
            .createQueryBuilder("item")
            .where("LOWER(TRIM(item.itemName)) IN (:...titles)", {
              titles: missingTitles.map((t) => t.toLowerCase()),
            })
            .select([
              "item.id",
              "item.itemId",
              "item.itemName",
              "item.itemImage",
              "item.material",
              "item.description",
              "item.attachments",
            ])
            .getMany();
          matchedByTitle.forEach((it) => {
            if (!catalogItemIds.includes(it.id)) {
              catalogItemIds.push(it.id);
            }
          });
        } catch {
          /* ignore */
        }
      }
      const tagsByItem = new Map<number, string[]>();
      if (catalogItemIds.length > 0) {
        const tagRepo = AppDataSource.getRepository(ItemTag);
        const allTags = await tagRepo.find({ where: { itemId: In(catalogItemIds) } });
        allTags.forEach(t => {
          const arr = tagsByItem.get(t.itemId) || [];
          arr.push(t.tagName);
          tagsByItem.set(t.itemId, arr);
        });
      }

      // Pre-fetch all parent Production jobs in ONE batch query
      const allItemIds = Array.from(new Set(allAssignments.map(a => a.job?.item?.id).filter(Boolean))) as number[];
      const prodJobsByItemId = new Map<number, { id: number; earliest_start_date: string | Date | null }>();
      if (allItemIds.length > 0) {
        const prodJobs = await AppDataSource.getRepository(SalesOrderItemJob).find({
          where: { item: { id: In(allItemIds) }, job_type: "Production" as any },
          select: ["id", "earliest_start_date", "item"],
          relations: ["item"]
        });
        prodJobs.forEach(pj => {
          if (pj.item?.id) prodJobsByItemId.set(pj.item.id, pj);
        });
      }

      // Pre-fetch all SalesOrderItemAttachments for SO items
      const soItemAttachmentsMap = new Map<number, string>();
      if (allItemIds.length > 0) {
        try {
          const soAttRepo = AppDataSource.getRepository(SalesOrderItemAttachment);
          const soAtts = await soAttRepo.find({
            where: { item: { id: In(allItemIds) } },
            relations: ["item"]
          });
          soAtts.forEach((att) => {
            if (att.item?.id && att.filePath) {
              const existing = soItemAttachmentsMap.get(att.item.id);
              const path = att.filePath;
              if (!existing || (!/\.(png|jpe?g|webp|gif|svg)$/i.test(existing) && /\.(png|jpe?g|webp|gif|svg)$/i.test(path))) {
                soItemAttachmentsMap.set(att.item.id, path);
              }
            }
          });
        } catch {
          /* ignore */
        }
      }

      // Pre-fetch all Routing operations in ONE batch query
      const routingOpsByItem = new Map<string, string>();
      const routingOpsByItemSequence = new Map<string, Routing>();
      const routingOpsByItemName = new Map<string, Routing>();
      const catalogItemMap = new Map<number, { id: number; itemImage: string | null; itemCode: string | null; itemName: string | null; material: string | null; description: string | null }>();
      const catalogItemByNameMap = new Map<string, { id: number; itemImage: string | null; itemCode: string | null; itemName: string | null; material: string | null; description: string | null }>();
      if (catalogItemIds.length > 0) {
        const allRoutings = await routingRepo.find({
          where: { itemId: In(catalogItemIds) },
          select: ["itemId", "operationName", "operationSequence", "runtimePerUnitMinutes", "isSubcontracted", "imageUrl"]
        });
        allRoutings.forEach(r => {
          routingOpsByItemSequence.set(`${r.itemId}_${r.operationSequence}`, r);
          if (r.itemId && r.operationName) {
            routingOpsByItemName.set(`${r.itemId}_${r.operationName.trim().toLowerCase()}`, r);
          }
          if (r.itemId && r.operationName && r.imageUrl) {
            routingOpsByItem.set(`${r.itemId}_${r.operationName.toLowerCase()}`, r.imageUrl);
          }
        });

        try {
          const itemRepo = AppDataSource.getRepository(Item);
          const catalogItems = await itemRepo.find({
            where: { id: In(catalogItemIds) },
            select: ["id", "itemId", "itemName", "itemImage", "material", "description", "attachments"]
          });
          catalogItems.forEach((ci) => {
            let coverImg = ci.itemImage ? String(ci.itemImage).trim() : null;
            if (!coverImg && ci.attachments) {
              try {
                const atts = typeof ci.attachments === "string" ? JSON.parse(ci.attachments) : ci.attachments;
                if (Array.isArray(atts) && atts.length > 0) {
                  const firstImg = atts.find((a: any) => {
                    const p = typeof a === "string" ? a : a?.path || a?.filePath || "";
                    return /\.(png|jpe?g|webp|gif|svg)$/i.test(p);
                  });
                  if (firstImg) {
                    coverImg = typeof firstImg === "string" ? firstImg : firstImg?.path || firstImg?.filePath;
                  } else {
                    const first = atts[0];
                    coverImg = typeof first === "string" ? first : first?.path || first?.filePath || null;
                  }
                }
              } catch {
                /* ignore */
              }
            }
            const entry = {
              id: ci.id,
              itemImage: coverImg,
              itemCode: ci.itemId || null,
              itemName: ci.itemName || null,
              material: ci.material || null,
              description: ci.description || null,
            };
            catalogItemMap.set(ci.id, entry);
            if (ci.itemName) {
              catalogItemByNameMap.set(ci.itemName.trim().toLowerCase(), entry);
            }
          });
        } catch {
          /* ignore catalog item lookup error */
        }
      }

      // Availability cache per job ID to prevent redundant calculations
      const availabilityCache = new Map<number, any>();

      const userRepo = AppDataSource.getRepository(User);
      const allUsersForSetup = await userRepo.find({
        select: ["id", "fullName", "profileImage", "avatarPresetId"],
      });
      const userMapById = new Map(allUsersForSetup.map((u) => [u.id, u]));

      const routingByAssignmentId = new Map<number, Routing>();
      for (const assignment of assignments) {
        if (!assignment.job) continue;
        const titleKey = assignment.job.item?.itemTitle?.trim().toLowerCase();
        const catalogItemId = Number(
          assignment.job.item?.itemId ??
            assignment.job.catalogItemId ??
            (titleKey ? catalogItemByNameMap.get(titleKey)?.id : 0) ??
            0
        );
        if (!catalogItemId) continue;
        const { sequence, operationName } = extractRoutingLookupFromJobNotes(
          assignment.job.job_notes
        );
        const routing =
          (sequence ? routingOpsByItemSequence.get(`${catalogItemId}_${sequence}`) : undefined) ||
          (operationName
            ? routingOpsByItemName.get(`${catalogItemId}_${operationName.toLowerCase()}`)
            : undefined);
        if (routing) {
          routingByAssignmentId.set(assignment.id, routing);
        }
      }

      const runtimeRepairs: JobScheduleAssignment[] = [];
      const repairedJobs = new Map<number, SalesOrderItemJob>();
      for (const assignment of assignments) {
        if (
          !assignment.job ||
          !isRuntimePlanBackfillEligible({
            estimatedRuntimeMinutes: assignment.estimatedRuntimeMinutes,
            schedulingStatus: assignment.schedulingStatus,
            actualSetupStartTime: assignment.actualSetupStartTime,
            actualStartTime: assignment.actualStartTime,
            actualOperationStartTime: assignment.actualOperationStartTime,
            actualEndTime: assignment.actualEndTime,
            completedAt: assignment.completedAt,
          })
        ) {
          continue;
        }

        const routing = routingByAssignmentId.get(assignment.id);
        if (!routing) continue;

        const isSubcontracted = Boolean(
          routing.isSubcontracted ||
          assignment.job.is_fully_subcontracted ||
          assignment.job.sourceType === "subcontract_full" ||
          assignment.job.item?.is_subcontracted ||
          /subcontract/i.test(assignment.job.status || "")
        );
        const isProcess = isProcessWorkcenter(assignment.machine);
        const hasProductionPart = Boolean(assignment.productionPartId);
        const operationJobRuntime = Number(assignment.job.estimated_runtime_minutes);
        const runtimeMinutes =
          !hasProductionPart && operationJobRuntime > 0
            ? operationJobRuntime
            : runtimePlanFromRouting({
                qty: resolveAssignmentPlanningQty(
                  assignment.assignedQuantity,
                  assignment.job.ordered_qty
                ),
                runPerPieceMinutes: Number(routing.runtimePerUnitMinutes),
                isSubcontracted,
                isProcess,
              });
        if (runtimeMinutes == null) continue;

        assignment.estimatedRuntimeMinutes = runtimeMinutes;
        assignment.runRulePlanned =
          !hasProductionPart && operationJobRuntime > 0
            ? assignment.job.runRulePlanned ?? null
            : isFoRunPieceRuleEnabled() && !isSubcontracted && !isProcess
              ? true
              : null;
        runtimeRepairs.push(assignment);

        if (
          !hasProductionPart &&
          !(operationJobRuntime > 0)
        ) {
          assignment.job.estimated_runtime_minutes = runtimePlanFromRouting({
            qty: Number(assignment.job.ordered_qty ?? 0),
            runPerPieceMinutes: Number(routing.runtimePerUnitMinutes),
            isSubcontracted,
            isProcess,
          }) ?? assignment.job.estimated_runtime_minutes;
          assignment.job.runRulePlanned = assignment.runRulePlanned;
          if (Number(assignment.job.estimated_runtime_minutes) > 0) {
            repairedJobs.set(assignment.job.id, assignment.job);
          }
        }
      }
      if (runtimeRepairs.length > 0) {
        try {
          await AppDataSource.transaction(async (manager) => {
            if (repairedJobs.size > 0) {
              await manager
                .getRepository(SalesOrderItemJob)
                .save(Array.from(repairedJobs.values()));
            }
            await manager.getRepository(JobScheduleAssignment).save(runtimeRepairs);
          });
        } catch (repairError) {
          console.warn("[MachinistPortal] Runtime plan repair skipped:", repairError);
        }
      }

      const availabilityPromiseCache = new Map<number, Promise<any>>();
      const payload = await Promise.all(
        assignments.map(async (assignment) => {
          const setupTimeMinutes = assignment.setupTimeMinutes || 0;
          const runtimeMinutes = assignment.estimatedRuntimeMinutes || 0;
          const effectiveStartTime =
            assignment.actualStartTime ||
            assignment.actualSetupStartTime ||
            assignment.scheduledStartTime;
          let setupStartTime: Date | null = null;
          let setupEndTime: Date | null = null;
          let operationEndTime: Date | null = null;
          let setupTimeRemaining: number | null = null;
          let setupProgress = 0;
          let operationTimeRemaining: number | null = null;
          let operationProgress = 0;

          if (effectiveStartTime) {
            setupStartTime = new Date(effectiveStartTime);
            setupEndTime = new Date(setupStartTime.getTime() + setupTimeMinutes * 60000);
            operationEndTime = new Date(setupEndTime.getTime() + runtimeMinutes * 60000);
            if (
              assignment.schedulingStatus === "setup_ready" ||
              assignment.schedulingStatus === "running"
            ) {
              setupTimeRemaining = Math.max(0, setupEndTime.getTime() - now.getTime());
              const setupElapsed = now.getTime() - setupStartTime.getTime();
              setupProgress =
                setupTimeMinutes > 0 ? Math.min(100, (setupElapsed / (setupTimeMinutes * 60000)) * 100) : 0;
            }
            if (assignment.schedulingStatus === "running") {
              const operationElapsed = now.getTime() - setupEndTime.getTime();
              const foPlan = foRuleLaborRuntimePlan({
                estimatedRuntimeMinutes: assignment.estimatedRuntimeMinutes,
                assignedQuantity: assignment.assignedQuantity,
                firstOffRequired: assignment.firstOffRequired,
                firstOffStatus: assignment.firstOffStatus,
                notes: assignment.notes,
                job: assignment.job as any,
              });
              if (foPlan) {
                const denomMin = foPlan.remainingRunMinutes;
                if (denomMin <= 0 || foPlan.runPieces <= 0) {
                  operationProgress = 100;
                  operationTimeRemaining = 0;
                } else {
                  operationProgress = Math.min(100, (operationElapsed / (denomMin * 60000)) * 100);
                  operationTimeRemaining = Math.max(0, denomMin * 60000 - operationElapsed);
                }
                operationEndTime = new Date(setupEndTime.getTime() + denomMin * 60000);
              } else {
                operationTimeRemaining = Math.max(0, operationEndTime.getTime() - now.getTime());
                operationProgress =
                  runtimeMinutes > 0
                    ? Math.min(100, (operationElapsed / (runtimeMinutes * 60000)) * 100)
                    : 0;
              }
            }
          }

          let routingImageUrl: string | null = null;
          let operationName: string | null = null;
          let operationSequence: number | null = null;
          let parentJobId: number | null = null;
          let earliestStart = assignment.job?.earliest_start_date || null;
          try {
            const isOperationJob =
              assignment.job?.job_type === "Scheduling" &&
              !!assignment.job?.job_notes?.includes("Operation:");
            if (isOperationJob && assignment.job?.job_notes) {
              const operationMatch = assignment.job.job_notes.match(/Operation:\s*(.+?)\s*\(/);
              operationName = operationMatch ? operationMatch[1].trim() : null;
              const seqMatch = assignment.job.job_notes.match(/Sequence:\s*(\d+)/);
              operationSequence = seqMatch ? parseInt(seqMatch[1], 10) : null;
            }
            if (assignment.job?.item?.id) {
              const prodJob = prodJobsByItemId.get(assignment.job.item.id);
              if (prodJob) {
                if (isOperationJob) parentJobId = prodJob.id;
                if (!earliestStart) earliestStart = (prodJob.earliest_start_date as any) ?? null;
              }
            }
            if (operationName && assignment.job?.item?.itemId) {
              const key = `${assignment.job.item.itemId}_${operationName.toLowerCase()}`;
              routingImageUrl = routingOpsByItem.get(key) || null;
            }
          } catch {
            /* ignore */
          }
          const latestCompletion = assignment.job?.latest_completion_date || assignment.job?.item?.production_due_date || null;
          const isAssignmentAlreadyCompleted =
            String(assignment.schedulingStatus || "").toLowerCase() === "completed" ||
            (!!assignment.actualEndTime && String(assignment.schedulingStatus || "").toLowerCase() !== "cancelled") ||
            !!assignment.completedAt;

          const isSubcontracted =
            !isAssignmentAlreadyCompleted && (
              Boolean(assignment.job?.is_fully_subcontracted) ||
              assignment.job?.sourceType === "subcontract_full" ||
              /subcontract/i.test(assignment.job?.status || "") ||
              Boolean(assignment.job?.item?.is_subcontracted) ||
              Boolean(parseAssignmentNotes(assignment.notes)._subcontractedWhileInProgress)
            );

          const routingLock = lockedMap.get(assignment.id) || { is_locked: false, locked_reason: null };
          const machineQueue = machineQueueById.get(assignment.machine?.id || 0) || [];
          const routingLockedIds =
            machineRoutingLockedIds.get(assignment.machine?.id || 0) || new Set<number>();
          // Prefer machine-queue lock resolution so list/detail stay aligned with start/resume.
          const isRoutingLocked = routingLockedIds.has(assignment.id) || routingLock.is_locked;
          const queueAccess = computeQueueAccessForAssignment(
            assignment,
            machineQueue,
            isRoutingLocked,
            routingLockedIds
          );

          const isUserAuthorized = (assignment as any)._isUserAuthorized !== false;

          let combinedLocked = isSubcontracted ? true : isRoutingLocked || queueAccess.is_queue_locked;
          let combinedReason = isSubcontracted
            ? "Sub-contracted to external vendor (Complete)"
            : isRoutingLocked
              ? routingLock.locked_reason || "Locked - Waiting for a prior operation to complete."
              : queueAccess.queue_locked_reason || null;

          const setupOwnerIdForRow = resolveSetupResponsibleUserId(assignment) ?? assignment.responsibleUserId;
          const setupResponsibleUser = setupOwnerIdForRow
            ? userMapById.get(setupOwnerIdForRow)
            : null;

          if (!combinedLocked && !isUserAuthorized) {
            combinedLocked = true;
            combinedReason = setupPendingReasonForAssignee(setupResponsibleUser?.fullName);
          }

          const isFinished =
            isSubcontracted ||
            ["completed", "complete", "done", "cancelled", "archived"].includes(
              String(assignment.schedulingStatus || "").toLowerCase()
            );

          let resourcesBlockRow: string | null = null;
          if (!isFinished) {
            try {
              resourcesBlockRow = await getResourcesAllocationBlockForAssignment(
                AppDataSource.manager,
                assignment
              );
            } catch {
              resourcesBlockRow = null;
            }
          }
          if (resourcesBlockRow) {
            combinedLocked = true;
            combinedReason = resourcesBlockRow;
          }

          const effectiveCanStart = isSubcontracted
            ? false
            : queueAccess.can_start && isUserAuthorized && !resourcesBlockRow;

          let componentAvailability: {
            allComponentsAvailable: boolean;
            components: Array<{
              componentItemId: number;
              componentItemName: string;
              requiredQuantity: number;
              availableQuantity: number;
              shortage: number;
              isAvailable: boolean;
              itemCategory?: string | null;
            }>;
          } | null = null;
          try {
            const jobId = assignment.job?.id;
            if (jobId && !isFinished) {
              let p = availabilityPromiseCache.get(jobId);
              if (!p) {
                p = (async () => {
                  const avail = await JobComponentAvailabilityService.checkComponentAvailability(jobId);
                  const componentItemIds = avail.components.map((c) => c.componentItemId);
                  const tagsMap = new Map<number, string[]>();
                  if (componentItemIds.length > 0) {
                    const allTags = await AppDataSource.getRepository(ItemTag).find({
                      where: { itemId: In(componentItemIds) },
                    });
                    for (const t of allTags) {
                      const arr = tagsMap.get(t.itemId) || [];
                      if (t.tagName) arr.push(t.tagName);
                      tagsMap.set(t.itemId, arr);
                    }
                  }
                  return {
                    allComponentsAvailable: avail.allComponentsAvailable,
                    components: avail.components.map((c) => ({
                      componentItemId: c.componentItemId,
                      componentItemName: c.componentItemName,
                      requiredQuantity: c.requiredQuantity,
                      availableQuantity: c.availableQuantity,
                      shortage: c.shortage,
                      isAvailable: c.isAvailable,
                      itemCategory: getItemCategoryFromTags(tagsMap.get(c.componentItemId) || []),
                    })),
                  };
                })();
                availabilityPromiseCache.set(jobId, p);
              }
              componentAvailability = (await p) ?? null;
            }
          } catch {
            /* ignore */
          }

          const effectiveStatus = isSubcontracted ? "completed" : assignment.schedulingStatus;
          const awaitingLaborStart = !isSubcontracted && isAwaitingLaborStart(assignment);

          const catalogItemData =
            (assignment.job?.item?.itemId ? catalogItemMap.get(assignment.job.item.itemId) : null) ||
            (assignment.job?.item?.itemTitle ? catalogItemByNameMap.get(assignment.job.item.itemTitle.trim().toLowerCase()) : null);
          const soAttachment = assignment.job?.item?.id ? soItemAttachmentsMap.get(assignment.job.item.id) : null;
          let cleanCover = catalogItemData?.itemImage || routingImageUrl || soAttachment || null;
          if (cleanCover && !cleanCover.startsWith("/") && !cleanCover.startsWith("http")) {
            cleanCover = `/${cleanCover}`;
          }
          const sharedItemImage = cleanCover;

          return {
            id: assignment.id,
            is_subcontracted: isSubcontracted,
            is_locked: combinedLocked,
            locked_reason: combinedReason,
            is_routing_locked: isRoutingLocked,
            is_queue_locked: queueAccess.is_queue_locked,
            queue_locked_reason: queueAccess.queue_locked_reason,
            can_start: effectiveCanStart,
            is_head_of_queue: queueAccess.is_head_of_queue,
            responsible_user_id: setupOwnerIdForRow ?? null,
            responsible_user_name: setupResponsibleUser?.fullName ?? null,
            setup_responsible_user_id: setupOwnerIdForRow ?? null,
            setup_responsible_user_name: setupResponsibleUser?.fullName ?? null,
            setup_responsible_avatar_url: setupResponsibleUser?.profileImage ?? null,
            setup_responsible_avatar_preset_id: setupResponsibleUser?.avatarPresetId ?? null,
            is_setup_locked_to_other: !isUserAuthorized,
            created_at: assignment.createdAt,
            job_id: assignment.job?.id,
            machine_id: assignment.machine?.id,
            machine_name: assignment.machine?.name,
            machine_code: assignment.machine?.code,
            machine_type: assignment.machine?.machineType,
            machine_image_url: assignment.machine?.imageUrl ?? null,
            scheduled_start_time: assignment.scheduledStartTime,
            scheduling_status: effectiveStatus,
            display_status: isSubcontracted ? "Subcontracted" : ((assignment as any).displayStatus || assignment.schedulingStatus),
            awaiting_labor_start: awaitingLaborStart,
            assigned_quantity: assignment.assignedQuantity,
            setup_time_minutes: assignment.setupTimeMinutes,
            estimated_runtime_minutes: assignment.estimatedRuntimeMinutes,
            runtime_per_unit_minutes: (() => {
              const r = routingByAssignmentId.get(assignment.id);
              const n = r?.runtimePerUnitMinutes != null ? Number(r.runtimePerUnitMinutes) : NaN;
              return Number.isFinite(n) && n > 0 ? n : null;
            })(),
            fo_plan_assumes_approved: foPlanAssumesApproved({
              firstOffRequired: assignment.firstOffRequired,
              firstOffStatus: assignment.firstOffStatus,
              firstOffDurationMinutes: assignment.firstOffDurationMinutes,
              firstOffCost: assignment.firstOffCost,
              schedulingStatus: assignment.schedulingStatus,
              machine: assignment.machine,
              job: assignment.job,
            }),
            ...foRunPieceRuleApiFields(assignment),
            queue_position: queueMap.get(assignment.machine?.id || 0)?.get(assignment.id) ?? null,
            setup_start_time: setupStartTime,
            setup_end_time: setupEndTime,
            operation_end_time: operationEndTime,
            setup_time_remaining: setupTimeRemaining,
            setup_progress: setupProgress,
            operation_time_remaining: operationTimeRemaining,
            operation_progress: operationProgress,
            is_setup_broken: assignment.isSetupBroken || false,
            routing_image_url: routingImageUrl,
            item_image: sharedItemImage,
            job: assignment.job
              ? {
                id: assignment.job.id,
                job_number: assignment.job.job_number,
                status: assignment.job.status,
                ordered_qty: assignment.job.ordered_qty,
                produced_qty: assignment.job.produced_qty,
              }
              : null,
            item: assignment.job?.item
              ? {
                id: assignment.job.item.id,
                catalog_item_id: assignment.job.item.itemId ?? catalogItemData?.id ?? null,
                item_name: catalogItemData?.itemName || assignment.job.item.itemTitle || null,
                item_title: assignment.job.item.itemTitle,
                item_subtitle: assignment.job.item.itemSubtitle,
                item_number: catalogItemData?.itemCode || null,
                item_code: catalogItemData?.itemCode || null,
                item_quantity: Number(assignment.job.item.quantity || 0),
                item_image: sharedItemImage,
                material: catalogItemData?.material || null,
                description: catalogItemData?.description || null,
              }
              : null,
            sales_order: assignment.job?.item?.salesOrder
              ? {
                id: assignment.job.item.salesOrder.id,
                sales_order_number: assignment.job.item.salesOrder.sales_order_number,
                customer_id: assignment.job.item.salesOrder.customer_id ?? null,
                customer_name: assignment.job.item.salesOrder.customer_name || null,
                customer_po: assignment.job.item.salesOrder.customer_po || null,
              }
              : null,
            customer_id: assignment.job?.item?.salesOrder?.customer_id ?? null,
            customer_name: assignment.job?.item?.salesOrder?.customer_name || null,
            customer_po: assignment.job?.item?.salesOrder?.customer_po || null,
            sales_order_number: assignment.job?.item?.salesOrder?.sales_order_number || null,
            item_tags: assignment.job?.item?.itemId ? (tagsByItem.get(assignment.job.item.itemId) || []) : [],
            production_due_date: assignment.job?.item?.production_due_date || null,
            operation_name: operationName,
            operation_sequence: operationSequence,
            parent_job_id: parentJobId,
            production_part_id: assignment.productionPartId ?? null,
            is_switched_part: Boolean(
              assignment.productionPartId ||
                parseAssignmentNotes(assignment.notes)._switchedPart ||
                parseAssignmentNotes(assignment.notes)._productionPartTag
            ),
            switched_part_label: (() => {
              const meta = parseAssignmentNotes(assignment.notes);
              if (meta._switchedPartLabel) return String(meta._switchedPartLabel);
              if (meta._remainingAfterPartialSwitch) return "Remaining";
              return null;
            })(),
            switched_out_qty: (() => {
              const n = Math.max(
                0,
                Number(parseAssignmentNotes(assignment.notes)._switchedOutQty ?? 0) || 0
              );
              return n > 0 ? n : 0;
            })(),
            original_assigned_quantity: (() => {
              const switched = Math.max(
                0,
                Number(parseAssignmentNotes(assignment.notes)._switchedOutQty ?? 0) || 0
              );
              const assigned = Number(assignment.assignedQuantity ?? 0) || 0;
              return switched > 0 ? assigned + switched : assigned;
            })(),
            earliest_start_date: earliestStart,
            latest_completion_date: latestCompletion,
            actual_start_time: assignment.actualStartTime || assignment.actualSetupStartTime,
            actual_end_time: assignment.actualEndTime,
            component_availability: componentAvailability,
          };
        })
      );

      let finalPayload = payload.filter(Boolean) as typeof payload;

      const isRunnableRow = (r: {
        scheduling_status: string;
        can_start?: boolean;
        is_locked?: boolean;
        awaiting_labor_start?: boolean;
      }) =>
        Boolean(
          (r.awaiting_labor_start && r.can_start && !r.is_locked) ||
          (["pending", "scheduled", "setup_pending", "setup_ready"].includes(r.scheduling_status) &&
            r.can_start &&
            !r.is_locked) ||
          (r.scheduling_status === "ready" && !r.is_locked)
        );

      const isRunningRow = (r: {
        scheduling_status: string;
        is_locked?: boolean;
        awaiting_labor_start?: boolean;
      }) =>
        r.scheduling_status === "running" ||
        (r.scheduling_status === "paused" && !r.is_locked && !r.awaiting_labor_start);

      // Compute accurate counts across all mapped items
      const statusCounts = {
        ready: finalPayload.filter(isRunnableRow).length,
        running: finalPayload.filter(isRunningRow).length,
        pending: finalPayload.filter(
          (r) =>
            (["pending", "scheduled", "setup_pending", "setup_ready"].includes(r.scheduling_status) &&
              (!r.can_start || r.is_locked)) ||
            (r.scheduling_status === "paused" && (r.is_locked || r.awaiting_labor_start))
        ).length,
        complete: finalPayload.filter((r) => r.scheduling_status === "completed").length,
      };

      // Filter payload by selected tab status
      if (status) {
        const sLower = status.toLowerCase();
        if (sLower === "ready" || sLower === "runnable") {
          finalPayload = finalPayload.filter(isRunnableRow);
        } else if (sLower === "running") {
          finalPayload = finalPayload.filter(isRunningRow);
        } else if (sLower === "pending") {
          finalPayload = finalPayload.filter(
            (r) =>
              (["pending", "scheduled", "setup_pending", "setup_ready"].includes(r.scheduling_status) &&
                (!r.can_start || r.is_locked)) ||
              (r.scheduling_status === "paused" && (r.is_locked || r.awaiting_labor_start))
          );
        } else if (sLower === "complete" || sLower === "completed") {
          finalPayload = finalPayload.filter((r) => r.scheduling_status === "completed");
        }
      }

      finalPayload.sort((a, b) => {
        const ma = a.machine_id ?? 0;
        const mb = b.machine_id ?? 0;
        if (ma !== mb) return ma - mb;
        return (a.queue_position ?? 9999) - (b.queue_position ?? 9999);
      });

      if (runnableOnly || req.query.runnable === "true" || req.query.runnableOnly === "true") {
        const byMachine = new Map<number, (typeof finalPayload)[number]>();
        for (const row of finalPayload) {
          if (!row.can_start || row.scheduling_status === "completed") continue;
          const mid = row.machine_id ?? 0;
          const existing = byMachine.get(mid);
          if (!existing || (row.queue_position ?? 9999) < (existing.queue_position ?? 9999)) {
            byMachine.set(mid, row);
          }
        }
        finalPayload = Array.from(byMachine.values()).sort(
          (a, b) => (a.queue_position ?? 9999) - (b.queue_position ?? 9999)
        );
      }

      // Pre-fetch all user profiles for operator avatar/name rendering
      const userMap = userMapById;

      // Attach workflow tag for each machine so UI can show the machinist's team
      const machineTagCache = new Map<number, { name: string; tagType: string } | null>();
      const uniqueMachineIds = Array.from(
        new Set(finalPayload.map((r) => r.machine_id).filter((id): id is number => Boolean(id)))
      );
      await Promise.all(
        uniqueMachineIds.map(async (mid) => {
          const tags = await getTagsForResource(mid);
          machineTagCache.set(
            mid,
            tags[0] ? { name: tags[0].name, tagType: tags[0].tagType || "other" } : null
          );
        })
      );
      const assignmentById = new Map(allAssignments.map((a) => [a.id, a]));
      const enrich = (row: (typeof finalPayload)[number]) => {
        const mid = row.machine_id;
        if (!mid) return { ...row, workflow_team_name: null, workflow_team_type: null, responsible_user_id: null, operator_name: null, operator_avatar_url: null, operator_avatar_preset_id: null, active_operator_name: null };
        const tag = machineTagCache.get(mid);
        const raw = assignmentById.get(row.id);
        let previousMachineName: string | null = null;
        let transferMessage: string | null = null;
        let handoffFrom: string | null = null;
        let handoffTo: string | null = null;
        let handoffMessage: string | null = null;
        let activeOpName: string | null = null;
        let activeOpAvatarUrl: string | null = null;
        let activeOpAvatarPresetId: string | null = null;

        try {
          const meta = raw?.notes ? JSON.parse(raw.notes) : {};
          previousMachineName = meta?._machineTransfer?.fromName || null;
          transferMessage = meta?._machineTransfer?.message || null;
          handoffFrom = meta?._handoff?.fromName || null;
          handoffTo = meta?._handoff?.toName || null;
          handoffMessage = meta?._handoff?.message || null;

          const op = getActiveOperatorFromNotes(raw?.notes);
          let opUser = op.id ? userMap.get(op.id) : undefined;
          if (!opUser && raw?.responsibleUserId) {
            opUser = userMap.get(raw.responsibleUserId);
          }
          if (!opUser && Array.isArray(meta._operatorHistory) && meta._operatorHistory.length > 0) {
            const lastOp = meta._operatorHistory[meta._operatorHistory.length - 1];
            if (lastOp?.userId) opUser = userMap.get(lastOp.userId);
          }
          activeOpName = opUser?.fullName || op.name || null;
          activeOpAvatarUrl = opUser?.profileImage || op.avatarUrl || null;
          activeOpAvatarPresetId = opUser?.avatarPresetId || op.avatarPresetId || null;
        } catch {
          /* ignore */
        }
        return {
          ...row,
          workflow_team_name: tag?.name || null,
          workflow_team_type: tag?.tagType || null,
          responsible_user_id: raw?.responsibleUserId ?? null,
          previous_machine_name: previousMachineName,
          transfer_message: transferMessage,
          handoff_from_name: handoffFrom,
          handoff_to_name: handoffTo,
          handoff_message: handoffMessage,
          operator_name: activeOpName,
          operator_avatar_url: activeOpAvatarUrl,
          operator_avatar_preset_id: activeOpAvatarPresetId,
          active_operator_name: activeOpName,
          active_operator_avatar_url: activeOpAvatarUrl,
          active_operator_avatar_preset_id: activeOpAvatarPresetId,
          active_machine_issue: getActiveMachineIssueFromNotes(raw?.notes),
          active_machine_issues: getActiveMachineIssuesFromNotes(raw?.notes),
          machine_issue_history: getMachineIssueHistoryFromNotes(raw?.notes),
          machine_active_breakdown: raw?.machine?.activeBreakdown || null,
          active_tool_breakage_block: getActiveToolBreakageBlock(raw?.notes),
          active_tool_breakage_alert: getActiveToolBreakageAlert(raw?.notes),
          tool_breakage_history: getToolBreakageHistoryFromNotes(raw?.notes),
          pending_tool_resolution_request: getPendingToolResolutionRequestFromNotes(raw?.notes),
        };
      };
      finalPayload = finalPayload.map(enrich);

      return res.json({
        ok: true,
        assignments: finalPayload,
        machines: await AppDataSource.getRepository(Machine).find({
          where: { id: In(await getVisibleMachineIdsForUser(userId)) },
          order: { name: "ASC" },
        }),
        statusCounts,
      });
    } catch (err: any) {
      console.error("[MachinistPortal] getJobs error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getAssignmentById(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      const paramId = req.params.id;

      if (!userId || !paramId)
        return res.status(400).json({ ok: false, message: "Invalid request" });

      const { ownedMachineIds, allMachineIds } = await getCandidateMachineIdsForUser(userId);

      const repo = AppDataSource.getRepository(JobScheduleAssignment);
      let assignment: JobScheduleAssignment | null = null;

      const isNumeric = /^\d+$/.test(paramId);

      if (isNumeric) {
        const assignmentId = Number(paramId);
        assignment = await repo.findOne({
          where: { id: assignmentId },
          relations: ["job", "machine", "job.item", "job.item.salesOrder"],
        });
        if (!assignment) {
          assignment = await repo.findOne({
            where: { job: { id: assignmentId } },
            relations: ["job", "machine", "job.item", "job.item.salesOrder"],
          });
        }
      } else {
        // Find by job_number string (e.g. "400.1")
        assignment = await repo.findOne({
          where: { job: { job_number: paramId, job_type: "Scheduling" } },
          relations: ["job", "machine", "job.item", "job.item.salesOrder"],
        });
      }
      if (!assignment)
        return res.status(404).json({ ok: false, message: "Assignment not found" });

      // If assignment was cancelled because it was merged into an active switched batch, transparently resolve to that target card!
      if (String(assignment.schedulingStatus || "").toLowerCase() === "cancelled") {
        try {
          const notesMeta = assignment.notes ? JSON.parse(assignment.notes) : null;
          const mergedTargetId = notesMeta?._mergedIntoSwitchedPartAssignmentId;
          if (mergedTargetId) {
            const activeTarget = await repo.findOne({
              where: { id: mergedTargetId },
              relations: ["job", "machine", "job.item", "job.item.salesOrder"],
            });
            if (activeTarget && String(activeTarget.schedulingStatus || "").toLowerCase() !== "cancelled") {
              assignment = activeTarget;
            }
          }
        } catch {}
      }

      if (
        !(await machinistCanViewAssignment(userId, assignment, new Set(ownedMachineIds)))
      )
        return res.status(403).json({ ok: false, message: "Access denied to this assignment" });

      const { healHaltedMaterialAssignmentBlocks } = require("../services/jobComponentConditionService");
      const healedAssignment = await healHaltedMaterialAssignmentBlocks(assignment);
      if (healedAssignment) assignment = healedAssignment;
      if (!assignment) return res.status(404).json({ ok: false, message: "Assignment not found" });

      if (
        assignment.isSetupBroken &&
        assignment.schedulingStatus !== "pending" &&
        assignment.schedulingStatus !== "completed" &&
        assignment.schedulingStatus !== "cancelled"
      ) {
        const { TaskCompletionService } = await import("../services/taskCompletionService");
        const fixed = await TaskCompletionService.healStaleBrokenAssignment(assignment.id);
        if (fixed) assignment = fixed;
      }

      if (assignment) {
        const { TaskCompletionService } = await import("../services/taskCompletionService");
        if (TaskCompletionService.needsMiscompletedBreakHeal(assignment)) {
          const fixed = await TaskCompletionService.healMiscompletedBreakAssignment(assignment.id);
          if (fixed) assignment = fixed;
        }
      }

      if (assignment?.job?.id) {
        try {
          const { healSetupPieceCreditIfDue } = await import("../services/foRunPieceCreditService");
          const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
          const opJob = await jobRepo.findOne({ where: { id: assignment.job.id } });
          if (opJob && (await healSetupPieceCreditIfDue(assignment, opJob))) {
            await jobRepo.save(opJob);
            const assignmentRepoHeal = AppDataSource.getRepository(JobScheduleAssignment);
            await assignmentRepoHeal.save(assignment);
            assignment.job = opJob;
            try {
              const { TaskCompletionService } = await import("../services/taskCompletionService");
              await TaskCompletionService.tryAutoFinishZeroRunLabor(assignment.id, Number(userId) || undefined);
              const refreshed = await assignmentRepoHeal.findOne({
                where: { id: assignment.id },
                relations: ["job", "machine", "job.item", "job.item.salesOrder"],
              });
              if (refreshed) assignment = refreshed;
            } catch {
              /* non-fatal */
            }
          }
        } catch (healErr) {
          console.warn("[MachinistPortal] setup piece credit heal skipped:", healErr);
        }
      }

      let resolvedCatalogItemId: number | null =
        assignment.job?.item?.itemId ?? assignment.job?.catalogItemId ?? null;
      if (!resolvedCatalogItemId && assignment.job?.item?.itemTitle) {
        try {
          const cleanTitle = String(assignment.job.item.itemTitle).trim();
          const match = await AppDataSource.getRepository(Item)
            .createQueryBuilder("item")
            .where("LOWER(TRIM(item.itemName)) = LOWER(TRIM(:title))", { title: cleanTitle })
            .getOne();
          if (match) resolvedCatalogItemId = match.id;
        } catch {
          /* ignore */
        }
      }

      let routingImageUrl: string | null = null;
      let operationName: string | null = null;
      let operationDescription: string | null = null;
      let routingOp: Routing | null = null;
      try {
        const parsedLookup = extractRoutingLookupFromJobNotes(assignment.job?.job_notes);
        operationName = parsedLookup.operationName;
        if (resolvedCatalogItemId && (parsedLookup.sequence > 0 || operationName)) {
          const itemRoutings = await AppDataSource.getRepository(Routing).find({
            where: { itemId: resolvedCatalogItemId },
          });
          routingOp =
            (parsedLookup.sequence > 0
              ? itemRoutings.find((r) => Number(r.operationSequence) === parsedLookup.sequence)
              : undefined) ||
            (operationName
              ? itemRoutings.find(
                  (r) =>
                    String(r.operationName || "").trim().toLowerCase() ===
                    operationName!.toLowerCase()
                )
              : undefined) ||
            null;
          if (routingOp) {
            if (routingOp.imageUrl) routingImageUrl = routingOp.imageUrl;
            if (routingOp.notes) operationDescription = routingOp.notes;
          }
        }
      } catch {
        /* ignore */
      }

      if (
        assignment.job &&
        routingOp &&
        isRuntimePlanBackfillEligible({
          estimatedRuntimeMinutes: assignment.estimatedRuntimeMinutes,
          schedulingStatus: assignment.schedulingStatus,
          actualSetupStartTime: assignment.actualSetupStartTime,
          actualStartTime: assignment.actualStartTime,
          actualOperationStartTime: assignment.actualOperationStartTime,
          actualEndTime: assignment.actualEndTime,
          completedAt: assignment.completedAt,
        })
      ) {
        const isSubcontracted = Boolean(
          routingOp.isSubcontracted ||
            assignment.job.is_fully_subcontracted ||
            assignment.job.sourceType === "subcontract_full" ||
            assignment.job.item?.is_subcontracted ||
            /subcontract/i.test(assignment.job.status || "")
        );
        const isProcess = isProcessWorkcenter(assignment.machine);
        const hasProductionPart = Boolean(assignment.productionPartId);
        const operationJobRuntime = Number(assignment.job.estimated_runtime_minutes);
        const repairedRuntime =
          !hasProductionPart && operationJobRuntime > 0
            ? operationJobRuntime
            : runtimePlanFromRouting({
                qty: resolveAssignmentPlanningQty(
                  assignment.assignedQuantity,
                  assignment.job.ordered_qty
                ),
                runPerPieceMinutes: Number(routingOp.runtimePerUnitMinutes),
                isSubcontracted,
                isProcess,
              });
        if (repairedRuntime != null) {
          assignment.estimatedRuntimeMinutes = repairedRuntime;
          assignment.runRulePlanned =
            !hasProductionPart && operationJobRuntime > 0
              ? assignment.job.runRulePlanned ?? null
              : isFoRunPieceRuleEnabled() && !isSubcontracted && !isProcess
                ? true
                : null;
          let repairedJobToSave: SalesOrderItemJob | null = null;
          if (!hasProductionPart && !(operationJobRuntime > 0)) {
            assignment.job.estimated_runtime_minutes =
              runtimePlanFromRouting({
                qty: Number(assignment.job.ordered_qty ?? 0),
                runPerPieceMinutes: Number(routingOp.runtimePerUnitMinutes),
                isSubcontracted,
                isProcess,
              }) ?? assignment.job.estimated_runtime_minutes;
            assignment.job.runRulePlanned = assignment.runRulePlanned;
            if (Number(assignment.job.estimated_runtime_minutes) > 0) {
              repairedJobToSave = assignment.job;
            }
          }
          try {
            await AppDataSource.transaction(async (manager) => {
              if (repairedJobToSave) {
                await manager.getRepository(SalesOrderItemJob).save(repairedJobToSave);
              }
              await manager.getRepository(JobScheduleAssignment).save(assignment);
            });
          } catch (repairErr) {
            console.warn("[MachinistPortal] Detail runtime plan repair skipped:", repairErr);
          }
        }
      }

      const status = assignment.schedulingStatus;
      const setupCompleted = isSetupCompleteOnAssignment(assignment);
      const displayStatus =
        status === "setup_ready"
          ? setupCompleted && !assignment.actualOperationStartTime
            ? "Setup Complete"
            : "Setup Running"
          : status === "running"
            ? "Runtime Running"
            : status === "paused"
              ? "Paused"
              : status === "completed"
                ? "Completed"
                : "Pending";

      let componentAvailability: {
        allComponentsAvailable: boolean;
        components: Array<{
          componentItemId: number;
          componentItemName: string;
          requiredQuantity: number;
          availableQuantity: number;
          shortage: number;
          isAvailable: boolean;
          tags: string[];
        }>;
      } | null = null;
      try {
        if (assignment.job?.id) {
          const avail = await JobComponentAvailabilityService.checkComponentAvailability(assignment.job.id);

          const componentItemIds = avail.components.map(c => c.componentItemId);
          const tagsMap = new Map<number, string[]>();
          if (componentItemIds.length > 0) {
            const allTags = await AppDataSource.getRepository(ItemTag).find({
              where: { itemId: In(componentItemIds) }
            });
            for (const t of allTags) {
              const arr = tagsMap.get(t.itemId) || [];
              if (t.tagName) arr.push(t.tagName);
              tagsMap.set(t.itemId, arr);
            }
          }

          componentAvailability = {
            allComponentsAvailable: avail.allComponentsAvailable,
            components: avail.components.map((c) => ({
              componentItemId: c.componentItemId,
              componentItemName: c.componentItemName,
              requiredQuantity: c.requiredQuantity,
              availableQuantity: c.availableQuantity,
              shortage: c.shortage,
              isAvailable: c.isAvailable,
              tags: tagsMap.get(c.componentItemId) || []
            }))
          };
        }
      } catch {
        /* ignore */
      }

      const earliestStart = assignment.job?.earliest_start_date || null;
      const latestCompletion = assignment.job?.latest_completion_date || assignment.job?.item?.production_due_date || null;
      const actualStart = assignment.actualStartTime || assignment.actualSetupStartTime;
      const actualEnd = assignment.actualEndTime;

      // Parent job (main production job) for operation jobs
      let parentJobId: number | null = null;
      let productionJobStatus: string | null = null;
      let operationSequence: number | null = null;
      if (
        assignment.job?.job_type === "Scheduling" &&
        assignment.job?.job_notes?.includes("Operation:") &&
        assignment.job?.item?.id
      ) {
        const prodJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
          where: { item: { id: assignment.job.item.id }, job_type: "Production" as any },
          select: ["id", "status"],
        });
        parentJobId = prodJob?.id || null;
        productionJobStatus = prodJob?.status || null;
        const seqMatch = assignment.job.job_notes.match(/Sequence:\s*(\d+)/);
        operationSequence = seqMatch ? parseInt(seqMatch[1], 10) : null;
      } else if (assignment.job?.job_type === "Production" && assignment.job?.id) {
        parentJobId = assignment.job.id;
        productionJobStatus = assignment.job.status || null;
      }

      // Unified attachments: SO-line + catalog docs + STEP/CAD (reusing resolvedCatalogItemId resolved above)

      let mainJobAttachments: Array<{
        id: number | string;
        key?: string;
        source?: string;
        fileName: string;
        filePath: string;
        fileType?: string;
        rawUrl?: string;
        thumbUrl?: string | null;
        previewKind?: string;
        isPrimary?: boolean;
      }> = [];
      let primaryAttachmentKey: string | null = null;
      try {
        const itemId = assignment.job?.item?.id ?? null;
        // Stock jobs have no sales order line, so fall back to the catalog item's files.
        if (itemId || resolvedCatalogItemId) {
          const {
            buildUnifiedAttachmentsForSalesOrderItem,
          } = await import("../services/jobAttachmentUnity");
          const unified = await buildUnifiedAttachmentsForSalesOrderItem(itemId, {
            catalogItemId: resolvedCatalogItemId,
            assignmentIdForRaw: assignment.id,
          });
          primaryAttachmentKey = unified.primaryKey;
          mainJobAttachments = unified.attachments.map((a, idx) => ({
            id: a.id ?? idx,
            key: a.key,
            source: a.source,
            fileName: a.label,
            filePath: a.path || a.url,
            fileType:
              a.previewKind === "pdf"
                ? "application/pdf"
                : a.previewKind === "step"
                  ? "application/step"
                  : a.previewKind === "image"
                    ? "image/*"
                    : undefined,
            rawUrl: a.url,
            thumbUrl: a.thumbUrl,
            previewKind: a.previewKind,
            isPrimary: a.isPrimary,
          }));
        }
      } catch {
        /* ignore */
      }

      let itemImage: string | null = null;
      let catalogItemForDisplay: Item | null = null;
      try {
        if (resolvedCatalogItemId) {
          catalogItemForDisplay = await AppDataSource.getRepository(Item).findOne({
            where: { id: resolvedCatalogItemId },
            select: ["id", "itemId", "itemName", "itemImage", "itemSubtitle", "material", "description"],
          });
          itemImage = catalogItemForDisplay?.itemImage ? String(catalogItemForDisplay.itemImage).trim() : null;
          if (itemImage && !itemImage.startsWith("/") && !itemImage.startsWith("http")) {
            itemImage = `/${itemImage}`;
          }
        }
      } catch {
        /* ignore */
      }

      if (!routingImageUrl && itemImage) {
        routingImageUrl = itemImage;
      }

      const conditionJobId = parentJobId || assignment.job?.id || null;
      let componentConditionSummary: Awaited<ReturnType<typeof getComponentConditionSummary>> = [];
      let componentConditionHistory: Awaited<ReturnType<typeof getComponentConditionHistory>> = [];
      let pendingReusable = false;
      let parentProdJob: SalesOrderItemJob | null = null;
      if (conditionJobId) {
        try {
          componentConditionSummary = await getComponentConditionSummary(conditionJobId);
          componentConditionHistory = await getComponentConditionHistory(conditionJobId);
        } catch {
          /* ignore */
        }
        if (conditionJobId) {
          try {
            parentProdJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
              where: { id: conditionJobId },
              select: ["id", "status", "produced_qty", "ordered_qty", "is_fully_subcontracted", "sourceType"],
            });
            productionJobStatus = parentProdJob?.status || null;
          } catch {
            /* ignore */
          }
        }
        const jobCompleted = String(productionJobStatus || "").toLowerCase() === "completed";
        pendingReusable =
          jobCompleted &&
          componentConditionSummary.some(
            (r) => r.breakageReusableEligible && Number(r.remainingOnJob) > 0
          );
      }

      let pauseCount = assignment.pauseCount ?? 0;
      let totalPauseDurationMinutes = assignment.totalPauseDurationMinutes ?? 0;
      try {
        const meta = assignment.notes ? JSON.parse(assignment.notes) : {};
        const p = (meta._pause || {}) as { pauseCount?: number; totalPausedMs?: number };
        if (p.pauseCount != null) pauseCount = p.pauseCount;
        if (p.totalPausedMs != null) totalPauseDurationMinutes = Math.round(p.totalPausedMs / 60000);
      } catch {
        /* ignore */
      }

      const isAssignmentAlreadyCompleted =
        String(assignment.schedulingStatus || "").toLowerCase() === "completed" ||
        !!assignment.actualEndTime ||
        !!assignment.completedAt;

      const isSubcontracted =
        !isAssignmentAlreadyCompleted && (
          Boolean(assignment.job?.is_fully_subcontracted) ||
          assignment.job?.sourceType === "subcontract_full" ||
          /subcontract/i.test(assignment.job?.status || "") ||
          Boolean(assignment.job?.item?.is_subcontracted)
        );

      const effectiveStatus = isSubcontracted ? "completed" : status;
      const effectiveDisplayStatus = isSubcontracted ? "Subcontracted" : displayStatus;

      const resolvedFirstOff = resolveAssignmentFirstOff({
        firstOffRequired: assignment.firstOffRequired,
        firstOffDurationMinutes: assignment.firstOffDurationMinutes,
        firstOffCost: assignment.firstOffCost,
        firstOffStatus: assignment.firstOffStatus,
        schedulingStatus: effectiveStatus,
        job: assignment.job,
      });
      if (applyResolvedFirstOffToAssignment(assignment, resolvedFirstOff)) {
        try {
          await AppDataSource.getRepository(JobScheduleAssignment).save(assignment);
        } catch (healErr) {
          console.warn("[MachinistPortal] Failed to heal stale first-off flags:", healErr);
        }
      }

      const payload = {
        ...assignment,
        pause_count: pauseCount,
        total_pause_duration_minutes: totalPauseDurationMinutes,
        routing_image_url: routingImageUrl,
        scheduling_status: effectiveStatus,
        display_status: effectiveDisplayStatus,
        is_subcontracted: isSubcontracted,
        is_fully_subcontracted: Boolean(assignment.job?.is_fully_subcontracted) || assignment.job?.sourceType === "subcontract_full",
        is_completed_in_house: isAssignmentAlreadyCompleted,
        job_in_house_produced: Number(parentProdJob?.produced_qty ?? assignment.job?.produced_qty ?? 0),
        job_total_ordered: Number(parentProdJob?.ordered_qty ?? assignment.job?.ordered_qty ?? 0),
        is_partially_subcontracted: Boolean(
          Number(parentProdJob?.produced_qty ?? assignment.job?.produced_qty ?? 0) > 0 &&
          (Boolean(assignment.job?.is_fully_subcontracted) || Boolean(assignment.job?.item?.is_subcontracted) || assignment.job?.sourceType === "subcontract_full" || /subcontract/i.test(assignment.job?.status || ""))
        ),
        setup_time_minutes: assignment.setupTimeMinutes,
        estimated_runtime_minutes: assignment.estimatedRuntimeMinutes,
        runtime_per_unit_minutes:
          routingOp?.runtimePerUnitMinutes != null && Number(routingOp.runtimePerUnitMinutes) > 0
            ? Number(routingOp.runtimePerUnitMinutes)
            : null,
        assigned_quantity: assignment.assignedQuantity,
        actual_setup_start_time: assignment.actualSetupStartTime,
        actual_operation_start_time: assignment.actualOperationStartTime,
        operation_name: operationName,
        operation_description: operationDescription,
        job_id: assignment.job?.id,
        make_item_name: assignment.job?.item?.itemTitle || assignment.job?.item?.itemSubtitle || "—",
        machine_type: assignment.machine?.machineType || assignment.machine?.name || "—",
        machine_name: assignment.machine?.name ?? null,
        machine_image_url: assignment.machine?.imageUrl ?? null,
        earliest_start_date: earliestStart,
        latest_completion_date: latestCompletion,
        actual_start_time: actualStart,
        actual_end_time: actualEnd,
        start_date: actualStart || assignment.scheduledStartTime,
        completion_date: actualEnd || assignment.estimatedCompletionTime,
        component_availability: componentAvailability,
        parent_job_id: parentJobId,
        production_job_status: productionJobStatus,
        pending_reusable: pendingReusable,
        operation_sequence: operationSequence,
        main_job_attachments: mainJobAttachments,
        primary_attachment_key: primaryAttachmentKey,
        catalog_item_id: resolvedCatalogItemId ?? assignment.job?.item?.itemId ?? null,
        item_image: itemImage,
        setup_completed: setupCompleted,
        first_off_required: resolvedFirstOff.required,
        first_off_duration_minutes: resolvedFirstOff.durationMinutes,
        first_off_cost: resolvedFirstOff.cost,
        first_off_status: resolvedFirstOff.status,
        firstOffRequired: resolvedFirstOff.required,
        firstOffStatus: resolvedFirstOff.status,
        first_off_approved_by_user_id: assignment.firstOffStatus === "approved" ? assignment.firstOffApprovedByUserId : null,
        first_off_approved_by_name:
          assignment.firstOffStatus === "approved"
            ? (assignment.firstOffApprovedByName && assignment.firstOffApprovedByName !== "Admin" ? assignment.firstOffApprovedByName : "Admin / Director")
            : null,
        first_off_approved_at: assignment.firstOffStatus === "approved" ? assignment.firstOffApprovedAt : null,
        first_off_rejected_by_user_id: assignment.firstOffStatus === "rejected" ? assignment.firstOffRejectedByUserId : null,
        first_off_rejected_by_name:
          assignment.firstOffStatus === "rejected"
            ? (assignment.firstOffRejectedByName && assignment.firstOffRejectedByName !== "Admin" ? assignment.firstOffRejectedByName : "Admin / Director")
            : null,
        first_off_rejected_at: assignment.firstOffStatus === "rejected" ? assignment.firstOffRejectedAt : null,
        first_off_notes: assignment.firstOffNotes,
        component_condition_summary: componentConditionSummary,
        component_condition_history: componentConditionHistory,
        item_tags: assignment.job?.item?.itemId ? (await AppDataSource.getRepository(ItemTag).find({ where: { itemId: assignment.job.item.itemId } })).map(t => t.tagName) : [],
      };
      const lockedMap = await computeLockedStatus([assignment]);
      const routingLock = lockedMap.get(assignment.id) || { is_locked: false, locked_reason: null };
      const machineQueue = assignment.machine?.id
        ? await TaskQueueService.buildMachineQueue(assignment.machine.id)
        : [];
      const queueAccess = await resolveQueueAccessForAssignment(assignment, machineQueue);
      // Prefer freshly resolved routing lock from full machine queue (live-safe).
      const effectiveRoutingLocked = queueAccess.routing_locked || routingLock.is_locked;
      const effectiveRoutingReason = effectiveRoutingLocked
        ? routingLock.locked_reason || "Locked - Waiting for a prior operation to complete."
        : null;
      const queuePosition =
        machineQueue.find((a) => a.id === assignment.id)?.queuePosition ?? null;
      const { ownedMachineIds: ownedForDetail } = await getCandidateMachineIdsForUser(userId);
      const ownedSetDetail = new Set(ownedForDetail);
      const setupAuthorized = await isMachinistAuthorizedForSetup(userId, assignment, ownedSetDetail);
      const handoff = await canHandoffAssignment(assignment.id, userId);
      const resourceTags = assignment.machine?.id
        ? await getTagsForResource(assignment.machine.id)
        : [];
      const workflowTeam = await buildWorkflowTeamSummary(assignment.machine?.id);
      const setupCompletedByUserId = getSetupCompletedByUserId(assignment.notes);
      let canPerformFirstOff = false;
      let firstOffBlockReason: string | null = null;
      try {
        const actor = await loadUserForWorkflowCheck(userId);
        const foPerm = await canPerformFirstOffInspection({
          userId: actor.id,
          userRole: actor.role,
          alsoMachinistApproved: actor.alsoMachinistApproved,
          assignment,
        });
        canPerformFirstOff = foPerm.allowed;
        firstOffBlockReason = foPerm.reason || null;
      } catch {
        canPerformFirstOff = false;
      }
      let responsibleUserName: string | null = null;
      let setupResponsibleAvatarUrl: string | null = null;
      let setupResponsibleAvatarPresetId: string | null = null;
      const setupOwnerId = resolveSetupResponsibleUserId(assignment) ?? assignment.responsibleUserId;
      if (setupOwnerId) {
        const respUser = await AppDataSource.getRepository(User).findOne({
          where: { id: setupOwnerId },
          select: ["fullName", "email", "profileImage", "avatarPresetId"],
        });
        if (respUser) {
          responsibleUserName = respUser.fullName || respUser.email || null;
          setupResponsibleAvatarUrl = respUser.profileImage || null;
          setupResponsibleAvatarPresetId = respUser.avatarPresetId || null;
        }
      }
      let setupCompletedByName: string | null = null;
      if (setupCompletedByUserId) {
        const setupUser = await AppDataSource.getRepository(User).findOne({
          where: { id: setupCompletedByUserId },
          select: ["fullName", "email"],
        });
        setupCompletedByName = setupUser?.fullName || setupUser?.email || null;
      }
      let previousMachineName: string | null = null;
      let transferToName: string | null = null;
      let transferMessage: string | null = null;
      let handoffFrom: string | null = null;
      let handoffTo: string | null = null;
      let handoffMessage: string | null = null;
      try {
        const meta = assignment.notes ? JSON.parse(assignment.notes) : {};
        previousMachineName = meta?._machineTransfer?.fromName || null;
        transferToName = meta?._machineTransfer?.toName || null;
        transferMessage = meta?._machineTransfer?.message || null;
        handoffFrom = meta?._handoff?.fromName || null;
        handoffTo = meta?._handoff?.toName || null;
        handoffMessage = meta?._handoff?.message || null;
      } catch {
        /* ignore */
      }

      const meta = assignment.notes ? JSON.parse(assignment.notes) : {};
      const operatorHistory = Array.isArray(meta._operatorHistory) ? meta._operatorHistory : [];
      const timeSessionsLog = Array.isArray(meta._timeSessionsLog) ? meta._timeSessionsLog : [];
      const activeOperator = getActiveOperatorFromNotes(assignment.notes);

      let setupElapsedSeconds = 0;
      let runtimeElapsedSeconds = 0;
      let timerPhase: "setup" | "runtime" | null = null;
      try {
        const timerInfo = await TaskTimerService.getTaskTimerInfo(assignment.id);
        setupElapsedSeconds =
          (timerInfo.setup_elapsed_seconds ?? 0) +
          (timerInfo.prior_setup_elapsed_seconds ?? 0);
        runtimeElapsedSeconds =
          (timerInfo.runtime_elapsed_seconds ?? 0) +
          (timerInfo.prior_runtime_elapsed_seconds ?? 0);
        timerPhase = timerInfo.phase ?? null;
      } catch {
        /* ignore */
      }

      const shapedItem = assignment.job?.item
        ? {
            id: assignment.job.item.id,
            catalog_item_id: resolvedCatalogItemId ?? assignment.job.item.itemId ?? null,
            item_name: catalogItemForDisplay?.itemName || null,
            item_title: assignment.job.item.itemTitle,
            item_subtitle: assignment.job.item.itemSubtitle || catalogItemForDisplay?.itemSubtitle || null,
            item_number: catalogItemForDisplay?.itemId || null,
            item_code: catalogItemForDisplay?.itemId || null,
            item_quantity: Number(assignment.job.item.quantity || 0),
            item_image: itemImage,
            material: catalogItemForDisplay?.material || null,
            description: catalogItemForDisplay?.description || null,
          }
        : null;

      let detailLocked = isSubcontracted
        ? true
        : effectiveRoutingLocked || queueAccess.is_queue_locked;
      let detailLockedReason = isSubcontracted
        ? "Sub-contracted to external vendor (Complete)"
        : effectiveRoutingReason || queueAccess.queue_locked_reason;
      if (!detailLocked && !setupAuthorized && !isLaborPhaseOpenForShopFloor(assignment)) {
        detailLocked = true;
        detailLockedReason = setupPendingReasonForAssignee(responsibleUserName);
      }
      let resourcesBlock: string | null = null;
      try {
        resourcesBlock = await getResourcesAllocationBlockForAssignment(
          AppDataSource.manager,
          assignment
        );
      } catch {
        resourcesBlock = null;
      }
      if (resourcesBlock) {
        detailLocked = true;
        detailLockedReason = resourcesBlock;
      }
      const detailCanStart = isSubcontracted
        ? false
        : !resourcesBlock &&
          !effectiveRoutingLocked &&
          !queueAccess.is_queue_locked &&
          queueAccess.can_start &&
          setupAuthorized;

      let recommended_terminal_assignment_id: number | null = null;
      let recommended_terminal_job_label: string | null = null;
      if (assignment.machine?.id) {
        const { resolveTerminalOpenAssignmentSummary } = await import(
          "../services/terminalOpenAssignment"
        );
        const rec = await resolveTerminalOpenAssignmentSummary(assignment.machine.id);
        if (rec.assignmentId && rec.assignmentId !== assignment.id) {
          recommended_terminal_assignment_id = rec.assignmentId;
          recommended_terminal_job_label = rec.jobLabel;
        }
      }

      return res.json({
        ok: true,
        assignment: {
          ...payload,
          item: shapedItem,
          setup_elapsed_seconds: setupElapsedSeconds,
          runtime_elapsed_seconds: runtimeElapsedSeconds,
          timer_phase: timerPhase,
          responsible_user_id: setupOwnerId ?? assignment.responsibleUserId,
          responsible_user_name: responsibleUserName,
          setup_completed_by_user_id: setupCompletedByUserId,
          setup_completed_by_name: setupCompletedByName,
          active_operator_id: activeOperator.id,
          active_operator_name: activeOperator.name,
          workflow_team_members: workflowTeam.workflow_team_members,
          can_perform_first_off: canPerformFirstOff,
          first_off_block_reason: firstOffBlockReason,
          operator_history: operatorHistory,
          time_sessions_log: timeSessionsLog,
          is_responsible: setupAuthorized,
          can_handoff: handoff.canHandoff,
          handoff_next_name: handoff.nextName || null,
          handoff_tag_name: handoff.tagName || resourceTags[0]?.name || null,
          workflow_team_name: resourceTags[0]?.name || null,
          workflow_team_type: resourceTags[0]?.tagType || null,
          previous_machine_name: previousMachineName,
          transfer_to_machine_name: transferToName,
          transfer_message: transferMessage,
          handoff_from_name: handoffFrom,
          handoff_to_name: handoffTo,
          handoff_message: handoffMessage,
          queue_position: queuePosition,
          is_locked: detailLocked,
          locked_reason: detailLockedReason,
          is_routing_locked: effectiveRoutingLocked,
          is_queue_locked: queueAccess.is_queue_locked,
          queue_locked_reason: queueAccess.queue_locked_reason,
          queue_blocking_detail: queueAccess.queue_blocking_detail ?? null,
          machine_setup_activity:
            (await import("../services/machinistQueueAccessService")).findMachineSetupActivity(
              machineQueue,
              queueAccess.routing_locked_ids
            ) ?? null,
          can_start: detailCanStart,
          is_head_of_queue: queueAccess.is_head_of_queue,
          setup_responsible_user_id: setupOwnerId ?? assignment.responsibleUserId ?? null,
          setup_responsible_user_name: responsibleUserName,
          setup_responsible_avatar_url: setupResponsibleAvatarUrl,
          setup_responsible_avatar_preset_id: setupResponsibleAvatarPresetId,
          is_setup_locked_to_other: !setupAuthorized,
          recommended_terminal_assignment_id,
          recommended_terminal_job_label,
          fo_plan_assumes_approved: (
            await import("../services/operationTimePlan")
          ).foPlanAssumesApproved({
            firstOffRequired: assignment.firstOffRequired,
            firstOffStatus: assignment.firstOffStatus,
            firstOffDurationMinutes: assignment.firstOffDurationMinutes,
            firstOffCost: assignment.firstOffCost,
            schedulingStatus: assignment.schedulingStatus,
            job: assignment.job,
          }),
          ...(await import("../services/operationTimePlan")).foRunPieceRuleApiFields(assignment),
          active_machine_issue: getActiveMachineIssueFromNotes(assignment.notes),
          active_machine_issues: getActiveMachineIssuesFromNotes(assignment.notes),
          machine_issue_history: getMachineIssueHistoryFromNotes(assignment.notes),
          machine_active_breakdown: assignment.machine?.activeBreakdown || null,
          active_tool_breakage_block: getActiveToolBreakageBlock(assignment.notes),
          active_tool_breakage_alert: getActiveToolBreakageAlert(assignment.notes),
          tool_breakage_history: getToolBreakageHistoryFromNotes(assignment.notes),
          time_approval: summarizeTimeApprovalForApi(assignment.notes),
          pending_tool_resolution_request: getPendingToolResolutionRequestFromNotes(assignment.notes),
          baseline_produced_qty: getBaselineProducedQty(assignment),
          produced_qty_baseline: getBaselineProducedQty(assignment),
          production_part_id: assignment.productionPartId ?? null,
          is_switched_part: Boolean(
            assignment.productionPartId ||
              parseAssignmentNotes(assignment.notes)._switchedPart ||
              parseAssignmentNotes(assignment.notes)._productionPartTag
          ),
          switched_part_label: (() => {
            const meta = parseAssignmentNotes(assignment.notes);
            if (meta._switchedPartLabel) return String(meta._switchedPartLabel);
            if (meta._remainingAfterPartialSwitch) return "Remaining";
            return null;
          })(),
          switched_out_qty: (() => {
            const n = Math.max(
              0,
              Number(parseAssignmentNotes(assignment.notes)._switchedOutQty ?? 0) || 0
            );
            return n > 0 ? n : 0;
          })(),
          original_assigned_quantity: (() => {
            const switched = Math.max(
              0,
              Number(parseAssignmentNotes(assignment.notes)._switchedOutQty ?? 0) || 0
            );
            const assigned = Number(assignment.assignedQuantity ?? 0) || 0;
            return switched > 0 ? assigned + switched : assigned;
          })(),
          next_operation: await resolveNextMachinistOperation(assignment),
        },
      });
    } catch (err: any) {
      console.error("[MachinistPortal] getAssignmentById error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getAssignmentAttachmentRaw(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const assignmentId = Number(req.params.id);
      const attachmentId = Number(req.params.attachmentId);
      if (!assignmentId || !attachmentId) {
        return res.status(400).json({ ok: false, message: "Assignment and attachment IDs are required" });
      }

      let assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item", "job.item.salesOrder", "machine"],
      });
      if (!assignment) {
        assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
          where: { job: { id: assignmentId } },
          relations: ["job", "job.item", "job.item.salesOrder", "machine"],
          order: { id: "DESC" },
        });
      }
      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      // Setup: machine assignees. Labor: any machinist may open attachments for labor-phase ops.
      if (assignment.machine?.id) {
        const { ownedMachineIds } = await getCandidateMachineIdsForUser(userId);
        const canView = await machinistCanViewAssignment(userId, assignment, new Set(ownedMachineIds));
        if (!canView) {
          return res.status(403).json({ ok: false, message: "Forbidden" });
        }
      }

      const soId = assignment.job?.item?.salesOrder?.id;
      const itemId = assignment.job?.item?.id;
      if (!soId || !itemId) {
        return res.status(404).json({ ok: false, message: "Item attachments not found" });
      }

      const attachment = await AppDataSource.getRepository(SalesOrderItemAttachment).findOne({
        where: {
          id: attachmentId,
          item: { id: itemId },
          salesOrder: { id: soId } as any,
        },
      });
      if (!attachment) {
        return res.status(404).json({ ok: false, message: "Attachment not found" });
      }

      const relativePath = (attachment.filePath || "").replace(/^\/+/, "");
      const fullPath = path.join(__dirname, "..", "..", relativePath);
      if (!fs.existsSync(fullPath)) {
        return res.status(404).json({ ok: false, message: "File not found" });
      }

      const buffer = fs.readFileSync(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      const mime =
        attachment.fileType ||
        (ext === ".pdf"
          ? "application/pdf"
          : ext === ".png"
            ? "image/png"
            : ext === ".jpg" || ext === ".jpeg"
              ? "image/jpeg"
              : "application/octet-stream");
      const fileName = attachment.fileName || path.basename(fullPath);
      res.setHeader("Content-Type", mime);
      res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
      return res.send(buffer);
    } catch (err: any) {
      console.error("[MachinistPortal] getAssignmentAttachmentRaw error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getAssignmentCatalogFileRaw(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const assignmentId = Number(req.params.id);
      const filePath = String(req.query.path || "");
      if (!assignmentId || !filePath) {
        return res.status(400).json({ ok: false, message: "Assignment id and path are required" });
      }

      const access = await assertMachinistAssignmentAccess(userId, assignmentId);
      if (!access.ok) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }
      const catalogItemId = access.catalogItemId;
      if (!catalogItemId) {
        return res.status(404).json({ ok: false, message: "Catalog item not found" });
      }

      const item = await AppDataSource.getRepository(Item).findOne({
        where: { id: catalogItemId },
        select: ["id", "attachments", "itemImage"],
      });
      if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

      const normalizedPath = normalizeUploadUrlPath(filePath);
      const norm = (p: string) => normalizeUploadUrlPath(p);
      const wanted = norm(normalizedPath);
      const attachments = parseCatalogAttachmentPaths(item.attachments);
      const onItem =
        attachments.some((a) => norm(a) === wanted) ||
        (item.itemImage && norm(item.itemImage) === wanted);
      if (!onItem) {
        return res.status(403).json({ ok: false, message: "Attachment not found on item" });
      }
      if (!normalizedPath.startsWith("/uploads/")) {
        return res.status(400).json({ ok: false, message: "Invalid attachment path" });
      }

      const resolved =
        resolveUploadOnDisk(normalizedPath) ||
        resolveUploadOnDisk(filePath);
      if (!resolved) {
        return res.status(404).json({ ok: false, message: "File not found" });
      }

      const ext = path.extname(resolved).toLowerCase();
      const mime =
        ext === ".pdf"
          ? "application/pdf"
          : ext === ".png"
            ? "image/png"
            : ext === ".jpg" || ext === ".jpeg"
              ? "image/jpeg"
              : ext === ".webp"
                ? "image/webp"
                : ext === ".gif"
                  ? "image/gif"
                  : "application/octet-stream";
      const fileName = path.basename(resolved);
      res.setHeader("Content-Type", mime);
      res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
      return res.sendFile(resolved);
    } catch (err: any) {
      console.error("[MachinistPortal] getAssignmentCatalogFileRaw error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getAssignmentCadModelRaw(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const assignmentId = Number(req.params.id);
      const modelId = Number(req.params.modelId);
      if (!assignmentId || !modelId) {
        return res.status(400).json({ ok: false, message: "Assignment and model IDs are required" });
      }

      const access = await assertMachinistAssignmentAccess(userId, assignmentId);
      if (!access.ok) {
        return res.status(access.status).json({ ok: false, message: access.message });
      }
      const catalogItemId = access.catalogItemId;
      if (!catalogItemId) {
        return res.status(404).json({ ok: false, message: "Catalog item not found" });
      }

      const model = await getCadModelForItem(catalogItemId, modelId);
      if (!model) return res.status(404).json({ ok: false, message: "CAD model not found" });

      const resolved = resolveCadStepOnDisk(model.stepPath);
      if (!resolved || !fs.existsSync(resolved)) {
        return res.status(404).json({ ok: false, message: "CAD file not found" });
      }

      const ext = path.extname(resolved).toLowerCase();
      const mime = ext === ".stp" || ext === ".step" ? "application/step" : "application/octet-stream";
      res.setHeader("Content-Type", mime);
      res.setHeader("Content-Disposition", `inline; filename="${model.fileName || "model.stp"}"`);
      return res.sendFile(resolved);
    } catch (err: any) {
      console.error("[MachinistPortal] getAssignmentCadModelRaw error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getMyMachines(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const machineIds = await getVisibleMachineIdsForUser(userId);
      if (machineIds.length === 0) {
        return res.json({ ok: true, machines: [] });
      }

      const machines = await AppDataSource.getRepository(Machine).find({
        where: { id: In(machineIds) },
        order: { name: "ASC" },
      });

      return res.json({
        ok: true,
        machines: machines.map((m) => ({
          id: m.id,
          name: m.name,
          code: m.code,
          machineType: m.machineType,
          category: m.category,
          imageUrl: m.imageUrl ?? null,
        })),
      });
    } catch (err: any) {
      console.error("[MachinistPortal] getMyMachines error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getAvailableMachines(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const umRepo = AppDataSource.getRepository(UserMachine);
      const userMachines = await umRepo.find({
        where: { user: { id: userId } },
        relations: ["machine"],
      });
      const ownedMachineIds = new Set(
        userMachines.map((um) => um.machine?.id).filter((id): id is number => !!id)
      );
      const pendingMachineIds = new Set(await getPendingMachineIdsForUser(userId));

      const machineRepo = AppDataSource.getRepository(Machine);
      // Include all shop-floor machines, processes, dispatch & subcontract resources (exclude only retired)
      const allMachines = await machineRepo
        .createQueryBuilder("m")
        .where("(m.status IS NULL OR LOWER(m.status) != :retired)", { retired: "retired" })
        .orderBy("m.name", "ASC")
        .getMany();

      const machines = allMachines.map((m) => {
        let assignmentStatus: "available" | "owned" | "pending" = "available";
        if (ownedMachineIds.has(m.id)) assignmentStatus = "owned";
        else if (pendingMachineIds.has(m.id)) assignmentStatus = "pending";
        return {
          id: m.id,
          name: m.name,
          code: m.code,
          machineType: m.machineType,
          category: m.category,
          assignmentStatus,
          selectable: assignmentStatus === "available",
        };
      });

      return res.json({
        ok: true,
        machines,
        // Backward-compatible alias: only requestable ones
        available: machines.filter((m) => m.selectable),
      });
    } catch (err: any) {
      console.error("[MachinistPortal] getAvailableMachines error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async addMachine(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const actor = await AppDataSource.getRepository(User).findOne({
        where: { id: Number(userId) },
        select: ["id", "role"],
      });
      if (!actor) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const result = await requestMachineAssignments({
        actorId: Number(userId),
        actorRole: String(actor.role || "machinist"),
        machineId: req.body?.machineId,
        machineIds: req.body?.machineIds,
      });

      return res.json({
        ok: true,
        pending: result.pending,
        message: result.message,
        machines: result.machines,
        machine: result.machines[0] || null,
        request: result.request
          ? {
            id: result.request.id,
            machineIds: result.request.machineIds,
            machineNames: result.request.machineNames,
            approvalStatus: result.request.approvalStatus,
          }
          : null,
      });
    } catch (err: any) {
      console.error("[MachinistPortal] addMachine error", err);
      const code = err?.status || 500;
      return res.status(code).json({ ok: false, message: err.message || "Failed to request machine(s)" });
    }
  },

  async requestResourcesCheck(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const itemId = Number(req.query.itemId);
      if (!itemId) {
        return res.status(400).json({ ok: false, message: "itemId is required" });
      }

      const itemRepo = AppDataSource.getRepository(Item);
      const item = await itemRepo.findOne({ where: { id: itemId } });
      if (!item) {
        return res.status(404).json({ ok: false, message: "Item not found" });
      }

      // Check main inventory
      const inventoryRepo = AppDataSource.getRepository(ItemInventory);
      const inventory = await inventoryRepo.findOne({ where: { itemId, locationId: IsNull() } });
      const qtyOnHand = Number(inventory?.quantityOnHand || 0);

      if (qtyOnHand > 0) {
        const griRepo = AppDataSource.getRepository(GoodsReceiptItem);
        const gris = await griRepo.find({
          where: { itemId },
          relations: ["goodsReceipt"],
        });
        const activeGris = gris.filter(g => Number(g.remainingQty) > 0);

        return res.json({
          ok: true,
          inStock: true,
          itemName: item.itemName,
          grns: activeGris.map(g => ({
            id: g.id,
            grnNumber: g.goodsReceipt?.grnNumber || `GRN #${g.goodsReceiptId}`,
            remainingQty: Number(g.remainingQty),
          }))
        });
      } else {
        return res.json({
          ok: true,
          inStock: false,
          itemName: item.itemName,
          grns: []
        });
      }
    } catch (err: any) {
      console.error("[MachinistPortal] requestResourcesCheck error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async requestResources(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const { itemId, quantity, selectedGrnId } = req.body;

      if (!itemId || !quantity) {
        return res.status(400).json({ ok: false, message: "itemId and quantity are required" });
      }

      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job"],
      });
      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const itemRepo = AppDataSource.getRepository(Item);
      const item = await itemRepo.findOne({ where: { id: Number(itemId) } });
      if (!item) {
        return res.status(404).json({ ok: false, message: "Item not found" });
      }

      const requestedQty = Number(quantity);

      if (selectedGrnId) {
        const griId = Number(selectedGrnId);
        await AppDataSource.transaction(async (tx) => {
          const griRepo = tx.getRepository(GoodsReceiptItem);
          const inventoryRepo = tx.getRepository(ItemInventory);

          const gri = await griRepo.findOne({
            where: { id: griId },
            relations: ["goodsReceipt"],
          });
          if (!gri) {
            throw new Error(`Goods Receipt Item ${griId} not found`);
          }

          const remaining = Number(gri.remainingQty || 0);
          if (remaining < requestedQty) {
            throw new Error(`Selected Goods Receipt Note has insufficient quantity (Available: ${remaining})`);
          }

          gri.remainingQty = remaining - requestedQty;
          await griRepo.save(gri);
          // Record the allocation on the job so a later return can restore this GRN's qty.
          {
            const allocRepo = tx.getRepository(JobMaterialAllocation);
            const jobRow: any = assignment.job;
            let allocJobId = Number(jobRow?.id || 0);
            if (jobRow?.parentJobId) {
              const parentAllocs = await allocRepo.count({ where: { jobId: Number(jobRow.parentJobId) } });
              if (parentAllocs > 0) allocJobId = Number(jobRow.parentJobId);
            }
            if (allocJobId) {
              const existingAlloc = await allocRepo.findOne({
                where: { jobId: allocJobId, itemId: Number(itemId), grnItemId: griId },
              });
              if (existingAlloc) {
                existingAlloc.quantityAllocated = Number(existingAlloc.quantityAllocated || 0) + requestedQty;
                existingAlloc.originalQuantityAllocated =
                  Number(existingAlloc.originalQuantityAllocated || 0) + requestedQty;
                await allocRepo.save(existingAlloc);
              } else {
                await allocRepo.save(
                  allocRepo.create({
                    jobId: allocJobId,
                    itemId: Number(itemId),
                    grnItemId: griId,
                    quantityAllocated: requestedQty,
                    originalQuantityAllocated: requestedQty,
                  })
                );
              }
            }
          }
          const inventory = await inventoryRepo.findOne({ where: { itemId: Number(itemId), locationId: IsNull() } });
          if (inventory) {
            inventory.quantityOnHand = Math.max(0, Number(inventory.quantityOnHand || 0) - requestedQty);
            inventory.quantityAvailable = Math.max(0, Number(inventory.quantityAvailable || 0) - requestedQty);
            inventory.lastTransactionDate = new Date();
            await inventoryRepo.save(inventory);
          }

          console.log(`[RequestResources] Deducted ${requestedQty} of ${item.itemName} from GRN ${gri.goodsReceipt?.grnNumber}`);
        });

        return res.json({
          ok: true,
          inStock: true,
          message: `Successfully deducted ${requestedQty} from Goods Receipt Note lot`,
        });
      } else {
        const newPoNumber = await generatePurchaseOrderNumber();
        let createdPoNumber = "";

        await AppDataSource.transaction(async (tx) => {
          const poRepo = tx.getRepository(PurchaseOrder);
          const poiRepo = tx.getRepository(PurchaseOrderItem);
          const commentRepo = tx.getRepository(PurchaseComment);

          let targetVendorId = item.vendorId;
          if (!targetVendorId) {
            const vendorRepo = tx.getRepository(Vendor);
            const firstVendor = await vendorRepo.findOne({ where: {} });
            if (!firstVendor) {
              throw new Error("No vendors found in the database. Please add a vendor first.");
            }
            targetVendorId = firstVendor.id;
          }

          const po = poRepo.create({
            poNumber: newPoNumber,
            vendorId: targetVendorId,
            createdDate: new Date(),
            status: "Draft",
            poType: "Standard",
            createdByUserId: (req as any).userId || 1,
            salesOrderItemJobId: assignment.job?.id || null,
            jobScheduleAssignmentId: assignment.id,
          });
          const savedPo = await poRepo.save(po);
          createdPoNumber = savedPo.poNumber;

          const poi = poiRepo.create({
            poId: savedPo.id,
            itemId: item.id,
            itemNumber: item.itemId || `ITEM-${item.id}`,
            itemDescription: item.itemName,
            unitPrice: item.perUnitPrice || 0,
            orderQuantity: requestedQty,
            pieces: requestedQty,
            subtotal: Number(item.perUnitPrice || 0) * requestedQty,
          });
          await poiRepo.save(poi);

          const commentText = `Item ${item.itemName} broke during Job ${assignment.job?.job_number || `#${assignment.job?.id || ""}`}. Requesting ${requestedQty} more.`;
          const comment = commentRepo.create({
            poId: savedPo.id,
            commentText,
            commentedByUserId: (req as any).userId || 1,
          });
          await commentRepo.save(comment);
        });

        return res.json({
          ok: true,
          inStock: false,
          poCreated: true,
          poNumber: createdPoNumber,
          message: `Automatically raised Purchase Order ${createdPoNumber} for ${requestedQty} x ${item.itemName}`,
        });
      }
    } catch (err: any) {
      console.error("[MachinistPortal] requestResources error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Pass this operation to the next priority member in the Machine|Process tag. */
  async handoffAssignment(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const assignmentId = Number(req.params.id);
      if (!userId || !assignmentId) {
        return res.status(400).json({ ok: false, message: "Invalid request" });
      }
      const result = await handoffAssignmentResponsibility({
        assignmentId,
        fromUserId: userId,
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(400).json({ ok: false, message: err.message || "Handoff failed" });
    }
  },

  /** Workflow teams (tags) this machinist belongs to. */
  async getMyWorkflowTeams(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const memberships = await AppDataSource.getRepository(WorkflowTagMembership).find({
        where: { employeeId: userId },
        relations: ["tag", "tag.resource"],
        order: { priorityOrder: "ASC" },
      });

      const teams = [];
      for (const m of memberships) {
        if (!m.tag) continue;
        const members = await AppDataSource.getRepository(WorkflowTagMembership).find({
          where: { tagId: m.tagId },
          relations: ["employee"],
          order: { priorityOrder: "ASC" },
        });
        const isPrimary =
          (m.tag.tagType === "machine" || m.tag.tagType === "process") && m.tag.resourceId
            ? (await resolveResponsibleUserIdForMachine(m.tag.resourceId)) === userId
            : m.priorityOrder <= 1;

        teams.push({
          tagId: m.tag.id,
          tagName: m.tag.name,
          description: m.tag.description,
          tagType: m.tag.tagType || "other",
          resourceId: m.tag.resourceId,
          resourceName: m.tag.resource?.name || null,
          resourceCategory: m.tag.resource?.category || null,
          myPriorityOrder: m.priorityOrder,
          isCurrentResponsible: isPrimary,
          members: members.map((mem) => ({
            employeeId: mem.employeeId,
            name: mem.employee?.fullName || `User #${mem.employeeId}`,
            avatarUrl: mem.employee?.profileImage,
            avatarPresetId: mem.employee?.avatarPresetId,
            priorityOrder: mem.priorityOrder,
            isMe: mem.employeeId === userId,
          })),
        });
      }

      return res.json({ ok: true, teams });
    } catch (err: any) {
      console.error("[MachinistPortal] getMyWorkflowTeams error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async reportIssue(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const userId = (req as any).user?.id || (req as any).userId;
      const { title, severity, description, stopOperation } = req.body;

      if (!title || !title.trim()) {
        return res.status(400).json({ ok: false, message: "Issue title / error summary is required" });
      }

      const assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item", "machine"],
      });

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const userRepo = AppDataSource.getRepository(User);
      const currentUser = userId ? await userRepo.findOne({ where: { id: userId } }) : null;
      const reporterName = currentUser?.fullName || "Machinist";

      const normalizedSeverity =
        severity === "critical" ? "critical" : severity === "quality" ? "quality" : "warning";
      // Warning / Quality Alert never halt. Machine Down may halt only when stopOperation is true.
      const shouldHalt = normalizedSeverity === "critical" && Boolean(stopOperation);

      const issueId = `ISSUE-${Date.now()}`;
      const newIssue: AssignmentMachineIssue = {
        id: issueId,
        title: title.trim(),
        severity: normalizedSeverity,
        description: (description || "").trim(),
        reportedByUserId: userId || null,
        reportedByName: reporterName,
        reportedAt: new Date().toISOString(),
        status: "open",
        operationHalted: shouldHalt,
      };

      const meta = parseAssignmentNotes(assignment.notes);
      const history = Array.isArray(meta._machineIssuesHistory) ? (meta._machineIssuesHistory as AssignmentMachineIssue[]) : [];
      history.unshift(newIssue);

      const existingActive = Array.isArray(meta._activeMachineIssues) ? meta._activeMachineIssues : (meta._activeMachineIssue ? [meta._activeMachineIssue] : []);
      const activeIssues = [newIssue, ...existingActive.filter((i: any) => i.id !== issueId && i.status === "open")];

      assignment.notes = JSON.stringify({
        ...meta,
        _activeMachineIssue: newIssue,
        _activeMachineIssues: activeIssues,
        _machineIssuesHistory: history,
        _latestComment: `[Machine Issue] ${newIssue.title}: ${newIssue.description || "Reported by " + reporterName}`,
      });

      await AppDataSource.getRepository(JobScheduleAssignment).save(assignment);

      const jobId = assignment.job?.parentJobId || assignment.job?.id || assignment.id;
      const machineName = assignment.machine?.name || "Machine";
      const machineId = assignment.machine?.id;

      // All severities appear on the machine. Halt also locks every op on the machine.
      if (machineId) {
        await setMachineActiveBreakdown(
          machineId,
          buildMachineBreakdownFromIssue(newIssue, assignment.id, jobId)
        );
      }

      if (shouldHalt && machineId) {
        const liveOnMachine = await AppDataSource.getRepository(JobScheduleAssignment).find({
          where: [
            { machine: { id: machineId }, schedulingStatus: "running" as any },
            { machine: { id: machineId }, schedulingStatus: "setup_ready" as any },
          ],
        });
        for (const live of liveOnMachine) {
          await freezeAssignmentTimersForToolHalt(live.id, userId);
        }
      } else if (
        shouldHalt &&
        (assignment.schedulingStatus === "running" || assignment.schedulingStatus === "setup_ready")
      ) {
        await freezeAssignmentTimersForToolHalt(assignment.id, userId);
      }

      // Real-time broadcast to Admins & Directors
      await JobStatusNotificationService.broadcastJobStatusChange(assignment, assignment.schedulingStatus || "paused", {
        message: shouldHalt
          ? `🛑 Machine Broken: "${newIssue.title}" on ${machineName} — all operations blocked (reported from Job #${jobId} by ${reporterName}).`
          : `⚠️ Machine Issue [${newIssue.severity.toUpperCase()}]: "${newIssue.title}" reported on Job #${jobId} (${machineName}) by ${reporterName}.`,
        type: "machine_issue",
        icon: shouldHalt ? "🛑" : "⚠️",
      });

      // If critical severity, log maintenance entry if machine exists
      if (newIssue.severity === "critical" && machineId) {
        try {
          const maintRepo = AppDataSource.getRepository(MachineMaintenance);
          const maint = maintRepo.create({
            machine: assignment.machine,
            maintenanceType: "breakdown",
            startDatetime: new Date(),
            endDatetime: new Date(Date.now() + 2 * 3600000),
            description: `[Shop-Floor Issue] Job #${jobId} (${machineName}): ${newIssue.title}. ${newIssue.description}`,
            status: "in_progress",
            createdBy: userId || null,
          });
          await maintRepo.save(maint);
        } catch {
          /* ignore maintenance table insert error */
        }
      }

      void ShopFloorAlertNotificationService.sendMachineProblemNotification({
        jobId,
        jobNumber: assignment.job?.job_number || undefined,
        machineName,
        operationName: (assignment.job as any)?.operation_name || assignment.job?.item?.itemTitle,
        issueTitle: newIssue.title,
        reporterName,
        notes: newIssue.description,
      });

      return res.json({
        ok: true,
        message: "Machine issue reported successfully. Admins and Directors have been alerted.",
        active_machine_issue: newIssue,
        active_machine_issues: activeIssues,
      });
    } catch (err: any) {
      console.error("[MachinistPortal] reportIssue error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to report machine issue" });
    }
  },

  async resolveIssue(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const userId = (req as any).user?.id || (req as any).userId;
      const { resolutionNotes, issueId } = req.body;

      let assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
        where: { id: assignmentId },
        relations: ["job", "machine"],
      });

      if (!assignment) {
        assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
          where: { job: { id: assignmentId } },
          relations: ["job", "machine"],
          order: { id: "DESC" },
        });
      }

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const userRepo = AppDataSource.getRepository(User);
      const currentUser = userId ? await userRepo.findOne({ where: { id: userId } }) : null;
      const resolverName = currentUser?.fullName || "Admin / Director";

      const meta = parseAssignmentNotes(assignment.notes);
      let activeIssues = Array.isArray(meta._activeMachineIssues)
        ? [...meta._activeMachineIssues]
        : meta._activeMachineIssue
          ? [meta._activeMachineIssue]
          : [];

      const targetIssueId = issueId || activeIssues.find((i: any) => i.status === "open")?.id;
      const targetIssue =
        activeIssues.find((i: any) => i.id === targetIssueId) ||
        activeIssues.find((i: any) => i.status === "open");
      const machineId = assignment.machine?.id;
      // Any open machine-level issue (Warning / Machine Down / Quality) resolves on the machine.
      const isMachineLevelResolve =
        Boolean(machineId) &&
        (hasMachineActiveIssue(assignment.machine) ||
          isHaltingMachineIssue(targetIssue) ||
          Boolean(targetIssue && targetIssue.status === "open"));

      if (isMachineLevelResolve && machineId) {
        const result = await resolveMachineBreakdown(machineId, {
          userId,
          resolverName,
          resolutionNotes,
          issueId: targetIssueId,
        });

        const machineName = result.machine.name || assignment.machine?.name || "Machine";
        const wasBroken = Boolean(
          (assignment.machine as any)?.activeBreakdown?.operationHalted
        );

        if (result.resolvedTitles.length > 0) {
          await JobStatusNotificationService.broadcastJobStatusChange(
            assignment,
            assignment.schedulingStatus || "running",
            {
              message: wasBroken
                ? `✅ Machine Break Resolved: "${result.resolvedTitles.join(", ")}" on ${machineName} by ${resolverName}. All operations unlocked.`
                : `✅ Machine Issue Resolved: "${result.resolvedTitles.join(", ")}" on ${machineName} by ${resolverName}.`,
              type: "machine_issue_resolved",
              icon: "✅",
            }
          );
        }

        return res.json({
          ok: true,
          message: wasBroken
            ? "Machine break resolved — machine unlocked."
            : "Machine issue marked as resolved.",
          remaining_issues: [],
          machine_active_breakdown: null,
          cleared_assignment_ids: result.clearedAssignmentIds,
        });
      }

      // Fallback: assignment-scoped resolve when machine has no active issue.
      let history = Array.isArray(meta._machineIssuesHistory) ? [...meta._machineIssuesHistory] : [];
      let resolvedTitles: string[] = [];

      activeIssues = activeIssues.map((iss: any) => {
        if ((targetIssueId && iss.id === targetIssueId) || (!targetIssueId && iss.status === "open")) {
          const resolvedObj = {
            ...iss,
            status: "resolved",
            resolvedByUserId: userId || null,
            resolvedByName: resolverName,
            resolvedAt: new Date().toISOString(),
            resolutionNotes: (resolutionNotes || "").trim(),
          };
          resolvedTitles.push(iss.title);

          const histIdx = history.findIndex((h: any) => h.id === iss.id);
          if (histIdx >= 0) {
            history[histIdx] = resolvedObj;
          } else {
            history.unshift(resolvedObj);
          }
          return resolvedObj;
        }
        return iss;
      });

      const remainingActive = activeIssues.filter((iss: any) => iss.status === "open");

      assignment.notes = JSON.stringify({
        ...meta,
        _activeMachineIssue: remainingActive.length > 0 ? remainingActive[0] : null,
        _activeMachineIssues: remainingActive,
        _machineIssuesHistory: history,
        _latestComment: `[Issue Resolved] ${resolvedTitles.join(", ") || "Machine Issue"} marked resolved by ${resolverName}${resolutionNotes ? ": " + resolutionNotes : ""}`,
      });

      await AppDataSource.getRepository(JobScheduleAssignment).save(assignment);

      const jobId = assignment.job?.parentJobId || assignment.job?.id || assignment.id;
      const machineName = assignment.machine?.name || "Machine";

      if (resolvedTitles.length > 0) {
        await JobStatusNotificationService.broadcastJobStatusChange(assignment, assignment.schedulingStatus || "running", {
          message: `✅ Machine Issue Resolved: "${resolvedTitles.join(", ")}" on Job #${jobId} (${machineName}) by ${resolverName}.`,
          type: "machine_issue_resolved",
          icon: "✅",
        });
      }

      return res.json({
        ok: true,
        message: "Machine issue marked as resolved.",
        remaining_issues: remainingActive,
      });
    } catch (err: any) {
      console.error("[MachinistPortal] resolveIssue error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to resolve machine issue" });
    }
  },

  async getReportableTools(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item"],
      });

      if (!assignment?.job?.id) {
        return res.json({ ok: true, tools: [] });
      }

      const materialJobId = (await resolveMaterialJobIdForAssignment(assignment)) || assignment.job.id;
      const isFreeIssueJob = isFreeIssueAssignmentJob(assignment);
      const itemTagRepo = AppDataSource.getRepository(ItemTag);
      const itemRepo = AppDataSource.getRepository(Item);
      const allocRepo = AppDataSource.getRepository(JobMaterialAllocation);

      type ToolRow = {
        componentItemId: number;
        componentItemName: string;
        requiredQuantity: number;
        availableQuantity: number;
        itemCategory?: string | null;
        tags?: string[];
        availabilitySource?: "customer_free_issue_grn" | "warehouse";
        isFreeIssue?: boolean;
      };

      const toolsMap = new Map<number, ToolRow>();

      const addTool = (row: ToolRow) => {
        if (!row.componentItemId) return;
        const isFreeIssue = Boolean(
          row.isFreeIssue ??
            (row.availabilitySource === "customer_free_issue_grn" || isFreeIssueJob)
        );
        toolsMap.set(row.componentItemId, {
          ...row,
          availabilitySource: isFreeIssue ? "customer_free_issue_grn" : "warehouse",
          isFreeIssue,
        });
      };

      const { isReportableBreakageItem } = require("../constants/inventoryCategories");
      const avail = await JobComponentAvailabilityService.checkComponentAvailability(materialJobId);
      const componentItemIds = avail.components.map((c) => c.componentItemId);
      const tagsMap = new Map<number, string[]>();
      if (componentItemIds.length > 0) {
        const allTags = await itemTagRepo.find({ where: { itemId: In(componentItemIds) } });
        for (const t of allTags) {
          const arr = tagsMap.get(t.itemId) || [];
          if (t.tagName) arr.push(t.tagName);
          tagsMap.set(t.itemId, arr);
        }
      }

      const catalogItems =
        componentItemIds.length > 0
          ? await itemRepo.find({ where: { id: In(componentItemIds) } })
          : [];
      const catalogById = new Map(catalogItems.map((i) => [i.id, i]));

      // Categorized → Tooling(regrindable)/Consumables(reorder). Legacy (no category) → Tools tags.
      const candidates = avail.components.filter((c) => {
        const item = catalogById.get(c.componentItemId);
        const tags = tagsMap.get(c.componentItemId) || [];
        return isReportableBreakageItem(item, tags);
      });

      for (const c of candidates) {
        const tags = tagsMap.get(c.componentItemId) || [];
        const item = catalogById.get(c.componentItemId);
        addTool({
          componentItemId: c.componentItemId,
          componentItemName: c.componentItemName,
          requiredQuantity: c.requiredQuantity,
          availableQuantity: c.availableQuantity,
          itemCategory: item?.inventory_category || getItemCategoryFromTags(tags),
          tags,
          availabilitySource:
            isFreeIssueJob && (c as any).availabilitySource !== "warehouse"
              ? "customer_free_issue_grn"
              : (c as any).availabilitySource || "warehouse",
          isFreeIssue:
            isFreeIssueJob && (c as any).availabilitySource !== "warehouse",
        });
      }

      // Fallback: allocated lines that are eligible but missing from availability snapshot
      if (toolsMap.size === 0) {
        const allocations = await allocRepo.find({
          where: { jobId: materialJobId },
          relations: ["item"],
        });
        for (const alloc of allocations) {
          const item = alloc.item;
          if (!item?.id) continue;
          const tags = (
            await itemTagRepo.find({ where: { itemId: item.id } })
          ).map((t) => t.tagName).filter(Boolean) as string[];
          if (!isReportableBreakageItem(item, tags)) continue;
          addTool({
            componentItemId: item.id,
            componentItemName: item.itemName || `Item #${item.id}`,
            requiredQuantity: Number(alloc.quantityAllocated) || 1,
            availableQuantity: 0,
            itemCategory: item.inventory_category || getItemCategoryFromTags(tags),
            tags,
          });
        }
      }

      return res.json({
        ok: true,
        tools: Array.from(toolsMap.values()),
        isFreeIssueJob: Boolean(isFreeIssueJob),
      });
    } catch (err: any) {
      console.error("[MachinistPortal] getReportableTools error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to load tools" });
    }
  },

  async checkToolStock(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const itemId = Number(req.query.itemId);

      if (!itemId) {
        return res.json({ ok: true, inStock: true, qtyOnHand: 0, qtyAvailable: 0, remainingAllocated: 0, isSingleQuantityOrOutOfStock: false });
      }

      const invRepo = AppDataSource.getRepository(ItemInventory);
      const allocRepo = AppDataSource.getRepository(JobMaterialAllocation);
      const itemRepo = AppDataSource.getRepository(Item);

      const item = await itemRepo.findOne({ where: { id: itemId } });
      const inventory = await invRepo.findOne({ where: { itemId, locationId: IsNull() } });
      const qtyOnHand = Number(inventory?.quantityOnHand || 0);
      const qtyAvailable = Number(inventory?.quantityAvailable || 0);

      let assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item"],
      });

      if (!assignment) {
        assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
          where: { job: { id: assignmentId } },
          relations: ["job", "job.item"],
          order: { id: "DESC" },
        });
      }

      const parentOrJobId =
        (await resolveMaterialJobIdForAssignment(assignment)) || assignment?.job?.id || assignmentId;
      const isFreeIssueJob = isFreeIssueAssignmentJob(assignment);

      if (isFreeIssueJob) {
        const salesOrderItemId = assignment?.job?.item?.id ?? null;
        const { getFreeIssueReplacementAvailability } = require("../services/freeIssueMaterialService");
        const avail = salesOrderItemId
          ? await getFreeIssueReplacementAvailability(
            AppDataSource.manager,
            parentOrJobId,
            salesOrderItemId,
            itemId
          )
          : {
            allocatedOnJob: 0,
            freeIssueGrnRemaining: 0,
            blankPoGrnRemaining: 0,
            totalReplaceable: 0,
            replacementResolved: false,
            pendingBlankPoQty: 0,
          };

        const onJob = avail.allocatedOnJob;
        const canContinueAfterDestroy = onJob >= 1;

        return res.json({
          ok: true,
          itemName: item?.itemName || `Item #${itemId}`,
          isFreeIssueJob: true,
          isFreeIssueComponent: true,
          availabilitySource: "customer_free_issue_grn",
          qtyOnHand: 0,
          qtyAvailable: onJob,
          freeIssueGrnRemaining: avail.freeIssueGrnRemaining,
          blankPoGrnRemaining: avail.blankPoGrnRemaining,
          replacementReceivedPendingAllocation: avail.replacementReceivedPendingAllocation,
          customerOwnedPool: avail.customerOwnedPool,
          allocatedOnJob: onJob,
          remainingAllocated: onJob,
          replacementResolved: avail.replacementResolved,
          pendingBlankPoQty: avail.pendingBlankPoQty,
          isSingleQuantityOrOutOfStock: !canContinueAfterDestroy,
          canContinueWithBackup: canContinueAfterDestroy,
        });
      }

      if (!assignment) {
        return res.json({ ok: true, inStock: true, qtyOnHand: 0, qtyAvailable: 0, remainingAllocated: 0, isSingleQuantityOrOutOfStock: false });
      }

      const allocations = await allocRepo.find({ where: { jobId: parentOrJobId, itemId } });
      const remainingAllocated = allocations.reduce((sum, a) => sum + Number(a.quantityAllocated || 0), 0);

      const isSingleQuantityOrOutOfStock = (remainingAllocated <= 1 && qtyAvailable <= 0) || (qtyOnHand <= 0 && qtyAvailable <= 0);

      return res.json({
        ok: true,
        itemName: item?.itemName || `Item #${itemId}`,
        isFreeIssueJob: false,
        isFreeIssueComponent: false,
        availabilitySource: "warehouse",
        qtyOnHand,
        qtyAvailable,
        remainingAllocated,
        isSingleQuantityOrOutOfStock,
        canContinueWithBackup: !isSingleQuantityOrOutOfStock,
      });
    } catch (err: any) {
      console.error("[MachinistPortal] checkToolStock error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to check tool stock" });
    }
  },

  async reportToolBreakage(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const userId = (req as any).user?.id || (req as any).userId;
      const { componentItemId, toolName, brokenQuantity = 1, notes, userDecision } = req.body;

      let assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item", "machine"],
      });

      if (!assignment) {
        assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
          where: { job: { id: assignmentId } },
          relations: ["job", "job.item", "machine"],
          order: { id: "DESC" },
        });
      }

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const userRepo = AppDataSource.getRepository(User);
      const currentUser = userId ? await userRepo.findOne({ where: { id: userId } }) : null;
      const reporterName = currentUser?.fullName || "Machinist";
      const actualToolName = toolName?.trim() || "Tool";
      const brokenQty = Math.max(1, Number(brokenQuantity) || 1);
      const isFreeIssueJob = isFreeIssueAssignmentJob(assignment);
      const materialJobId =
        (await resolveMaterialJobIdForAssignment(assignment)) ||
        assignment.job?.id ||
        assignment.id;

      // Check inventory & allocation for this tool
      let isOutOfStockOrSingle = false;
      let qtyOnHand = 0;
      let qtyAvailable = 0;

      if (componentItemId) {
        const invRepo = AppDataSource.getRepository(ItemInventory);
        const allocRepo = AppDataSource.getRepository(JobMaterialAllocation);

        if (!isFreeIssueJob) {
          const inventory = await invRepo.findOne({ where: { itemId: componentItemId, locationId: IsNull() } });
          qtyOnHand = Number(inventory?.quantityOnHand || 0);
          qtyAvailable = Number(inventory?.quantityAvailable || 0);
        }

        const allocations = await allocRepo.find({ where: { jobId: materialJobId, itemId: componentItemId } });
        const remainingAllocated = allocations.reduce((sum, a) => sum + Number(a.quantityAllocated || 0), 0);

        if (brokenQty > remainingAllocated) {
          return res.status(400).json({
            ok: false,
            message: `Only ${remainingAllocated} x ${actualToolName} ${remainingAllocated === 1 ? "is" : "are"} allocated on this job. Destroyed quantity cannot exceed the allocated quantity.`,
          });
        }

        if (isFreeIssueJob) {
          isOutOfStockOrSingle = userDecision === "stop";
          if (userDecision === "continue" && remainingAllocated < brokenQty) {
            return res.status(400).json({
              ok: false,
              message:
                `Cannot continue: only ${remainingAllocated} x ${actualToolName} allocated on this job. Admin must allocate customer material to the job first, or choose Stop to halt the operation.`,
            });
          }
        } else if ((remainingAllocated <= brokenQty && qtyAvailable <= 0) || (qtyOnHand <= 0 && qtyAvailable <= 0)) {
          isOutOfStockOrSingle = true;
        }

        try {
          await submitComponentCondition(
            materialJobId,
            {
              destroyed: [
                {
                  componentItemId,
                  quantity: brokenQty,
                  replacementQuantity: 0,
                },
              ],
              haltJob: userDecision === "stop",
              assignmentId: assignment.id,
            },
            userId
          );
        } catch (e: any) {
          console.warn("[MachinistPortal] submitComponentCondition error:", e?.message);
          return res.status(400).json({
            ok: false,
            message: e?.message || "Failed to record destroyed customer material on this job.",
          });
        }
      } else {
        if (userDecision === "stop") {
          isOutOfStockOrSingle = true;
        } else if (userDecision === "continue") {
          return res.status(400).json({
            ok: false,
            message: "Cannot continue with a custom tool without a verified replacement item. Please choose a BOM item or select Stop to halt the operation.",
          });
        }
      }

      const meta = parseAssignmentNotes(assignment.notes);
      const jobId = assignment.job?.parentJobId || assignment.job?.id || assignment.id;
      const machineName = assignment.machine?.name || "Machine";

      const existingBlocks = Array.isArray(meta._toolBreakageBlocks) ? meta._toolBreakageBlocks : (meta._toolBreakageBlock ? [meta._toolBreakageBlock] : []);
      const history = Array.isArray(meta._toolBreakageHistory) ? (meta._toolBreakageHistory as ToolBreakageInfo[]) : [];

      // 1. Single Quantity / Zero Inventory Block: HALT & LOCK PROCESS
      if (isOutOfStockOrSingle || userDecision === "stop") {
        await freezeAssignmentTimersForToolHalt(assignment.id, userId);

        const breakageBlock: ToolBreakageInfo = {
          id: `TOOL-${Date.now()}`,
          isBlocked: true,
          toolItemId: componentItemId || null,
          toolName: actualToolName,
          brokenQuantity: brokenQty,
          reason: notes?.trim() || null,
          reportedByUserId: userId || null,
          reportedByName: reporterName,
          reportedAt: new Date().toISOString(),
          continuedRunning: false,
          isOutOfStock: Boolean(isOutOfStockOrSingle),
        };

        const allBlocks = [breakageBlock, ...existingBlocks.filter((b: any) => b && b.toolName !== actualToolName && b.isBlocked)];
        history.unshift({ ...breakageBlock });

        const refreshed = await AppDataSource.getRepository(JobScheduleAssignment).findOne({ where: { id: assignmentId } });
        if (refreshed) {
          const freshMeta = parseAssignmentNotes(refreshed.notes);
          refreshed.notes = JSON.stringify({
            ...freshMeta,
            _toolBreakageBlock: breakageBlock,
            _toolBreakageBlocks: allBlocks,
            _toolBreakageAlert: null,
            _toolBreakageHistory: history,
            _latestComment: isFreeIssueJob
              ? `[Customer material destroyed - HALTED] ${actualToolName} broke (Qty: ${brokenQty}). Operation paused — Admin will raise a Blank PO for customer replacement.`
              : `[Tool Breakage - HALTED] ${actualToolName} broke (Qty: ${brokenQty}). Operation paused and locked awaiting Admin replenishment.`,
          });
          refreshed.schedulingStatus = "paused";
          await AppDataSource.getRepository(JobScheduleAssignment).save(refreshed);
        }

        // Inventory for allocated BOM lines is adjusted via submitComponentCondition (job allocation).
        // Do not deduct warehouse on-hand again here — that caused double consumption.

        await JobStatusNotificationService.broadcastJobStatusChange(assignment, "paused", {
          message: isFreeIssueJob
            ? `🛑 Customer material destroyed: ${actualToolName} (Qty: ${brokenQty}) on Job #${jobId} (${machineName}). Operation HALTED — admin must arrange replacement.`
            : `🛑 Tool Breakage Block: ${reporterName} reported broken tool "${actualToolName}" (Qty: ${brokenQty}) on Job #${jobId} (${machineName}). Operation is HALTED and LOCKED.`,
          type: isFreeIssueJob ? "free_issue_material_destroyed" : "tool_breakage_halt",
          icon: "🛑",
        });

        void ShopFloorAlertNotificationService.sendToolBreakageNotification({
          jobId,
          jobNumber: assignment.job?.job_number || undefined,
          machineName,
          operationName: (assignment.job as any)?.operation_name || assignment.job?.item?.itemTitle,
          toolName: actualToolName,
          brokenQuantity: brokenQty,
          reporterName,
          reason: notes?.trim() || undefined,
          userDecision: "stop",
          isOutOfStock: isOutOfStockOrSingle,
        });

        if (isFreeIssueJob && componentItemId) {
          void notifyFreeIssueMaterialDestroyed({
            materialJobId,
            jobNumber: assignment.job?.job_number || null,
            itemId: componentItemId,
            quantity: brokenQty,
            reporterName,
            halted: true,
            assignmentId: assignment.id,
          });
        }

        return res.json({
          ok: true,
          isBlocked: true,
          continuedRunning: false,
          message: `Tool ${actualToolName} breakage logged. Operation has been paused and locked until an Admin approves resolution or assigns replacement.`,
          block: breakageBlock,
          blocks: allBlocks,
          history,
        });
      }

      // 2. Continued with Backup
      const breakageAlert: ToolBreakageInfo = {
        id: `ALERT-${Date.now()}`,
        hasAlert: true,
        isBlocked: false,
        toolItemId: componentItemId || null,
        toolName: actualToolName,
        brokenQuantity: brokenQty,
        reason: notes?.trim() || null,
        reportedByUserId: userId || null,
        reportedByName: reporterName,
        reportedAt: new Date().toISOString(),
        continuedRunning: true,
      };

      history.unshift({ ...breakageAlert });

      assignment.notes = JSON.stringify({
        ...meta,
        _toolBreakageAlert: breakageAlert,
        _toolBreakageHistory: history,
        _latestComment: isFreeIssueJob
          ? `[Customer material destroyed - CONTINUED] ${actualToolName} broke (Qty: ${brokenQty}), but ${reporterName} chose to continue. Admin notified; Blank PO replacement can be arranged if needed.`
          : `[Tool Breakage - CONTINUED] ${actualToolName} broke (Qty: ${brokenQty}), but ${reporterName} chose to continue running with backup tool.`,
      });
      await AppDataSource.getRepository(JobScheduleAssignment).save(assignment);

      // ✅ Deduct broken tool from warehouse inventory (even when continuing — not free issue)
      if (componentItemId && !isFreeIssueJob) {
        try {
          const invRepo = AppDataSource.getRepository(ItemInventory);
          const inventory = await invRepo.findOne({ where: { itemId: componentItemId, locationId: IsNull() } });
          if (inventory) {
            const currentQty = Number(inventory.quantityOnHand || 0);
            const newQty = Math.max(0, currentQty - brokenQty);
            inventory.quantityOnHand = newQty;
            inventory.quantityAvailable = Math.max(0, Number(inventory.quantityAvailable || 0) - brokenQty);
            inventory.lastTransactionDate = new Date();
            await invRepo.save(inventory);

            // Broadcast update to Allocated Stock dashboard
            await JobStatusNotificationService.broadcastJobStatusChange(assignment, assignment.schedulingStatus || "running", {
              message: `📊 Inventory Updated: Tool stock reduced by ${brokenQty} unit(s) for ${actualToolName}.`,
              type: "inventory_update",
              icon: "📊",
            });
          }
        } catch (e: any) {
          console.warn("[MachinistPortal] Stock deduction error:", e?.message);
        }
      }

      await JobStatusNotificationService.broadcastJobStatusChange(assignment, assignment.schedulingStatus || "running", {
        message: isFreeIssueJob
          ? `⚠️ Customer material destroyed: "${actualToolName}" (Qty: ${brokenQty}) on Job #${jobId} (${machineName}). ${reporterName} chose to CONTINUE — Admin notified; replacement can be arranged if needed.`
          : `⚠️ Tool Breakage Alert: Tool "${actualToolName}" broke on Job #${jobId} (${machineName}), but ${reporterName} chose to CONTINUE RUNNING.`,
        type: isFreeIssueJob ? "free_issue_material_destroyed" : "tool_breakage_continue",
        icon: "⚠️",
      });

      void ShopFloorAlertNotificationService.sendToolBreakageNotification({
        jobId,
        jobNumber: assignment.job?.job_number || undefined,
        machineName,
        operationName: (assignment.job as any)?.operation_name || assignment.job?.item?.itemTitle,
        toolName: actualToolName,
        brokenQuantity: brokenQty,
        reporterName,
        reason: notes?.trim() || undefined,
        userDecision: "continue",
        isOutOfStock: false,
      });

      if (isFreeIssueJob && componentItemId) {
        void notifyFreeIssueMaterialDestroyed({
          materialJobId,
          jobNumber: assignment.job?.job_number || null,
          itemId: componentItemId,
          quantity: brokenQty,
          reporterName,
          halted: false,
          assignmentId: assignment.id,
        });
      }

      return res.json({
        ok: true,
        isBlocked: false,
        continuedRunning: true,
        message: `Tool breakage logged. Admins have been notified that operation is continuing with a backup tool.`,
        alert: breakageAlert,
        history,
      });
    } catch (err: any) {
      console.error("[MachinistPortal] reportToolBreakage error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to report tool breakage" });
    }
  },

  /**
   * Machinist marks broken tool / machine issue as resolved -> Sends approval request to Admins
   */
  async requestToolBreakageResolution(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const userId = (req as any).user?.id || (req as any).userId;
      const { replacementNotes, toolId, toolName } = req.body;

      let assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item", "machine"],
      });

      if (!assignment) {
        assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
          where: { job: { id: assignmentId } },
          relations: ["job", "job.item", "machine"],
          order: { id: "DESC" },
        });
      }

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const userRepo = AppDataSource.getRepository(User);
      const currentUser = userId ? await userRepo.findOne({ where: { id: userId } }) : null;
      const reporterName = currentUser?.fullName || "Machinist";

      const meta = parseAssignmentNotes(assignment.notes);
      const activeBlock = getActiveToolBreakageBlock(assignment.notes);
      const targetToolName = toolName || activeBlock?.toolName || "Tool";

      const pendingReq: ToolBreakageResolutionRequest = {
        id: `REQ-${Date.now()}`,
        toolItemId: activeBlock?.toolItemId || null,
        toolName: targetToolName,
        requestedByUserId: userId || null,
        requestedByName: reporterName,
        requestedAt: new Date().toISOString(),
        resolutionNotes: replacementNotes?.trim() || "Machinist verified tool replacement.",
        status: "pending_admin_approval",
      };

      assignment.notes = JSON.stringify({
        ...meta,
        _pendingToolResolutionRequest: pendingReq,
        _latestComment: `[Resolution Requested] ${reporterName} marked ${targetToolName} as resolved. Awaiting Admin approval to unlock.`,
      });

      await AppDataSource.getRepository(JobScheduleAssignment).save(assignment);

      const jobId = assignment.job?.parentJobId || assignment.job?.id || assignment.id;
      const machineName = assignment.machine?.name || "Machine";

      // Broadcast to Admins
      await JobStatusNotificationService.broadcastJobStatusChange(assignment, assignment.schedulingStatus || "paused", {
        message: `⏳ Resolution Approval Requested: ${reporterName} requested to unlock Job #${jobId} (${machineName}) for tool "${targetToolName}".`,
        type: "tool_resolution_requested",
        icon: "⏳",
      });

      void ShopFloorAlertNotificationService.sendResolutionRequestNotification({
        jobId,
        jobNumber: assignment.job?.job_number || undefined,
        machineName,
        toolName: targetToolName,
        reporterName,
        resolutionNotes: replacementNotes?.trim(),
      });

      return res.json({
        ok: true,
        message: "Resolution request submitted to Admins. Operation will unlock once an Admin approves.",
        pending_request: pendingReq,
      });
    } catch (err: any) {
      console.error("[MachinistPortal] requestToolBreakageResolution error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to submit resolution request" });
    }
  },

  /**
   * Admin approves resolution and unlocks the operation
   */
  requestCustomerReplacement: async (req: Request, res: Response) => {
    try {
      const assignmentId = Number(req.params.id);
      const userId = (req as any).user?.id || (req as any).userId;
      const { emailSubject, emailBody, toEmail, toolName, toolId } = req.body;

      if (!toEmail || !emailBody) {
        return res.status(400).json({ ok: false, message: "Missing email details." });
      }

      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item", "machine", "job.item.salesOrder", "job.item.salesOrder.customer"],
      });

      if (!assignment) return res.status(404).json({ ok: false, message: "Assignment not found" });

      const userRepo = AppDataSource.getRepository(User);
      const currentUser = userId ? await userRepo.findOne({ where: { id: userId } }) : null;
      const senderName = currentUser?.fullName || "Admin";

      // Dispatch Email
      const { sendSystemNoticeEmail } = require("../services/systemEmailService");
      await sendSystemNoticeEmail({
        to: toEmail,
        subject: emailSubject || `Free Issue Tool Replacement Request - Job ${assignment.job?.job_number || assignment.job?.id}`,
        title: "Tool Replacement Request",
        bodyHtml: emailBody.replace(/\n/g, "<br/>"),
        typeKey: "free_issue_tool",
      });

      // Update Tool Breakage Block status
      const { parseAssignmentNotes } = require("../services/machinistPortalHelpers");
      const meta = parseAssignmentNotes(assignment.notes);

      const existingBlocks = Array.isArray(meta._toolBreakageBlocks) ? meta._toolBreakageBlocks : (meta._toolBreakageBlock ? [meta._toolBreakageBlock] : []);
      const activeBlock = existingBlocks.find((b: any) => b.isBlocked && (b.toolItemId === toolId || b.toolName === toolName));

      if (activeBlock) {
        activeBlock.status = "waiting_on_customer";
        activeBlock.requestedAt = new Date().toISOString();
        activeBlock.requestedBy = senderName;
      }

      meta._toolBreakageBlocks = existingBlocks;
      if (meta._toolBreakageBlock?.toolItemId === toolId || meta._toolBreakageBlock?.toolName === toolName) {
        meta._toolBreakageBlock = activeBlock;
      }

      meta._latestComment = `[Customer Request] Email sent to ${toEmail} by ${senderName} for replacement ${toolName}.`;
      assignment.notes = JSON.stringify(meta);
      await assignmentRepo.save(assignment);

      return res.json({ ok: true, message: "Request sent successfully to the customer." });
    } catch (err: any) {
      console.error("[MachinistPortal] requestCustomerReplacement error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to send request" });
    }
  },

  receiveCustomerReplacement: async (req: Request, res: Response) => {
    try {
      const assignmentId = Number(req.params.id);
      const userId = (req as any).user?.id || (req as any).userId;
      const { receiveDate, receiveNotes, quantityReceived, toolId, replacements, toolName } = req.body;

      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item", "job.item.salesOrder", "job.item.salesOrder.customer"],
      });

      if (!assignment) return res.status(404).json({ ok: false, message: "Assignment not found" });

      const job = assignment.job;
      if (!job || !job.item) {
        return res.status(400).json({ ok: false, message: "Job item not found" });
      }

      const itemsToReceive: Array<{ itemId: number, qty: number }> = [];
      if (replacements && Array.isArray(replacements) && replacements.length > 0) {
        replacements.forEach((r: any) => {
          if (r.replacementItemId && r.replacementQuantity) {
            itemsToReceive.push({ itemId: Number(r.replacementItemId), qty: Number(r.replacementQuantity) });
          }
        });
      } else if (toolId && quantityReceived) {
        itemsToReceive.push({ itemId: Number(toolId), qty: Number(quantityReceived) });
      }

      if (itemsToReceive.length === 0) {
        return res.status(400).json({ ok: false, message: "Missing required receive data." });
      }

      const userRepo = AppDataSource.getRepository(User);
      const currentUser = userId ? await userRepo.findOne({ where: { id: userId } }) : null;
      const receiverName = currentUser?.fullName || "Admin";

      const { GoodsReceipt } = require("../entity/GoodsReceipt");
      const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
      const grnRepo = AppDataSource.getRepository(GoodsReceipt);
      const grnItemRepo = AppDataSource.getRepository(GoodsReceiptItem);
      const itemRepo = AppDataSource.getRepository(Item);

      const customerId = Number(job.item.salesOrder?.customer?.id || job.item.salesOrder?.customer_id || 0);
      if (!customerId) {
        return res.status(400).json({ ok: false, message: "Customer is required for a free-issue replacement receipt." });
      }
      const nextGrnNumber = await AppDataSource.transaction((tx) =>
        generateCustomerFreeIssueGrnNumber(
          tx,
          customerId,
          job.item.salesOrder?.customer?.customerName || job.item.salesOrder?.customer_name
        )
      );

      let totalQty = 0;
      itemsToReceive.forEach(i => totalQty += i.qty);

      const newGrn = grnRepo.create({
        grnNumber: nextGrnNumber,
        status: "Received",
        receivedDate: new Date(receiveDate).toISOString(),
        receivedBy: receiverName,
        notes: `Free Issue Replacement Receipt. ${receiveNotes || ""}`,
        createdByUserId: userId || 1,
        vendorId: null,
        salesOrderId: job.item.salesOrder?.id || null,
        totalOrderedQty: totalQty,
        totalReceivedQty: totalQty,
        jobId: job.parentJobId || job.id
      });

      const savedGrn = await grnRepo.save(newGrn);

      const { ItemInventory } = require("../entity/ItemInventory");
      const invRepo = AppDataSource.getRepository(ItemInventory);

      for (const receiveItem of itemsToReceive) {
        const toolItem = await itemRepo.findOne({ where: { id: receiveItem.itemId } });
        const newGrnItem = grnItemRepo.create({
          goodsReceiptId: savedGrn.id,
          itemId: receiveItem.itemId,
          itemNumber: toolItem?.itemId || `TOOL-${receiveItem.itemId}`,
          itemDescription: toolItem?.itemName || "Tool",
          orderedQty: receiveItem.qty,
          receivedQty: receiveItem.qty,
          acceptedQty: receiveItem.qty,
          rejectedQty: 0,
          remainingQty: receiveItem.qty,
          ownershipSource: "blank_po_replacement",
        });
        await grnItemRepo.save(newGrnItem);

        let inventory = await invRepo.findOne({ where: { itemId: receiveItem.itemId, locationId: IsNull(), jobId: job.parentJobId || job.id } });
        if (!inventory) {
          inventory = invRepo.create({ itemId: receiveItem.itemId, quantityOnHand: 0, quantityAvailable: 0, jobId: job.parentJobId || job.id });
        }
        inventory.quantityOnHand = Number(inventory.quantityOnHand || 0) + receiveItem.qty;
        inventory.quantityAvailable = Number(inventory.quantityAvailable || 0) + receiveItem.qty;
        await invRepo.save(inventory);
      }

      const { parseAssignmentNotes } = require("../services/machinistPortalHelpers");
      const meta = parseAssignmentNotes(assignment.notes);

      const existingBlocks = Array.isArray(meta._toolBreakageBlocks) ? meta._toolBreakageBlocks : (meta._toolBreakageBlock ? [meta._toolBreakageBlock] : []);
      const activeBlock = existingBlocks.find((b: any) => b.isBlocked && (b.toolItemId === toolId || b.toolName === toolName));

      if (activeBlock) {
        activeBlock.status = "received";
      }

      meta._toolBreakageBlocks = existingBlocks;
      if (meta._toolBreakageBlock?.toolItemId === toolId || meta._toolBreakageBlock?.toolName === toolName) {
        meta._toolBreakageBlock = activeBlock;
      }
      meta._latestComment = `[Tool Received] ${totalQty} items received from customer.`;
      assignment.notes = JSON.stringify(meta);
      await assignmentRepo.save(assignment);

      return res.json({ ok: true, message: "Free Issue tool received successfully.", grn: savedGrn });
    } catch (err: any) {
      console.error("[MachinistPortal] receiveCustomerReplacement error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to receive tool" });
    }
  },

  async resolveToolBreakageBlock(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const userId = (req as any).user?.id || (req as any).userId;
      const { replacementNotes, toolId, toolName, replacementGrnId, replacementQuantity, replacementItemId, replacements } = req.body;

      let assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item", "machine"],
      });

      if (!assignment) {
        assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
          where: { job: { id: assignmentId } },
          relations: ["job", "job.item", "machine"],
          order: { id: "DESC" },
        });
      }

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const userRepo = AppDataSource.getRepository(User);
      const currentUser = userId ? await userRepo.findOne({ where: { id: userId } }) : null;
      const resolverName = currentUser?.fullName || "Admin";

      const itemsToReplace: Array<{ itemId: number; qtyToAdd: number }> = [];
      if (replacements && Array.isArray(replacements) && replacements.length > 0) {
        replacements.forEach((r: any) => {
          if (!r.replacementItemId) return;
          const qtyToAdd = Math.max(0, Number(
            r.quantityToAdd ??
              r.replacementQuantityToAdd ??
              r.replacementQuantity ??
              0
          ));
          itemsToReplace.push({ itemId: Number(r.replacementItemId), qtyToAdd });
        });
      } else if (replacementItemId) {
        const qtyToAdd = Math.max(0, Number(
          (req.body as any).quantityToAdd ?? replacementQuantity ?? 0
        ));
        itemsToReplace.push({ itemId: Number(replacementItemId), qtyToAdd });
      }

      // If itemsToReplace is still empty, infer from assignment block if available
      if (itemsToReplace.length === 0) {
        const meta: any = parseAssignmentNotes(assignment.notes);
        const block: any = meta._toolBreakageBlock;
        if (block?.toolItemId) {
          itemsToReplace.push({ itemId: Number(block.toolItemId), qtyToAdd: 0 });
        } else if (block?.shortageItems && Array.isArray(block.shortageItems)) {
          block.shortageItems.forEach((si: any) => {
            if (si.componentItemId) itemsToReplace.push({ itemId: Number(si.componentItemId), qtyToAdd: 0 });
          });
        }
      }

      const materialJobId =
        (await resolveMaterialJobIdForAssignment(assignment)) ||
        assignment.job?.parentJobId ||
        assignment.job?.id;
      let isFreeIssueJob = isFreeIssueAssignmentJob(assignment);
      if (!isFreeIssueJob && materialJobId) {
        const materialJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
          where: { id: materialJobId },
          relations: ["item"],
        });
        isFreeIssueJob = Boolean(
          materialJob?.item?.free_issue || materialJob?.sourceType === "free_issue"
        );
      }

      if (isFreeIssueJob) {
        let salesOrderItemId: number | undefined = assignment.job?.item?.id;
        if (!salesOrderItemId && materialJobId) {
          const materialJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
            where: { id: materialJobId },
            relations: ["item"],
          });
          if (materialJob?.item?.id) {
            salesOrderItemId = materialJob.item.id;
          }
        }
        if (!materialJobId || !salesOrderItemId) {
          return res.status(400).json({ ok: false, message: "Free issue job context is missing." });
        }

        const itemsNeedingAllocation: Array<{ itemId: number; qtyToAdd: number }> = [];
        for (const row of itemsToReplace) {
          if (!row.itemId) continue;
          const avail = await getFreeIssueReplacementAvailability(
            AppDataSource.manager,
            materialJobId,
            salesOrderItemId as number,
            row.itemId
          );
          const bomRequired = await getBomRequiredQtyForComponent(
            materialJobId,
            row.itemId,
            AppDataSource.manager
          );
          if (bomRequired > 0 && avail.allocatedOnJob >= bomRequired) {
            continue;
          }
          const shortfall = Math.max(0, bomRequired - avail.allocatedOnJob);
          const qty = row.qtyToAdd > 0 ? Math.min(row.qtyToAdd, shortfall) : shortfall;
          if (qty > 0) {
            itemsNeedingAllocation.push({ itemId: row.itemId, qtyToAdd: qty });
          }
        }

        if (itemsNeedingAllocation.length > 0) {
          try {
            await AppDataSource.transaction(async (transactionalEntityManager) => {
              await allocateFreeIssueReplacementAndUnlock(
                transactionalEntityManager,
                materialJobId,
                salesOrderItemId as number,
                itemsNeedingAllocation,
                resolverName,
                replacementNotes
              );
            });
          } catch (err: any) {
            return res.status(400).json({ ok: false, message: err.message || "Failed to allocate replacement material." });
          }
        } else if (itemsToReplace.length > 0) {
          try {
            await AppDataSource.transaction(async (tx) => {
              for (const row of itemsToReplace) {
                if (!row.itemId) continue;
                await markDestroyedReplacementsResolvedForItem(
                  tx,
                  materialJobId,
                  row.itemId,
                  resolverName,
                  "Replacement requirement satisfied — material already allocated on job"
                );
              }
            });
          } catch (err: any) {
            return res.status(400).json({ ok: false, message: err.message || "Failed to confirm replacement on job." });
          }
        }

        // Also ensure any destroyed condition logs for these items are marked replacementResolved
        if (itemsToReplace.length > 0) {
          try {
            await AppDataSource.getRepository(JobComponentConditionLog).update(
              {
                jobId: materialJobId,
                itemId: In(itemsToReplace.map((i) => i.itemId)),
                conditionType: "destroyed",
                replacementResolved: false,
              },
              { replacementResolved: true }
            );
          } catch (logErr) {
            console.warn("[MachinistPortal] Error updating condition log:", logErr);
          }
        }
      } else if (materialJobId) {
        const itemsNeedingDeduction = itemsToReplace.filter((i) => i.qtyToAdd > 0);
        if (itemsNeedingDeduction.length > 0) {
          const { InventoryService } = require("../services/InventoryService");
          try {
            await AppDataSource.transaction(async (transactionalEntityManager) => {
              for (const item of itemsNeedingDeduction) {
                await InventoryService.deductToolReplacement(
                  transactionalEntityManager,
                  item.itemId,
                  item.qtyToAdd,
                  materialJobId,
                  userId,
                  `Tool Replacement for Breakage: ${replacementNotes || "Assigned via Machinist Portal"}`
                );
              }
            });
          } catch (err: any) {
            return res.status(400).json({ ok: false, message: err.message || "Insufficient inventory stock to resolve breakage." });
          }
        }

        // Clear the reallocation badge for any logged condition of this item
        if (itemsToReplace.length > 0) {
          try {
            await AppDataSource.getRepository(JobComponentConditionLog).update(
              {
                jobId: materialJobId,
                itemId: In(itemsToReplace.map((i) => i.itemId)),
                conditionType: "destroyed",
                replacementResolved: false,
              },
              { replacementResolved: true }
            );
          } catch (logErr) {
            console.warn("[MachinistPortal] Error updating condition log:", logErr);
          }
        }
      }

      const meta = parseAssignmentNotes(assignment.notes);
      let existingBlocks = Array.isArray(meta._toolBreakageBlocks) ? [...meta._toolBreakageBlocks] : (meta._toolBreakageBlock ? [meta._toolBreakageBlock] : []);
      const history = Array.isArray(meta._toolBreakageHistory) ? [...meta._toolBreakageHistory] : [];

      let resolvedToolNames: string[] = [];

      if (toolId || toolName) {
        existingBlocks = existingBlocks.filter((b: any) => {
          if ((toolId && b.id === toolId) || (toolName && b.toolName === toolName)) {
            resolvedToolNames.push(b.toolName || "Tool");
            return false;
          }
          return true;
        });

        const replacedItemIds = itemsToReplace.map(i => i.itemId);

        history.forEach((h: any) => {
          if (!h.resolvedAt && (
            (toolId && h.id === toolId) ||
            (toolName && h.toolName === toolName) ||
            (h.toolItemId && replacedItemIds.includes(h.toolItemId))
          )) {
            h.resolvedByUserId = userId || null;
            h.resolvedByName = resolverName;
            h.resolvedAt = new Date().toISOString();
            h.resolutionNotes = replacementNotes?.trim() || "Replacement tool verified & assigned.";
            h.isBlocked = false;
          }
        });
      } else {
        existingBlocks.forEach((b: any) => {
          resolvedToolNames.push(b.toolName || "Tool");
        });
        existingBlocks = [];

        history.forEach((h: any) => {
          if (!h.resolvedAt) {
            h.resolvedByUserId = userId || null;
            h.resolvedByName = resolverName;
            h.resolvedAt = new Date().toISOString();
            h.resolutionNotes = replacementNotes?.trim() || "Replacement tool verified & assigned.";
            h.isBlocked = false;
          }
        });
      }

      const remainingBlocked = existingBlocks.filter((b: any) => b && b.isBlocked);

      const nextMeta = {
        ...meta,
        _toolBreakageBlock: remainingBlocked.length > 0 ? remainingBlocked[0] : null,
        _toolBreakageBlocks: remainingBlocked,
        _toolBreakageAlert: null,
        _toolBreakageHistory: history,
        _pendingToolResolutionRequest: null,
        _latestComment: `[Tool Replacement Assigned] ${resolvedToolNames.join(", ") || "Tool"} block resolved by ${resolverName}${replacementNotes ? ": " + replacementNotes : ". Replacement tool verified."}`,
      };

      assignment.notes = JSON.stringify(nextMeta);

      await AppDataSource.getRepository(JobScheduleAssignment).save(assignment);

      // Notify that tool block has been resolved and job is ready to resume
      await JobStatusNotificationService.broadcastJobStatusChange(assignment, assignment.schedulingStatus || "paused", {
        message: isFreeIssueJob
          ? `✅ Free-issue replacement allocated on Job #${assignment.job?.parentJobId || assignment.job?.id || assignment.id} by ${resolverName}. Operation unlocked.`
          : `✅ Tool Replacement Assigned: Block cleared on Job #${assignment.job?.parentJobId || assignment.job?.id || assignment.id} by ${resolverName}. Ready to resume.`,
        type: isFreeIssueJob ? "free_issue_replacement_allocated" : "tool_block_resolved",
        icon: "✅",
      });

      return res.json({
        ok: true,
        message: "Tool breakage block cleared and approved. Operation is unlocked and ready to resume.",
        remaining_blocks: remainingBlocked,
        history,
      });
    } catch (err: any) {
      console.error("[MachinistPortal] resolveToolBreakageBlock error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to resolve tool block" });
    }
  },

  async getSwitchToNextOperationContext(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const { getSwitchToNextOperationContext } = await import(
        "../services/productionPartSwitchService"
      );
      const ctx = await getSwitchToNextOperationContext(assignmentId);
      if (!ctx.ok) {
        return res.status(400).json({ ok: false, message: ctx.error });
      }
      return res.json(ctx);
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err?.message || "Failed to load switch context" });
    }
  },

  async switchToNextOperation(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const quantity = Number(req.body?.quantity);
      const userId = (req as any).user?.id || (req as any).userId || null;
      const { switchProducedUnitsToNextOperation } = await import(
        "../services/productionPartSwitchService"
      );
      const result = await switchProducedUnitsToNextOperation(assignmentId, quantity, userId);
      if (!result.ok) {
        return res.status(400).json({ ok: false, message: result.error, code: result.code });
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err?.message || "Switch failed" });
    }
  },

  /**
   * Pending reusable tooling/consumables — only when the production job is Completed
   * (all operations done), not on a single op completion.
   */
  async getPendingReusable(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item"],
      });
      if (!assignment?.job?.id) {
        return res.json({ ok: true, pending: false, jobCompleted: false, summary: [] });
      }

      const materialJobId =
        (await resolveMaterialJobIdForAssignment(assignment)) || assignment.job.id;
      const prodJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
        where: { id: materialJobId },
        select: ["id", "status", "job_number"],
      });
      const jobCompleted = String(prodJob?.status || "").toLowerCase() === "completed";
      if (!jobCompleted) {
        return res.json({
          ok: true,
          pending: false,
          jobCompleted: false,
          productionJobId: materialJobId,
          productionJobStatus: prodJob?.status || null,
          summary: [],
        });
      }

      const {
        hasPendingReusableEligible,
        getComponentConditionSummary,
        getComponentConditionHistory,
      } = require("../services/jobComponentConditionService");
      const { isJobReusableEligible } = require("../constants/inventoryCategories");
      const pending = await hasPendingReusableEligible(materialJobId);
      const summary = pending
        ? (await getComponentConditionSummary(materialJobId)).filter(
            (r: any) =>
              (r.isReusableEligible ||
                isJobReusableEligible({
                  inventory_category: r.inventoryCategory,
                  tooling_regrindable: r.tooling_regrindable,
                  consumables_reorderable: r.consumables_reorderable,
                })) &&
              Number(r.remainingOnJob) > 0 &&
              r.inventoryCategory !== "Raw Material"
          )
        : [];
      const history = await getComponentConditionHistory(materialJobId);
      return res.json({
        ok: true,
        pending,
        jobCompleted: true,
        productionJobId: materialJobId,
        productionJobStatus: prodJob?.status || "Completed",
        jobNumber: prodJob?.job_number || null,
        summary,
        history,
      });
    } catch (err: any) {
      console.error("[MachinistPortal] getPendingReusable error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to check reusable" });
    }
  },

  async submitReusableComponentCondition(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item"],
      });
      if (!assignment?.job?.id) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const materialJobId =
        (await resolveMaterialJobIdForAssignment(assignment)) || assignment.job.id;
      const prodJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
        where: { id: materialJobId },
        select: ["id", "status"],
      });
      if (String(prodJob?.status || "").toLowerCase() !== "completed") {
        return res.status(400).json({
          ok: false,
          message: "Reusable return is only available after the full job (all operations) is completed.",
        });
      }

      const { reusable } = req.body || {};
      const actorUserId = (req as any).user?.id || (req as any).userId || null;
      const result = await submitComponentCondition(
        materialJobId,
        { reusable, assignmentId },
        actorUserId
      );
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      console.error("[MachinistPortal] submitReusableComponentCondition error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to record reusable" });
    }
  },

  async returnAllReusableEligible(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.id);
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "job.item"],
      });
      if (!assignment?.job?.id) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const materialJobId =
        (await resolveMaterialJobIdForAssignment(assignment)) || assignment.job.id;
      const prodJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
        where: { id: materialJobId },
        select: ["id", "status"],
      });
      if (String(prodJob?.status || "").toLowerCase() !== "completed") {
        return res.status(400).json({
          ok: false,
          message: "Reusable return is only available after the full job (all operations) is completed.",
        });
      }

      const { returnAllRemainingReusableEligible } = require("../services/jobComponentConditionService");
      const actorUserId = (req as any).user?.id || (req as any).userId || null;
      const result = await returnAllRemainingReusableEligible(materialJobId, actorUserId);
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      console.error("[MachinistPortal] returnAllReusableEligible error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to return items" });
    }
  },

  /**
   * Public live shop-floor feed for the terminal login screen (no auth).
   * Returns machines + processes with live status derived from schedule assignments.
   */
  async getShopFloor(_req: Request, res: Response) {
    try {
      const machineRepo = AppDataSource.getRepository(Machine);
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

      const resources = await machineRepo
        .createQueryBuilder("m")
        .where("m.category IN (:...cats)", { cats: ["machine", "process"] })
        .andWhere("(m.status IS NULL OR LOWER(m.status) != :retired)", { retired: "retired" })
        .andWhere("(m.is_active IS NULL OR m.is_active = 1)")
        .orderBy("m.name", "ASC")
        .getMany();

      const resourceIds = resources.map((m) => m.id);
      if (resourceIds.length === 0) {
        return res.json({ ok: true, machines: [], processes: [], updatedAt: new Date().toISOString() });
      }

      const activeStatuses = ["running", "paused", "setup_pending", "setup_ready", "scheduled", "pending"];
      const assignments = await assignmentRepo
        .createQueryBuilder("a")
        .leftJoinAndSelect("a.job", "job")
        .leftJoinAndSelect("job.item", "item")
        .leftJoinAndSelect("a.machine", "machine")
        .where("a.machine_id IN (:...ids)", { ids: resourceIds })
        .andWhere("a.scheduling_status IN (:...statuses)", { statuses: activeStatuses })
        .orderBy("a.id", "DESC")
        .getMany();

      const byMachine = new Map<number, JobScheduleAssignment[]>();
      for (const a of assignments) {
        const mid = a.machine?.id ?? (a as any).machineId;
        if (!mid) continue;
        const list = byMachine.get(mid) || [];
        list.push(a);
        byMachine.set(mid, list);
      }

      const responsibleIds = [
        ...new Set(
          assignments
            .map((a) => a.responsibleUserId)
            .filter((id): id is number => typeof id === "number" && id > 0)
        ),
      ];
      const userMap = new Map<number, { fullName: string }>();
      if (responsibleIds.length > 0) {
        const users = await AppDataSource.getRepository(User).find({
          where: { id: In(responsibleIds) },
          select: ["id", "fullName"],
        });
        for (const u of users) userMap.set(u.id, { fullName: u.fullName });
      }

      const now = Date.now();

      const { findMachineSetupActivity } = await import("../services/machinistQueueAccessService");

      const cards = await Promise.all(
        resources.map(async (m) => {
          const list = byMachine.get(m.id) || [];
          const machineActivity = findMachineSetupActivity(list);
          const activityNote = (() => {
            if (!machineActivity) return null;
            if (machineActivity.machine_busy) {
              const who = machineActivity.active_operator_name || "Operator";
              if (machineActivity.run_timer_running) return `${who} running ${machineActivity.job_label}`;
              if (machineActivity.setup_timer_running) return `${who} on setup — ${machineActivity.job_label}`;
              return `In progress: ${machineActivity.job_label}`;
            }
            return `Next: ${machineActivity.job_label} · setup not started`;
          })();
          const primary = pickPrimaryShopFloorAssignment(list);
          const { status, statusHint } = resolveShopFloorCardStatus(m, primary);
          const { percent, barPercent } = await buildShopFloorProgress(primary, status);

          const personName =
            primary?.responsibleUserId != null
              ? userMap.get(primary.responsibleUserId)?.fullName || null
              : null;
          const personInitials = personName
            ? personName
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((p) => p[0]!.toUpperCase())
                .join("")
            : null;

          const jobNumber =
            (primary?.job as any)?.job_number ||
            (primary?.job as any)?.jobNumber ||
            (primary?.job as any)?.id ||
            null;
          const itemName = (primary?.job as any)?.item?.name || (primary?.job as any)?.itemName || null;
          const jobText = primary
            ? `Job ${jobNumber || primary.id}${itemName ? ` · ${itemName}` : ""}`
            : null;

          let footerKind: "timer" | "text" = "text";
          let timerBaseSeconds = 0;
          let footerText = "Idle";
          let footerAccent = false;

          if (status === "running" || (status === "waiting" && statusHint !== "paused")) {
            const start =
              primary?.actualOperationStartTime ||
              primary?.actualStartTime ||
              primary?.startedAt ||
              primary?.actualSetupStartTime;
            if (start) {
              footerKind = "timer";
              timerBaseSeconds = Math.max(0, Math.floor((now - new Date(start).getTime()) / 1000));
            } else {
              footerText = status === "waiting" ? "Waiting" : "Running";
            }
          } else if (status === "waiting" && statusHint === "paused") {
            const start =
              primary?.actualOperationStartTime ||
              primary?.actualStartTime ||
              primary?.startedAt ||
              primary?.actualSetupStartTime;
            if (start) {
              footerKind = "timer";
              timerBaseSeconds = Math.max(0, Math.floor((now - new Date(start).getTime()) / 1000));
            } else {
              footerText = "Paused";
            }
          } else if (status === "pending") {
            footerText = statusHint === "setup" ? "Setup pending" : "Queued";
          } else if (status === "down") {
            footerText = "Down";
            footerAccent = true;
          }

          return {
            id: m.id,
            name: m.name,
            subtitle: m.machineType || (m.category === "process" ? "Process" : "Machine"),
            category: m.category,
            status,
            statusHint,
            imageUrl: resolveMachineDisplayImage({
              name: m.name,
              category: m.category,
              imageUrl: m.imageUrl,
              galleryImages: m.galleryImages,
            }),
            jobText,
            percent,
            note: activityNote,
            machine_setup_activity: machineActivity,
            barPercent,
            personName,
            personInitials,
            footerKind,
            timerBaseSeconds,
            footerText,
            footerAccent,
            activeAssignmentId:
              (await import("../services/terminalOpenAssignment")).resolveTerminalOpenAssignmentId(
                m.id
              ) ?? primary?.id ?? null,
          };
        })
      );

      return res.json({
        ok: true,
        machines: sortShopFloorCards(cards.filter((c) => c.category === "machine")),
        processes: sortShopFloorCards(cards.filter((c) => c.category === "process")),
        updatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      console.error("[MachinistPortal] getShopFloor error", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to load shop floor" });
    }
  },
};
