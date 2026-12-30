import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { UserMachine } from "../entity/UserMachine";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { sendMailSafe } from "../config/mailer";
import { scheduleDirectorSummary } from "../services/directorSummary.service";
import { JobComponentAvailabilityService } from "../services/jobComponentAvailabilityService";
import { BOMExplosionService } from "../services/bomExplosionService";
import { ItemInventory } from "../entity/ItemInventory";
import { Routing } from "../entity/Routing";
import { RoutingService } from "../services/routingService";
import { Item } from "../entity/Item";
import { catalogPreviewForItemId, loadCatalogPreviewMap, parseAttachmentsField } from "../utils/catalogCoverPreview";
import { BOM } from "../entity/BOM";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { JobSnapshotService } from "../services/jobSnapshotService";
import { Like, In, IsNull, Brackets } from "typeorm";
import { InventoryService } from "../services/InventoryService";
import {
  assertWarehouseMaterialAllocationAllowed,
  ensureVendorSubcontractFinishedGoodsReceived,
  isSubcontractedJob,
  isVendorSubcontractFinishedGoodsReceived,
  warehouseOnHandAllowedForJob,
} from "../services/jobMaterialAllocationPolicy";
import { SubcontractSyncService } from "../services/subcontractSyncService";
import { JobSubcontractService } from "../services/jobSubcontractService";
import { JobStatusSyncService } from "../services/jobStatusSyncService";
import { resolveActorName, logRecordHistory, broadcastDeletionNotification } from "../services/recordHistoryService";
import { submitToolCondition } from "../services/toolConditionService";
import { resolveAssignmentFirstOff } from "../services/assignmentFirstOffResolver";
import {
  isOperationShopFloorStarted,
  resolveOperationDisplayResource,
} from "../shared/operationDisplayResource";
import { pickPrimaryScheduleAssignment } from "../shared/pickPrimaryScheduleAssignment";
import {
  displayStatusForAssignment,
  isSetupAwaitingLabor,
  getActiveOperatorFromNotes,
  getActiveMachineIssueFromNotes,
  getActiveMachineIssuesFromNotes,
  getMachineIssueHistoryFromNotes,
  getActiveToolBreakageBlock,
  getActiveToolBreakageAlert,
  getToolBreakageHistoryFromNotes,
  getLatestCommentFromNotes,
  getTimeSessionsFromNotes,
  originalStatusLabel,
} from "../services/schedulingAssignmentMeta";
import { TaskTimerService } from "../services/taskTimerService";
import { ItemTag } from "../entity/ItemTag";
import { foRunPieceRuleApiFields, isProcessWorkcenter } from "../services/operationTimePlan";
import { resolveSubcontractVendor } from "../utils/resolveSubcontractVendor";
import {
  healSubcontractJobIfNeeded,
  healSubcontractJobsForSalesOrder,
  resolveEffectiveJobSourceType,
} from "../services/healSubcontractJobService";
import { QuotationItem } from "../entity/QuotationItem";
import { buildJobTravelerData } from "../services/jobTravelerService";
import { generateJobTravelerPdf } from "../utils/jobTravelerPdfGenerator";
import { loadFinalReportPdfBuffersInOrder } from "../services/dimensionalInspection/dimensionalFinalReportsService";
import {
  mergeTravelerWithReportPdfs,
  parseAppendVersionIds,
} from "../services/jobTravelerPdfMerge";
import { deriveJobSourceType, cleanFreeIssuePendingFromJobNotes } from "../types/jobSourceType";
import { forceCompleteJobWithSkippedOperations } from "../services/forceCompleteJobService";
import { resolveJobCatalogItemId } from "../utils/resolveJobCatalogItemId";
import { assignResponsibleForNewAssignments } from "../services/workflow/leaveJobRerouteService";
import { assertFreeIssueJobProgressReady } from "../services/freeIssueMaterialService";
import {
  buildWorkflowTeamSummary,
  getSetupCompletedByUserId,
} from "../services/workflow/assignmentWorkflowAccess";
import {
  autoAssignOperationsToMatchingMachines,
  checkAndAutoScheduleIfFullyAllocated,
} from "../services/jobSchedulingAutoAssignService";
import { computeSubcontractUiState } from "../services/routingSequenceCompletion";
import { healSubcontractDraftPoQuantityForJob, healSubcontractJobProducedAfterVendorReceipt, isSubcontractPo } from "../services/healSubcontractDraftPoQuantity";

type JobAction = "created" | "updated" | "deleted" | "completed" | "cancelled";
async function broadcastJobNotification(
  job: any,
  action: JobAction,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    // Admin/director only — machinists should not get CRUD broadcast noise.
    const users = await userRepo.find({
      where: { role: In(["admin", "director"]) },
      select: ["id", "fullName"],
    });
    if (!users.length) return;
    let actorName = "Someone";
    if (actorId) {
      const actor =
        users.find((u) => u.id === actorId) ||
        (await userRepo.findOne({ where: { id: actorId }, select: ["id", "fullName"] }));
      actorName = actor?.fullName || "Someone";
    }
    const identifier = `Job #${job.id}`;
    let message = "";
    switch (action) {
      case "created":
        message = `🔔 New job created by ${actorName}: ${identifier}`;
        break;
      case "updated":
        message = `🔔 Job updated by ${actorName}: ${identifier}`;
        break;
      case "completed":
        message = `🔔 Job completed by ${actorName}: ${identifier}`;
        break;
      case "cancelled":
        message = `🔔 Job cancelled by ${actorName}: ${identifier}`;
        break;
      case "deleted":
        message = `🔔 Job deleted by ${actorName}: ${identifier}`;
        break;
    }
    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "job",
        icon: "🔔",
        meta: { jobId: job.id, action },
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("Job notification error:", err);
  }
}

// Labor rate per minute (configurable, default £0.50/minute = £30/hour)
const LABOR_RATE_PER_MINUTE = 0.50;

const calculateFinancials = async (
  job: SalesOrderItemJob,
  itemPrice: number,
  itemQty: number,
  componentBreakdown?: Array<{ componentItemId: number; componentPrice?: number; requiredQuantity: number }>,
  operationJobs?: Array<{ setup_time_minutes?: number; runtime_minutes?: number; first_off_required?: boolean; first_off_cost?: number }>
) => {
  const revenueEstimated = itemPrice * itemQty;

  // Calculate Material Cost from BOM components (0 if no BOM)
  let materialCostEst = 0;
  if (componentBreakdown && componentBreakdown.length > 0) {
    materialCostEst = componentBreakdown.reduce((sum, comp) => {
      const componentPrice = Number(comp.componentPrice || 0);
      const componentCost = componentPrice * comp.requiredQuantity;
      return sum + componentCost;
    }, 0);
  }

  // Calculate Labor Cost from operations (including first-off inspection cost)
  let laborCostEst = 0;
  if (operationJobs && operationJobs.length > 0) {
    laborCostEst = operationJobs.reduce((sum, op) => {
      const setupTime = Number(op.setup_time_minutes || 0);
      const runtime = Number(op.runtime_minutes || 0);
      const foReq = Boolean(op.first_off_required || (op as any).firstOffRequired);
      const foCost = Number(op.first_off_cost || (op as any).firstOffCost || 0);
      const operationCost = (setupTime + runtime) * LABOR_RATE_PER_MINUTE + (foReq ? foCost : 0);
      return sum + operationCost;
    }, 0);
  }

  const totalCostEst = materialCostEst + laborCostEst;
  const marginEst = revenueEstimated - totalCostEst;

  const materialCostActual = Number(job.material_cost_actual || 0);
  const laborCostActual = Number(job.labor_cost_actual || 0);

  const totalCostActual = materialCostActual + laborCostActual;
  const revenueActual = revenueEstimated;
  const marginActual = revenueActual - totalCostActual;

  return {
    revenue: revenueActual.toFixed(2),
    materialCostActual: materialCostActual.toFixed(2),
    laborCostActual: laborCostActual.toFixed(2),
    totalCost: totalCostActual.toFixed(2),
    margin: marginActual.toFixed(2),

    materialCostEstimated: materialCostEst.toFixed(2),
    laborCostEstimated: laborCostEst.toFixed(2),
    totalCostEstimated: totalCostEst.toFixed(2),
    marginEstimated: marginEst.toFixed(2),
  };
};

// Helper functions to extract operation information from job notes
function extractOperationName(jobNotes: string | null): string {
  if (!jobNotes) return "Unknown Operation";
  const match = jobNotes.match(/Operation:\s*(.+?)\s*\(/);
  return match ? match[1].trim() : "Unknown Operation";
}

function extractSequence(jobNotes: string | null): number {
  if (!jobNotes) return 0;
  const match = jobNotes.match(/Sequence:\s*(\d+)/);
  return match ? parseInt(match[1]) : 0;
}

// 24-hour operation: all machines run 24 hours per day
const MINUTES_PER_WORK_DAY = 24 * 60; // 1440 minutes

function isOperationCompleted(status: string | null | undefined): boolean {
  const normalized = (status || "").toLowerCase().trim();
  return ["completed", "done", "closed", "fulfilled"].includes(normalized);
}

function deriveExportJobType(job: SalesOrderItemJob): "Standard" | "Fully Subcontracted" | "Partially Subcontracted" {
  if (job.is_fully_subcontracted) return "Fully Subcontracted";
  if (job.item?.is_subcontracted) return "Partially Subcontracted";
  return "Standard";
}

function deriveExportJobStatus(
  completedOperations: number,
  totalOperations: number,
  completedUnits: number,
  totalUnits: number,
  isFullySubcontracted = false
): "Pending" | "In Progress" | "Completed" {
  const unitsDone = totalUnits > 0 && completedUnits >= totalUnits;

  if (isFullySubcontracted || totalOperations === 0) {
    if (unitsDone) return "Completed";
    if (completedUnits > 0) return "In Progress";
    return "Pending";
  }

  const opsDone = totalOperations > 0 && completedOperations >= totalOperations;
  if (opsDone && unitsDone) return "Completed";
  if (completedOperations > 0 || completedUnits > 0) return "In Progress";
  return "Pending";
}

function resolveTotalUnitsForExport(job: SalesOrderItemJob, itemQty: number): number {
  const orderedQty = Number(job.ordered_qty || 0);
  const lineQty = Number(itemQty || 0);
  if (job.is_fully_subcontracted && orderedQty <= 0 && lineQty > 0) return lineQty;
  return orderedQty || lineQty || 0;
}

function deriveSubcontractOpDisplayStatus(
  linkedPo: { id: number; po_number: string; status: string; receiving_status?: string | null } | null,
  opts?: { completed?: boolean }
): string {
  if (opts?.completed) return "Completed";
  if (!linkedPo) return "Awaiting Subcontract PO";
  const recv = String(linkedPo.receiving_status || linkedPo.status || "").toLowerCase();
  const poRef = linkedPo.po_number?.trim() || `PO #${linkedPo.id}`;
  if (recv.includes("partial")) return "In Progress";
  if (recv.includes("received")) return "Completed";
  return `Waiting on ${poRef}`;
}

function isPoFullyReceived(linkedPo: { status?: string | null; receiving_status?: string | null } | null): boolean {
  if (!linkedPo) return false;
  const recv = String(linkedPo.receiving_status || linkedPo.status || "").toLowerCase();
  return recv.includes("received") && !recv.includes("partial");
}

function isPoPartiallyReceived(linkedPo: { status?: string | null; receiving_status?: string | null } | null): boolean {
  if (!linkedPo) return false;
  const recv = String(linkedPo.receiving_status || linkedPo.status || "").toLowerCase();
  return recv.includes("partial");
}

function computeLinkedPoTotals(po: PurchaseOrder): { items_total: number; total_cost: number } {
  const items = po.items || [];
  const itemsTotal = items.reduce((sum, item) => {
    const line =
      Number(item.subtotal) ||
      Number(item.orderQuantity || 0) * Number(item.unitPrice || 0);
    return sum + line;
  }, 0);
  const discount = parseFloat(String(po.discount || 0));
  const tax = parseFloat(String(po.tax || 0));
  const shippingCost = parseFloat(String(po.shippingCost || 0));
  const total = itemsTotal - discount + tax + shippingCost;
  return { items_total: itemsTotal, total_cost: total };
}

function computeSchedulingDates(
  dueDateStr: string | null,
  totalSetupMinutes: number,
  totalRuntimeMinutes: number
): { earliest_start_date: string | null; latest_completion_date: string | null } {
  if (!dueDateStr || (totalSetupMinutes <= 0 && totalRuntimeMinutes <= 0)) {
    return { earliest_start_date: null, latest_completion_date: dueDateStr };
  }
  const totalMinutes = totalSetupMinutes + totalRuntimeMinutes;
  const dueDate = new Date(dueDateStr);
  dueDate.setHours(23, 59, 59, 999); // End of due date = latest completion

  const lastDayMinutes = totalMinutes % MINUTES_PER_WORK_DAY || (totalMinutes > 0 ? MINUTES_PER_WORK_DAY : 0);
  const fullDays = Math.floor((totalMinutes - lastDayMinutes) / MINUTES_PER_WORK_DAY);
  let earliest: Date;

  if (fullDays === 0) {
    earliest = new Date(dueDate.getTime() - lastDayMinutes * 60 * 1000);
  } else {
    earliest = new Date(dueDateStr);
    earliest.setDate(earliest.getDate() - fullDays);
    earliest.setHours(0, 0, 0, 0); // Start of day for 24-hour operation
  }

  return {
    earliest_start_date: earliest.toISOString().slice(0, 10),
    latest_completion_date: dueDateStr,
  };
}

export const jobController = {
  async listAll(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(SalesOrderItemJob);
      const jobTypeFilter = req.query.job_type as string | undefined; // Support filtering by job_type
      const filterOperations = req.query.filter === "operations"; // Special filter for operations only
      const filterProductionOnly = req.query.filter === "production"; // Filter for Production jobs only (exclude operations)
      const originFilter = String(req.query.origin || "").toLowerCase().trim();

      // If filtering for operations only, get operations whose parent Production job has:
      // resources_allocated=true, status=Active (job is started)
      if (filterOperations) {
        try {
          const operationJobs = await repo
            .createQueryBuilder("job")
            .leftJoinAndSelect("job.item", "item")
            .leftJoinAndSelect("item.salesOrder", "order")
            .leftJoinAndSelect("order.quotation", "quotation")
            .where("job.job_type = :jobType", { jobType: "Scheduling" })
            .andWhere("job.job_notes LIKE :pattern", { pattern: "%Operation:%" })
            .orderBy("job.created_at", "DESC")
            .getMany();

          const operationItemIds = [
            ...new Set(
              operationJobs
                .map((opJob) => opJob.item?.id)
                .filter((id): id is number => typeof id === "number" && id > 0)
            ),
          ];
          const productionJobByItemId = new Map<number, SalesOrderItemJob>();
          let productionJobPreloadOk = operationItemIds.length === 0;
          if (operationItemIds.length > 0) {
            const productionJobs = await repo.find({
              where: { item: { id: In(operationItemIds) }, job_type: "Production" },
              relations: ["item"],
              order: { created_at: "ASC" },
            });
            productionJobPreloadOk = productionJobs.every((productionJob) => !!productionJob.item?.id);
            if (productionJobPreloadOk) {
              for (const productionJob of productionJobs) {
                const itemId = productionJob.item.id;
                if (productionJobByItemId.has(itemId)) continue;
                productionJobByItemId.set(itemId, productionJob);
              }
            }
          }

          const payloadPromises = operationJobs.map(async (opJob) => {
            // Earliest Production job for this SalesOrderItem (same as findOne ordered by created_at ASC)
            const productionJob = productionJobPreloadOk && opJob.item?.id
              ? productionJobByItemId.get(opJob.item.id) || null
              : await repo.findOne({
                  where: {
                    item: { id: opJob.item?.id ?? -1 }, // change89: stock job ka item null ho sakta hai
                    job_type: "Production",
                  },
                  order: { created_at: "ASC" },
                });

            const qty = Number(opJob.item?.quantity || 0);
            const price = Number(opJob.item?.price || 0);
            const itemCost = 0; // Operations don't have direct cost

            return {
              id: opJob.id,
              status: opJob.status,
              due_date: opJob.due_date,
              ordered_qty: opJob.ordered_qty,
              produced_qty: opJob.produced_qty,
              shipped_qty: opJob.shipped_qty,
              job_notes: opJob.job_notes,
              created_at: opJob.created_at,
              updated_at: opJob.updated_at,
              job_type: "Scheduling",
              scheduling_priority: opJob.scheduling_priority ?? 0,
              resources_allocated: false,
              allocation_date: null,
              all_components_in_stock: false,
              components_available: false,
              operation_jobs_count: 0,
              operation_jobs: [],
              operation_name: extractOperationName(opJob.job_notes),
              sequence: extractSequence(opJob.job_notes),
              operation_sequence: extractSequence(opJob.job_notes),
              parent_job_id: productionJob?.id || null,
              item_id: opJob.item?.id || null,
              item_title: extractOperationName(opJob.job_notes) || opJob.item?.itemTitle || "Operation",
              item_subtitle: opJob.item?.itemSubtitle || null,
              item_price: price,
              item_quantity: qty,
              item_cost: itemCost,
              customer_name:
                opJob.item?.salesOrder?.customer_name ||
                opJob.item?.salesOrder?.customer?.customerName ||
                null,
              customer_profile_picture: opJob.item?.salesOrder?.customer?.profilePicture || null,
              sales_order_id: opJob.item?.salesOrder?.id || null,
              sales_order_number: opJob.item?.salesOrder?.sales_order_number || null,
              is_blank_so: !!opJob.item?.salesOrder?.is_blank_so,
              item_tags: [], // Operations don't typically show tags in the same way, but keeping it for consistency if needed later
            };
          });

          const payload = await Promise.all(payloadPromises);
          return res.json({ ok: true, jobs: payload });
        } catch (err: any) {
          console.error("[Jobs] Error fetching operations:", err);
          return res.status(500).json({ ok: false, message: err.message });
        }
      }

      // Get all jobs (no longer filtering out Production jobs)
      let jobs;
      try {
        const queryBuilder = repo
          .createQueryBuilder("job")
          .leftJoinAndSelect("job.item", "item")
          .leftJoinAndSelect("item.salesOrder", "order")
          .leftJoinAndSelect("order.quotation", "quotation");

        // "All jobs" list: exclude routing operation rows
        if (!filterOperations) {
          queryBuilder.andWhere(
            new Brackets((qb) => {
              qb.where("job.job_type != :schedOnly", { schedOnly: "Scheduling" }).orWhere(
                "(job.job_notes IS NULL OR job.job_notes NOT LIKE :opLike)",
                { opLike: "%Operation:%" }
              );
            })
          );
        }

        const search = req.query.search as string | undefined;
        if (search) {
          const cleanSearch = search.trim().replace(/^#/g, "");
          const searchNum = Number(cleanSearch);
          if (!isNaN(searchNum) && searchNum > 0) {
            const assign = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
              where: { id: searchNum },
              relations: ["job"],
            });
            if (assign && assign.job?.id) {
              queryBuilder.andWhere("(job.id = :searchNum OR job.id = :assignJobId)", {
                searchNum,
                assignJobId: assign.job.id,
              });
            } else {
              queryBuilder.andWhere("job.id = :searchNum", { searchNum });
            }
          } else {
            queryBuilder.andWhere(
              "(order.customer_name LIKE :search OR order.sales_order_number LIKE :search OR item.itemTitle LIKE :search OR item.itemSubtitle LIKE :search OR job.job_number LIKE :search)",
              { search: `%${search}%` }
            );
          }
        }

        // Apply job_type filter if provided
        if (jobTypeFilter && (jobTypeFilter === "Production" || jobTypeFilter === "Scheduling")) {
          queryBuilder.andWhere("job.job_type = :jobType", { jobType: jobTypeFilter });
        }

        // Filter for Production jobs only (exclude operation jobs)
        if (filterProductionOnly) {
          queryBuilder.andWhere("job.job_type = :prodType", { prodType: "Production" });
        }

        if (originFilter === "stock") {
          queryBuilder.andWhere("job.job_origin = :jobOriginStock", { jobOriginStock: "stock" });
        } else if (originFilter === "sales_order") {
          queryBuilder.andWhere(
            new Brackets((qb) => {
              qb.where("job.job_origin IS NULL").orWhere("job.job_origin = :jobOriginSo", {
                jobOriginSo: "sales_order",
              });
            })
          );
        }

        queryBuilder.orderBy("job.created_at", "DESC");
        jobs = await queryBuilder.getMany();

        // If filtering for Production only, exclude operation jobs (Scheduling jobs with "Operation:" in notes)
        if (filterProductionOnly) {
          jobs = jobs.filter(job =>
            !(job.job_type === "Scheduling" && job.job_notes?.includes("Operation:"))
          );
        }
      } catch (err: any) {
        // If job_type column doesn't exist, fall back to showing all jobs
        console.warn("[Jobs] job_type column may not exist, showing all jobs:", err.message);
        jobs = await repo
          .createQueryBuilder("job")
          .leftJoinAndSelect("job.item", "item")
          .leftJoinAndSelect("item.salesOrder", "order")
          .leftJoinAndSelect("order.quotation", "quotation")
          .orderBy("job.created_at", "DESC")
          .getMany();
      }

      // Pre-fetch tags for all items to avoid N+1 queries
      const catalogItemIds = Array.from(
        new Set(
          jobs
            .map((j) => j.catalogItemId || j.item?.itemId)
            .filter((id): id is number => typeof id === "number" && id > 0)
        )
      ) as number[];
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

      const catalogPreviewMap = await loadCatalogPreviewMap(catalogItemIds);

      const jobIds = jobs.map((j) => j.id);
      const purchaseOrdersByJobId = new Map<number, string[]>();
      const assignmentsByJobId = new Map<number, number[]>();
      if (jobIds.length > 0) {
        const linkedPos = await AppDataSource.getRepository(PurchaseOrder).find({
          where: { salesOrderItemJobId: In(jobIds) },
          select: ["poNumber", "salesOrderItemJobId"],
          order: { createdDate: "DESC" },
        });
        linkedPos.forEach((po) => {
          if (!po.salesOrderItemJobId) return;
          const list = purchaseOrdersByJobId.get(po.salesOrderItemJobId) || [];
          if (po.poNumber) list.push(po.poNumber);
          purchaseOrdersByJobId.set(po.salesOrderItemJobId, list);
        });

        const scheduleAssignments = await AppDataSource.getRepository(JobScheduleAssignment).find({
          where: { job: { id: In(jobIds) } },
          relations: ["job"],
        });
        scheduleAssignments.forEach((sa) => {
          const jId = sa.job?.id;
          if (!jId) return;
          const list = assignmentsByJobId.get(jId) || [];
          list.push(sa.id);
          assignmentsByJobId.set(jId, list);
        });
      }

      // Manual pricing = quotation line has a supporting document (not true subcontract).
      const quotationItemIds = [
        ...new Set(
          jobs
            .map((j) => Number((j.item as any)?.quotation_item_id || 0))
            .filter((id) => id > 0)
        ),
      ];
      const manualDocByQuotationItemId = new Map<number, boolean>();
      if (quotationItemIds.length > 0) {
        const qItems = await AppDataSource.getRepository(QuotationItem).find({
          where: { id: In(quotationItemIds) },
          select: ["id", "subcontract_document"],
        });
        qItems.forEach((qi) => {
          manualDocByQuotationItemId.set(qi.id, !!qi.subcontract_document);
        });
      }

      const siblingItemIds = [
        ...new Set(
          jobs
            .filter(
              (job) =>
                job.item?.id &&
                (job.job_type === "Production" ||
                  (job.job_type === "Scheduling" && job.job_notes?.includes("Operation:")))
            )
            .map((job) => job.item.id)
        ),
      ];
      let jobsBySalesOrderItemId: Map<number, SalesOrderItemJob[]> | null = null;
      if (siblingItemIds.length > 0) {
        try {
          const siblingJobs = await repo.find({
            where: { item: { id: In(siblingItemIds) } },
            relations: ["item"],
            order: { created_at: "ASC" },
          });
          if (siblingJobs.every((sibling) => !!sibling.item?.id)) {
            jobsBySalesOrderItemId = new Map();
            for (const sibling of siblingJobs) {
              const itemId = sibling.item.id;
              const list = jobsBySalesOrderItemId.get(itemId) || [];
              list.push(sibling);
              jobsBySalesOrderItemId.set(itemId, list);
            }
          }
        } catch (err) {
          console.warn("[Jobs] Failed to preload jobs by sales order item:", err);
          jobsBySalesOrderItemId = null;
        }
      }

      // Check availability for each job (async, but we'll do it in parallel)
      const payloadPromises = jobs.map(async (job) => {
        const qty = Number(job.item?.quantity || 0);
        const price = Number(job.item?.price || 0);
        const itemCost = qty * price;

        // Check component availability if job item is linked to catalog
        let allComponentsInStock = false;
        let componentsAvailable = false;

        if (job.item?.itemId) {
          try {
            const availability = await JobComponentAvailabilityService.checkComponentAvailability(job.id);
            allComponentsInStock = availability.allComponentsAvailable;
            componentsAvailable = availability.components.length > 0;
          } catch (err) {
            console.warn(`[Jobs] Failed to check availability for job ${job.id}:`, err);
          }
        }

        // NEW: Get operation jobs count for Production jobs
        // Fixed: Link operations by SalesOrderItem, not by date (handles converted jobs)
        let operationJobsCount = 0;
        let operationJobs: any[] = [];
        let parentJobId: number | null = null;

        if (job.job_type === "Production" && job.item?.id) {
          try {
            // Get all jobs for the same SalesOrderItem
            const allJobsForItem = jobsBySalesOrderItemId
              ? jobsBySalesOrderItemId.get(job.item.id) || []
              : await repo.find({
                  where: { item: { id: job.item.id } },
                  order: { created_at: "ASC" },
                });

            // Find the Production job (could be this one or another one for the same item)
            const productionJob = allJobsForItem.find(j => j.job_type === "Production");

            // Operations are Scheduling jobs with "Operation:" in notes for the same SalesOrderItem
            operationJobs = allJobsForItem
              .filter((op) =>
                op.id !== job.id &&
                op.job_type === "Scheduling" &&
                op.job_notes?.includes("Operation:")
              );
            operationJobsCount = operationJobs.length;
          } catch (err) {
            console.warn(`[Jobs] Failed to get operation jobs for job ${job.id}:`, err);
          }
        } else if (job.job_type === "Scheduling" && job.job_notes?.includes("Operation:") && job.item?.id) {
          // This is an operation job - find its parent Production Job
          try {
            const allJobsForItem = jobsBySalesOrderItemId
              ? jobsBySalesOrderItemId.get(job.item.id) || []
              : await repo.find({
                  where: { item: { id: job.item.id } },
                  order: { created_at: "ASC" },
                });
            const productionJob = allJobsForItem.find(j => j.job_type === "Production");
            parentJobId = productionJob?.id || null;
          } catch (err) {
            console.warn(`[Jobs] Failed to find parent job for operation job ${job.id}:`, err);
          }
        }

        // Determine if this is an operation job
        const isOperationJob = job.job_type === "Scheduling" && job.job_notes?.includes("Operation:");

        const completedOperations = operationJobs.filter((op) => isOperationCompleted(op.status)).length;
        const totalOperations = operationJobsCount;
        const totalUnits = resolveTotalUnitsForExport(job, qty);
        const completedUnits = Number(job.produced_qty || 0);
        const exportJobType = deriveExportJobType(job);
        const exportJobStatus = deriveExportJobStatus(
          completedOperations,
          totalOperations,
          completedUnits,
          totalUnits,
          !!job.is_fully_subcontracted
        );
        const linkedPoNumbers = purchaseOrdersByJobId.get(job.id) || [];

        const lineCatalogId = job.catalogItemId || job.item?.itemId || null;
        const catalogLinePreview = catalogPreviewForItemId(lineCatalogId, catalogPreviewMap);
        const stockJob = job.jobOrigin === "stock";

        const response: any = {
          id: job.id,
          job_number: job.job_number,
          job_origin: job.jobOrigin || "sales_order",
          is_stock_job: stockJob,
          assignment_ids: assignmentsByJobId.get(job.id) || [],
          status: job.status,
          due_date: job.due_date,
          ordered_qty: job.ordered_qty,
          produced_qty: job.produced_qty,
          shipped_qty: job.shipped_qty,
          job_notes: job.job_notes,
          created_at: job.created_at,
          updated_at: job.updated_at,
          job_type: job.job_type || "Scheduling",
          is_fully_subcontracted: !!job.is_fully_subcontracted,
          is_item_subcontracted: !!job.item?.is_subcontracted,
          item_has_manual_document: manualDocByQuotationItemId.get(
            Number((job.item as any)?.quotation_item_id || 0)
          ) || false,
          pricing_mode:
            (job.item as any)?.pricing_mode ||
            (job.item?.is_subcontracted ? "subcon" : null),
          fully_subcontracted_at: job.fully_subcontracted_at || null,
          scheduling_priority: job.scheduling_priority ?? 0,
          resources_allocated: job.resourcesAllocated || false,
          sourceType: job.sourceType || null,
          subcontractMaterialProvided: job.subcontractMaterialProvided ?? null,
          freeIssueExpectedDate: job.freeIssueExpectedDate || null,
          freeIssueReceivedDate: job.freeIssueReceivedDate || null,
          item_free_issue: !!job.item?.free_issue,
          fulfillment_mode: (job.item as any)?.fulfillment_mode ?? (job.item as any)?.fulfillmentMode ?? null,
          reserve_qty: Number((job.item as any)?.reserve_qty ?? 0),
          allocation_date: job.allocationDate || null,
          all_components_in_stock: allComponentsInStock,
          components_available: componentsAvailable,
          operation_jobs_count: operationJobsCount,
          total_operations: totalOperations,
          completed_operations: completedOperations,
          pending_operations: Math.max(0, totalOperations - completedOperations),
          total_units: totalUnits,
          completed_units: completedUnits,
          export_job_type: exportJobType,
          export_job_status: exportJobStatus,
          quotation_type: job.item?.salesOrder?.quotation?.quotation_type || null,
          operation_jobs: operationJobs.map((op) => ({
            id: op.id,
            operation_name: extractOperationName(op.job_notes),
            sequence: extractSequence(op.job_notes),
            status: op.status,
            due_date: op.due_date,
          })),
          item_id: job.item?.id || null,
          item_title:
            job.item?.itemTitle ||
            (catalogLinePreview.item as any)?.itemName ||
            (catalogLinePreview.item as any)?.name ||
            null,
          item_subtitle:
            job.item?.itemSubtitle ||
            (catalogLinePreview.item as any)?.itemSubtitle ||
            null,
          item_code:
            job.item?.itemTitle ||
            (catalogLinePreview.item as any)?.itemName ||
            null,
          item_description: job.item?.itemSubtitle || null,
          item_price: price,
          item_quantity: qty,
          item_cost: itemCost,
          revenue: itemCost,
          customer_name: stockJob
            ? "Stock job"
            : job.item?.salesOrder?.customer_name ||
              job.item?.salesOrder?.customer?.customerName ||
              null,
          customer_profile_picture: job.item?.salesOrder?.customer?.profilePicture || null,
          customer_po: job.item?.salesOrder?.customer_po || null,
          purchase_order_numbers: linkedPoNumbers,
          purchase_orders: linkedPoNumbers.join(", "),
          sales_order_id: job.item?.salesOrder?.id || null,
          sales_order_number: job.item?.salesOrder?.sales_order_number || null,
          is_blank_so: stockJob || !!job.item?.salesOrder?.is_blank_so,
          production_due_date: job.item?.production_due_date || job.due_date || null,
          so_date_1: job.item?.ordered_date || null,
          so_date_2: job.item?.production_due_date || null,
          so_date_3: job.item?.ship_by_date || null,
          so_date_4: job.item?.delivery_due_date || null,
          item_tags: job.item?.itemId ? (tagsByItem.get(job.item.itemId) || []) : [],
          dismissed_stock_prompt: !!job.dismissed_stock_prompt,
          catalog_item_id: lineCatalogId,
          item_image: catalogLinePreview.itemImage,
          catalog_item: catalogLinePreview.item,
        };

        // Add operation-specific fields if this is an operation job
        if (isOperationJob) {
          response.operation_name = extractOperationName(job.job_notes);
          response.operation_sequence = extractSequence(job.job_notes);
          response.parent_job_id = parentJobId;
          response.is_operation = true; // Flag to identify operation jobs
        } else {
          response.is_operation = false;
        }

        return response;
      });

      const payload = await Promise.all(payloadPromises);

      return res.json({ ok: true, jobs: payload });
    } catch (err: any) {
      console.error("[Jobs] listAll error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getById(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const repo = AppDataSource.getRepository(SalesOrderItemJob);

      let job;
      try {
        // Remove filter that excludes Production jobs - now we support both types
        job = await repo
          .createQueryBuilder("job")
          .leftJoinAndSelect("job.item", "item")
          .leftJoinAndSelect("item.salesOrder", "order")
          .leftJoinAndSelect("order.quotation", "quotation")
          .leftJoinAndSelect("order.customer", "customer")
          .leftJoinAndSelect("job.allocations", "allocations")
          .leftJoinAndSelect("allocations.item", "allocationItem")
          .leftJoinAndSelect("allocations.grnItem", "grnItem")
          .leftJoinAndSelect("grnItem.goodsReceipt", "goodsReceipt")
          .leftJoinAndSelect("grnItem.item", "grnLineItem")
          .leftJoinAndSelect("goodsReceipt.purchaseOrder", "allocationPo")
          .where("job.id = :jobId", { jobId })
          .getOne();
      } catch (err: any) {
        // If job_type column doesn't exist, fall back to simple query
        console.warn("[Jobs] job_type column may not exist:", err.message);
        job = await repo
          .createQueryBuilder("job")
          .leftJoinAndSelect("job.item", "item")
          .leftJoinAndSelect("item.salesOrder", "order")
          .leftJoinAndSelect("order.quotation", "quotation")
          .leftJoinAndSelect("order.customer", "customer")
          .leftJoinAndSelect("job.allocations", "allocations")
          .leftJoinAndSelect("allocations.item", "allocationItem")
          .leftJoinAndSelect("allocations.grnItem", "grnItem")
          .leftJoinAndSelect("grnItem.goodsReceipt", "goodsReceipt")
          .leftJoinAndSelect("grnItem.item", "grnLineItem")
          .leftJoinAndSelect("goodsReceipt.purchaseOrder", "allocationPo")
          .where("job.id = :jobId", { jobId })
          .getOne();
      }

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }

      try {
        if (job.item?.id) {
          const lineJobs = await repo.find({
            where: { item: { id: job.item.id } as any },
            relations: ["item"],
          });
          const parentJob =
            lineJobs.find(
              (j) => j.parentJobId == null && !String(j.job_notes || "").includes("Operation:")
            ) || job;
          await healSubcontractJobIfNeeded(parentJob);
          if (parentJob.id !== job.id) {
            await healSubcontractJobIfNeeded(job);
          }
          const reloaded = await repo
            .createQueryBuilder("job")
            .leftJoinAndSelect("job.item", "item")
            .leftJoinAndSelect("item.salesOrder", "order")
            .leftJoinAndSelect("order.quotation", "quotation")
            .leftJoinAndSelect("order.customer", "customer")
            .leftJoinAndSelect("job.allocations", "allocations")
            .leftJoinAndSelect("allocations.item", "allocationItem")
            .leftJoinAndSelect("allocations.grnItem", "grnItem")
            .leftJoinAndSelect("grnItem.goodsReceipt", "goodsReceipt")
            .leftJoinAndSelect("grnItem.item", "grnLineItem")
            .leftJoinAndSelect("goodsReceipt.purchaseOrder", "allocationPo")
            .where("job.id = :jobId", { jobId })
            .getOne();
          if (reloaded) job = reloaded;
        } else {
          await healSubcontractJobIfNeeded(job);
        }
      } catch (healErr: any) {
        console.warn(`[Jobs] Subcontract heal skipped for job ${jobId}:`, healErr?.message || healErr);
      }

      try {
        const productionJobId =
          job.job_type === "Production"
            ? job.id
            : job.parentJobId || null;
        if (productionJobId) {
          const { JobCompletionService } = require("../services/jobCompletionService");
          await JobCompletionService.updateParentProducedQty(productionJobId);
          if (productionJobId === job.id) {
            const refreshed = await repo.findOne({ where: { id: job.id } });
            if (refreshed) {
              job.produced_qty = refreshed.produced_qty;
              job.status = refreshed.status;
              job.job_notes = refreshed.job_notes;
              job.inventory_reserved_at = refreshed.inventory_reserved_at;
              job.inventory_posted_at = refreshed.inventory_posted_at;
            }
          }
        }
      } catch (producedHealErr: any) {
        console.warn(`[Jobs] Final-operation produced qty heal skipped for job ${jobId}:`, producedHealErr?.message || producedHealErr);
      }

      const isFullySubcontracted =
        resolveEffectiveJobSourceType(job) === "subcontract_full" || !!job.is_fully_subcontracted;

      const vendorResolution =
        job.item && isFullySubcontracted
          ? await resolveSubcontractVendor(job.item, job, { persist: true })
          : null;
      if (vendorResolution?.vendorId) {
        job.vendor_id = vendorResolution.vendorId;
        if (job.item && !job.item.vendor_id) {
          job.item.vendor_id = vendorResolution.vendorId;
        }
      }

      // For fully subcontracted jobs, resolve linked PO vendor name
      let linkedVendorName: string | null = null;
      if (isFullySubcontracted) {
        try {
          const linkedPo = await AppDataSource.getRepository(PurchaseOrder).findOne({
            where: { salesOrderItemJobId: jobId } as any,
            relations: ["vendor"],
          });
          linkedVendorName = linkedPo?.vendor?.vendorName ?? null;
        } catch (err) {
          console.warn("[Jobs] Failed to resolve linked vendor for fully subcontracted job:", err);
        }
      }

      const itemQty = Number(job.item?.quantity || 0);
      const itemPrice = Number(job.item?.price || 0);

      // Get component availability breakdown FIRST
      // Always check component availability - service handles case when item is not linked
      let componentAvailability = null;

      let catalogItemId: number | null = await resolveJobCatalogItemId(job, jobId);

      // If not linked, try to find catalog item by matching itemTitle (SalesOrderItem) with itemName (Item)
      if (!catalogItemId && job.item?.itemTitle) {
        try {
          const itemRepo = AppDataSource.getRepository(Item);
          const cleanTitle = String(job.item.itemTitle).trim();
          let matchingItem = await itemRepo.findOne({
            where: { itemName: cleanTitle },
          });
          if (!matchingItem) {
            matchingItem = await itemRepo
              .createQueryBuilder("item")
              .where("LOWER(TRIM(item.itemName)) = LOWER(TRIM(:title))", { title: cleanTitle })
              .getOne();
          }
          if (!matchingItem) {
            matchingItem = await itemRepo
              .createQueryBuilder("item")
              .where("LOWER(TRIM(item.itemId)) = LOWER(TRIM(:title))", { title: cleanTitle })
              .getOne();
          }
          if (matchingItem) {
            catalogItemId = matchingItem.id;
            console.log(`[Jobs] Job ${jobId} - Found catalog item by title match for BOM: ${catalogItemId} (${matchingItem.itemName})`);
            if (job.item.id && !job.item.itemId) {
              try {
                await AppDataSource.getRepository(SalesOrderItem).update(job.item.id, {
                  itemId: matchingItem.id,
                });
                job.item.itemId = matchingItem.id;
              } catch (persistErr) {
                console.warn(`[Jobs] Failed to persist matched itemId on SalesOrderItem:`, persistErr);
              }
            }
          }
        } catch (err) {
          console.warn(`[Jobs] Failed to find catalog item by title for BOM:`, err);
        }
      }

      // Debug: Log item linking status
      const itemLinked = !!catalogItemId;
      console.log(`[Jobs] Job ${jobId} - Item linked to catalog: ${itemLinked}, itemId: ${catalogItemId || 'null'}, SalesOrderItem ID: ${job.item?.id || 'null'}`);

      // AUTO-CONVERSION: If job is Scheduling but has routing/BOM, convert to Production
      if (!isFullySubcontracted && job.job_type === "Scheduling" && catalogItemId && !job.job_notes?.includes("Operation:")) {
        try {
          const routingRepo = AppDataSource.getRepository(Routing);
          const bomRepo = AppDataSource.getRepository(BOM);

          const routingCount = await routingRepo.count({ where: { itemId: catalogItemId } });
          const bomCount = await bomRepo.count({ where: { parentItemId: catalogItemId } });

          if (routingCount > 0 || bomCount > 0) {
            console.log(`[Jobs] Job ${jobId} - Auto-converting from Scheduling to Production (has routing: ${routingCount}, BOM: ${bomCount})`);
            job.job_type = "Production";
            await repo.save(job);
            console.log(`[Jobs] Job ${jobId} - Successfully converted to Production`);
          }
        } catch (convErr: any) {
          console.warn(`[Jobs] Error during auto-conversion check for job ${jobId}:`, convErr.message);
        }
      }

      // Heal: free-issue material already received but ops never unlocked onto scheduling
      try {
        const freeIssueUnlocked =
          !!job.resourcesAllocated ||
          !!job.freeIssueReceivedDate ||
          (Number(job.item?.received_qty || 0) > 0 && !!job.item?.free_issue);

        if (freeIssueUnlocked && job.job_notes?.toLowerCase().includes("free issue material pending")) {
          const cleaned = cleanFreeIssuePendingFromJobNotes(job.job_notes);
          if (cleaned !== job.job_notes) {
            job.job_notes = cleaned;
            await repo.save(job);
          }
        }

        const isFreeIssueJob =
          job.sourceType === "free_issue" ||
          (!!job.item?.free_issue && !isFullySubcontracted);
        if (
          isFreeIssueJob &&
          freeIssueUnlocked &&
          !isFullySubcontracted &&
          job.job_type === "Production" &&
          catalogItemId &&
          job.item?.id
        ) {
          const childOps = (
            await repo.find({
              where: { item: { id: job.item.id } as any, job_type: "Scheduling" as any },
            })
          ).filter((j) => j.job_notes?.includes("Operation:"));
          let needsHeal =
            childOps.length === 0 ||
            childOps.some((o) =>
              String(o.status || "").toLowerCase().includes("waiting for free issue")
            );
          if (!needsHeal && childOps.length > 0) {
            const { JobScheduleAssignment } = require("../entity/JobScheduleAssignment");
            const assigned = await AppDataSource.getRepository(JobScheduleAssignment).count({
              where: { job: { id: In(childOps.map((o) => o.id)) } as any },
            });
            needsHeal = assigned === 0;
          }
          if (needsHeal) {
            const { unlockFreeIssueJobForScheduling } = require("../services/freeIssueSchedulingUnlock");
            await AppDataSource.transaction(async (manager) => {
              await unlockFreeIssueJobForScheduling(manager, {
                salesOrderItemId: job.item!.id,
                parentJob: job,
                catalogItemId,
                scheduleQty: Math.max(1, Number(job.ordered_qty || job.item?.quantity || 1)),
              });
            });
          }
        }
      } catch (unlockErr: any) {
        console.warn(`[Jobs] Free-issue scheduling heal skipped for job ${jobId}:`, unlockErr?.message || unlockErr);
      }

      const sourceType = resolveEffectiveJobSourceType(job);

      try {
        // Free-issue subcontract still needs BOM for customer material receive.
        const needsBomForFreeIssue =
          !!job.item?.free_issue ||
          !!job.freeIssueExpectedDate ||
          job.subcontractMaterialProvided === true;

        const reserveQtyLine = Number(job.item?.reserve_qty || 0);
        const lineQty = Number(job.item?.quantity || job.ordered_qty || 0);
        const modeUpper = String(job.item?.fulfillment_mode || "").toUpperCase();
        const notesText = String(job.job_notes || "");
        const partialLineStock =
          modeUpper === "PARTIAL_STOCK" ||
          (lineQty > 0 && reserveQtyLine > 0 && reserveQtyLine < lineQty) ||
          /^\d+ units reserved from warehouse\./m.test(notesText);
        const isStockReservedJob =
          !partialLineStock &&
          (sourceType === "reserved" ||
            job.sourceType === "reserved" ||
            modeUpper === "STOCK_RESERVED" ||
            notesText.includes("Job completed — reserved from warehouse") ||
            notesText.includes("Fulfilled using Warehouse Stock"));

        if (isStockReservedJob) {
          componentAvailability = {
            allComponentsAvailable: true,
            components: [],
            jobId,
          };
        } else if (isFullySubcontracted && !needsBomForFreeIssue) {
          componentAvailability = {
            allComponentsAvailable: true,
            components: [],
            jobId,
          };
        } else if (catalogItemId) {
          if (job.item) {
            const originalItemId = job.item.itemId;
            job.item.itemId = catalogItemId;
            try {
              componentAvailability = await JobComponentAvailabilityService.checkComponentAvailability(jobId);
            } finally {
              job.item.itemId = originalItemId;
            }
          } else {
            componentAvailability = await JobComponentAvailabilityService.checkComponentAvailability(jobId);
          }
        } else {
          componentAvailability = await JobComponentAvailabilityService.checkComponentAvailability(jobId);
        }

        if (!(isFullySubcontracted && !needsBomForFreeIssue)) {
          console.log(`[Jobs] Job ${jobId} - Component availability check: ${componentAvailability.components.length} components found, allAvailable: ${componentAvailability.allComponentsAvailable}`);

          if (itemLinked && componentAvailability.components.length === 0) {
            console.warn(`[Jobs] Job ${jobId} - WARNING: Item is linked to catalog (itemId: ${job.item.itemId}) but no BOM components found. Check if BOM exists for this item.`);
          }
        }
      } catch (err) {
        console.error(`[Jobs] Failed to get component availability for job ${jobId}:`, err);
        componentAvailability = {
          allComponentsAvailable: true,
          components: [],
          jobId,
        };
      }

      // Ensure componentAvailability is always set (service returns empty array if item not linked)
      if (!componentAvailability) {
        componentAvailability = {
          allComponentsAvailable: true,
          components: [],
          jobId,
        };
      }

      // Get component breakdown with item prices for cost calculation
      let componentBreakdownWithPrices = componentAvailability?.components || [];
      if (componentBreakdownWithPrices.length === 0 && (catalogItemId || (Array.isArray(job.bomSnapshot) && job.bomSnapshot.length > 0))) {
        try {
          const retryAvailability = await JobComponentAvailabilityService.checkComponentAvailability(jobId);
          if (retryAvailability.components.length > 0) {
            componentAvailability = retryAvailability;
            componentBreakdownWithPrices = retryAvailability.components;
          }
        } catch (bomRetryErr: any) {
          console.warn(`[Jobs] Job ${jobId} component breakdown retry:`, bomRetryErr?.message || bomRetryErr);
        }
      }
      if (componentBreakdownWithPrices.length > 0 && catalogItemId) {
        const itemRepo = AppDataSource.getRepository(Item);
        const bomRepo = AppDataSource.getRepository(BOM);
        const itemVendorRepo = AppDataSource.getRepository(require("../entity/ItemVendor").ItemVendor);

        const bomPriceMap = new Map<number, number>();
        if (Array.isArray(job.bomSnapshot) && job.bomSnapshot.length > 0) {
          for (const b of job.bomSnapshot) {
            if (b.unitPrice != null && Number.isFinite(Number(b.unitPrice))) {
              bomPriceMap.set(b.componentItemId, Number(b.unitPrice));
            }
          }
        } else {
          const bomEntries = await bomRepo.find({ where: { parentItemId: catalogItemId } });
          for (const b of bomEntries) {
            if (b.unitPrice != null && Number(b.unitPrice) > 0) {
              bomPriceMap.set(b.componentItemId, Number(b.unitPrice));
            }
          }
        }

        const compIds = componentBreakdownWithPrices.map(c => c.componentItemId);
        const primaryVendors = await itemVendorRepo.find({ where: { itemId: In(compIds), isPrimary: true } });
        const vendorPriceMap = new Map<number, number>();
        for (const pv of primaryVendors) {
          if (pv.unitPrice != null && Number(pv.unitPrice) > 0) {
            vendorPriceMap.set(pv.itemId, Number(pv.unitPrice));
          }
        }

        const priceFallbackIds = [
          ...new Set(
            componentBreakdownWithPrices
              .filter((comp) => {
                const bomPrice = bomPriceMap.get(comp.componentItemId);
                const vendorPrice = vendorPriceMap.get(comp.componentItemId);
                const hasBom = bomPrice != null && bomPrice > 0;
                const hasVendor = vendorPrice != null && vendorPrice > 0;
                return !hasBom && !hasVendor && !comp.componentPrice;
              })
              .map((comp) => comp.componentItemId)
              .filter((id) => typeof id === "number" && id > 0)
          ),
        ];
        const priceFallbackItems =
          priceFallbackIds.length > 0
            ? await itemRepo.find({ where: { id: In(priceFallbackIds) } })
            : [];
        const priceFallbackById = new Map(priceFallbackItems.map((item) => [item.id, item]));

        for (const comp of componentBreakdownWithPrices) {
          const bomPrice = bomPriceMap.get(comp.componentItemId);
          const vendorPrice = vendorPriceMap.get(comp.componentItemId);
          if (bomPrice != null && bomPrice > 0) {
            comp.componentPrice = bomPrice;
          } else if (vendorPrice != null && vendorPrice > 0) {
            comp.componentPrice = vendorPrice;
          } else if (!comp.componentPrice) {
            const componentItem = priceFallbackById.get(comp.componentItemId);
            if (componentItem) {
              comp.componentPrice = Number(componentItem.default_unit_price ?? componentItem.perUnitPrice ?? 0);
            }
          }
        }
      }

      // On Hand, Required to Produce, Total Order (for Production jobs with catalog item)
      // Total Order = Sales Order item quantity (client's full order). Required = totalOrder - reservedQty.
      let onHand = 0;
      let qtyReserved = 0;
      let qtyAvailable = 0;
      let catalogItemImage: string | null = null;
      let catalogItemPreview: ReturnType<typeof catalogPreviewForItemId> | null = null;
      const totalOrder = Number(job.item?.quantity ?? job.ordered_qty ?? 0);
      const reserveQty = Number(job.item?.reserve_qty || 0);
      let requiredToProduce = Math.max(0, totalOrder - reserveQty);

      const reservedQtyForJob =
        sourceType === "reserved"
          ? totalOrder || reserveQty
          : sourceType === "reserved_partial"
            ? reserveQty
            : sourceType === "subcontract_full" && reserveQty > 0
              ? reserveQty
              : sourceType === "subcontract_full" && job.inventory_reserved_at
                ? Number(job.produced_qty || totalOrder || 0)
                : 0;

      if (catalogItemId) {
        try {
          const invRepo = AppDataSource.getRepository(ItemInventory);
          const inventory = await invRepo.findOne({ where: { itemId: catalogItemId, locationId: IsNull() } });
          onHand = inventory?.quantityOnHand ?? 0;
          qtyReserved = inventory?.quantityReserved ?? 0;
          qtyAvailable = inventory?.quantityAvailable ?? 0;

          // Ensure actual warehouse available stock is preserved
          if (sourceType === "reserved" || sourceType === "reserved_partial") {
            qtyReserved = reservedQtyForJob;
          }

          const previewMap = await loadCatalogPreviewMap([catalogItemId]);
          catalogItemPreview = catalogPreviewForItemId(catalogItemId, previewMap);
          catalogItemImage = catalogItemPreview.itemImage;
        } catch (err) {
          console.warn(`[Jobs] Failed to get inventory/item for catalog item ${catalogItemId}:`, err);
        }
      }

      // Fallback: Check if SalesOrderItem has direct documents or an image attached
      if (!catalogItemImage && (job.item as any)?.documents) {
        try {
          const docs = parseAttachmentsField((job.item as any).documents);
          const img = docs.find((p) => /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/i.test(p.split(/[?#]/)[0]));
          if (img) catalogItemImage = img;
          else if (docs[0]) catalogItemImage = docs[0];
        } catch {
          /* optional */
        }
      }

      // Fallback: If quotation item has documents
      if (!catalogItemImage && job.item?.salesOrder?.quotation?.id) {
        try {
          const { QuotationItem: QI } = require("../entity/QuotationItem");
          const qRepo = AppDataSource.getRepository(QI);
          const qItems = await qRepo.find({
            where: { quotation: { id: job.item.salesOrder.quotation.id } },
          });
          const matchingQi = qItems.find((qi: any) => {
            const t1 = String(qi.item_title || "").trim().toLowerCase();
            const t2 = String(job.item?.itemTitle || "").trim().toLowerCase();
            return t1 && t2 && t1 === t2;
          });
          if (matchingQi?.documents) {
            const qDocs = parseAttachmentsField(matchingQi.documents);
            const qImg = qDocs.find((p: string) => /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/i.test(p.split(/[?#]/)[0]));
            if (qImg) catalogItemImage = qImg;
            else if (qDocs[0]) catalogItemImage = qDocs[0];
          }
        } catch {
          /* optional */
        }
      }

      if (sourceType === "reserved") {
        requiredToProduce = 0;
      } else if (sourceType === "reserved_partial") {
        requiredToProduce = Math.max(0, Number(job.ordered_qty || 0));
      }

      // NEW: Get routing operations and operation jobs if this is a Production Job
      // OR find parent Production Job if this is an operation job
      let routingOperations: any[] = [];
      let routingCategoryNameById = new Map<number, string>();
      let operationJobs: any[] = [];
      let hasRouting = false;
      let parentJobId: number | null = null;
      let machineCostByType: Record<string, number> = {};
      const machineCategoryByType: Record<string, string> = {};

      // If this is an operation job, find its parent Production Job
      if (job.job_type === "Scheduling" && job.job_notes?.includes("Operation:") && job.item?.id) {
        try {
          const allJobsForItem = await repo.find({
            where: { item: { id: job.item.id } },
            order: { created_at: "ASC" },
          });
          const productionJob = allJobsForItem.find(j => j.job_type === "Production");
          parentJobId = productionJob?.id || null;
          console.log(`[Jobs] Job ${jobId} - Found parent Production Job: ${parentJobId}`);
        } catch (err) {
          console.warn(`[Jobs] Failed to find parent job for operation job ${jobId}:`, err);
        }
      }

      // Get routing operations for Production jobs
      // Use catalogItemId that was already found earlier (may be from direct link or title matching)
      if (!isFullySubcontracted && job.job_type === "Production" && catalogItemId) {
        try {
          if (Array.isArray(job.routingSnapshot) && job.routingSnapshot.length > 0) {
            routingOperations = job.routingSnapshot;
          } else {
            const routingRepo = AppDataSource.getRepository(Routing);
            routingOperations = await routingRepo.find({
              where: { itemId: catalogItemId },
              order: { operationSequence: "ASC" },
            });
          }
          hasRouting = routingOperations.length > 0;
          console.log(`[Jobs] Job ${jobId} - Found ${routingOperations.length} routing operations (snapshot: ${Array.isArray(job.routingSnapshot) && job.routingSnapshot.length > 0})`);

          machineCostByType = {};
          const routingMachineTypes = [...new Set(routingOperations.map((r) => r.machineType).filter(Boolean))] as string[];
          if (routingMachineTypes.length > 0) {
            const machineRepo = AppDataSource.getRepository(Machine);
            const costVarRepo = AppDataSource.getRepository(MachineCostVariable);
            const matchedMachines = await machineRepo.find({
              where: [{ name: In(routingMachineTypes) }, { code: In(routingMachineTypes) }],
            });
            const vars =
              matchedMachines.length > 0
                ? await costVarRepo.find({
                    where: { machineId: In(matchedMachines.map((machine) => machine.id)) },
                  })
                : [];
            const varsByMachineId = new Map<number, typeof vars>();
            for (const costVar of vars) {
              const list = varsByMachineId.get(costVar.machineId) || [];
              list.push(costVar);
              varsByMachineId.set(costVar.machineId, list);
            }
            for (const mt of routingMachineTypes) {
              const matches = matchedMachines.filter((machine) => machine.name === mt || machine.code === mt);
              const machine =
                matches.length === 1
                  ? matches[0]
                  : matches.length > 1
                    ? await machineRepo.findOne({ where: [{ name: mt }, { code: mt }] })
                    : null;
              if (machine) {
                if (machine.category) machineCategoryByType[mt] = machine.category;
                const machineVars = varsByMachineId.get(machine.id) || [];
                machineCostByType[mt] =
                  Math.round(machineVars.reduce((s, v) => s + Number(v.price || 0), 0) * 100) / 100;
              }
            }
          }

          const routingCategoryIds = [
            ...new Set(
              routingOperations
                .map((r) => r.machineWorkCategoryId)
                .filter((id): id is number => id != null && Number(id) > 0)
            ),
          ];
          routingCategoryNameById = new Map<number, string>();
          if (routingCategoryIds.length) {
            const { MachineWorkCategory } = await import("../entity/MachineWorkCategory");
            const cats = await AppDataSource.getRepository(MachineWorkCategory).find({
              where: { id: In(routingCategoryIds) },
            });
            for (const c of cats) routingCategoryNameById.set(c.id, c.name);
          }

          // Get operation jobs (Scheduling type jobs created from routing)
          // Use query builder to ensure we get fresh data and avoid caching issues
          const allJobsForItem = await repo
            .createQueryBuilder("job")
            .leftJoinAndSelect("job.item", "item")
            .where("job.sales_order_item_id = :itemId", { itemId: job.item.id })
            .orderBy("job.created_at", "ASC")
            .getMany();

          console.log(`[Jobs] Job ${jobId} - Found ${allJobsForItem.length} total jobs for SalesOrderItem ${job.item.id}`);
          const opCategoryIds = [
            ...new Set(
              allJobsForItem
                .map((j) => j.machineWorkCategoryId)
                .filter((id): id is number => id != null && Number(id) > 0)
                .filter((id) => !routingCategoryNameById.has(Number(id)))
            ),
          ];
          if (opCategoryIds.length) {
            const { MachineWorkCategory } = await import("../entity/MachineWorkCategory");
            const opCats = await AppDataSource.getRepository(MachineWorkCategory).find({
              where: { id: In(opCategoryIds) },
            });
            for (const c of opCats) routingCategoryNameById.set(c.id, c.name);
          }
          allJobsForItem.forEach((j, idx) => {
            console.log(`[Jobs] Job ${jobId} - Job ${idx + 1}: ID=${j.id}, Type=${j.job_type}, Notes="${j.job_notes?.substring(0, 50) || 'null'}..."`);
          });

          // Fixed: Link operations by SalesOrderItem, not by date (handles converted jobs)
          operationJobs = allJobsForItem
            .filter((op) => {
              const isOperation = op.id !== job.id &&
                op.job_type === "Scheduling" &&
                op.job_notes?.includes("Operation:");

              if (isOperation) {
                console.log(`[Jobs] Job ${jobId} - ✓ Found operation job: ID=${op.id}, Notes="${op.job_notes}"`);
              } else if (op.id !== job.id && op.job_type === "Scheduling") {
                // Log non-operation Scheduling jobs for debugging
                console.log(`[Jobs] Job ${jobId} - Found Scheduling job but not an operation: ID=${op.id}, Notes="${op.job_notes?.substring(0, 50) || 'null'}"`);
              }

              return isOperation;
            })
            .map((op) => {
              const operationName = extractOperationName(op.job_notes);
              const sequence = extractSequence(op.job_notes);
              return {
                id: op.id,
                operation_name: operationName,
                sequence: sequence,
                status: op.status,
                machine_type: op.required_machine_type,
                machine_work_category_id: op.machineWorkCategoryId ?? null,
                machine_work_category_name: op.machineWorkCategoryId
                  ? routingCategoryNameById.get(Number(op.machineWorkCategoryId)) ?? null
                  : null,
                setup_time_minutes: op.estimated_setup_time_minutes,
                runtime_minutes: op.estimated_runtime_minutes,
                first_off_required: Boolean(op.first_off_required),
                first_off_duration_minutes: op.first_off_duration_minutes != null ? Number(op.first_off_duration_minutes) : 0,
                first_off_cost: op.first_off_cost != null ? Number(op.first_off_cost) : 0,
                due_date: op.due_date,
                can_start: op.status === "Active" && !op.resourcesAllocated, // Ready but not started
                is_fully_subcontracted: !!op.is_fully_subcontracted,
                vendor_id: op.vendor_id || null,
                // Scheduling fields for operations
                earliest_start_date: op.earliest_start_date,
                latest_completion_date: op.latest_completion_date,
                scheduling_priority: op.scheduling_priority,
                can_split: op.can_split,
              };
            });
        } catch (err: any) {
          console.warn(`[Jobs] Failed to get routing/operations for job ${jobId}:`, err);
        }
      }

      // Auto-calculate total setup and runtime from all operations
      const totalSetupTimeMinutes = operationJobs.reduce((sum, op) => sum + (Number(op.setup_time_minutes) || 0), 0);
      const totalRuntimeMinutes = operationJobs.reduce((sum, op) => sum + (Number(op.runtime_minutes) || 0), 0);

      // Auto-calculate Estimated Start Date and Latest Completion Date from due date and working hours (8 AM - 5 PM)
      const dueDateForCalc = job.due_date || job.item?.production_due_date;
      const { earliest_start_date: computedEarliest, latest_completion_date: computedLatest } = computeSchedulingDates(
        dueDateForCalc,
        totalSetupTimeMinutes,
        totalRuntimeMinutes
      );

      // Inject computed dates into operation jobs when not yet persisted
      operationJobs = operationJobs.map((op) => ({
        ...op,
        earliest_start_date: op.earliest_start_date || computedEarliest,
        latest_completion_date: op.latest_completion_date || computedLatest,
      }));

      // Fetch scheduling_status from JobScheduleAssignment for each operation (live machine activity)
      let operationsHaveAssignments = false;
      if (operationJobs.length > 0) {
        const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
        const opIds = operationJobs.map((op) => op.id);
        const assignments = await assignmentRepo
          .createQueryBuilder("a")
          .leftJoinAndSelect("a.job", "j")
          .leftJoinAndSelect("a.machine", "machine")
          .where("a.job_id IN (:...opIds)", { opIds })
          .getMany();
        const statusByJobId = new Map<number, string>();
        const assignmentByJobId = new Map<number, JobScheduleAssignment>();
        const assignmentsByOpId = new Map<number, JobScheduleAssignment[]>();
        assignments.forEach((a) => {
          if (!a.job?.id) return;
          const list = assignmentsByOpId.get(a.job.id) || [];
          list.push(a);
          assignmentsByOpId.set(a.job.id, list);
        });
        for (const [jobId, list] of assignmentsByOpId) {
          const primary = pickPrimaryScheduleAssignment(list);
          if (!primary) continue;
          assignmentByJobId.set(jobId, primary);
          statusByJobId.set(jobId, primary.schedulingStatus);
          operationsHaveAssignments = true;
        }
        // Ensure flag set even when only one assignment path ran
        if (assignmentByJobId.size > 0) operationsHaveAssignments = true;
        const toDisplayStatus = (assignment?: JobScheduleAssignment, s?: string) => {
          if (assignment) return displayStatusForAssignment(assignment);
          const status = s || "pending";
          return status === "setup_ready"
            ? "Setup Running"
            : status === "running"
              ? "Runtime Running"
              : status === "paused"
                ? "Paused"
                : status === "completed"
                  ? "Completed"
                  : "Pending";
        };
        operationJobs = await Promise.all(
          operationJobs.map(async (op) => {
            const sched = statusByJobId.get(op.id) || "pending";
            const is_assigned = statusByJobId.has(op.id);
            const assignment = assignmentByJobId.get(op.id);
            const subcontracted =
              !!op.is_fully_subcontracted || String(op.status || "").toLowerCase().includes("subcontract");
            const completed =
              String(op.status || "").toLowerCase().includes("complet") || sched === "completed";
            let display_status = toDisplayStatus(assignment, sched);
            if (subcontracted && !completed) display_status = "Subcontracted";
            else if (completed) display_status = "Completed";

            let setup_elapsed_seconds = 0;
            let runtime_elapsed_seconds = 0;
            let timer_phase: "setup" | "runtime" | null = null;
            if (assignment?.id) {
              try {
                const timerInfo = await TaskTimerService.getTaskTimerInfo(assignment.id);
                // Include prior/historic segments (part switches) so Job Routing shows full actuals
                setup_elapsed_seconds =
                  (timerInfo.setup_elapsed_seconds ?? 0) +
                  (timerInfo.prior_setup_elapsed_seconds ?? 0);
                runtime_elapsed_seconds =
                  (timerInfo.runtime_elapsed_seconds ?? 0) +
                  (timerInfo.prior_runtime_elapsed_seconds ?? 0);
                timer_phase = timerInfo.phase ?? null;
              } catch {
                /* ignore */
              }
            }

            const resolvedFirstOff = resolveAssignmentFirstOff({
              firstOffRequired: assignment?.firstOffRequired,
              firstOffDurationMinutes:
                assignment?.firstOffDurationMinutes ??
                op.first_off_duration_minutes ??
                (op as any).firstOffDurationMinutes,
              firstOffCost: assignment?.firstOffCost ?? op.first_off_cost ?? (op as any).firstOffCost,
              firstOffStatus: assignment?.firstOffStatus,
              schedulingStatus: sched,
              job: {
                first_off_required: op.first_off_required ?? (op as any).firstOffRequired,
                first_off_duration_minutes: op.first_off_duration_minutes ?? (op as any).firstOffDurationMinutes,
                first_off_cost: op.first_off_cost ?? (op as any).firstOffCost,
              },
            });

            const workflowTeam = await buildWorkflowTeamSummary(assignment?.machine?.id);
            const setupCompletedByUserId = getSetupCompletedByUserId(assignment?.notes ?? null);
            let responsibleUserName: string | null = null;
            let setupCompletedByName: string | null = null;
            const userIds = [
              assignment?.responsibleUserId,
              setupCompletedByUserId,
            ].filter((id): id is number => typeof id === "number" && id > 0);
            if (userIds.length > 0) {
              const users = await AppDataSource.getRepository(User).find({
                where: { id: In(userIds) },
                select: ["id", "fullName", "email"],
              });
              const nameById = new Map(users.map((u) => [u.id, u.fullName || u.email || null]));
              if (assignment?.responsibleUserId) {
                responsibleUserName = nameById.get(assignment.responsibleUserId) ?? null;
              }
              if (setupCompletedByUserId) {
                setupCompletedByName = nameById.get(setupCompletedByUserId) ?? null;
              }
            }

            const shop_floor_started = isOperationShopFloorStarted({
              schedulingStatus: sched,
              actualSetupStartTime: assignment?.actualSetupStartTime,
              actualStartTime: assignment?.actualStartTime,
              actualOperationStartTime: assignment?.actualOperationStartTime,
              setupElapsedSeconds: setup_elapsed_seconds,
              runtimeElapsedSeconds: runtime_elapsed_seconds,
            });
            const display_resource = resolveOperationDisplayResource({
              shopFloorStarted: shop_floor_started,
              assignedMachineName: assignment?.machine?.name ?? null,
              requiredMachineType: op.machine_type,
              categoryId: op.machine_work_category_id,
              categoryName: op.machine_work_category_name,
            });

            const matchingRoutingOp = routingOperations.find(
              (r) =>
                (op.sequence != null && Number(r.operationSequence) === Number(op.sequence)) ||
                (op.operation_name && r.operationName === op.operation_name)
            );
            const routingRuntimePerUnit =
              matchingRoutingOp?.runtimePerUnitMinutes != null
                ? Number(matchingRoutingOp.runtimePerUnitMinutes)
                : null;
            const inferredCategory =
              op.machine_type && machineCategoryByType[op.machine_type]
                ? machineCategoryByType[op.machine_type]
                : null;
            const foRuleFields = foRunPieceRuleApiFields(
              assignment
                ? {
                    ...assignment,
                    machine:
                      assignment.machine ||
                      (inferredCategory ? { category: inferredCategory } : null),
                  }
                : isProcessWorkcenter(inferredCategory)
                  ? { machine: { category: "process" } }
                  : null
            );

            return {
              ...op,
              ...foRuleFields,
              estimated_runtime_minutes: op.runtime_minutes,
              runtime_per_unit_minutes: routingRuntimePerUnit,
              shop_floor_started,
              display_resource,
              assignmentId: assignment?.id ?? null,
              scheduling_status: sched,
              display_status,
              is_assigned: is_assigned || subcontracted,
              original_status_label: originalStatusLabel(sched),
              first_off_required: resolvedFirstOff.required,
              first_off_status: resolvedFirstOff.status,
              first_off_duration_minutes: resolvedFirstOff.durationMinutes,
              first_off_cost: resolvedFirstOff.cost,
              first_off_approved_by_user_id: assignment?.firstOffApprovedByUserId ?? null,
              first_off_approved_by_name: assignment?.firstOffApprovedByName ?? null,
              first_off_approved_at: assignment?.firstOffApprovedAt ?? null,
              first_off_rejected_by_user_id: assignment?.firstOffRejectedByUserId ?? null,
              first_off_rejected_by_name: assignment?.firstOffRejectedByName ?? null,
              first_off_rejected_at: assignment?.firstOffRejectedAt ?? null,
              first_off_notes: assignment?.firstOffNotes ?? null,
              responsible_user_id: assignment?.responsibleUserId ?? null,
              responsible_user_name: responsibleUserName,
              setup_completed_by_user_id: setupCompletedByUserId,
              setup_completed_by_name: setupCompletedByName,
              workflow_team_name: workflowTeam.workflow_team_name,
              workflow_team_members: workflowTeam.workflow_team_members,
              ...(() => {
                const operator = getActiveOperatorFromNotes(assignment?.notes ?? null);
                return {
                  active_operator_name: operator.name,
                  active_operator_avatar_url: operator.avatarUrl,
                  active_operator_avatar_preset_id: operator.avatarPresetId,
                };
              })(),
              active_machine_issue: getActiveMachineIssueFromNotes(assignment?.notes ?? null),
              active_machine_issues: getActiveMachineIssuesFromNotes(assignment?.notes ?? null),
              machine_issue_history: getMachineIssueHistoryFromNotes(assignment?.notes ?? null),
              machine_active_breakdown: assignment?.machine?.activeBreakdown || null,
              machine_id: assignment?.machine?.id ?? null,
              machine_name: assignment?.machine?.name ?? null,
              coded_hourly_rate:
                assignment?.codedHourlyRate != null ? Number(assignment.codedHourlyRate) : null,
              actual_hourly_rate:
                assignment?.actualHourlyRate != null ? Number(assignment.actualHourlyRate) : null,
              active_tool_breakage_block: getActiveToolBreakageBlock(assignment?.notes ?? null),
              active_tool_breakage_alert: getActiveToolBreakageAlert(assignment?.notes ?? null),
              tool_breakage_history: getToolBreakageHistoryFromNotes(assignment?.notes ?? null),
              latest_comment: getLatestCommentFromNotes(assignment?.notes ?? null),
              job_number: op.job_number,
              scheduled_start_time: assignment?.scheduledStartTime || null,
              scheduled_end_time: assignment?.scheduledEndTime || null,
              actual_start_time: assignment?.actualStartTime || assignment?.actualSetupStartTime || assignment?.startedAt || null,
              actual_end_time: assignment?.actualEndTime || assignment?.completedAt || null,
              setup_elapsed_seconds,
              runtime_elapsed_seconds,
              timer_phase,
              setup_completed: assignment ? (isSetupAwaitingLabor(assignment) || !!assignment.actualOperationStartTime) : false,
              actual_setup_minutes: Math.round(setup_elapsed_seconds / 60),
              actual_runtime_minutes:
                assignment?.actualRuntimeMinutes ?? Math.round(runtime_elapsed_seconds / 60),
              time_sessions_log: assignment ? getTimeSessionsFromNotes(assignment.notes) : [],
            };
          })
        );
      }

      const actualSetupSecondsTotal = operationJobs.reduce(
        (sum, op: any) => sum + (Number(op.setup_elapsed_seconds) || 0),
        0
      );
      const actualRuntimeSecondsTotal = operationJobs.reduce(
        (sum, op: any) => sum + (Number(op.runtime_elapsed_seconds) || 0),
        0
      );

      const isFreeIssueJobDetail =
        job.sourceType === "free_issue" || !!job.item?.free_issue;

      // Heal: free-issue BOM fully received but job still flagged as waiting / missing received date.
      if (isFreeIssueJobDetail && Array.isArray(componentAvailability?.components)) {
        const fiLines = componentAvailability.components.filter(
          (c: any) => String(c.availabilitySource || "") === "customer_free_issue_grn"
        );
        const fiFullyReceived =
          fiLines.length > 0 &&
          fiLines.every(
            (c: any) =>
              Number(c.freeIssueGrnReceivedQty ?? 0) + 1e-9 >= Number(c.requiredQuantity || 0)
          );
        if (fiFullyReceived && !job.freeIssueReceivedDate) {
          try {
            job.freeIssueReceivedDate = new Date().toISOString().slice(0, 10);
            const st = String(job.status || "").toLowerCase();
            if (st.includes("waiting for free issue")) {
              job.status =
                isFullySubcontracted || job.sourceType === "subcontract_full"
                  ? "Subcontracted Work"
                  : "Active";
            }
            if (isFullySubcontracted || job.sourceType === "subcontract_full") {
              job.subcontractMaterialProvided = true;
            }
            await repo.save(job);
          } catch (healFiErr: any) {
            console.warn(
              `[Jobs] Free-issue received-date heal skipped for job ${jobId}:`,
              healFiErr?.message || healFiErr
            );
          }
        }
      }

      let jobAllocationsForPayload = Array.isArray((job as any).allocations)
        ? [...(job as any).allocations]
        : [];

      // Reconcile may have created allocations — reload so On Job / Assign UI is correct
      try {
        const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
        const freshAllocs = await AppDataSource.getRepository(JobMaterialAllocation).find({
          where: { jobId },
          relations: [
            "item",
            "grnItem",
            "grnItem.goodsReceipt",
            "grnItem.goodsReceipt.purchaseOrder",
            "grnItem.item",
          ],
        });
        jobAllocationsForPayload = freshAllocs;
      } catch (allocReloadErr: any) {
        console.warn(
          `[Jobs] Failed to reload allocations for job ${jobId}:`,
          allocReloadErr?.message || allocReloadErr
        );
      }

      if (isFreeIssueJobDetail) {
        const {
          filterFreeIssueAllocationsForJob,
          getFreeIssueCustomerGrnJobIds,
          resolveFreeIssueMaterialJobId,
        } = require("../services/freeIssueMaterialService");
        const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
        const materialJobId = await resolveFreeIssueMaterialJobId(jobId);
        if (materialJobId !== jobId) {
          const allocRepo = AppDataSource.getRepository(JobMaterialAllocation);
          const parentAllocations = await allocRepo.find({
            where: { jobId: materialJobId },
            relations: [
              "item",
              "grnItem",
              "grnItem.goodsReceipt",
              "grnItem.goodsReceipt.purchaseOrder",
              "grnItem.item",
            ],
          });
          jobAllocationsForPayload = [...jobAllocationsForPayload, ...parentAllocations];
        }
        const bomComponentIds = (componentAvailability?.components || []).map((c: any) =>
          Number(c.componentItemId)
        );
        const scopedJobIds = await getFreeIssueCustomerGrnJobIds(AppDataSource.manager, jobId);
        const parentCatalogItemId =
          typeof catalogItemId === "number" ? catalogItemId : Number(catalogItemId) || null;
        jobAllocationsForPayload = filterFreeIssueAllocationsForJob(
          jobAllocationsForPayload,
          bomComponentIds,
          scopedJobIds,
          parentCatalogItemId
        );
      }

      // Backfill vendor_id on subcontract ops from catalog routing when missing
      operationJobs = operationJobs.map((op: any) => {
        if (op.vendor_id || !op.is_fully_subcontracted) return op;
        const match = (routingOperations || []).find(
          (r: any) =>
            r.operationSequence === op.sequence ||
            r.operationName === op.operation_name ||
            r.sequence === op.sequence ||
            r.name === op.operation_name
        );
        const vid = match?.vendorId ?? match?.vendor_id ?? null;
        return vid ? { ...op, vendor_id: vid } : op;
      });

      const allocationCatalogDisplayNames = new Map<number, string>();
      try {
        const { loadCatalogDisplayNamesByIds } = require("../utils/catalogItemDisplayNames");
        const itemRepo = AppDataSource.getRepository(Item);
        const allocCatalogIds = new Set<number>();
        for (const a of jobAllocationsForPayload as any[]) {
          for (const raw of [
            a.itemId,
            a.item?.id,
            a.grnItem?.itemId,
            a.grnItem?.item?.id,
          ]) {
            const n = Number(raw);
            if (Number.isFinite(n) && n > 0) allocCatalogIds.add(n);
          }
        }
        for (const comp of componentAvailability?.components || []) {
          const n = Number((comp as any).componentItemId);
          if (Number.isFinite(n) && n > 0) allocCatalogIds.add(n);
        }
        if (allocCatalogIds.size > 0) {
          const loaded = await loadCatalogDisplayNamesByIds(itemRepo, [...allocCatalogIds]);
          for (const [k, v] of loaded) allocationCatalogDisplayNames.set(k, v);
        }
      } catch (allocLabelErr: any) {
        console.warn("[Jobs] allocation display names:", allocLabelErr?.message || allocLabelErr);
      }
      const catalogDisplayLabel = (id: unknown, fallback?: string | null): string => {
        const n = Number(id);
        if (Number.isFinite(n) && n > 0 && allocationCatalogDisplayNames.has(n)) {
          return allocationCatalogDisplayNames.get(n)!;
        }
        return String(fallback || "").trim();
      };

      let routingOpEntitiesForSubcontract: SalesOrderItemJob[] = [];
      let subcontractUi = {
        units_completed_full_routing_sequence: Math.max(0, Number(job.produced_qty || 0)),
        subcontract_eligible_qty: 0,
        subcontract_toggle_available: !isFullySubcontracted,
        routing_all_operations_complete: false,
      };
      if (job.job_type === "Production" && job.item?.id) {
        try {
          const allForSubcontract = await repo.find({
            where: { item: { id: job.item.id } },
            relations: ["item"],
          });
          const routingOpEntities = allForSubcontract.filter(
            (op) =>
              op.id !== job.id &&
              op.job_type === "Scheduling" &&
              op.job_notes?.includes("Operation:")
          );
          routingOpEntitiesForSubcontract = routingOpEntities;
          subcontractUi = computeSubcontractUiState(job, routingOpEntities);
        } catch (subUiErr: any) {
          console.warn(`[Jobs] subcontract UI state for job ${jobId}:`, subUiErr?.message || subUiErr);
        }
      }

      const stockJobDetail = job.jobOrigin === "stock";
      const catalogFromPreview = catalogItemPreview?.item as
        | { itemName?: string; itemSubtitle?: string; name?: string }
        | undefined;

      const payload = {
        id: job.id,
        job_number: job.job_number,
        status: job.status,
        export_job_status:
          deriveExportJobStatus(
            operationJobs.filter((op) => {
              const s = String(op.display_status || op.status || "").toLowerCase();
              return s.includes("complet");
            }).length,
            operationJobs.length,
            Number(job.produced_qty || 0),
            Number(job.ordered_qty || 0),
            !!isFullySubcontracted
          ),
        priority: job.priority,
        due_date: job.due_date,
        ordered_qty: job.ordered_qty,
        produced_qty: job.produced_qty,
        shipped_qty: job.shipped_qty,
        inventory_shipped_at: job.inventory_shipped_at
          ? new Date(job.inventory_shipped_at).toISOString()
          : null,
        inventory_reserved_at: job.inventory_reserved_at
          ? new Date(job.inventory_reserved_at).toISOString()
          : null,
        inventory_posted_at: job.inventory_posted_at
          ? new Date(job.inventory_posted_at).toISOString()
          : null,
        on_hand: onHand,
        qty_reserved: qtyReserved,
        qty_available: qtyAvailable,
        item: job.item ? {
          id: job.item.id,
          free_issue: !!job.item.free_issue,
          free_issue_eta: job.item.free_issue_eta || null,
          received_qty: Number(job.item.received_qty || 0),
          quantity: Number(job.item.quantity || 1),
          // Base SO unit price — used for subcontract PO (no markup re-applied)
          price: Number(job.item.price || 0),
          itemId: job.item.itemId || catalogItemId || null,
          itemTitle: job.item.itemTitle || null,
          documents: (job.item as any).documents || null,
          itemImage: catalogItemImage || null,
          vendor_id: job.item.vendor_id != null ? Number(job.item.vendor_id) : vendorResolution?.vendorId ?? null,
          vendor_name: vendorResolution?.salesOrderVendorName ?? vendorResolution?.vendorName ?? null,
          is_subcontracted: !!job.item.is_subcontracted,
          pricing_mode: (job.item as any).pricing_mode ?? null,
          grn_number: job.item.grn_number || null,
          reserve_qty: Number(job.item.reserve_qty || 0),
          fulfillment_mode: job.item.fulfillment_mode || null,
          free_issue_components: job.item.free_issue_components || null,
        } : null,
        required_to_produce: requiredToProduce,
        total_order: totalOrder,
        item_image: catalogItemImage,
        catalog_item: catalogItemPreview?.item ?? (catalogItemId ? { id: catalogItemId, itemImage: catalogItemImage, attachments: null } : null),
        job_notes: job.job_notes,
        is_fully_subcontracted: isFullySubcontracted,
        units_completed_full_routing_sequence: subcontractUi.units_completed_full_routing_sequence,
        subcontract_eligible_qty: subcontractUi.subcontract_eligible_qty,
        subcontract_toggle_available: subcontractUi.subcontract_toggle_available,
        routing_all_operations_complete: subcontractUi.routing_all_operations_complete,
        is_item_subcontracted: !!job.item?.is_subcontracted,
        pricing_mode: (job.item as any)?.pricing_mode ?? null,
        fully_subcontracted_at: job.fully_subcontracted_at || null,
        vendor_id: job.vendor_id || vendorResolution?.vendorId || null,
        vendor_name:
          vendorResolution?.vendorName ||
          job.vendor?.vendorName ||
          linkedVendorName,
        linked_vendor_name: linkedVendorName,
        quotation_vendor_id: vendorResolution?.quotationVendorId ?? null,
        quotation_vendor_name: vendorResolution?.quotationVendorName ?? null,
        source_vendor_id:
          vendorResolution?.quotationVendorId ??
          vendorResolution?.salesOrderVendorId ??
          null,
        source_vendor_name:
          vendorResolution?.quotationVendorName ??
          vendorResolution?.salesOrderVendorName ??
          null,
        sourceType,
        subcontractMaterialProvided: job.subcontractMaterialProvided ?? null,
        freeIssueExpectedDate: job.freeIssueExpectedDate ?? job.item?.free_issue_eta ?? null,
        freeIssueReceivedDate: job.freeIssueReceivedDate ?? null,
        reservedQtyForJob,
        produceQty: Number(job.ordered_qty || 0),
        created_at: job.created_at,
        updated_at: job.updated_at,
        job_type: job.job_type || "Scheduling",
        dismissed_stock_prompt: !!job.dismissed_stock_prompt,
        resources_allocated: job.resourcesAllocated || false,
        allocation_date: job.allocationDate || null,
        allocations: jobAllocationsForPayload.map((a: any) => ({
          id: a.id,
          itemId: a.itemId,
          grnItemId: a.grnItemId,
          quantityAllocated: Number(a.quantityAllocated || 0),
          originalQuantityAllocated: Math.max(
            Number(a.originalQuantityAllocated || 0),
            Number(a.quantityAllocated || 0) +
              Number(a.quantityReused || 0) +
              Number(a.quantityDestroyed || 0)
          ),
          quantityReused: Number(a.quantityReused || 0),
          quantityDestroyed: Number(a.quantityDestroyed || 0),
          inventoryName: catalogDisplayLabel(a.itemId, a.item?.itemName) || null,
          item: a.item
            ? {
                id: a.item.id,
                itemName: catalogDisplayLabel(a.item.id, a.item.itemName) || a.item.itemName,
                itemId: a.item.itemId,
              }
            : null,
          grnItem: a.grnItem ? {
            id: a.grnItem.id,
            itemId: a.grnItem.itemId ?? a.grnItem.item?.id ?? null,
            remainingQty: Number(a.grnItem.remainingQty || 0),
            receivedQty: Number(a.grnItem.receivedQty || 0),
            item: a.grnItem.item
              ? {
                  id: a.grnItem.item.id,
                  itemName:
                    catalogDisplayLabel(a.grnItem.item.id, a.grnItem.item.itemName) ||
                    a.grnItem.item.itemName,
                  itemId: a.grnItem.item.itemId,
                }
              : null,
            quantityReceived: Number(a.grnItem.receivedQty || 0),
            goodsReceipt: a.grnItem.goodsReceipt ? {
              id: a.grnItem.goodsReceipt.id,
              grnNumber: a.grnItem.goodsReceipt.grnNumber || null,
              jobId: a.grnItem.goodsReceipt.jobId ?? null,
              createdAt: a.grnItem.goodsReceipt.createdAt || null,
              receivedDate: a.grnItem.goodsReceipt.receivedDate || null,
              purchaseOrder: a.grnItem.goodsReceipt.purchaseOrder
                ? {
                  poNumber:
                    a.grnItem.goodsReceipt.purchaseOrder.poNumber ||
                    a.grnItem.goodsReceipt.purchaseOrder.po_number ||
                    null,
                  salesOrderItemJobId:
                    a.grnItem.goodsReceipt.purchaseOrder.salesOrderItemJobId ?? null,
                }
                : null,
            } : null
          } : null,
        })),

        // Component availability
        // Always include component_breakdown - empty array if no components or item not linked
        // Include flag to indicate if item is linked to catalog (or found by matching)
        item_linked_to_catalog: !!catalogItemId, // True if SalesOrderItem is linked to catalog Item (or found by matching)
        all_components_in_stock: componentAvailability?.allComponentsAvailable || false,
        component_breakdown: componentAvailability?.components || [], // Empty array if item not linked or no BOM
        item_tags: catalogItemId ? (await AppDataSource.getRepository(ItemTag).find({ where: { itemId: catalogItemId } })).map(t => t.tagName) : [],

        // Scheduling fields (use auto-calculated totals from operations when available)
        estimated_setup_time_minutes: totalSetupTimeMinutes > 0 ? totalSetupTimeMinutes : job.estimated_setup_time_minutes,
        estimated_runtime_minutes: totalRuntimeMinutes > 0 ? totalRuntimeMinutes : job.estimated_runtime_minutes,
        total_setup_time_minutes: totalSetupTimeMinutes,
        total_runtime_minutes: totalRuntimeMinutes,
        actual_setup_seconds: actualSetupSecondsTotal,
        actual_runtime_seconds: actualRuntimeSecondsTotal,
        actual_setup_minutes: Math.round(actualSetupSecondsTotal / 60),
        actual_runtime_minutes: Math.round(actualRuntimeSecondsTotal / 60),
        required_machine_type: job.required_machine_type,
        scheduling_priority: job.scheduling_priority,
        can_split: job.can_split,
        earliest_start_date: job.earliest_start_date || computedEarliest,
        latest_completion_date: job.latest_completion_date || computedLatest,
        computed_earliest_start_date: computedEarliest,
        computed_latest_completion_date: computedLatest,

        // NEW: Routing and Operations
        has_routing: hasRouting,
        routing_operations: routingOperations.length > 0 ? routingOperations.map((op) => {
          const liveRate = op.machineType && !op.isSubcontracted && machineCostByType[op.machineType] != null
            ? machineCostByType[op.machineType]
            : (op.hourlyCostPerHour != null ? Number(op.hourlyCostPerHour) : null);
          return {
            id: op.id,
            sequence: op.operationSequence,
            name: op.operationName,
            machine_type: op.machineType,
            machine_work_category_id: op.machineWorkCategoryId ?? null,
            machine_work_category_name: op.machineWorkCategoryId
              ? routingCategoryNameById.get(Number(op.machineWorkCategoryId)) ?? null
              : null,
            setup_time: op.setupTimeMinutes,
            runtime_per_unit: op.runtimePerUnitMinutes,
            hourly_cost_per_hour: liveRate,
            notes: op.notes || null,
            is_subcontracted: !!op.isSubcontracted,
            vendor_id: op.vendorId || null,
            first_off_required: Boolean(op.firstOffRequired || (op as any).first_off_required),
            first_off_duration_minutes: op.firstOffDurationMinutes || (op as any).first_off_duration_minutes || null,
            first_off_cost: op.firstOffCost != null ? Number(op.firstOffCost) : ((op as any).first_off_cost != null ? Number((op as any).first_off_cost) : null),
          };
        }) : [], // Always return array, even if empty
        operation_jobs: operationJobs,
        operations_ready: operationJobs.length > 0 && operationJobs.every((op) => op.can_start),
        operations_have_assignments: operationsHaveAssignments,

        // Operation-specific fields (if this is an operation job)
        operation_name: job.job_type === "Scheduling" && job.job_notes?.includes("Operation:")
          ? extractOperationName(job.job_notes)
          : null,
        operation_sequence: job.job_type === "Scheduling" && job.job_notes?.includes("Operation:")
          ? extractSequence(job.job_notes)
          : null,
        parent_job_id: parentJobId,

        // Financials (Actual, Calculated, and Estimated)
        // Calculate financials with component breakdown and operations
        ...(await calculateFinancials(
          job,
          itemPrice,
          itemQty,
          componentBreakdownWithPrices,
          operationJobs
        )),

        // Item details
        item_id: job.item?.id || (job as any).sales_order_item_id || null,
        item_title:
          job.item?.itemTitle ||
          catalogFromPreview?.itemName ||
          catalogFromPreview?.name ||
          null,
        item_subtitle:
          job.item?.itemSubtitle ||
          catalogFromPreview?.itemSubtitle ||
          null,
        catalog_item_id: catalogItemId || null, // The catalog item ID (IT#0023, etc.) - for routing operations (may be found by matching)
        item_price: itemPrice,
        item_quantity: itemQty,
        ordered_date: job.item?.ordered_date || null,
        production_due_date: job.item?.production_due_date || null,
        ship_by_date: job.item?.ship_by_date || null,
        delivery_due_date: job.item?.delivery_due_date || null,
        estimated_low_priority_date: job.item?.estimated_low_priority_date || null,
        estimated_moderate_priority_date: job.item?.estimated_moderate_priority_date || null,

        sales_order_id: job.item?.salesOrder?.id || null,
        sales_order_number: job.item?.salesOrder?.sales_order_number || null,
        job_origin: job.jobOrigin || "sales_order",
        is_stock_job: job.jobOrigin === "stock",
        is_blank_so: job.jobOrigin === "stock" || !!job.item?.salesOrder?.is_blank_so,
        customer_id:
          job.item?.salesOrder?.customer_id ??
          job.item?.salesOrder?.customer?.id ??
          null,
        customer_name: stockJobDetail
          ? "Stock job"
          : job.item?.salesOrder?.customer_name || job.item?.salesOrder?.customer?.customerName || null,
        customer_profile_picture: job.item?.salesOrder?.customer?.profilePicture || null,
        customer_po: job.item?.salesOrder?.customer_po || null,
        sales_person: job.item?.salesOrder?.sales_person || null,
        order_status: job.item?.salesOrder?.status || null,
        order_priority: job.item?.salesOrder?.priority || null,
        linked_quotation_id: job.item?.salesOrder?.quotation?.id ?? job.item?.salesOrder?.quotation_id ?? null,
        linked_quotation_number: job.item?.salesOrder?.quotation?.quotation_number ?? null,
      };

      let linkedPurchaseOrders: Array<{
        id: number;
        po_number: string;
        status: string;
        receiving_status?: string | null;
        created_at?: string | null;
        received_dates?: string[];
        grns?: Array<{ id: number; grn_number: string; received_date?: string | null }>;
      }> = [];
      try {
        const poRepo = AppDataSource.getRepository(PurchaseOrder);
        const operationJobIds = operationJobs
          .map((op) => Number(op.id))
          .filter((value) => Number.isFinite(value) && value > 0);
        const linkedJobIds = Array.from(new Set([jobId, ...operationJobIds]));
        const list = await poRepo.find({
          where: { salesOrderItemJobId: In(linkedJobIds) },
          relations: ["customer", "items"],
          order: { id: "DESC" },
        });

        if (job.job_type === "Production" && job.item?.id) {
          try {
            const routingForHeal = operationJobs.filter(
              (op) => op.job_type === "Scheduling" && op.job_notes?.includes("Operation:")
            );
            const routingOpsForHeal = routingOpEntitiesForSubcontract.length > 0 ? routingOpEntitiesForSubcontract : (routingForHeal as any);
            const healedCount = await healSubcontractDraftPoQuantityForJob(job, routingOpsForHeal, list);
            if (healedCount > 0) {
              const refreshed = await poRepo.find({
                where: { salesOrderItemJobId: In(linkedJobIds) },
                relations: ["customer", "items"],
                order: { id: "DESC" },
              });
              list.length = 0;
              list.push(...refreshed);
            }
            const producedHealed = await healSubcontractJobProducedAfterVendorReceipt(job, list, routingOpsForHeal);
            if (producedHealed) {
              const reloadedJob = await repo.findOne({
                where: { id: jobId },
                relations: ["item", "item.salesOrder", "item.salesOrder.quotation"],
              });
              if (reloadedJob) {
                Object.assign(job, reloadedJob);
                (payload as any).produced_qty = job.produced_qty;
                (payload as any).status = job.status;
                (payload as any).job_notes = job.job_notes;
                (payload as any).export_job_status = deriveExportJobStatus(
                  operationJobs.filter((op) => String(op.display_status || op.status || "").toLowerCase().includes("complet")).length,
                  operationJobs.length,
                  Number(job.produced_qty || 0),
                  Number(job.ordered_qty || 0),
                  !!isFullySubcontracted
                );
                const refreshedSubUi = computeSubcontractUiState(job, routingOpsForHeal);
                (payload as any).units_completed_full_routing_sequence = refreshedSubUi.units_completed_full_routing_sequence;
                (payload as any).subcontract_eligible_qty = refreshedSubUi.subcontract_eligible_qty;
                (payload as any).subcontract_toggle_available = refreshedSubUi.subcontract_toggle_available;
                (payload as any).routing_all_operations_complete = refreshedSubUi.routing_all_operations_complete;
              }
            }
          } catch (poHealErr: any) {
            console.warn(
              `[Jobs] subcontract draft PO qty heal for job ${jobId}:`,
              poHealErr?.message || poHealErr
            );
          }
        }

        type LinkedGrnEntry = {
          id: number;
          grn_number: string;
          received_date: string | null;
          item_label?: string | null;
          quantity?: number | null;
        };
        type LinkedPoEntry = {
          id: number;
          po_number: string;
          status: string;
          receiving_status: string | null;
          created_at: string | null;
          received_dates: string[];
          grns: LinkedGrnEntry[];
          items_total: number;
          total_cost: number;
          is_blank_po?: boolean;
          customer_name?: string | null;
          item_label?: string | null;
          item_quantity?: number | null;
          po_type?: string | null;
          is_subcontract_po?: boolean;
        };

        const summarizePoItems = (po: PurchaseOrder): { item_label: string | null; item_quantity: number } => {
          const items = po.items || [];
          if (items.length === 0) {
            return { item_label: null, item_quantity: 0 };
          }
          const qty = items.reduce((sum, it) => sum + (Number(it.orderQuantity) || 0), 0);
          const first = String(items[0]?.itemDescription || items[0]?.itemNumber || "").trim();
          if (items.length === 1) {
            return { item_label: first || null, item_quantity: qty };
          }
          const label = first
            ? `${first}${items.length > 1 ? ` +${items.length - 1} more` : ""}`
            : `${items.length} line items`;
          return { item_label: label, item_quantity: qty };
        };

        // One PO per operation job (most recent) for subcontract tracking on op cards.
        const poByJobId = new Map<number, LinkedPoEntry>();
        // All POs linked to this production job or its operation jobs (for the Linked POs panel).
        const allLinkedPos: LinkedPoEntry[] = [];
        const seenPoIds = new Set<number>();

        const poIds = list.map((p) => p.id);
        const receivedDatesByPoId = new Map<number, string[]>();
        const grnsByPoId = new Map<number, LinkedGrnEntry[]>();
        if (poIds.length > 0) {
          try {
            const { GoodsReceipt } = require("../entity/GoodsReceipt");
            const grnRepo = AppDataSource.getRepository(GoodsReceipt);
            const grns = await grnRepo.find({
              where: { poId: In(poIds) },
              select: [
                "id",
                "poId",
                "grnNumber",
                "receivedDate",
                "createdAt",
                "totalReceivedQty",
                "totalAcceptedQty",
              ],
              order: { id: "ASC" },
            });
            for (const g of grns) {
              const raw = g.receivedDate || (g.createdAt ? String(g.createdAt).slice(0, 10) : null);
              const dateStr = raw ? String(raw).slice(0, 10) : null;
              if (dateStr) {
                const arr = receivedDatesByPoId.get(g.poId) || [];
                if (!arr.includes(dateStr)) arr.push(dateStr);
                receivedDatesByPoId.set(g.poId, arr);
              }
              const grnList = grnsByPoId.get(g.poId) || [];
              grnList.push({
                id: g.id,
                grn_number: g.grnNumber || `GRN-${g.id}`,
                received_date: dateStr,
                quantity:
                  g.totalAcceptedQty != null
                    ? Number(g.totalAcceptedQty)
                    : Number(g.totalReceivedQty) || null,
              });
              grnsByPoId.set(g.poId, grnList);
            }
          } catch {
            /* GRN lookup optional */
          }
        }

        for (const p of list) {
          const totals = computeLinkedPoTotals(p);
          const itemSummary = summarizePoItems(p);
          const entry: LinkedPoEntry = {
            id: p.id,
            po_number: p.poNumber || "",
            status: p.status || "",
            receiving_status: p.receivingStatus || null,
            created_at: p.createdAt ? new Date(p.createdAt).toISOString() : null,
            received_dates: receivedDatesByPoId.get(p.id) || [],
            grns: (grnsByPoId.get(p.id) || []).map((g) => ({
              ...g,
              item_label: itemSummary.item_label,
              quantity: g.quantity ?? (itemSummary.item_quantity || null),
            })),
            items_total: totals.items_total,
            total_cost: totals.total_cost,
            is_blank_po:
              isFreeIssueJobDetail &&
              (() => {
                const { isBlankPurchaseOrder } = require("../services/freeIssueMaterialService");
                return isBlankPurchaseOrder(p);
              })(),
            customer_name: (p as any).customer?.customerName ?? null,
            item_label: itemSummary.item_label,
            item_quantity: itemSummary.item_quantity || null,
            po_type: p.poType || null,
            is_subcontract_po: isSubcontractPo(p),
          };
          if (!seenPoIds.has(p.id)) {
            seenPoIds.add(p.id);
            allLinkedPos.push(entry);
          }
          const jid = Number(p.salesOrderItemJobId);
          const { isBlankPurchaseOrder: isBlankPo } = require("../services/freeIssueMaterialService");
          const blankCustomerPo = isBlankPo(p);
          if (jid && !poByJobId.has(jid) && !blankCustomerPo && entry.is_subcontract_po) {
            poByJobId.set(jid, entry);
          }
        }

        // Heal: if PO is fully received but subcontract op was never completed, complete now.
        for (const op of operationJobs) {
          const subcontracted =
            !!op.is_fully_subcontracted ||
            String(op.status || "").toLowerCase().includes("subcontract");
          if (!subcontracted) continue;
          const linked = poByJobId.get(op.id);
          if (!linked || !isPoFullyReceived(linked)) continue;
          const already =
            String(op.status || "").toLowerCase().includes("complet") ||
            String(op.display_status || "").toLowerCase().includes("complet");
          if (already) continue;
          try {
            const poEntity = list.find((p) => p.id === linked.id);
            if (poEntity) {
              await JobSubcontractService.onSubcontractPoReceived(AppDataSource.manager, poEntity);
              op.status = "Completed";
              op.display_status = "Completed";
            }
          } catch (healErr) {
            console.warn("[JobController] Failed to heal subcontract op after PO received:", healErr);
          }
        }

        operationJobs = operationJobs.map((op) => {
          const subcontracted =
            !!op.is_fully_subcontracted ||
            String(op.status || "").toLowerCase().includes("subcontract");
          const completed =
            String(op.status || "").toLowerCase().includes("complet") ||
            String(op.display_status || "").toLowerCase().includes("complet");
          const linked_po = poByJobId.get(op.id) ?? null;
          let display_status = op.display_status;
          if (subcontracted) {
            display_status = deriveSubcontractOpDisplayStatus(linked_po, { completed });
            if (!completed && isPoPartiallyReceived(linked_po)) {
              display_status = "In Progress";
            }
          }
          return {
            ...op,
            linked_po,
            needs_subcontract_po: subcontracted && !completed && !linked_po,
            display_status,
          };
        });
        (payload as any).operation_jobs = operationJobs;
        (payload as any).job_linked_purchase_orders = allLinkedPos;
        (payload as any).job_linked_grns = allLinkedPos.flatMap((p) =>
          (p.grns || []).map((g) => ({
            id: g.id,
            grn_number: g.grn_number,
            received_date: g.received_date,
            po_id: p.id,
            po_number: p.po_number,
            item_label: g.item_label || p.item_label || null,
            quantity: g.quantity ?? p.item_quantity ?? null,
          }))
        );
        if (allLinkedPos.length > 0) {
          linkedPurchaseOrders = allLinkedPos;
        } else if (payload.sales_order_id) {
          const fromOrder = await poRepo.find({
            where: { salesOrderId: Number(payload.sales_order_id) },
            relations: ["items"],
            order: { id: "DESC" },
          });
          linkedPurchaseOrders = fromOrder
            .filter(
              (p) =>
                (!p.salesOrderItemJobId || Number(p.salesOrderItemJobId) === Number(jobId)) &&
                (!isFullySubcontracted || isSubcontractPo(p))
            )
            .map((p) => {
              const itemSummary = summarizePoItems(p);
            const totals = computeLinkedPoTotals(p);
            return {
              id: p.id,
              po_number: p.poNumber || "",
              status: p.status || "",
              receiving_status: p.receivingStatus || null,
              created_at: p.createdAt ? new Date(p.createdAt).toISOString() : null,
              received_dates: [],
              grns: [],
              items_total: totals.items_total,
              total_cost: totals.total_cost,
              po_type: p.poType || null,
              is_subcontract_po: isSubcontractPo(p),
              item_label: itemSummary.item_label,
              item_quantity: itemSummary.item_quantity || null,
            };
          });
        }
      } catch {
        linkedPurchaseOrders = [];
        (payload as any).job_linked_purchase_orders = [];
        (payload as any).job_linked_grns = [];
      }
      (payload as any).linked_purchase_orders = linkedPurchaseOrders;

      // Free-issue GRNs are not on a PO — merge them into job_linked_grns for job tags (free-issue jobs only).
      try {
        const soiId = job.item?.id;
        if (soiId && isFreeIssueJobDetail) {
          const freeIssueJobIds = Array.from(new Set([
            jobId,
            ...operationJobs
              .map((operation) => Number(operation.id))
              .filter((operationId) => Number.isFinite(operationId) && operationId > 0),
          ]));
          const { GoodsReceipt } = require("../entity/GoodsReceipt");
          const grnRepo = AppDataSource.getRepository(GoodsReceipt);
          const freeGrns = await grnRepo
            .createQueryBuilder("g")
            .where("g.grn_number LIKE :prefix", { prefix: "GRN-FREE-%" })
            .andWhere("g.job_id IN (:...freeIssueJobIds)", { freeIssueJobIds })
            .orderBy("g.id", "DESC")
            .getMany();
          const freeLinked = freeGrns.map((g: any) => ({
            id: g.id,
            grn_number: g.grnNumber || `GRN-${g.id}`,
            received_date: g.receivedDate
              ? String(g.receivedDate).slice(0, 10)
              : g.createdAt
                ? String(g.createdAt).slice(0, 10)
                : null,
            po_id: g.poId || null,
            po_number: "Free Issue",
          }));
          const existing = Array.isArray((payload as any).job_linked_grns)
            ? [...(payload as any).job_linked_grns]
            : [];
          const seen = new Set(existing.map((g: any) => g.id));
          for (const g of freeLinked) {
            if (!seen.has(g.id)) {
              existing.push(g);
              seen.add(g.id);
            }
          }
          if (job.item?.grn_number && !existing.some((g: any) => g.grn_number === job.item.grn_number)) {
            const byNumber = await grnRepo.findOne({
              where: { grnNumber: job.item.grn_number },
            });
            if (byNumber && !seen.has(byNumber.id)) {
              existing.push({
                id: byNumber.id,
                grn_number: byNumber.grnNumber,
                received_date: byNumber.receivedDate
                  ? String(byNumber.receivedDate).slice(0, 10)
                  : null,
                po_id: null,
                po_number: "Free Issue",
              });
            }
          }
          (payload as any).job_linked_grns = existing;
        }
      } catch {
        /* optional */
      }

      if (!isFreeIssueJobDetail) {
        const stripFreeIssueGrn = (g: { grn_number?: string | null; po_number?: string | null }) => {
          const num = String(g.grn_number || "");
          const po = String(g.po_number || "");
          return po !== "Free Issue" && !num.startsWith("GRN-FREE");
        };
        (payload as any).job_linked_grns = (
          (payload as any).job_linked_grns || []
        ).filter(stripFreeIssueGrn);
        (payload as any).job_linked_purchase_orders = (
          (payload as any).job_linked_purchase_orders || []
        ).map((po: any) => ({ ...po, is_blank_po: false }));
        linkedPurchaseOrders = (linkedPurchaseOrders || []).map((po: any) => ({
          ...po,
          is_blank_po: false,
        }));
        (payload as any).linked_purchase_orders = linkedPurchaseOrders;
      }

      const jobLinkedPos = (payload as any).job_linked_purchase_orders || linkedPurchaseOrders || [];
      const vendorLinkedPos = (jobLinkedPos as Array<{ is_blank_po?: boolean; customer_name?: string | null; customerId?: number | null; customer_id?: number | null; status?: string | null; receiving_status?: string | null }>).filter(
        (linked) => !linked.is_blank_po && !linked.customer_name && !linked.customerId && !linked.customer_id
      );
      const notesText = String(job.job_notes || "");
      const closedByBlankReplacement =
        isFreeIssueJobDetail &&
        (sourceType === "subcontract_full" || !!isFullySubcontracted) &&
        String(job.status || "").toLowerCase().includes("complet") &&
        !vendorLinkedPos.some((linked) => isPoFullyReceived(linked)) &&
        (jobLinkedPos as Array<{ is_blank_po?: boolean; status?: string | null; receiving_status?: string | null }>).some(
          (linked) => linked.is_blank_po && isPoFullyReceived(linked)
        ) &&
        (/Fully Subcontracted job completed from GRN/i.test(notesText) ||
          /Subcontracted operation completed from PO receipt/i.test(notesText) ||
          /Subcontracted GRN \(/i.test(notesText));
      if (closedByBlankReplacement) {
        job.status = "Subcontracted Work";
        job.produced_qty = 0;
        job.job_notes = (job.job_notes || "")
          .split("\n\n")
          .filter(
            (line: string) =>
              !line.includes("Subcontracted operation completed from PO receipt") &&
              !line.includes("Fully Subcontracted job completed from GRN") &&
              !line.includes("Awaiting reservation for Sales Order — vendor goods received")
          )
          .join("\n\n");
        try {
          await repo.save(job);
        } catch (reopenErr) {
          console.warn("[Jobs] Could not reopen subcontract job closed by Blank PO receipt:", reopenErr);
        }
      }
      const needsSubcontractPo =
        (sourceType === "subcontract_full" || !!isFullySubcontracted) &&
        !String(job.status || "").toLowerCase().includes("complet") &&
        vendorLinkedPos.filter((linked: any) => Boolean(linked.is_subcontract_po)).length === 0;
      (payload as any).needsSubcontractPo = needsSubcontractPo;

      try {
        const isFreeIssueJob =
          !!job.item?.free_issue || job.sourceType === "free_issue";
        if (isFreeIssueJob) {
          try {
            const { healBlankPoReplacementsForJob } = require("../services/freeIssueMaterialService");
            await healBlankPoReplacementsForJob(jobId);
          } catch (healErr) {
            console.warn("[Jobs] Blank PO replacement heal skipped:", healErr);
          }
        }
        const {
          getComponentConditionHistory,
          getComponentConditionSummary,
          healReserveCoveredDestroyLogs,
        } = require("../services/jobComponentConditionService");
        try {
          await healReserveCoveredDestroyLogs(jobId);
        } catch (healReserveErr) {
          console.warn("[Jobs] Reserve-covered destroy heal skipped:", healReserveErr);
        }
        (payload as any).component_condition_history = await getComponentConditionHistory(jobId);
        (payload as any).component_condition_summary = await getComponentConditionSummary(jobId);
        if (isFreeIssueJobDetail) {
          try {
            const { getFreeIssueAllocationTracker } = require("../services/freeIssueAllocationTrackerService");
            (payload as any).free_issue_allocation_tracker = await getFreeIssueAllocationTracker(jobId);
          } catch (trackerErr) {
            console.warn("[Jobs] Free issue allocation tracker skipped:", trackerErr);
            (payload as any).free_issue_allocation_tracker = null;
          }
        } else {
          (payload as any).free_issue_allocation_tracker = null;
        }
      } catch (conditionErr) {
        console.error("[Jobs] component condition load failed:", conditionErr);
        (payload as any).component_condition_history = [];
        (payload as any).component_condition_summary = [];
      }

      try {
        const st = String(job.status || "").toLowerCase();
        if (
          job.job_type === "Production" &&
          st.includes("partially") &&
          job.item?.id
        ) {
          const ordered = Number(job.ordered_qty || job.item?.quantity || 0);
          const produced = Number(job.produced_qty || 0);
          if (ordered > 0 && produced >= ordered) {
            const completion = await JobStatusSyncService.checkParentJobCompletion(job.item.id);
            if (completion.allComplete && completion.parentJobId) {
              await JobStatusSyncService.updateParentJobStatus(completion.parentJobId);
              const refreshed = await repo.findOne({ where: { id: jobId } });
              if (refreshed?.status) {
                (payload as any).status = refreshed.status;
              }
            }
          }
        }
      } catch (completionHealErr) {
        console.warn("[Jobs] Production completion heal skipped:", completionHealErr);
      }

      return res.json({ ok: true, job: payload });
    } catch (err: any) {
      console.error("[Jobs] getById error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async update(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const repo = AppDataSource.getRepository(SalesOrderItemJob);
      const job = await repo.findOne({
        where: {
          id: jobId,
          // Only allow updating Scheduling jobs through this endpoint
          // Production jobs should use productionJobController
        },
        relations: ["item", "item.salesOrder"]
      });

      // Allow updating Production jobs for basic fields, but scheduling fields should be on Operations
      // Operation jobs (Scheduling type with "Operation:" in notes) can be updated with scheduling fields

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }

      const {
        job_number, status, priority, due_date, produced_qty, shipped_qty, job_notes,
        vendor_id,
        material_cost_actual, labor_cost_actual,
        free_issue_eta,
        // Scheduling fields (for Operation jobs only)
        required_machine_type, scheduling_priority, estimated_setup_time_minutes,
        estimated_runtime_minutes, earliest_start_date, latest_completion_date, can_split,
        dismissed_stock_prompt,
      } = req.body;
      const reserveFromStock = Boolean(req.body?.reserve_from_stock);

      // Check if this is an operation job (Scheduling type with "Operation:" in notes)
      const isOperationJob = job.job_type === "Scheduling" && job.job_notes?.includes("Operation:");
      const previousJobStatus = String(job.status || "");

      if (job_number !== undefined) job.job_number = job_number;
      if (status !== undefined) job.status = status;
      if (priority !== undefined) job.priority = priority;
      if (produced_qty !== undefined) {
        const nextProducedQty = Number(produced_qty);
        const isFreeIssue = job.sourceType === "free_issue" || Boolean(job.item?.free_issue);
        if (nextProducedQty > Number(job.produced_qty || 0)) {
          await assertFreeIssueJobProgressReady(AppDataSource.manager, job.id, isFreeIssue);
        }
        job.produced_qty = nextProducedQty;
      }
      if (shipped_qty !== undefined) job.shipped_qty = Number(shipped_qty);
      if (job_notes !== undefined) job.job_notes = job_notes;
      if (vendor_id !== undefined) {
        job.vendor_id = vendor_id ? Number(vendor_id) : null;
        if (job.item) {
          job.item.vendor_id = job.vendor_id;
          await AppDataSource.getRepository(SalesOrderItem).save(job.item);
        }
        if (job.id) {
          await SubcontractSyncService.syncFromJob(job.id, Boolean(job.is_fully_subcontracted), job.vendor_id);
        }
      }

      if (material_cost_actual !== undefined) job.material_cost_actual = Number(material_cost_actual);
      if (labor_cost_actual !== undefined) job.labor_cost_actual = Number(labor_cost_actual);
      if (dismissed_stock_prompt !== undefined) job.dismissed_stock_prompt = Boolean(dismissed_stock_prompt);

      if (free_issue_eta !== undefined && job.item) {
        job.item.free_issue_eta = free_issue_eta;
        await AppDataSource.getRepository(SalesOrderItem).save(job.item);
      }

      // Scheduling fields - only allow for Operation jobs (not Production jobs)
      if (isOperationJob) {
        if (required_machine_type !== undefined) job.required_machine_type = required_machine_type || null;
        if (scheduling_priority !== undefined) job.scheduling_priority = Number(scheduling_priority) || 0;
        if (estimated_setup_time_minutes !== undefined) job.estimated_setup_time_minutes = estimated_setup_time_minutes ? Number(estimated_setup_time_minutes) : null;
        if (estimated_runtime_minutes !== undefined) job.estimated_runtime_minutes = estimated_runtime_minutes ? Number(estimated_runtime_minutes) : null;
        if (earliest_start_date !== undefined) job.earliest_start_date = earliest_start_date || null;
        if (latest_completion_date !== undefined) job.latest_completion_date = latest_completion_date || null;
        if (can_split !== undefined) job.can_split = Boolean(can_split);

        // Auto-assign to machine if we have a machine type but no assignment exists
        if (req.body.hasOwnProperty("required_machine_type")) {
          try {
            const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
            const existingAssignment = await assignmentRepo.findOne({ where: { job: { id: jobId } }, relations: ["machine"] });

            if (job.required_machine_type) {
              if (!existingAssignment) {
                const machineRepo = AppDataSource.getRepository(Machine);
                const machineName = job.required_machine_type.trim();
                let machine = await machineRepo.findOne({ where: { name: machineName } });
                if (!machine) machine = await machineRepo.findOne({ where: { machineType: machineName } });

                if (machine) {
                  const scheduledStart = job.earliest_start_date ? new Date(job.earliest_start_date + "T00:00:00") : undefined;
                  const newAssignment = assignmentRepo.create({
                    job: job,
                    machine: machine,
                    schedulingStatus: "pending",
                    setupTimeMinutes: job.estimated_setup_time_minutes,
                    estimatedRuntimeMinutes: job.estimated_runtime_minutes,
                    firstOffRequired: Boolean(job.first_off_required),
                    firstOffDurationMinutes: Number(job.first_off_duration_minutes || 0),
                    firstOffCost: Number(job.first_off_cost || 0),
                    firstOffStatus: job.first_off_required ? "pending" : "not_required",
                    assignedQuantity: job.ordered_qty,
                    assignedBy: (req as any).userId || null,
                    ...(scheduledStart && { scheduledStartTime: scheduledStart })
                  });
                  // Note: this will be saved independently. If repo.save(job) below fails, it might be orphaned,
                  // but the job already exists so it's a valid foreign key.
                  const savedAssignment = await assignmentRepo.save(newAssignment);
                  await assignResponsibleForNewAssignments([savedAssignment.id]);
                  console.log(`[Jobs] Auto-assigned operation job ${jobId} to machine ${machine.name} during edit.`);
                }
              } else if (existingAssignment.machine?.name !== job.required_machine_type && existingAssignment.machine?.machineType !== job.required_machine_type) {
                // Assignment exists but machine was changed, update it
                const machineRepo = AppDataSource.getRepository(Machine);
                const machineName = job.required_machine_type.trim();
                let machine = await machineRepo.findOne({ where: { name: machineName } });
                if (!machine) machine = await machineRepo.findOne({ where: { machineType: machineName } });

                if (machine) {
                  existingAssignment.machine = machine;
                  await assignmentRepo.save(existingAssignment);
                  await assignResponsibleForNewAssignments([existingAssignment.id]);
                  console.log(`[Jobs] Updated assignment for operation job ${jobId} to new machine ${machine.name}.`);
                } else {
                  await assignmentRepo.remove(existingAssignment);
                  console.log(`[Jobs] Removed assignment for operation job ${jobId} because new machine ${machineName} was not found.`);
                }
              }
            } else if (existingAssignment) {
              await assignmentRepo.remove(existingAssignment);
              console.log(`[Jobs] Removed assignment for operation job ${jobId} because required_machine_type was cleared.`);
            }
          } catch (autoAssignErr) {
            console.error(`[Jobs] Error auto-assigning during operation edit:`, autoAssignErr);
          }
        }
      } else if (job.job_type === "Production") {
        // Production jobs should not have scheduling fields updated here
        // These fields belong to Operations
        console.log(`[Jobs] Attempted to update scheduling fields on Production Job ${jobId}. These fields should be updated on individual Operations.`);
      }

      const material = Number(job.material_cost_actual || 0);
      const labor = Number(job.labor_cost_actual || 0);
      const totalCost = material + labor;
      job.total_cost_actual = totalCost;

      const itemPrice = Number(job.item?.price || 0);
      const itemQuantity = Number(job.item?.quantity || 0);
      const itemRevenue = itemPrice * itemQuantity;

      const margin = itemRevenue - totalCost;
      job.margin_actual = margin;

      await repo.save(job);

      // Pending → In Progress: ensure leave hierarchy assigns next available machinist
      const movedToInProgress =
        status !== undefined &&
        /in\s*progress/i.test(String(job.status || "")) &&
        !/in\s*progress/i.test(previousJobStatus);
      if (movedToInProgress) {
        try {
          const related = await AppDataSource.getRepository(JobScheduleAssignment).find({
            where: { job: { id: jobId } },
            select: ["id"],
          });
          await assignResponsibleForNewAssignments(related.map((a) => a.id));
        } catch (leaveErr) {
          console.warn("[Jobs] leave reassignment on In Progress skipped:", leaveErr);
        }
      }

      // When Production job is completed via status update: await explicit FG reserve
      if (
        job.job_type === "Production" &&
        job.status === "Completed" &&
        job.inventory_reserved_at == null
      ) {
        try {
          const { markProductionJobAwaitingFinishedGoodsReserve } = require("../services/finishedGoodsAwaitingReserve");
          await markProductionJobAwaitingFinishedGoodsReserve(jobId);
        } catch (invErr: any) {
          console.error("[Jobs] Awaiting-reserve mark on completion failed:", invErr);
        }
      }

      // Automatically sync Sales Order status when job is completed
      if (job.status === "Completed" && job.item?.salesOrder?.id) {
        try {
          const { SalesOrderStatusSyncService } = require("../services/salesOrderStatusSyncService");
          await SalesOrderStatusSyncService.syncOnAllJobsComplete(job.item.salesOrder.id);
        } catch (syncErr) {
          console.warn("[Jobs] Auto-sync Sales Order completion failed:", syncErr);
        }
      }

      // Auto-persist computed dates for Production jobs: update all operation jobs with earliest/latest dates
      if (job.job_type === "Production" && job.item?.id) {
        const dueDateStr = job.due_date || job.item?.production_due_date;
        if (dueDateStr) {
          try {
            const allJobsForItem = await repo.find({
              where: { item: { id: job.item.id } },
              order: { created_at: "ASC" },
            });
            const opJobs = allJobsForItem.filter(
              (op) =>
                op.id !== job.id &&
                op.job_type === "Scheduling" &&
                op.job_notes?.includes("Operation:")
            );
            if (opJobs.length > 0) {
              const totalSetup = opJobs.reduce((s, o) => s + (Number(o.estimated_setup_time_minutes) || 0), 0);
              const totalRuntime = opJobs.reduce((s, o) => s + (Number(o.estimated_runtime_minutes) || 0), 0);
              const { earliest_start_date: compEarliest, latest_completion_date: compLatest } =
                computeSchedulingDates(dueDateStr, totalSetup, totalRuntime);
              for (const op of opJobs) {
                op.earliest_start_date = compEarliest;
                op.latest_completion_date = compLatest;
              }
              await repo.save(opJobs);
            }
          } catch (err: any) {
            console.warn("[Jobs] Failed to auto-persist operation dates:", err);
          }
        }
      }

      const userId = (req as any).userId || null;
      await broadcastJobNotification(job, "updated", userId);

      // Get component breakdown for cost calculation
      let componentBreakdownWithPrices: any[] = [];
      if (job.item?.itemId) {
        try {
          const availability = await JobComponentAvailabilityService.checkComponentAvailability(jobId);
          componentBreakdownWithPrices = availability.components || [];
          // Fetch component items to get their prices
          const itemRepo = AppDataSource.getRepository(Item);
          for (const comp of componentBreakdownWithPrices) {
            if (!comp.componentPrice) {
              const componentItem = await itemRepo.findOne({ where: { id: comp.componentItemId } });
              if (componentItem) {
                comp.componentPrice = componentItem.perUnitPrice || 0;
              }
            }
          }
        } catch (err) {
          console.warn(`[Jobs] Failed to get component breakdown for cost calculation:`, err);
        }
      }

      // Get operation jobs for labor cost calculation
      let operationJobsForCost: any[] = [];
      if (job.job_type === "Production" && job.item?.id) {
        const allJobsForItem = await repo.find({
          where: { item: { id: job.item.id } },
          order: { created_at: "ASC" },
        });
        operationJobsForCost = allJobsForItem
          .filter((op) =>
            op.id !== job.id &&
            op.job_type === "Scheduling" &&
            op.job_notes?.includes("Operation:")
          )
          .map((op) => ({
            setup_time_minutes: op.estimated_setup_time_minutes,
            runtime_minutes: op.estimated_runtime_minutes,
          }));
      }

      const financials = await calculateFinancials(
        job,
        itemPrice,
        itemQuantity,
        componentBreakdownWithPrices,
        operationJobsForCost
      );

      return res.json({
        ok: true,
        message: "Job updated successfully",
        job: {
          ...job,
          ...financials
        }
      });
    } catch (err: any) {
      console.error("[Jobs] update error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Reorder jobs by scheduling_priority. Director only. */
  async reorder(req: Request, res: Response) {
    try {
      const { jobIds } = req.body as { jobIds?: number[] };
      if (!Array.isArray(jobIds) || jobIds.length === 0) {
        return res.status(400).json({ ok: false, message: "jobIds array is required" });
      }
      const repo = AppDataSource.getRepository(SalesOrderItemJob);
      // Assign scheduling_priority: first in list = highest priority (e.g. 1000, 999, 998...)
      const basePriority = 1000;
      for (let i = 0; i < jobIds.length; i++) {
        const jobId = Number(jobIds[i]);
        const job = await repo.findOne({ where: { id: jobId } });
        if (job) {
          job.scheduling_priority = basePriority - i;
          await repo.save(job);
        }
      }
      return res.json({ ok: true, message: "Jobs reordered successfully" });
    } catch (err: any) {
      console.error("[Jobs] reorder error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async remove(req: Request, res: Response) {
    const jobId = Number(req.params.jobId);
    if (Number.isFinite(jobId)) {
      const { getDimensionalJobDeleteBlockMessage } = await import(
        "../services/dimensionalInspection/jobDeleteGuard"
      );
      const blockMsg = await getDimensionalJobDeleteBlockMessage(jobId);
      if (blockMsg) {
        return res.status(409).json({ ok: false, message: blockMsg });
      }
    }
    return res.status(400).json({
      ok: false,
      message: "Jobs cannot be deleted from the system.",
    });
  },

  async checkComponentAvailability(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const availability = await JobComponentAvailabilityService.checkComponentAvailability(jobId);
      return res.json({ ok: true, availability });
    } catch (err: any) {
      console.error("[Jobs] checkComponentAvailability error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async checkComponentReplacement(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const itemId = Number(req.query.itemId);
      if (!itemId || !jobId) {
        return res.status(400).json({ ok: false, message: "jobId and itemId are required" });
      }
      const { checkComponentReplacementStock } = require("../services/jobComponentConditionService");
      const result = await checkComponentReplacementStock(jobId, itemId);
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      console.error("[Jobs] checkComponentReplacement error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async submitComponentCondition(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { reusable, destroyed, haltJob, assignmentId } = req.body || {};
      const { submitComponentCondition } = require("../services/jobComponentConditionService");
      const actorUserId = (req as any).userId || null;
      const result = await submitComponentCondition(jobId, { reusable, destroyed, haltJob, assignmentId }, actorUserId);
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      console.error("[Jobs] submitComponentCondition error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getPendingReusable(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const jobFlags = await jobRepo.findOne({
        where: { id: jobId },
        relations: ["item"],
      });
      if (
        jobFlags?.sourceType === "free_issue" ||
        Boolean(jobFlags?.item?.free_issue)
      ) {
        return res.json({ ok: true, pending: false, summary: [] });
      }
      const {
        hasPendingReusableEligible,
        getComponentConditionSummary,
      } = require("../services/jobComponentConditionService");
      const { isJobReusableEligible } = require("../constants/inventoryCategories");
      const pending = await hasPendingReusableEligible(jobId);
      const summary = pending
        ? (await getComponentConditionSummary(jobId)).filter(
            (r: any) =>
              (r.isReusableEligible ||
                isJobReusableEligible({
                  inventory_category: r.inventoryCategory,
                  tooling_regrindable: r.tooling_regrindable,
                  consumables_reorderable: r.consumables_reorderable,
                })) &&
              Number(r.warehouseRemainingOnJob ?? 0) > 0 &&
              r.inventoryCategory !== "Raw Material"
          )
        : [];
      return res.json({ ok: true, pending, summary });
    } catch (err: any) {
      console.error("[Jobs] getPendingReusable error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async returnAllReusableEligible(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { returnAllRemainingReusableEligible } = require("../services/jobComponentConditionService");
      const actorUserId = (req as any).userId || null;
      const result = await returnAllRemainingReusableEligible(jobId, actorUserId);
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      console.error("[Jobs] returnAllReusableEligible error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async recordReplacementDecision(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { componentItemId, replacementRequired, notes, assignmentId } = req.body || {};
      const { recordReplacementDecision } = require("../services/jobComponentConditionService");
      const actorUserId = (req as any).userId || null;
      const result = await recordReplacementDecision(
        jobId,
        {
          componentItemId: Number(componentItemId),
          replacementRequired: Boolean(replacementRequired),
          notes,
          assignmentId: assignmentId ? Number(assignmentId) : undefined,
        },
        actorUserId
      );
      return res.json(result);
    } catch (err: any) {
      console.error("[Jobs] recordReplacementDecision error", err);
      return res.status(400).json({ ok: false, message: err.message });
    }
  },

  async getFreeIssueAllocationTracker(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { getFreeIssueAllocationTracker } = require("../services/freeIssueAllocationTrackerService");
      const tracker = await getFreeIssueAllocationTracker(jobId);
      if (!tracker) {
        return res.status(404).json({ ok: false, message: "Free issue allocation tracker not available for this job." });
      }
      return res.json({ ok: true, tracker });
    } catch (err: any) {
      console.error("[Jobs] getFreeIssueAllocationTracker error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async allocateFreeIssueReplacement(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { componentItemId, quantity, quantityToAdd, notes, replacements } = req.body || {};
      const actorUserId = (req as any).userId || null;

      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const job = await jobRepo.findOne({
        where: { id: jobId },
        relations: ["item"],
      });
      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }
      if (!job.item?.id) {
        return res.status(400).json({ ok: false, message: "Sales order line not linked to this job." });
      }

      const items: Array<{ itemId: number; qtyToAdd: number }> = [];
      if (Array.isArray(replacements) && replacements.length > 0) {
        for (const r of replacements) {
          if (!r.componentItemId) continue;
          const qtyToAdd = Number(
            r.quantityToAdd ??
              (r.quantityToAllocate != null
                ? r.quantityToAllocate
                : r.quantity != null
                  ? r.quantity
                  : 0)
          );
          if (qtyToAdd > 0) {
            items.push({ itemId: Number(r.componentItemId), qtyToAdd });
          }
        }
      } else if (componentItemId) {
        const qtyToAdd = Math.max(0, Number(quantityToAdd ?? quantity ?? 0));
        if (qtyToAdd > 0) {
          items.push({
            itemId: Number(componentItemId),
            qtyToAdd,
          });
        }
      }

      if (items.length === 0) {
        return res.status(400).json({
          ok: false,
          message: "componentItemId and a positive quantityToAdd are required.",
        });
      }

      const { User } = require("../entity/User");
      const userRepo = AppDataSource.getRepository(User);
      const actor = actorUserId ? await userRepo.findOne({ where: { id: actorUserId } }) : null;
      const actorName = actor?.fullName || actor?.username || "Admin";

      const { allocateFreeIssueReplacementAndUnlock } = require("../services/freeIssueMaterialService");
      await AppDataSource.transaction(async (manager) => {
        await allocateFreeIssueReplacementAndUnlock(
          manager,
          jobId,
          job.item!.id,
          items,
          actorName,
          notes
        );
      });

      return res.json({
        ok: true,
        message: "Replacement allocated to job. Blocked operations can now be unlocked.",
      });
    } catch (err: any) {
      console.error("[Jobs] allocateFreeIssueReplacement error", err);
      return res.status(400).json({ ok: false, message: err.message });
    }
  },

  /** Submit tool condition confirmation: deduct damaged tools/other items from inventory */
  async submitToolCondition(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { toolConditions } = req.body as { toolConditions?: Array<{ componentItemId: number; requiredQuantity: number; condition: "usable" | "damaged" }> };

      if (!Array.isArray(toolConditions) || toolConditions.length === 0) {
        return res.json({ ok: true, damagedItems: [] });
      }

      const result = await submitToolCondition(jobId, toolConditions);
      return res.json({
        ok: true,
        damagedItems: result.damagedItems,
        returnedItems: result.returnedItems || [],
      });
    } catch (err: any) {
      console.error("[Jobs] submitToolCondition error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async convertToProduction(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const repo = AppDataSource.getRepository(SalesOrderItemJob);
      const job = await repo.findOne({
        where: { id: jobId },
        relations: ["item"],
      });

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }

      // Check if all components are available
      const availability = await JobComponentAvailabilityService.checkComponentAvailability(jobId);

      if (!availability.allComponentsAvailable) {
        return res.status(400).json({
          ok: false,
          message: "Cannot convert to Production: Not all components are in stock",
          availability,
        });
      }

      // Update job type to Production
      job.job_type = "Production";
      await repo.save(job);

      // Create notification
      const userId = (req as any).userId || null;
      const userRepo = AppDataSource.getRepository(User);
      const notificationRepo = AppDataSource.getRepository(Notification);
      const users = await userRepo.find({ select: ["id", "fullName"] });

      if (users.length > 0) {
        const actor = users.find((u) => u.id === userId);
        const actorName = actor?.fullName || "Someone";
        const message = `✅ Job #${job.id} converted to Production by ${actorName}: All components in stock!`;

        const payloads = users.map((user) =>
          notificationRepo.create({
            userId: user.id,
            message,
            type: "job_ready",
            icon: "✅",
            meta: { jobId: job.id, action: "converted_to_production" },
          })
        );
        await notificationRepo.save(payloads);
      }

      return res.json({
        ok: true,
        message: "Job converted to Production successfully",
        job: {
          id: job.id,
          job_type: job.job_type,
        },
      });
    } catch (err: any) {
      console.error("[Jobs] convertToProduction error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /**
   * When finished goods are already in stock, the Production job is created with ordered_qty=0
   * (warehouse-only path). If the user declines "ship from stock", reset to a normal manufacturing
   * job: full SO quantity, fresh operation jobs from routing, then caller should allocate resources.
   */
  async prepareManufacturingDespiteStock(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const repo = AppDataSource.getRepository(SalesOrderItemJob);
      const job = await repo.findOne({
        where: { id: jobId },
        relations: ["item"],
      });

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }
      if (job.job_type !== "Production") {
        return res.status(400).json({
          ok: false,
          message: "Only Production jobs can switch from warehouse-only to manufacturing",
        });
      }
      if (String(job.status || "").toLowerCase() === "completed") {
        return res.status(400).json({ ok: false, message: "Job is already completed" });
      }
      if (job.is_fully_subcontracted) {
        return res.status(400).json({
          ok: false,
          message: "Fully subcontracted jobs cannot use this manufacturing flow",
        });
      }
      const itemEntity = job.item;
      if (!itemEntity) {
        return res.status(400).json({ ok: false, message: "Job has no sales order item" });
      }

      const soQty = Number(itemEntity.quantity ?? 0);
      if (soQty <= 0) {
        return res.status(400).json({
          ok: false,
          message: "Sales order line quantity must be greater than zero",
        });
      }

      if (Number(job.ordered_qty) !== 0) {
        return res.status(400).json({
          ok: false,
          message:
            "This job already has a manufacturing quantity. Adjust quantities on the job page if needed.",
        });
      }

      const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
      const { RoutingService } = require("../services/routingService");

      await AppDataSource.transaction(async (manager) => {
        const allocations = await manager.find(JobMaterialAllocation, { where: { jobId } }) as any[];
        for (const alloc of allocations) {
          try {
            await InventoryService.deallocateFromBatch(manager, jobId, alloc.id);
          } catch (deErr) {
            console.warn(`[Jobs] prepareManufacturingDespiteStock: deallocate ${alloc.id}`, deErr);
          }
        }

        const jRepo = manager.getRepository(SalesOrderItemJob);
        const children = await jRepo.find({ where: { parentJobId: jobId } });
        const opChildren = children.filter(
          (c) => c.job_type === "Scheduling" && c.job_notes?.includes("Operation:")
        );
        if (opChildren.length) {
          await jRepo.remove(opChildren);
        }

        const fresh = await jRepo.findOne({ where: { id: jobId }, relations: ["item"] });
        if (!fresh || !fresh.item) {
          throw new Error("Job not found after resetting child operations");
        }

        fresh.ordered_qty = soQty;
        fresh.produced_qty = 0;
        fresh.dismissed_stock_prompt = true;
        fresh.resourcesAllocated = false;
        fresh.allocationDate = null;
        await jRepo.save(fresh);

        const catalogId = fresh.item.itemId;
        if (catalogId) {
          const hasRouting = await RoutingService.checkRoutingExists(catalogId);
          if (hasRouting) {
            await RoutingService.createOperationJobsFromRouting(fresh.item.id, soQty, fresh);
          }
        }
      });

      const updated = await repo.findOne({ where: { id: jobId }, relations: ["item"] });

      return res.json({
        ok: true,
        message: "Job is ready for manufacturing with full order quantity",
        job: {
          id: updated!.id,
          ordered_qty: updated!.ordered_qty,
          produced_qty: updated!.produced_qty,
          dismissed_stock_prompt: updated!.dismissed_stock_prompt,
          job_type: updated!.job_type,
          resources_allocated: updated!.resourcesAllocated,
        },
      });
    } catch (err: any) {
      console.error("[Jobs] prepareManufacturingDespiteStock error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async toggleResourceAllocation(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { allocate } = req.body; // true to allocate, false to unallocate

      const repo = AppDataSource.getRepository(SalesOrderItemJob);
      const inventoryRepo = AppDataSource.getRepository(ItemInventory);

      const job = await repo.findOne({
        where: { id: jobId },
        relations: ["item"],
      });

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }

      // Try to find catalog item (stock jobs, SO line link, or title match)
      let catalogItemId: number | null = job.catalogItemId || job.item?.itemId || null;

      if (!catalogItemId && job.item?.itemTitle) {
        // Try to find by matching itemTitle with itemName
        const itemRepo = AppDataSource.getRepository(Item);
        const matchingItem = await itemRepo.findOne({
          where: { itemName: job.item.itemTitle },
        });
        if (matchingItem) {
          catalogItemId = matchingItem.id;
          console.log(`[Jobs] Resource allocation - Found catalog item by title match: ${catalogItemId} (${matchingItem.itemName})`);
        }
      }

      if (allocate) {
        const validation = await JobSnapshotService.validateForInProgress(job, catalogItemId);
        if (!validation.ok) {
          return res.status(400).json({ ok: false, message: validation.message });
        }
      }

      if (!catalogItemId) {
        return res.status(400).json({
          ok: false,
          message: "Cannot move job to In Progress: Item must be linked to a master catalog item first.",
        });
      }

      // Get BOM component requirements
      let componentDemand = await BOMExplosionService.explodeBOMForJob(jobId);
      if (componentDemand.length === 0 && job.item?.free_issue) {
        const itemRepo = AppDataSource.getRepository(Item);
        const catalogItem = await itemRepo.findOne({ where: { id: catalogItemId } });
        componentDemand = [
          {
            componentItemId: catalogItemId,
            totalDemand: Number(job.ordered_qty || job.item.quantity || 1),
            componentItem: (catalogItem || { itemName: job.item.itemTitle || "Free Issue Item" }) as any as Item,
            jobId,
            unitOfMeasure: catalogItem?.unit_of_measure || null,
            quantityPerUnit: 1,
          }
        ];
      }

      if (componentDemand.length === 0) {
        if (!job.item?.free_issue && job.sourceType !== "reserved") {
          return res.status(400).json({
            ok: false,
            message: "Cannot move job to In Progress: BOM components must be created/defined first.",
          });
        }

        job.resourcesAllocated = allocate;
        job.allocationDate = allocate ? new Date() : null;
        if (allocate && job.status !== "Completed") {
          job.status = "In Progress";
        } else if (!allocate && job.status !== "Completed") {
          job.status = "Pending";
        }
        await repo.save(job);

        // Check and generate routing operations if they exist
        let routingOperations: any[] = [];
        let operationJobs: any[] = [];
        let hasRouting = false;

        const routingItemId = catalogItemId || job.item?.itemId || job.item?.id;
        if (allocate && routingItemId) {
          try {
            const routingRepo = AppDataSource.getRepository(Routing);
            routingOperations = await routingRepo.find({
              where: { itemId: routingItemId },
              order: { operationSequence: "ASC" },
            });
            hasRouting = routingOperations.length > 0;
            if (hasRouting && job.item?.id) {
              operationJobs = await RoutingService.createOperationJobsFromRouting(
                job.item.id,
                job.ordered_qty || job.item.quantity || 1,
                job
              );
            }
          } catch (routErr) {
            console.warn("[JobController] Failed to auto-create operations for free issue/reserved item:", routErr);
          }
        }

        return res.json({
          ok: true,
          message: allocate
            ? "Job marked as ready for production."
            : "Resources unallocated successfully",
          allocated: job.resourcesAllocated,
          results: [],
          hasRouting,
          routingOperationsCount: routingOperations.length,
          operationJobsCreated: operationJobs.length,
        });
      }

      // Process each component within a transaction (rollback on any failure)
      const allocationResults: Array<{
        componentItemId: number;
        componentItemName: string;
        quantity: number;
        success: boolean;
        error?: string;
      }> = [];

      try {
        await AppDataSource.transaction(async (tx) => {
          const txInventoryRepo = tx.getRepository(ItemInventory);
          const txRepo = tx.getRepository(SalesOrderItemJob);

          const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
          const {
            resolveFreeIssueMaterialJobId,
            getFreeIssueScopedJobIds,
          } = require("../services/freeIssueMaterialService");
          const unbatchedNoteLines: string[] = [];
          const isFiJob = !!job.item?.free_issue || job.sourceType === "free_issue";
          const materialJobId = isFiJob
            ? await resolveFreeIssueMaterialJobId(jobId, tx)
            : jobId;
          const scopedJobIds = isFiJob
            ? await getFreeIssueScopedJobIds(tx, materialJobId)
            : [jobId];
          const allocJobIds = [
            ...new Set([jobId, materialJobId, ...scopedJobIds].filter((id) => Number(id) > 0)),
          ];

          for (const demand of componentDemand) {
            const componentItemId = demand.componentItemId;
            // Round to 4 decimal places to avoid floating point precision issues in inventory checks
            const requiredQty = Math.round(demand.totalDemand * 10000) / 10000;
            const componentName = demand.componentItem?.itemName || "component";

            try {
              if (allocate) {
                const manualAllocations = (await tx.find(JobMaterialAllocation, {
                  where: { jobId: In(allocJobIds), itemId: componentItemId },
                })) as any[];
                const totalManuallyAllocated = manualAllocations.reduce(
                  (sum, a) => sum + Number(a.quantityAllocated || 0),
                  0
                );

                const explicitWarehouseOnly = !isFiJob;

                if (totalManuallyAllocated + 1e-9 >= requiredQty) {
                  console.log(
                    `[JobController] Job ${jobId} Item ${componentItemId}: confirmed ` +
                      `allocation(s) (${totalManuallyAllocated}/${requiredQty}) across jobs [${allocJobIds.join(",")}]`
                  );
                } else if (explicitWarehouseOnly) {
                  throw new Error(
                    `Insufficient material assigned for ${componentName}. ` +
                      `On job: ${totalManuallyAllocated}/${requiredQty}. ` +
                      `Use Assign Material in Stock Allocation Details to choose GRN batches or warehouse stock before allocating resources.`
                  );
                } else if (manualAllocations.length > 0) {
                  const remainder = requiredQty - totalManuallyAllocated;
                  assertWarehouseMaterialAllocationAllowed(job, {
                    catalogItemId: componentItemId,
                  });
                  if (!warehouseOnHandAllowedForJob(job, componentItemId)) {
                    const fifoGrnOnly = await InventoryService.autoAllocateFIFO(
                      tx,
                      materialJobId,
                      componentItemId,
                      remainder
                    );
                    if (fifoGrnOnly.allocated < remainder - 1e-9) {
                      throw new Error(
                        `Insufficient customer GRN stock for ${componentName}. ` +
                          `On job: ${totalManuallyAllocated}/${requiredQty}. Warehouse material cannot be used on this job type.`
                      );
                    }
                  } else {
                    const fifo = await InventoryService.autoAllocateFIFO(
                      tx,
                      jobId,
                      componentItemId,
                      remainder
                    );
                    if (fifo.unbatchedAllocated > 0) {
                      unbatchedNoteLines.push(
                        `Allocated ${fifo.unbatchedAllocated} of ${componentName} from warehouse on-hand (no GRN recorded).`
                      );
                    }
                    if (fifo.allocated < remainder - 1e-9) {
                      throw new Error(
                        `Insufficient stock for ${componentName}. Allocated ${totalManuallyAllocated + fifo.allocated}/${requiredQty} (GRN + on-hand).`
                      );
                    }
                  }
                } else {
                  assertWarehouseMaterialAllocationAllowed(job, {
                    catalogItemId: componentItemId,
                  });
                  if (!warehouseOnHandAllowedForJob(job, componentItemId)) {
                    const fifoGrnOnly = await InventoryService.autoAllocateFIFO(
                      tx,
                      materialJobId,
                      componentItemId,
                      requiredQty
                    );
                    if (fifoGrnOnly.allocated < requiredQty - 1e-9) {
                      throw new Error(
                        `Insufficient customer GRN stock for ${componentName}. Warehouse material cannot be used on this job type.`
                      );
                    }
                  } else {
                    const fifo = await InventoryService.autoAllocateFIFO(
                      tx,
                      jobId,
                      componentItemId,
                      requiredQty
                    );

                    if (fifo.unbatchedAllocated > 0) {
                      unbatchedNoteLines.push(
                        `Allocated ${fifo.unbatchedAllocated} of ${componentName} from warehouse on-hand (no GRN recorded).`
                      );
                    }
                    if (fifo.allocated < requiredQty - 1e-9) {
                      throw new Error(
                        `Insufficient stock for ${componentName}. Allocated ${fifo.allocated}/${requiredQty} from GRN batches and warehouse on-hand.`
                      );
                    }
                  }
                }
              } else {
                // UNALLOCATE
                const existingAllocations = await tx.find(JobMaterialAllocation, {
                  where: { jobId, itemId: componentItemId }
                }) as any[];
                for (const alloc of existingAllocations) {
                  await InventoryService.deallocateFromBatch(tx, jobId, alloc.id);
                }

                // Also handle the legacy case (where there were no JobMaterialAllocation records)
                // If no batch records found, still do the global restore to be safe
                if (existingAllocations.length === 0) {
                  let inventory = await txInventoryRepo.findOne({
                    where: { itemId: componentItemId, locationId: IsNull() },
                    lock: { mode: "pessimistic_write" }
                  });
                  if (inventory) {
                    inventory.quantityReserved = Math.max(0, (Number(inventory.quantityReserved) || 0) - requiredQty);
                    inventory.quantityOnHand = (Number(inventory.quantityOnHand) || 0) + requiredQty;
                    inventory.quantityAvailable = Math.max(0, inventory.quantityOnHand - inventory.quantityReserved);
                    await txInventoryRepo.save(inventory);
                  }
                }
              }

              allocationResults.push({
                componentItemId,
                componentItemName: demand.componentItem?.itemName || "Unknown",
                quantity: requiredQty,
                success: true,
              });
            } catch (err: any) {
              allocationResults.push({
                componentItemId,
                componentItemName: demand.componentItem?.itemName || "Unknown",
                quantity: requiredQty,
                success: false,
                error: err.message,
              });
            }
          }

          const allSuccessLocal = allocationResults.every((r) => r.success);
          if (allocate && !allSuccessLocal) {
            // Force transaction rollback so partial deductions don't stick
            throw new Error(
              allocationResults.find((r) => !r.success)?.error || "ALLOCATION_FAILED"
            );
          }

          job.resourcesAllocated = allocate ? allSuccessLocal : false;
          job.allocationDate = job.resourcesAllocated ? new Date() : null;
          const txJob = await tx.getRepository(SalesOrderItemJob).findOne({ where: { id: jobId }, relations: ["item"] });
          if (txJob) {
            txJob.resourcesAllocated = job.resourcesAllocated;
            txJob.allocationDate = job.allocationDate;
            if (allocate && allSuccessLocal) {
              if (txJob.status !== "Completed") {
                txJob.status = "In Progress";
              }
            } else if (!allocate) {
              if (txJob.status !== "Completed") {
                txJob.status = "Pending";
              }
            }
            if (allocate && allSuccessLocal && unbatchedNoteLines.length > 0) {
              const stamp = new Date().toISOString().slice(0, 19).replace("T", " ");
              const block = `[Resource allocation ${stamp}]\n${unbatchedNoteLines.join("\n")}`;
              txJob.job_notes = txJob.job_notes?.trim()
                ? `${txJob.job_notes.trim()}\n\n${block}`
                : block;
            }
            await tx.getRepository(SalesOrderItemJob).save(txJob);
          }
        });
      } catch (txErr: any) {
        if (
          txErr?.message === "ALLOCATION_FAILED" ||
          txErr?.message?.includes("Insufficient") ||
          txErr?.message?.includes("batch stock")
        ) {
          return res.status(400).json({
            ok: false,
            message: txErr.message === "ALLOCATION_FAILED"
              ? "Some components could not be allocated. No changes were made."
              : txErr.message,
            results: allocationResults,
          });
        }
        throw txErr;
      }

      const allSucceeded = allocationResults.every((r) => r.success);

      // Reload job for subsequent logic
      const jobReloaded = await repo.findOne({ where: { id: jobId }, relations: ["item"] });
      if (jobReloaded) {
        job.resourcesAllocated = jobReloaded.resourcesAllocated;
        job.allocationDate = jobReloaded.allocationDate;
      }

      // ✅ NEW: If allocating resources to a Production Job and all components are available, create operation jobs
      let routingOperations: any[] = [];
      let operationJobs: any[] = [];
      let hasRouting = false;

      if (allocate && job.job_type === "Production" && allSucceeded) {
        try {
          const routingRepo = AppDataSource.getRepository(Routing);

          // Get routing operations BEFORE creating jobs
          // Use catalogItemId (may be from direct link or matching)
          const routingItemId = catalogItemId || job.item.itemId;
          if (!routingItemId) {
            console.warn(`[Job] Cannot create operations: no catalog item ID found for job ${job.id}`);
            return res.json({
              ok: true,
              message: "Resources allocated successfully, but no catalog item found to create operations",
              job: {
                id: job.id,
                resourcesAllocated: job.resourcesAllocated,
                allocationDate: job.allocationDate,
              },
              results: allocationResults,
              warning: "No catalog item found. Link the item to catalog to create operation jobs.",
            });
          }

          routingOperations = await routingRepo.find({
            where: { itemId: routingItemId },
            order: { operationSequence: "ASC" },
          });
          hasRouting = routingOperations.length > 0;

          if (!hasRouting) {
            console.warn(`[Job] No routing operations defined for item ${routingItemId} (Job #${job.id}). Operations will not be created.`);
            // Still return success, but log the warning
            return res.json({
              ok: true,
              message: "Resources allocated successfully, but no routing operations found for this item",
              job: {
                id: job.id,
                resourcesAllocated: job.resourcesAllocated,
                allocationDate: job.allocationDate,
              },
              results: allocationResults,
              warning: "No routing operations defined for this item. Please add routing operations in the item details to create operation jobs.",
            });
          }

          // Calculate operation details
          const operationDetails = routingOperations.map((op) => ({
            sequence: op.operationSequence,
            name: op.operationName,
            machineType: op.machineType,
            setupTime: op.setupTimeMinutes,
            runtimePerUnit: Number(op.runtimePerUnitMinutes),
            totalTime: op.setupTimeMinutes + (Number(op.runtimePerUnitMinutes) * job.ordered_qty),
          }));

          console.log(`[Job] Creating ${routingOperations.length} operation jobs for Production Job #${job.id} (Item: ${job.item.itemId}, SalesOrderItem ID: ${job.item.id}, Quantity: ${job.ordered_qty})`);

          // Create operation jobs
          try {
            operationJobs = await RoutingService.createOperationJobsFromRouting(
              job.item.id,
              job.ordered_qty,
              job
            );

            console.log(`[Job] RoutingService.createOperationJobsFromRouting returned ${operationJobs.length} operation job(s)`);

            if (operationJobs.length === 0) {
              console.warn(`[Job] No operation jobs were created for Job #${job.id}. This may indicate existing operations or an error.`);
              // Check if operations already exist - use a fresh query to avoid caching
              const existingOpsCheck = await repo
                .createQueryBuilder("job")
                .where("job.sales_order_item_id = :itemId", { itemId: job.item.id })
                .andWhere("job.job_type = :jobType", { jobType: "Scheduling" })
                .getMany();

              console.log(`[Job] Query for existing operations found ${existingOpsCheck.length} Scheduling jobs for SalesOrderItem ${job.item.id}`);

              const existingOps = existingOpsCheck.filter(op => {
                const isOperation = op.id !== job.id && op.job_notes?.includes("Operation:");
                if (isOperation) {
                  console.log(`[Job] Found existing operation job: ID=${op.id}, Notes="${op.job_notes}"`);
                }
                return isOperation;
              });

              console.log(`[Job] Filtered to ${existingOps.length} existing operation jobs for SalesOrderItem ${job.item.id}`);

              if (existingOps.length > 0) {
                operationJobs = existingOps;
                console.log(`[Job] Using existing operation jobs: ${operationJobs.map(op => op.id).join(', ')}`);
              } else {
                // Operations should have been created but weren't found - verify by querying again
                console.error(`[Job] ERROR: Expected to find operation jobs but none were found. Checking database directly...`);
                // Force a fresh query without cache
                const freshCheck = await AppDataSource.manager
                  .createQueryBuilder(SalesOrderItemJob, "job")
                  .where("job.sales_order_item_id = :itemId", { itemId: job.item.id })
                  .andWhere("job.job_type = :jobType", { jobType: "Scheduling" })
                  .getMany();
                console.log(`[Job] Fresh query found ${freshCheck.length} Scheduling jobs`);
                freshCheck.forEach(op => {
                  console.log(`[Job] Job ID=${op.id}, Type=${op.job_type}, Notes="${op.job_notes}", ItemID=${op.item?.id}`);
                });
              }
            } else {
              console.log(`[Job] Successfully created ${operationJobs.length} operation jobs after resource allocation for Job #${job.id}`);
            }

            // Set earliest_start_date and latest_completion_date on all operation jobs from production due date
            const dueDateStr = job.due_date || job.item?.production_due_date;
            if (dueDateStr && operationJobs.length > 0) {
              try {
                const totalSetup = operationJobs.reduce((s, o) => s + (Number(o.estimated_setup_time_minutes) || 0), 0);
                const totalRuntime = operationJobs.reduce((s, o) => s + (Number(o.estimated_runtime_minutes) || 0), 0);
                const { earliest_start_date: compEarliest, latest_completion_date: compLatest } =
                  computeSchedulingDates(dueDateStr, totalSetup, totalRuntime);
                for (const op of operationJobs) {
                  op.earliest_start_date = compEarliest;
                  op.latest_completion_date = compLatest;
                }
                await repo.save(operationJobs);
                console.log(`[Job] Set earliest_start_date=${compEarliest}, latest_completion_date=${compLatest} on ${operationJobs.length} operation jobs`);
              } catch (err: any) {
                console.warn("[Job] Failed to set operation dates during allocation:", err);
              }
            }

            // Auto-assign each operation job to its matching machine
            if (operationJobs.length > 0) {
              await autoAssignOperationsToMatchingMachines(operationJobs, (req as any).userId);
            }
          } catch (routingErr: any) {
            console.error(`[Job] ERROR creating operation jobs for Job #${job.id}:`, routingErr);
            console.error(`[Job] Error message:`, routingErr?.message);
            console.error(`[Job] Error stack:`, routingErr?.stack);
            // Don't fail the allocation, but log the error and return a warning
            operationJobs = [];

            // Return with warning about operation creation failure
            return res.json({
              ok: true,
              message: "Resources allocated successfully, but failed to create operation jobs",
              job: {
                id: job.id,
                resourcesAllocated: job.resourcesAllocated,
                allocationDate: job.allocationDate,
              },
              results: allocationResults,
              warning: `Failed to create operation jobs: ${routingErr?.message || 'Unknown error'}. Please check server logs for details.`,
              operationJobs: [],
              operationJobsCount: 0,
            });
          }

          // Notify schedulers only — machinists cannot assign machines.
          if (operationJobs.length > 0) {
            try {
              const userRepo = AppDataSource.getRepository(User);
              const notificationRepo = AppDataSource.getRepository(Notification);
              const users = await userRepo.find({
                where: { role: In(["admin", "director"]) },
                select: ["id"],
              });

              if (users.length > 0) {
                const message = `🔔 Operations ready for Job #${job.id}: ${operationJobs.length} operations created. Assign machines to start.`;

                const payloads = users.map((user) =>
                  notificationRepo.create({
                    userId: user.id,
                    message,
                    type: "operations_ready",
                    icon: "🔔",
                    meta: { jobId: job.id, operationCount: operationJobs.length },
                  })
                );
                await notificationRepo.save(payloads);
                console.log(`[Job] Created notifications for ${users.length} admin/director user(s) about operations ready for Job #${job.id}`);
              }
            } catch (notifErr: any) {
              console.error(`[Job] Error creating notification:`, notifErr);
              // Don't fail if notification creation fails
            }
          }

          // Email machinists (deferred - don't block response; fire-and-forget)
          if (operationJobs.length > 0) {
            const jobIdForEmail = job.id;
            const itemTitleForEmail = job.item?.itemTitle ?? "Job";
            void (async () => {
              try {
                const { sendSystemNoticeEmail } = await import("../services/systemEmailService");
                const machineRepo = AppDataSource.getRepository(Machine);
                const umRepo = AppDataSource.getRepository(UserMachine);
                const machineNames = [...new Set(operationJobs.map((op) => op.required_machine_type).filter(Boolean))] as string[];
                for (const machineName of machineNames) {
                  const machines = await machineRepo.find({ where: { name: machineName } });
                  for (const machine of machines) {
                    const userMachines = await umRepo.find({
                      where: { machine: { id: machine.id } },
                      relations: ["user"],
                    });
                    const machinists = userMachines
                      .map((um) => um.user)
                      .filter((u): u is User => !!u && !!u.email && u.role === "machinist" && (!u.approvalStatus || u.approvalStatus === "approved"));
                    for (const u of machinists) {
                      await sendSystemNoticeEmail({
                        to: u.email,
                        subject: `New Job #${jobIdForEmail} Allocated for ${machineName} - AmpraCore`,
                        title: `Job Allocation – ${machineName}`,
                        mainTitle: `New Job #${jobIdForEmail}`,
                        greeting: `Hello ${u.fullName || "Machinist"},`,
                        subtitle: `A new job has been created and allocated for machine: ${machineName}.`,
                        details: [
                          { label: "Job Number", value: `#${jobIdForEmail}` },
                          { label: "Item / Operation", value: itemTitleForEmail },
                          { label: "Assigned Machine", value: machineName },
                          { label: "Status", value: "Ready for Scheduling", isStatus: true },
                        ],
                        typeKey: "job",
                      });
                    }
                  }
                }
              } catch (emailErr: any) {
                console.error(`[Job] Error emailing machinists:`, emailErr?.message || emailErr);
              }
            })();
          }

          // Return with operations data
          console.log(`[Job] Returning allocation response with ${operationJobs.length} operation jobs`);
          return res.json({
            ok: true,
            message: "Resources allocated successfully",
            job: {
              id: job.id,
              resourcesAllocated: job.resourcesAllocated,
              allocationDate: job.allocationDate,
            },
            results: allocationResults,
            operations: operationDetails,
            operationJobs: operationJobs.map((op) => {
              const operationName = extractOperationName(op.job_notes);
              const sequence = extractSequence(op.job_notes);
              console.log(`[Job] Returning operation job: ${op.id}, name: ${operationName}, sequence: ${sequence}`);
              return {
                id: op.id,
                operation_name: operationName,
                sequence: sequence,
                status: op.status,
              };
            }),
            operationJobsCount: operationJobs.length,
          });
        } catch (err: any) {
          console.error(`[Job] Error creating operation jobs after allocation for Job #${job.id}:`, err);
          console.error(`[Job] Error details:`, err.stack);
          // Don't fail the allocation if operation job creation fails, but return a warning
          return res.json({
            ok: true,
            message: "Resources allocated successfully, but failed to create operation jobs",
            job: {
              id: job.id,
              resourcesAllocated: job.resourcesAllocated,
              allocationDate: job.allocationDate,
            },
            results: allocationResults,
            warning: `Failed to create operation jobs: ${err.message}. Please check server logs for details.`,
          });
        }
      }

      return res.json({
        ok: true,
        message: allocate ? "Resources allocated successfully" : "Resources unallocated successfully",
        job: {
          id: job.id,
          resourcesAllocated: job.resourcesAllocated,
          allocationDate: job.allocationDate,
        },
        results: allocationResults,
      });
    } catch (err: any) {
      console.error("[Jobs] toggleResourceAllocation error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getAllocationOptions(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const itemId = Number(req.params.itemId);
      const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
      const { MoreThan } = require("typeorm");

      const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
        where: { id: jobId },
        relations: ["item"]
      });

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }

      const repo = AppDataSource.getRepository(GoodsReceiptItem);
      let options: GoodsReceiptItem[] = [];
      if (job && job.item && job.item.free_issue) {
        const {
          getFreeIssueCustomerGrnJobIds,
          listBlankPoGrnItemsForJobComponent,
        } = require("../services/freeIssueMaterialService");
        const scopedJobIds = await getFreeIssueCustomerGrnJobIds(AppDataSource.manager, jobId);
        options = await repo
          .createQueryBuilder("grnItem")
          .innerJoinAndSelect("grnItem.goodsReceipt", "goodsReceipt")
          .leftJoinAndSelect("goodsReceipt.purchaseOrder", "purchaseOrder")
          .where("grnItem.itemId = :itemId", { itemId })
          .andWhere("grnItem.remainingQty > 0")
          .andWhere(new Brackets((qb) => {
            qb.where("(goodsReceipt.grnNumber IS NULL OR goodsReceipt.grnNumber NOT LIKE 'GRN-FREE-%')")
              .orWhere("(goodsReceipt.grnNumber LIKE 'GRN-FREE-%' AND goodsReceipt.jobId IN (:...scopedJobIds))", { scopedJobIds });
          }))
          .orderBy("grnItem.createdAt", "ASC")
          .getMany();

        const blankPoLines = await listBlankPoGrnItemsForJobComponent(
          AppDataSource.manager,
          jobId,
          itemId
        );
        const optionIds = new Set(options.map((o) => o.id));
        for (const line of blankPoLines) {
          if (optionIds.has(line.id)) continue;
          if (Number(line.remainingQty || 0) <= 0) continue;
          options.push(line);
          optionIds.add(line.id);
        }
      } else {
        // Same pickable pool as autoAllocateFIFO: shared warehouse GRNs + this job's linked receipts.
        options = await repo
          .createQueryBuilder("grnItem")
          .innerJoinAndSelect("grnItem.goodsReceipt", "goodsReceipt")
          .leftJoinAndSelect("goodsReceipt.purchaseOrder", "purchaseOrder")
          .where("grnItem.itemId = :itemId", { itemId })
          .andWhere("grnItem.remainingQty > 0")
          .andWhere("(goodsReceipt.grnNumber IS NULL OR goodsReceipt.grnNumber NOT LIKE 'GRN-FREE-%')")
          .andWhere("(goodsReceipt.jobId IS NULL OR goodsReceipt.jobId = :jobId)", { jobId })
          .orderBy("grnItem.createdAt", "ASC")
          .getMany();
      }

      // Get existing manual allocations for this job and item
      const allocationRepo = AppDataSource.getRepository(JobMaterialAllocation);
      const existingAllocations = await allocationRepo.find({
        where: { jobId, itemId }
      });

      // Map existing allocations by grnItemId
      const allocatedByGrn = new Map<number, number>();
      let allocatedUnbatched = 0;
      for (const alloc of existingAllocations) {
        const qty = Number((alloc as any).quantityAllocated || 0);
        if ((alloc as any).grnItemId != null) {
          const grnId = Number((alloc as any).grnItemId);
          allocatedByGrn.set(grnId, (allocatedByGrn.get(grnId) || 0) + qty);
        } else {
          allocatedUnbatched += qty;
        }
      }

      // Include GRN lines already selected for this job even if batch remaining is 0 in the list query
      const optionById = new Map<number, any>();
      for (const opt of options) optionById.set(opt.id, opt);
      for (const [grnItemId, qty] of allocatedByGrn) {
        if (qty <= 0 || optionById.has(grnItemId)) continue;
        const extra = await repo.findOne({
          where: { id: grnItemId },
          relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
        });
        if (extra) {
          options.push(extra);
          optionById.set(extra.id, extra);
        }
      }

      const { classifyCustomerOwnedGrnLine } = job?.item?.free_issue
        ? require("../services/freeIssueMaterialService")
        : { classifyCustomerOwnedGrnLine: () => "customer_free_issue" as const };

      const enrichedOptions = options
        .map((opt) => {
          const batchRemainingQty = Number((opt as any).remainingQty || 0);
          const selectedForJob = allocatedByGrn.get(opt.id) || 0;
          const gr = (opt as any).goodsReceipt;
          const po = gr?.purchaseOrder;
          const grnNumber = String(gr?.grnNumber ?? "");
          let stockCategory: "blank_po" | "customer_grn" | "warehouse" = "warehouse";
          if (job?.item?.free_issue) {
            const vendorId = Number(po?.vendorId || 0);
            const customerId = Number(po?.customerId || 0);
            const hasVendorPo = vendorId > 0;
            const ownership = String((opt as any).ownershipSource || "");
            const isBlankPoBatch =
              ownership === "blank_po_replacement" || (customerId > 0 && !hasVendorPo);
            const isCustomerFreeGrn =
              grnNumber.startsWith("GRN-FREE-") ||
              (ownership === "customer_free_issue" && !hasVendorPo && !isBlankPoBatch);
            if (isBlankPoBatch) stockCategory = "blank_po";
            else if (isCustomerFreeGrn) stockCategory = "customer_grn";
            else stockCategory = "warehouse";
          }
          return {
            ...opt,
            batchRemainingQty,
            selectedForJob,
            stockCategory,
            // Back-compat: remainingQty is what can still be taken from this batch (GRN line qty).
            remainingQty: batchRemainingQty,
          };
        })
        .filter((opt) => Number((opt as any).batchRemainingQty || 0) > 0 || Number((opt as any).selectedForJob || 0) > 0);

      const grnRemainingTotal = enrichedOptions.reduce(
        (s, o) => s + Number((o as any).batchRemainingQty || 0),
        0
      );
      const unbatchedOnHand = await InventoryService.getUnbatchedOnHandQty(
        AppDataSource.manager,
        itemId,
        job?.item?.free_issue ? jobId : undefined
      );
      const adjustedUnbatchedOnHand = Math.max(0, unbatchedOnHand);
      // Still-assignable warehouse qty only. Do NOT subtract job allocations again —
      // allocateFromBatch already deducted ItemInventory / GRN remaining when stock
      // was put on the job. Subtracting again made Warehouse show 0 while FIFO
      // could still take unbatched / other batches.
      let unbatchedOut = adjustedUnbatchedOnHand;
      if (!warehouseOnHandAllowedForJob(job, itemId)) {
        unbatchedOut = 0;
      }
      const inventoryAvailable = Math.max(0, grnRemainingTotal + unbatchedOut);

      const selectedTotal =
        [...allocatedByGrn.values()].reduce((a, b) => a + b, 0) + allocatedUnbatched;

      const { listFinishedGoodsLotsForItem } = await import("../services/finishedGoodsLotService");
      const finishedGoodsLots = (await listFinishedGoodsLotsForItem(itemId, "available")).map((lot) => {
        const selectedForJob = existingAllocations
          .filter((a) => Number((a as any).finishedGoodsLotId) === lot.id)
          .reduce((s, a) => s + Number((a as any).quantityAllocated || 0), 0);
        return {
          id: lot.id,
          kind: "finished_goods_lot",
          productionJobId: lot.productionJobId,
          jobNumber: lot.jobNumber,
          qtyAvailable: lot.qtyAvailable,
          qtyProduced: lot.qtyProduced,
          selectedForJob,
          postedAt: lot.postedAt,
        };
      });

      return res.json({
        ok: true,
        data: enrichedOptions,
        finishedGoodsLots,
        unbatchedOnHand: unbatchedOut,
        unbatchedSelected: allocatedUnbatched,
        selectedTotal,
        inventoryAvailable:
          inventoryAvailable +
          finishedGoodsLots.reduce((s, l) => s + Number(l.qtyAvailable || 0), 0),
        grnRemainingTotal,
        warehouseOnHandBlocked: !warehouseOnHandAllowedForJob(job, itemId),
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async saveManualAllocations(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { allocations, incremental: incrementalBody } = req.body; // Array of { itemId, grnItemId?, quantity } — grnItemId null = on-hand
      const incremental = Boolean(incrementalBody);

      if (!Array.isArray(allocations)) {
        return res.status(400).json({ ok: false, message: "Invalid allocations data" });
      }

      const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
      const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
      const repo = AppDataSource.getRepository(JobMaterialAllocation);
      const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
        where: { id: jobId },
        relations: ["item"],
      });

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }

      if (isSubcontractedJob(job)) {
        return res.status(400).json({
          ok: false,
          message:
            "Warehouse material cannot be allocated to a Subcontracted job. Convert to a standard manufacturing job first.",
        });
      }

      // Validate allocations first
      await AppDataSource.transaction(async (tx) => {
        const {
          getBomRequiredQtyForComponent,
          markDestroyedReplacementsResolvedForItem,
          clearToolBreakageBlocksForJobItems,
        } = require("../services/freeIssueMaterialService");
        const requestedByItem = new Map<number, number>();
        for (const alloc of allocations) {
          const itemId = Number(alloc.itemId);
          const qty = Number(alloc.quantity);
          if (!itemId || qty <= 0) continue;
          requestedByItem.set(itemId, (requestedByItem.get(itemId) || 0) + qty);
        }
        for (const [itemId, total] of requestedByItem) {
          const bomRequired = await getBomRequiredQtyForComponent(jobId, itemId, tx);
          if (bomRequired <= 0) continue;
          let allowed = bomRequired;
          if (incremental) {
            const rows = (await tx.find(JobMaterialAllocation, {
              where: { jobId, itemId },
            })) as any[];
            const onJob = rows.reduce(
              (sum, row) => sum + Number(row.quantityAllocated || 0),
              0
            );
            allowed = Math.max(0, bomRequired - onJob);
          }
          if (total > allowed + 1e-9) {
            throw new Error(
              incremental
                ? `Cannot add ${total} more — only ${allowed} still needed on this job (BOM ${bomRequired}).`
                : `Cannot assign ${total} units — BOM requires at most ${bomRequired} for this job.`
            );
          }
        }

        // Qty already assigned on this job is returned to the pool when we replace rows below,
        // so validation must credit it (otherwise re-saving a Completed line fails with remaining=0).
        const existingForJob = (await tx.find(JobMaterialAllocation, {
          where: { jobId },
        })) as any[];
        const creditByKey = new Map<string, number>();
        for (const row of existingForJob) {
          const usable = Number(row.quantityAllocated || 0);
          if (usable <= 0) continue;
          const key =
            row.grnItemId != null
              ? `${Number(row.itemId)}:grn:${Number(row.grnItemId)}`
              : `${Number(row.itemId)}:onhand`;
          creditByKey.set(key, (creditByKey.get(key) || 0) + usable);
        }

        for (const alloc of allocations) {
          const itemId = Number(alloc.itemId);
          const grnItemId = alloc.grnItemId != null && alloc.grnItemId !== "" ? Number(alloc.grnItemId) : null;
          const requestedQty = Number(alloc.quantity);

          if (grnItemId == null) {
            assertWarehouseMaterialAllocationAllowed(job, {
              unbatchedOnHand: true,
              catalogItemId: itemId,
            });
          } else {
            assertWarehouseMaterialAllocationAllowed(job, { catalogItemId: itemId });
          }

          if (grnItemId != null) {
            // Validate GRN batch allocation
            const grnItem = await tx.findOne(GoodsReceiptItem, {
              where: { id: grnItemId },
              relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
            }) as any;
            if (!grnItem) {
              throw new Error(`GRN item ${grnItemId} not found`);
            }
            if (job.item?.free_issue) {
              const { assertGrnItemAllowedForFreeIssueManualAllocation } = require("../services/freeIssueMaterialService");
              await assertGrnItemAllowedForFreeIssueManualAllocation(tx, jobId, grnItemId, itemId);
            }
            const batchRemaining = Number((grnItem as any).remainingQty || 0);
            const alreadyOnJob = creditByKey.get(`${itemId}:grn:${grnItemId}`) || 0;
            const availableForSave = batchRemaining + alreadyOnJob;
            if (requestedQty > availableForSave + 1e-9) {
              throw new Error(
                `Insufficient stock in batch. Available: ${availableForSave.toFixed(2)}, Required: ${requestedQty.toFixed(2)}`
              );
            }
          } else {
            // Validate unbatched on-hand allocation
            const unbatchedQty = await InventoryService.getUnbatchedOnHandQty(
              tx,
              itemId,
              job.item?.free_issue ? jobId : undefined
            );
            const alreadyOnJob = creditByKey.get(`${itemId}:onhand`) || 0;
            const availableForSave = unbatchedQty + alreadyOnJob;
            if (requestedQty > availableForSave + 1e-9) {
              throw new Error(
                `Insufficient on-hand stock (no GRN). Available: ${availableForSave.toFixed(2)}, Required: ${requestedQty.toFixed(2)}`
              );
            }
          }
        }

        const itemIds = [...new Set(allocations.map((a: any) => Number(a.itemId)))];
        if (!incremental) {
          for (const itemId of itemIds) {
            const existing = (await tx.find(JobMaterialAllocation, {
              where: { jobId, itemId },
            })) as any[];
            for (const existingAlloc of existing) {
              const usable = Number(existingAlloc.quantityAllocated || 0);
              if (usable <= 0) {
                console.log(
                  `[saveManualAllocations] Job ${jobId} item ${itemId}: skip deallocate alloc #${existingAlloc.id} (usable=${usable}, destroyed history kept)`
                );
                continue;
              }
              console.log(
                `[saveManualAllocations] Job ${jobId} item ${itemId}: deallocate alloc #${existingAlloc.id} qty=${usable} grnItemId=${existingAlloc.grnItemId ?? "on-hand"}`
              );
              await InventoryService.deallocateFromBatch(tx, jobId, existingAlloc.id);
            }
          }
        } else {
          console.log(
            `[saveManualAllocations] Job ${jobId}: incremental add for items [${itemIds.join(", ")}]`
          );
        }

        for (const alloc of allocations) {
          const itemId = Number(alloc.itemId);
          const grnItemId =
            alloc.grnItemId != null && alloc.grnItemId !== "" ? Number(alloc.grnItemId) : null;
          const finishedGoodsLotId =
            alloc.finishedGoodsLotId != null && alloc.finishedGoodsLotId !== ""
              ? Number(alloc.finishedGoodsLotId)
              : null;
          const requestedQty = Number(alloc.quantity);
          if (requestedQty <= 0) continue;

          if (finishedGoodsLotId != null) {
            const { allocateFromFinishedGoodsLot } = await import("../services/finishedGoodsLotService");
            await allocateFromFinishedGoodsLot(tx, jobId, itemId, finishedGoodsLotId, requestedQty);
            continue;
          }

          if (grnItemId == null) {
            console.log(
              `[saveManualAllocations] Job ${jobId} item ${itemId}: allocate ${requestedQty} from unbatched on-hand`
            );
            await InventoryService.allocateFromUnbatchedStock(
              tx,
              jobId,
              itemId,
              requestedQty,
              false,
              job.item?.free_issue ? jobId : undefined
            );
          } else {
            const grnItem = await tx.findOne(GoodsReceiptItem, {
              where: { id: grnItemId },
              relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
            }) as any;
            const grnNumber = String(grnItem?.goodsReceipt?.grnNumber || "");
            const batchRemaining = Number(grnItem?.remainingQty || 0);
            const isFreeIssueBatch = grnNumber.startsWith("GRN-FREE-");
            if (isFreeIssueBatch && batchRemaining + 1e-9 < requestedQty) {
              console.log(
                `[saveManualAllocations] Job ${jobId} item ${itemId}: GRN-FREE batch ${grnItemId} remaining=${batchRemaining} < ${requestedQty} — allocation record only (already deducted at receive)`
              );
              const row = repo.create({
                jobId,
                itemId,
                grnItemId,
                quantityAllocated: requestedQty,
                originalQuantityAllocated: requestedQty,
              });
              await tx.save(row);
              continue;
            }
            console.log(
              `[saveManualAllocations] Job ${jobId} item ${itemId}: allocate ${requestedQty} from GRN item ${grnItemId} (batch remaining before=${batchRemaining})`
            );
            await InventoryService.allocateFromBatch(
              tx,
              jobId,
              itemId,
              grnItemId,
              requestedQty,
              false
            );
          }
        }

        // When Assign Material restores BOM coverage, clear shop-floor halt (same as free-issue unlock).
        const actor =
          (req as any).user?.fullName ||
          (req as any).user?.username ||
          (req as any).user?.email ||
          "Admin";
        const coveredItemIds: number[] = [];
        for (const itemId of itemIds) {
          const bomRequired = await getBomRequiredQtyForComponent(jobId, itemId, tx);
          if (bomRequired <= 0) continue;
          const rows = (await tx.find(JobMaterialAllocation, {
            where: { jobId, itemId },
          })) as any[];
          const allocatedOnJob = rows.reduce(
            (sum, row) => sum + Number(row.quantityAllocated || 0),
            0
          );
          if (allocatedOnJob + 1e-9 < bomRequired) continue;
          await markDestroyedReplacementsResolvedForItem(
            tx,
            jobId,
            itemId,
            actor,
            `Replacement requirement satisfied — ${allocatedOnJob} pcs allocated on job via Assign Material`
          );
          coveredItemIds.push(itemId);
        }
        if (coveredItemIds.length > 0) {
          const cleared = await clearToolBreakageBlocksForJobItems(
            tx,
            jobId,
            coveredItemIds,
            `[Assign Material] ${actor} — BOM coverage restored; operation unlocked.`
          );
          console.log(
            `[saveManualAllocations] Job ${jobId}: cleared ${cleared} tool-breakage block(s) for items [${coveredItemIds.join(", ")}]`
          );
        }
      });

      // Automatically check if all BOM items are now covered, and auto-schedule matching operations
      try {
        await checkAndAutoScheduleIfFullyAllocated(jobId, (req as any).userId);
      } catch (autoSchedErr) {
        console.warn(`[saveManualAllocations] Auto-schedule error for Job #${jobId}:`, autoSchedErr);
      }

      return res.json({ ok: true, message: "Allocations saved successfully" });
    } catch (err: any) {
      return res.status(400).json({ ok: false, message: err.message });
    }
  },

  /** Explicit warehouse FIFO pick (user chose FIFO in allocation wizard). */
  async warehouseFifoAllocate(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const itemId = Number(req.body?.itemId);
      const quantity = Number(req.body?.quantity);
      if (!Number.isFinite(itemId) || itemId <= 0 || !Number.isFinite(quantity) || quantity <= 0) {
        return res.status(400).json({ ok: false, message: "itemId and positive quantity are required" });
      }

      const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
        where: { id: jobId },
        relations: ["item"],
      });
      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }
      if (isSubcontractedJob(job)) {
        return res.status(400).json({
          ok: false,
          message:
            "Warehouse material cannot be allocated to a Subcontracted job. Convert to a standard manufacturing job first.",
        });
      }
      assertWarehouseMaterialAllocationAllowed(job, { catalogItemId: itemId });

      const { getBomRequiredQtyForComponent } = require("../services/freeIssueMaterialService");
      const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
      let allocated = 0;
      let unbatchedAllocated = 0;

      await AppDataSource.transaction(async (tx) => {
        const bomRequired = await getBomRequiredQtyForComponent(jobId, itemId, tx);
        const rows = (await tx.find(JobMaterialAllocation, { where: { jobId, itemId } })) as any[];
        const onJob = rows.reduce((sum, row) => sum + Number(row.quantityAllocated || 0), 0);
        const headroom = bomRequired > 0 ? Math.max(0, bomRequired - onJob) : quantity;
        const take = Math.min(quantity, headroom);
        if (take <= 0) {
          throw new Error("BOM requirement is already satisfied for this component on the job.");
        }
        const result = await InventoryService.autoAllocateFIFO(tx, jobId, itemId, take);
        allocated = result.allocated;
        unbatchedAllocated = result.unbatchedAllocated;
        if (allocated + unbatchedAllocated < take - 1e-9) {
          throw new Error(
            `Insufficient warehouse stock. Could only allocate ${allocated + unbatchedAllocated} of ${take} requested.`
          );
        }
      });

      // Automatically check if all BOM items are now covered, and auto-schedule matching operations
      try {
        await checkAndAutoScheduleIfFullyAllocated(jobId, (req as any).userId);
      } catch (autoSchedErr) {
        console.warn(`[warehouseFifoAllocate] Auto-schedule error for Job #${jobId}:`, autoSchedErr);
      }

      return res.json({
        ok: true,
        message: "Warehouse stock allocated to job",
        allocated,
        unbatchedAllocated,
      });
    } catch (err: any) {
      return res.status(400).json({ ok: false, message: err.message || "FIFO allocation failed" });
    }
  },

  async toggleSubcontract(req: Request, res: Response) {
    const { jobId } = req.params;
    const { isFullySubcontracted, vendorId, issueMaterials, scope, operationJobIds } = req.body;

    try {
      // Turning subcontract ON uses the richer JobSubcontractService flow
      if (isFullySubcontracted === true || scope === "remaining" || scope === "operations") {
        const result = await JobSubcontractService.subcontractJob(Number(jobId), {
          vendorId: vendorId ?? null,
          issueMaterials: !!issueMaterials,
          scope: scope === "remaining" || scope === "operations" ? scope : "full",
          operationJobIds: Array.isArray(operationJobIds) ? operationJobIds.map(Number) : undefined,
        });
        return res.json({
          ok: true,
          message: result.isFullySubcontracted
            ? "Job marked as subcontracted"
            : "Selected operations marked as subcontracted",
          ...result,
        });
      }

      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

      const job = await jobRepo.findOne({
        where: { id: Number(jobId) },
        relations: ["item", "item.salesOrder", "item.salesOrder.quotation"]
      });

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }

      // Turning OFF subcontracting
      job.is_fully_subcontracted = false;
      job.vendor_id = vendorId ? Number(vendorId) : null;
      if (job.item?.itemId) {
        job.job_type = "Production";
      }

      await jobRepo.save(job);
      await SubcontractSyncService.syncFromJob(Number(jobId), false, job.vendor_id);

      return res.json({
        ok: true,
        message: "Job restored to in-house production",
        job
      });
    } catch (err: any) {
      console.error("[Jobs] Failed to toggle subcontract status:", err);
      const message = err?.message || "Failed to update subcontract status";
      const status =
        typeof message === "string" && message.includes("Complete the job on the machine first")
          ? 400
          : 500;
      return res.status(status).json({ ok: false, message });
    }
  },

  async subcontractOperations(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { vendorId, issueMaterials, scope, operationJobIds } = req.body || {};
      const result = await JobSubcontractService.subcontractJob(jobId, {
        vendorId: vendorId ?? null,
        issueMaterials: !!issueMaterials,
        scope: scope === "full" ? "full" : scope === "operations" ? "operations" : "remaining",
        operationJobIds: Array.isArray(operationJobIds) ? operationJobIds.map(Number) : undefined,
      });
      return res.json({ ok: true, message: "Operations subcontracted", ...result });
    } catch (err: any) {
      console.error("[Jobs] subcontractOperations error:", err);
      const message = err?.message || "Failed to subcontract operations";
      const status =
        typeof message === "string" && message.includes("Complete the job on the machine first")
          ? 400
          : 500;
      return res.status(status).json({ ok: false, message });
    }
  },

  async getTraveler(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      if (!jobId || Number.isNaN(jobId)) {
        return res.status(400).json({ ok: false, message: "Invalid job ID" });
      }
      const proto = req.get("x-forwarded-proto") || req.protocol;
      const host = req.get("x-forwarded-host") || req.get("host");
      const publicBaseUrl = host ? `${proto}://${host}` : undefined;
      const traveler = await buildJobTravelerData(jobId, publicBaseUrl);
      if (!traveler) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }
      return res.json({ ok: true, traveler });
    } catch (err: any) {
      console.error("[Jobs] getTraveler error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getTravelerPdf(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      if (!jobId || Number.isNaN(jobId)) {
        res.setHeader("Content-Type", "application/json");
        return res.status(400).json({ ok: false, message: "Invalid job ID" });
      }
      const proto = req.get("x-forwarded-proto") || req.protocol;
      const host = req.get("x-forwarded-host") || req.get("host");
      const publicBaseUrl = host ? `${proto}://${host}` : undefined;
      const traveler = await buildJobTravelerData(jobId, publicBaseUrl);
      if (!traveler) {
        res.setHeader("Content-Type", "application/json");
        return res.status(404).json({ ok: false, message: "Job not found" });
      }
      let pdfBuffer = await generateJobTravelerPdf(traveler);
      const appendIds = parseAppendVersionIds(req.query.appendVersionIds);
      if (appendIds.length) {
        const reportBuffers = await loadFinalReportPdfBuffersInOrder(jobId, appendIds);
        pdfBuffer = await mergeTravelerWithReportPdfs(pdfBuffer, reportBuffers);
      }
      const filename = `Job-Traveler-${traveler.jobNumber}.pdf`;
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Content-Length", String(pdfBuffer.length));
      return res.send(pdfBuffer);
    } catch (err: any) {
      console.error("[Jobs] getTravelerPdf error", err);
      res.setHeader("Content-Type", "application/json");
      const detail = err?.message ? String(err.message).slice(0, 300) : undefined;
      return res.status(500).json({
        ok: false,
        message: detail
          ? `Failed to generate PDF: ${detail}`
          : "Failed to generate PDF. Ensure Puppeteer/Chrome is available on the server.",
      });
    }
  },

  async completeJobReservation(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      const { reserveForSalesOrder, quantity } = req.body;

      if (!jobId || isNaN(jobId)) {
        return res.status(400).json({ ok: false, message: "Valid jobId is required" });
      }

      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const job = await jobRepo.findOne({
        where: { id: jobId },
        relations: ["item", "item.salesOrder"],
      });

      if (!job) {
        return res.status(404).json({ ok: false, message: "Job not found" });
      }

      if (job.inventory_reserved_at != null && reserveForSalesOrder) {
        const {
          getFinishedGoodsReservedQtyFromNotes,
        } = require("../services/jobFinishedGoodsReservation") as typeof import("../services/jobFinishedGoodsReservation");
        const alreadyReserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
        const produced = Number(job.produced_qty || 0);
        const requested = Number(quantity || produced || InventoryService.resolveJobQuantity(job));
        const reserveDelta = Math.max(0, requested - alreadyReserved);
        if (reserveDelta <= 0) {
          return res.json({
            ok: true,
            message: "Finished goods are already reserved for this job",
          });
        }
        // Allow incremental reserve when more units finished after a prior reserve.
      }

      const qty = Number(quantity || InventoryService.resolveJobQuantity(job));
      let catalogItemId = job.catalogItemId || job.item?.itemId || null;
      if (!catalogItemId && job.item?.itemTitle) {
        const matchedItem = await AppDataSource.getRepository(Item).findOne({
          where: [
            { itemName: job.item.itemTitle },
            { itemId: job.item.itemTitle },
            { itemSubtitle: job.item.itemTitle },
          ],
          select: ["id"],
        });
        if (matchedItem) {
          catalogItemId = matchedItem.id;
          try {
            await AppDataSource.getRepository(SalesOrderItem).update(job.item.id, { itemId: matchedItem.id });
            if (job.item) job.item.itemId = matchedItem.id;
          } catch {
            // ignore
          }
        }
      }
      const salesOrderNo = job.item?.salesOrder?.sales_order_number || (job.item?.salesOrder as any)?.id || "N/A";
      const isSubcontract = isSubcontractedJob(job);
      // FG posted to pool (initial or incremental wave) — reserve from stock, don't add on-hand again.
      const finishedGoodsAlreadyPosted = job.inventory_posted_at != null;
      let useFromStock = false;
      let vendorGoodsReceived = isVendorSubcontractFinishedGoodsReceived(job);
      if (isSubcontract && !vendorGoodsReceived) {
        vendorGoodsReceived = await ensureVendorSubcontractFinishedGoodsReceived(
          AppDataSource.manager,
          job
        );
      }
      if (isSubcontract && vendorGoodsReceived) {
        useFromStock = true;
        if (catalogItemId) {
          const stockDetails = await InventoryService.getAvailableStockDetails(catalogItemId);
          if (stockDetails.quantityAvailable + 1e-9 < qty) {
            // GRN may have locked PO without posting FG on-hand — allow fromStock with backfill below.
            console.warn(
              `[JobController] Job ${jobId}: vendor PO received but available stock ${stockDetails.quantityAvailable} < ${qty}; will backfill on reserve.`
            );
          }
        }
      } else if (isSubcontract && reserveForSalesOrder) {
        return res.status(400).json({
          ok: false,
          message:
            "Receive vendor goods on the subcontract purchase order (GRN) before reserving finished units for this sales order.",
        });
      }

      if (catalogItemId) {
        await AppDataSource.transaction(async (manager) => {
          const freshJob = await manager.getRepository(SalesOrderItemJob).findOne({
            where: { id: jobId },
            relations: ["item", "item.salesOrder"],
          });
          if (!freshJob) throw new Error("Job not found");

          if (reserveForSalesOrder) {
            const {
              getFinishedGoodsReservedQtyFromNotes,
            } = require("../services/jobFinishedGoodsReservation") as typeof import("../services/jobFinishedGoodsReservation");
            const previouslyReserved = getFinishedGoodsReservedQtyFromNotes(freshJob.job_notes);
            const reserveDelta = Math.max(0, Number(qty) - previouslyReserved);

            await InventoryService.reserveFinishedGoodsForJob(manager, freshJob, {
              fromStock: useFromStock || finishedGoodsAlreadyPosted,
              quantity: qty,
            });

            if (reserveDelta <= 0) {
              await manager.save(freshJob);
              return;
            }

            const note = `\n[Reservation Engine] Reserved ${reserveDelta} finished units for Sales Order #${salesOrderNo}. Status: Reserved - Waiting for Dispatch.`;
            const ordered = Number(freshJob.ordered_qty || freshJob.item?.quantity || 0);
            const {
              computeFinishedGoodsCountForProductionJob,
            } = require("../services/jobCompletionService") as typeof import("../services/jobCompletionService");
            const { hasActiveShopFloorForProductionJob } = require("../services/jobStatusSyncService") as typeof import("../services/jobStatusSyncService");
            const finishedReady = await computeFinishedGoodsCountForProductionJob(jobId);
            const reservedTotal = previouslyReserved + reserveDelta;
            const shopFloorActive = await hasActiveShopFloorForProductionJob(jobId);
            if (finishedReady < Number(freshJob.produced_qty || 0)) {
              freshJob.produced_qty = finishedReady;
            }
            // Reserve is not "job done": stay partial while floor work or unreserved qty remains.
            if (
              shopFloorActive ||
              (ordered > 0 && reservedTotal < ordered) ||
              (ordered > 0 && finishedReady < ordered)
            ) {
              freshJob.status = finishedReady > 0 ? "Partially Completed" : freshJob.status || "Active";
            } else if (ordered > 0 && reservedTotal >= ordered && finishedReady >= ordered) {
              freshJob.status = "Completed";
            } else {
              freshJob.status = "Partially Completed";
            }
            freshJob.job_notes = `${freshJob.job_notes || ""}${note}`.replace(
              /\n\nAwaiting reservation for Sales Order[^\n]*/g,
              ""
            );
            await manager.save(freshJob);

            try {
              const users = await manager.getRepository(User).find({ select: ["id"] });
              const notificationRepo = manager.getRepository(Notification);
              const itemTitle = freshJob.item?.itemTitle || "Finished goods";
              const payloads = users.map((u) =>
                notificationRepo.create({
                  userId: u.id,
                  message: `✅ Reserved ${reserveDelta} × ${itemTitle} for Job ${freshJob.job_number || `#${freshJob.id}`} → Sales Order #${salesOrderNo}`,
                  type: "job",
                  icon: "✅",
                  meta: {
                    jobId: freshJob.id,
                    jobNumber: freshJob.job_number,
                    itemTitle,
                    catalogItemId: catalogItemId ?? freshJob.item?.itemId ?? null,
                    reservedQty: reserveDelta,
                    salesOrderId: freshJob.item?.salesOrder?.id ?? null,
                    salesOrderNumber: salesOrderNo,
                    action: "finished_goods_reserved",
                    actionUrl: `/app/jobs/edit/${freshJob.id}`,
                  },
                })
              );
              if (payloads.length) await notificationRepo.save(payloads);
            } catch (notifyErr) {
              console.warn("[JobController] Reserve notification failed:", notifyErr);
            }
          } else {
            const jobLabel = freshJob.job_number || freshJob.id;
            if (!useFromStock && !finishedGoodsAlreadyPosted) {
              await InventoryService.postFinishedGoodsToGeneralPool(manager, catalogItemId, qty, {
                sourceType: "JobFinishedGoods",
                sourceId: freshJob.id,
                notes: `Released ${qty} from job ${jobLabel} into warehouse stock`,
              });
              freshJob.job_notes = `${freshJob.job_notes || ""}\n${InventoryService.FINISHED_GOODS_POSTED_NOTE} ${qty} finished unit(s) to general unreserved stock (warehouse release).`;
            } else if (finishedGoodsAlreadyPosted && catalogItemId && !useFromStock) {
              // Recovery: inventory_posted_at was set but fewer units were really posted.
              // Compare with what this job posted (its notes), not the item's total on-hand,
              // which includes stock from other jobs and GRNs.
              const {
                getFinishedGoodsPostedQtyFromNotes,
              } = require("../services/jobFinishedGoodsReservation") as typeof import("../services/jobFinishedGoodsReservation");
              const postedByJob = getFinishedGoodsPostedQtyFromNotes(freshJob.job_notes);
              const missing = Math.max(0, Number(qty) - postedByJob);
              if (missing > 0) {
                await InventoryService.postFinishedGoodsToGeneralPool(manager, catalogItemId, missing, {
                  sourceType: "JobFinishedGoods",
                  sourceId: freshJob.id,
                  notes: `Released ${missing} from job ${jobLabel} into warehouse stock`,
                });
                freshJob.job_notes = `${freshJob.job_notes || ""}\n${InventoryService.FINISHED_GOODS_POSTED_NOTE} ${missing} finished unit(s) to general unreserved stock (warehouse release).`;
              }
            }

            freshJob.status = "Completed";
            const note = finishedGoodsAlreadyPosted
              ? `\n[Reservation Engine] Finished units already in general stock from job completion — left unreserved for this sales order.`
              : `\n[Reservation Engine] Placed ${qty} finished units into General Unreserved Warehouse Stock Pool.`;
            freshJob.job_notes = `${freshJob.job_notes || ""}${note}`.replace(
              /\n\nAwaiting reservation for Sales Order[^\n]*/g,
              ""
            );
            await manager.save(freshJob);

            const soId = freshJob.item?.salesOrder?.id;
            if (soId) {
              const { SalesOrderStatusSyncService } = require("../services/salesOrderStatusSyncService");
              await SalesOrderStatusSyncService.syncOnAllJobsComplete(soId);
            }
          }
        });
      } else {
        job.status = "Completed";
        await jobRepo.save(job);
        JobStatusSyncService.updateParentJobStatus(job.id).catch((err) =>
          console.warn("[JobController] Auto-sync parent status warning:", err)
        );
        if (job.item?.salesOrder?.id) {
          const { SalesOrderStatusSyncService } = require("../services/salesOrderStatusSyncService");
          await SalesOrderStatusSyncService.syncOnAllJobsComplete(job.item.salesOrder.id);
        }
      }

      return res.json({
        ok: true,
        message: reserveForSalesOrder
          ? `Reserved ${qty} finished units for Sales Order #${salesOrderNo}`
          : finishedGoodsAlreadyPosted
            ? "Finished units remain in the general unreserved stock pool"
            : `Placed ${qty} finished units into General Unreserved Stock Pool`,
      });
    } catch (err: any) {
      console.error("[JobController] Error completing job reservation:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to process job reservation" });
    }
  },

  async forceCompleteWithSkippedOperations(req: Request, res: Response) {
    try {
      const jobId = Number(req.params.jobId);
      if (!jobId || isNaN(jobId)) {
        return res.status(400).json({ ok: false, message: "Valid jobId is required" });
      }

      const result = await forceCompleteJobWithSkippedOperations(jobId);
      return res.json(result);
    } catch (err: any) {
      const msg = err?.message || "Failed to complete job";
      const status = msg.includes("not found") ? 404 : msg.includes("Subcontract") ? 400 : 400;
      console.error("[JobController] forceCompleteWithSkippedOperations:", err);
      return res.status(status).json({ ok: false, message: msg });
    }
  },
};

export const getJobReportPdf = async (req: Request, res: Response) => {
  try {
    const start = String(req.query.start_date || "").trim();
    const end = String(req.query.end_date || "").trim();
    if (!start || !end) {
      return res.status(400).json({ ok: false, message: "start_date and end_date are required (YYYY-MM-DD)" });
    }
    const { validateReportDateRange } = await import("../services/salesOrderReportDateRange");
    const { generateJobReportPdfBuffer, reportPdfFilename } = await import("../services/jobReport.service");
    const validated = validateReportDateRange(start, end);
    if ("error" in validated) {
      return res.status(400).json({ ok: false, message: validated.error });
    }
    const pdfBuffer = await generateJobReportPdfBuffer(validated.startDate, validated.endDate);
    const filename = reportPdfFilename(validated.startDate, validated.endDate);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (error: any) {
    console.error("Failed to generate job report PDF:", error);
    return res.status(500).json({ ok: false, message: "Failed to generate report PDF" });
  }
};


