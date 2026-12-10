/** Job notes / flags for finished-goods reserve vs general warehouse pool. */

export type JobReserveSignals = {
  inventory_reserved_at?: Date | string | null;
  job_notes?: string | null;
  produced_qty?: number | null;
  ordered_qty?: number | null;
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

/** Units ready for the SO minus units already in reservation-engine notes. */
export function getFinishedGoodsReserveShortfall(job: JobReserveSignals): number {
  const produced = Number(job.produced_qty || 0);
  const reserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
  const ordered = Number(job.ordered_qty ?? (job as any).item?.quantity ?? 0);
  const notes = String(job.job_notes || "").toLowerCase();
  const vendorFgReady =
    notes.includes("awaiting reservation for sales order") ||
    notes.includes("vendor goods received") ||
    notes.includes("completed from grn") ||
    notes.includes("completed from po receipt") ||
    notes.includes("subcontracted grn");

  let unitsReady = produced;
  if (ordered > 0) {
    if (vendorFgReady) {
      unitsReady = Math.min(ordered, Math.max(produced, ordered));
    } else {
      unitsReady = Math.min(ordered, Math.max(produced, 0));
    }
  }

  return Math.max(0, unitsReady - reserved);
}

export function isFinishedGoodsReservedForSalesOrder(job: JobReserveSignals): boolean {
  if ((job as any).sourceType === "reserved") return true;
  if (getFinishedGoodsReserveShortfall(job) > 0) return false;

  const produced = Number(job.produced_qty || 0);
  const reserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);

  if (produced > 0 && reserved >= produced) return true;

  if (job.inventory_reserved_at && reserved >= produced && produced > 0) return true;
  const notes = String(job.job_notes || "");
  if (notes.includes("Reserved - Waiting for Dispatch") && reserved > 0 && getFinishedGoodsReserveShortfall(job) <= 0) {
    return true;
  }
  if (notes.includes("reserved from warehouse") || notes.includes("allocated from warehouse stock")) return true;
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
