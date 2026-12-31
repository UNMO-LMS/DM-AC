/**
 * Workflow tags for Customer, Vendor and RFQ screens (task engine, "full" support).
 * Each screen has a snapshot of the keys its sections own (see sectionCatalog); a save compares
 * the record before and after, checks tagged keys (Lock = nothing saved), then syncs My Work tasks.
 */
import { runWorkflowAfterSave } from "./runWorkflowAfterSave";
import { usesTaskEngine, type WorkflowEntityType } from "./sectionCatalog";
import { changedSnapshotKeys, type EditFinding } from "./tagRuleResolver";
import { checkEdit, lockMessage } from "./workflowTaskEngine";

type Rec = Record<string, any>;

const text = (v: unknown) => {
  if (v == null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};
const num = (v: unknown) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

/** Arrays saved as JSON text in one column, read either way. */
function parseList(raw: unknown): any[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function filesKey(raw: unknown): string {
  const list = parseList(raw)
    .map((a: any) => String(a?.filePath ?? a?.path ?? a?.url ?? a?.fileName ?? a?.name ?? (typeof a === "string" ? a : "")))
    .filter(Boolean)
    .sort();
  return list.length ? JSON.stringify(list) : "";
}

/** The saved address marked as primary billing (the Shipping card owns the rest). */
function addressesKey(raw: unknown): string {
  const billing = parseList(raw).find((a: any) => Boolean(a?.primaryBilling));
  if (!billing) return "";
  const { primaryShipping, primaryBilling, id, ...rest } = billing || {};
  void primaryShipping;
  void primaryBilling;
  void id;
  return JSON.stringify(rest);
}

function contactsKey(raw: unknown): string {
  const list = parseList(raw);
  return list.length ? JSON.stringify(list) : "";
}

function phonesKey(phoneNo: unknown, phoneNumbers: unknown): string | null {
  const list = parseList(phoneNumbers)
    .map((p: any) => String(p?.number ?? "").trim())
    .filter(Boolean);
  if (list.length) return JSON.stringify(list);
  return text(phoneNo);
}

/* ------------------------------- snapshots ------------------------------- */

export function customerTagSnapshot(c: Rec): Record<string, unknown> {
  return {
    customer_name: text(c.customerName),
    customer_tier: text(c.customerTier),
    phone: phonesKey(c.phoneNo, c.phoneNumbers),
    email: text(c.emailAddress),
    keyword: text(c.industry),
    currency_code: text(c.currencyCode),
    credit_limit: num(c.creditLimit),
    payment_terms: text(c.paymentTerms),
    shipping_method: text(c.shippingMethod),
    status: text(c.status),
    notes: text(c.notes),
    attachments: filesKey(c.attachments),
    billing_address: text(c.billingAddress),
    addresses: addressesKey(c.savedAddresses),
    contacts: contactsKey(c.pointsOfContact),
    shipping_address: text(c.shippingAddress),
  };
}

export function vendorTagSnapshot(v: Rec): Record<string, unknown> {
  return {
    vendor_name: text(v.vendorName),
    phone: phonesKey(v.phoneNo, v.phoneNumbers),
    email: text(v.emailAddress),
    shipping_method: text(v.shippingMethod),
    payment_terms: text(v.paymentTerms),
    speciality: text(v.speciality),
    lead_time_days: num(v.lead_time_days),
    credit_limit: num(v.creditLimit),
    vendor_address: text(v.address),
    status: text(v.status),
    notes: text(v.notes),
    nda_status: text(v.ndaStatus),
    attachments: filesKey(v.attachments),
    billing_address: text(v.billingAddress),
    addresses: addressesKey(v.savedAddresses),
    contacts: contactsKey(v.pointsOfContact),
    shipping_address: text(v.shippingAddress),
  };
}

function rfqItemsKey(raw: unknown): string {
  const list = parseList(raw);
  return list.length ? JSON.stringify(list) : "";
}

export function rfqTagSnapshot(r: Rec): Record<string, unknown> {
  return {
    rfq_type: text(r.scope),
    due_date: text(r.dueDate),
    status: text(r.status),
    items: rfqItemsKey(r.items),
    vendors: rfqItemsKey(r.vendors),
    attachments: filesKey(r.attachments),
    internal_notes: text(r.internalNotes),
    subject: text(r.subject),
    message: text(r.message),
  };
}

const SNAPSHOT: Partial<Record<WorkflowEntityType, (r: Rec) => Record<string, unknown>>> = {
  customer: customerTagSnapshot,
  vendor: vendorTagSnapshot,
  rfq: rfqTagSnapshot,
};

/* ------------------------------- save check ------------------------------- */

export type RecordTagCheck = { lock: string | null; findings: EditFinding[]; editedKeys: string[] };
const NONE: RecordTagCheck = { lock: null, findings: [], editedKeys: [] };

/**
 * Call before writing. `before` is the saved record, `after` the same record with this save applied
 * (entity property names). A lock message means nothing should be saved (answer 403 TAG_LOCKED).
 */
export async function checkRecordSave(params: {
  entityType: "customer" | "vendor" | "rfq";
  entityId: number | null | undefined;
  before: Rec | null | undefined;
  after: Rec;
  userId: number | null;
  /** Actions that belong to a section without changing a field (e.g. emailing the RFQ). */
  touchedSections?: string[];
}): Promise<RecordTagCheck> {
  const { entityType, entityId, before, after, userId, touchedSections = [] } = params;
  const snap = SNAPSHOT[entityType];
  if (!snap || !entityId || !before || !usesTaskEngine(entityType)) return NONE;
  const editedKeys = changedSnapshotKeys(snap(before), snap(after));
  if (!editedKeys.length && !touchedSections.length) return NONE;
  const findings = await checkEdit({ entityType, entityId, changedKeys: editedKeys, userId, touchedSections });
  return { lock: lockMessage(entityType, findings), findings, editedKeys };
}

/** Call after the save (also after create): reports out-of-tag edits and brings tasks up to date. */
export async function afterRecordSave(params: {
  entityType: "customer" | "vendor" | "rfq";
  entityId: number;
  label: string;
  userId: number | null;
  userRole?: string;
  check?: RecordTagCheck;
}): Promise<string[]> {
  try {
    const wf = await runWorkflowAfterSave({
      entityType: params.entityType,
      entityId: params.entityId,
      changedFields: [],
      findings: params.check?.findings || [],
      recordLabel: params.label,
      userId: params.userId,
      userRole: params.userRole,
      editedKeys: params.check?.editedKeys,
    });
    return wf.violations;
  } catch (err) {
    console.warn(`[Workflow] ${params.entityType} after-save failed`, err);
    return [];
  }
}

/** Call after a delete. */
export async function afterRecordDelete(entityType: "customer" | "vendor" | "rfq", entityId: number): Promise<void> {
  try {
    const { deleteRecordTasks } = await import("./workflowTaskEngine");
    await deleteRecordTasks(entityType, entityId);
  } catch (err) {
    console.warn(`[Workflow] ${entityType} task cleanup failed`, err);
  }
}
