import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Item } from "../entity/Item";
import { InventoryService } from "./InventoryService";
import { SalesOrderStatusSyncService } from "./salesOrderStatusSyncService";
import { recordSessionStop } from "./schedulingAssignmentMeta";
import {
  isSubcontractedJob,
  isVendorSubcontractFinishedGoodsReceived,
  ensureVendorSubcontractFinishedGoodsReceived,
} from "./jobMaterialAllocationPolicy";
import { AWAITING_FG_RESERVE_NOTE } from "./finishedGoodsAwaitingReserve";
import { sendBackUnallocatedBlankPo } from "./freeIssueMaterialService";

export const SKIP_OPERATIONS_NOTE_MARKER = "[Skip Operations]";

function isOperationJob(j: SalesOrderItemJob, parentId: number): boolean {
  return (
    j.id !== parentId &&
    (j.job_type === "Scheduling" ||
      !!j.parentJobId ||
      String(j.job_notes || "").includes("Operation:"))
  );
}

async function resolveCatalogItemId(
  manager: EntityManager,
  job: SalesOrderItemJob
): Promise<number | null> {
  // Stock jobs have no sales order line; their catalog item is on the job itself.
  let catalogItemId = job.catalogItemId || job.item?.itemId || null;
  if (!catalogItemId && job.item?.itemTitle) {
    const matchedItem = await manager.getRepository(Item).findOne({
      where: [
        { itemName: job.item.itemTitle },
        { itemId: job.item.itemTitle },
        { itemSubtitle: job.item.itemTitle },
      ],
      select: ["id"],
    });
    if (matchedItem && job.item?.id) {
      catalogItemId = matchedItem.id;
      try {
        await manager.getRepository(SalesOrderItem).update(job.item.id, { itemId: matchedItem.id });
        job.item.itemId = matchedItem.id;
      } catch {
        // ignore link failure
      }
    }
  }
  return catalogItemId;
}

async function cascadeSkipOperations(
  manager: EntityManager,
  parentJob: SalesOrderItemJob
): Promise<void> {
  const jobRepo = manager.getRepository(SalesOrderItemJob);
  const assignmentRepo = manager.getRepository(JobScheduleAssignment);

  // Sales order jobs: operations share the line. Stock jobs: operations hang off the parent job.
  const allJobs = parentJob.item?.id
    ? await jobRepo.find({ where: { item: { id: parentJob.item.id } } })
    : await jobRepo.find({ where: { parentJobId: parentJob.id } });
  const opJobs = allJobs.filter((j) => isOperationJob(j, parentJob.id));

  for (const op of opJobs) {
    if (op.status !== "Completed" && op.status !== "Cancelled") {
      op.status = "Completed";
      const opNote = `\n${SKIP_OPERATIONS_NOTE_MARKER} Operation skipped — job marked complete from status.`;
      op.job_notes = `${op.job_notes || ""}${opNote}`;
      await jobRepo.save(op);
    }

    const assignments = await assignmentRepo.find({
      where: { job: { id: op.id } },
    });
    for (const ass of assignments) {
      const st = String(ass.schedulingStatus || "").toLowerCase();
      if (st === "completed" || st === "cancelled") continue;
      ass.schedulingStatus = "completed";
      if (!ass.actualEndTime) ass.actualEndTime = new Date();
      const skipTag = "Skipped operation";
      ass.notes = recordSessionStop(ass.notes, "completed", ass.actualEndTime);
      if (!String(ass.notes || "").includes(skipTag)) {
        ass.notes = `${ass.notes || ""}\n[${skipTag}]`.trim();
      }
      await assignmentRepo.save(ass);
    }
  }
}

/**
 * Mark a production job completed without running remaining routing:
 * completes/skips open scheduling assignments, posts finished goods to inventory,
 * marks resources as allocated for list display, and leaves SO reservation for the user.
 */
export async function forceCompleteJobWithSkippedOperations(jobId: number): Promise<{
  ok: true;
  quantity: number;
  catalogItemId: number | null;
  message: string;
}> {
  return AppDataSource.transaction(async (manager) => {
    const jobRepo = manager.getRepository(SalesOrderItemJob);
    const job = await jobRepo.findOne({
      where: { id: jobId },
      relations: ["item", "item.salesOrder"],
    });

    if (!job) {
      throw new Error("Job not found");
    }

    const isProduction = job.job_type === "Production" || !job.parentJobId;
    if (!isProduction) {
      throw new Error("Only production jobs can be force-completed from the job screen.");
    }

    if (job.inventory_reserved_at != null) {
      throw new Error("This job is already completed and reserved for the sales order.");
    }

    if (isSubcontractedJob(job) && !isVendorSubcontractFinishedGoodsReceived(job)) {
      const healed = await ensureVendorSubcontractFinishedGoodsReceived(manager, job);
      if (!healed) {
        throw new Error(
          "Subcontract jobs must receive vendor goods (GRN) before they can be marked complete."
        );
      }
    }

    const qty = Math.max(1, Number(InventoryService.resolveJobQuantity(job)));
    if (!Number(job.produced_qty || 0)) {
      job.produced_qty = qty;
    }

    job.resourcesAllocated = true;
    job.status = "Completed";

    const historyNote = `\n${SKIP_OPERATIONS_NOTE_MARKER} Remaining routing operations were skipped; finished goods posted to inventory. Reserve for the sales order when ready.`;
    if (!String(job.job_notes || "").includes(SKIP_OPERATIONS_NOTE_MARKER)) {
      job.job_notes = `${job.job_notes || ""}${historyNote}`.trim();
    }
    if (!String(job.job_notes || "").includes("Awaiting reservation for Sales Order")) {
      job.job_notes = job.job_notes
        ? `${job.job_notes}\n\n${AWAITING_FG_RESERVE_NOTE}`
        : AWAITING_FG_RESERVE_NOTE;
    }

    await cascadeSkipOperations(manager, job);

    const catalogItemId = await resolveCatalogItemId(manager, job);
    if (catalogItemId) {
      await InventoryService.postFinishedGoodsToGeneralPool(manager, catalogItemId, qty, {
        sourceType: "JobFinishedGoods",
        sourceId: job.id,
        notes: `Posted ${qty} from job ${job.job_number || job.id} (operations skipped)`,
      });
      // Only mark as posted when stock really went in, so a later release can't skip it.
      if (!job.inventory_posted_at) job.inventory_posted_at = new Date();
      const poolNote = `\n${InventoryService.FINISHED_GOODS_POSTED_NOTE} ${qty} finished unit(s) to general unreserved stock (skip-operations completion).`;
      job.job_notes = `${job.job_notes || ""}${poolNote}`;
    }

    await jobRepo.save(job);
    await sendBackUnallocatedBlankPo(manager, job.id, { force: true });

    const soId = job.item?.salesOrder?.id;
    if (soId) {
      await SalesOrderStatusSyncService.syncOnAllJobsComplete(soId);
    }

    return {
      ok: true,
      quantity: qty,
      catalogItemId,
      message: catalogItemId
        ? `Job marked complete. ${qty} unit(s) posted to inventory; remaining operations skipped.`
        : `Job marked complete and remaining operations skipped. Link a catalog item to post finished goods to inventory.`,
    };
  });
}
