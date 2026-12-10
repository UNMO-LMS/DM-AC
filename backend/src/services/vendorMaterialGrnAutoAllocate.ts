import { EntityManager } from "typeorm";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { InventoryService } from "./InventoryService";
import { isBlankPurchaseOrder } from "./freeIssueMaterialService";
import { isSubcontractedJob } from "./jobMaterialAllocationPolicy";

/**
 * When a vendor PO created for a job is received via GRN, auto-allocate
 * the received materials to that job's BOM shortages.
 *
 * Strict isolation rules:
 * 1. If po.salesOrderItemJobId is null or missing: DO NOTHING (returns 0).
 * 2. If po is blank/customer replacement: DO NOTHING (handled by free issue service).
 * 3. Only allocates to po.salesOrderItemJobId — never touches any other job.
 * 4. Only allocates items that exist in the job's BOM demand.
 * 5. Only allocates up to the job's remaining shortage (stillNeeded = required - alreadyAllocated).
 * 6. Any surplus remains in the GRN batch / warehouse stock.
 */
export async function autoAllocateVendorMaterialPoToJob(
  tx: EntityManager,
  po: PurchaseOrder
): Promise<number> {
  const jobId = Number(po.salesOrderItemJobId);
  if (!jobId || !po.vendorId) return 0;
  if (isBlankPurchaseOrder(po)) return 0;

  const jobRepo = tx.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item", "item.salesOrder"],
  });
  if (!job) {
    console.log(`[vendorMaterialAutoAlloc] Job ${jobId} not found for PO ${po.poNumber || po.id}`);
    return 0;
  }

  const jobStatus = String(job.status || "").toLowerCase();
  if (jobStatus === "completed" || jobStatus === "cancelled" || jobStatus === "canceled") {
    console.log(`[vendorMaterialAutoAlloc] Job ${jobId} is ${job.status} — skipping auto-allocation`);
    return 0;
  }
  if (isSubcontractedJob(job)) {
    console.log(`[vendorMaterialAutoAlloc] Job ${jobId} is fully subcontracted — skipping raw material allocation`);
    return 0;
  }

  // Find GRN items for this PO with remainingQty > 0
  const griRepo = tx.getRepository(GoodsReceiptItem);
  const grnLines = await griRepo
    .createQueryBuilder("gri")
    .innerJoinAndSelect("gri.goodsReceipt", "gr")
    .where("gr.poId = :poId", { poId: po.id })
    .andWhere("gri.remainingQty > 0")
    .orderBy("gri.id", "ASC")
    .getMany();

  if (grnLines.length === 0) {
    console.log(`[vendorMaterialAutoAlloc] No remaining GRN lines for PO ${po.poNumber || po.id}`);
    return 0;
  }

  // Explode BOM for the job to determine component demand
  const { BOMExplosionService } = require("./bomExplosionService");
  const demandList = await BOMExplosionService.explodeBOMForJob(jobId);
  if (!demandList || demandList.length === 0) {
    console.log(`[vendorMaterialAutoAlloc] No BOM components found for Job ${jobId}`);
    return 0;
  }

  const demandByItem = new Map<number, number>();
  for (const d of demandList) {
    const cid = Number(d.componentItemId);
    if (cid > 0) {
      demandByItem.set(cid, (demandByItem.get(cid) || 0) + Number(d.totalDemand || 0));
    }
  }

  let totalAllocatedThisRun = 0;
  const allocatedItemsDetail: Array<{ itemId: number; itemName: string; qty: number }> = [];

  for (const grnItem of grnLines) {
    const itemId = Number(grnItem.itemId || 0);
    if (!itemId || !demandByItem.has(itemId)) {
      // Not in this job's BOM: do not allocate to this job
      continue;
    }

    const requiredQty = demandByItem.get(itemId) || 0;

    const existingAllocations = (await tx.find(JobMaterialAllocation, {
      where: { jobId, itemId },
    })) as Array<{ quantityAllocated?: number }>;
    const alreadyAllocated = existingAllocations.reduce(
      (sum, a) => sum + Number(a.quantityAllocated || 0),
      0
    );

    const stillNeeded = Math.max(0, requiredQty - alreadyAllocated);
    if (stillNeeded <= 0) {
      // Requirement already satisfied
      continue;
    }

    const availableInBatch = Number(grnItem.remainingQty || 0);
    if (availableInBatch <= 0) continue;

    const take = Math.min(stillNeeded, availableInBatch);
    if (take <= 0) continue;

    console.log(
      `[vendorMaterialAutoAlloc] Allocating ${take} of item ${itemId} from GRN item ${grnItem.id} ` +
        `to Job ${jobId} (required: ${requiredQty}, already: ${alreadyAllocated}, needed: ${stillNeeded})`
    );

    await InventoryService.allocateFromBatch(tx, jobId, itemId, grnItem.id, take);
    totalAllocatedThisRun += take;

    const itemName =
      demandList.find((d: any) => Number(d.componentItemId) === itemId)?.componentItem?.itemName ||
      `Item #${itemId}`;
    allocatedItemsDetail.push({ itemId, itemName, qty: take });
  }

  if (totalAllocatedThisRun > 0) {
    let allSatisfied = true;
    for (const [bomItemId, bomRequired] of demandByItem.entries()) {
      const allAllocs = (await tx.find(JobMaterialAllocation, {
        where: { jobId, itemId: bomItemId },
      })) as Array<{ quantityAllocated?: number }>;
      const totalAlloc = allAllocs.reduce(
        (sum, a) => sum + Number(a.quantityAllocated || 0),
        0
      );
      if (totalAlloc + 1e-6 < bomRequired) {
        allSatisfied = false;
        break;
      }
    }

    if (allSatisfied) {
      job.resourcesAllocated = true;
      job.allocationDate = new Date();
      if (job.status === "Pending" || job.status === "Draft") {
        job.status = "In Progress";
      }
    }

    const poLabel = po.poNumber ? `PO ${po.poNumber}` : `PO #${po.id}`;
    const linesSummary = allocatedItemsDetail.map((a) => `${a.qty} x ${a.itemName}`).join(", ");
    const noteText = `[Auto-Allocated] Received from ${poLabel}: ${linesSummary}.`;

    const existingNotes = String(job.job_notes || "");
    if (!existingNotes.includes(noteText)) {
      job.job_notes = existingNotes ? `${existingNotes}\n${noteText}` : noteText;
    }

    await jobRepo.save(job);
    console.log(
      `[vendorMaterialAutoAlloc] Finished for Job ${jobId}: allocated ${totalAllocatedThisRun} items. All BOM components satisfied: ${allSatisfied}`
    );

    if (allSatisfied && job.item?.id && job.item?.itemId) {
      try {
        const { RoutingService } = await import("./routingService");
        const { autoAssignOperationsToMatchingMachines } = await import("./jobSchedulingAutoAssignService");
        const hasRouting = await RoutingService.checkRoutingExists(job.item.itemId);
        if (hasRouting) {
          const ops = await RoutingService.createOperationJobsFromRouting(
            job.item.id,
            job.ordered_qty || job.item.quantity || 1,
            job,
            { manager: tx }
          );
          await autoAssignOperationsToMatchingMachines(
            ops.length > 0 ? ops : jobId,
            null,
            tx
          );
        }
      } catch (schedErr: unknown) {
        const msg = schedErr instanceof Error ? schedErr.message : String(schedErr);
        console.warn(`[vendorMaterialAutoAlloc] Scheduling unlock for job ${jobId} failed:`, msg);
      }
    }
  }

  return totalAllocatedThisRun;
}

export async function reconcileReceivedVendorPosForJob(
  tx: EntityManager,
  jobId: number
): Promise<number> {
  const poRepo = tx.getRepository(PurchaseOrder);
  const pos = await poRepo.find({
    where: { salesOrderItemJobId: jobId },
  });
  let total = 0;
  for (const po of pos) {
    const s = String(po.status || "").toLowerCase();
    const r = String(po.receivingStatus || "").toLowerCase();
    if (s === "received" || s === "partially received" || r === "received" || r === "partially received") {
      total += await autoAllocateVendorMaterialPoToJob(tx, po);
    }
  }
  return total;
}
