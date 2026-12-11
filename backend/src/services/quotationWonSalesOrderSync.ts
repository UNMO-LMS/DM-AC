import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Quotation } from "../entity/Quotation";
import { QuotationItem } from "../entity/QuotationItem";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { transferQuotationItemsToSalesOrder } from "./transferQuotationItemsToSalesOrder";
import {
  qoSoTrace,
  summarizeQuoteLines,
  summarizeSoLines,
} from "../utils/quotationSalesOrderTrace";

export type QuotationWonSyncResult =
  | { action: "noop"; message?: string }
  | {
      action: "appended";
      salesOrderId: number;
      salesOrderNumber: string | null;
      addedCount: number;
      message: string;
    }
  | {
      action: "prompt_new_so";
      salesOrderId: number | null;
      salesOrderNumber: string | null;
      pendingItemCount: number;
      pendingItemTitles: string[];
      message: string;
    }
  | {
      action: "keep_partial_prompt_new_so";
      salesOrderId: number | null;
      salesOrderNumber: string | null;
      pendingItemCount: number;
      pendingItemTitles: string[];
      message: string;
    };

function normalizeSoStatus(status: string | null | undefined): string {
  return String(status || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function normalizeTitle(value: unknown): string {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function isActiveSalesOrder(order: SalesOrder): boolean {
  const status = normalizeSoStatus(order.status);
  const shipped = String(order.shipped_status || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (status === "completed" || status === "cancelled" || status === "canceled") return false;
  if (shipped === "shipped") return false;
  return true;
}

async function healQuotationSalesOrderLink(quotationId: number, salesOrderId: number): Promise<void> {
  try {
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const so = await soRepo.findOne({ where: { id: salesOrderId }, select: ["id", "quotation_id"] });
    if (!so) return;
    // Never steal an SO that already belongs to a different quotation (common when many
    // quotes share catalog titles like "Battery" — title-based matching used to reassign).
    if (so.quotation_id != null && Number(so.quotation_id) !== Number(quotationId)) {
      return;
    }
    await AppDataSource.getRepository(Quotation).update(
      { id: quotationId },
      { sales_order_id: salesOrderId }
    );
    if (so.quotation_id == null) {
      await soRepo.update({ id: salesOrderId }, { quotation_id: quotationId });
    }
  } catch {
    /* ignore heal failures */
  }
}

/**
 * Discover SOs for this quotation via:
 * - quotation.sales_order_id
 * - sales_orders.quotation_id
 * - sales_order_items.quotation_item_id
 * - same customer + overlapping line titles (heal broken links from form creates)
 */
async function findLinkedSalesOrders(
  quotation: Quotation,
  quoteItems: QuotationItem[]
): Promise<SalesOrder[]> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const map = new Map<number, SalesOrder>();

  const addOrder = async (id: number | null | undefined) => {
    const n = id != null ? Number(id) : NaN;
    if (!Number.isFinite(n) || n <= 0 || map.has(n)) return;
    const found = await soRepo.findOne({ where: { id: n }, relations: ["items", "customer"] });
    if (found) map.set(found.id, found);
  };

  if (quotation.sales_order_id) await addOrder(quotation.sales_order_id);

  const byQuoteId = await soRepo.find({
    where: { quotation_id: quotation.id },
    relations: ["items", "customer"],
    order: { id: "DESC" },
  });
  for (const so of byQuoteId) map.set(so.id, so);

  const qiIds = quoteItems.map((qi) => Number(qi.id)).filter((n) => Number.isFinite(n) && n > 0);
  if (qiIds.length > 0) {
    try {
      const rows: Array<{ sales_order_id: number }> = await AppDataSource.query(
        `SELECT DISTINCT sales_order_id
         FROM sales_order_items
         WHERE quotation_item_id IN (?)`,
        [qiIds]
      );
      for (const row of rows || []) await addOrder(row.sales_order_id);
    } catch {
      /* ignore */
    }
  }

  // Fallback: only unlinked active SOs that already carry this quote's quotation_item_ids
  // (never match by catalog title alone — that stole SOs across quotes sharing "Battery" etc.).
  if (map.size === 0 && qiIds.length > 0) {
    try {
      const rows: Array<{ sales_order_id: number }> = await AppDataSource.query(
        `SELECT DISTINCT soi.sales_order_id AS sales_order_id
         FROM sales_order_items soi
         INNER JOIN sales_orders so ON so.id = soi.sales_order_id
         WHERE soi.quotation_item_id IN (?)
           AND (so.quotation_id IS NULL OR so.quotation_id = ?)`,
        [qiIds, quotation.id]
      );
      for (const row of rows || []) await addOrder(row.sales_order_id);
    } catch {
      /* ignore */
    }
  }

  // Heal primary pointers when we found something that is safe to claim.
  if (map.size > 0 && !quotation.sales_order_id) {
    const preferred =
      [...map.values()].find(isActiveSalesOrder) || [...map.values()][0];
    if (preferred) await healQuotationSalesOrderLink(quotation.id, preferred.id);
  }

  return [...map.values()].sort((a, b) => Number(b.id) - Number(a.id));
}

function quotationItemAlreadyOnSalesOrder(
  qi: QuotationItem,
  order: SalesOrder,
  linkedQiIds: Set<number>
): boolean {
  const qiId = Number(qi.id);
  if (Number.isFinite(qiId) && linkedQiIds.has(qiId)) return true;

  const catalogId =
    (qi as any).itemId != null
      ? Number((qi as any).itemId)
      : (qi as any).item_id != null
        ? Number((qi as any).item_id)
        : null;
  const title = normalizeTitle((qi as any).item_title || (qi as any).itemTitle);

  return (order.items || []).some((soi) => {
    if (soi.quotation_item_id != null) {
      return Number(soi.quotation_item_id) === qiId;
    }
    if (catalogId && soi.itemId != null && Number(soi.itemId) === catalogId) return true;
    if (title && normalizeTitle(soi.itemTitle) === title) return true;
    return false;
  });
}

async function getGlobalLinkedQuotationItemIds(qiIds: number[]): Promise<Set<number>> {
  const linked = new Set<number>();
  if (!qiIds.length) return linked;
  try {
    const linkedRows: Array<{ quotation_item_id: number }> = await AppDataSource.query(
      `SELECT DISTINCT quotation_item_id FROM sales_order_items WHERE quotation_item_id IN (?)`,
      [qiIds]
    );
    for (const row of linkedRows || []) {
      const n = Number(row.quotation_item_id);
      if (Number.isFinite(n)) linked.add(n);
    }
  } catch {
    /* ignore */
  }
  return linked;
}

function isAdditionalCostLine(qi: QuotationItem): boolean {
  return String((qi as { item_subtitle?: string | null }).item_subtitle || "") === "__ADDITIONAL_COST__";
}

/**
 * Lines that should be on a sales order but are not yet.
 * When quotation status is Won, every product line is eligible (header may save before item isWon flags).
 */
async function getPendingQuotationItems(
  quoteItems: QuotationItem[],
  linkedOrders: SalesOrder[],
  quotationStatus?: string | null
): Promise<Array<{ id: number; title: string }>> {
  const status = String(quotationStatus || "")
    .toLowerCase()
    .trim();
  const transferable =
    status === "won"
      ? quoteItems.filter((qi) => !isAdditionalCostLine(qi))
      : quoteItems.filter((qi) => !isAdditionalCostLine(qi) && (qi as { isWon?: boolean }).isWon !== false);
  const qiIds = transferable.map((qi) => Number(qi.id)).filter((n) => Number.isFinite(n));
  const linkedQiIds = await getGlobalLinkedQuotationItemIds(qiIds);

  const activeOrders = linkedOrders.filter(isActiveSalesOrder);
  const completedOrders = linkedOrders.filter((o) => !isActiveSalesOrder(o));
  const ordersForCoverage = activeOrders.length > 0 ? activeOrders : completedOrders;

  return transferable
    .filter((qi) => {
      if (ordersForCoverage.some((so) => quotationItemAlreadyOnSalesOrder(qi, so, linkedQiIds))) {
        return false;
      }
      return true;
    })
    .map((qi) => ({
      id: Number(qi.id),
      title: String((qi as any).item_title || (qi as any).itemTitle || `Item #${qi.id}`),
    }));
}

/** Heal missing quotation_item_id on SO lines that match quote lines by catalog/title. */
async function healSalesOrderItemLinks(
  quoteItems: QuotationItem[],
  order: SalesOrder
): Promise<void> {
  const itemRepo = AppDataSource.getRepository(SalesOrderItem);
  let changed = false;
  for (const qi of quoteItems) {
    const qiId = Number(qi.id);
    if (!Number.isFinite(qiId)) continue;
    const already = (order.items || []).some(
      (soi) => soi.quotation_item_id != null && Number(soi.quotation_item_id) === qiId
    );
    if (already) continue;

    const catalogId =
      (qi as any).itemId != null
        ? Number((qi as any).itemId)
        : (qi as any).item_id != null
          ? Number((qi as any).item_id)
          : null;
    const title = normalizeTitle((qi as any).item_title || (qi as any).itemTitle);
    const match = (order.items || []).find((soi) => {
      if (soi.quotation_item_id != null) return false;
      if (catalogId && soi.itemId != null && Number(soi.itemId) === catalogId) return true;
      return Boolean(title) && normalizeTitle(soi.itemTitle) === title;
    });
    if (match) {
      match.quotation_item_id = qiId;
      await itemRepo.save(match);
      changed = true;
    }
  }
  if (changed) {
    order.items = await itemRepo.find({ where: { salesOrder: { id: order.id } } });
  }
}

/**
 * After Partially Won → Won:
 * - if an active SO exists, mark all won and append remaining lines
 * - if only a Completed/shipped SO exists with leftovers, KEEP Partially Won and prompt for a new SO
 * - if no SO yet, mark all won and prompt to create
 */
export async function applyQuotationWonSalesOrderSync(
  quotationId: number
): Promise<QuotationWonSyncResult> {
  const quoteRepo = AppDataSource.getRepository(Quotation);
  const itemRepo = AppDataSource.getRepository(QuotationItem);

  const quotation = await quoteRepo.findOne({
    where: { id: quotationId },
    relations: ["items", "customer"],
  });
  if (!quotation) {
    return { action: "noop", message: "Quotation not found" };
  }

  const items = await itemRepo.find({ where: { quotation: { id: quotationId } as any } });
  const linkedOrders = await findLinkedSalesOrders(quotation, items);
  const activeOrder = linkedOrders.find(isActiveSalesOrder) || null;
  const completedOrShipped = linkedOrders.find((o) => !isActiveSalesOrder(o)) || null;

  qoSoTrace("won-sync:start", {
    quotationId,
    quoteStatus: String(quotation.status || ""),
    quoteSalesOrderId: quotation.sales_order_id ?? null,
    quoteLines: summarizeQuoteLines(items as any),
    linkedSoIds: linkedOrders.map((o) => o.id),
    linkedSos: linkedOrders.map((o) => ({
      id: o.id,
      number: o.sales_order_number || null,
      status: o.status,
      quotation_id: o.quotation_id,
      lines: summarizeSoLines(o.items as any),
    })),
    activeOrderId: activeOrder?.id ?? null,
    completedOrderId: completedOrShipped?.id ?? null,
  });

  if (activeOrder) {
    await healSalesOrderItemLinks(items, activeOrder);
  }

  const quoteStatus = String(quotation.status || "").toLowerCase().trim();

  // Pending = not yet on a linked SO (use current isWon + coverage). For completed-SO gate we
  // treat any line not already on that SO as remaining work.
  const pendingBeforeMarkWon = await getPendingQuotationItems(items, linkedOrders, quoteStatus);

  const hasUnwonLine = items.some((qi) => {
    if (isAdditionalCostLine(qi)) return false;
    return (qi as { isWon?: boolean }).isWon === false;
  });

  // Completed/shipped SO still has unwon lines → do NOT flip to Won; keep Partially Won.
  // If every line is already won, the quotation status stays Won.
  if (!activeOrder && completedOrShipped && pendingBeforeMarkWon.length > 0 && hasUnwonLine) {
    qoSoTrace("won-sync:keep_partial_prompt_new_so", {
      quotationId,
      completedOrderId: completedOrShipped.id,
      pending: pendingBeforeMarkWon,
    });
    return {
      action: "keep_partial_prompt_new_so",
      salesOrderId: completedOrShipped.id,
      salesOrderNumber: completedOrShipped.sales_order_number || null,
      pendingItemCount: pendingBeforeMarkWon.length,
      pendingItemTitles: pendingBeforeMarkWon.map((p) => p.title),
      message:
        "The existing Sales Order is completed and locked. Keep this quotation as Partially Won and create a new Sales Order for the remaining item(s).",
    };
  }

  // If status is already Won but some DB lines still have isWon=false (header saved first), mark them won.
  if (quoteStatus === "won" && hasUnwonLine) {
    const toMark = items.filter((qi) => !isAdditionalCostLine(qi) && (qi as { isWon?: boolean }).isWon === false);
    for (const qi of toMark) {
      (qi as { isWon?: boolean }).isWon = true;
    }
    if (toMark.length) await itemRepo.save(toMark);
  }

  const pending = await getPendingQuotationItems(items, linkedOrders, quoteStatus);
  qoSoTrace("won-sync:pending", {
    quotationId,
    quoteStatus,
    pending,
    pendingCount: pending.length,
  });
  if (pending.length === 0) {
    qoSoTrace("won-sync:noop", { quotationId, reason: "no_pending_items" });
    return {
      action: "noop",
      message: "No remaining quotation items to transfer.",
    };
  }

  if (activeOrder) {
    const transferResult = await AppDataSource.manager.transaction(async (manager) => {
      const managedOrder = await manager.getRepository(SalesOrder).findOne({
        where: { id: activeOrder.id },
        relations: ["items"],
      });
      const managedQuote = await manager.getRepository(Quotation).findOne({
        where: { id: quotationId },
        relations: ["items"],
      });
      if (!managedOrder || !managedQuote) {
        throw new Error("Sales order or quotation not found during sync");
      }
      // Status already Won — transfer must include every product line id we listed as pending.
      if (quoteStatus === "won") {
        for (const qi of managedQuote.items || []) {
          if (!isAdditionalCostLine(qi)) (qi as { isWon?: boolean }).isWon = true;
        }
      }
      // merge=false: append new lines only. Never qty-merge into an existing Partially Won line.
      return transferQuotationItemsToSalesOrder(
        manager,
        managedOrder,
        managedQuote,
        pending.map((p) => p.id),
        false
      );
    });

    if (transferResult.addedItems.length === 0) {
      qoSoTrace("won-sync:noop", {
        quotationId,
        reason: "transfer_added_zero",
        activeOrderId: activeOrder.id,
        skippedAlreadyLinked: transferResult.skippedAlreadyLinked,
      });
      return { action: "noop", message: "No new items were added to the sales order." };
    }

    await healQuotationSalesOrderLink(quotationId, activeOrder.id);

    qoSoTrace("won-sync:appended", {
      quotationId,
      salesOrderId: activeOrder.id,
      addedCount: transferResult.addedItems.length,
      addedSoiIds: transferResult.addedItems.map((it) => it.id),
    });

    return {
      action: "appended",
      salesOrderId: activeOrder.id,
      salesOrderNumber: activeOrder.sales_order_number || null,
      addedCount: transferResult.addedItems.length,
      message: `Added ${transferResult.addedItems.length} remaining item(s) to Sales Order ${activeOrder.sales_order_number || activeOrder.id}.`,
    };
  }

  // Active SO already linked on the quotation row but not discovered above — never prompt a duplicate.
  if (quotation.sales_order_id) {
    const linkedById = await AppDataSource.getRepository(SalesOrder).findOne({
      where: { id: Number(quotation.sales_order_id) },
      relations: ["items"],
    });
    if (linkedById && isActiveSalesOrder(linkedById)) {
      const transferResult = await AppDataSource.manager.transaction(async (manager) => {
        const managedOrder = await manager.getRepository(SalesOrder).findOne({
          where: { id: linkedById.id },
          relations: ["items"],
        });
        const managedQuote = await manager.getRepository(Quotation).findOne({
          where: { id: quotationId },
          relations: ["items"],
        });
        if (!managedOrder || !managedQuote) {
          throw new Error("Sales order or quotation not found during sync");
        }
        if (quoteStatus === "won") {
          for (const qi of managedQuote.items || []) {
            if (!isAdditionalCostLine(qi)) (qi as { isWon?: boolean }).isWon = true;
          }
        }
        return transferQuotationItemsToSalesOrder(
          manager,
          managedOrder,
          managedQuote,
          pending.map((p) => p.id),
          false
        );
      });
      if (transferResult.addedItems.length > 0) {
        await healQuotationSalesOrderLink(quotationId, linkedById.id);
        return {
          action: "appended",
          salesOrderId: linkedById.id,
          salesOrderNumber: linkedById.sales_order_number || null,
          addedCount: transferResult.addedItems.length,
          message: `Added ${transferResult.addedItems.length} remaining item(s) to Sales Order ${linkedById.sales_order_number || linkedById.id}.`,
        };
      }
      return { action: "noop", message: "No new items were added to the sales order." };
    }
  }

  qoSoTrace("won-sync:prompt_new_so", {
    quotationId,
    pending,
    pendingCount: pending.length,
  });

  return {
    action: "prompt_new_so",
    salesOrderId: null,
    salesOrderNumber: null,
    pendingItemCount: pending.length,
    pendingItemTitles: pending.map((p) => p.title),
    message: "Create a Sales Order for the won quotation item(s).",
  };
}

/**
 * A Won quotation cannot be edited. When every linked sales order is finished,
 * move it to Completed. Partially Won stays open so remaining lines can still be won.
 */
export async function completeWonQuotationForSalesOrder(
  salesOrderId: number,
  manager: EntityManager = AppDataSource.manager
): Promise<boolean> {
  const soRepo = manager.getRepository(SalesOrder);
  const quoteRepo = manager.getRepository(Quotation);
  const order = await soRepo.findOne({ where: { id: salesOrderId } });
  if (!order || isActiveSalesOrder(order)) return false;

  let quotationId = order.quotation_id != null ? Number(order.quotation_id) : NaN;
  if (!Number.isFinite(quotationId) || quotationId <= 0) {
    const linked = await quoteRepo.findOne({ where: { sales_order_id: salesOrderId } });
    quotationId = linked?.id != null ? Number(linked.id) : NaN;
  }
  if (!Number.isFinite(quotationId) || quotationId <= 0) return false;

  const quotation = await quoteRepo.findOne({
    where: { id: quotationId },
    relations: ["items"],
  });
  if (!quotation) return false;
  if (String(quotation.status || "").toLowerCase().trim() !== "won") return false;

  const linkedOrders = await soRepo.find({
    where: { quotation_id: quotation.id },
    relations: ["items"],
  });
  const quotedSoId = quotation.sales_order_id != null ? Number(quotation.sales_order_id) : NaN;
  if (Number.isFinite(quotedSoId) && quotedSoId > 0 && !linkedOrders.some((row) => row.id === quotedSoId)) {
    const extra = await soRepo.findOne({
      where: { id: quotedSoId },
      relations: ["items"],
    });
    if (extra) linkedOrders.push(extra);
  }
  if (!linkedOrders.some((row) => row.id === order.id)) {
    const orderWithItems = await soRepo.findOne({
      where: { id: order.id },
      relations: ["items"],
    });
    linkedOrders.push(orderWithItems || order);
  }

  if (linkedOrders.some((row) => isActiveSalesOrder(row))) return false;
  const hasCompleted = linkedOrders.some((row) => {
    const status = normalizeSoStatus(row.status);
    return status === "completed" || status === "deliver" || status === "delivered";
  });
  if (!hasCompleted) return false;

  // Never complete the quotation if any won line item has not been transferred to a Sales Order.
  const pendingItems = await getPendingQuotationItems(quotation.items || [], linkedOrders, "won");
  if (pendingItems.length > 0) return false;

  quotation.status = "Completed";
  await quoteRepo.save(quotation);
  console.log(
    `[Quotation] Quotation ${quotation.id} set to Completed because Sales Order ${salesOrderId} is completed.`
  );
  return true;
}

export function isQuotationStatusTransitionAllowed(
  previousStatus: string,
  nextStatus: string
): { ok: boolean; message?: string } {
  const prev = String(previousStatus || "").toLowerCase().trim();
  const next = String(nextStatus || "").toLowerCase().trim();
  if (prev === next) return { ok: true };

  const early = new Set(["draft", "ready", "pending", "sent", "approved"]);
  const terminal = new Set(["completed", "lost", "rejected"]);

  // Allow undo from accidental terminal status (e.g. history restore back to Pending).
  if (terminal.has(prev)) {
    if (early.has(next)) {
      return { ok: true };
    }
    return { ok: false, message: `Cannot change status of a ${prev} quotation.` };
  }

  if (prev === "won") {
    if (next === "partially won" || early.has(next)) {
      return {
        ok: false,
        message: "A Won quotation cannot be changed back to Partially Won, Draft, or Pending.",
      };
    }
  }

  if (prev === "partially won") {
    if (early.has(next) || next === "approved") {
      return {
        ok: false,
        message:
          "A Partially Won quotation cannot go back to Draft, Pending, Ready, or Sent. You can only change it to Won.",
      };
    }
    if (next !== "won" && next !== "lost" && next !== "rejected" && next !== "completed") {
      return {
        ok: false,
        message: "From Partially Won, the only forward status is Won.",
      };
    }
  }

  return { ok: true };
}
