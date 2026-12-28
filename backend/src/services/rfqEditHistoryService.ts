import { randomUUID } from "crypto";
import { AppDataSource } from "../config/data-source";
import { RFQ } from "../entity/RFQ";
import { resolveActorName } from "./recordHistoryService";

export type RfqSnapshot = {
  scope: string;
  status: string;
  dueDate: string | null;
  items: any[];
  vendors: any[];
  internalNotes: string | null;
  attachments: any[];
  subject: string | null;
  message: string | null;
};

export type RfqHistoryVersion = {
  versionGroupId: string;
  createdAt: string;
  updatedBy: string | null;
  action: string;
  isRestore: boolean;
  alreadyRestored: boolean;
  summaries: string[];
  snapshot: RfqSnapshot;
};

let tableEnsured = false;

async function ensureTable() {
  if (tableEnsured) return;
  await AppDataSource.query(`
    CREATE TABLE IF NOT EXISTS rfq_edit_history (
      id INT AUTO_INCREMENT PRIMARY KEY,
      rfq_id INT NOT NULL,
      version_group_id VARCHAR(36) NOT NULL,
      action VARCHAR(40) NOT NULL DEFAULT 'update',
      updated_by VARCHAR(255) NULL,
      updated_by_user_id INT NULL,
      summaries_json LONGTEXT NOT NULL,
      snapshot_json LONGTEXT NOT NULL,
      restored_from_version_id VARCHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_rfq_edit_history_rfq (rfq_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  tableEnsured = true;
}

function safeParseArray(raw: unknown): any[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function snapshotFromRfq(rfq: Partial<RFQ>): RfqSnapshot {
  return {
    scope: String(rfq.scope || "item"),
    status: String(rfq.status || "Draft"),
    dueDate: rfq.dueDate ?? null,
    items: safeParseArray(rfq.items),
    vendors: safeParseArray(rfq.vendors),
    internalNotes: rfq.internalNotes ?? null,
    attachments: safeParseArray(rfq.attachments),
    subject: rfq.subject ?? null,
    message: rfq.message ?? null,
  };
}

function itemKey(it: any): string {
  return String(it?.itemId ?? it?.id ?? it?.itemName ?? "");
}

function itemLabel(it: any): string {
  return String(it?.itemName || it?.itemTitle || `Item #${it?.itemId ?? "?"}`);
}

export function buildRfqDiffSummaries(prev: RfqSnapshot, next: RfqSnapshot): string[] {
  const summaries: string[] = [];

  if (prev.status !== next.status) {
    summaries.push(`RFQ status: ${prev.status || "—"} → ${next.status || "—"}`);
  }
  if (prev.scope !== next.scope) {
    const label = (s: string) => (s === "inventory" ? "Inventory" : "Item (Make)");
    summaries.push(`RFQ type: ${label(prev.scope)} → ${label(next.scope)}`);
  }
  if ((prev.dueDate || "") !== (next.dueDate || "")) {
    summaries.push(`Due date: ${prev.dueDate || "—"} → ${next.dueDate || "—"}`);
  }

  const prevItems = new Map(prev.items.map((it) => [itemKey(it), it]));
  const nextItems = new Map(next.items.map((it) => [itemKey(it), it]));

  for (const [k, n] of nextItems) {
    const p = prevItems.get(k);
    const name = itemLabel(n);
    if (!p) {
      summaries.push(`Added "${name}"`);
      continue;
    }
    if (Number(p.qty ?? 1) !== Number(n.qty ?? 1)) {
      summaries.push(`Qty on "${name}": ${p.qty ?? 1} → ${n.qty ?? 1}`);
    }
    const pPrice = p.targetPrice != null && p.targetPrice !== "" ? Number(p.targetPrice).toFixed(2) : "—";
    const nPrice = n.targetPrice != null && n.targetPrice !== "" ? Number(n.targetPrice).toFixed(2) : "—";
    if (pPrice !== nPrice) {
      summaries.push(`Target price on "${name}": ${pPrice} → ${nPrice}`);
    }
    if ((p.leadTime || "") !== (n.leadTime || "")) {
      summaries.push(`Lead time on "${name}": ${p.leadTime || "—"} → ${n.leadTime || "—"}`);
    }
  }
  for (const [k, p] of prevItems) {
    if (!nextItems.has(k)) {
      summaries.push(`Removed "${itemLabel(p)}"`);
    }
  }

  const prevVendorIds = new Set(prev.vendors.map((v: any) => String(typeof v === "object" ? v?.id : v)));
  const nextVendorIds = new Set(next.vendors.map((v: any) => String(typeof v === "object" ? v?.id : v)));
  const addedVendors = [...nextVendorIds].filter((id) => !prevVendorIds.has(id)).length;
  const removedVendors = [...prevVendorIds].filter((id) => !nextVendorIds.has(id)).length;
  if (addedVendors > 0 || removedVendors > 0) {
    summaries.push(`Vendors: ${prevVendorIds.size} → ${nextVendorIds.size}`);
  }

  if ((prev.internalNotes || "") !== (next.internalNotes || "")) {
    summaries.push("Updated internal notes");
  }
  if (JSON.stringify(prev.attachments) !== JSON.stringify(next.attachments)) {
    summaries.push(`Attachments: ${prev.attachments.length} → ${next.attachments.length}`);
  }
  if ((prev.subject || "") !== (next.subject || "") || (prev.message || "") !== (next.message || "")) {
    summaries.push("Updated email subject/body");
  }

  return summaries;
}

export async function logRfqEditHistory(args: {
  rfqId: number;
  summaries: string[];
  snapshot: RfqSnapshot;
  action?: "create" | "update" | "send" | "restore";
  updatedBy?: string | null;
  updatedByUserId?: number | null;
  restoredFromVersionId?: string | null;
}): Promise<string | null> {
  if (!args.rfqId || !args.summaries.length) return null;
  await ensureTable();
  const versionGroupId = randomUUID();
  const actor = await resolveActorName(args.updatedByUserId ?? null, args.updatedBy);
  await AppDataSource.query(
    `INSERT INTO rfq_edit_history (rfq_id, version_group_id, action, updated_by, updated_by_user_id, summaries_json, snapshot_json, restored_from_version_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      args.rfqId,
      versionGroupId,
      args.action || "update",
      actor,
      args.updatedByUserId ?? null,
      JSON.stringify(args.summaries),
      JSON.stringify(args.snapshot),
      args.restoredFromVersionId ?? null,
    ]
  );
  return versionGroupId;
}

export async function listRfqEditHistory(rfqId: number): Promise<RfqHistoryVersion[]> {
  await ensureTable();
  const rows: any[] = await AppDataSource.query(
    `SELECT id, rfq_id, version_group_id, action, updated_by, summaries_json, snapshot_json, restored_from_version_id, created_at
     FROM rfq_edit_history
     WHERE rfq_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 100`,
    [rfqId]
  );

  const restoredIds = new Set(
    rows
      .map((r) => r.restored_from_version_id)
      .filter((v): v is string => typeof v === "string" && v.length > 0)
  );

  return rows.map((r) => {
    let summaries: string[] = [];
    let snapshot: RfqSnapshot = snapshotFromRfq({});
    try {
      summaries = JSON.parse(r.summaries_json || "[]");
    } catch {
      summaries = [];
    }
    try {
      snapshot = JSON.parse(r.snapshot_json || "{}");
    } catch {
      snapshot = snapshotFromRfq({});
    }
    return {
      versionGroupId: r.version_group_id,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      updatedBy: r.updated_by || null,
      action: r.action || "update",
      isRestore: r.action === "restore",
      alreadyRestored: restoredIds.has(r.version_group_id),
      summaries,
      snapshot,
    };
  });
}

export async function markRfqEditHistoryRestored(args: {
  rfqId: number;
  versionGroupId: string;
  updatedByUserId?: number | null;
}): Promise<{ logged: boolean; versions: RfqHistoryVersion[] }> {
  await ensureTable();
  const rows: any[] = await AppDataSource.query(
    `SELECT version_group_id, summaries_json, snapshot_json FROM rfq_edit_history WHERE rfq_id = ? AND version_group_id = ? LIMIT 1`,
    [args.rfqId, args.versionGroupId]
  );
  if (!rows.length) {
    return { logged: false, versions: await listRfqEditHistory(args.rfqId) };
  }
  const target = rows[0];
  let targetSummaries: string[] = [];
  let targetSnapshot: RfqSnapshot = snapshotFromRfq({});
  try {
    targetSummaries = JSON.parse(target.summaries_json || "[]");
  } catch {}
  try {
    targetSnapshot = JSON.parse(target.snapshot_json || "{}");
  } catch {}

  await logRfqEditHistory({
    rfqId: args.rfqId,
    action: "restore",
    updatedByUserId: args.updatedByUserId ?? null,
    summaries: targetSummaries.length ? [`Restored: ${targetSummaries[0]}`] : ["Restored previous version"],
    snapshot: targetSnapshot,
    restoredFromVersionId: args.versionGroupId,
  });

  return { logged: true, versions: await listRfqEditHistory(args.rfqId) };
}
