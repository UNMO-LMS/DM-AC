import {
  finishedUnitsReadyForSalesOrderDispatch,
  isFinishedGoodsLeftInGeneralPool,
  isFinishedGoodsReservedForSalesOrder,
  jobNeedsReserveForSalesOrder,
} from "./jobFinishedGoodsReservation";

export type ShipReadinessJob = {
  id: number;
  job_number?: string | null;
  status?: string | null;
  item_title?: string | null;
  /** sales_order_items.id this job belongs to */
  sales_order_item_id?: number | null;
  sourceType?: string | null;
  is_fully_subcontracted?: boolean | null;
  produced_qty?: number | null;
  shipped_qty?: number | null;
  ordered_qty?: number | null;
  total_order?: number | null;
  warehouse_reserved_qty?: number | null;
  item?: {
    quantity?: number | null;
    reserve_qty?: number | null;
    fulfillment_mode?: string | null;
  } | null;
  inventory_reserved_at?: Date | string | null;
  job_notes?: string | null;
};

export type ShipReadinessItem = {
  id: number;
  itemTitle?: string | null;
  quantity?: number | null;
  fulfillment_mode?: string | null;
  fulfillmentMode?: string | null;
  reserve_qty?: number | null;
};

export type SalesOrderShipReadiness = {
  canShip: boolean;
  blockers: string[];
};

function jobLabel(job: ShipReadinessJob): string {
  const num = job.job_number?.trim();
  return num ? (num.toLowerCase().startsWith("job") ? num : `Job ${num}`) : `Job #${job.id}`;
}

function isCompleted(job: ShipReadinessJob): boolean {
  return String(job.status || "")
    .toLowerCase()
    .includes("complet");
}

/** Finished units on the job not yet despatched (partial production ship). */
export function jobHasShippableProduction(job: ShipReadinessJob): boolean {
  const produced = finishedUnitsReadyForSalesOrderDispatch(job);
  const shipped = Number(job.shipped_qty || 0);
  if (produced > shipped) return true;
  if (isCompleted(job) && produced <= 0) {
    const ordered = Number(job.ordered_qty || job.total_order || 0);
    return ordered > shipped;
  }
  return false;
}

function jobReadyForLineShipment(job: ShipReadinessJob): boolean {
  return isCompleted(job) || jobHasShippableProduction(job);
}

function isAwaitingFreeIssue(job: ShipReadinessJob): boolean {
  return String(job.status || "")
    .toLowerCase()
    .includes("waiting for free issue");
}

const AWAITING_FG_RESERVE_SNIPPET = "Awaiting reservation for Sales Order";

function isAwaitingReserve(job: ShipReadinessJob): boolean {
  if (isFinishedGoodsReservedForSalesOrder(job)) return false;
  if (jobNeedsReserveForSalesOrder(job)) return true;

  const notes = String(job.job_notes || "");
  if (notes.includes("[Reservation Engine]") && !isFinishedGoodsLeftInGeneralPool(job)) {
    return false;
  }

  if (notes.includes(AWAITING_FG_RESERVE_SNIPPET)) {
    return true;
  }

  const sourceType =
    job.sourceType || (job.is_fully_subcontracted ? "subcontract_full" : "standard_manufacture");
  if (sourceType === "subcontract_full" || job.is_fully_subcontracted) {
    const vendorQtyReceived = Number(job.produced_qty || 0) > 0;
    return isCompleted(job) || vendorQtyReceived;
  }

  return isCompleted(job);
}

/** Fully covered by warehouse stock reservation — no open manufacture job required. */
export function isItemFullyStockFulfilled(item: ShipReadinessItem): boolean {
  const qty = Number(item.quantity || 0);
  if (qty <= 0) return true;
  const mode = String(item.fulfillment_mode || item.fulfillmentMode || "").toUpperCase();
  const reserved = Number(item.reserve_qty || 0);
  return mode === "STOCK_RESERVED" || (reserved >= qty && qty > 0);
}

/**
 * Shipping is allowed only when:
 * - Every main job is completed (and reserved when subcontract goods require it)
 * - Every SO line is either fully stock-reserved OR has at least one associated main job
 *
 * Newly added lines without jobs therefore block Shipped until jobs exist and complete.
 */
/** Whether a single main job's line may be included in a shipment (partial SO ship). */
export function evaluateJobForLineShipment(job: ShipReadinessJob): {
  canShip: boolean;
  blockers: string[];
} {
  const blockers: string[] = [];
  const label = jobLabel(job);
  const itemSuffix = job.item_title ? ` (${job.item_title})` : "";

  if (isAwaitingFreeIssue(job)) {
    blockers.push(
      `${label}${itemSuffix} is waiting for free-issue material and cannot be shipped yet.`
    );
    return { canShip: false, blockers };
  }

  if (!jobReadyForLineShipment(job)) {
    blockers.push(
      `${label}${itemSuffix} is still "${job.status || "in progress"}". Complete units through the final operation (or finish the job) before shipping.`
    );
    return { canShip: false, blockers };
  }

  if (isAwaitingReserve(job)) {
    blockers.push(
      `${label}${itemSuffix} is completed but awaiting warehouse reserve for this sales order. Reserve the received goods before shipping.`
    );
    return { canShip: false, blockers };
  }

  return { canShip: true, blockers: [] };
}

export function evaluateShipmentLinesReadiness(
  jobs: ShipReadinessJob[],
  items: ShipReadinessItem[] | null | undefined,
  salesOrderItemIds: number[]
): { canShip: boolean; blockers: string[] } {
  const blockers: string[] = [];
  const uniqueIds = [...new Set(salesOrderItemIds.map((id) => Number(id)).filter((id) => id > 0))];
  if (!uniqueIds.length) {
    return { canShip: false, blockers: ["Select at least one line with a quantity to ship."] };
  }

  const jobsByItemId = new Map<number, ShipReadinessJob[]>();
  for (const job of jobs) {
    const soiId = Number(job.sales_order_item_id);
    if (!soiId) continue;
    const list = jobsByItemId.get(soiId) || [];
    list.push(job);
    jobsByItemId.set(soiId, list);
  }

  for (const itemId of uniqueIds) {
    const item = items?.find((it) => Number(it.id) === itemId);
    const title = (item?.itemTitle || "Item").trim() || "Item";

    const itemJobs = jobsByItemId.get(itemId) || [];
    if (itemJobs.length === 0) {
      blockers.push(
        `"${title}" has no associated job. Create and complete a job (or fully reserve stock) before shipping.`
      );
      continue;
    }

    const jobReady = itemJobs.some((j) => evaluateJobForLineShipment(j).canShip);
    if (!jobReady) {
      const firstBlocker =
        evaluateJobForLineShipment(itemJobs[0]).blockers[0] ||
        `"${title}" is not ready to ship yet.`;
      blockers.push(firstBlocker);
    }
  }

  return { canShip: blockers.length === 0, blockers };
}

export function evaluateSalesOrderShipReadiness(
  jobs: ShipReadinessJob[],
  items?: ShipReadinessItem[] | null
): SalesOrderShipReadiness {
  const blockers: string[] = [];

  for (const job of jobs) {
    const label = jobLabel(job);
    const item = job.item_title ? ` (${job.item_title})` : "";

    if (isAwaitingFreeIssue(job)) {
      blockers.push(
        `${label}${item} is waiting for free-issue material and cannot be shipped yet.`
      );
      continue;
    }

    if (!isCompleted(job)) {
      blockers.push(
        `${label}${item} is still "${job.status || "in progress"}". Complete all jobs before marking this sales order as shipped.`
      );
      continue;
    }

    if (isAwaitingReserve(job)) {
      blockers.push(
        `${label}${item} is completed but awaiting warehouse reserve for this sales order. Reserve the received goods before shipping.`
      );
    }
  }

  if (items && items.length > 0) {
    const jobsByItemId = new Map<number, ShipReadinessJob[]>();
    for (const job of jobs) {
      const soiId = Number(job.sales_order_item_id);
      if (!soiId) continue;
      const list = jobsByItemId.get(soiId) || [];
      list.push(job);
      jobsByItemId.set(soiId, list);
    }

    for (const item of items) {
      const title = (item.itemTitle || "Item").trim() || "Item";
      if (isItemFullyStockFulfilled(item)) continue;

      const itemJobs = jobsByItemId.get(Number(item.id)) || [];
      if (itemJobs.length === 0) {
        blockers.push(
          `"${title}" has no associated job. Create and complete a job (or fully reserve stock) before shipping.`
        );
      }
    }
  } else if (!jobs.length) {
    // No jobs and no item list — cannot prove readiness; allow only for legacy callers.
    return { canShip: true, blockers: [] };
  }

  return { canShip: blockers.length === 0, blockers };
}
