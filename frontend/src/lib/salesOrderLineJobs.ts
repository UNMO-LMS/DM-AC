import type { SalesOrderJob } from "../types/salesOrder.types";
import { getJobStatusKey } from "./jobUtils";

function vendorFinishedGoodsReadyFromNotes(notes: string | null | undefined): boolean {
  const n = String(notes || "").toLowerCase();
  return (
    n.includes("awaiting reservation for sales order") ||
    n.includes("vendor goods received") ||
    n.includes("completed from grn") ||
    n.includes("completed from po receipt") ||
    n.includes("subcontracted grn")
  );
}

export type AssociatedJobFulfillmentStats = {
  lineQty: number;
  warehouseReserved: number;
  jobScopeQty: number;
  showAllocationSplit: boolean;
  producedForLine: number;
  shippedForLine: number;
  allocationHint: string | null;
};

/** How to show Ordered / Produced on the SO Associated Jobs table. */
export function associatedJobFulfillmentStats(job: SalesOrderJob): AssociatedJobFulfillmentStats {
  const totalOrder = Number(job.total_order ?? 0);
  const displayOrdered = Number(job.display_ordered_qty ?? job.ordered_qty ?? 0);
  const jobScope = Number(job.job_scope_qty ?? job.produceQty ?? job.ordered_qty ?? 0);
  const whApi = Number(
    job.warehouse_reserved_qty ?? job.reservedQtyForJob ?? 0
  );

  let warehouseReserved = whApi;
  if (warehouseReserved <= 0 && totalOrder > 0 && jobScope > 0 && totalOrder > jobScope) {
    warehouseReserved = totalOrder - jobScope;
  }
  if (warehouseReserved > 0 && totalOrder > jobScope) {
    warehouseReserved = Math.min(warehouseReserved, Math.max(0, totalOrder - jobScope));
  }

  const lineQty =
    totalOrder > 0
      ? totalOrder
      : warehouseReserved > 0 && jobScope > 0
        ? warehouseReserved + jobScope
        : displayOrdered;

  const showAllocationSplit =
    lineQty > 0 && jobScope > 0 && warehouseReserved > 0 && lineQty > jobScope;
  const producedJob = Number(job.produced_qty ?? 0);
  const producedForLine = showAllocationSplit
    ? Math.min(lineQty, warehouseReserved + producedJob)
    : producedJob;
  const shippedForLine = Number(job.shipped_qty ?? 0);

  const allocationHint = showAllocationSplit
    ? `${warehouseReserved} WH · ${jobScope} job`
    : null;

  return {
    lineQty: showAllocationSplit ? lineQty : displayOrdered || lineQty,
    warehouseReserved,
    jobScopeQty: jobScope,
    showAllocationSplit,
    producedForLine,
    shippedForLine,
    allocationHint,
  };
}

function effectiveProducedForSoLine(
  parent: SalesOrderJob | null,
  line?: { quantity?: number | null; reserve_qty?: number | null } | null
): number {
  if (!parent) return 0;
  const lineQty = Number(line?.quantity ?? 0);
  const ordered = Number(parent.ordered_qty ?? parent.display_ordered_qty ?? parent.total_order ?? lineQty ?? 0);
  const produced = Number(parent.produced_qty ?? 0);
  const orderCap = ordered > 0 ? ordered : lineQty;
  if (orderCap <= 0) return produced;
  if (vendorFinishedGoodsReadyFromNotes(parent.job_notes) || String(parent.status || "").toLowerCase().includes("complet")) {
    return Math.min(orderCap, Math.max(produced, orderCap));
  }
  return Math.min(orderCap, Math.max(produced, 0));
}

/**
 * Resolve the sales_order_items.id a job belongs to.
 * Prefer sales_order_item_id. Fall back to item_id only for the listJobs shape
 * (item_id = SO line, catalog_item_id = catalog) — never treat bare item_id as
 * catalog, or duplicate Sofas would all match one job.
 */
export function jobSalesOrderItemId(
  job: Pick<SalesOrderJob, "sales_order_item_id" | "item_id"> & {
    catalog_item_id?: number | null;
  }
): number | null {
  const soi = Number(job.sales_order_item_id);
  if (Number.isFinite(soi) && soi > 0) return soi;

  const legacy = Number(job.item_id);
  if (!Number.isFinite(legacy) || legacy <= 0) return null;

  // Prefer sales_order_item_id. Fall back to item_id for listJobs payloads where
  // item_id is the SO line (catalog lives in catalog_item_id). Never match when
  // item_id equals catalog_item_id — that is catalog-only and would glue duplicate Sofas together.
  const catalog = (job as { catalog_item_id?: number | null }).catalog_item_id;
  if (catalog != null && Number(catalog) > 0 && Number(catalog) === legacy) {
    return null;
  }
  return legacy;
}

function jobsForSalesOrderLine(
  salesOrderItemId: number | string | null | undefined,
  jobs: SalesOrderJob[] | null | undefined
): SalesOrderJob[] {
  const soiId = Number(salesOrderItemId);
  if (!Number.isFinite(soiId) || soiId <= 0) return [];
  return (jobs || []).filter((j) => jobSalesOrderItemId(j) === soiId);
}

/** True when the line has at least one linked job past "not started" (in progress, on hold, completed, etc.). */
export function salesOrderLineHasStartedJob(
  salesOrderItemId: number | string | null | undefined,
  jobs: SalesOrderJob[] | null | undefined
): boolean {
  const lineJobs = jobsForSalesOrderLine(salesOrderItemId, jobs);
  if (lineJobs.length === 0) return false;
  return lineJobs.some((j) => getJobStatusKey(j.status) !== "pending");
}

export function parentProductionJobForSoLine(
  salesOrderItemId: number | string | null | undefined,
  jobs: SalesOrderJob[] | null | undefined
): SalesOrderJob | null {
  const lineJobs = jobsForSalesOrderLine(salesOrderItemId, jobs);
  if (!lineJobs.length) return null;
  return (
    lineJobs.find((j) => String((j as { job_type?: string }).job_type || "").toLowerCase() === "production") ||
    lineJobs.find((j) => !(j as { parent_job_id?: number }).parent_job_id) ||
    lineJobs[0]
  );
}

export function soLineHasPartialProductionProgress(
  salesOrderItemId: number | string | null | undefined,
  jobs: SalesOrderJob[] | null | undefined,
  line?: { quantity?: number | null; reserve_qty?: number | null } | null
): boolean {
  return soLineProductionQtyStats(salesOrderItemId, jobs, line) != null;
}

/**
 * True when any SO line has partial reserve / partial finished goods —
 * used to show Produced / Remaining columns (otherwise those columns stay hidden).
 */
export function soOrderHasPartialProductionProgress(
  items: Array<{ id?: number | null; quantity?: number | null; reserve_qty?: number | null }> | null | undefined,
  jobs: SalesOrderJob[] | null | undefined
): boolean {
  return (items || []).some((it) => {
    if (it.id == null) return false;
    return soLineHasPartialProductionProgress(it.id, jobs, {
      quantity: it.quantity,
      reserve_qty: it.reserve_qty,
    });
  });
}

export function soLineProductionQtyStats(
  salesOrderItemId: number | string | null | undefined,
  jobs: SalesOrderJob[] | null | undefined,
  line?: { quantity?: number | null; reserve_qty?: number | null } | null
): { produced: number; remaining: number } | null {
  const parent = parentProductionJobForSoLine(salesOrderItemId, jobs);
  const lineQty = Number(line?.quantity ?? 0);
  const reserveQty = Number(line?.reserve_qty ?? 0);
  const ordered = Number(
    parent?.ordered_qty ?? parent?.display_ordered_qty ?? parent?.total_order ?? lineQty ?? 0
  );
  const produced = effectiveProducedForSoLine(parent, line);
  const shipped = Number(parent?.shipped_qty ?? 0);
  const status = String(parent?.status || "").toLowerCase();
  const hasFgReserve = Boolean(parent?.inventory_reserved_at);
  const orderCap = ordered > 0 ? ordered : lineQty;

  // Partial warehouse reserve only (not a full stock fulfillment of the line).
  const hasPartialStockReserve =
    reserveQty > 0 && (orderCap <= 0 || reserveQty < orderCap);

  // Partial finished goods / ship progress (not the full order yet).
  const hasPartialProduced =
    produced > 0 && (orderCap <= 0 || produced < orderCap);
  const hasPartialShipped =
    shipped > 0 && (orderCap <= 0 || shipped < orderCap);
  const hasPartialFgReserve =
    hasFgReserve && (produced <= 0 || orderCap <= 0 || produced < orderCap);
  const hasPartialStatus = status.includes("partial");

  const hasPartialProgress =
    hasPartialStockReserve ||
    hasPartialProduced ||
    hasPartialShipped ||
    hasPartialFgReserve ||
    hasPartialStatus;

  // Columns stay hidden (caller) / cells blank until partial reserve or partial finish.
  if (!hasPartialProgress) return null;

  if (!parent) {
    return {
      produced: reserveQty,
      remaining: Math.max(0, lineQty - reserveQty),
    };
  }

  const effectiveProduced = produced > 0 ? produced : hasPartialStockReserve ? reserveQty : 0;
  return {
    produced: effectiveProduced,
    remaining: Math.max(0, orderCap - effectiveProduced),
  };
}

/** True when the line has at least one production/scheduling job in Completed status. */
export function salesOrderLineHasCompletedJob(
  salesOrderItemId: number | string | null | undefined,
  jobs: SalesOrderJob[] | null | undefined
): boolean {
  return jobsForSalesOrderLine(salesOrderItemId, jobs).some(
    (j) => String(j.status || "").toLowerCase() === "completed"
  );
}

/**
 * DN, invoice, and COC stay available for a selected line once any quantity is produced,
 * including while the job is still partially complete.
 */
export function salesOrderLineReadyForFulfillment(
  salesOrderItemId: number | string | null | undefined,
  jobs: SalesOrderJob[] | null | undefined
): boolean {
  if (salesOrderLineHasCompletedJob(salesOrderItemId, jobs)) return true;
  return jobsForSalesOrderLine(salesOrderItemId, jobs).some((job) => {
    const produced = Number(job.produced_qty || 0);
    const shipped = Number(job.shipped_qty || 0);
    return produced > shipped;
  });
}

/** Index of a sales-order line in the SO items array (display order on the form). */
export function salesOrderLineSortIndex(
  salesOrderItemId: number | string | null | undefined,
  items: Array<{ id?: number | null }> | null | undefined
): number {
  const soiId = Number(salesOrderItemId);
  if (!Number.isFinite(soiId) || soiId <= 0) return Number.MAX_SAFE_INTEGER;
  const idx = (items || []).findIndex((it) => Number(it.id) === soiId);
  return idx >= 0 ? idx : Number.MAX_SAFE_INTEGER;
}

export function compareJobsBySalesOrderLineOrder(
  a: SalesOrderJob,
  b: SalesOrderJob,
  items: Array<{ id?: number | null }> | null | undefined
): number {
  const ia = salesOrderLineSortIndex(jobSalesOrderItemId(a), items);
  const ib = salesOrderLineSortIndex(jobSalesOrderItemId(b), items);
  if (ia !== ib) return ia - ib;
  return Number(a.id) - Number(b.id);
}

/** Jobs listed in sales-order line order (1, 2, 5…), not creation or completion order. */
export function sortJobsBySalesOrderLineOrder<T extends SalesOrderJob>(
  jobs: T[],
  items: Array<{ id?: number | null }> | null | undefined
): T[] {
  return [...jobs].sort((a, b) => compareJobsBySalesOrderLineOrder(a, b, items));
}

export function formatSalesOrderJobLabel(
  job: Pick<SalesOrderJob, "id" | "job_number">
): string {
  const num = String(job.job_number || "").trim();
  if (num) return num.toLowerCase().startsWith("job") ? num : `Job ${num}`;
  return `Job #${job.id}`;
}
