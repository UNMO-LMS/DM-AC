import { EntityManager, In, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { DespatchNote } from "../entity/DespatchNote";
import type { ParsedShipmentSignature } from "../utils/shipmentSignatureValidation";
import { DespatchNoteHistory } from "../entity/DespatchNoteHistory";
import { DespatchNoteLine } from "../entity/DespatchNoteLine";
import { InventoryService } from "./InventoryService";
import { resolveActorName } from "./recordHistoryService";
import {
  formatShipStatusForHistory,
  logSalesOrderItemEditHistory,
} from "./salesOrderItemEditHistoryService";
import {
  evaluateJobForLineShipment,
  evaluateShipmentLinesReadiness,
  isItemFullyStockFulfilled,
  type ShipReadinessItem,
  type ShipReadinessJob,
} from "./salesOrderShipReadiness";
import { formatProductionJobRef } from "../utils/operationJobDisplay";
import {
  finishedUnitsReadyForSalesOrderDispatch,
  isFinishedGoodsReservedForSalesOrder,
} from "./jobFinishedGoodsReservation";

export type ShipmentLineInput = {
  salesOrderItemId: number;
  quantity: number;
};

export type ShippableLine = {
  salesOrderItemId: number;
  itemTitle: string;
  catalogItemId: number | null;
  orderedQty: number;
  shippedQty: number;
  /** Units ready to ship now (produced − shipped, capped by order). */
  remainingQty: number;
  /** Finished units credited on the production job. */
  producedQty: number;
  /** Ordered − shipped (still owed on the sales order line). */
  orderRemainingQty: number;
  jobId: number | null;
  jobNumber: string | null;
  reserved: boolean;
  canShipLine: boolean;
  shipBlockReason: string | null;
};

function normalizeShipStatus(s: string | null | undefined): string {
  return String(s || "").toLowerCase().replace(/\s+/g, "_");
}

export function normalizeShipStatusKey(s: string | null | undefined): string {
  return normalizeShipStatus(s);
}

/** True when every SO line has shipped qty >= ordered qty (and at least one line has shipped). */
export async function isSalesOrderFullyShipped(
  manager: EntityManager,
  order: Pick<SalesOrder, "id"> & { items?: SalesOrderItem[] | null }
): Promise<boolean> {
  let items = order.items;
  if (!items?.length) {
    const loaded = await manager.getRepository(SalesOrder).findOne({
      where: { id: order.id },
      relations: ["items"],
    });
    items = loaded?.items || [];
  }
  if (!items.length) return false;

  let anyShipped = false;
  for (const item of items) {
    if (!item.id) continue;
    const job = await findMainJobForItem(manager, item.id);
    const orderedQty = Number(item.quantity || 0);
    const shippedQty = job ? Number(job.shipped_qty || 0) : 0;
    if (shippedQty > 0) anyShipped = true;
    if (shippedQty < orderedQty) return false;
  }
  return anyShipped;
}

/** Canonical SO token for document ids, e.g. SO-11061 */
export function normalizeSalesOrderDocToken(soNumber: string, orderId: number): string {
  const raw = String(soNumber || "").trim();
  if (/^SO[-#\s]/i.test(raw)) {
    const tail = raw.replace(/^SO[-#\s]*/i, "").replace(/[^A-Za-z0-9-]/g, "");
    return tail ? `SO-${tail}` : `SO-${orderId}`;
  }
  const digits = raw.match(/\d+/)?.[0];
  return digits ? `SO-${digits}` : `SO-${orderId}`;
}

/** Trailing -1, -2 on dispatch-linked document numbers (DN / invoice / CoC). */
export function formatShipmentIndexSuffix(shipmentSeq: number, useShipmentSuffix: boolean): string {
  if (!useShipmentSuffix) return "";
  const seq = Number.isFinite(shipmentSeq) && shipmentSeq > 0 ? Math.trunc(shipmentSeq) : 1;
  return `-${seq}`;
}

/**
 * SO-linked dispatch documents use -1, -2 only when the order ships in more than one dispatch
 * or the first dispatch leaves quantity pending on any line. A single full dispatch has no suffix.
 */
export async function resolveOrderUsesShipmentDocumentSuffix(
  manager: EntityManager,
  salesOrderId: number,
  order?: Pick<SalesOrder, "id"> & { items?: SalesOrderItem[] | null }
): Promise<boolean> {
  const dnRepo = manager.getRepository(DespatchNote);
  const despatchNoteCount = await dnRepo.count({ where: { salesOrderId } });
  if (despatchNoteCount > 1) return true;
  if (despatchNoteCount === 0) return false;
  const fullyShipped = await isSalesOrderFullyShipped(manager, order ?? { id: salesOrderId });
  return !fullyShipped;
}

/** DN-SO-11061 or DN-SO-11061-1, DN-SO-11061-2 when partial / multi-shipment. */
export function formatDespatchNumberForShipment(
  soNumber: string,
  orderId: number,
  shipmentSeq: number,
  useShipmentSuffix = true
): string {
  const token = normalizeSalesOrderDocToken(soNumber, orderId);
  return `DN-${token}${formatShipmentIndexSuffix(shipmentSeq, useShipmentSuffix)}`;
}

/** INV-SO-11061-1 style auto stem (system only; user series uses formatInvoiceNumberFromSeriesBase). */
export function formatInvoiceNumberForShipment(
  soNumber: string,
  orderId: number,
  shipmentSeq: number,
  useShipmentSuffix = true
): string {
  const token = normalizeSalesOrderDocToken(soNumber, orderId);
  return `INV-${token}${formatShipmentIndexSuffix(shipmentSeq, useShipmentSuffix)}`;
}

/** Legacy auto IDs derived from SO number (e.g. INV-SO-0048) — require user entry instead. */
export function isLegacyAutoShipmentInvoiceBase(base: string | null | undefined): boolean {
  const b = String(base || "").trim();
  if (!b) return false;
  if (/^INV-SO-/i.test(b)) return true;
  // Single-shipment auto id INV-{SO token} without user series
  if (/^INV-[A-Z0-9-]+$/i.test(b) && !b.includes(".")) {
    const token = b.replace(/^INV-/i, "");
    if (/^SO-/i.test(token)) return true;
  }
  return false;
}

export function resolveStoredShipmentInvoiceBase(
  base: string | null | undefined
): string {
  const trimmed = String(base || "").trim();
  if (!trimmed || isLegacyAutoShipmentInvoiceBase(trimmed)) return "";
  return trimmed;
}

/** True when the user-entered id matches system auto-numbering from this sales order. */
export function isAutoInvoiceNumberForOrder(
  candidate: string | null | undefined,
  soNumber: string,
  orderId: number
): boolean {
  const c = String(candidate || "").trim();
  if (!c) return false;
  if (isLegacyAutoShipmentInvoiceBase(c)) return true;
  const autoSeq1 = formatInvoiceNumberForShipment(soNumber, orderId, 1, true);
  const autoSeq1NoSuffix = formatInvoiceNumberForShipment(soNumber, orderId, 1, false);
  if (c.toUpperCase() === autoSeq1.toUpperCase()) return true;
  if (c.toUpperCase() === autoSeq1NoSuffix.toUpperCase()) return true;
  const dnToken = normalizeSalesOrderDocToken(soNumber, orderId);
  if (c.toUpperCase() === `INV-${dnToken}`.toUpperCase()) return true;
  if (c.toUpperCase() === `INV-${dnToken}-1`.toUpperCase()) return true;
  if (c.toUpperCase() === `DN-${dnToken}`.toUpperCase()) return true;
  if (c.toUpperCase() === `DN-${dnToken}-1`.toUpperCase()) return true;
  const soOnly = invoiceNumberStemFromSalesOrder(soNumber);
  if (soOnly && c.toUpperCase() === `INV-${soOnly}`.toUpperCase()) return true;
  return false;
}

function invoiceNumberStemFromSalesOrder(soNumber: string): string | null {
  const raw = String(soNumber || "").trim();
  const m = raw.match(/^SO[-#\s]*(.+)$/i);
  return m ? m[1].trim() : null;
}

/** Invoices auto-created from SO/DN tokens do not count as user-defined series. */
export function countUserDefinedInvoicesForOrder(
  invoices: Array<{ invoiceNumber?: string | null }>,
  soNumber: string,
  orderId: number
): number {
  return invoices.filter(
    (inv) => !isAutoInvoiceNumberForOrder(inv.invoiceNumber, soNumber, orderId)
  ).length;
}

/** Invoices on the SO that are not linked to a dispatch note yet (legacy / pre-DN flow). */
export function listOrphanInvoicesOnSalesOrder<T extends { despatchNoteId?: number | null }>(
  invoices: T[]
): T[] {
  return invoices.filter((inv) => inv.despatchNoteId == null);
}

/** True only when creating the *first* dispatch note and no invoice series is stored yet. */
export function salesOrderNeedsInvoiceNumberBase(
  shipmentInvoiceNumberBase: string | null | undefined,
  _userDefinedInvoiceCount = 0,
  despatchNoteCount = 0,
  orphanInvoiceCountOnOrder = 0
): boolean {
  if (despatchNoteCount > 0) return false;
  if (orphanInvoiceCountOnOrder > 0) return false;
  return !resolveStoredShipmentInvoiceBase(shipmentInvoiceNumberBase);
}

/** Derive stored series base from an invoice number (e.g. 222IN-92929-1 → 222IN-92929). */
export function inferInvoiceSeriesBaseFromInvoiceNumber(
  invoiceNumber: string,
  soNumber: string,
  orderId: number
): string {
  const num = String(invoiceNumber || "").trim();
  if (!num) return "";
  const suffixMatch = num.match(/^(.+)-(\d+)$/);
  if (suffixMatch) {
    const stem = suffixMatch[1];
    if (!isAutoInvoiceNumberForOrder(stem, soNumber, orderId)) {
      const fromStem = resolveStoredShipmentInvoiceBase(stem);
      if (fromStem) return fromStem;
    }
  }
  return resolveStoredShipmentInvoiceBase(num);
}

/** If the SO has invoices but no stored series base, persist the base from the first user invoice. */
export async function syncShipmentInvoiceBaseFromOrderInvoices(
  order: SalesOrder,
  invoices: Array<{ invoiceNumber?: string | null }>
): Promise<boolean> {
  if (resolveStoredShipmentInvoiceBase(order.shipmentInvoiceNumberBase)) return false;
  const soNumber = order.sales_order_number || `SO-${order.id}`;
  for (const inv of invoices) {
    if (!inv.invoiceNumber) continue;
    if (isAutoInvoiceNumberForOrder(inv.invoiceNumber, soNumber, order.id)) continue;
    const base = inferInvoiceSeriesBaseFromInvoiceNumber(inv.invoiceNumber, soNumber, order.id);
    if (base) {
      order.shipmentInvoiceNumberBase = base;
      await AppDataSource.getRepository(SalesOrder).save(order);
      return true;
    }
  }
  return false;
}

/** Create missing invoices for DNs that already have charge snapshots and a stored invoice base. */
export async function createMissingInvoicesForConfirmedDespatchNotes(
  salesOrderId: number
): Promise<{ created: number; errors: string[] }> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const order = await soRepo.findOne({ where: { id: salesOrderId } });
  if (!order || !resolveStoredShipmentInvoiceBase(order.shipmentInvoiceNumberBase)) {
    return { created: 0, errors: [] };
  }
  const dnRepo = AppDataSource.getRepository(DespatchNote);
  const notes = await dnRepo.find({ where: { salesOrderId }, order: { shipmentSeq: "ASC", id: "ASC" } });
  const { findInvoiceForDespatchNote, createInvoiceFromDespatchNote } = await import("./invoice.service");
  let created = 0;
  const errors: string[] = [];
  for (const dn of notes) {
    const existing = await findInvoiceForDespatchNote(dn.id);
    if (existing) continue;
    if (dn.resolvedShippingAmount == null && dn.resolvedCertificationsAmount == null && !dn.invoiceChargesConfirmedAt) {
      continue;
    }
    if (dn.invoiceChargesConfirmedAt == null) {
      dn.invoiceChargesConfirmedAt = new Date();
      await dnRepo.save(dn);
    }
    const result = await createInvoiceFromDespatchNote(dn.id);
    if (result.ok && result.invoice) {
      created += 1;
    } else if (result.error) {
      errors.push(`${dn.despatchNumber}: ${result.error}`);
    }
  }
  return { created, errors };
}

async function renumberDespatchNotesForOrder(
  manager: EntityManager,
  salesOrderId: number,
  soNumber: string,
  orderId: number,
  order?: Pick<SalesOrder, "id"> & { items?: SalesOrderItem[] | null }
): Promise<void> {
  const dnRepo = manager.getRepository(DespatchNote);
  const notes = await dnRepo.find({
    where: { salesOrderId },
    order: { shipmentSeq: "ASC", id: "ASC" },
  });
  const useShipmentSuffix = await resolveOrderUsesShipmentDocumentSuffix(manager, salesOrderId, order);
  for (const dn of notes) {
    const seq = dn.shipmentSeq || 1;
    dn.despatchNumber = formatDespatchNumberForShipment(soNumber, orderId, seq, useShipmentSuffix);
    await dnRepo.save(dn);
  }
}

function isMainShippableJob(job: SalesOrderItemJob): boolean {
  if (job.parentJobId != null) return false;
  if (job.job_type === "Production") return true;
  return job.job_type === "Scheduling" && !String(job.job_notes || "").includes("Operation:");
}

/**
 * Batch Ref on DN = that line's production job display number.
 * Matches Job Details: use the production job row id when job_number is null
 * (operations are named `{id}.1`, `{id}.2`, …).
 */
function pickMainJobNumber(jobs: SalesOrderItemJob[]): string | null {
  const main = jobs.filter(isMainShippableJob);
  const production = main.find((j) => j.job_type === "Production");
  const job = production || main[0] || null;
  if (!job?.id) return null;
  const ref = formatProductionJobRef({ id: job.id, jobNumber: job.job_number });
  return ref && ref !== "?" ? ref : null;
}

async function findMainJobForItem(
  manager: EntityManager,
  salesOrderItemId: number
): Promise<SalesOrderItemJob | null> {
  const jobs = await manager.getRepository(SalesOrderItemJob).find({
    where: { item: { id: salesOrderItemId } },
    relations: ["item", "item.salesOrder"],
    order: { id: "DESC" },
  });
  const main = jobs.filter(isMainShippableJob);
  const orderedQty = Number(jobs.find((j) => j.item)?.item?.quantity || 0);
  const withRemaining = main.filter((j) => computeLineShippableQty(orderedQty, j) > 0);
  const pool = withRemaining.length ? withRemaining : main;
  const production = pool.find((j) => j.job_type === "Production");
  return production || pool[0] || null;
}

function mapJobForShipReadiness(job: SalesOrderItemJob): ShipReadinessJob {
  return {
    id: job.id,
    job_number: job.job_number,
    status: job.status,
    item_title: job.item?.itemTitle || null,
    sales_order_item_id: job.item?.id ?? null,
    is_fully_subcontracted: !!job.is_fully_subcontracted,
    sourceType: job.sourceType || null,
    produced_qty: job.produced_qty,
    shipped_qty: job.shipped_qty,
    ordered_qty: job.ordered_qty,
    inventory_reserved_at: job.inventory_reserved_at,
    job_notes: job.job_notes,
    item: job.item
      ? {
          quantity: job.item.quantity,
          reserve_qty: job.item.reserve_qty,
          fulfillment_mode: job.item.fulfillment_mode,
        }
      : null,
  };
}

function effectiveProducedQtyForShipment(job: SalesOrderItemJob): number {
  const ready = finishedUnitsReadyForSalesOrderDispatch(job as any);
  if (ready > 0) return ready;
  const produced = Number(job.produced_qty || 0);
  if (produced > 0) return produced;
  const status = String(job.status || "").toLowerCase();
  if (status.includes("complet")) {
    const lineQty = Number(job.item?.quantity || 0);
    if (lineQty > 0) return lineQty;
    const ordered = Number(job.ordered_qty || 0);
    if (ordered > 0) return ordered;
  }
  return produced;
}

function jobFinishedGoodsReservedForShipment(job: SalesOrderItemJob): boolean {
  return isFinishedGoodsReservedForSalesOrder(job as any);
}

/** Max units that may ship on this line (order cap × finished-goods cap). */
export function computeLineShippableQty(
  orderedQty: number,
  job: SalesOrderItemJob | null
): number {
  if (!job) return 0;
  const shippedQty = Number(job.shipped_qty || 0);
  const orderRemaining = Math.max(0, orderedQty - shippedQty);
  const produced = effectiveProducedQtyForShipment(job);
  const productionAvailable = Math.max(0, produced - shippedQty);
  return Math.min(orderRemaining, productionAvailable);
}

function mapSoItemForShipReadiness(item: SalesOrderItem): ShipReadinessItem {
  return {
    id: Number(item.id),
    itemTitle: item.itemTitle || null,
    quantity: item.quantity,
    fulfillment_mode: (item as any).fulfillment_mode || (item as any).fulfillmentMode || null,
    reserve_qty: (item as any).reserve_qty,
  };
}

function lineCanShip(
  item: SalesOrderItem,
  job: SalesOrderItemJob | null,
  remainingQty: number
): { canShipLine: boolean; shipBlockReason: string | null } {
  if (remainingQty <= 0) {
    return { canShipLine: false, shipBlockReason: "Nothing left to ship on this line." };
  }
  if (isItemFullyStockFulfilled(mapSoItemForShipReadiness(item))) {
    if (!job) {
      return {
        canShipLine: false,
        shipBlockReason: "Create a job for this line before shipping from warehouse.",
      };
    }
  }
  if (!job) {
    return {
      canShipLine: false,
      shipBlockReason: "No job found for this line. Create and complete a job before shipping.",
    };
  }
  const readiness = evaluateJobForLineShipment(mapJobForShipReadiness(job));
  if (!readiness.canShip) {
    return { canShipLine: false, shipBlockReason: readiness.blockers[0] || "Line not ready to ship." };
  }
  if (!jobFinishedGoodsReservedForShipment(job) && remainingQty > 0) {
    return {
      canShipLine: false,
      shipBlockReason: "Reserve finished goods in the warehouse before shipping.",
    };
  }
  return { canShipLine: true, shipBlockReason: null };
}

export async function getShippableLinesForOrder(orderId: number): Promise<ShippableLine[]> {
  const order = await AppDataSource.getRepository(SalesOrder).findOne({
    where: { id: orderId },
    relations: ["items"],
  });
  if (!order?.items?.length) return [];

  const lines: ShippableLine[] = [];
  for (const item of order.items) {
    if (!item.id) continue;
    const job = await findMainJobForItem(AppDataSource.manager, item.id);
    const orderedQty = Number(item.quantity || 0);
    const shippedQty = job ? Number(job.shipped_qty || 0) : 0;
    const producedQty = job ? effectiveProducedQtyForShipment(job) : 0;
    const orderRemainingQty = Math.max(0, orderedQty - shippedQty);
    const remainingQty = computeLineShippableQty(orderedQty, job);
    const { canShipLine, shipBlockReason } = lineCanShip(item, job, remainingQty);
    lines.push({
      salesOrderItemId: item.id,
      itemTitle: item.itemTitle || "Item",
      catalogItemId: item.itemId,
      orderedQty,
      shippedQty,
      remainingQty,
      producedQty,
      orderRemainingQty,
      jobId: job?.id ?? null,
      jobNumber: job?.job_number ?? null,
      reserved: job ? jobFinishedGoodsReservedForShipment(job) : false,
      canShipLine,
      shipBlockReason,
    });
  }
  return lines;
}

/** 1-based line number on the sales order (ORDER BY sales_order_items.id), not shipment row index. */
export function resolveSalesOrderPoLineNumber(
  order: SalesOrder | null | undefined,
  salesOrderItemId: number | string
): number {
  const targetId = Number(salesOrderItemId);
  if (!Number.isFinite(targetId) || targetId <= 0) return 1;
  const items = order?.items?.length ? order.items : [];
  if (!items.length) return 1;
  const sorted = [...items].sort((a, b) => Number(a.id) - Number(b.id));
  const idx = sorted.findIndex((i) => Number(i.id) === targetId);
  return idx >= 0 ? idx + 1 : 1;
}

/** PO line numbers from sales_order_items.id order (same as SQL ROW_NUMBER() OVER (ORDER BY id)). */
export async function buildSalesOrderPoLineIndex(salesOrderId: number): Promise<Map<number, number>> {
  const rows = await AppDataSource.getRepository(SalesOrderItem).find({
    where: { salesOrder: { id: salesOrderId } },
    select: { id: true },
    order: { id: "ASC" },
  });
  const map = new Map<number, number>();
  rows.forEach((row, index) => map.set(Number(row.id), index + 1));
  return map;
}

function buildItemsSnapshot(
  order: SalesOrder,
  shippedLines: Array<{ item: SalesOrderItem; qty: number; jobNumber?: string | null }>
) {
  return shippedLines.map((row, idx) => ({
    itemNumber: idx + 1,
    productCode: row.item.itemTitle || "Item",
    description: row.item.itemSubtitle || "",
    poLine: resolveSalesOrderPoLineNumber(order, row.item.id!),
    batchRef: row.jobNumber || "N/A",
    quantity: row.qty,
    unit: "Pcs",
  }));
}

export async function syncSalesOrderShippedStatus(manager: EntityManager, order: SalesOrder): Promise<void> {
  let anyRemaining = false;
  let anyShipped = false;
  for (const item of order.items || []) {
    if (!item.id) continue;
    const job = await findMainJobForItem(manager, item.id);
    const orderedQty = Number(item.quantity || 0);
    const shippedQty = job ? Number(job.shipped_qty || 0) : 0;
    if (shippedQty > 0) anyShipped = true;
    if (shippedQty < orderedQty) anyRemaining = true;
  }
  if (!anyShipped) {
    order.shipped_status = "not_shipped";
  } else if (anyRemaining) {
    order.shipped_status = "partial";
  } else {
    order.shipped_status = "shipped";
  }
  await manager.save(order);
}

/** Keep SO workflow status aligned with shipment progress. */
export async function syncSalesOrderStatusFromShipping(
  manager: EntityManager,
  order: SalesOrder,
  audit?: {
    updatedBy?: string | null;
    updatedByUserId?: number | null;
    /** When true (SO PUT), return diffs for the caller's single history write — do not insert here. */
    deferHistoryLog?: boolean;
  }
): Promise<
  Array<{
    salesOrderItemId: number | null;
    itemTitle: string | null;
    changeType: "update";
    fieldName: string;
    oldValue: string | null;
    newValue: string | null;
  }>
> {
  const prevShip = order.shipped_status;
  const prevStatus = order.status;

  await syncSalesOrderShippedStatus(manager, order);
  const shipKey = normalizeShipStatus(order.shipped_status);
  const statusKey = String(order.status || "")
    .toLowerCase()
    .replace(/\s+/g, "_");
  if (statusKey !== "cancelled" && statusKey !== "canceled" && statusKey !== "draft") {
    if (order.is_blank_so) {
      // Blank SO has no customer shipments. If already completed from warehouse release, preserve Completed!
      if (statusKey === "completed") {
        await manager.save(order);
        return [];
      }
    } else if (shipKey === "shipped") {
      order.status = "Completed";
    } else if (
      statusKey === "completed" ||
      statusKey === "deliver" ||
      statusKey === "delivered" ||
      shipKey === "partial"
    ) {
      // Jobs may be done, but until every line is fully dispatched stay In Progress.
      order.status = "In Progress";
    }
  }
  await manager.save(order);

  const becameCompleted =
    String(order.status || "").toLowerCase() === "completed" &&
    String(prevStatus || "").toLowerCase() !== "completed";
  if (becameCompleted) {
    const { completeWonQuotationForSalesOrder } = await import("./quotationWonSalesOrderSync");
    await completeWonQuotationForSalesOrder(order.id, manager);
    const { dispatchSalesOrderFeedbackEmail } = await import(
      "../controllers/salesOrderEmailController"
    );
    dispatchSalesOrderFeedbackEmail(order.id).catch((err) =>
      console.error("[SalesOrderShipment] Feedback email error:", err)
    );
  }

  const historyDiffs: Array<{
    salesOrderItemId: number | null;
    itemTitle: string | null;
    changeType: "update";
    fieldName: string;
    oldValue: string | null;
    newValue: string | null;
  }> = [];

  if (String(prevShip || "") !== String(order.shipped_status || "")) {
    historyDiffs.push({
      salesOrderItemId: null,
      itemTitle: null,
      changeType: "update",
      fieldName: "shipped_status",
      oldValue: formatShipStatusForHistory(prevShip),
      newValue: formatShipStatusForHistory(order.shipped_status),
    });
  }
  const { normalizeSalesOrderStatusKey } = await import("./salesOrderItemEditHistoryService");
  if (normalizeSalesOrderStatusKey(prevStatus) !== normalizeSalesOrderStatusKey(order.status)) {
    historyDiffs.push({
      salesOrderItemId: null,
      itemTitle: null,
      changeType: "update",
      fieldName: "status",
      oldValue: prevStatus != null ? String(prevStatus) : null,
      newValue: order.status != null ? String(order.status) : null,
    });
  }

  // SO update passes deferHistoryLog so one version group is written by the controller.
  if (historyDiffs.length && audit && !audit.deferHistoryLog) {
    await logSalesOrderItemEditHistory(
      {
        salesOrderId: order.id,
        diffs: historyDiffs,
        updatedBy: audit.updatedBy ?? "System (dispatch)",
        updatedByUserId: audit.updatedByUserId ?? null,
      },
      manager
    );
  }
  return historyDiffs;
}

export type CreateShipmentParams = {
  salesOrderId: number;
  lines: ShipmentLineInput[];
  userId?: number | null;
  userName?: string | null;
  packageLength?: string | null;
  packageWidth?: string | null;
  packageHeight?: string | null;
  packageWeight?: string | null;
  boxDimensionsText?: string | null;
  notes?: string | null;
  shippingAddress?: string | null;
  /** Set on first shipment for this SO; reused for INV-base-1, -2, … */
  invoiceNumberBase?: string | null;
  createInvoice?: boolean;
  signature: ParsedShipmentSignature;
};

export type CreateShipmentInManagerResult = {
  despatchNote: DespatchNote;
  itemsSnapshot: unknown[];
  linkOrphanInvoiceId?: number | null;
  proposedInvoiceNumber?: string | null;
};

async function createSalesOrderShipmentInManager(
  manager: EntityManager,
  params: CreateShipmentParams
): Promise<CreateShipmentInManagerResult> {
  const { salesOrderId, lines } = params;
  const filtered = lines
    .map((l) => ({ salesOrderItemId: Number(l.salesOrderItemId), quantity: Number(l.quantity) }))
    .filter((l) => l.salesOrderItemId && l.quantity > 0);

  if (!filtered.length) {
    throw Object.assign(new Error("Select at least one line with a quantity to ship."), { status: 400 });
  }

  {
    const soRepo = manager.getRepository(SalesOrder);
    const order = await soRepo.findOne({
      where: { id: salesOrderId },
      relations: ["items", "customer"],
    });
    if (!order) throw Object.assign(new Error("Sales order not found"), { status: 404 });

    const actorName = await resolveActorName(params.userId ?? null, params.userName || "System User");
    const shippedRows: Array<{ item: SalesOrderItem; qty: number; jobNumber?: string | null }> = [];

    for (const row of filtered) {
      const item = order.items?.find((i) => i.id === row.salesOrderItemId);
      if (!item) {
        throw Object.assign(new Error(`Sales order line ${row.salesOrderItemId} not found.`), { status: 400 });
      }
      const job = await findMainJobForItem(manager, item.id!);
      const orderedQty = Number(item.quantity || 0);
      const already = Number(job?.shipped_qty || 0);
      const remaining = computeLineShippableQty(orderedQty, job);
      if (row.quantity > remaining) {
        throw Object.assign(
          new Error(
            `Cannot ship ${row.quantity} of "${item.itemTitle}" — only ${remaining} finished unit(s) available to ship (${already} already dispatched).`
          ),
          { status: 400 }
        );
      }
      const { canShipLine, shipBlockReason } = lineCanShip(item, job, remaining);
      if (!canShipLine || !job) {
        throw Object.assign(
          new Error(shipBlockReason || `Cannot ship "${item.itemTitle}" yet.`),
          { status: 400 }
        );
      }
      const shipped = await InventoryService.shipReservedForJob(manager, job, row.quantity);
      if (shipped <= 0) {
        throw Object.assign(
          new Error(`Nothing shipped for "${item.itemTitle}". Ensure finished goods are reserved in the warehouse.`),
          { status: 400 }
        );
      }
      shippedRows.push({
        item,
        qty: shipped,
        jobNumber: formatProductionJobRef({ id: job.id, jobNumber: job.job_number }),
      });
    }

    const dnRepo = manager.getRepository(DespatchNote);
    const existingDnCount = await dnRepo.count({ where: { salesOrderId } });
    const isFirstDespatchNote = existingDnCount === 0;
    const shipmentSeq = existingDnCount + 1;
    const fullyShippedAfter = await isSalesOrderFullyShipped(manager, order);
    const useShipmentSuffix = existingDnCount > 0 || !fullyShippedAfter;
    const despatchNumber = formatDespatchNumberForShipment(
      order.sales_order_number || `SO-${order.id}`,
      order.id,
      shipmentSeq,
      useShipmentSuffix
    );

    const soNumber = order.sales_order_number || `SO-${order.id}`;

    let linkOrphanInvoiceId: number | null = null;
    let proposedInvoiceNumber: string | null = null;

    const explicitBase = String(params.invoiceNumberBase || "").trim();
    const { Invoice } = await import("../entity/Invoice");
    const invRepo = manager.getRepository(Invoice);
    const existingInvoices = await invRepo.find({ where: { salesOrderId } });
    const orphanInvoices = listOrphanInvoicesOnSalesOrder(existingInvoices);
    const userDefinedInvoiceCount = countUserDefinedInvoicesForOrder(
      existingInvoices,
      soNumber,
      order.id
    );
    const needExplicitBase =
      (isFirstDespatchNote && orphanInvoices.length === 0) ||
      salesOrderNeedsInvoiceNumberBase(
        order.shipmentInvoiceNumberBase,
        userDefinedInvoiceCount,
        existingDnCount,
        orphanInvoices.length
      );

    if (needExplicitBase && !explicitBase && orphanInvoices.length === 0) {
      throw Object.assign(
        new Error(
          "Enter an invoice number before creating this dispatch note (at least 9 characters, e.g. INV-79911)."
        ),
        { status: 400, code: "INVOICE_NUMBER_REQUIRED" }
      );
    }

    if (explicitBase) {
      const { validateUserInvoiceNumberBase } = await import("../utils/invoiceNumberBaseValidation");
      const baseError = validateUserInvoiceNumberBase(explicitBase, {
        soNumber,
        orderId: order.id,
      });
      if (baseError) {
        throw Object.assign(new Error(baseError), {
          status: 400,
          code: "INVOICE_NUMBER_INVALID",
        });
      }
    }

    let storedBase = resolveStoredShipmentInvoiceBase(explicitBase);
    if (!storedBase && !needExplicitBase) {
      storedBase = resolveStoredShipmentInvoiceBase(order.shipmentInvoiceNumberBase);
    }

    if (!storedBase && needExplicitBase && orphanInvoices.length === 0) {
      throw Object.assign(
        new Error(
          "Enter an invoice number before creating this dispatch note (at least 9 characters, e.g. INV-79911)."
        ),
        { status: 400, code: "INVOICE_NUMBER_REQUIRED" }
      );
    }
    if (explicitBase && storedBase) {
      order.shipmentInvoiceNumberBase = storedBase;
      await manager.save(order);
    }

    if (params.createInvoice === true) {
      if (!storedBase && orphanInvoices.length === 0) {
        throw Object.assign(
          new Error(
            "Enter an invoice number before creating this dispatch note (at least 9 characters, e.g. INV-79911)."
          ),
          { status: 400, code: "INVOICE_NUMBER_REQUIRED" }
        );
      }

      if (storedBase) {
        const { formatInvoiceNumberFromSeriesBase } = await import("./invoice.service");
        proposedInvoiceNumber = formatInvoiceNumberFromSeriesBase(
          storedBase,
          shipmentSeq,
          useShipmentSuffix
        );
        if (isAutoInvoiceNumberForOrder(proposedInvoiceNumber, soNumber, order.id)) {
          throw Object.assign(
            new Error(
              "That invoice number is reserved for system use. Enter your own invoice ID (e.g. INV-79911)."
            ),
            { status: 400, code: "INVOICE_NUMBER_INVALID" }
          );
        }
        const clash = await invRepo.findOne({ where: { invoiceNumber: proposedInvoiceNumber } });
        if (clash) {
          const orphanOnSameOrder =
            Number(clash.salesOrderId) === Number(salesOrderId) && clash.despatchNoteId == null;
          if (orphanOnSameOrder) {
            linkOrphanInvoiceId = clash.id;
          } else if (!isAutoInvoiceNumberForOrder(clash.invoiceNumber, soNumber, order.id)) {
            throw Object.assign(
              new Error(
                `Invoice number "${proposedInvoiceNumber}" already exists. Please choose a unique invoice number before creating this dispatch note.`
              ),
              { status: 409, code: "INVOICE_NUMBER_TAKEN" }
            );
          }
        }
      } else if (orphanInvoices.length === 1) {
        linkOrphanInvoiceId = orphanInvoices[0].id;
        proposedInvoiceNumber = orphanInvoices[0].invoiceNumber || null;
      } else if (orphanInvoices.length > 1 && proposedInvoiceNumber) {
        const match = orphanInvoices.find((o) => o.invoiceNumber === proposedInvoiceNumber);
        if (match) linkOrphanInvoiceId = match.id;
      }
    }

    const despatchNote = dnRepo.create({
      salesOrderId,
      despatchNumber,
      shipmentSeq,
      customerName: order.customer?.customerName || order.customer_name || null,
      customerPo: order.customer_po || null,
      salesOrderNumber: order.sales_order_number || null,
      shippingAddress:
        params.shippingAddress ||
        order.customer_address ||
        order.customer?.shippingAddress ||
        order.customer?.billingAddress ||
        null,
      packageLength: params.packageLength || null,
      packageWidth: params.packageWidth || null,
      packageHeight: params.packageHeight || null,
      packageWeight: params.packageWeight || null,
      boxDimensionsText: params.boxDimensionsText || null,
      notes: params.notes || null,
      version: 1,
      revisionNo: "01",
      createdByUserId: params.userId ?? null,
      createdByName: actorName,
      updatedByUserId: params.userId ?? null,
      updatedByName: actorName,
      signatureKind: params.signature.kind,
      signaturePayload: params.signature.payload,
      signatureDisplayName: params.signature.displayName,
      signedByUserId: params.userId ?? null,
      signedAt: new Date(),
    });
    await dnRepo.save(despatchNote);

    const lineRepo = manager.getRepository(DespatchNoteLine);
    for (const row of shippedRows) {
      await lineRepo.save(
        lineRepo.create({
          despatchNoteId: despatchNote.id,
          salesOrderItemId: row.item.id!,
          quantityShipped: row.qty,
          unit: "Pcs",
        })
      );
    }

    const itemsSnapshot = buildItemsSnapshot(order, shippedRows);
    const historyRepo = manager.getRepository(DespatchNoteHistory);
    await historyRepo.save(
      historyRepo.create({
        despatchNoteId: despatchNote.id,
        salesOrderId: order.id,
        version: 1,
        revisionNo: despatchNote.revisionNo || "01",
        boxDimensionsText: despatchNote.boxDimensionsText,
        packageLength: despatchNote.packageLength,
        packageWidth: despatchNote.packageWidth,
        packageHeight: despatchNote.packageHeight,
        packageWeight: despatchNote.packageWeight,
        notes: despatchNote.notes,
        itemsSnapshot: JSON.stringify(itemsSnapshot),
        updatedByUserId: params.userId ?? null,
        updatedByName: actorName,
        summary: `Shipment ${shipmentSeq}: ${shippedRows.map((r) => `${r.qty}× ${r.item.itemTitle}`).join(", ")}`,
      })
    );

    await syncSalesOrderStatusFromShipping(manager, order, {
      updatedBy: actorName,
      updatedByUserId: params.userId ?? null,
    });

    await renumberDespatchNotesForOrder(
      manager,
      salesOrderId,
      order.sales_order_number || `SO-${order.id}`,
      order.id,
      order
    );
    const refreshedDn = await dnRepo.findOne({ where: { id: despatchNote.id } });
    if (refreshedDn) despatchNote.despatchNumber = refreshedDn.despatchNumber;

    return { despatchNote, itemsSnapshot, linkOrphanInvoiceId, proposedInvoiceNumber };
  }
}

export async function createSalesOrderShipment(
  params: CreateShipmentParams
): Promise<{
  despatchNote: DespatchNote;
  itemsSnapshot: unknown[];
  invoiceXeroWarning?: string;
}> {
  const result = await AppDataSource.manager.transaction((manager) =>
    createSalesOrderShipmentInManager(manager, params)
  );
  let invoiceXeroWarning: string | undefined;
  if (params.createInvoice === true) {
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const refreshedOrder = await soRepo.findOne({ where: { id: params.salesOrderId } });
    const hasInvoiceBase =
      Boolean(resolveStoredShipmentInvoiceBase(params.invoiceNumberBase)) ||
      Boolean(resolveStoredShipmentInvoiceBase(refreshedOrder?.shipmentInvoiceNumberBase));
    try {
      const {
        createInvoiceFromDespatchNote,
        findInvoiceForDespatchNote,
        linkOrphanInvoiceToDespatchNote,
        listInvoicesForSalesOrder,
      } = await import("./invoice.service");

      const pushInvoiceToXeroInBackground = (invoiceId: number) => {
        void (async () => {
          try {
            const { sendInvoiceToXero } = await import("./xeroInvoice.service");
            const xeroResult = await sendInvoiceToXero(invoiceId);
            if (!xeroResult.ok) {
              console.warn(
                "[Shipment] Xero draft invoice failed (background):",
                xeroResult.error || xeroResult.code
              );
            }
          } catch (xeroErr: any) {
            console.warn("[Shipment] Xero push exception (background):", xeroErr?.message || xeroErr);
          }
        })();
      };

      let linked = await findInvoiceForDespatchNote(result.despatchNote.id);
      if (!linked && result.linkOrphanInvoiceId) {
        linked = await linkOrphanInvoiceToDespatchNote(
          result.linkOrphanInvoiceId,
          result.despatchNote.id
        );
      }
      if (!linked) {
        const orphans = listOrphanInvoicesOnSalesOrder(
          await listInvoicesForSalesOrder(params.salesOrderId)
        );
        if (orphans.length > 0) {
          const pick =
            (result.proposedInvoiceNumber
              ? orphans.find((o) => o.invoiceNumber === result.proposedInvoiceNumber)
              : null) || orphans[0];
          linked = await linkOrphanInvoiceToDespatchNote(pick.id, result.despatchNote.id);
        }
      }
      if (!linked && hasInvoiceBase) {
        const invResult = await createInvoiceFromDespatchNote(result.despatchNote.id);
        if (!invResult.ok || !invResult.invoice) {
          invoiceXeroWarning = invResult.error || "Auto-invoice failed";
          console.warn("[Shipment] Auto-invoice failed:", invoiceXeroWarning);
        } else if (!invResult.invoice.xeroInvoiceId) {
          pushInvoiceToXeroInBackground(invResult.invoice.id);
        }
      } else if (linked && !linked.xeroInvoiceId) {
        pushInvoiceToXeroInBackground(linked.id);
      }
    } catch (invErr: any) {
      invoiceXeroWarning = invErr?.message || "Auto-invoice failed";
      console.warn("[Shipment] Auto-invoice failed:", invoiceXeroWarning);
    }
    try {
      const { syncSalesOrderPaymentStatus } = await import("./salesOrderPaymentStatus.service");
      await syncSalesOrderPaymentStatus(params.salesOrderId);
    } catch {
      /* ignore */
    }
  }

  try {
    const { findInvoiceForDespatchNote } = await import("./invoice.service");
    const invoice = await findInvoiceForDespatchNote(result.despatchNote.id);
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id: params.salesOrderId } });
    const { notifySalesOrderShipmentInvoiced } = await import("./salesOrderShipmentNotificationService");
    await notifySalesOrderShipmentInvoiced({
      salesOrderId: params.salesOrderId,
      salesOrderNumber: order?.sales_order_number || `SO-${params.salesOrderId}`,
      despatchNoteId: result.despatchNote.id,
      despatchNumber: result.despatchNote.despatchNumber,
      invoiceId: invoice?.id ?? null,
      invoiceNumber: invoice?.invoiceNumber ?? null,
      actorId: params.userId ?? null,
    });
  } catch (notifyErr) {
    console.warn("[Shipment] In-app notification failed:", notifyErr);
  }

  return { ...result, invoiceXeroWarning };
}

export async function executeFullRemainingShipment(
  manager: EntityManager,
  orderId: number,
  userId?: number | null
): Promise<DespatchNote | null> {
  const order = await manager.getRepository(SalesOrder).findOne({
    where: { id: orderId },
    relations: ["items"],
  });
  if (!order?.items) return null;

  const toShip: ShipmentLineInput[] = [];
  for (const item of order.items) {
    if (!item.id) continue;
    const job = await findMainJobForItem(manager, item.id);
    const orderedQty = Number(item.quantity || 0);
    const shippedQty = job ? Number(job.shipped_qty || 0) : 0;
    const remaining = computeLineShippableQty(orderedQty, job);
    if (remaining > 0) {
      toShip.push({ salesOrderItemId: item.id, quantity: remaining });
    }
  }
  if (!toShip.length) return null;

  const { despatchNote } = await createSalesOrderShipmentInManager(manager, {
    salesOrderId: orderId,
    lines: toShip,
    userId,
    signature: {
      kind: "typed",
      payload: "System",
      displayName: "System",
    },
  });
  return despatchNote;
}

function orderMarkedFullyShipped(order: Pick<SalesOrder, "shipped_status">): boolean {
  const s = normalizeShipStatus(order.shipped_status);
  return s === "shipped" || s === "fully_shipped" || s.includes("fully");
}

function legacyBackfillQtyForLine(
  item: SalesOrderItem,
  job: SalesOrderItemJob | null,
  orderFullyShipped: boolean
): number {
  const orderedQty = Number(item.quantity || 0);
  const shippedOnJob = job ? Number(job.shipped_qty || 0) : 0;
  if (shippedOnJob > 0) return Math.min(shippedOnJob, orderedQty);
  if (orderFullyShipped && orderedQty > 0) return orderedQty;
  return 0;
}

export async function getLegacyDespatchBackfillEligibility(salesOrderId: number): Promise<{
  eligible: boolean;
  reason?: string;
}> {
  const dnCount = await AppDataSource.getRepository(DespatchNote).count({ where: { salesOrderId } });
  if (dnCount > 0) return { eligible: false, reason: "DISPATCH_EXISTS" };

  const { listInvoicesForSalesOrder } = await import("./invoice.service");
  const invoices = await listInvoicesForSalesOrder(salesOrderId);
  const orphanInvoices = listOrphanInvoicesOnSalesOrder(invoices);
  if (!orphanInvoices.length) return { eligible: false, reason: "NO_ORPHAN_INVOICE" };

  const lines = await getShippableLinesForOrder(salesOrderId);
  const hasRemaining = lines.some((l) => l.remainingQty > 0);
  if (hasRemaining) return { eligible: false, reason: "HAS_REMAINING_QTY" };

  const order = await AppDataSource.getRepository(SalesOrder).findOne({
    where: { id: salesOrderId },
    relations: ["items", "customer"],
  });
  if (!order?.items?.length) return { eligible: false, reason: "NO_LINES" };

  const fullyShipped = orderMarkedFullyShipped(order);
  let totalBackfillQty = 0;
  for (const item of order.items) {
    if (!item.id) continue;
    const job = await findMainJobForItem(AppDataSource.manager, item.id);
    totalBackfillQty += legacyBackfillQtyForLine(item, job, fullyShipped);
  }
  if (totalBackfillQty <= 0) return { eligible: false, reason: "NO_SHIPPED_QUANTITY" };

  return { eligible: true };
}

async function backfillLegacyDespatchNoteInManager(
  manager: EntityManager,
  params: { salesOrderId: number; userId?: number | null; userName?: string | null }
): Promise<CreateShipmentInManagerResult> {
  const { salesOrderId } = params;
  const soRepo = manager.getRepository(SalesOrder);
  const order = await soRepo.findOne({
    where: { id: salesOrderId },
    relations: ["items", "customer"],
  });
  if (!order) throw Object.assign(new Error("Sales order not found"), { status: 404 });

  const fullyShipped = orderMarkedFullyShipped(order);
  const shippedRows: Array<{ item: SalesOrderItem; qty: number; jobNumber?: string | null }> = [];

  for (const item of order.items || []) {
    if (!item.id) continue;
    const job = await findMainJobForItem(manager, item.id);
    const qty = legacyBackfillQtyForLine(item, job, fullyShipped);
    if (qty <= 0) continue;
    shippedRows.push({
      item,
      qty,
      jobNumber: job
        ? formatProductionJobRef({ id: job.id, jobNumber: job.job_number })
        : null,
    });
  }

  if (!shippedRows.length) {
    throw Object.assign(
      new Error("No shipped quantities found to record on a dispatch note."),
      { status: 400, code: "NO_SHIPPED_QUANTITY" }
    );
  }

  const actorName = await resolveActorName(params.userId ?? null, params.userName || "System User");
  const dnRepo = manager.getRepository(DespatchNote);
  const existingDnCount = await dnRepo.count({ where: { salesOrderId } });
  if (existingDnCount > 0) {
    throw Object.assign(new Error("This sales order already has dispatch note(s)."), {
      status: 409,
      code: "DISPATCH_EXISTS",
    });
  }

  const shipmentSeq = 1;
  const useShipmentSuffix = await resolveOrderUsesShipmentDocumentSuffix(manager, salesOrderId, order);
  const despatchNumber = formatDespatchNumberForShipment(
    order.sales_order_number || `SO-${order.id}`,
    order.id,
    shipmentSeq,
    useShipmentSuffix
  );

  const { Invoice } = await import("../entity/Invoice");
  const invRepo = manager.getRepository(Invoice);
  const existingInvoices = await invRepo.find({ where: { salesOrderId } });
  const orphanInvoices = listOrphanInvoicesOnSalesOrder(existingInvoices);
  const linkOrphanInvoiceId = orphanInvoices[0]?.id ?? null;
  const proposedInvoiceNumber = orphanInvoices[0]?.invoiceNumber ?? null;

  const despatchNote = dnRepo.create({
    salesOrderId,
    despatchNumber,
    shipmentSeq,
    customerName: order.customer?.customerName || order.customer_name || null,
    customerPo: order.customer_po || null,
    salesOrderNumber: order.sales_order_number || null,
    shippingAddress:
      order.customer_address ||
      order.customer?.shippingAddress ||
      order.customer?.billingAddress ||
      null,
    version: 1,
    revisionNo: "01",
    createdByUserId: params.userId ?? null,
    createdByName: actorName,
    updatedByUserId: params.userId ?? null,
    updatedByName: actorName,
    notes: "Backfilled from shipped history (legacy invoice without dispatch note).",
  });
  await dnRepo.save(despatchNote);

  const lineRepo = manager.getRepository(DespatchNoteLine);
  for (const row of shippedRows) {
    await lineRepo.save(
      lineRepo.create({
        despatchNoteId: despatchNote.id,
        salesOrderItemId: row.item.id!,
        quantityShipped: row.qty,
        unit: "Pcs",
      })
    );
  }

  const itemsSnapshot = buildItemsSnapshot(order, shippedRows);
  const historyRepo = manager.getRepository(DespatchNoteHistory);
  await historyRepo.save(
    historyRepo.create({
      despatchNoteId: despatchNote.id,
      salesOrderId: order.id,
      version: 1,
      revisionNo: despatchNote.revisionNo || "01",
      itemsSnapshot: JSON.stringify(itemsSnapshot),
      updatedByUserId: params.userId ?? null,
      updatedByName: actorName,
      summary: `Legacy backfill: ${shippedRows.map((r) => `${r.qty}× ${r.item.itemTitle}`).join(", ")}`,
    })
  );

  await renumberDespatchNotesForOrder(
    manager,
    salesOrderId,
    order.sales_order_number || `SO-${order.id}`,
    order.id,
    order
  );
  const refreshedDn = await dnRepo.findOne({ where: { id: despatchNote.id } });
  if (refreshedDn) despatchNote.despatchNumber = refreshedDn.despatchNumber;

  return { despatchNote, itemsSnapshot, linkOrphanInvoiceId, proposedInvoiceNumber };
}

export async function backfillLegacyDespatchNoteForSalesOrder(params: {
  salesOrderId: number;
  userId?: number | null;
  userName?: string | null;
}): Promise<{ despatchNote: DespatchNote; linkedInvoiceIds: number[] }> {
  const eligibility = await getLegacyDespatchBackfillEligibility(params.salesOrderId);
  if (!eligibility.eligible) {
    const messages: Record<string, string> = {
      DISPATCH_EXISTS: "This order already has a dispatch note.",
      NO_ORPHAN_INVOICE: "Link an invoice to this sales order first, or use the normal dispatch flow.",
      HAS_REMAINING_QTY:
        "Quantity is still available to ship. Use Create dispatch note instead of backfill.",
      NO_LINES: "This sales order has no lines to dispatch.",
      NO_SHIPPED_QUANTITY: "No shipped quantities were found for this order.",
    };
    throw Object.assign(
      new Error(messages[eligibility.reason || ""] || "Cannot backfill dispatch note for this order."),
      { status: 400, code: eligibility.reason || "NOT_ELIGIBLE" }
    );
  }

  const result = await AppDataSource.manager.transaction((manager) =>
    backfillLegacyDespatchNoteInManager(manager, params)
  );

  const { listInvoicesForSalesOrder, linkOrphanInvoiceToDespatchNote } = await import(
    "./invoice.service"
  );
  const invoices = await listInvoicesForSalesOrder(params.salesOrderId);
  const orphans = listOrphanInvoicesOnSalesOrder(invoices);
  const linkedInvoiceIds: number[] = [];
  for (const inv of orphans) {
    const linked = await linkOrphanInvoiceToDespatchNote(inv.id, result.despatchNote.id);
    linkedInvoiceIds.push(linked.id);
  }

  try {
    const { syncSalesOrderPaymentStatus } = await import("./salesOrderPaymentStatus.service");
    await syncSalesOrderPaymentStatus(params.salesOrderId);
  } catch {
    /* ignore */
  }

  return { despatchNote: result.despatchNote, linkedInvoiceIds };
}

export async function listDespatchNotesForOrder(salesOrderId: number) {
  const dnRepo = AppDataSource.getRepository(DespatchNote);
  return dnRepo.find({
    where: { salesOrderId },
    order: { shipmentSeq: "ASC", createdAt: "ASC" },
  });
}

/** Map despatch note id → sales order item ids included on that shipment. */
export async function listDespatchNoteLineItemIdsByNote(
  salesOrderId: number
): Promise<Record<number, number[]>> {
  const notes = await listDespatchNotesForOrder(salesOrderId);
  if (!notes.length) return {};
  const noteIds = notes.map((n) => n.id);
  const lineRepo = AppDataSource.getRepository(DespatchNoteLine);
  const rows = await lineRepo.find({
    where: { despatchNoteId: In(noteIds) },
    order: { id: "ASC" },
  });
  const out: Record<number, number[]> = {};
  for (const row of rows) {
    const list = out[row.despatchNoteId] || [];
    list.push(row.salesOrderItemId);
    out[row.despatchNoteId] = list;
  }
  return out;
}

export async function getDespatchNoteItemsSnapshot(despatchNoteId: number): Promise<unknown[]> {
  const lineRepo = AppDataSource.getRepository(DespatchNoteLine);
  const dnRepo = AppDataSource.getRepository(DespatchNote);
  const lines = await lineRepo.find({
    where: { despatchNoteId },
    relations: ["salesOrderItem"],
    order: { id: "ASC" },
  });
  if (!lines.length) return [];

  const dn = await dnRepo.findOne({ where: { id: despatchNoteId } });
  if (!dn) return [];

  const soRepo = AppDataSource.getRepository(SalesOrder);
  const order = await soRepo.findOne({
    where: { id: dn.salesOrderId },
    relations: ["items"],
  });

  let itemsForPoLine = order?.items;
  if (!itemsForPoLine?.length) {
    itemsForPoLine = await AppDataSource.getRepository(SalesOrderItem).find({
      where: { salesOrder: { id: dn.salesOrderId } },
      order: { id: "ASC" },
    });
  }
  const orderForPoLine: SalesOrder | null =
    order != null
      ? { ...order, items: itemsForPoLine?.length ? itemsForPoLine : order.items }
      : itemsForPoLine?.length
        ? ({ id: dn.salesOrderId, items: itemsForPoLine } as SalesOrder)
        : null;

  const itemIds = [...new Set(lines.map((l) => l.salesOrderItemId).filter(Boolean))];
  const jobs =
    itemIds.length > 0
      ? await AppDataSource.getRepository(SalesOrderItemJob)
          .createQueryBuilder("j")
          .leftJoinAndSelect("j.item", "item")
          .where("j.sales_order_item_id IN (:...itemIds)", { itemIds })
          .orderBy("j.id", "DESC")
          .getMany()
      : [];

  const jobsByItem = new Map<number, SalesOrderItemJob[]>();
  for (const j of jobs) {
    const iid = Number(j.item?.id || 0);
    if (!iid) continue;
    const list = jobsByItem.get(iid) || [];
    list.push(j);
    jobsByItem.set(iid, list);
  }

  const poLineIndex = await buildSalesOrderPoLineIndex(dn.salesOrderId);

  return lines.map((line, idx) => {
    const it = line.salesOrderItem;
    const jobNumber = pickMainJobNumber(jobsByItem.get(line.salesOrderItemId) || []);
    const soiId = Number(line.salesOrderItemId);
    return {
      itemNumber: idx + 1,
      productCode: it?.itemTitle || "Item",
      description: it?.itemSubtitle || "",
      poLine:
        poLineIndex.get(soiId) ??
        resolveSalesOrderPoLineNumber(orderForPoLine, line.salesOrderItemId),
      // Batch Ref on DN PDF / UI = that sales-order line's job number
      batchRef: jobNumber || "N/A",
      quantity: Number(line.quantityShipped),
      unit: line.unit || "Pcs",
    };
  });
}

export async function resolveDespatchNoteForOrder(salesOrderId: number, despatchNoteId?: number | null) {
  const dnRepo = AppDataSource.getRepository(DespatchNote);
  if (despatchNoteId) {
    const row = await dnRepo.findOne({ where: { id: despatchNoteId, salesOrderId } });
    if (!row) throw Object.assign(new Error("Dispatch note not found for this sales order."), { status: 404 });
    return row;
  }
  const all = await listDespatchNotesForOrder(salesOrderId);
  return all[all.length - 1] || null;
}
