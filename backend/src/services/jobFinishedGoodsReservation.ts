/** Job notes / flags for finished-goods reserve vs general warehouse pool. */

export type JobReserveSignals = {
  inventory_reserved_at?: Date | string | null;
  job_notes?: string | null;
  produced_qty?: number | null;
  ordered_qty?: number | null;
  item?: {
    quantity?: number | null;
    reserve_qty?: number | null;
    fulfillment_mode?: string | null;
  } | null;
};

/** Sum of explicit "[Reservation Engine] Reserved N finished units" notes (supports incremental reserve). */
export function getFinishedGoodsReservedQtyFromNotes(notes: string | null | undefined): number {
  const text = String(notes || "");
  const re = /\[Reservation Engine\]\s*Reserved\s+(\d+)\s+finished units/gi;
  let total = 0;
  for (const m of text.matchAll(re)) {
    total += Math.max(0, Number(m[1]) || 0);
  }
  return total;
}

/** Sum of posted FG pool notes for delta posting. */
export function getFinishedGoodsPostedQtyFromNotes(notes: string | null | undefined): number {
  const text = String(notes || "");
  const re = /\[Inventory\]\s*Posted\s+(\d+)\s+finished unit/gi;
  let total = 0;
  for (const m of text.matchAll(re)) {
    total += Math.max(0, Number(m[1]) || 0);
  }
  return total;
}

/** Full line fulfilled from existing warehouse FG (Scenario A). */
export function isFullWarehouseStockFulfillmentNote(notes: string | null | undefined): boolean {
  return String(notes || "").includes("Job completed — reserved from warehouse");
}

/** Partial warehouse reserve + internal produce or subcontract remainder (Scenario C). */
export function isPartialWarehouseRemainderNote(notes: string | null | undefined): boolean {
  const n = String(notes || "");
  return (
    /^\d+ units reserved from warehouse\./m.test(n) ||
    n.includes(" units to be subcontracted") ||
    n.includes(" units to be produced internally")
  );
}

export function getSalesOrderLineReserveContext(job: JobReserveSignals) {
  const lineQty = Number(job.item?.quantity ?? job.ordered_qty ?? 0);
  const warehouseReserved = Number(job.item?.reserve_qty ?? 0);
  const mode = String(job.item?.fulfillment_mode || "").toUpperCase();
  const isPartialLineStock =
    mode === "PARTIAL_STOCK" || (lineQty > 0 && warehouseReserved > 0 && warehouseReserved < lineQty);
  return { lineQty, warehouseReserved, isPartialLineStock };
}

/**
 * Finished units that belong on this SO line for dispatch:
 * warehouse-reserved qty plus units produced/received on the job.
 */
export function finishedUnitsReadyForSalesOrderDispatch(
  job: JobReserveSignals & {
    produced_qty?: number | null;
    sourceType?: string | null;
    total_order?: number | null;
    warehouse_reserved_qty?: number | null;
  }
): number {
  const produced = Math.max(0, Number(job.produced_qty || 0));
  const lineQty = Math.max(
    0,
    Number(job.item?.quantity ?? (job as { total_order?: number | null }).total_order ?? job.ordered_qty ?? 0)
  );
  const warehouseReserved = Math.max(
    0,
    Number(
      job.item?.reserve_qty ??
        (job as { warehouse_reserved_qty?: number | null }).warehouse_reserved_qty ??
        0
    )
  );
  const mode = String(job.item?.fulfillment_mode || "").toUpperCase();
  const isPartialLineStock =
    mode === "PARTIAL_STOCK" ||
    String(job.sourceType || "") === "reserved_partial" ||
    (lineQty > 0 && warehouseReserved > 0 && warehouseReserved < lineQty);

  if (isPartialLineStock && lineQty > 0) {
    return Math.min(lineQty, warehouseReserved + produced);
  }
  return produced;
}

function vendorFinishedGoodsReady(notesLower: string): boolean {
  return (
    notesLower.includes("awaiting reservation for sales order") ||
    notesLower.includes("vendor goods received") ||
    notesLower.includes("completed from grn") ||
    notesLower.includes("completed from po receipt") ||
    notesLower.includes("subcontracted grn")
  );
}

/** Units ready for the SO minus units already in reservation-engine notes. */
export function getFinishedGoodsReserveShortfall(job: JobReserveSignals): number {
  const fgReserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
  const produced = Number(job.produced_qty || 0);
  const { lineQty, warehouseReserved, isPartialLineStock } = getSalesOrderLineReserveContext(job);
  const notesLower = String(job.job_notes || "").toLowerCase();
  const vendorFgReady = vendorFinishedGoodsReady(notesLower);

  if (isPartialLineStock && lineQty > 0) {
    const needFgReserve = Math.max(0, lineQty - warehouseReserved);
    if (needFgReserve <= 0) return 0;
    const vendorUnitsReady = vendorFgReady
      ? Math.min(needFgReserve, Math.max(produced, 0))
      : Math.min(needFgReserve, Math.max(produced, 0));
    return Math.max(0, vendorUnitsReady - fgReserved);
  }

  const ordered = Number(job.ordered_qty ?? job.item?.quantity ?? 0);
  let unitsReady = produced;
  if (ordered > 0) {
    if (vendorFgReady) {
      unitsReady = Math.min(ordered, Math.max(produced, ordered));
    } else {
      unitsReady = Math.min(ordered, Math.max(produced, 0));
    }
  }

  return Math.max(0, unitsReady - fgReserved);
}

export function isFinishedGoodsReservedForSalesOrder(job: JobReserveSignals): boolean {
  if ((job as any).sourceType === "reserved") return true;
  if (getFinishedGoodsReserveShortfall(job) > 0) return false;

  const produced = Number(job.produced_qty || 0);
  const fgReserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
  const { isPartialLineStock, lineQty, warehouseReserved } = getSalesOrderLineReserveContext(job);

  if (isPartialLineStock && lineQty > 0) {
    const needFg = Math.max(0, lineQty - warehouseReserved);
    return needFg <= 0 || fgReserved >= needFg;
  }

  if (produced > 0 && fgReserved >= produced) return true;

  if (job.inventory_reserved_at && fgReserved >= produced && produced > 0) return true;
  const notes = String(job.job_notes || "");
  if (notes.includes("Reserved - Waiting for Dispatch") && fgReserved > 0 && getFinishedGoodsReserveShortfall(job) <= 0) {
    return true;
  }
  if (isFullWarehouseStockFulfillmentNote(notes)) return true;
  return /\[Reservation Engine\][\s\S]*Reserved \d+ finished units for Sales Order/i.test(notes);
}

export function isFinishedGoodsLeftInGeneralPool(job: JobReserveSignals): boolean {
  const produced = Number(job.produced_qty || 0);
  const reserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
  const notesLower = String(job.job_notes || "").toLowerCase();
  const poolLanguage =
    notesLower.includes("left unreserved for this sales order") ||
    notesLower.includes("general unreserved warehouse stock pool") ||
    notesLower.includes("remain in the general unreserved stock pool") ||
    notesLower.includes("[inventory] posted");

  if (produced > 0 && reserved < produced && poolLanguage) return true;
  if (job.inventory_reserved_at && !(produced > 0 && reserved < produced)) return false;
  return (
    notesLower.includes("left unreserved for this sales order") ||
    notesLower.includes("general unreserved warehouse stock pool") ||
    notesLower.includes("remain in the general unreserved stock pool")
  );
}

/** True when the job still needs an explicit reserve-for-SO action before dispatch. */
export function jobNeedsReserveForSalesOrder(job: JobReserveSignals): boolean {
  if ((job as any).sourceType === "reserved") return false;

  const shortfall = getFinishedGoodsReserveShortfall(job);
  if (shortfall > 0) {
    if (isFinishedGoodsLeftInGeneralPool(job)) return true;
    if (String(job.job_notes || "").includes("Awaiting reservation for Sales Order")) return true;
    if (job.inventory_reserved_at) return true;
    return true;
  }

  if (isFinishedGoodsReservedForSalesOrder(job)) return false;
  if (isFinishedGoodsLeftInGeneralPool(job)) return true;
  return String(job.job_notes || "").includes("Awaiting reservation for Sales Order");
}

export const AWAITING_FG_RESERVE_NOTE =
  "Awaiting reservation for Sales Order — vendor goods received; reserve finished units when ready.";

/** Hybrid subcontract: in-house reserve done, vendor units still need a second reserve pass. */
export function appendAwaitingReserveNoteIfNeeded(
  job: JobReserveSignals & { job_notes?: string | null },
  note: string = AWAITING_FG_RESERVE_NOTE
): boolean {
  if (getFinishedGoodsReserveShortfall(job) <= 0 && Number(job.produced_qty || 0) <= getFinishedGoodsReservedQtyFromNotes(job.job_notes)) {
    return false;
  }
  const text = String(job.job_notes || "");
  if (text.includes(note) || text.includes("Awaiting reservation for Sales Order")) return false;
  job.job_notes = text ? `${text}\n\n${note}` : note;
  return true;
}