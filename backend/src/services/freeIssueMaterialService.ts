import { Brackets, EntityManager, In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { JobComponentConditionLog } from "../entity/JobComponentConditionLog";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { InventoryService } from "./InventoryService";
import { parseAssignmentNotes } from "./schedulingAssignmentMeta";
import { appendJobNotes, dedupeJobNoteLines, jobNotesContainsMarker } from "../utils/jobNotes";

export type CustomerOwnedGrnPoolLine = {
  grnId: number;
  grnNumber: string;
  grnItemId: number;
  itemId: number;
  receivedQty: number;
  remainingQty: number;
  source: "customer_free_issue" | "blank_po_replacement";
  poNumber: string | null;
  poId: number | null;
};

export type FreeIssueReplacementAvailability = {
  allocatedOnJob: number;
  freeIssueGrnRemaining: number;
  blankPoGrnRemaining: number;
  blankPoGrnReceived: number;
  /** Unallocated customer-owned stock in GRN-FREE + Blank PO GRN pools */
  extraMaterialPoolQty: number;
  /** How many pcs can be allocated now = min(replacement need, extraMaterialPoolQty) */
  replacementReceivedPendingAllocation: number;
  totalReplaceable: number;
  replacementResolved: boolean;
  pendingBlankPoQty: number;
  customerOwnedPool: number;
  customerOwnedGrnPool: CustomerOwnedGrnPoolLine[];
};

/** Blank PO replacements may use GRN-FREE-* numbers — classify by PO link / ownership, not GRN prefix. */
function isBlankPoGrnLineSql(aliasGri = "gri", aliasPo = "po"): string {
  return `(
    ${aliasGri}.ownership_source = 'blank_po_replacement'
    OR (${aliasPo}.customer_id IS NOT NULL AND ${aliasPo}.vendor_id IS NULL)
  )`;
}

function isFreeIssueGrnLineSql(aliasGri = "gri", aliasPo = "po"): string {
  return `(
    ${aliasGri}.ownership_source = 'customer_free_issue'
    OR (
      COALESCE(${aliasGri}.ownership_source, '') != 'blank_po_replacement'
      AND (${aliasPo}.id IS NULL OR ${aliasPo}.customer_id IS NULL OR ${aliasPo}.vendor_id IS NOT NULL)
    )
  )`;
}

/** Usable + destroyed on a job allocation row — still counts as taken from the GRN batch. */
export function grnBatchCommittedFromAllocation(row: {
  quantityAllocated?: number | string | null;
  quantityDestroyed?: number | string | null;
}): number {
  return Number(row.quantityAllocated || 0) + Number(row.quantityDestroyed || 0);
}

/** Customer replacement PO — not a normal vendor material PO that merely stores SO customerId. */
export function isBlankPurchaseOrder(po: {
  customerId?: number | null;
  vendorId?: number | null;
  poType?: string | null;
  poNumber?: string | null;
  notesToVendor?: string | null;
  is_blank_po?: boolean;
} | null | undefined): boolean {
  if (!po) return false;
  if (Boolean((po as any).is_blank_po)) return true;
  if (String(po.poType || "").trim() === "Blank") return true;
  if (String(po.poNumber || "").startsWith("BPO")) return true;
  if (String(po.notesToVendor || "").includes("Blank PO")) return true;
  const hasCustomer = Boolean(po.customerId);
  const hasVendor = Boolean(po.vendorId);
  return hasCustomer && !hasVendor;
}

export function classifyCustomerOwnedGrnLine(
  ownershipSource: string | null | undefined,
  poCustomerId: number | null | undefined,
  poVendorId: number | null | undefined
): "customer_free_issue" | "blank_po_replacement" {
  if (ownershipSource === "blank_po_replacement") return "blank_po_replacement";
  if (poCustomerId && !poVendorId) return "blank_po_replacement";
  return "customer_free_issue";
}

export async function getBomRequiredQtyForComponent(
  jobId: number,
  itemId: number,
  manager: EntityManager = AppDataSource.manager
): Promise<number> {
  const resolvedJobId = await resolveMaterialJobId(jobId, manager);
  const { BOMExplosionService } = require("./bomExplosionService");
  const demand = await BOMExplosionService.explodeBOMForJob(resolvedJobId);
  const row = (demand || []).find((d: any) => Number(d.componentItemId) === itemId);
  return Number(row?.totalDemand ?? 0);
}

function unresolvedDestroyReplacementNeed(
  destroyLogs: Array<{ replacementResolved?: boolean; notes?: string | null; quantity?: number }>
): number {
  return destroyLogs.reduce((sum, log) => {
    if (log.replacementResolved) return sum;
    const notes = log.notes || "";
    if (/Covered by on-job reserve/i.test(notes)) return sum;
    if (/Replacement allocated/i.test(notes)) return sum;
    if (/Replacement not required/i.test(notes)) return sum;
    return sum + Number(log.quantity || 0);
  }, 0);
}

/**
 * Replacement Blank PO stock received and ready to allocate after destruction.
 * Initial unallocated GRN-FREE pool is excluded — use Allocate Resources for that.
 */
export function computeReplacementReceivedPendingAllocation(
  _freeIssueGrnRemaining: number,
  blankPoGrnRemaining: number,
  _allocatedOnJob: number,
  _bomRequired: number,
  destroyLogs: Array<{ replacementResolved?: boolean; notes?: string | null; quantity?: number }>
): number {
  const replacementNeed = unresolvedDestroyReplacementNeed(destroyLogs);
  if (replacementNeed <= 0) return 0;
  const replacementPool = Math.max(0, blankPoGrnRemaining);
  return replacementPool > 0 ? Math.min(replacementPool, replacementNeed) : 0;
}

async function resolveMaterialJobId(jobId: number, manager: EntityManager): Promise<number> {
  const allocRepo = manager.getRepository(JobMaterialAllocation);
  const directCount = await allocRepo.count({ where: { jobId } });
  if (directCount > 0) return jobId;

  const job = await manager.getRepository(SalesOrderItemJob).findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  if (job?.parentJobId) {
    const parentCount = await allocRepo.count({ where: { jobId: job.parentJobId } });
    if (parentCount > 0) return job.parentJobId;
  }
  if (job?.item?.id) {
    const prodJob = await manager.getRepository(SalesOrderItemJob).findOne({
      where: { item: { id: job.item.id }, job_type: "Production" as any },
      select: ["id"],
    });
    if (prodJob?.id) {
      const prodCount = await allocRepo.count({ where: { jobId: prodJob.id } });
      if (prodCount > 0) return prodJob.id;
    }
  }
  return job?.parentJobId || jobId;
}

/** Production job + operation child jobs — GRNs, Blank POs, and allocations scope to these IDs. */
export async function getFreeIssueScopedJobIds(
  manager: EntityManager,
  materialJobId: number
): Promise<number[]> {
  return getBlankPoLinkedJobIds(manager, materialJobId);
}

/** Job row that owns customer GRN-FREE receipts for allocation history (this job + material parent). */
export async function getFreeIssueCustomerGrnJobIds(
  manager: EntityManager,
  jobId: number
): Promise<number[]> {
  const materialJobId = await resolveMaterialJobId(jobId, manager);
  return [...new Set([jobId, materialJobId])];
}

export async function resolveFreeIssueMaterialJobId(
  jobId: number,
  manager?: EntityManager
): Promise<number> {
  return resolveMaterialJobId(jobId, manager || AppDataSource.manager);
}

/** Keep only BOM-component allocations tied to this job's customer GRN-FREE / blank PO batches. */
export function filterFreeIssueAllocationsForJob(
  allocations: any[],
  bomComponentIds: number[],
  scopedJobIds: number[],
  parentCatalogItemId?: number | null
): any[] {
  const bomSet = new Set(bomComponentIds.filter((id) => Number(id) > 0));
  const parentId = parentCatalogItemId ? Number(parentCatalogItemId) : null;
  const scoped = new Set(scopedJobIds.map((id) => Number(id)).filter((id) => id > 0));

  return (allocations || []).filter((a) => {
    const itemId = Number(a.itemId || 0);
    if (parentId && itemId === parentId) return false;
    if (bomSet.size > 0 && !bomSet.has(itemId)) return false;

    const gr = a.grnItem?.goodsReceipt;
    if (!gr) return true;

    const grnNumber = String(gr.grnNumber || "").toUpperCase();
    if (!grnNumber.startsWith("GRN-FREE-")) return true;

    const grJobId = Number(gr.jobId || 0);
    if (grJobId > 0) return scoped.has(grJobId);

    // Blank PO replacements may omit goodsReceipt.jobId — accept only if PO is linked to this job.
    const poJobId = Number(
      gr.purchaseOrder?.salesOrderItemJobId ??
        (gr as any).purchaseOrder?.sales_order_item_job_id ??
        0
    );
    if (poJobId > 0) return scoped.has(poJobId);

    // Orphan GRN-FREE (no job / PO link) must not appear on unrelated jobs.
    return false;
  });
}

/** Production job + operation child jobs — Blank POs may be linked on any of these. */
async function getBlankPoLinkedJobIds(
  manager: EntityManager,
  materialJobId: number
): Promise<number[]> {
  const resolvedJobId = await resolveMaterialJobId(materialJobId, manager);
  const ids = new Set<number>([materialJobId, resolvedJobId]);
  const jobRepo = manager.getRepository(SalesOrderItemJob);
  const children = await jobRepo.find({
    where: { parentJobId: resolvedJobId },
    select: ["id"],
  });
  for (const child of children) ids.add(child.id);
  const self = await jobRepo.findOne({ where: { id: materialJobId }, select: ["parentJobId"] });
  if (self?.parentJobId) ids.add(self.parentJobId);
  return [...ids];
}

export async function resolveMaterialJobIdForAssignment(
  assignment: JobScheduleAssignment | null | undefined
): Promise<number | null> {
  if (!assignment?.job?.id) return null;
  if (assignment.job.parentJobId) return assignment.job.parentJobId;
  if (
    assignment.job.job_type === "Scheduling" &&
    assignment.job.item?.id
  ) {
    const prodJob = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
      where: { item: { id: assignment.job.item.id }, job_type: "Production" as any },
      select: ["id"],
    });
    if (prodJob?.id) return prodJob.id;
  }
  return assignment.job.id;
}

export function isFreeIssueAssignmentJob(assignment: JobScheduleAssignment | null | undefined): boolean {
  return Boolean(
    assignment?.job?.item?.free_issue || assignment?.job?.sourceType === "free_issue"
  );
}

function assignmentContinuedRunning(assignment: JobScheduleAssignment | null | undefined): boolean {
  if (!assignment?.notes) return false;
  try {
    const notes = JSON.parse(assignment.notes);
    return notes?._toolBreakageAlert?.continuedRunning === true;
  } catch {
    return false;
  }
}

async function hasContinuedRunningOperation(
  manager: EntityManager,
  materialJobId: number
): Promise<boolean> {
  const assignments = await manager.getRepository(JobScheduleAssignment).find({
    relations: ["job"],
    where: [
      { job: { id: materialJobId } },
      { job: { parentJobId: materialJobId } },
    ],
  });
  return assignments.some((assignment) => assignmentContinuedRunning(assignment));
}

/** Enforce customer-material blocks at the scheduling service boundary. */
export async function assertFreeIssueMaterialReadyForOperation(
  manager: EntityManager,
  assignment: JobScheduleAssignment,
  phase: "setup" | "runtime" | "resume"
): Promise<void> {
  if (!isFreeIssueAssignmentJob(assignment)) return;

  let notes: Record<string, any> = {};
  try {
    notes = assignment.notes ? JSON.parse(assignment.notes) : {};
  } catch {
    notes = {};
  }
  const blocks = Array.isArray(notes._toolBreakageBlocks)
    ? notes._toolBreakageBlocks
    : notes._toolBreakageBlock
      ? [notes._toolBreakageBlock]
      : [];
  const activeBlock = blocks.find((block: any) => block?.isBlocked);
  if (activeBlock) {
    throw new Error(
      `Cannot start ${phase}: customer material is unresolved (${activeBlock.toolName || "material shortage"}). Admin must allocate a replacement first.`
    );
  }

  const materialJobId = await resolveMaterialJobIdForAssignment(assignment);
  if (!materialJobId) return;

  const activeAllocations = await manager.getRepository(JobMaterialAllocation).find({
    where: { jobId: materialJobId },
  });
  const allocatedTotal = activeAllocations.reduce(
    (sum, allocation) => sum + Number(allocation.quantityAllocated || 0),
    0
  );
  const continuedRunning = assignmentContinuedRunning(assignment);
  const haltedDestroyLogs = await manager.getRepository(JobComponentConditionLog).find({
    where: { jobId: materialJobId, conditionType: "destroyed", replacementResolved: false },
  });
  const operationWasHalted = haltedDestroyLogs.some((log) =>
    /Operation halted/i.test(log.notes || "")
  );

  // Machinist chose Continue: allow setup only until admin halts for replacement.
  if (continuedRunning && phase === "setup" && !operationWasHalted) {
    return;
  }

  if (allocatedTotal <= 0) {
    throw new Error(
      phase === "runtime"
        ? "Cannot start runtime: required customer material is not on this job (destroyed during setup). Admin can create a Blank PO and allocate replacement before starting runtime."
        : `Cannot start ${phase}: no customer free-issue material remains allocated to this job.`
    );
  }

  const unresolved = await manager.getRepository(JobComponentConditionLog).find({
    where: { jobId: materialJobId, conditionType: "destroyed", replacementResolved: false },
  });

  for (const log of unresolved) {
    const allocations = await manager.getRepository(JobMaterialAllocation).find({
      where: { jobId: materialJobId, itemId: log.itemId },
    });
    const allocated = allocations.reduce((sum, row) => sum + Number(row.quantityAllocated || 0), 0);
    const shortBy = Math.max(0, Number(log.quantity || 0) - allocated);
    if (shortBy > 0) {
      throw new Error(
        phase === "runtime"
          ? `Cannot start runtime: customer material for item #${log.itemId} is short by ${shortBy} piece(s) after destruction during setup. Admin must create a Blank PO and allocate replacement.`
          : `Cannot start ${phase}: customer material for item #${log.itemId} is short by ${shortBy} piece(s). Admin must allocate a replacement first.`
      );
    }
  }
}

export async function assertFreeIssueJobProgressReady(
  manager: EntityManager,
  jobId: number,
  isFreeIssue: boolean,
  opts?: { schedulingStatus?: string | null }
): Promise<void> {
  if (!isFreeIssue) return;
  const materialJobId = await resolveMaterialJobId(jobId, manager);
  const allocations = await manager.getRepository(JobMaterialAllocation).find({ where: { jobId: materialJobId } });
  const allocated = allocations.reduce((sum, row) => sum + Number(row.quantityAllocated || 0), 0);
  const continuedRunning = await hasContinuedRunningOperation(manager, materialJobId);
  const isRuntimePhase = String(opts?.schedulingStatus || "").toLowerCase() === "running";

  // Continue during setup: allow progress reporting without replacement on the job yet.
  if (continuedRunning && !isRuntimePhase) {
    return;
  }

  if (allocated <= 0) {
    throw new Error("Cannot report progress: no customer free-issue material remains allocated to this job.");
  }

  const unresolved = await manager.getRepository(JobComponentConditionLog).find({
    where: { jobId: materialJobId, conditionType: "destroyed", replacementResolved: false },
  });
  for (const log of unresolved) {
    const itemAlloc = allocations
      .filter((row) => row.itemId === log.itemId)
      .reduce((sum, row) => sum + Number(row.quantityAllocated || 0), 0);
    const shortBy = Math.max(0, Number(log.quantity || 0) - itemAlloc);
    if (shortBy > 0) {
      throw new Error(
        "Cannot report progress: destroyed customer material still requires replacement allocation."
      );
    }
  }
}

export type FreeIssueComponentReceiptRow = {
  itemId: number;
  grnFreeReceived: number;
  grnFreeRemaining: number;
  allocatedOnJob: number;
};

export function freeIssueGrnPrefix(salesOrderItemId: number): string {
  // Customer-tagged IDs no longer contain the sales-order-item ID.
  return "GRN-FREE-%";
}

/** Unallocated qty on initial customer GRN-FREE batches (excludes Blank PO replacement GRNs). */
export async function getFreeIssueGrnRemainingForItem(
  manager: EntityManager,
  salesOrderItemId: number,
  itemId: number,
  materialJobId?: number,
  scopedJobIdsOverride?: number[]
): Promise<number> {
  const prefix = freeIssueGrnPrefix(salesOrderItemId);
  const qb = manager
    .createQueryBuilder(GoodsReceiptItem, "gri")
    .select("COALESCE(SUM(gri.remainingQty), 0)", "remaining")
    .innerJoin("gri.goodsReceipt", "gr")
    .leftJoin("gr.purchaseOrder", "po")
    .where("gri.itemId = :itemId", { itemId })
    .andWhere("gr.grnNumber LIKE :prefix", { prefix })
    .andWhere(`NOT (${isBlankPoGrnLineSql()})`)
    .andWhere(isFreeIssueGrnLineSql());

  if (scopedJobIdsOverride?.length) {
    qb.andWhere("gr.jobId IN (:...jobIds)", { jobIds: scopedJobIdsOverride });
  } else if (materialJobId) {
    const jobIds = await getBlankPoLinkedJobIds(manager, materialJobId);
    qb.andWhere("gr.jobId IN (:...jobIds)", { jobIds });
  } else {
    qb.andWhere(
      "gr.jobId IN (SELECT j.id FROM sales_order_item_jobs j WHERE j.sales_order_item_id = :salesOrderItemId)",
      { salesOrderItemId }
    );
  }

  const row = await qb.getRawOne();
  return Number(row?.remaining || 0);
}

/** Total qty received on customer GRN-FREE batches for one component scoped to a specific job. */
export async function getFreeIssueGrnReceivedForItem(
  manager: EntityManager,
  salesOrderItemId: number,
  itemId: number,
  materialJobId: number,
  scopedJobIdsOverride?: number[]
): Promise<number> {
  const prefix = freeIssueGrnPrefix(salesOrderItemId);
  const jobIds =
    scopedJobIdsOverride?.length
      ? scopedJobIdsOverride
      : await getBlankPoLinkedJobIds(manager, materialJobId);
  const row = await manager
    .createQueryBuilder(GoodsReceiptItem, "gri")
    .select("COALESCE(SUM(gri.acceptedQty), 0)", "received")
    .innerJoin("gri.goodsReceipt", "gr")
    .leftJoin("gr.purchaseOrder", "po")
    .where("gri.itemId = :itemId", { itemId })
    .andWhere("gr.grnNumber LIKE :prefix", { prefix })
    .andWhere("gr.jobId IN (:...jobIds)", { jobIds })
    .andWhere(`NOT (${isBlankPoGrnLineSql()})`)
    .andWhere(isFreeIssueGrnLineSql())
    .getRawOne();
  return Number(row?.received || 0);
}

/** Allocate replacement qty from GRN-FREE batches (FIFO) onto the material job. */
export async function allocateFreeIssueReplacementFromGrn(
  manager: EntityManager,
  materialJobId: number,
  salesOrderItemId: number,
  itemId: number,
  qty: number
): Promise<void> {
  const { InventoryService } = require("./InventoryService");
  const prefix = freeIssueGrnPrefix(salesOrderItemId);
  const linkedJobIds = await getBlankPoLinkedJobIds(manager, materialJobId);
  const batches = await manager
    .createQueryBuilder(GoodsReceiptItem, "gri")
    .innerJoinAndSelect("gri.goodsReceipt", "gr")
    .leftJoin("gr.purchaseOrder", "po")
    .where("gri.itemId = :itemId", { itemId })
    .andWhere("gr.grnNumber LIKE :prefix", { prefix })
    .andWhere("gr.jobId IN (:...linkedJobIds)", { linkedJobIds })
    .andWhere(`NOT (${isBlankPoGrnLineSql()})`)
    .andWhere(isFreeIssueGrnLineSql())
    .andWhere("gri.remainingQty > 0")
    .orderBy("gri.id", "ASC")
    .getMany();

  let remaining = qty;
  for (const batch of batches) {
    if (remaining <= 0) break;
    const batchRemaining = Number(batch.remainingQty || 0);
    if (batchRemaining <= 0) continue;
    const take = Math.min(remaining, batchRemaining);
    await InventoryService.allocateFromBatch(manager, materialJobId, itemId, batch.id, take);
    remaining -= take;
  }

  if (remaining > 0) {
    throw new Error(
      `Insufficient customer GRN stock. Need ${qty}, only ${qty - remaining} available on GRN-FREE batches.`
    );
  }
}

/** Total qty received on Blank PO GRNs linked to this job (historical, not pool remaining). */
export async function getBlankPoGrnReceivedForItem(
  manager: EntityManager,
  materialJobId: number,
  itemId: number
): Promise<number> {
  const poRepo = manager.getRepository(PurchaseOrder);
  const grnRepo = manager.getRepository(GoodsReceipt);
  const linkedJobIds = await getBlankPoLinkedJobIds(manager, materialJobId);
  const pos = await poRepo.find({ where: { salesOrderItemJobId: In(linkedJobIds) } });
  const blankPos = pos.filter((p) => isBlankPurchaseOrder(p));
  if (blankPos.length === 0) return 0;

  let total = 0;
  for (const po of blankPos) {
    const grns = await grnRepo.find({ where: { poId: po.id }, relations: ["items"] });
    for (const grn of grns) {
      const lines = grn.items?.length
        ? grn.items
        : await manager.getRepository(GoodsReceiptItem).find({ where: { goodsReceiptId: grn.id } });
      for (const line of lines) {
        if (Number(line.itemId) === itemId) {
          total += Number(line.acceptedQty || line.receivedQty || 0);
        }
      }
    }
  }
  return total;
}

/** Unallocated qty on Blank PO GRN batches linked to this job. */
export async function getBlankPoGrnRemainingForItem(
  manager: EntityManager,
  materialJobId: number,
  itemId: number
): Promise<number> {
  await reconcileBlankPoGrnRemaining(manager, materialJobId, itemId);
  const poRepo = manager.getRepository(PurchaseOrder);
  const grnRepo = manager.getRepository(GoodsReceipt);
  const linkedJobIds = await getBlankPoLinkedJobIds(manager, materialJobId);
  const pos = await poRepo.find({ where: { salesOrderItemJobId: In(linkedJobIds) } });
  const blankPos = pos.filter((p) => isBlankPurchaseOrder(p));
  if (blankPos.length === 0) return 0;

  const resolvedJobId = await resolveMaterialJobId(materialJobId, manager);
  let total = 0;
  for (const po of blankPos) {
    const grns = await grnRepo.find({ where: { poId: po.id }, relations: ["items"] });
    for (const grn of grns) {
      const lines = grn.items?.length
        ? grn.items
        : await manager.getRepository(GoodsReceiptItem).find({ where: { goodsReceiptId: grn.id } });
      for (const line of lines) {
        if (Number(line.itemId) === itemId) {
          total += Number(line.remainingQty || 0);
        }
      }
    }
  }

  const totalReceived = await getBlankPoGrnReceivedForItem(manager, materialJobId, itemId);
  const allocRows = await manager.getRepository(JobMaterialAllocation).find({
    where: { jobId: resolvedJobId, itemId },
    relations: ["grnItem", "grnItem.goodsReceipt", "grnItem.goodsReceipt.purchaseOrder"],
  });
  const allocatedFromBlankPo = allocRows.reduce((sum, row) => {
    const gri = (row as any).grnItem;
    const po = gri?.goodsReceipt?.purchaseOrder;
    const isBlankPoBatch = isBlankPurchaseOrder(po);
    return isBlankPoBatch ? sum + grnBatchCommittedFromAllocation(row) : sum;
  }, 0);
  const maxPool = Math.max(0, totalReceived - allocatedFromBlankPo);
  return Math.min(total, maxPool);
}

/** Fix Blank PO GRN remaining when receive/allocation left remainingQty out of sync with job allocations. */
export async function reconcileBlankPoGrnRemaining(
  manager: EntityManager,
  materialJobId: number,
  itemId: number
): Promise<void> {
  const poRepo = manager.getRepository(PurchaseOrder);
  const grnRepo = manager.getRepository(GoodsReceipt);
  const griRepo = manager.getRepository(GoodsReceiptItem);
  const allocRepo = manager.getRepository(JobMaterialAllocation);
  const linkedJobIds = await getBlankPoLinkedJobIds(manager, materialJobId);
  const resolvedJobId = await resolveMaterialJobId(materialJobId, manager);

  const pos = await poRepo.find({ where: { salesOrderItemJobId: In(linkedJobIds) } });
  const blankPos = pos.filter((p) => isBlankPurchaseOrder(p));

  for (const po of blankPos) {
    const received =
      String(po.receivingStatus || "").toLowerCase() === "received" ||
      String(po.status || "").toLowerCase() === "received";
    if (!received) continue;

    const grns = await grnRepo.find({ where: { poId: po.id } });
    for (const grn of grns) {
      const lines = await griRepo.find({ where: { goodsReceiptId: grn.id, itemId } });
      for (const line of lines) {
        const accepted = Number(line.acceptedQty || line.receivedQty || 0);
        if (accepted <= 0) continue;
        const allocRows = await allocRepo.find({ where: { grnItemId: line.id, jobId: resolvedJobId } });
        const committedFromBatch = allocRows.reduce(
          (sum, row) => sum + grnBatchCommittedFromAllocation(row),
          0
        );
        const expectedRemaining = Math.max(0, accepted - committedFromBatch);
        const currentRemaining = Number(line.remainingQty || 0);
        if (currentRemaining !== expectedRemaining) {
          console.log(
            `[reconcileBlankPoGrnRemaining] grnItem=${line.id} job=${resolvedJobId} ` +
              `accepted=${accepted} committed=${committedFromBatch} remaining ${currentRemaining}→${expectedRemaining}`
          );
          line.remainingQty = expectedRemaining;
          await griRepo.save(line);
        }
      }
    }
  }
}

/** Per-GRN breakdown of customer-owned unallocated stock for one BOM component. */
export async function getCustomerOwnedGrnPoolBreakdown(
  manager: EntityManager,
  materialJobId: number,
  salesOrderItemId: number,
  itemId: number
): Promise<CustomerOwnedGrnPoolLine[]> {
  const prefix = freeIssueGrnPrefix(salesOrderItemId);
  const linkedJobIds = await getBlankPoLinkedJobIds(manager, materialJobId);
  const lines = await manager
    .createQueryBuilder(GoodsReceiptItem, "gri")
    .innerJoinAndSelect("gri.goodsReceipt", "gr")
    .leftJoinAndSelect("gr.purchaseOrder", "po")
    .where("gri.itemId = :itemId", { itemId })
    .andWhere("gr.grnNumber LIKE :prefix", { prefix })
    .andWhere(
      new Brackets((qb) => {
        qb.where("gr.jobId IN (:...linkedJobIds)", { linkedJobIds }).orWhere(
          "po.salesOrderItemJobId IN (:...linkedJobIds)",
          { linkedJobIds }
        );
      })
    )
    .orderBy("gri.id", "ASC")
    .getMany();

  const breakdown: CustomerOwnedGrnPoolLine[] = [];
  for (const line of lines) {
    const gr = line.goodsReceipt;
    const po = gr?.purchaseOrder;
    const isBlankPo =
      classifyCustomerOwnedGrnLine(line.ownershipSource, po?.customerId, po?.vendorId) ===
      "blank_po_replacement";
    const receivedQty = Number(line.acceptedQty || line.receivedQty || 0);
    const remainingQty = Number(line.remainingQty || 0);
    if (receivedQty <= 0 && remainingQty <= 0) continue;
    breakdown.push({
      grnId: Number(gr?.id || 0),
      grnNumber: gr?.grnNumber || `GRN #${gr?.id || line.goodsReceiptId}`,
      grnItemId: line.id,
      itemId,
      receivedQty,
      remainingQty,
      source: isBlankPo ? "blank_po_replacement" : "customer_free_issue",
      poNumber: po?.poNumber || null,
      poId: po?.id ?? gr?.poId ?? null,
    });
  }
  return breakdown;
}

export async function getFreeIssueReplacementAvailability(
  manager: EntityManager,
  materialJobId: number,
  salesOrderItemId: number,
  itemId: number
): Promise<FreeIssueReplacementAvailability> {
  const resolvedJobId = await resolveMaterialJobId(materialJobId, manager);
  const allocRows = await manager.getRepository(JobMaterialAllocation).find({
    where: { jobId: resolvedJobId, itemId },
  });
  const allocatedOnJob = allocRows.reduce((sum, row) => sum + Number(row.quantityAllocated || 0), 0);
  const freeIssueGrnRemaining = await getFreeIssueGrnRemainingForItem(
    manager,
    salesOrderItemId,
    itemId,
    resolvedJobId
  );
  const blankPoGrnRemaining = await getBlankPoGrnRemainingForItem(manager, resolvedJobId, itemId);
  const blankPoGrnReceived = await getBlankPoGrnReceivedForItem(manager, resolvedJobId, itemId);

  const destroyLogs = await manager.getRepository(JobComponentConditionLog).find({
    where: { jobId: resolvedJobId, itemId, conditionType: "destroyed" },
  });
  const pendingBlankPoQty = destroyLogs.reduce((sum, log) => {
    if (log.replacementResolved) return sum;
    if (/Blank PO/i.test(log.notes || "")) return sum;
    return sum + Number(log.quantity || 0);
  }, 0);
  const replacementResolved = destroyLogs.length > 0 && destroyLogs.every((log) => log.replacementResolved);
  const customerOwnedPool = freeIssueGrnRemaining + blankPoGrnRemaining;
  const bomRequired = await getBomRequiredQtyForComponent(materialJobId, itemId, manager);
  const extraMaterialPoolQty = freeIssueGrnRemaining + blankPoGrnRemaining;
  const replacementReceivedPendingAllocation = computeReplacementReceivedPendingAllocation(
    freeIssueGrnRemaining,
    blankPoGrnRemaining,
    allocatedOnJob,
    bomRequired,
    destroyLogs
  );
  const customerOwnedGrnPool = await getCustomerOwnedGrnPoolBreakdown(
    manager,
    resolvedJobId,
    salesOrderItemId,
    itemId
  );

  return {
    allocatedOnJob,
    freeIssueGrnRemaining,
    blankPoGrnRemaining,
    blankPoGrnReceived,
    extraMaterialPoolQty,
    replacementReceivedPendingAllocation,
    totalReplaceable: allocatedOnJob + freeIssueGrnRemaining + blankPoGrnRemaining,
    replacementResolved,
    pendingBlankPoQty,
    customerOwnedPool,
    customerOwnedGrnPool,
  };
}

/** Allocate replacement from Blank PO GRN batches (FIFO) onto the material job. */
export async function allocateFreeIssueReplacementFromBlankPoGrn(
  manager: EntityManager,
  materialJobId: number,
  itemId: number,
  qty: number
): Promise<void> {
  const resolvedJobId = await resolveMaterialJobId(materialJobId, manager);
  const poRepo = manager.getRepository(PurchaseOrder);
  const grnRepo = manager.getRepository(GoodsReceipt);
  const linkedJobIds = await getBlankPoLinkedJobIds(manager, materialJobId);
  const pos = await poRepo.find({
    where: { salesOrderItemJobId: In(linkedJobIds) },
    order: { id: "ASC" },
  });
  const blankPos = pos.filter((p) => isBlankPurchaseOrder(p));

  const batches: GoodsReceiptItem[] = [];
  for (const po of blankPos) {
    const grns = await grnRepo.find({ where: { poId: po.id }, order: { id: "ASC" } });
    for (const grn of grns) {
      const lines = await manager.getRepository(GoodsReceiptItem).find({
        where: { goodsReceiptId: grn.id, itemId },
      });
      for (const line of lines) {
        if (Number(line.remainingQty || 0) > 0) batches.push(line);
      }
    }
  }
  batches.sort((a, b) => a.id - b.id);

  let remaining = qty;
  for (const batch of batches) {
    if (remaining <= 0) break;
    const batchRemaining = Number(batch.remainingQty || 0);
    if (batchRemaining <= 0) continue;
    const take = Math.min(remaining, batchRemaining);
    await InventoryService.allocateFromBatch(manager, resolvedJobId, itemId, batch.id, take);
    remaining -= take;
  }

  if (remaining > 0) {
    throw new Error(
      `Insufficient Blank PO GRN stock. Need ${qty}, only ${qty - remaining} available on received Blank PO batches.`
    );
  }
}

/** Validate manual assign from a GRN batch on a free-issue job (warehouse, customer GRN-FREE, or Blank PO). */
export async function assertGrnItemAllowedForFreeIssueManualAllocation(
  manager: EntityManager,
  jobId: number,
  grnItemId: number,
  itemId: number
): Promise<void> {
  const griRepo = manager.getRepository(GoodsReceiptItem);
  const grnItem = await griRepo.findOne({
    where: { id: grnItemId },
    relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
  });
  if (!grnItem?.goodsReceipt) {
    throw new Error(`GRN item ${grnItemId} not found`);
  }
  if (Number(grnItem.itemId) !== itemId) {
    throw new Error("GRN batch does not match this component item.");
  }

  const gr = grnItem.goodsReceipt;
  const po = gr.purchaseOrder;
  const grnNumber = String(gr.grnNumber || "");
  const ownership = classifyCustomerOwnedGrnLine(
    grnItem.ownershipSource,
    po?.customerId,
    po?.vendorId
  );
  const vendorId = Number(po?.vendorId || 0);
  const isWarehouseVendorGrn = vendorId > 0 && ownership !== "blank_po_replacement";
  if (isWarehouseVendorGrn || !grnNumber.startsWith("GRN-FREE-")) {
    return;
  }

  if (ownership === "blank_po_replacement") {
    const allowedBlank = await listBlankPoGrnItemsForJobComponent(manager, jobId, itemId);
    if (allowedBlank.some((line) => line.id === grnItemId)) return;
    throw new Error(
      "This Blank PO GRN is not linked to this job. Receive replacement material on a Blank PO raised for this job, or use warehouse stock."
    );
  }

  const scopedJobIds = await getFreeIssueCustomerGrnJobIds(manager, jobId);
  const grJobId = Number(gr.jobId || 0);
  if (grJobId > 0 && scopedJobIds.includes(grJobId)) return;

  throw new Error(
    "Free Issue materials can only be allocated from a customer GRN received for this sales order line, a Blank PO replacement GRN for this job, or from standard warehouse stock."
  );
}

/** GRN lines from received Blank POs for this job family (for manual assign UI). */
export async function listBlankPoGrnItemsForJobComponent(
  manager: EntityManager,
  jobId: number,
  itemId: number
): Promise<GoodsReceiptItem[]> {
  await reconcileBlankPoGrnRemaining(manager, jobId, itemId);
  const linkedJobIds = await getBlankPoLinkedJobIds(manager, jobId);
  const poRepo = manager.getRepository(PurchaseOrder);
  const griRepo = manager.getRepository(GoodsReceiptItem);
  const blankPos = (await poRepo.find({ where: { salesOrderItemJobId: In(linkedJobIds) } })).filter(
    (p) => isBlankPurchaseOrder(p)
  );
  if (blankPos.length === 0) return [];
  const poIds = blankPos.map((p) => p.id);
  return griRepo
    .createQueryBuilder("gri")
    .innerJoinAndSelect("gri.goodsReceipt", "gr")
    .leftJoinAndSelect("gr.purchaseOrder", "po")
    .where("gri.itemId = :itemId", { itemId })
    .andWhere("gr.poId IN (:...poIds)", { poIds })
    .orderBy("gri.id", "ASC")
    .getMany();
}

/** Clear active tool-breakage blocks when replacement material is back on the job. */
export async function clearToolBreakageBlocksForJobItems(
  manager: EntityManager,
  materialJobId: number,
  itemIds: number[],
  resolutionNote: string
): Promise<number> {
  if (itemIds.length === 0) return 0;

  const jobRepo = manager.getRepository(SalesOrderItemJob);
  const childJobs = await jobRepo.find({
    where: { parentJobId: materialJobId },
    select: ["id"],
  });
  const jobIds = [materialJobId, ...childJobs.map((j) => j.id)];

  const assignmentRepo = manager.getRepository(JobScheduleAssignment);
  const assignments = await assignmentRepo
    .createQueryBuilder("a")
    .leftJoinAndSelect("a.job", "job")
    .where("job.id IN (:...jobIds)", { jobIds })
    .getMany();

  const itemIdSet = new Set(itemIds);
  // Match "Goods In | Component Name" style tool names as well as exact item names.
  let nameNeedles: string[] = [];
  try {
    const { Item } = require("../entity/Item");
    const catalog = await manager.getRepository(Item).find({
      where: itemIds.map((id) => ({ id })),
      select: ["id", "itemName"],
    });
    nameNeedles = catalog
      .map((row: { itemName?: string | null }) => String(row.itemName || "").trim().toLowerCase())
      .filter(Boolean);
  } catch {
    nameNeedles = [];
  }

  const toolNameMatchesItem = (toolNameRaw: unknown): boolean => {
    const toolName = String(toolNameRaw || "")
      .trim()
      .toLowerCase();
    if (!toolName || nameNeedles.length === 0) return false;
    return nameNeedles.some(
      (n) =>
        toolName === n ||
        toolName.endsWith(` | ${n}`) ||
        toolName.endsWith(`| ${n}`) ||
        toolName.includes(` | ${n}`)
    );
  };

  let cleared = 0;

  for (const assignment of assignments) {
    const meta = parseAssignmentNotes(assignment.notes);
    let blocks = Array.isArray(meta._toolBreakageBlocks)
      ? [...(meta._toolBreakageBlocks as any[])]
      : meta._toolBreakageBlock
        ? [meta._toolBreakageBlock as any]
        : [];
    const history = Array.isArray(meta._toolBreakageHistory)
      ? [...(meta._toolBreakageHistory as any[])]
      : [];

    const before = blocks.length;
    blocks = blocks.filter((b: any) => {
      const blockItemId = Number(b.toolItemId || 0);
      if (blockItemId && itemIdSet.has(blockItemId)) return false;
      if (b.shortageItems?.some((s: any) => itemIdSet.has(Number(s.componentItemId)))) return false;
      if (toolNameMatchesItem(b.toolName)) return false;
      return true;
    });

    history.forEach((h: any) => {
      if (h.resolvedAt) return;
      const hItemId = Number(h.toolItemId || 0);
      if (
        (hItemId && itemIdSet.has(hItemId)) ||
        h.shortageItems?.some((s: any) => itemIdSet.has(Number(s.componentItemId))) ||
        toolNameMatchesItem(h.toolName)
      ) {
        h.resolvedAt = new Date().toISOString();
        h.resolutionNotes = resolutionNote;
        h.isBlocked = false;
      }
    });

    if (blocks.length < before) {
      cleared += before - blocks.length;
      const remainingBlocked = blocks.filter((b: any) => b?.isBlocked);
      assignment.notes = JSON.stringify({
        ...meta,
        _toolBreakageBlock: remainingBlocked[0] ?? null,
        _toolBreakageBlocks: remainingBlocked,
        _toolBreakageAlert: remainingBlocked.length > 0 ? meta._toolBreakageAlert : null,
        _toolBreakageHistory: history,
        _latestComment: resolutionNote,
      });
      await assignmentRepo.save(assignment);
    }
  }

  return cleared;
}

export async function getFreeIssueComponentReceiptRows(
  manager: EntityManager,
  salesOrderItemId: number,
  jobId: number
): Promise<Map<number, FreeIssueComponentReceiptRow>> {
  const prefix = freeIssueGrnPrefix(salesOrderItemId);
  const linkedJobIds = await getBlankPoLinkedJobIds(manager, jobId);
  const grnRows = await manager
    .createQueryBuilder(GoodsReceiptItem, "gri")
    .select("gri.itemId", "itemId")
    .addSelect("COALESCE(SUM(gri.acceptedQty), 0)", "received")
    .addSelect("COALESCE(SUM(gri.remainingQty), 0)", "remaining")
    .innerJoin("gri.goodsReceipt", "gr")
    .leftJoin("gr.purchaseOrder", "po")
    .where("gr.grnNumber LIKE :prefix", { prefix })
    .andWhere("gr.jobId IN (:...linkedJobIds)", { linkedJobIds })
    .andWhere(`NOT (${isBlankPoGrnLineSql()})`)
    .andWhere(isFreeIssueGrnLineSql())
    .groupBy("gri.itemId")
    .getRawMany();

  const allocRows = await manager
    .createQueryBuilder(JobMaterialAllocation, "a")
    .select("a.itemId", "itemId")
    .addSelect("COALESCE(SUM(a.quantityAllocated), 0)", "allocated")
    .where("a.jobId = :jobId", { jobId })
    .groupBy("a.itemId")
    .getRawMany();

  const map = new Map<number, FreeIssueComponentReceiptRow>();
  for (const row of grnRows) {
    const itemId = Number(row.itemId);
    if (!itemId) continue;
    map.set(itemId, {
      itemId,
      grnFreeReceived: Number(row.received || 0),
      grnFreeRemaining: Number(row.remaining || 0),
      allocatedOnJob: 0,
    });
  }
  for (const row of allocRows) {
    const itemId = Number(row.itemId);
    if (!itemId) continue;
    const existing = map.get(itemId) || {
      itemId,
      grnFreeReceived: 0,
      grnFreeRemaining: 0,
      allocatedOnJob: 0,
    };
    existing.allocatedOnJob = Number(row.allocated || 0);
    map.set(itemId, existing);
  }
  return map;
}

/** Cap receive quantities so customer GRN cannot exceed BOM requirement. */
export function capFreeIssueReceiveQuantities(
  entries: Array<{ itemId: number; qty: number }>,
  requiredByItem: Map<number, number>,
  receiptRows: Map<number, FreeIssueComponentReceiptRow>
): Array<{ itemId: number; qty: number }> {
  const capped: Array<{ itemId: number; qty: number }> = [];
  for (const entry of entries) {
    const required = requiredByItem.get(entry.itemId) ?? 0;
    const already = receiptRows.get(entry.itemId)?.grnFreeReceived ?? 0;
    const stillNeeded = Math.max(0, required - already);
    if (stillNeeded <= 0) continue;
    const qty = Math.min(entry.qty, stillNeeded);
    if (qty > 0) capped.push({ itemId: entry.itemId, qty });
  }
  return capped;
}

/**
 * When a Blank PO (customer free-issue replacement) is received, record receipt only.
 * Prefer {@link autoAllocateBlankPoReplacementToJob} afterward to put stock on the job.
 */
export async function recordBlankPoReplacementReceived(
  manager: EntityManager,
  po: PurchaseOrder,
  grn: GoodsReceipt
): Promise<Array<{ itemId: number; quantity: number }>> {
  if (!isBlankPurchaseOrder(po) || !po.salesOrderItemJobId) return [];

  const jobId = await resolveMaterialJobId(Number(po.salesOrderItemJobId), manager);
  if (grn.id && Number(grn.jobId || 0) !== jobId) {
    grn.jobId = jobId;
    await manager.getRepository(GoodsReceipt).update(grn.id, { jobId });
  }
  const job = await manager.getRepository(SalesOrderItemJob).findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  if (!job) return [];

  const grnItemRepo = manager.getRepository(GoodsReceiptItem);
  const grnItems = grn.items?.length
    ? grn.items
    : await grnItemRepo.find({ where: { goodsReceiptId: grn.id } });

  const received: Array<{ itemId: number; quantity: number }> = [];
  const logRepo = manager.getRepository(JobComponentConditionLog);
  const poLabel = po.poNumber || `PO #${po.id}`;
  const grnLabel = grn.grnNumber || `GRN #${grn.id}`;
  const receivedNote = `Blank PO ${poLabel} received on ${grnLabel}.`;

  for (const line of grnItems) {
    const itemId = Number(line.itemId || 0);
    if (!itemId) continue;

    const qty = Number(line.acceptedQty || line.receivedQty || line.remainingQty || 0);
    if (qty <= 0) continue;
    received.push({ itemId, quantity: qty });

    const unresolvedDestroy = await logRepo.find({
      where: { jobId, itemId, conditionType: "destroyed", replacementResolved: false },
      order: { createdAt: "ASC" },
    });
    for (const log of unresolvedDestroy) {
      if (/Blank PO.*received/i.test(log.notes || "")) continue;
      log.notes = appendJobNotes(log.notes, receivedNote);
      await logRepo.save(log);
    }
  }

  if (received.length > 0) {
    const receiveMarker = `Blank PO replacement (${poLabel}) received on ${grnLabel}`;
    if (!jobNotesContainsMarker(job.job_notes, receiveMarker)) {
      const lines = received.map((r) => `${r.quantity} x item #${r.itemId}`).join(", ");
      const stamp = new Date().toLocaleString("en-GB");
      const note = `[${stamp}] ${receiveMarker}: ${lines}. Auto-allocated onto the job where BOM coverage still needed. Leftover stays on this job until completion, then it is returned to the customer and is not warehouse inventory.`;
      job.job_notes = appendJobNotes(job.job_notes, note);
      await manager.getRepository(SalesOrderItemJob).save(job);

      try {
        const { notifyFreeIssueReplacementReceived } = require("./freeIssueNotificationService");
        await notifyFreeIssueReplacementReceived({
          materialJobId: jobId,
          jobNumber: job.job_number,
          poNumber: po.poNumber,
          grnNumber: grn.grnNumber,
          lines: received,
        });
      } catch (notifyErr: any) {
        console.warn("[FreeIssue] Replacement received notification failed:", notifyErr?.message || notifyErr);
      }
    }
  }

  return received;
}

/**
 * After Blank PO GRN receive: allocate replacement onto the job from the Blank PO pool
 * (and unlock when BOM coverage is restored). Mirrors vendor PO auto-allocate.
 */
export async function autoAllocateBlankPoReplacementToJob(
  manager: EntityManager,
  po: PurchaseOrder,
  received: Array<{ itemId: number; quantity: number }>
): Promise<number> {
  if (!isBlankPurchaseOrder(po) || !po.salesOrderItemJobId || received.length === 0) return 0;

  const resolvedJobId = await resolveMaterialJobId(Number(po.salesOrderItemJobId), manager);
  const job = await manager.getRepository(SalesOrderItemJob).findOne({
    where: { id: resolvedJobId },
    relations: ["item"],
  });
  if (!job?.item?.id) return 0;

  const salesOrderItemId = Number(job.item.id);
  const toUnlock: Array<{ itemId: number; qtyToAdd: number }> = [];
  let allocatedTotal = 0;

  for (const row of received) {
    const itemId = Number(row.itemId);
    if (!itemId) continue;

    await reconcileBlankPoGrnRemaining(manager, resolvedJobId, itemId);
    const bomRequired = await getBomRequiredQtyForComponent(resolvedJobId, itemId, manager);
    const avail = await getFreeIssueReplacementAvailability(
      manager,
      resolvedJobId,
      salesOrderItemId,
      itemId
    );

    if (bomRequired > 0 && avail.allocatedOnJob + 1e-9 >= bomRequired) {
      toUnlock.push({ itemId, qtyToAdd: 0 });
      continue;
    }

    const shortfall =
      bomRequired > 0
        ? Math.max(0, bomRequired - avail.allocatedOnJob)
        : Math.max(0, Number(row.quantity || 0));
    const qtyToAdd = Math.min(
      shortfall,
      Math.max(0, avail.blankPoGrnRemaining),
      Math.max(0, Number(row.quantity || 0))
    );
    if (qtyToAdd <= 0) continue;

    // Full coverage → use unlock path. Partial → put stock on job without requiring unlock.
    if (bomRequired > 0 && avail.allocatedOnJob + qtyToAdd + 1e-9 >= bomRequired) {
      toUnlock.push({ itemId, qtyToAdd });
    } else {
      await allocateFreeIssueReplacementFromBlankPoGrn(manager, resolvedJobId, itemId, qtyToAdd);
      allocatedTotal += qtyToAdd;
      console.log(
        `[FreeIssue] Blank PO auto-alloc (partial) job=${resolvedJobId} item=${itemId} qty=${qtyToAdd}`
      );
    }
  }

  if (toUnlock.length > 0) {
    await allocateFreeIssueReplacementAndUnlock(
      manager,
      resolvedJobId,
      salesOrderItemId,
      toUnlock,
      "System (Blank PO GRN)",
      `Auto-allocated from Blank PO ${po.poNumber || po.id} on receive`
    );
    allocatedTotal += toUnlock.reduce((s, i) => s + Number(i.qtyToAdd || 0), 0);
  }

  return allocatedTotal;
}

export async function markDestroyedReplacementsResolvedForItem(
  manager: EntityManager,
  materialJobId: number,
  itemId: number,
  actorName: string,
  detail: string
): Promise<void> {
  const resolvedJobId = await resolveMaterialJobId(materialJobId, manager);
  const logRepo = manager.getRepository(JobComponentConditionLog);
  const unresolvedDestroy = await logRepo.find({
    where: {
      jobId: resolvedJobId,
      itemId,
      conditionType: "destroyed",
      replacementResolved: false,
    },
    order: { createdAt: "ASC" },
  });
  for (const log of unresolvedDestroy) {
    log.replacementResolved = true;
    log.notes = appendJobNotes(
      log.notes,
      `[${new Date().toLocaleString("en-GB")}] ${detail} (${actorName}).`
    );
    await logRepo.save(log);
  }
}

/** Admin explicitly allocates replacement from customer-owned GRN pool and unlocks blocked operations. */
export async function allocateFreeIssueReplacementAndUnlock(
  manager: EntityManager,
  materialJobId: number,
  salesOrderItemId: number,
  items: Array<{ itemId: number; qtyToAdd: number }>,
  actorName: string,
  notes?: string
): Promise<void> {
  const resolvedJobId = await resolveMaterialJobId(materialJobId, manager);
  const logRepo = manager.getRepository(JobComponentConditionLog);
  const touchedItemIds: number[] = [];

  for (const item of items) {
    const qtyToAdd = Math.max(0, Number(item.qtyToAdd || 0));
    const bomRequired = await getBomRequiredQtyForComponent(resolvedJobId, item.itemId, manager);

    await reconcileBlankPoGrnRemaining(manager, resolvedJobId, item.itemId);

    const avail = await getFreeIssueReplacementAvailability(
      manager,
      resolvedJobId,
      salesOrderItemId,
      item.itemId
    );

    if (bomRequired > 0 && avail.allocatedOnJob >= bomRequired) {
      await markDestroyedReplacementsResolvedForItem(
        manager,
        resolvedJobId,
        item.itemId,
        actorName,
        `Replacement requirement satisfied — ${avail.allocatedOnJob} pcs already allocated on job`
      );
      touchedItemIds.push(item.itemId);
      continue;
    }

    if (qtyToAdd <= 0) {
      continue;
    }

    if (qtyToAdd > avail.replacementReceivedPendingAllocation) {
      throw new Error(
        `Cannot allocate ${qtyToAdd} pcs for item #${item.itemId}. Extra material available: ${avail.extraMaterialPoolQty} pcs in customer pool (${avail.replacementReceivedPendingAllocation} allocatable for current replacement need). Receive Blank PO or GRN-FREE stock first.`
      );
    }

    let remaining = qtyToAdd;
    if (avail.blankPoGrnRemaining > 0 && remaining > 0) {
      const fromBlank = Math.min(remaining, avail.blankPoGrnRemaining);
      await allocateFreeIssueReplacementFromBlankPoGrn(
        manager,
        resolvedJobId,
        item.itemId,
        fromBlank
      );
      remaining -= fromBlank;
    }
    if (remaining > 0) {
      const afterBlank = await getFreeIssueReplacementAvailability(
        manager,
        resolvedJobId,
        salesOrderItemId,
        item.itemId
      );
      if (afterBlank.freeIssueGrnRemaining < remaining) {
        throw new Error(
          `Insufficient replacement material for item #${item.itemId}. Extra material available: ${avail.extraMaterialPoolQty} pcs in customer pool.`
        );
      }
      await allocateFreeIssueReplacementFromGrn(
        manager,
        resolvedJobId,
        salesOrderItemId,
        item.itemId,
        remaining
      );
    }

    const after = await getFreeIssueReplacementAvailability(
      manager,
      resolvedJobId,
      salesOrderItemId,
      item.itemId
    );
    if (bomRequired > 0 && after.allocatedOnJob < bomRequired) {
      throw new Error(
        `Allocated ${qtyToAdd} pcs but job still needs ${bomRequired - after.allocatedOnJob} more on job before the operation can unlock.`
      );
    }

    await markDestroyedReplacementsResolvedForItem(
      manager,
      resolvedJobId,
      item.itemId,
      actorName,
      `Replacement allocated (${qtyToAdd} pcs from customer pool)`
    );
    touchedItemIds.push(item.itemId);
  }

  if (touchedItemIds.length === 0 && items.length > 0) {
    return;
  }

  const job = await manager.getRepository(SalesOrderItemJob).findOne({ where: { id: resolvedJobId } });
  if (job && touchedItemIds.length > 0) {
    const stamp = new Date().toLocaleString("en-GB");
    const lines = items.map((i) => `${i.qtyToAdd} x item #${i.itemId}`).join(", ");
    const allocNote =
      `[${stamp}] Admin (${actorName}) allocated replacement and unlocked operation: ${lines}.` +
      (notes?.trim() ? ` ${notes.trim()}` : "");
    job.job_notes = appendJobNotes(job.job_notes, allocNote);
    job.resourcesAllocated = true;
    job.allocationDate = job.allocationDate || new Date();
    await manager.getRepository(SalesOrderItemJob).save(job);
  }

  const itemIds = items.map((i) => i.itemId);
  await clearToolBreakageBlocksForJobItems(
    manager,
    resolvedJobId,
    itemIds,
    `[Replacement allocated] Admin (${actorName}) — material allocated to job; operation can resume.`
  );

  try {
    const { notifyFreeIssueReplacementAllocated } = require("./freeIssueNotificationService");
    await notifyFreeIssueReplacementAllocated({
      materialJobId: resolvedJobId,
      jobNumber: job?.job_number,
      actorName,
      lines: items,
    });
  } catch (notifyErr: any) {
    console.warn("[FreeIssue] Replacement allocated notification failed:", notifyErr?.message || notifyErr);
  }
}

/** @deprecated Use recordBlankPoReplacementReceived — kept for import compatibility */
export const allocateBlankPoReplacementToJob = recordBlankPoReplacementReceived;

/**
 * Unallocated Blank PO quantity is customer material for this job only.
 * Once the job is completed, that leftover is returned to the customer and removed from the receipt.
 * It is never written to warehouse inventory.
 */
export async function sendBackUnallocatedBlankPo(
  manager: EntityManager,
  jobId: number,
  options?: { force?: boolean }
): Promise<number> {
  const materialJobId = await resolveMaterialJobId(jobId, manager);
  const jobRepo = manager.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({ where: { id: materialJobId } });
  if (!job) return 0;
  if (!options?.force && job.status !== "Completed") return 0;

  const linkedJobIds = await getBlankPoLinkedJobIds(manager, materialJobId);
  const poRepo = manager.getRepository(PurchaseOrder);
  const grnRepo = manager.getRepository(GoodsReceipt);
  const pos = await poRepo.find({ where: { salesOrderItemJobId: In(linkedJobIds) } });
  const blankPos = pos.filter((p) => isBlankPurchaseOrder(p));
  let sentBack = 0;
  const parts: string[] = [];

  for (const po of blankPos) {
    const grns = await grnRepo.find({ where: { poId: po.id }, relations: ["items"] });
    for (const grn of grns) {
      for (const line of grn.items || []) {
        const surplus = Number(line.remainingQty || 0);
        if (surplus <= 0) continue;
        const ownership = classifyCustomerOwnedGrnLine(
          line.ownershipSource,
          po.customerId,
          po.vendorId
        );
        if (ownership !== "blank_po_replacement") continue;
        line.remainingQty = 0;
        const note = `Returned ${surplus} leftover pcs to the customer. Not added to inventory.`;
        line.issueNotes = line.issueNotes ? `${line.issueNotes}\n${note}` : note;
        await manager.getRepository(GoodsReceiptItem).save(line);
        sentBack += surplus;
        parts.push(`${surplus} x item #${line.itemId || "?"}`);
      }
    }
  }

  if (sentBack > 0) {
    const stamp = new Date().toLocaleString("en-GB");
    const marker = `Blank PO leftover returned to customer`;
    if (!jobNotesContainsMarker(job.job_notes, marker)) {
      job.job_notes = appendJobNotes(
        job.job_notes,
        `[${stamp}] ${marker}: ${parts.join(", ")}. Not added to warehouse inventory.`
      );
      await jobRepo.save(job);
    }
  }

  return sentBack;
}

/** Backfill destroy-log notes when a Blank PO was received before record-only flow existed. */
export async function healBlankPoReplacementsForJob(jobId: number): Promise<void> {
  await AppDataSource.transaction(async (manager) => {
    const job = await manager.getRepository(SalesOrderItemJob).findOne({
      where: { id: jobId },
      relations: ["item"],
    });
    if (!job) return;

    const dedupedNotes = dedupeJobNoteLines(job.job_notes);
    if (dedupedNotes !== (job.job_notes || "").trim()) {
      job.job_notes = dedupedNotes;
      await manager.getRepository(SalesOrderItemJob).save(job);
    }

    const isFreeIssue = Boolean(job.item?.free_issue || job.sourceType === "free_issue");
    if (!isFreeIssue) return;

    const materialJobId = await resolveMaterialJobId(jobId, manager);
    const poRepo = manager.getRepository(PurchaseOrder);
    const grnRepo = manager.getRepository(GoodsReceipt);
    const pos = await poRepo.find({ where: { salesOrderItemJobId: materialJobId } });
    const blankPos = pos.filter((p) => isBlankPurchaseOrder(p));
    for (const po of blankPos) {
      const received =
        String(po.receivingStatus || "").toLowerCase() === "received" ||
        String(po.status || "").toLowerCase() === "received";
      if (!received) continue;
      const grns = await grnRepo.find({
        where: { poId: po.id },
        relations: ["items"],
        order: { id: "ASC" },
      });
      for (const grn of grns) {
        const recorded = await recordBlankPoReplacementReceived(manager, po, grn);
        if (recorded.length > 0) {
          await autoAllocateBlankPoReplacementToJob(manager, po, recorded);
        }
      }
    }
  });
}
