import { randomUUID } from "crypto";
import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { PurchaseOrderItemEditHistory } from "../entity/PurchaseOrderItemEditHistory";

/** Links a restore Activity row back to the history version that was applied. */
export const PO_RESTORED_FROM_FIELD = "_restored_from";

/** Header fields that can be rolled back via restore. */
const PO_RESTORE_FIELDS = new Set([
  "currency_code",
  "priority",
  "status",
  "payment_terms",
  "po_type",
  "shipping_method",
  "notes_to_vendor",
  "point_of_contact",
  "lead_time_days",
]);

export type PurchaseOrderHistoryFieldDiff = {
  poItemId: number | null;
  itemTitle: string | null;
  changeType: "add" | "update" | "remove" | "restore";
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
};

export async function logPurchaseOrderItemEditHistory(
  args: {
    poId: number;
    diffs: PurchaseOrderHistoryFieldDiff[];
    updatedBy?: string | null;
    updatedByUserId?: number | null;
    versionGroupId?: string;
  },
  manager?: EntityManager
): Promise<string | null> {
  if (!args.diffs.length) return null;
  const repo = manager
    ? manager.getRepository(PurchaseOrderItemEditHistory)
    : AppDataSource.getRepository(PurchaseOrderItemEditHistory);
  const versionGroupId = args.versionGroupId || randomUUID();
  const rows = args.diffs.map((d) =>
    repo.create({
      poId: args.poId,
      versionGroupId,
      poItemId: d.poItemId,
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
  status: "PO status",
  payment_terms: "Payment terms",
  po_type: "PO type",
  shipping_method: "Shipping method",
  notes_to_vendor: "Notes to vendor",
  point_of_contact: "Point of contact",
  lead_time_days: "Lead time (days)",
};

const ITEM_FIELD_LABELS: Record<string, string> = {
  order_quantity: "Quantity",
  unit_price: "Unit price",
  item_description: "Description",
  item_notes: "Line notes",
  expected_receive_date: "Expected receive date",
};

export function snapshotPurchaseOrderHeader(po: PurchaseOrder) {
  return {
    currency_code: po.currencyCode,
    priority: po.priority,
    status: po.status,
    payment_terms: po.paymentTerms,
    po_type: po.poType,
    shipping_method: po.shippingMethod,
    notes_to_vendor: po.notesToVendor,
    point_of_contact: po.pointOfContact,
    lead_time_days: po.leadTimeDays != null ? String(po.leadTimeDays) : null,
  };
}

export function diffPurchaseOrderHeaderFields(
  before: ReturnType<typeof snapshotPurchaseOrderHeader>,
  after: PurchaseOrder
): PurchaseOrderHistoryFieldDiff[] {
  const diffs: PurchaseOrderHistoryFieldDiff[] = [];
  const afterSnap = snapshotPurchaseOrderHeader(after);
  const push = (fieldName: string, oldValue: unknown, newValue: unknown) => {
    const o = str(oldValue);
    const n = str(newValue);
    if (o === n) return;
    diffs.push({
      poItemId: null,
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
  push("payment_terms", before.payment_terms, afterSnap.payment_terms);
  push("po_type", before.po_type, afterSnap.po_type);
  push("shipping_method", before.shipping_method, afterSnap.shipping_method);
  push("notes_to_vendor", before.notes_to_vendor, afterSnap.notes_to_vendor);
  push("point_of_contact", before.point_of_contact, afterSnap.point_of_contact);
  push("lead_time_days", before.lead_time_days, afterSnap.lead_time_days);
  return diffs;
}

function summarizeHistoryEntry(e: {
  changeType: string;
  fieldName: string | null;
  itemTitle: string | null;
  oldValue: string | null;
  newValue: string | null;
  poItemId: number | null;
}): string {
  if (e.changeType === "add") return `Added "${e.itemTitle || "Item"}"`;
  if (e.changeType === "remove") return `Removed "${e.itemTitle || "Item"}"`;
  if (e.changeType === "restore") {
    const field = String(e.fieldName || "");
    if (field === PO_RESTORED_FROM_FIELD) return "";
    if (field === "add") return `Restored — undid add of "${e.itemTitle || "Item"}"`;
    if (field === "remove" || field === "snapshot") {
      return e.newValue
        ? `Restored — re-added "${e.itemTitle || "Item"}"`
        : `Restored — removed "${e.itemTitle || "Item"}"`;
    }
    if (e.poItemId == null) {
      const label = ORDER_HEADER_FIELD_LABELS[field] || field || "field";
      return `Restored ${label}: ${e.newValue ?? "—"}`;
    }
    const itemLabel = ITEM_FIELD_LABELS[field] || field || "field";
    return `Restored ${itemLabel} on "${e.itemTitle || "Item"}": ${e.newValue ?? "—"}`;
  }

  const field = String(e.fieldName || "");
  const label = ORDER_HEADER_FIELD_LABELS[field] || field || "field";

  if (e.poItemId == null) {
    return `${label}: ${e.oldValue ?? "—"} → ${e.newValue ?? "—"}`;
  }

  const itemLabel = ITEM_FIELD_LABELS[field] || label;
  return `${itemLabel} on "${e.itemTitle || "Item"}": ${e.oldValue ?? "—"} → ${e.newValue ?? "—"}`;
}

export function snapshotPurchaseOrderItemForHistory(item: PurchaseOrderItem): string {
  return JSON.stringify({
    itemNumber: item.itemNumber,
    itemDescription: item.itemDescription,
    unitPrice: Number(item.unitPrice) || 0,
    orderQuantity: Number(item.orderQuantity) || 0,
    pieces: Number(item.pieces) || Number(item.orderQuantity) || 0,
    subtotal: Number(item.subtotal) || 0,
    accountingCode: item.accountingCode ?? null,
    itemNotes: item.itemNotes ?? null,
    expectedReceiveDate: item.expectedReceiveDate
      ? String(item.expectedReceiveDate).split("T")[0]
      : null,
    itemId: item.itemId ?? null,
    parentItemId: item.parentItemId ?? null,
    standardOrderQuantity: item.standardOrderQuantity ?? null,
    minOrderQuantity: item.minOrderQuantity ?? null,
  });
}

export function parsePurchaseOrderItemHistorySnapshot(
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
    return null;
  }
  return null;
}

export function diffPurchaseOrderItemFields(
  existing: PurchaseOrderItem,
  incoming: any
): PurchaseOrderHistoryFieldDiff[] {
  const diffs: PurchaseOrderHistoryFieldDiff[] = [];
  const title = existing.itemDescription || existing.itemNumber || "Item";
  const id = existing.id;
  const push = (fieldName: string, oldValue: unknown, newValue: unknown) => {
    const o = str(oldValue);
    const n = str(newValue);
    if (o === n) return;
    diffs.push({
      poItemId: id,
      itemTitle: title,
      changeType: "update",
      fieldName,
      oldValue: o,
      newValue: n,
    });
  };

  const nextQty = Number(incoming.order_quantity ?? existing.orderQuantity) || 0;
  push("order_quantity", existing.orderQuantity, nextQty);
  push("unit_price", money(existing.unitPrice), money(incoming.unit_price ?? existing.unitPrice));
  push(
    "item_description",
    existing.itemDescription,
    incoming.item_description ?? existing.itemDescription
  );
  if (incoming.item_notes !== undefined) {
    push("item_notes", existing.itemNotes, incoming.item_notes);
  }
  if (incoming.expected_receive_date !== undefined) {
    const nextDate = incoming.expected_receive_date
      ? String(incoming.expected_receive_date).split("T")[0]
      : null;
    const prevDate = existing.expectedReceiveDate
      ? String(existing.expectedReceiveDate).split("T")[0]
      : null;
    push("expected_receive_date", prevDate, nextDate);
  }
  return diffs;
}

export function purchaseOrderItemAddDiff(item: PurchaseOrderItem): PurchaseOrderHistoryFieldDiff {
  return {
    poItemId: item.id,
    itemTitle: item.itemDescription || item.itemNumber || "Item",
    changeType: "add",
    fieldName: "snapshot",
    oldValue: null,
    newValue: snapshotPurchaseOrderItemForHistory(item),
  };
}

export function purchaseOrderItemRemoveDiff(item: PurchaseOrderItem): PurchaseOrderHistoryFieldDiff {
  return {
    poItemId: item.id,
    itemTitle: item.itemDescription || item.itemNumber || "Item",
    changeType: "remove",
    fieldName: "snapshot",
    oldValue: snapshotPurchaseOrderItemForHistory(item),
    newValue: null,
  };
}

export async function listPurchaseOrderEditHistory(poId: number) {
  const rows = await AppDataSource.getRepository(PurchaseOrderItemEditHistory).find({
    where: { poId },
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
    if (row.changeType === "restore" && row.fieldName === PO_RESTORED_FROM_FIELD && row.oldValue) {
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
        .filter((e) => !(e.changeType === "restore" && e.fieldName === PO_RESTORED_FROM_FIELD))
        .map((e) => ({
        id: e.id,
        poItemId: e.poItemId,
        itemTitle: e.itemTitle,
        changeType: e.changeType,
        fieldName: e.fieldName,
        oldValue: e.oldValue,
        newValue: e.newValue,
      })),
    };
  });
}

/** Record that a history version was applied to the PO form (draft restore). */
export async function logPurchaseOrderRestoreApplied(args: {
  poId: number;
  versionGroupId: string;
  updatedBy?: string | null;
  updatedByUserId?: number | null;
}): Promise<{ ok: true; logged: number } | { ok: false; message: string }> {
  const histRepo = AppDataSource.getRepository(PurchaseOrderItemEditHistory);
  const source = await histRepo.find({
    where: { poId: args.poId, versionGroupId: args.versionGroupId },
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
      poId: args.poId,
      changeType: "restore",
      fieldName: PO_RESTORED_FROM_FIELD,
      oldValue: args.versionGroupId,
    },
  });
  if (alreadyRestored) {
    return { ok: false, message: "This history entry has already been restored." };
  }

  const diffs: PurchaseOrderHistoryFieldDiff[] = [
    {
      poItemId: null,
      itemTitle: null,
      changeType: "restore",
      fieldName: PO_RESTORED_FROM_FIELD,
      oldValue: args.versionGroupId,
      newValue: null,
    },
  ];
  for (const e of source) {
    if (e.changeType === "restore") continue;
    if (e.changeType === "add") {
      diffs.push({
        poItemId: e.poItemId,
        itemTitle: e.itemTitle,
        changeType: "restore",
        fieldName: "add",
        oldValue: e.newValue,
        newValue: null,
      });
    } else if (e.changeType === "remove") {
      diffs.push({
        poItemId: e.poItemId,
        itemTitle: e.itemTitle,
        changeType: "restore",
        fieldName: "remove",
        oldValue: null,
        newValue: e.oldValue,
      });
    } else if (e.changeType === "update" && e.fieldName) {
      diffs.push({
        poItemId: e.poItemId,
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

  await logPurchaseOrderItemEditHistory({
    poId: args.poId,
    diffs,
    updatedBy: args.updatedBy ?? null,
    updatedByUserId: args.updatedByUserId ?? null,
  });

  return { ok: true, logged: diffs.length };
}

/**
 * Server-side restore of a version group (header + line fields).
 * Fully received POs are rejected by the controller before calling this.
 */
export async function restorePurchaseOrderEditVersion(args: {
  poId: number;
  versionGroupId: string;
  updatedBy?: string | null;
  updatedByUserId?: number | null;
}): Promise<{ ok: true; restored: number } | { ok: false; message: string }> {
  const histRepo = AppDataSource.getRepository(PurchaseOrderItemEditHistory);

  const entries = await histRepo.find({
    where: { poId: args.poId, versionGroupId: args.versionGroupId },
    order: { id: "ASC" },
  });
  if (!entries.length) {
    return { ok: false, message: "History version not found." };
  }

  const restoreDiffs: PurchaseOrderHistoryFieldDiff[] = [];
  let restored = 0;

  await AppDataSource.manager.transaction(async (manager) => {
    const items = manager.getRepository(PurchaseOrderItem);
    const hist = manager.getRepository(PurchaseOrderItemEditHistory);
    const poRepo = manager.getRepository(PurchaseOrder);
    const po = await poRepo.findOne({ where: { id: args.poId } });
    if (!po) {
      throw new Error("Purchase order not found.");
    }

    for (const e of entries) {
      if (e.changeType === "add" && e.poItemId != null) {
        const item = await items.findOne({ where: { id: Number(e.poItemId) } });
        if (!item) continue;
        const snap = snapshotPurchaseOrderItemForHistory(item);
        await items.remove(item);
        restored += 1;
        restoreDiffs.push({
          poItemId: Number(e.poItemId),
          itemTitle: e.itemTitle || item.itemDescription || item.itemNumber,
          changeType: "restore",
          fieldName: "snapshot",
          oldValue: snap,
          newValue: null,
        });
        continue;
      }

      if (e.changeType === "remove") {
        const snap = parsePurchaseOrderItemHistorySnapshot(e.oldValue);
        if (!snap) continue;
        const existing =
          e.poItemId != null ? await items.findOne({ where: { id: Number(e.poItemId) } }) : null;
        if (existing) continue;

        const qty = Math.max(0, parseInt(String(snap.orderQuantity ?? 0), 10) || 0);
        const unitPrice = Number(snap.unitPrice) || 0;
        const created = items.create({
          poId: args.poId,
          itemNumber: String(snap.itemNumber || "ITEM"),
          itemDescription: String(snap.itemDescription || e.itemTitle || "Item"),
          unitPrice,
          orderQuantity: qty,
          pieces: Number(snap.pieces) || qty,
          subtotal: Number(snap.subtotal) || unitPrice * qty,
          accountingCode: (snap.accountingCode as string) || null,
          itemNotes: (snap.itemNotes as string) || null,
          expectedReceiveDate: (snap.expectedReceiveDate as string) || null,
          itemId: snap.itemId != null ? Number(snap.itemId) : null,
          parentItemId: snap.parentItemId != null ? Number(snap.parentItemId) : null,
          standardOrderQuantity:
            snap.standardOrderQuantity != null ? Number(snap.standardOrderQuantity) : null,
          minOrderQuantity: snap.minOrderQuantity != null ? Number(snap.minOrderQuantity) : null,
        });
        const saved = await items.save(created);
        restored += 1;
        restoreDiffs.push({
          poItemId: saved.id,
          itemTitle: saved.itemDescription || saved.itemNumber,
          changeType: "restore",
          fieldName: "snapshot",
          oldValue: null,
          newValue: snapshotPurchaseOrderItemForHistory(saved),
        });
        continue;
      }

      if (e.changeType !== "update" || !e.fieldName) continue;

      if (e.poItemId == null && po) {
        const field = e.fieldName;
        if (!PO_RESTORE_FIELDS.has(field)) continue;
        const beforeSnap = snapshotPurchaseOrderHeader(po);
        if (field === "currency_code") po.currencyCode = e.oldValue || po.currencyCode;
        else if (field === "priority") po.priority = e.oldValue || po.priority;
        else if (field === "status") {
          po.status = e.oldValue || po.status;
          po.receivingStatus = e.oldValue || po.receivingStatus;
        } else if (field === "payment_terms") po.paymentTerms = e.oldValue ?? po.paymentTerms;
        else if (field === "po_type") po.poType = e.oldValue || po.poType;
        else if (field === "shipping_method") po.shippingMethod = e.oldValue ?? po.shippingMethod;
        else if (field === "notes_to_vendor") po.notesToVendor = e.oldValue ?? po.notesToVendor;
        else if (field === "point_of_contact") po.pointOfContact = e.oldValue ?? po.pointOfContact;
        else if (field === "lead_time_days") {
          po.leadTimeDays = e.oldValue != null && e.oldValue !== "" ? Number(e.oldValue) : null;
        } else continue;

        await poRepo.save(po);
        restored += 1;
        restoreDiffs.push({
          poItemId: null,
          itemTitle: null,
          changeType: "restore",
          fieldName: field,
          oldValue: str((beforeSnap as any)[field]),
          newValue: e.oldValue,
        });
        continue;
      }

      if (e.poItemId == null || !e.fieldName) continue;
      const item = await items.findOne({ where: { id: Number(e.poItemId) } });
      if (!item) continue;

      const field = e.fieldName;
      let before: unknown = null;
      if (field === "order_quantity") {
        before = item.orderQuantity;
        item.orderQuantity = Math.max(0, parseInt(String(e.oldValue), 10) || 0);
        item.pieces = item.orderQuantity;
      } else if (field === "unit_price") {
        before = item.unitPrice;
        item.unitPrice = Number(e.oldValue) || 0;
      } else if (field === "item_description") {
        before = item.itemDescription;
        item.itemDescription = e.oldValue || item.itemDescription;
      } else if (field === "item_notes") {
        before = item.itemNotes;
        item.itemNotes = e.oldValue;
      } else if (field === "expected_receive_date") {
        before = item.expectedReceiveDate;
        item.expectedReceiveDate = e.oldValue;
      } else continue;

      item.subtotal = Number(item.unitPrice) * Number(item.orderQuantity);
      await items.save(item);
      restored += 1;
      restoreDiffs.push({
        poItemId: item.id,
        itemTitle: item.itemDescription || item.itemNumber,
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
            poId: args.poId,
            versionGroupId,
            poItemId: d.poItemId,
            itemTitle: d.itemTitle,
            changeType: d.changeType,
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
