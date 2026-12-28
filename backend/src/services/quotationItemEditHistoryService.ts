import { randomUUID } from "crypto";
import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Quotation } from "../entity/Quotation";
import { QuotationItem } from "../entity/QuotationItem";
import { QuotationItemEditHistory } from "../entity/QuotationItemEditHistory";

/** Links a restore Activity row back to the history version that was applied. */
export const QUOTE_RESTORED_FROM_FIELD = "_restored_from";

/** Header fields that can be rolled back via restore. */
const QUOTE_RESTORE_FIELDS = new Set([
  "currency_code",
  "priority",
  "status",
  "payment_terms",
  "sales_person",
  "customer_po",
]);

const ACCEPTED_LINE_LOCK_STATUSES = new Set(["won", "partially won"]);

export type QuotationHistoryFieldDiff = {
  quotationItemId: number | null;
  itemTitle: string | null;
  changeType: "add" | "update" | "remove" | "restore";
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
};

export async function logQuotationItemEditHistory(
  args: {
    quotationId: number;
    diffs: QuotationHistoryFieldDiff[];
    updatedBy?: string | null;
    updatedByUserId?: number | null;
    versionGroupId?: string;
  },
  manager?: EntityManager
): Promise<string | null> {
  if (!args.diffs.length) return null;
  const repo = manager
    ? manager.getRepository(QuotationItemEditHistory)
    : AppDataSource.getRepository(QuotationItemEditHistory);
  const versionGroupId = args.versionGroupId || randomUUID();
  const rows = args.diffs.map((d) =>
    repo.create({
      quotationId: args.quotationId,
      versionGroupId,
      quotationItemId: d.quotationItemId,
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
  status: "Quotation status",
  payment_terms: "Payment terms",
  sales_person: "Sales person",
  customer_po: "RFQ",
};

const ITEM_FIELD_LABELS: Record<string, string> = {
  quantity: "Quantity",
  price: "Unit price",
  markup_pct: "Markup %",
  lead_time: "Lead time",
  itemTitle: "Item title",
};

export function snapshotQuotationHeader(quotation: Quotation) {
  return {
    currency_code: quotation.currency_code,
    priority: quotation.priority,
    status: quotation.status,
    payment_terms: quotation.payment_terms,
    sales_person: quotation.sales_person,
    customer_po: quotation.customer_po,
  };
}

export function diffQuotationHeaderFields(
  before: ReturnType<typeof snapshotQuotationHeader>,
  after: Quotation
): QuotationHistoryFieldDiff[] {
  const diffs: QuotationHistoryFieldDiff[] = [];
  const afterSnap = snapshotQuotationHeader(after);
  const push = (fieldName: string, oldValue: unknown, newValue: unknown) => {
    const o = str(oldValue);
    const n = str(newValue);
    if (o === n) return;
    diffs.push({
      quotationItemId: null,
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
  push("sales_person", before.sales_person, afterSnap.sales_person);
  push("customer_po", before.customer_po, afterSnap.customer_po);
  return diffs;
}

function summarizeHistoryEntry(e: {
  changeType: string;
  fieldName: string | null;
  itemTitle: string | null;
  oldValue: string | null;
  newValue: string | null;
  quotationItemId: number | null;
}): string {
  if (e.changeType === "add") return `Added "${e.itemTitle || "Item"}"`;
  if (e.changeType === "remove") return `Removed "${e.itemTitle || "Item"}"`;
  if (e.changeType === "restore") {
    const field = String(e.fieldName || "");
    if (field === QUOTE_RESTORED_FROM_FIELD) return "";
    if (field === "add") return `Restored — undid add of "${e.itemTitle || "Item"}"`;
    if (field === "remove" || field === "snapshot") {
      return e.newValue
        ? `Restored — re-added "${e.itemTitle || "Item"}"`
        : `Restored — removed "${e.itemTitle || "Item"}"`;
    }
    if (e.quotationItemId == null) {
      const label = ORDER_HEADER_FIELD_LABELS[field] || field || "field";
      return `Restored ${label}: ${e.newValue ?? "—"}`;
    }
    const itemLabel = ITEM_FIELD_LABELS[field] || field || "field";
    return `Restored ${itemLabel} on "${e.itemTitle || "Item"}": ${e.newValue ?? "—"}`;
  }

  const field = String(e.fieldName || "");
  const label = ORDER_HEADER_FIELD_LABELS[field] || field || "field";

  if (e.quotationItemId == null) {
    return `${label}: ${e.oldValue ?? "—"} → ${e.newValue ?? "—"}`;
  }

  const itemLabel = ITEM_FIELD_LABELS[field] || label;
  return `${itemLabel} on "${e.itemTitle || "Item"}": ${e.oldValue ?? "—"} → ${e.newValue ?? "—"}`;
}

/** Full line payload for restore (stored in oldValue/newValue). */
export function snapshotQuotationItemForHistory(item: QuotationItem): string {
  return JSON.stringify({
    item_title: item.item_title,
    item_subtitle: item.item_subtitle,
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
    isWon: item.isWon !== false,
  });
}

export function parseQuotationItemHistorySnapshot(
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
    /* legacy "qty × price" */
  }
  const m = text.match(/^(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)$/i);
  if (m) {
    const quantity = Math.max(1, Math.round(Number(m[1])) || 1);
    const price = Number(m[2]) || 0;
    return { quantity, price, total: quantity * price, item_title: null };
  }
  return null;
}

export function quotationItemAddDiff(item: QuotationItem): QuotationHistoryFieldDiff {
  return {
    quotationItemId: item.id,
    itemTitle: item.item_title,
    changeType: "add",
    fieldName: "snapshot",
    oldValue: null,
    newValue: snapshotQuotationItemForHistory(item),
  };
}

export function quotationItemRemoveDiff(item: QuotationItem): QuotationHistoryFieldDiff {
  return {
    quotationItemId: item.id,
    itemTitle: item.item_title,
    changeType: "remove",
    fieldName: "snapshot",
    oldValue: snapshotQuotationItemForHistory(item),
    newValue: null,
  };
}

export function diffQuotationItemFields(
  existing: QuotationItem,
  incoming: any
): QuotationHistoryFieldDiff[] {
  const diffs: QuotationHistoryFieldDiff[] = [];
  const title = existing.item_title || "Item";
  const id = existing.id;
  const push = (fieldName: string, oldValue: unknown, newValue: unknown) => {
    const o = str(oldValue);
    const n = str(newValue);
    if (o === n) return;
    diffs.push({
      quotationItemId: id,
      itemTitle: title,
      changeType: "update",
      fieldName,
      oldValue: o,
      newValue: n,
    });
  };

  const nextQty = Math.max(1, parseInt(String(incoming.quantity), 10) || 1);
  push("quantity", existing.quantity, nextQty);
  push("price", money(existing.price), money(incoming.price));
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
    push("itemTitle", existing.item_title, incoming.itemTitle ?? incoming.item_title);
  }
  return diffs;
}

/** Won / partially won lines that are already accepted stay locked for qty, price, and markup. */
export async function getQuotationItemIdsLockedForPricing(
  quotationId: number,
  itemIds: number[]
): Promise<Set<number>> {
  const locked = new Set<number>();
  if (!itemIds.length) return locked;
  const quotation = await AppDataSource.getRepository(Quotation).findOne({
    where: { id: quotationId },
    relations: ["items"],
  });
  if (!quotation) return locked;
  const status = String(quotation.status || "").toLowerCase().trim();
  if (!ACCEPTED_LINE_LOCK_STATUSES.has(status)) return locked;
  const wanted = new Set(itemIds.map((id) => Number(id)));
  for (const item of quotation.items || []) {
    if (!wanted.has(Number(item.id))) continue;
    if (item.isWon !== false) locked.add(Number(item.id));
  }
  return locked;
}

export async function listQuotationEditHistory(quotationId: number) {
  const rows = await AppDataSource.getRepository(QuotationItemEditHistory).find({
    where: { quotationId },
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
    if (row.changeType === "restore" && row.fieldName === QUOTE_RESTORED_FROM_FIELD && row.oldValue) {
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
        .filter((e) => !(e.changeType === "restore" && e.fieldName === QUOTE_RESTORED_FROM_FIELD))
        .map((e) => ({
        id: e.id,
        quotationItemId: e.quotationItemId,
        itemTitle: e.itemTitle,
        changeType: e.changeType,
        fieldName: e.fieldName,
        oldValue: e.oldValue,
        newValue: e.newValue,
      })),
    };
  });
}

/**
 * Record that a history version was applied to the form (draft restore).
 * Does not mutate quotation data — only appends restore markers to Activity.
 */
export async function logQuotationRestoreApplied(args: {
  quotationId: number;
  versionGroupId: string;
  updatedBy?: string | null;
  updatedByUserId?: number | null;
}): Promise<{ ok: true; logged: number } | { ok: false; message: string }> {
  const histRepo = AppDataSource.getRepository(QuotationItemEditHistory);
  const source = await histRepo.find({
    where: { quotationId: args.quotationId, versionGroupId: args.versionGroupId },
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
      quotationId: args.quotationId,
      changeType: "restore",
      fieldName: QUOTE_RESTORED_FROM_FIELD,
      oldValue: args.versionGroupId,
    },
  });
  if (alreadyRestored) {
    return { ok: false, message: "This history entry has already been restored." };
  }

  const diffs: QuotationHistoryFieldDiff[] = [
    {
      quotationItemId: null,
      itemTitle: null,
      changeType: "restore",
      fieldName: QUOTE_RESTORED_FROM_FIELD,
      oldValue: args.versionGroupId,
      newValue: null,
    },
  ];
  for (const e of source) {
    if (e.changeType === "restore") continue;
    if (e.changeType === "add") {
      diffs.push({
        quotationItemId: e.quotationItemId,
        itemTitle: e.itemTitle,
        changeType: "restore",
        fieldName: "add",
        oldValue: e.newValue,
        newValue: null,
      });
    } else if (e.changeType === "remove") {
      diffs.push({
        quotationItemId: e.quotationItemId,
        itemTitle: e.itemTitle,
        changeType: "restore",
        fieldName: "remove",
        oldValue: null,
        newValue: e.oldValue,
      });
    } else if (e.changeType === "update" && e.fieldName) {
      diffs.push({
        quotationItemId: e.quotationItemId,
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

  await logQuotationItemEditHistory({
    quotationId: args.quotationId,
    diffs,
    updatedBy: args.updatedBy ?? null,
    updatedByUserId: args.updatedByUserId ?? null,
  });

  return { ok: true, logged: diffs.length };
}

/**
 * Restore field values from a version group.
 * Accepted lines on a Won / Partially Won quotation keep quantity, price, and markup.
 */
export async function restoreQuotationEditVersion(args: {
  quotationId: number;
  versionGroupId: string;
  updatedBy?: string | null;
  updatedByUserId?: number | null;
}): Promise<{ ok: true; restored: number } | { ok: false; message: string }> {
  const histRepo = AppDataSource.getRepository(QuotationItemEditHistory);

  const entries = await histRepo.find({
    where: { quotationId: args.quotationId, versionGroupId: args.versionGroupId },
    order: { id: "ASC" },
  });
  if (!entries.length) {
    return { ok: false, message: "History version not found." };
  }

  const affectedItemIds = entries
    .map((e) => (e.quotationItemId != null ? Number(e.quotationItemId) : null))
    .filter((n): n is number => n != null && Number.isFinite(n));
  const lockedIds = await getQuotationItemIdsLockedForPricing(args.quotationId, affectedItemIds);

  for (const e of entries) {
    const itemId = e.quotationItemId != null ? Number(e.quotationItemId) : null;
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
        message: `Cannot restore: "${e.itemTitle || "Item"}" is already accepted. Quantity, price, and markup stay locked on accepted lines.`,
      };
    }
  }

  const restoreDiffs: QuotationHistoryFieldDiff[] = [];
  let restored = 0;

  await AppDataSource.manager.transaction(async (manager) => {
    const items = manager.getRepository(QuotationItem);
    const hist = manager.getRepository(QuotationItemEditHistory);
    const quoteRepo = manager.getRepository(Quotation);
    const quotation = await quoteRepo.findOne({ where: { id: args.quotationId } });
    if (!quotation) {
      throw new Error("Quotation not found.");
    }

    for (const e of entries) {
      // Undo add → remove the line if it still exists
      if (e.changeType === "add" && e.quotationItemId != null) {
        const item = await items.findOne({ where: { id: Number(e.quotationItemId) } });
        if (!item) continue;
        if (lockedIds.has(item.id)) {
          throw new Error(
            `Cannot restore: "${item.item_title || "Item"}" is already accepted and cannot be removed.`
          );
        }
        const snap = snapshotQuotationItemForHistory(item);
        await items.remove(item);
        restored += 1;
        restoreDiffs.push({
          quotationItemId: Number(e.quotationItemId),
          itemTitle: e.itemTitle || item.item_title,
          changeType: "restore",
          fieldName: "snapshot",
          oldValue: snap,
          newValue: null,
        });
        continue;
      }

      // Undo remove → recreate the line from snapshot
      if (e.changeType === "remove") {
        const snap = parseQuotationItemHistorySnapshot(e.oldValue);
        if (!snap) continue;
        const existing =
          e.quotationItemId != null
            ? await items.findOne({ where: { id: Number(e.quotationItemId) } })
            : null;
        if (existing) continue; // already present

        const qty = Math.max(1, parseInt(String(snap.quantity ?? 1), 10) || 1);
        const price = Number(snap.price) || 0;
        const title =
          String(snap.item_title || e.itemTitle || "Item").trim() || "Item";
        const created = items.create({
          quotation,
          item_title: title,
          item_subtitle: (snap.item_subtitle as string) || "",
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
          isWon: snap.isWon !== false,
        });
        const saved = await items.save(created);
        restored += 1;
        restoreDiffs.push({
          quotationItemId: saved.id,
          itemTitle: saved.item_title,
          changeType: "restore",
          fieldName: "snapshot",
          oldValue: null,
          newValue: snapshotQuotationItemForHistory(saved),
        });
        continue;
      }

      if (e.changeType !== "update" || !e.fieldName) continue;

      if (e.quotationItemId == null && quotation) {
        const field = e.fieldName;
        if (!QUOTE_RESTORE_FIELDS.has(field)) continue;
        const before = (quotation as any)[field];
        if (field === "currency_code") quotation.currency_code = e.oldValue || quotation.currency_code;
        else if (field === "priority") quotation.priority = e.oldValue || quotation.priority;
        else if (field === "status") quotation.status = e.oldValue || quotation.status;
        else if (field === "payment_terms") quotation.payment_terms = e.oldValue ?? quotation.payment_terms;
        else if (field === "sales_person") quotation.sales_person = e.oldValue ?? quotation.sales_person;
        else if (field === "customer_po") quotation.customer_po = e.oldValue ?? quotation.customer_po;
        else continue;

        await quoteRepo.save(quotation);
        restored += 1;
        restoreDiffs.push({
          quotationItemId: null,
          itemTitle: null,
          changeType: "restore",
          fieldName: field,
          oldValue: str(before),
          newValue: e.oldValue,
        });
        continue;
      }

      if (e.quotationItemId == null || !e.fieldName) continue;
      const item = await items.findOne({ where: { id: Number(e.quotationItemId) } });
      if (!item) continue;

      const field = e.fieldName;
      const before = (item as any)[field === "itemTitle" ? "item_title" : field];
      if (field === "quantity") item.quantity = Math.max(1, parseInt(String(e.oldValue), 10) || 1);
      else if (field === "price") item.price = Number(e.oldValue) || 0;
      else if (field === "markup_pct")
        item.markup_pct = e.oldValue != null && e.oldValue !== "" ? Number(e.oldValue) : null;
      else if (field === "lead_time") item.lead_time = e.oldValue;
      else if (field === "itemTitle") item.item_title = e.oldValue || item.item_title;
      else continue;

      item.total = Number(item.price) * Number(item.quantity);
      await items.save(item);
      restored += 1;
      restoreDiffs.push({
        quotationItemId: item.id,
        itemTitle: item.item_title,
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
            quotationId: args.quotationId,
            versionGroupId,
            quotationItemId: d.quotationItemId,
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
