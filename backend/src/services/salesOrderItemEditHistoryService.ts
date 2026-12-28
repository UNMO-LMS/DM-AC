import { randomUUID } from "crypto";
import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemEditHistory } from "../entity/SalesOrderItemEditHistory";
import { SalesOrder } from "../entity/SalesOrder";
import { getSalesOrderItemIdsWithJobs } from "./salesOrderItemLockService";

/** Links a restore Activity row back to the history version that was applied. */
export const SO_RESTORED_FROM_FIELD = "_restored_from";

/** Order header fields that can be rolled back via restore (not auto-managed shipping). */
const ORDER_RESTORE_FIELDS = new Set([
  "currency_code",
  "priority",
  "status",
  "payment_status",
  "payment_terms",
  "sales_person",
  "customer_po",
]);

export type HistoryFieldDiff = {
  salesOrderItemId: number | null;
  itemTitle: string | null;
  changeType: "add" | "update" | "remove" | "restore";
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
};

export async function logSalesOrderItemEditHistory(
  args: {
    salesOrderId: number;
    diffs: HistoryFieldDiff[];
    updatedBy?: string | null;
    updatedByUserId?: number | null;
    versionGroupId?: string;
  },
  manager?: EntityManager
): Promise<string | null> {
  if (!args.diffs.length) return null;
  const repo = manager
    ? manager.getRepository(SalesOrderItemEditHistory)
    : AppDataSource.getRepository(SalesOrderItemEditHistory);
  const versionGroupId = args.versionGroupId || randomUUID();
  const rows = args.diffs.map((d) =>
    repo.create({
      salesOrderId: args.salesOrderId,
      versionGroupId,
      salesOrderItemId: d.salesOrderItemId,
      itemTitle: d.itemTitle,
      changeType: d.changeType,
      fieldName: d.fieldName,
      oldValue: d.oldValue,
      newValue: d.newValue,
      updatedBy: args.updatedBy ?? null,
      updatedByUserId: args.updatedByUserId ?? null,
    })
  );
  await repo.save(rows);
  return versionGroupId;
}

function str(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  return String(v);
}

function money(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return str(v);
  return n.toFixed(2);
}

const ORDER_HEADER_FIELD_LABELS: Record<string, string> = {
  currency_code: "Currency",
  priority: "Priority",
  status: "Order status",
  shipped_status: "Shipping status",
  payment_status: "Payment status",
  payment_terms: "Payment terms",
  sales_person: "Sales person",
  customer_po: "Customer PO",
};

const ITEM_FIELD_LABELS: Record<string, string> = {
  quantity: "Quantity",
  price: "Unit price",
  markup_pct: "Markup %",
  lead_time: "Lead time",
  itemTitle: "Item title",
};

export function formatShipStatusForHistory(s: string | null | undefined): string {
  const key = String(s || "")
    .toLowerCase()
    .replace(/\s+/g, "_");
  if (key === "shipped" || key === "fully_shipped" || key === "full_shipped") return "Fully shipped";
  if (key === "partial" || key === "partially_shipped") return "Partially shipped";
  if (key === "not_shipped" || key === "unshipped" || key === "") return "Not shipped";
  return String(s || "—");
}

export function snapshotSalesOrderHeader(order: SalesOrder) {
  return {
    currency_code: order.currency_code,
    priority: order.priority,
    status: order.status,
    shipped_status: order.shipped_status,
    payment_status: order.payment_status,
    payment_terms: order.payment_terms,
    sales_person: order.sales_person,
    customer_po: order.customer_po,
  };
}

/** Normalize SO status labels so "In Progress" vs "in_progress" do not spam history. */
export function normalizeSalesOrderStatusKey(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
}

export function diffSalesOrderHeaderFields(
  before: ReturnType<typeof snapshotSalesOrderHeader>,
  after: SalesOrder
): HistoryFieldDiff[] {
  const diffs: HistoryFieldDiff[] = [];
  const afterSnap = snapshotSalesOrderHeader(after);
  const push = (fieldName: string, oldValue: unknown, newValue: unknown) => {
    const o = str(oldValue);
    const n = str(newValue);
    if (fieldName === "status" || fieldName === "priority") {
      if (normalizeSalesOrderStatusKey(o) === normalizeSalesOrderStatusKey(n)) return;
    } else if (o === n) {
      return;
    }
    diffs.push({
      salesOrderItemId: null,
      itemTitle: null,
      changeType: "update",
      fieldName,
      oldValue: o,
      newValue: n,
    });
  };

  push("currency_code", before.currency_code, afterSnap.currency_code);
  push("priority", before.priority, afterSnap.priority);
  push("status", before.status, afterSnap.status);
  push("payment_status", before.payment_status, afterSnap.payment_status);
  push("payment_terms", before.payment_terms, afterSnap.payment_terms);
  push("sales_person", before.sales_person, afterSnap.sales_person);
  push("customer_po", before.customer_po, afterSnap.customer_po);
  // shipped_status is usually driven by dispatch — logged from syncSalesOrderStatusFromShipping.
  return diffs;
}

function summarizeHistoryEntry(e: {
  changeType: string;
  fieldName: string | null;
  itemTitle: string | null;
  oldValue: string | null;
  newValue: string | null;
  salesOrderItemId: number | null;
}): string {
  if (e.changeType === "add") return `Added "${e.itemTitle || "Item"}"`;
  if (e.changeType === "remove") return `Removed "${e.itemTitle || "Item"}"`;
  if (e.changeType === "restore") {
    const field = String(e.fieldName || "");
    if (field === SO_RESTORED_FROM_FIELD) return "";
    if (field === "add") return `Restored — undid add of "${e.itemTitle || "Item"}"`;
    if (field === "remove" || field === "snapshot") {
      return e.newValue
        ? `Restored — re-added "${e.itemTitle || "Item"}"`
        : `Restored — removed "${e.itemTitle || "Item"}"`;
    }
    if (e.salesOrderItemId == null) {
      const label = ORDER_HEADER_FIELD_LABELS[field] || field || "field";
      return `Restored ${label}: ${e.newValue ?? "—"}`;
    }
    const itemLabel = ITEM_FIELD_LABELS[field] || field || "field";
    return `Restored ${itemLabel} on "${e.itemTitle || "Item"}": ${e.newValue ?? "—"}`;
  }

  const field = String(e.fieldName || "");
  const label = ORDER_HEADER_FIELD_LABELS[field] || field || "field";

  if (e.salesOrderItemId == null) {
    const oldDisp =
      field === "shipped_status"
        ? formatShipStatusForHistory(e.oldValue)
        : e.oldValue ?? "—";
    const newDisp =
      field === "shipped_status"
        ? formatShipStatusForHistory(e.newValue)
        : e.newValue ?? "—";
    return `${label}: ${oldDisp} → ${newDisp}`;
  }

  const itemLabel = ITEM_FIELD_LABELS[field] || label;
  return `${itemLabel} on "${e.itemTitle || "Item"}": ${e.oldValue ?? "—"} → ${e.newValue ?? "—"}`;
}

export function snapshotSalesOrderItemForHistory(item: SalesOrderItem): string {
  return JSON.stringify({
    itemTitle: item.itemTitle,
    itemSubtitle: item.itemSubtitle,
    quantity: Number(item.quantity) || 1,
    price: Number(item.price) || 0,
    total: Number(item.total) || Number(item.price) * Number(item.quantity) || 0,
    markup_pct: item.markup_pct != null ? Number(item.markup_pct) : null,
    lead_time: item.lead_time,
    itemId: item.itemId ?? null,
    is_subcontracted: Boolean(item.is_subcontracted),
    vendor_id: item.vendor_id ?? null,
    subcontract_document: item.subcontract_document ?? null,
    pricing_mode: item.pricing_mode ?? null,
    free_issue: Boolean(item.free_issue),
    free_issue_eta: item.free_issue_eta ?? null,
    free_issue_components: item.free_issue_components ?? null,
    notes: item.notes ?? null,
    documents: item.documents ?? null,
    price_tiers: item.price_tiers ?? null,
    temp_bom: item.temp_bom ?? null,
    quotation_item_id: item.quotation_item_id ?? null,
    fulfillment_mode: item.fulfillment_mode ?? null,
    reserve_qty: Number(item.reserve_qty || 0),
    ordered_date: item.ordered_date ?? null,
    production_due_date: item.production_due_date ?? null,
    ship_by_date: item.ship_by_date ?? null,
    delivery_due_date: item.delivery_due_date ?? null,
  });
}

export function parseSalesOrderItemHistorySnapshot(
  raw: string | null | undefined
): Record<string, unknown> | null {
  if (raw == null || String(raw).trim() === "") return null;
  const text = String(raw).trim();
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* legacy */
  }
  const m = text.match(/^(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)$/i);
  if (m) {
    const quantity = Math.max(1, Math.round(Number(m[1])) || 1);
    const price = Number(m[2]) || 0;
    return { quantity, price, total: quantity * price, itemTitle: null };
  }
  return null;
}

export function salesOrderItemAddDiff(item: SalesOrderItem): HistoryFieldDiff {
  return {
    salesOrderItemId: item.id,
    itemTitle: item.itemTitle,
    changeType: "add",
    fieldName: "snapshot",
    oldValue: null,
    newValue: snapshotSalesOrderItemForHistory(item),
  };
}

export function salesOrderItemRemoveDiff(item: SalesOrderItem): HistoryFieldDiff {
  return {
    salesOrderItemId: item.id,
    itemTitle: item.itemTitle,
    changeType: "remove",
    fieldName: "snapshot",
    oldValue: snapshotSalesOrderItemForHistory(item),
    newValue: null,
  };
}

export function diffSalesOrderItemFields(
  existing: SalesOrderItem,
  incoming: any
): HistoryFieldDiff[] {
  const diffs: HistoryFieldDiff[] = [];
  const title = existing.itemTitle || "Item";
  const id = existing.id;
  const push = (fieldName: string, oldValue: unknown, newValue: unknown) => {
    const o = str(oldValue);
    const n = str(newValue);
    if (o === n) return;
    diffs.push({
      salesOrderItemId: id,
      itemTitle: title,
      changeType: "update",
      fieldName,
      oldValue: o,
      newValue: n,
    });
  };

  const nextQty = Math.max(1, parseInt(String(incoming.quantity), 10) || 1);
  push("quantity", existing.quantity, nextQty);
  push("price", money(existing.price), money(incoming.price ?? existing.price));
  if (incoming.markup_pct !== undefined || incoming.markupPct !== undefined) {
    const rawMarkup =
      incoming.markup_pct !== undefined ? incoming.markup_pct : incoming.markupPct;
    const nextMarkup =
      rawMarkup != null && rawMarkup !== "" ? Number(rawMarkup) : null;
    push("markup_pct", money(existing.markup_pct), money(nextMarkup));
  }
  const nextLead =
    incoming.lead_time !== undefined || incoming.leadTime !== undefined
      ? incoming.lead_time || incoming.leadTime || null
      : existing.lead_time;
  push("lead_time", existing.lead_time, nextLead);
  if (incoming.itemTitle !== undefined || incoming.item_title !== undefined) {
    push("itemTitle", existing.itemTitle, incoming.itemTitle ?? incoming.item_title);
  }
  return diffs;
}

export async function listSalesOrderEditHistory(salesOrderId: number) {
  const rows = await AppDataSource.getRepository(SalesOrderItemEditHistory).find({
    where: { salesOrderId },
    order: { createdAt: "DESC", id: "DESC" },
  });

  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = groups.get(row.versionGroupId) || [];
    list.push(row);
    groups.set(row.versionGroupId, list);
  }

  const restoredFromIds = new Set<string>();
  for (const row of rows) {
    if (row.changeType === "restore" && row.fieldName === SO_RESTORED_FROM_FIELD && row.oldValue) {
      restoredFromIds.add(String(row.oldValue));
    }
  }

  return [...groups.entries()].map(([versionGroupId, entries]) => {
    const first = entries[0];
    const summaries = entries
      .map((e) => summarizeHistoryEntry(e))
      .filter((s) => Boolean(s));
    const isRestore = entries.every((e) => e.changeType === "restore");
    return {
      versionGroupId,
      createdAt: first.createdAt,
      updatedBy: first.updatedBy,
      updatedByUserId: first.updatedByUserId,
      isRestore,
      alreadyRestored: restoredFromIds.has(versionGroupId),
      summaries,
      entries: entries
        .filter((e) => !(e.changeType === "restore" && e.fieldName === SO_RESTORED_FROM_FIELD))
        .map((e) => ({
        id: e.id,
        salesOrderItemId: e.salesOrderItemId,
        itemTitle: e.itemTitle,
        changeType: e.changeType,
        fieldName: e.fieldName,
        oldValue: e.oldValue,
        newValue: e.newValue,
      })),
    };
  });
}

/** Record that a history version was applied to the SO form (draft restore). */
export async function logSalesOrderRestoreApplied(args: {
  salesOrderId: number;
  versionGroupId: string;
  updatedBy?: string | null;
  updatedByUserId?: number | null;
}): Promise<{ ok: true; logged: number } | { ok: false; message: string }> {
  const histRepo = AppDataSource.getRepository(SalesOrderItemEditHistory);
  const source = await histRepo.find({
    where: { salesOrderId: args.salesOrderId, versionGroupId: args.versionGroupId },
    order: { id: "ASC" },
  });
  if (!source.length) {
    return { ok: false, message: "History version not found." };
  }
  if (source.every((e) => e.changeType === "restore")) {
    return { ok: false, message: "This entry is a restore record and cannot be restored again." };
  }

  const alreadyRestored = await histRepo.findOne({
    where: {
      salesOrderId: args.salesOrderId,
      changeType: "restore",
      fieldName: SO_RESTORED_FROM_FIELD,
      oldValue: args.versionGroupId,
    },
  });
  if (alreadyRestored) {
    return { ok: false, message: "This history entry has already been restored." };
  }

  const diffs: HistoryFieldDiff[] = [
    {
      salesOrderItemId: null,
      itemTitle: null,
      changeType: "restore",
      fieldName: SO_RESTORED_FROM_FIELD,
      oldValue: args.versionGroupId,
      newValue: null,
    },
  ];
  for (const e of source) {
    if (e.changeType === "restore") continue;
    if (e.changeType === "add") {
      diffs.push({
        salesOrderItemId: e.salesOrderItemId,
        itemTitle: e.itemTitle,
        changeType: "restore",
        fieldName: "add",
        oldValue: e.newValue,
        newValue: null,
      });
    } else if (e.changeType === "remove") {
      diffs.push({
        salesOrderItemId: e.salesOrderItemId,
        itemTitle: e.itemTitle,
        changeType: "restore",
        fieldName: "remove",
        oldValue: null,
        newValue: e.oldValue,
      });
    } else if (e.changeType === "update" && e.fieldName) {
      diffs.push({
        salesOrderItemId: e.salesOrderItemId,
        itemTitle: e.itemTitle,
        changeType: "restore",
        fieldName: e.fieldName,
        oldValue: e.newValue,
        newValue: e.oldValue,
      });
    }
  }

  if (diffs.length <= 1) {
    return { ok: false, message: "Nothing to mark as restored from this version." };
  }

  await logSalesOrderItemEditHistory({
    salesOrderId: args.salesOrderId,
    diffs,
    updatedBy: args.updatedBy ?? null,
    updatedByUserId: args.updatedByUserId ?? null,
  });

  return { ok: true, logged: diffs.length };
}

/**
 * Restore field values from a version group, blocked if any affected item has jobs
 * for qty/price/markup/remove changes.
 */
export async function restoreSalesOrderEditVersion(args: {
  salesOrderId: number;
  versionGroupId: string;
  updatedBy?: string | null;
  updatedByUserId?: number | null;
}): Promise<{ ok: true; restored: number } | { ok: false; message: string }> {
  const histRepo = AppDataSource.getRepository(SalesOrderItemEditHistory);
  const itemRepo = AppDataSource.getRepository(SalesOrderItem);

  const entries = await histRepo.find({
    where: { salesOrderId: args.salesOrderId, versionGroupId: args.versionGroupId },
    order: { id: "ASC" },
  });
  if (!entries.length) {
    return { ok: false, message: "History version not found." };
  }

  const affectedItemIds = entries
    .map((e) => (e.salesOrderItemId != null ? Number(e.salesOrderItemId) : null))
    .filter((n): n is number => n != null && Number.isFinite(n));
  const lockedIds = await getSalesOrderItemIdsWithJobs(affectedItemIds);

  for (const e of entries) {
    const itemId = e.salesOrderItemId != null ? Number(e.salesOrderItemId) : null;
    if (!itemId) continue;
    if (!lockedIds.has(itemId)) continue;
    const field = String(e.fieldName || "").toLowerCase();
    const lockedField =
      e.changeType === "remove" ||
      field === "quantity" ||
      field === "price" ||
      field === "markup_pct";
    if (lockedField) {
      return {
        ok: false,
        message: `Cannot restore: "${e.itemTitle || "Item"}" already has a job. Quantity, price, and removal are locked for jobbed lines.`,
      };
    }
  }

  const restoreDiffs: HistoryFieldDiff[] = [];
  let restored = 0;

  await AppDataSource.manager.transaction(async (manager) => {
    const items = manager.getRepository(SalesOrderItem);
    const hist = manager.getRepository(SalesOrderItemEditHistory);
    const soRepo = manager.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id: args.salesOrderId } });
    if (!order) {
      throw new Error("Sales order not found.");
    }

    for (const e of entries) {
      if (e.changeType === "add" && e.salesOrderItemId != null) {
        const item = await items.findOne({ where: { id: Number(e.salesOrderItemId) } });
        if (!item) continue;
        if (lockedIds.has(item.id)) {
          throw new Error(
            `Cannot restore: "${item.itemTitle || "Item"}" already has a job and cannot be removed.`
          );
        }
        if (item.quotation_item_id != null) {
          throw new Error(
            `Cannot restore: "${item.itemTitle || "Item"}" is linked to a quotation. Unlink the quotation first to remove it.`
          );
        }
        const snap = snapshotSalesOrderItemForHistory(item);
        await items.remove(item);
        restored += 1;
        restoreDiffs.push({
          salesOrderItemId: Number(e.salesOrderItemId),
          itemTitle: e.itemTitle || item.itemTitle,
          changeType: "restore",
          fieldName: "snapshot",
          oldValue: snap,
          newValue: null,
        });
        continue;
      }

      if (e.changeType === "remove") {
        const snap = parseSalesOrderItemHistorySnapshot(e.oldValue);
        if (!snap) continue;
        const existing =
          e.salesOrderItemId != null
            ? await items.findOne({ where: { id: Number(e.salesOrderItemId) } })
            : null;
        if (existing) continue;

        const qty = Math.max(1, parseInt(String(snap.quantity ?? 1), 10) || 1);
        const price = Number(snap.price) || 0;
        const title =
          String(snap.itemTitle || snap.item_title || e.itemTitle || "Item").trim() || "Item";
        const created = items.create({
          salesOrder: order,
          itemTitle: title,
          itemSubtitle: String(snap.itemSubtitle || snap.item_subtitle || "") || "",
          quantity: qty,
          price,
          total: Number(snap.total) || price * qty,
          markup_pct:
            snap.markup_pct != null && snap.markup_pct !== ""
              ? Number(snap.markup_pct)
              : null,
          lead_time: (snap.lead_time as string) || null,
          itemId: snap.itemId != null ? Number(snap.itemId) : null,
          is_subcontracted: Boolean(snap.is_subcontracted),
          vendor_id: snap.vendor_id != null ? Number(snap.vendor_id) : null,
          subcontract_document: (snap.subcontract_document as string) || null,
          pricing_mode: (snap.pricing_mode as string) || null,
          free_issue: Boolean(snap.free_issue),
          free_issue_eta: (snap.free_issue_eta as string) || null,
          free_issue_components: (snap.free_issue_components as string) || null,
          notes: (snap.notes as string) || null,
          documents: (snap.documents as any) || null,
          price_tiers: (snap.price_tiers as any) || null,
          temp_bom: snap.temp_bom ?? null,
          quotation_item_id:
            snap.quotation_item_id != null ? Number(snap.quotation_item_id) : null,
          fulfillment_mode: (snap.fulfillment_mode as string) || null,
          reserve_qty: Number(snap.reserve_qty || 0),
          ordered_date: (snap.ordered_date as string) || null,
          production_due_date: (snap.production_due_date as string) || null,
          ship_by_date: (snap.ship_by_date as string) || null,
          delivery_due_date: (snap.delivery_due_date as string) || null,
        });
        const saved = await items.save(created);
        restored += 1;
        restoreDiffs.push({
          salesOrderItemId: saved.id,
          itemTitle: saved.itemTitle,
          changeType: "restore",
          fieldName: "snapshot",
          oldValue: null,
          newValue: snapshotSalesOrderItemForHistory(saved),
        });
        continue;
      }

      if (e.changeType !== "update" || !e.fieldName) continue;

      if (e.salesOrderItemId == null && order) {
        const field = e.fieldName;
        if (!ORDER_RESTORE_FIELDS.has(field)) continue;
        const before = (order as any)[field];
        if (field === "currency_code") order.currency_code = e.oldValue || order.currency_code;
        else if (field === "priority") order.priority = e.oldValue || order.priority;
        else if (field === "status") order.status = e.oldValue || order.status;
        else if (field === "payment_status") order.payment_status = e.oldValue || order.payment_status;
        else if (field === "payment_terms") order.payment_terms = e.oldValue ?? order.payment_terms;
        else if (field === "sales_person") order.sales_person = e.oldValue ?? order.sales_person;
        else if (field === "customer_po") order.customer_po = e.oldValue ?? order.customer_po;
        else continue;

        await soRepo.save(order);
        restored += 1;
        restoreDiffs.push({
          salesOrderItemId: null,
          itemTitle: null,
          changeType: "restore",
          fieldName: field,
          oldValue: str(before),
          newValue: e.oldValue,
        });
        continue;
      }

      if (e.salesOrderItemId == null || !e.fieldName) continue;
      const item = await items.findOne({ where: { id: Number(e.salesOrderItemId) } });
      if (!item) continue;

      const field = e.fieldName;
      const before = (item as any)[field];
      if (field === "quantity") item.quantity = Math.max(1, parseInt(String(e.oldValue), 10) || 1);
      else if (field === "price") item.price = Number(e.oldValue) || 0;
      else if (field === "markup_pct")
        item.markup_pct = e.oldValue != null && e.oldValue !== "" ? Number(e.oldValue) : null;
      else if (field === "lead_time") item.lead_time = e.oldValue;
      else if (field === "itemTitle") item.itemTitle = e.oldValue || item.itemTitle;
      else continue;

      item.total = Number(item.price) * Number(item.quantity);
      await items.save(item);
      restored += 1;
      restoreDiffs.push({
        salesOrderItemId: item.id,
        itemTitle: item.itemTitle,
        changeType: "restore",
        fieldName: field,
        oldValue: str(before),
        newValue: e.oldValue,
      });
    }

    if (restoreDiffs.length) {
      const versionGroupId = randomUUID();
      await hist.save(
        restoreDiffs.map((d) =>
          hist.create({
            salesOrderId: args.salesOrderId,
            versionGroupId,
            salesOrderItemId: d.salesOrderItemId,
            itemTitle: d.itemTitle,
            changeType: "restore",
            fieldName: d.fieldName,
            oldValue: d.oldValue,
            newValue: d.newValue,
            updatedBy: args.updatedBy ?? null,
            updatedByUserId: args.updatedByUserId ?? null,
          })
        )
      );
    }
  });

  if (restored === 0) {
    return {
      ok: false,
      message:
        "Nothing in this version could be restored. Line add/remove history from before this fix may lack a full snapshot — re-add the item manually, or make a new change so future restores work.",
    };
  }

  return { ok: true, restored };
}
