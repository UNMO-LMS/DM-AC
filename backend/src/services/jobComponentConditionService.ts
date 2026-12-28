import { EntityManager, IsNull, In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { MoreThan } from "typeorm";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { PurchaseComment } from "../entity/PurchaseComment";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { JobComponentConditionLog } from "../entity/JobComponentConditionLog";
import { InventoryService } from "./InventoryService";
import { submitToolCondition } from "./toolConditionService";
import { generatePurchaseOrderNumber } from "../controllers/purchaseOrder.controller";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { getActiveToolBreakageBlock } from "./schedulingAssignmentMeta";
import { appendJobNotes as appendJobNote } from "../utils/jobNotes";
import { sendBackUnallocatedBlankPo } from "./freeIssueMaterialService";

export interface ReusableComponentInput {
  componentItemId: number;
  quantity: number;
}

export interface DestroyedComponentInput {
  componentItemId: number;
  quantity: number;
  replacementQuantity?: number;
  grnItemId?: number | null;
}

export type ComponentConditionReplacementStatus =
  | "no_replacement"
  | "reserve_covered"
  | "po_pending"
  | "po_linked"
  | "po_received"
  | "resolved"
  | "awaiting_po";

export interface ComponentConditionHistoryEntry {
  id: number;
  itemId: number;
  itemName: string;
  conditionType: "reusable" | "destroyed";
  quantity: number;
  notes: string | null;
  replacementResolved: boolean;
  replacementPoNumber?: string | null;
  replacementPoId?: number | null;
  operationContinued?: boolean;
  operationHalted?: boolean;
  replacementStatus?: ComponentConditionReplacementStatus;
  createdAt: string;
}

export interface ComponentConditionSummaryRow {
  componentItemId: number;
  componentItemName: string;
  /** Tooling regrindable=Yes or Consumables reorder=Yes */
  breakageReusableEligible?: boolean;
  isDestructionEligible?: boolean;
  isReusableEligible?: boolean;
  tooling_regrindable?: boolean;
  consumables_reorderable?: boolean;
  inventoryCategory?: string | null;
  allocatedOnJob: number;
  returnedReusable: number;
  destroyed: number;
  remainingOnJob: number;
  /** Destroyed qty logged but not yet covered by a Blank PO */
  pendingBlankPoQty: number;
  /** Destroyed qty with no Blank PO yet — includes "no replacement required" decisions (optional to raise) */
  optionalBlankPoQty?: number;
  /** Qty on open (unreceived) Blank PO lines for this component */
  openBlankPoQty?: number;
  linkedBlankPoNumber?: string | null;
  linkedBlankPoId?: number | null;
  /** Unallocated qty on received Blank PO GRN batches */
  blankPoGrnRemainingQty?: number;
  /** GRN-FREE + Blank PO GRN pool not yet on job */
  extraMaterialPoolQty?: number;
  /** Pcs that can be allocated right now (pool capped by replacement need) */
  replacementAllocatableQty?: number;
  customerOwnedGrnPool?: Array<{
    grnId: number;
    grnNumber: string;
    grnItemId: number;
    itemId: number;
    receivedQty: number;
    remainingQty: number;
    source: "customer_free_issue" | "blank_po_replacement";
    poNumber: string | null;
    poId: number | null;
  }>;
  /** Qty still on job from warehouse GRN / on-hand (eligible for reusable return to stock). */
  warehouseRemainingOnJob?: number;
  /** Qty still on job from customer free-issue or Blank PO batches (not warehouse return). */
  customerRemainingOnJob?: number;
}

async function getBomRequiredQtyForComponent(
  jobId: number,
  itemId: number,
  manager?: EntityManager
): Promise<number> {
  const materialJobId = await resolveMaterialJobId(jobId, manager);
  const { BOMExplosionService } = require("./bomExplosionService");
  const demand = await BOMExplosionService.explodeBOMForJob(materialJobId);
  const row = (demand || []).find((d: any) => Number(d.componentItemId) === itemId);
  return Number(row?.totalDemand ?? 0);
}

function isCoveredByOnJobReserve(notes: string): boolean {
  return /Covered by on-job reserve/i.test(notes);
}

async function sumAllocatedOnJob(jobId: number, itemId: number, manager?: EntityManager): Promise<number> {
  const materialJobId = await resolveMaterialJobId(jobId, manager);
  const repo = manager
    ? manager.getRepository(JobMaterialAllocation)
    : AppDataSource.getRepository(JobMaterialAllocation);
  const rows = await repo.find({ where: { jobId: materialJobId, itemId } });
  return rows.reduce((sum, row) => sum + Number(row.quantityAllocated || 0), 0);
}

/** Job material allocations are stored on the parent production job when present. */
async function resolveMaterialJobId(jobId: number, manager?: EntityManager): Promise<number> {
  const allocRepo = manager
    ? manager.getRepository(JobMaterialAllocation)
    : AppDataSource.getRepository(JobMaterialAllocation);
  const jobRepo = manager
    ? manager.getRepository(SalesOrderItemJob)
    : AppDataSource.getRepository(SalesOrderItemJob);

  const directCount = await allocRepo.count({ where: { jobId } });
  if (directCount > 0) return jobId;

  const job = await jobRepo.findOne({ where: { id: jobId }, relations: ["item"] });
  if (job?.parentJobId) {
    const parentCount = await allocRepo.count({ where: { jobId: job.parentJobId } });
    if (parentCount > 0) return job.parentJobId;
  }

  if (job?.item?.id) {
    const parentProdJob = await jobRepo.findOne({
      where: { item: { id: job.item.id }, job_type: "Production" as any },
      select: ["id"],
    });
    if (parentProdJob?.id) {
      const prodCount = await allocRepo.count({ where: { jobId: parentProdJob.id } });
      if (prodCount > 0) return parentProdJob.id;
    }
  }

  return job?.parentJobId || jobId;
}

async function findScheduleAssignmentsForMaterialJob(
  materialJobId: number,
  assignmentRepo: any,
  assignmentId?: number
): Promise<any[]> {
  if (assignmentId) {
    const one = await assignmentRepo.findOne({ where: { id: assignmentId } });
    return one ? [one] : [];
  }
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const childJobs = await jobRepo.find({
    where: { parentJobId: materialJobId },
    select: ["id"],
  });
  const jobIds = [materialJobId, ...childJobs.map((j) => j.id)];
  return assignmentRepo
    .createQueryBuilder("a")
    .leftJoinAndSelect("a.job", "job")
    .where("job.id IN (:...jobIds)", { jobIds })
    .andWhere("a.schedulingStatus NOT IN (:...done)", { done: ["completed", "cancelled"] })
    .orderBy("a.id", "DESC")
    .getMany();
}

/** Qty on open (unreceived) Blank PO lines for this component on job-linked POs. */
async function sumOpenBlankPoQtyForItem(
  jobId: number,
  itemId: number,
  manager?: EntityManager
): Promise<number> {
  const m = manager || AppDataSource.manager;
  const { getFreeIssueScopedJobIds } = require("./freeIssueMaterialService");
  const linkedJobIds = await getFreeIssueScopedJobIds(m, jobId);
  const poRepo = m.getRepository(PurchaseOrder);
  const poiRepo = m.getRepository(PurchaseOrderItem);
  const pos = await poRepo.find({ where: { salesOrderItemJobId: In(linkedJobIds) } });
  let total = 0;
  for (const po of pos) {
    if (!po.customerId || po.vendorId) continue;
    const recv = String(po.receivingStatus || po.status || "").toLowerCase();
    if (recv === "received" || recv === "partially received") continue;
    const lines = await poiRepo.find({ where: { poId: po.id, itemId } });
    total += lines.reduce((s, l) => s + Number(l.orderQuantity || 0), 0);
  }
  return total;
}

function parseBlankPoNumberFromNotes(notes: string | null | undefined): string | null {
  const match = (notes || "").match(/Blank PO\s+(PO#[^\s,)]+|PO-[^\s,)]+|[^\s,)]+)/i);
  return match ? match[1] : null;
}

function isReplacementAllocated(notes: string): boolean {
  return /Replacement allocated/i.test(notes);
}

/** Operation unblocked — does not mean a Blank PO can never be raised. */
function isNoReplacementRequired(notes: string): boolean {
  return /Replacement not required/i.test(notes);
}

function isLogExplicitlyCovered(notes: string): boolean {
  return isNoReplacementRequired(notes) || isReplacementAllocated(notes);
}

/** Open unreceived Blank PO line for this component (from PO form lines, not destroy-log notes). */
async function getOpenBlankPoLineForItem(
  jobId: number,
  itemId: number,
  manager?: EntityManager
): Promise<{ poId: number; poNumber: string; qty: number } | null> {
  const m = manager || AppDataSource.manager;
  const materialJobId = await resolveMaterialJobId(jobId, m);
  const jobFlags = await m.getRepository(SalesOrderItemJob).findOne({
    where: { id: materialJobId },
    relations: ["item"],
  });
  const isFreeIssueJob =
    jobFlags?.sourceType === "free_issue" || Boolean(jobFlags?.item?.free_issue);
  if (!isFreeIssueJob) return null;

  const { getFreeIssueScopedJobIds } = require("./freeIssueMaterialService");
  const linkedJobIds = await getFreeIssueScopedJobIds(m, jobId);
  const poRepo = m.getRepository(PurchaseOrder);
  const poiRepo = m.getRepository(PurchaseOrderItem);
  const pos = await poRepo.find({
    where: { salesOrderItemJobId: In(linkedJobIds) },
    order: { createdAt: "DESC" },
  });
  for (const po of pos) {
    if (!po.customerId || po.vendorId) continue;
    const recv = String(po.receivingStatus || po.status || "").toLowerCase();
    if (recv === "received" || recv === "partially received") continue;
    const lines = await poiRepo.find({ where: { poId: po.id, itemId } });
    const qty = lines.reduce((s, l) => s + Number(l.orderQuantity || 0), 0);
    if (qty > 0) {
      return { poId: po.id, poNumber: po.poNumber || `PO#${po.id}`, qty };
    }
  }
  return null;
}

async function blankPoLineQtyForItem(
  manager: EntityManager,
  poId: number,
  itemId: number
): Promise<number> {
  const lines = await manager.getRepository(PurchaseOrderItem).find({ where: { poId, itemId } });
  return lines.reduce((s, l) => s + Number(l.orderQuantity || 0), 0);
}

function deriveReplacementStatus(
  log: JobComponentConditionLog,
  verifiedPoNumber: string | null
): ComponentConditionReplacementStatus {
  const notes = log.notes || "";
  if (isReplacementAllocated(notes)) return "resolved";
  if (verifiedPoNumber) return "po_linked";
  if (isCoveredByOnJobReserve(notes)) return "reserve_covered";
  if (isNoReplacementRequired(notes)) return "no_replacement";
  const continued = /continued without halting|operation continued/i.test(notes);
  const halted = /halted|replacement required before resume/i.test(notes);
  if (continued || halted) return "po_pending";
  if (!log.replacementResolved) return "awaiting_po";
  return isLogExplicitlyCovered(notes) ? "resolved" : "po_pending";
}

async function resolveDestroyReplacementStatus(
  materialJobId: number,
  log: JobComponentConditionLog,
  parsedPoNumber: string | null
): Promise<{
  replacementStatus: ComponentConditionReplacementStatus;
  verifiedPoNumber: string | null;
  verifiedPoId: number | null;
}> {
  const notes = log.notes || "";
  if (isReplacementAllocated(notes) || log.replacementResolved) {
    return { replacementStatus: "resolved", verifiedPoNumber: null, verifiedPoId: null };
  }
  if (isCoveredByOnJobReserve(notes)) {
    return { replacementStatus: "reserve_covered", verifiedPoNumber: null, verifiedPoId: null };
  }
  if (isNoReplacementRequired(notes)) {
    return { replacementStatus: "no_replacement", verifiedPoNumber: null, verifiedPoId: null };
  }

  const bomRequired = await getBomRequiredQtyForComponent(materialJobId, log.itemId);
  const onJob = await sumAllocatedOnJob(materialJobId, log.itemId);
  if (bomRequired > 0 && onJob >= bomRequired) {
    return { replacementStatus: "resolved", verifiedPoNumber: null, verifiedPoId: null };
  }

  let verifiedPoNumber: string | null = null;
  let verifiedPoId: number | null = null;
  if (parsedPoNumber) {
    const po = await AppDataSource.getRepository(PurchaseOrder).findOne({
      where: { poNumber: parsedPoNumber },
    });
    if (po?.customerId && !po.vendorId) {
      const lineQty = await blankPoLineQtyForItem(AppDataSource.manager, po.id, log.itemId);
      if (lineQty > 0) {
        verifiedPoNumber = parsedPoNumber;
        verifiedPoId = po.id;
        const recv = String(po.receivingStatus || po.status || "").toLowerCase();
        if (recv === "received" || recv === "partially received") {
          const { getBlankPoGrnRemainingForItem } = require("./freeIssueMaterialService");
          const poolRemaining = await getBlankPoGrnRemainingForItem(
            AppDataSource.manager,
            materialJobId,
            log.itemId
          );
          if (poolRemaining > 0) {
            return { replacementStatus: "po_received", verifiedPoNumber, verifiedPoId };
          }
          return { replacementStatus: "resolved", verifiedPoNumber, verifiedPoId };
        }
        return { replacementStatus: "po_linked", verifiedPoNumber, verifiedPoId };
      }
    }
  }

  return {
    replacementStatus: deriveReplacementStatus(log, verifiedPoNumber),
    verifiedPoNumber,
    verifiedPoId,
  };
}

/** Sum destroyed logs not yet covered by a verified Blank PO or explicit resolution. */
async function sumPendingBlankPoQty(
  jobId: number,
  itemId: number,
  manager?: EntityManager
): Promise<number> {
  const materialJobId = await resolveMaterialJobId(jobId, manager);
  const m = manager || AppDataSource.manager;
  const jobRepo = m.getRepository(SalesOrderItemJob);
  const jobFlags = await jobRepo.findOne({
    where: { id: materialJobId },
    relations: ["item"],
  });
  const isFreeIssueJob =
    jobFlags?.sourceType === "free_issue" || Boolean(jobFlags?.item?.free_issue);
  if (!isFreeIssueJob) return 0;

  const bomRequired = await getBomRequiredQtyForComponent(materialJobId, itemId, m);
  const onJob = await sumAllocatedOnJob(materialJobId, itemId, m);
  if (bomRequired > 0 && onJob >= bomRequired) {
    return 0;
  }
  const logRepo = m.getRepository(JobComponentConditionLog);
  const poRepo = m.getRepository(PurchaseOrder);
  const logs = await logRepo.find({
    where: { jobId: materialJobId, itemId, conditionType: "destroyed" },
    order: { createdAt: "ASC" },
  });

  let openPoCover = await sumOpenBlankPoQtyForItem(materialJobId, itemId, m);
  let pending = 0;

  for (const log of logs) {
    const qty = Number(log.quantity || 0);
    if (qty <= 0) continue;
    const notes = log.notes || "";

    if (isCoveredByOnJobReserve(notes)) continue;
    if (isLogExplicitlyCovered(notes)) continue;

    const poNumber = parseBlankPoNumberFromNotes(notes);
    if (poNumber) {
      const po = await poRepo.findOne({ where: { poNumber } });
      if (po?.customerId && !po.vendorId) {
        const lineQty = await blankPoLineQtyForItem(m, po.id, itemId);
        if (lineQty > 0) {
          openPoCover = Math.max(0, openPoCover - qty);
          continue;
        }
      }
      pending += qty;
      continue;
    }

    if (log.replacementResolved) {
      // Only trust the flag when the log records an explicit resolution path.
      if (isLogExplicitlyCovered(notes) || isCoveredByOnJobReserve(notes)) continue;
      pending += qty;
      continue;
    }

    if (openPoCover > 0) {
      const cover = Math.min(qty, openPoCover);
      openPoCover -= cover;
      if (cover >= qty) continue;
      pending += qty - cover;
      continue;
    }

    pending += qty;
  }

  return pending;
}

/** Destroyed qty without a verified Blank PO — still raisable after "no replacement required". */
async function sumOptionalBlankPoQty(
  jobId: number,
  itemId: number,
  manager?: EntityManager
): Promise<number> {
  const materialJobId = await resolveMaterialJobId(jobId, manager);
  const m = manager || AppDataSource.manager;
  const jobFlags = await m.getRepository(SalesOrderItemJob).findOne({
    where: { id: materialJobId },
    relations: ["item"],
  });
  const isFreeIssueJob =
    jobFlags?.sourceType === "free_issue" || Boolean(jobFlags?.item?.free_issue);
  if (!isFreeIssueJob) return 0;

  const bomRequired = await getBomRequiredQtyForComponent(materialJobId, itemId, m);
  const onJob = await sumAllocatedOnJob(materialJobId, itemId, m);
  if (bomRequired > 0 && onJob >= bomRequired) {
    return 0;
  }
  const logRepo = m.getRepository(JobComponentConditionLog);
  const poRepo = m.getRepository(PurchaseOrder);
  const logs = await logRepo.find({
    where: { jobId: materialJobId, itemId, conditionType: "destroyed" },
    order: { createdAt: "ASC" },
  });

  let openPoCover = await sumOpenBlankPoQtyForItem(materialJobId, itemId, m);
  let optional = 0;

  for (const log of logs) {
    const qty = Number(log.quantity || 0);
    if (qty <= 0) continue;
    const notes = log.notes || "";

    if (isReplacementAllocated(notes)) continue;
    if (isCoveredByOnJobReserve(notes)) continue;

    const poNumber = parseBlankPoNumberFromNotes(notes);
    if (poNumber) {
      const po = await poRepo.findOne({ where: { poNumber } });
      if (po?.customerId && !po.vendorId) {
        const lineQty = await blankPoLineQtyForItem(m, po.id, itemId);
        if (lineQty > 0) {
          openPoCover = Math.max(0, openPoCover - qty);
          continue;
        }
      }
      optional += qty;
      continue;
    }

    if (openPoCover > 0) {
      const cover = Math.min(qty, openPoCover);
      openPoCover -= cover;
      if (cover >= qty) continue;
      optional += qty - cover;
      continue;
    }

    optional += qty;
  }

  return optional;
}

async function sumLoggedQuantity(
  jobId: number,
  itemId: number,
  conditionType: "reusable" | "destroyed",
  manager?: EntityManager
): Promise<number> {
  const repo = manager
    ? manager.getRepository(JobComponentConditionLog)
    : AppDataSource.getRepository(JobComponentConditionLog);
  const rows = await repo.find({ where: { jobId, itemId, conditionType } });
  return rows.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
}

async function isBlankPoGrnItem(manager: EntityManager, grnItem: GoodsReceiptItem): Promise<boolean> {
  if (grnItem.ownershipSource === "blank_po_replacement") return true;
  if (!grnItem.goodsReceiptId) return false;
  const receipt = await manager.getRepository(GoodsReceipt).findOne({
    where: { id: grnItem.goodsReceiptId },
    relations: ["purchaseOrder"],
  });
  return Boolean(receipt?.purchaseOrder?.customerId && !receipt.purchaseOrder.vendorId);
}

/** Customer free-issue / Blank PO pool — not returned to warehouse on job completion. */
async function isCustomerOwnedAllocation(
  manager: EntityManager,
  alloc: JobMaterialAllocation,
  grnItem?: GoodsReceiptItem | null
): Promise<boolean> {
  if (alloc.grnItemId == null) return false;
  const gri =
    grnItem ??
    (await manager.getRepository(GoodsReceiptItem).findOne({
      where: { id: alloc.grnItemId },
      relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
    }));
  if (!gri) return false;
  if (gri.ownershipSource === "customer_free_issue" || gri.ownershipSource === "blank_po_replacement") {
    return true;
  }
  const grnNum = String(gri.goodsReceipt?.grnNumber || "");
  if (grnNum.startsWith("GRN-FREE")) return true;
  if (await isBlankPoGrnItem(manager, gri)) return true;
  const po = gri.goodsReceipt?.purchaseOrder;
  if (po?.customerId && !po.vendorId) return true;
  return false;
}

async function sumRemainingOnJobByOwnership(
  manager: EntityManager,
  jobId: number,
  itemId: number,
  customerOwned: boolean
): Promise<number> {
  const allocRepo = manager.getRepository(JobMaterialAllocation);
  const allocations = await allocRepo.find({
    where: { jobId, itemId },
    relations: ["grnItem", "grnItem.goodsReceipt", "grnItem.goodsReceipt.purchaseOrder"],
    order: { createdAt: "ASC" },
  });
  let sum = 0;
  for (const alloc of allocations) {
    const qty = Number(alloc.quantityAllocated || 0);
    if (qty <= 0) continue;
    const isCustomer = await isCustomerOwnedAllocation(manager, alloc, alloc.grnItem ?? null);
    if (customerOwned ? isCustomer : !isCustomer) sum += qty;
  }
  return sum;
}

async function returnAllocatedToStock(
  manager: EntityManager,
  jobId: number,
  itemId: number,
  qty: number
): Promise<{ returned: number; blankPoSentBack: number }> {
  const allocRepo = manager.getRepository(JobMaterialAllocation);
  const griRepo = manager.getRepository(GoodsReceiptItem);
  const inventoryRepo = manager.getRepository(ItemInventory);

  const allocations = await allocRepo.find({
    where: { jobId, itemId },
    order: { createdAt: "ASC" },
  });

  let remaining = qty;
  let returned = 0;
  let blankPoSentBack = 0;

  for (const alloc of allocations) {
    if (remaining <= 0) break;
    const allocQty = Number(alloc.quantityAllocated || 0);
    if (allocQty <= 0) continue;

    const grnItem = alloc.grnItemId != null
      ? await griRepo.findOne({
        where: { id: alloc.grnItemId },
        relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
        lock: { mode: "pessimistic_write" },
      })
      : null;

    if (await isCustomerOwnedAllocation(manager, alloc, grnItem)) {
      continue;
    }

    const take = Math.min(allocQty, remaining);

    const blankPo = grnItem ? await isBlankPoGrnItem(manager, grnItem) : false;

    // Warehouse pieces go back onto the batch and into inventory for later jobs.
    // Blank PO pieces are customer material: send them back, do not restock the warehouse.
    if (grnItem && !blankPo) {
      grnItem.remainingQty = Number(grnItem.remainingQty || 0) + take;
      await griRepo.save(grnItem);
    }

    if (!blankPo) {
      let inventory = await inventoryRepo.findOne({
        where: { itemId, locationId: IsNull() },
        lock: { mode: "pessimistic_write" },
      });
      if (!inventory) {
        inventory = inventoryRepo.create({
          itemId,
          locationId: null,
          quantityOnHand: 0,
          quantityAvailable: 0,
          quantityReserved: 0,
          quantityIncoming: 0,
          quantityDemand: 0,
        });
      }
      inventory.quantityOnHand = Number(inventory.quantityOnHand || 0) + take;
      inventory.quantityAvailable = Number(inventory.quantityAvailable || 0) + take;
      inventory.lastTransactionDate = new Date();
      await inventoryRepo.save(inventory);
    } else {
      blankPoSentBack += take;
    }

    const nextAllocQty = allocQty - take;

    // Instead of removing the allocation when it hits 0, we preserve it for history.
    if (!Number(alloc.originalQuantityAllocated) && allocQty > 0) {
      alloc.originalQuantityAllocated = allocQty;
    }
    alloc.quantityAllocated = nextAllocQty;
    alloc.quantityReused = Number(alloc.quantityReused || 0) + take;
    await allocRepo.save(alloc);

    remaining -= take;
    returned += take;
  }

  if (remaining > 0) {
    throw new Error(
      returned > 0
        ? `Cannot return ${qty} to warehouse — only ${returned} piece(s) from warehouse stock remain on this job (customer free-issue material is excluded).`
        : `Cannot return ${qty} to warehouse — no warehouse stock remains on this job (material may be customer free-issue only).`
    );
  }

  return { returned, blankPoSentBack };
}

/** Remove allocated qty from job records without restoring warehouse stock (e.g. destroyed). */
async function consumeAllocatedWithoutReturn(
  manager: EntityManager,
  jobId: number,
  itemId: number,
  qty: number
): Promise<void> {
  const allocRepo = manager.getRepository(JobMaterialAllocation);
  const allocations = await allocRepo.find({
    where: { jobId, itemId },
    order: { createdAt: "ASC" },
  });

  let remaining = qty;
  for (const alloc of allocations) {
    if (remaining <= 0) break;
    const allocQty = Number(alloc.quantityAllocated || 0);
    if (allocQty <= 0) continue;

    const take = Math.min(allocQty, remaining);
    const nextAllocQty = allocQty - take;

    // Preserve allocation for history instead of removing it
    if (!Number(alloc.originalQuantityAllocated) && allocQty > 0) {
      alloc.originalQuantityAllocated = allocQty;
    }
    alloc.quantityAllocated = nextAllocQty;
    alloc.quantityDestroyed = Number(alloc.quantityDestroyed || 0) + take;
    await allocRepo.save(alloc);
    console.log(
      `[consumeAllocatedWithoutReturn] job=${jobId} item=${itemId} alloc=${alloc.id} grnItem=${alloc.grnItemId ?? "on-hand"} ` +
        `destroyed=${take} usable ${allocQty}→${nextAllocQty} (customer pool / warehouse not restored)`
    );
    remaining -= take;
  }
}

/**
 * Return all materials still allocated on a job to warehouse.
 * Destroyed components (logged) are consumed on the job and are not restored.
 */
export async function releaseAllRemainingJobMaterials(
  jobId: number,
  manager?: EntityManager
): Promise<{ returnedItems: Array<{ itemId: number; quantity: number }> }> {
  const run = async (tx: EntityManager) => {
    const allocRepo = tx.getRepository(JobMaterialAllocation);
    const logRepo = tx.getRepository(JobComponentConditionLog);
    const allocations = await allocRepo.find({ where: { jobId } });

    const byItem = new Map<number, number>();
    for (const alloc of allocations) {
      byItem.set(alloc.itemId, (byItem.get(alloc.itemId) || 0) + Number(alloc.quantityAllocated || 0));
    }

    const returnedItems: Array<{ itemId: number; quantity: number }> = [];

    for (const [itemId, totalAlloc] of byItem) {
      if (totalAlloc <= 0) continue;

      const destroyedLogs = await logRepo.find({
        where: { jobId, itemId, conditionType: "destroyed" },
      });
      const destroyedQty = destroyedLogs.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
      const returnQty = Math.max(0, totalAlloc - destroyedQty);

      if (returnQty > 0) {
        const result = await returnAllocatedToStock(tx, jobId, itemId, returnQty);
        const warehouseQty = result.returned - result.blankPoSentBack;
        if (warehouseQty > 0) returnedItems.push({ itemId, quantity: warehouseQty });
      }

      const consumeQty = totalAlloc - returnQty;
      if (consumeQty > 0) {
        await consumeAllocatedWithoutReturn(tx, jobId, itemId, consumeQty);
      }
    }

    await sendBackUnallocatedBlankPo(tx, jobId, { force: true });

    return { returnedItems };
  };

  if (manager) return run(manager);
  return AppDataSource.transaction(run);
}

export async function getComponentConditionHistory(jobId: number): Promise<ComponentConditionHistoryEntry[]> {
  const materialJobId = await resolveMaterialJobId(jobId);
  const logRepo = AppDataSource.getRepository(JobComponentConditionLog);
  const logs = await logRepo.find({
    where: { jobId: materialJobId },
    relations: ["item"],
    order: { createdAt: "DESC" },
  });

  const parsed = logs.map((log) => ({
    log,
    poNumber: parseBlankPoNumberFromNotes(log.notes),
  }));

  const entries: ComponentConditionHistoryEntry[] = [];
  for (const { log, poNumber } of parsed) {
    const notes = log.notes || "";
    const operationContinued = /continued without halting|operation continued/i.test(notes);
    const operationHalted = /halted|replacement required before resume/i.test(notes);
    let replacementStatus: ComponentConditionReplacementStatus | undefined;
    let verifiedPoNumber: string | null = null;
    let verifiedPoId: number | null = null;

    if (log.conditionType === "destroyed") {
      const resolved = await resolveDestroyReplacementStatus(materialJobId, log, poNumber);
      replacementStatus = resolved.replacementStatus;
      verifiedPoNumber = resolved.verifiedPoNumber;
      verifiedPoId = resolved.verifiedPoId;
    }

    entries.push({
      id: log.id,
      itemId: log.itemId,
      itemName: log.item?.itemName || `Item #${log.itemId}`,
      conditionType: log.conditionType,
      quantity: Number(log.quantity || 0),
      notes: log.notes,
      replacementResolved: log.replacementResolved,
      replacementPoNumber: verifiedPoNumber,
      replacementPoId: verifiedPoId,
      operationContinued,
      operationHalted,
      replacementStatus,
      createdAt: log.createdAt?.toISOString?.() || String(log.createdAt),
    });
  }
  return entries;
}

/** Finalize destroy logs that are covered by spare on-job qty above BOM requirement. */
export async function healReserveCoveredDestroyLogs(jobId: number): Promise<void> {
  const materialJobId = await resolveMaterialJobId(jobId);
  const logRepo = AppDataSource.getRepository(JobComponentConditionLog);
  const itemIds = await logRepo
    .createQueryBuilder("log")
    .select("DISTINCT log.item_id", "itemId")
    .where("log.job_id = :jobId", { jobId: materialJobId })
    .andWhere("log.condition_type = :type", { type: "destroyed" })
    .getRawMany();

  const stamp = new Date().toLocaleString("en-GB");
  for (const raw of itemIds) {
    const itemId = Number(raw.itemId);
    const bomRequired = await getBomRequiredQtyForComponent(materialJobId, itemId);
    const onJob = await sumAllocatedOnJob(materialJobId, itemId);
    if (bomRequired <= 0 || onJob < bomRequired) continue;

    const logs = await logRepo.find({
      where: { jobId: materialJobId, itemId, conditionType: "destroyed", replacementResolved: false },
      order: { createdAt: "ASC" },
    });
    for (const log of logs) {
      const notes = log.notes || "";
      if (isReplacementAllocated(notes) || isNoReplacementRequired(notes) || isCoveredByOnJobReserve(notes)) {
        continue;
      }
      log.replacementResolved = true;
      log.notes = appendJobNote(
        log.notes,
        `[${stamp}] Covered by on-job reserve — ${onJob} still on job (BOM requires ${bomRequired}). No Blank PO required.`
      );
      await logRepo.save(log);
    }
  }
}

export async function getComponentConditionSummary(jobId: number): Promise<ComponentConditionSummaryRow[]> {
  const materialJobId = await resolveMaterialJobId(jobId);
  const jobFlags = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
    where: { id: materialJobId },
    relations: ["item"],
  });
  const isFreeIssueJob =
    jobFlags?.sourceType === "free_issue" || Boolean(jobFlags?.item?.free_issue);

  const allocRepo = AppDataSource.getRepository(JobMaterialAllocation);
  const itemRepo = AppDataSource.getRepository(Item);
  const { getBlankPoGrnRemainingForItem } = require("./freeIssueMaterialService");
  const allocations = await allocRepo.find({
    where: { jobId: materialJobId },
    relations: ["item", "grnItem", "grnItem.goodsReceipt", "grnItem.goodsReceipt.purchaseOrder"],
  });

  const byItem = new Map<number, ComponentConditionSummaryRow>();

  for (const alloc of allocations) {
    const itemId = alloc.itemId;
    if (!byItem.has(itemId)) {
      byItem.set(itemId, {
        componentItemId: itemId,
        componentItemName: alloc.item?.itemName || `Item #${itemId}`,
        allocatedOnJob: 0,
        returnedReusable: 0,
        destroyed: 0,
        remainingOnJob: 0,
        pendingBlankPoQty: 0,
      });
    }
    const row = byItem.get(itemId)!;
    row.allocatedOnJob += Number(alloc.quantityAllocated || 0);
  }

  const enrichSummaryRow = async (row: ComponentConditionSummaryRow) => {
    row.returnedReusable = await sumLoggedQuantity(materialJobId, row.componentItemId, "reusable");
    row.destroyed = await sumLoggedQuantity(materialJobId, row.componentItemId, "destroyed");
    row.remainingOnJob = row.allocatedOnJob;
    row.warehouseRemainingOnJob = await sumRemainingOnJobByOwnership(
      AppDataSource.manager,
      materialJobId,
      row.componentItemId,
      false
    );
    row.customerRemainingOnJob = await sumRemainingOnJobByOwnership(
      AppDataSource.manager,
      materialJobId,
      row.componentItemId,
      true
    );

    if (!isFreeIssueJob) {
      row.pendingBlankPoQty = 0;
      row.optionalBlankPoQty = 0;
      row.openBlankPoQty = 0;
      row.linkedBlankPoNumber = null;
      row.linkedBlankPoId = null;
      row.blankPoGrnRemainingQty = 0;
      row.extraMaterialPoolQty = 0;
      row.replacementAllocatableQty = 0;
      row.customerOwnedGrnPool = [];
      return;
    }

    row.pendingBlankPoQty = await sumPendingBlankPoQty(materialJobId, row.componentItemId);
    row.optionalBlankPoQty = await sumOptionalBlankPoQty(materialJobId, row.componentItemId);
    const openPo = await getOpenBlankPoLineForItem(materialJobId, row.componentItemId);
    row.openBlankPoQty = openPo?.qty ?? 0;
    row.linkedBlankPoNumber = openPo?.poNumber ?? null;
    row.linkedBlankPoId = openPo?.poId ?? null;
    try {
      const salesOrderItemId = jobFlags?.item?.id;
      if (salesOrderItemId) {
        const { getFreeIssueReplacementAvailability } = require("./freeIssueMaterialService");
        const avail = await getFreeIssueReplacementAvailability(
          AppDataSource.manager,
          materialJobId,
          salesOrderItemId,
          row.componentItemId
        );
        row.blankPoGrnRemainingQty = avail.blankPoGrnRemaining;
        row.extraMaterialPoolQty = avail.extraMaterialPoolQty;
        row.replacementAllocatableQty = avail.replacementReceivedPendingAllocation;
        row.customerOwnedGrnPool = avail.customerOwnedGrnPool;
      } else {
        row.blankPoGrnRemainingQty = await getBlankPoGrnRemainingForItem(
          AppDataSource.manager,
          materialJobId,
          row.componentItemId
        );
        row.extraMaterialPoolQty = row.blankPoGrnRemainingQty;
        row.replacementAllocatableQty = 0;
      }
    } catch {
      row.blankPoGrnRemainingQty = await getBlankPoGrnRemainingForItem(
        AppDataSource.manager,
        materialJobId,
        row.componentItemId
      );
      row.extraMaterialPoolQty = row.blankPoGrnRemainingQty;
      row.replacementAllocatableQty = 0;
    }
  };

  for (const row of byItem.values()) {
    await enrichSummaryRow(row);
  }

  const loggedItemIds = await AppDataSource.getRepository(JobComponentConditionLog)
    .createQueryBuilder("log")
    .select("DISTINCT log.item_id", "itemId")
    .where("log.job_id = :jobId", { jobId: materialJobId })
    .getRawMany();

  for (const raw of loggedItemIds) {
    const itemId = Number(raw.itemId);
    if (byItem.has(itemId)) continue;
    const item = await itemRepo.findOne({ where: { id: itemId } });
    const row: ComponentConditionSummaryRow = {
      componentItemId: itemId,
      componentItemName: item?.itemName || `Item #${itemId}`,
      allocatedOnJob: 0,
      returnedReusable: 0,
      destroyed: 0,
      remainingOnJob: 0,
      pendingBlankPoQty: 0,
    };
    await enrichSummaryRow(row);
    byItem.set(itemId, row);
  }

  const {
    isJobDestructionEligible,
    isJobReusableEligible,
    isConsumablesHardware,
  } = require("../constants/inventoryCategories");
  const summaryItemIds = Array.from(byItem.keys());
  if (summaryItemIds.length > 0) {
    const items = await itemRepo.find({ where: { id: In(summaryItemIds) } });
    const itemMap = new Map(items.map((i) => [i.id, i]));
    for (const row of byItem.values()) {
      const item = itemMap.get(row.componentItemId);
      row.inventoryCategory = item?.inventory_category ?? null;
      row.tooling_regrindable = Boolean(item?.tooling_regrindable);
      row.consumables_reorderable = item ? item.consumables_reorderable !== false : false;
      // Reusable return on job completion: Tooling (reusable=yes) and Consumables & Hardware (reorder=yes)
      row.isReusableEligible = item ? isJobReusableEligible(item) : false;
      // Destruction during a job: strictly Tooling only (Raw Material and other categories excluded)
      row.isDestructionEligible = item ? isJobDestructionEligible(item) : false;
      row.breakageReusableEligible = row.isReusableEligible;
      if (!row.componentItemName && item?.itemName) {
        row.componentItemName = item.itemName;
      }
    }
  }

  return Array.from(byItem.values());
}

/**
 * Return all remaining allocated qty for reusable Tooling and Hardware & Consumables items
 * when the form is skipped at job completion / dispatch.
 * Raw Material and Assemblies are strictly excluded.
 */
export async function returnAllRemainingReusableEligible(
  jobId: number,
  actorUserId?: number | null
): Promise<{ ok: boolean; message: string; returnedCount: number }> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({ where: { id: jobId } });
  if (!job) {
    return { ok: false, message: "Job not found", returnedCount: 0 };
  }
  const statusKey = String(job.status || "").toLowerCase().replace(/_/g, " ").trim();
  if (statusKey !== "completed") {
    return {
      ok: false,
      message:
        "Reusable material can only be returned after the job is fully completed and all units are finished — not during partial production.",
      returnedCount: 0,
    };
  }
  const materialJobId = await resolveMaterialJobId(jobId);
  const { hasActiveShopFloorForProductionJob } = require("./jobStatusSyncService");
  if (await hasActiveShopFloorForProductionJob(materialJobId)) {
    return {
      ok: false,
      message: "Manufacturing is still in progress on the shop floor — reusable returns are not available yet.",
      returnedCount: 0,
    };
  }

  const summary = await getComponentConditionSummary(jobId);
  const { isJobReusableEligible } = require("../constants/inventoryCategories");
  const reusable = summary
    .filter(
      (r) =>
        (r.isReusableEligible ||
          isJobReusableEligible({
            inventory_category: r.inventoryCategory,
            tooling_regrindable: r.tooling_regrindable,
            consumables_reorderable: r.consumables_reorderable,
          })) &&
        Number(r.warehouseRemainingOnJob ?? 0) > 0
    )
    .map((r) => ({
      componentItemId: r.componentItemId,
      quantity: Number(r.warehouseRemainingOnJob ?? 0),
    }));

  if (reusable.length === 0) {
    const eligibleWithStock = summary.filter(
      (r) =>
        (r.isReusableEligible ||
          isJobReusableEligible({
            inventory_category: r.inventoryCategory,
            tooling_regrindable: r.tooling_regrindable,
            consumables_reorderable: r.consumables_reorderable,
          })) &&
        Number(r.remainingOnJob) > 0
    );
    const allCustomerOwned =
      eligibleWithStock.length > 0 &&
      eligibleWithStock.every((r) => Number(r.warehouseRemainingOnJob ?? 0) <= 0);
    if (allCustomerOwned) {
      return {
        ok: true,
        message:
          "All reusable materials on this job were customer free-issue — nothing to return to warehouse stock.",
        returnedCount: 0,
      };
    }
    return { ok: true, message: "No reusable warehouse stock remaining on this job", returnedCount: 0 };
  }

  const result = await submitComponentCondition(jobId, { reusable }, actorUserId);
  return {
    ok: true,
    message: result?.message || "Remaining reusable items returned to stock",
    returnedCount: reusable.length,
  };
}

/**
 * Whether the job still has eligible Tooling or Hardware & Consumables awaiting a reusable decision.
 * Raw Material and Assemblies are excluded.
 */
export async function hasPendingReusableEligible(jobId: number): Promise<boolean> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({ where: { id: jobId } });
  if (!job) return false;
  const statusKey = String(job.status || "").toLowerCase().replace(/_/g, " ").trim();
  if (statusKey !== "completed") return false;

  const materialJobId = await resolveMaterialJobId(jobId);
  const { hasActiveShopFloorForProductionJob } = require("./jobStatusSyncService");
  if (await hasActiveShopFloorForProductionJob(materialJobId)) return false;

  const summary = await getComponentConditionSummary(jobId);
  const { isJobReusableEligible } = require("../constants/inventoryCategories");
  return summary.some(
    (r) =>
      (r.isReusableEligible ||
        isJobReusableEligible({
          inventory_category: r.inventoryCategory,
          tooling_regrindable: r.tooling_regrindable,
          consumables_reorderable: r.consumables_reorderable,
        })) &&
      Number(r.warehouseRemainingOnJob ?? 0) > 0
  );
}

export async function checkComponentReplacementStock(jobId: number, itemId: number, overrideFreeIssue: boolean = false) {
  const itemRepo = AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { id: itemId } });
  if (!item) throw new Error("Item not found");

  const inventoryRepo = AppDataSource.getRepository(ItemInventory);
  const inventory = await inventoryRepo.findOne({ where: { itemId, locationId: IsNull() } });
  const qtyOnHand = Number(inventory?.quantityOnHand || 0);

  const { SalesOrderItemJob } = require("../entity/SalesOrderItemJob");
  const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({ where: { id: jobId }, relations: ["item"] }) as any;

  const isFreeIssueJob = Boolean(job?.item?.free_issue || job?.sourceType === "free_issue");

  if (isFreeIssueJob && !overrideFreeIssue) {
    return {
      inStock: false,
      itemName: item.itemName,
      grns: [] as Array<{ id: number; grnNumber: string; remainingQty: number }>,
      requiresCustomerBlankPo: true,
    };
  }

  let query = AppDataSource.getRepository(GoodsReceiptItem)
    .createQueryBuilder("grnItem")
    .innerJoinAndSelect("grnItem.goodsReceipt", "goodsReceipt")
    .where("grnItem.itemId = :itemId", { itemId })
    .andWhere("grnItem.remainingQty > 0");

  if (job && isFreeIssueJob && !overrideFreeIssue) {
    query = query.andWhere("goodsReceipt.grnNumber LIKE :prefix", { prefix: "GRN-FREE-%" });
  } else {
    query = query.andWhere("(goodsReceipt.grnNumber IS NULL OR goodsReceipt.grnNumber NOT LIKE 'GRN-FREE-%')");
  }

  const gris = await query.orderBy("grnItem.createdAt", "ASC").getMany();

  // Re-calculate inStock based on actual GRNs available after filtering
  const totalAvailable = gris.reduce((acc, g) => acc + Number(g.remainingQty || 0), 0);
  if (totalAvailable <= 0) {
    return { inStock: false, itemName: item.itemName, grns: [] as Array<{ id: number; grnNumber: string; remainingQty: number }> };
  }

  return {
    inStock: true,
    itemName: item.itemName,
    grns: gris.map((g) => ({
      id: g.id,
      grnNumber: g.goodsReceipt?.grnNumber || `GRN #${g.goodsReceiptId}`,
      remainingQty: Number(g.remainingQty || 0),
    })),
  };
}

/** Mark pending destroy logs as covered when admin saves a Blank PO from the PO form. */
export async function linkBlankPoToPendingDestroyLogs(
  manager: EntityManager,
  params: {
    jobId: number;
    poNumber: string;
    items: Array<{ itemId: number; quantity: number; itemName?: string }>;
  }
): Promise<void> {
  const materialJobId = await resolveMaterialJobId(params.jobId, manager);
  const logRepo = manager.getRepository(JobComponentConditionLog);
  for (const line of params.items) {
    const itemId = Number(line.itemId || 0);
    const qty = Number(line.quantity || 0);
    if (!itemId || qty <= 0) continue;

    const logs = await logRepo.find({
      where: {
        jobId: materialJobId,
        itemId,
        conditionType: "destroyed",
      },
      order: { createdAt: "ASC" },
    });
    const poRepo = manager.getRepository(PurchaseOrder);
    const pendingLogs: JobComponentConditionLog[] = [];
    for (const log of logs) {
      const notes = log.notes || "";
      if (isReplacementAllocated(notes)) continue;
      const poNumber = parseBlankPoNumberFromNotes(notes);
      if (poNumber) {
        const po = await poRepo.findOne({ where: { poNumber } });
        if (po?.customerId && !po.vendorId) {
          const lineQty = await blankPoLineQtyForItem(manager, po.id, itemId);
          if (lineQty > 0) continue;
        }
      }
      pendingLogs.push(log);
    }
    if (pendingLogs.length === 0) continue;

    const itemLabel = line.itemName?.trim() || `item #${itemId}`;
    let remainingToCover = qty;
    for (const log of pendingLogs) {
      if (remainingToCover <= 0) break;
      const logQty = Number(log.quantity || 0);
      if (logQty <= 0) continue;
      const note = `Blank PO ${params.poNumber} raised — request ${Math.min(remainingToCover, logQty)} x ${itemLabel} from customer.`;
      log.notes = appendJobNote(log.notes, note);
      await logRepo.save(log);
      remainingToCover -= logQty;
    }
  }
}

async function createFreeIssueReplacementBlankPo(
  manager: EntityManager,
  params: {
    job: SalesOrderItemJob;
    materialJobId: number;
    item: Item;
    replacementQty: number;
    actorUserId?: number | null;
  }
): Promise<{ poId: number; poNumber: string }> {
  const poRepo = manager.getRepository(PurchaseOrder);
  const poiRepo = manager.getRepository(PurchaseOrderItem);
  const commentRepo = manager.getRepository(PurchaseComment);
  let customerId =
    params.job.item?.salesOrder?.customer_id ??
    (params.job.item?.salesOrder as any)?.customerId ??
    (params.job as any)?.customer_id ??
    null;

  if (!customerId && params.job.item?.salesOrder?.id) {
    const { SalesOrder } = require("../entity/SalesOrder");
    const so = await manager.getRepository(SalesOrder).findOne({
      where: { id: params.job.item.salesOrder.id },
      select: ["id", "customer_id"],
    });
    customerId = so?.customer_id ?? null;
  }
  const newPoNumber = await generatePurchaseOrderNumber();
  const jobLabel = params.job.job_number || `#${params.job.id}`;

  const po = poRepo.create({
    poNumber: newPoNumber,
    vendorId: null,
    customerId,
    createdDate: new Date(),
    status: "Draft",
    poType: "Standard",
    createdByUserId: params.actorUserId || 1,
    salesOrderItemJobId: params.materialJobId,
    salesOrderId: params.job.item?.salesOrder?.id ?? null,
    notesToVendor:
      `Blank PO — request ${params.replacementQty} x ${params.item.itemName} from customer ` +
      `(free issue material destroyed on Job ${jobLabel}).`,
  });
  const savedPo = await poRepo.save(po);

  await poiRepo.save(
    poiRepo.create({
      poId: savedPo.id,
      itemId: params.item.id,
      itemNumber: params.item.itemId || `ITEM-${params.item.id}`,
      itemDescription: params.item.itemName,
      unitPrice: 0,
      orderQuantity: params.replacementQty,
      pieces: params.replacementQty,
      subtotal: 0,
    })
  );

  await commentRepo.save(
    commentRepo.create({
      poId: savedPo.id,
      commentText:
        `Customer free-issue replacement: ${params.replacementQty} x ${params.item.itemName} ` +
        `destroyed during Job ${jobLabel}. Send this blank PO to the customer to request replacement material.`,
      commentedByUserId: params.actorUserId || 1,
    })
  );

  return { poId: savedPo.id, poNumber: newPoNumber };
}

export async function submitComponentCondition(
  jobId: number,
  payload: {
    reusable?: ReusableComponentInput[];
    destroyed?: DestroyedComponentInput[];
    haltJob?: boolean;
    assignmentId?: number;
  },
  actorUserId?: number | null
) {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item", "item.salesOrder"],
  });
  if (!job) throw new Error(`Job ${jobId} not found`);

  const materialJobId = await resolveMaterialJobId(jobId);

  const reusable = (payload.reusable || []).filter((r) => r.quantity > 0);
  const destroyedPayload = payload.destroyed || [];
  const destroyed = destroyedPayload.filter((d) => d.quantity > 0);
  const isFreeIssueJob = Boolean(job.item?.free_issue || job.sourceType === "free_issue");
  const replacementOnly = isFreeIssueJob
    ? []
    : destroyedPayload.filter((d) => d.quantity <= 0 && Number(d.replacementQuantity ?? 0) > 0);

  for (const row of replacementOnly) {
    const pending = await sumPendingBlankPoQty(materialJobId, row.componentItemId);
    const replQty = Number(row.replacementQuantity ?? 0);
    if (pending <= 0) {
      const item = await AppDataSource.getRepository(Item).findOne({ where: { id: row.componentItemId } });
      throw new Error(
        `${item?.itemName || "This item"} is not awaiting a Blank PO — destruction was already recorded or replacement is in progress.`
      );
    }
    if (replQty > pending) {
      throw new Error(`Replacement quantity cannot exceed ${pending} awaiting Blank PO.`);
    }
  }

  if (destroyed.length === 0 && replacementOnly.length === 0 && reusable.length === 0) {
    throw new Error("No component condition changes to record.");
  }

  if (reusable.length > 0) {
    const statusKey = String(job.status || "").toLowerCase().replace(/_/g, " ").trim();
    if (statusKey !== "completed") {
      throw new Error(
        "Reusable components can only be recorded after the job is fully completed — not during partial production or reserve."
      );
    }
    const { hasActiveShopFloorForProductionJob } = require("./jobStatusSyncService");
    if (await hasActiveShopFloorForProductionJob(materialJobId)) {
      throw new Error(
        "Cannot return reusable materials while operations are still active on the shop floor."
      );
    }
  }

  const {
    isRawMaterialCategory,
    isToolingCategory,
    isConsumablesHardware,
  } = require("../constants/inventoryCategories");
  const validationItemRepo = AppDataSource.getRepository(Item);

  // Validate destroyed items: Tooling and Consumables & Hardware only; Raw Material must NOT be destroyed.
  if (destroyed.length > 0) {
    for (const d of destroyed) {
      const item = await validationItemRepo.findOne({ where: { id: d.componentItemId } });
      const itemName = item?.itemName || `Item #${d.componentItemId}`;
      if (item && isRawMaterialCategory(item.inventory_category)) {
        throw new Error(
          `Raw Material "${itemName}" cannot be destroyed during a job. Only Tooling and Consumables & Hardware materials can be destroyed.`
        );
      }
      if (item && !isToolingCategory(item.inventory_category) && !isConsumablesHardware(item.inventory_category)) {
        throw new Error(
          `Item "${itemName}" is not eligible for destruction. Only Tooling and Consumables & Hardware materials can be destroyed during a job.`
        );
      }
    }
  }

  // Validate reusable items on completion: Tooling (Reusable=Yes) and Consumables & Hardware (Reorder=Yes).
  if (reusable.length > 0) {
    const { isJobReusableEligible } = require("../constants/inventoryCategories");
    for (const r of reusable) {
      const item = await validationItemRepo.findOne({ where: { id: r.componentItemId } });
      const itemName = item?.itemName || `Item #${r.componentItemId}`;
      if (item && !isJobReusableEligible(item)) {
        throw new Error(
          `Cannot return "${itemName}" as reusable. Only Tooling items with Reusable = Yes, and Consumables & Hardware with Reorder = Yes can be returned as reusable when completing a job.`
        );
      }
    }
  }

  const returnedItems: Array<{ componentItemId: number; componentItemName: string; quantity: number }> = [];
  const noteLines: string[] = [];
  const stamp = new Date().toLocaleString("en-GB");

  await AppDataSource.transaction(async (tx) => {
    const itemRepo = tx.getRepository(Item);
    const logRepo = tx.getRepository(JobComponentConditionLog);

    for (const row of reusable) {
      const item = await itemRepo.findOne({ where: { id: row.componentItemId } });
      if (!item) throw new Error(`Item ${row.componentItemId} not found`);

      const warehouseRemaining = await sumRemainingOnJobByOwnership(
        tx,
        materialJobId,
        row.componentItemId,
        false
      );
      if (row.quantity > warehouseRemaining) {
        const customerRemaining = await sumRemainingOnJobByOwnership(
          tx,
          materialJobId,
          row.componentItemId,
          true
        );
        const alreadyReturned = await sumLoggedQuantity(materialJobId, row.componentItemId, "reusable", tx);
        if (warehouseRemaining <= 0 && customerRemaining > 0) {
          throw new Error(
            `Cannot return "${item.itemName}" to warehouse — ${customerRemaining} piece(s) on this job are customer free-issue material.`
          );
        }
        throw new Error(
          alreadyReturned > 0
            ? `Cannot return ${row.quantity} x ${item.itemName}. Only ${warehouseRemaining} from warehouse stock remain (${alreadyReturned} already submitted as reusable).`
            : `Cannot return ${row.quantity} x ${item.itemName}. Only ${warehouseRemaining} from warehouse stock remain on this job.`
        );
      }

      const result = await returnAllocatedToStock(tx, materialJobId, row.componentItemId, row.quantity);
      const jobLabel = job.job_number || `#${job.id}`;
      const warehouseQty = result.returned - result.blankPoSentBack;
      const noteParts: string[] = [];
      if (warehouseQty > 0) noteParts.push(`Returned ${warehouseQty} to warehouse from Job ${jobLabel}`);
      if (result.blankPoSentBack > 0) {
        noteParts.push(
          `Returned ${result.blankPoSentBack} Blank PO pcs to the customer from Job ${jobLabel}. Not added to inventory.`
        );
      }

      await logRepo.save(
        logRepo.create({
          jobId: materialJobId,
          itemId: row.componentItemId,
          conditionType: "reusable",
          quantity: result.returned,
          notes: noteParts.join(". ") || `Returned to warehouse from Job ${jobLabel}`,
          createdByUserId: actorUserId ?? null,
        })
      );

      returnedItems.push({
        componentItemId: row.componentItemId,
        componentItemName: item.itemName,
        quantity: result.returned,
      });
    }
  });

  if (returnedItems.length > 0) {
    noteLines.push(
      `[${stamp}] Reusable components returned to stock: ${returnedItems
        .map((r) => `${r.quantity} x ${r.componentItemName}`)
        .join(", ")}`
    );
  }

  const destroyedToolInputs = destroyed.map((d) => ({
    componentItemId: d.componentItemId,
    requiredQuantity: d.quantity,
    condition: "damaged" as const,
  }));

  const conditionResult =
    destroyedToolInputs.length > 0 && job.status === "Completed"
      ? await submitToolCondition(materialJobId, destroyedToolInputs)
      : { damagedItems: [], returnedItems: [] };

  const isFreeIssueJobEarly = Boolean(job.item?.free_issue || job.sourceType === "free_issue");

  if (destroyed.length > 0) {
    await AppDataSource.transaction(async (tx) => {
      const logRepo = tx.getRepository(JobComponentConditionLog);
      for (const row of destroyed) {
        const remainingOnJob = await sumAllocatedOnJob(materialJobId, row.componentItemId, tx);
        if (row.quantity > remainingOnJob) {
          const item = await tx.getRepository(Item).findOne({ where: { id: row.componentItemId } });
          throw new Error(
            `Cannot mark ${row.quantity} x ${item?.itemName || "item"} destroyed. Only ${remainingOnJob} remain on this job.`
          );
        }
        await consumeAllocatedWithoutReturn(tx, materialJobId, row.componentItemId, row.quantity);
        const onJobAfter = await sumAllocatedOnJob(materialJobId, row.componentItemId, tx);
        const bomRequired = await getBomRequiredQtyForComponent(materialJobId, row.componentItemId, tx);
        const jobLabel = job.job_number || `#${job.id}`;
        const stampDestroy = new Date().toLocaleString("en-GB");
        let destroyNotes = `Destroyed during Job ${jobLabel}`;
        let replacementResolved = false;
        if (isFreeIssueJobEarly) {
          if (payload.haltJob) {
            destroyNotes += ". Operation halted — replacement required before resume.";
          } else if (bomRequired > 0 && onJobAfter >= bomRequired) {
            replacementResolved = true;
            destroyNotes +=
              `\n[${stampDestroy}] Covered by on-job reserve — ${onJobAfter} still on job (BOM requires ${bomRequired}). No Blank PO required.`;
          } else {
            destroyNotes +=
              ". Operation continued without halting — Blank PO may be raised later; material required before runtime.";
          }
        }
        await logRepo.save(
          logRepo.create({
            jobId: materialJobId,
            itemId: row.componentItemId,
            conditionType: "destroyed",
            quantity: row.quantity,
            notes: destroyNotes,
            replacementResolved,
            createdByUserId: actorUserId ?? null,
          })
        );
      }
    });
  }

  const replacementResults: Array<{
    componentItemId: number;
    componentItemName: string;
    quantity: number;
    source: "grn" | "purchase_order";
    grnItemId?: number;
    poNumber?: string;
    poId?: number;
  }> = [];

  if (conditionResult.damagedItems.length > 0) {
    noteLines.push(
      `[${stamp}] Components marked destroyed: ${conditionResult.damagedItems
        .map((d) => `${d.quantity} x ${d.componentItemName}`)
        .join(", ")}`
    );
  }

  const replacementRows = [...destroyed, ...replacementOnly];

  for (const row of replacementRows) {
    const replacementQty = Number(row.replacementQuantity ?? row.quantity);
    if (replacementQty <= 0) continue;

    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id: row.componentItemId } });
    if (!item) continue;

    if (isFreeIssueJob) {
      if (row.grnItemId) {
        throw new Error(
          "Free issue replacements cannot be taken from GRN stock. Use a Blank PO to request replacement from the customer."
        );
      }
      // Blank PO is created by admin via the Purchase Order form — not auto-created here.
      continue;
    }

    if (row.grnItemId) {
      await AppDataSource.transaction(async (tx) => {
        await InventoryService.allocateFromBatch(tx, materialJobId, row.componentItemId, Number(row.grnItemId), replacementQty);
      });
      replacementResults.push({
        componentItemId: row.componentItemId,
        componentItemName: item.itemName,
        quantity: replacementQty,
        source: "grn",
        grnItemId: Number(row.grnItemId),
      });
      noteLines.push(
        `[${stamp}] Replacement issued from GRN: ${replacementQty} x ${item.itemName} (GRN item #${row.grnItemId})`
      );
      continue;
    }

    const stockCheck = await checkComponentReplacementStock(jobId, row.componentItemId);
    if (stockCheck.inStock && stockCheck.grns.length > 0) {
      throw new Error(
        `Select a GRN for replacement of ${item.itemName}. Stock is available in warehouse.`
      );
    }

    const newPoNumber = await generatePurchaseOrderNumber();
    let createdPoId: number | undefined;

    await AppDataSource.transaction(async (tx) => {
      const poRepo = tx.getRepository(PurchaseOrder);
      const poiRepo = tx.getRepository(PurchaseOrderItem);
      const commentRepo = tx.getRepository(PurchaseComment);

      let targetVendorId = item.vendorId;
      if (!targetVendorId) {
        const { Vendor } = require("../entity/Vendor");
        const vendorRepo = tx.getRepository(Vendor);
        const firstVendor = await vendorRepo.findOne({ where: {} });
        if (!firstVendor) throw new Error("No vendors found. Add a vendor before raising a purchase order.");
        targetVendorId = firstVendor.id;
      }

      const po = poRepo.create({
        poNumber: newPoNumber,
        vendorId: targetVendorId,
        createdDate: new Date(),
        status: "Draft",
        poType: "Standard",
        createdByUserId: actorUserId || 1,
        salesOrderItemJobId: materialJobId,
        salesOrderId: job.item?.salesOrder?.id ?? null,
      });
      const savedPo = await poRepo.save(po);
      createdPoId = savedPo.id;

      await poiRepo.save(
        poiRepo.create({
          poId: savedPo.id,
          itemId: item.id,
          itemNumber: item.itemId || `ITEM-${item.id}`,
          itemDescription: item.itemName,
          unitPrice: item.perUnitPrice || 0,
          orderQuantity: replacementQty,
          pieces: replacementQty,
          subtotal: Number(item.perUnitPrice || 0) * replacementQty,
        })
      );

      await commentRepo.save(
        commentRepo.create({
          poId: savedPo.id,
          commentText: `Replacement for ${replacementQty} x ${item.itemName} destroyed during Job ${job.job_number || `#${job.id}`}. Job continues in progress.`,
          commentedByUserId: actorUserId || 1,
        })
      );
    });

    replacementResults.push({
      componentItemId: row.componentItemId,
      componentItemName: item.itemName,
      quantity: replacementQty,
      source: "purchase_order",
      poNumber: newPoNumber,
      poId: createdPoId,
    });
    noteLines.push(
      `[${stamp}] Purchase order ${newPoNumber} raised for ${replacementQty} x ${item.itemName} (job continues in progress)`
    );
  }

  if (noteLines.length > 0) {
    job.job_notes = appendJobNote(job.job_notes, noteLines.join("\n"));
    await jobRepo.save(job);
  }

  if (payload.destroyed && payload.destroyed.length > 0) {
    const { JobScheduleAssignment } = require("../entity/JobScheduleAssignment");
    const { User } = require("../entity/User");
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const userRepo = AppDataSource.getRepository(User);
    const itemRepo = AppDataSource.getRepository(Item);
    const assignments = await findScheduleAssignmentsForMaterialJob(
      materialJobId,
      assignmentRepo,
      payload.assignmentId
    );

    const shortageItems = await Promise.all(
      (payload.destroyed || []).map(async (d) => {
        const item = await itemRepo.findOne({ where: { id: d.componentItemId } });
        return {
          componentItemId: d.componentItemId,
          componentName: (d as any).componentName || item?.itemName || "Component",
          quantity: d.replacementQuantity || d.quantity,
        };
      })
    );

    let reportedByName = "Admin / System";
    const uId = (payload as any).reportedByUserId || actorUserId;
    if (uId) {
      const u = await userRepo.findOne({ where: { id: uId } }) as any;
      if (u) {
        reportedByName = `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.username || reportedByName;
      }
    }

    for (const assignment of assignments) {
      let meta: any = {};
      try {
        meta = assignment.notes ? JSON.parse(assignment.notes) : {};
      } catch (e) {
        meta = { text: assignment.notes };
      }

      let existingShortages: any[] = [];
      if (meta._toolBreakageBlock) {
        if (meta._toolBreakageBlock.shortageItems) {
          existingShortages = [...meta._toolBreakageBlock.shortageItems];
        } else if (meta._toolBreakageBlock.toolItemId) {
          existingShortages = [
            {
              componentItemId: meta._toolBreakageBlock.toolItemId,
              componentName: meta._toolBreakageBlock.toolName,
              quantity: meta._toolBreakageBlock.brokenQuantity || 1,
            },
          ];
        }
      }

      if (payload.haltJob) {
        for (const d of shortageItems) {
          const existing = existingShortages.find((e) => e.componentItemId === d.componentItemId);
          if (existing) {
            existing.quantity += d.quantity;
          } else {
            existingShortages.push(d);
          }
        }

        const mergedTotalQty = existingShortages.reduce((sum, s) => sum + s.quantity, 0);
        const breakageBlock = {
          id: meta._toolBreakageBlock?.id || `BLK-${Date.now()}`,
          status: "active",
          isBlocked: true,
          reason: "material_shortage",
          toolName: "Material Shortage",
          brokenQuantity: mergedTotalQty,
          brokenToolName: "Component Shortage",
          shortageItems: existingShortages,
          notes: "Job halted due to component shortage pending replacement.",
          reportedByUserId: uId || null,
          reportedByName,
          reportedAt: new Date().toISOString(),
          continuedRunning: false,
          isOutOfStock: true,
          createdAt: meta._toolBreakageBlock?.createdAt || new Date().toISOString(),
        };
        const existingBlocks = Array.isArray(meta._toolBreakageBlocks)
          ? meta._toolBreakageBlocks
          : meta._toolBreakageBlock
            ? [meta._toolBreakageBlock]
            : [];
        meta._toolBreakageBlock = breakageBlock;
        meta._toolBreakageBlocks = [
          breakageBlock,
          ...existingBlocks.filter((b: any) => b?.reason !== "material_shortage"),
        ];
        meta._toolBreakageAlert = null;
      }

      let history: any[] = Array.isArray(meta._toolBreakageHistory) ? meta._toolBreakageHistory : [];

      for (const d of shortageItems) {
        history.unshift({
          id: `TOOL-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          isBlocked: !!payload.haltJob,
          toolItemId: d.componentItemId,
          toolName: d.componentName || "Component",
          brokenQuantity: d.quantity,
          reason: payload.haltJob ? "Material Shortage" : "Admin Marked Destroyed",
          reportedByUserId: uId || null,
          reportedByName,
          reportedAt: new Date().toISOString(),
          continuedRunning: !payload.haltJob,
          isOutOfStock: true,
        });
      }
      meta._toolBreakageHistory = history;

      assignment.notes = JSON.stringify(meta);
      if (payload.haltJob) {
        if (assignment.schedulingStatus === "running" || assignment.schedulingStatus === "setup_ready") {
          assignment.schedulingStatus = "paused";
        }
      }
      await assignmentRepo.save(assignment);

      if (payload.haltJob) {
        try {
          const { TaskCompletionService } = require("./taskCompletionService");
          await TaskCompletionService.pauseTask(assignment.id, actorUserId, {
            reason: "safety_halt",
          });
        } catch (e) {
          console.warn(
            "[jobComponentCondition] safety halt pause failed:",
            (e as Error)?.message || e
          );
        }
      }
    }
  }

  if (job.status === "Completed") {
    await AppDataSource.transaction(async (tx) => {
      await sendBackUnallocatedBlankPo(tx, materialJobId);
    });
  }

  return {
    returnedItems,
    damagedItems: conditionResult.damagedItems,
    replacements: replacementResults,
    message: payload.haltJob ? "Component condition recorded. Job halted due to material shortage." : "Component condition recorded. Job remains in progress.",
  };
}

/** Backfill assignment lock when admin halted but the scheduling assignment was never blocked. */
export async function healHaltedMaterialAssignmentBlocks(
  assignment: JobScheduleAssignment
): Promise<JobScheduleAssignment> {
  const job = assignment.job;
  if (!job?.id) return assignment;

  const materialJobId = await resolveMaterialJobId(job.parentJobId || job.id);
  const haltedLogs = await AppDataSource.getRepository(JobComponentConditionLog).find({
    where: { jobId: materialJobId, conditionType: "destroyed", replacementResolved: false },
    relations: ["item"],
  });
  const halted = haltedLogs.filter((log) => /Operation halted/i.test(log.notes || ""));
  if (halted.length === 0 || getActiveToolBreakageBlock(assignment.notes)) {
    return assignment;
  }

  const shortageItems = halted.map((log) => ({
    componentItemId: log.itemId,
    componentName: log.item?.itemName || `Item #${log.itemId}`,
    quantity: Number(log.quantity || 1),
  }));
  const mergedTotalQty = shortageItems.reduce((sum, item) => sum + item.quantity, 0);

  let meta: Record<string, unknown> = {};
  try {
    meta = assignment.notes ? JSON.parse(assignment.notes) : {};
  } catch {
    meta = { text: assignment.notes };
  }

  const breakageBlock = {
    id: `BLK-HEAL-${Date.now()}`,
    status: "active",
    isBlocked: true,
    reason: "material_shortage",
    toolName: "Material Shortage",
    brokenQuantity: mergedTotalQty,
    shortageItems,
    notes: "Job halted due to component shortage pending replacement.",
    continuedRunning: false,
    isOutOfStock: true,
    reportedAt: new Date().toISOString(),
  };

  assignment.notes = JSON.stringify({
    ...meta,
    _toolBreakageBlock: breakageBlock,
    _toolBreakageBlocks: [breakageBlock],
    _toolBreakageAlert: null,
  });
  if (assignment.schedulingStatus === "running" || assignment.schedulingStatus === "setup_ready") {
    assignment.schedulingStatus = "paused";
  }
  await AppDataSource.getRepository(JobScheduleAssignment).save(assignment);
  return assignment;
}

/** Admin decision when machinist destroyed material but continued — replacement not required. */
export async function recordReplacementDecision(
  jobId: number,
  payload: {
    componentItemId: number;
    replacementRequired: boolean;
    notes?: string;
    assignmentId?: number;
  },
  actorUserId?: number | null
) {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  if (!job) throw new Error(`Job ${jobId} not found`);

  const materialJobId = await resolveMaterialJobId(jobId);
  const item = await AppDataSource.getRepository(Item).findOne({
    where: { id: payload.componentItemId },
  });
  if (!item) throw new Error(`Item ${payload.componentItemId} not found`);

  const destroyQty = await sumLoggedQuantity(materialJobId, payload.componentItemId, "destroyed");
  if (destroyQty <= 0) {
    throw new Error(`No destroyed quantity recorded for ${item.itemName} on this job.`);
  }

  const { User } = require("../entity/User");
  const userRepo = AppDataSource.getRepository(User);
  const actor = actorUserId
    ? await userRepo.findOne({ where: { id: actorUserId } })
    : null;
  const actorName = actor?.fullName || actor?.username || "Admin";
  const stamp = new Date().toLocaleString("en-GB");

  if (payload.replacementRequired) {
    throw new Error("Use Create Blank PO when replacement is required.");
  }

  await AppDataSource.transaction(async (tx) => {
    const logRepo = tx.getRepository(JobComponentConditionLog);
    const logs = await logRepo.find({
      where: {
        jobId: materialJobId,
        itemId: payload.componentItemId,
        conditionType: "destroyed",
        replacementResolved: false,
      },
    });

    for (const log of logs) {
      log.replacementResolved = true;
      log.notes = log.notes
        ? `${log.notes}\n[${stamp}] Admin (${actorName}): Replacement not required — operation continued with 0 available replacement.`
        : `[${stamp}] Admin (${actorName}): Replacement not required — operation continued with 0 available replacement.`;
      await logRepo.save(log);
    }

    const jobInTx = await tx.getRepository(SalesOrderItemJob).findOne({ where: { id: jobId } });
    if (jobInTx) {
      const decisionNote =
        `[${stamp}] Material destroyed: ${destroyQty} x ${item.itemName}. ` +
        `Replacement required: No. Operation continued with 0 available replacement quantity. ` +
        `Admin decision recorded by ${actorName}.` +
        (payload.notes?.trim() ? ` Notes: ${payload.notes.trim()}` : "");
      jobInTx.job_notes = jobInTx.job_notes
        ? `${jobInTx.job_notes}\n${decisionNote}`
        : decisionNote;
      await tx.getRepository(SalesOrderItemJob).save(jobInTx);
    }

    if (payload.assignmentId) {
      const { clearToolBreakageBlocksForJobItems } = require("./freeIssueMaterialService");
      await clearToolBreakageBlocksForJobItems(
        tx,
        materialJobId,
        [payload.componentItemId],
        `[${stamp}] Admin (${actorName}): No replacement required — operation may continue.`
      );
    }
  });

  return {
    ok: true,
    message:
      `Recorded: no replacement required for ${item.itemName}. ` +
      `The operation can continue — you can still open a Blank PO later from Component Condition if needed.`,
  };
}
