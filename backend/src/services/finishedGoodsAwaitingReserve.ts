import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { Item } from "../entity/Item";
import { InventoryService } from "./InventoryService";
import {
  getFinishedGoodsPostedQtyFromNotes,
  getFinishedGoodsReservedQtyFromNotes,
} from "./jobFinishedGoodsReservation";

export const AWAITING_FG_RESERVE_NOTE =
  "Awaiting reservation for Sales Order — finished goods are ready; reserve units for this order when ready.";

export function isAwaitingFgReserve(
  job: Pick<SalesOrderItemJob, "inventory_reserved_at" | "job_notes" | "produced_qty">
): boolean {
  const produced = Number(job.produced_qty || 0);
  const reserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
  if (produced > 0 && produced > reserved) {
    return (
      String(job.job_notes || "").includes("Awaiting reservation for Sales Order") ||
      getFinishedGoodsPostedQtyFromNotes(job.job_notes) > reserved
    );
  }
  if (job.inventory_reserved_at) return false;
  return String(job.job_notes || "").includes("Awaiting reservation for Sales Order");
}

async function resolveCatalogItemId(
  manager: EntityManager,
  job: SalesOrderItemJob
): Promise<number | null> {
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

/**
 * When operations complete (full or partial switched FG): do NOT silently reserve.
 * Post new units to the general pool (delta only), mark awaiting-reserve, and notify planners.
 */
export async function markProductionJobAwaitingFinishedGoodsReserve(
  parentJobId: number,
  manager?: EntityManager
): Promise<void> {
  const run = async (tx: EntityManager) => {
    const jobRepo = tx.getRepository(SalesOrderItemJob);
    const job = await jobRepo.findOne({
      where: { id: parentJobId },
      relations: ["item", "item.salesOrder"],
    });
    if (!job || job.job_type !== "Production") return;
    if (job.is_fully_subcontracted || job.sourceType === "subcontract_full") {
      // Subcontract uses its own GRN → awaiting-reserve path.
      return;
    }

    const produced = Math.max(0, Number(job.produced_qty || 0));

    const alreadyReserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
    const alreadyPosted = getFinishedGoodsPostedQtyFromNotes(job.job_notes);
    const targetProduced = Number(job.produced_qty || produced);
    if (targetProduced > 0 && alreadyReserved >= targetProduced && alreadyPosted >= targetProduced) {
      return;
    }

    const qtyToPost = Math.max(0, targetProduced - Math.max(alreadyPosted, alreadyReserved));
    if (targetProduced > 0 && qtyToPost <= 0 && alreadyReserved >= targetProduced) {
      return;
    }

    const catalogItemId = await resolveCatalogItemId(tx, job);
    const notes = String(job.job_notes || "");
    if (catalogItemId && qtyToPost > 0) {
      const { postFinishedGoodsToJobLot } = await import("./finishedGoodsLotService");
      await postFinishedGoodsToJobLot(tx, job, catalogItemId, qtyToPost);
      job.job_notes =
        `${notes}\n${InventoryService.FINISHED_GOODS_POSTED_NOTE} ${qtyToPost} finished unit(s) to job-scoped stock lot.`.trim();
    }

    if (!job.inventory_posted_at) {
      job.inventory_posted_at = new Date();
    }

    const isStockJob = job.jobOrigin === "stock" || Boolean(job.item?.salesOrder?.is_blank_so);

    if (!isStockJob && !String(job.job_notes || "").includes("Awaiting reservation for Sales Order")) {
      job.job_notes = job.job_notes
        ? `${job.job_notes}\n\n${AWAITING_FG_RESERVE_NOTE}`
        : AWAITING_FG_RESERVE_NOTE;
    }
    await jobRepo.save(job);

    const reserveDelta = Math.max(0, targetProduced - alreadyReserved);
    const itemTitle = job.item?.itemTitle || "Finished goods";
    const jobLabel = job.job_number || `#${job.id}`;
    const so =
      (job.item?.salesOrder as any)?.sales_order_number ||
      (job.item?.salesOrder?.id ? `SO-${String(job.item.salesOrder.id).padStart(4, "0")}` : null);

    if (reserveDelta <= 0 && !isStockJob) return;

    try {
      const users = await tx.getRepository(User).find({ select: ["id"] });
      if (!users.length) return;
      const message = isStockJob
        ? `📦 Job ${jobLabel} — ready to release ${targetProduced} × ${itemTitle} into warehouse inventory stock. Open the job to release units.`
        : so
          ? `⏳ Job ${jobLabel} — awaiting reserve of ${reserveDelta} × ${itemTitle} for ${so} (${targetProduced} produced, ${alreadyReserved} already reserved). Open the job to confirm reservation.`
          : `⏳ Job ${jobLabel} — awaiting reserve of ${reserveDelta} × ${itemTitle} (${targetProduced} produced, ${alreadyReserved} already reserved). Open the job to confirm reservation.`;
      const notificationRepo = tx.getRepository(Notification);
      await notificationRepo.save(
        users.map((u) =>
          notificationRepo.create({
            userId: u.id,
            message,
            type: isStockJob ? "job_ready_for_release" : "job_awaiting_reserve",
            icon: isStockJob ? "📦" : "⏳",
            meta: {
              jobId: job.id,
              jobNumber: job.job_number,
              itemTitle,
              catalogItemId: catalogItemId ?? job.item?.itemId ?? null,
              reservedQty: isStockJob ? 0 : reserveDelta,
              producedQty: targetProduced,
              alreadyReserved,
              salesOrderId: job.item?.salesOrder?.id ?? null,
              salesOrderNumber: so,
              action: isStockJob ? "warehouse_release_ready" : "awaiting_finished_goods_reserve",
              actionUrl: `/app/jobs/edit/${job.id}`,
              show_popup: true,
            },
          })
        )
      );
    } catch (notifyErr) {
      console.warn("[AwaitingReserve] notification failed:", notifyErr);
    }
  };

  if (manager) {
    await run(manager);
  } else {
    await AppDataSource.transaction(run);
  }
}
