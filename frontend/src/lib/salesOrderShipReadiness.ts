import {
  finishedUnitsReadyForSalesOrderDispatch,
  isFinishedGoodsLeftInGeneralPool,
  isFinishedGoodsReservedForSalesOrder,
  jobNeedsReserveForSalesOrder,
} from "./jobFinishedGoodsReservation";
import { jobSalesOrderItemId } from "./salesOrderLineJobs";

export type ShipReadinessJob = {
  id: number;
  job_number?: string | null;
  status?: string | null;
  item_title?: string | null;
  /** sales_order_items.id */
  item_id?: number | null;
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
  inventory_reserved_at?: string | null;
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
  hasJobs: boolean;
  blockers: string[];
  /** Short reason shown under the Shipped Status field when locked. */
  lockHint: string | null;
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

export function hasAnyCompletedJob(jobs: ShipReadinessJob[]): boolean {
  return jobs.some((j) => isCompleted(j));
}

/** Completed vendor/subcon (or similar) job that still needs finished-goods reserve for the SO. */
export function isJobAwaitingWarehouseReserve(job: ShipReadinessJob): boolean {
  return isAwaitingReserve(job);
}

function isAwaitingFreeIssue(job: ShipReadinessJob): boolean {
  return String(job.status || "")
    .toLowerCase()
    .includes("waiting for free issue");
}

const AWAITING_FG_RESERVE_SNIPPET = "Awaiting reservation for Sales Order";

function isAwaitingReserve(job: ShipReadinessJob): boolean {
  if (job.sourceType === "reserved") return false;
  if (isFinishedGoodsReservedForSalesOrder(job)) return false;
  // Already complete with inventory reserved for the SO — never show "Waiting for reserve".
  if (job.inventory_reserved_at && isCompleted(job) && !isFinishedGoodsLeftInGeneralPool(job)) {
    return false;
  }
  if (jobNeedsReserveForSalesOrder(job)) return true;

  const notes = String(job.job_notes || "");
  if (notes.includes("[Reservation Engine]") && !isFinishedGoodsLeftInGeneralPool(job)) {
    return false;
  }

  if (notes.includes(AWAITING_FG_RESERVE_SNIPPET)) {
    // Stale awaiting note after a successful FG reserve must not win over reserved state.
    if (isFinishedGoodsReservedForSalesOrder(job) || job.inventory_reserved_at) return false;
    return true;
  }

  const sourceType =
    job.sourceType || (job.is_fully_subcontracted ? "subcontract_full" : "standard_manufacture");
  if (sourceType === "subcontract_full" || job.is_fully_subcontracted) {
    if (isFinishedGoodsReservedForSalesOrder(job) || job.inventory_reserved_at) return false;
    const vendorQtyReceived = Number(job.produced_qty || 0) > 0;
    return isCompleted(job) || vendorQtyReceived;
  }

  // Do not treat every completed manufacturing job as awaiting reserve.
  return false;
}

export function isItemFullyStockFulfilled(item: ShipReadinessItem): boolean {
  const qty = Number(item.quantity || 0);
  if (qty <= 0) return true;
  const mode = String(item.fulfillment_mode || item.fulfillmentMode || "").toUpperCase();
  const reserved = Number(item.reserve_qty || 0);
  return mode === "STOCK_RESERVED" || (reserved >= qty && qty > 0);
}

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

/** Completed job with finished goods tied to this SO (warehouse reserve job or explicit FG reserve). */
export function jobReadyForPartialDispatch(job: ShipReadinessJob): boolean {
  if (!evaluateJobForLineShipment(job).canShip) return false;
  if (isFinishedGoodsReservedForSalesOrder(job)) return true;
  return Boolean(job.inventory_reserved_at);
}

/** True when at least one SO line has a completed, reserved job with quantity left to ship. */
export function evaluatePartialShipReadiness(
  jobs: ShipReadinessJob[],
  items?: ShipReadinessItem[] | null
): { canPartialShip: boolean; blockers: string[] } {
  const blockers: string[] = [];
  if (!items?.length) {
    return { canPartialShip: false, blockers: ["No sales order lines to ship."] };
  }

  const jobsByItemId = new Map<number, ShipReadinessJob[]>();
  for (const job of jobs) {
    const soiId = jobSalesOrderItemId(job);
    if (!soiId) continue;
    const list = jobsByItemId.get(soiId) || [];
    list.push(job);
    jobsByItemId.set(soiId, list);
  }

  let anyReady = false;
  for (const item of items) {
    const itemJobs = jobsByItemId.get(Number(item.id)) || [];
    if (itemJobs.some((j) => jobReadyForPartialDispatch(j))) {
      anyReady = true;
      break;
    }
  }

  if (!anyReady) {
    if (jobs.length > 0 && !hasAnyCompletedJob(jobs) && !jobs.some((j) => jobHasShippableProduction(j))) {
      blockers.push(
        "No finished units are ready to ship yet. Complete at least one job (or finish units through the final operation) and reserve goods in the warehouse."
      );
    } else {
      blockers.push(
        jobs.length
          ? "No job lines are ready to ship yet. Complete and reserve finished goods on at least one job first."
          : "Create and complete a job (or fully reserve stock) before shipping."
      );
    }
  }

  return { canPartialShip: anyReady, blockers };
}

/** Shipping locked until every line is stock-fulfilled or has completed jobs. */
export function evaluateSalesOrderShipReadiness(
  jobs: ShipReadinessJob[],
  items?: ShipReadinessItem[] | null
): SalesOrderShipReadiness {
  const blockers: string[] = [];
  let incompleteCount = 0;
  let awaitingReserveCount = 0;
  let missingJobCount = 0;

  for (const job of jobs) {
    const label = jobLabel(job);
    const item = job.item_title ? ` (${job.item_title})` : "";

    if (isAwaitingFreeIssue(job)) {
      blockers.push(
        `${label}${item} is waiting for free-issue material and cannot be shipped yet.`
      );
      incompleteCount += 1;
      continue;
    }

    if (!isCompleted(job)) {
      blockers.push(
        `${label}${item} is still "${job.status || "in progress"}". Complete all jobs before marking this sales order as shipped.`
      );
      incompleteCount += 1;
      continue;
    }

    if (isAwaitingReserve(job)) {
      blockers.push(
        `${label}${item} is completed but awaiting warehouse reserve for this sales order. Reserve the received goods before shipping.`
      );
      awaitingReserveCount += 1;
    }
  }

  if (items && items.length > 0) {
    const jobsByItemId = new Map<number, ShipReadinessJob[]>();
    for (const job of jobs) {
      const soiId = jobSalesOrderItemId(job);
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
        missingJobCount += 1;
      }
    }
  }

  let lockHint: string | null = null;
  if (missingJobCount > 0) {
    lockHint =
      missingJobCount === 1
        ? "Shipped status is locked — one sales order line still needs a job (or full stock reserve)."
        : `Shipped status is locked — ${missingJobCount} sales order lines still need jobs (or full stock reserve).`;
  } else if (incompleteCount > 0) {
    lockHint =
      jobs.length === 1
        ? "Shipped status is locked until this sales order job is completed."
        : `Shipped status is locked until all ${jobs.length} jobs on this sales order are completed.`;
  } else if (awaitingReserveCount > 0) {
    lockHint =
      awaitingReserveCount === 1
        ? "Shipped status is locked — a completed job is still awaiting warehouse reserve."
        : `Shipped status is locked — ${awaitingReserveCount} completed jobs are still awaiting warehouse reserve.`;
  }

  return {
    canShip: blockers.length === 0,
    hasJobs: jobs.length > 0,
    blockers,
    lockHint,
  };
}
