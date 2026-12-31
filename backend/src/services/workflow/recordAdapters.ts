/**
 * How the task engine reads each kind of record: its label, whether it is closed,
 * and the state that decides whether each tagged part is finished.
 * Add a screen here, mark it "full" in sectionCatalog, and the engine handles the rest.
 */
import { In } from "typeorm";
import { AppDataSource } from "../../config/data-source";
import { Quotation } from "../../entity/Quotation";
import { QuotationItem } from "../../entity/QuotationItem";
import { SalesOrder } from "../../entity/SalesOrder";
import { SalesOrderItem } from "../../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../../entity/SalesOrderItemJob";
import { DespatchNote } from "../../entity/DespatchNote";
import { CertificateOfConformity } from "../../entity/CertificateOfConformity";
import { quotationWorkflowFieldSnapshot } from "./quotationWorkflowFields";
import { salesOrderWorkflowFieldSnapshot } from "./salesOrderWorkflowFields";
import { PurchaseOrder } from "../../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../../entity/PurchaseOrderItem";
import { purchaseOrderWorkflowFieldSnapshot } from "./purchaseOrderWorkflowFields";
import { Contract } from "../../entity/Contract";
import { loadWorkflowEntity } from "./entityWorkflowLoader";
import { CONTRACT_REVIEWS, contractReviewStep, contractTagSnapshot } from "./contractWorkflowFields";
import type { RecordState, StepState } from "./tagRuleResolver";
import { Customer } from "../../entity/Customer";
import { Vendor } from "../../entity/Vendor";
import { RFQ } from "../../entity/RFQ";
import { customerTagSnapshot, rfqTagSnapshot, vendorTagSnapshot } from "./recordTagCheck";
import { isVendorNdaRequiredEnabled } from "../../config/vendorNdaFlags";
import { isVendorEligibleForPurchase } from "../vendorNdaEligibility.service";

export type LoadedRecord = {
  label: string;
  subtitle: string | null;
  closed: boolean;
  state: RecordState;
  /** The customer, for spotting details copied from it. */
  customer?: Record<string, any> | null;
};

export type RecordAdapter = {
  loadOne(id: number): Promise<LoadedRecord | null>;
  /** Every record that can still have open work. */
  loadOpen(): Promise<Array<{ id: number; record: LoadedRecord }>>;
  /** Where "Open" takes you. */
  url(id: number, sectionKey?: string): string;
};

const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[\s_-]+/g, "");
const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";
const withSection = (base: string, sectionKey?: string) =>
  sectionKey && sectionKey !== "_full_page" ? `${base}?section=${encodeURIComponent(sectionKey)}` : base;

/* ------------------------------- quotation ------------------------------- */

const Q_SENT = new Set(["sent", "won", "partially won", "approved", "completed"]);
const Q_CLOSED = new Set([...Q_SENT, "lost", "rejected", "cancelled"]);

async function countQuotationItems(ids: number[]): Promise<Map<number, number>> {
  if (!ids.length) return new Map();
  const rows: Array<{ id: number; n: string }> = await AppDataSource.getRepository(QuotationItem)
    .createQueryBuilder("qi")
    .select("qi.quotation_id", "id")
    .addSelect("COUNT(*)", "n")
    .where("qi.quotation_id IN (:...ids)", { ids })
    .andWhere("COALESCE(qi.item_subtitle, '') <> :skip", { skip: ADDITIONAL_COST_SENTINEL })
    .groupBy("qi.quotation_id")
    .getRawMany();
  return new Map(rows.map((r) => [Number(r.id), Number(r.n)]));
}

function describeQuotation(q: Quotation, itemCount: number): LoadedRecord {
  const status = String(q.status || "").toLowerCase().trim();
  return {
    label: `Quotation ${q.quotation_number || `#${q.id}`}`,
    subtitle: q.customer_name || null,
    closed: Q_CLOSED.has(status),
    customer: q.customer,
    state: { values: { ...quotationWorkflowFieldSnapshot(q), items: itemCount }, sent: Q_SENT.has(status) },
  };
}

const quotationAdapter: RecordAdapter = {
  async loadOne(id) {
    const q = await AppDataSource.getRepository(Quotation).findOne({ where: { id }, relations: ["customer"] });
    if (!q) return null;
    const counts = await countQuotationItems([id]);
    return describeQuotation(q, counts.get(id) || 0);
  },
  async loadOpen() {
    const list = await AppDataSource.getRepository(Quotation)
      .createQueryBuilder("q")
      .leftJoinAndSelect("q.customer", "customer")
      .where("LOWER(TRIM(COALESCE(q.status, ''))) NOT IN (:...closed)", { closed: [...Q_CLOSED] })
      .getMany();
    const counts = await countQuotationItems(list.map((q) => q.id));
    return list.map((q) => ({ id: q.id, record: describeQuotation(q, counts.get(q.id) || 0) }));
  },
  url(id, sectionKey) {
    const base = `/quotations/edit/${id}`;
    return sectionKey === "quotation_send" ? `${base}/email` : withSection(base, sectionKey);
  },
};

/* ------------------------------- sales order ------------------------------- */

const SO_CLOSED = new Set(["cancelled", "canceled", "completed", "delivered"]);

type SoExtras = {
  lines: SalesOrderItem[];
  jobbedLineIds: Set<number>;
  despatchNotes: Array<{ id: number; number: string }>;
  cocNoteIds: Set<number>;
};

async function loadSalesOrderExtras(ids: number[]): Promise<Map<number, SoExtras>> {
  const out = new Map<number, SoExtras>();
  if (!ids.length) return out;
  for (const id of ids) out.set(id, { lines: [], jobbedLineIds: new Set(), despatchNotes: [], cocNoteIds: new Set() });

  const lines = await AppDataSource.getRepository(SalesOrderItem)
    .createQueryBuilder("i")
    .leftJoin("i.salesOrder", "so")
    .addSelect("so.id")
    .where("so.id IN (:...ids)", { ids })
    .andWhere("COALESCE(i.itemSubtitle, '') <> :skip", { skip: ADDITIONAL_COST_SENTINEL })
    .orderBy("i.id", "ASC")
    .getMany();
  const lineToOrder = new Map<number, number>();
  for (const l of lines) {
    const soId = (l as any).salesOrder?.id as number | undefined;
    if (!soId) continue;
    lineToOrder.set(l.id, soId);
    out.get(soId)!.lines.push(l);
  }

  if (lineToOrder.size) {
    const jobs: Array<{ lineId: number }> = await AppDataSource.getRepository(SalesOrderItemJob)
      .createQueryBuilder("j")
      .select("j.sales_order_item_id", "lineId")
      .where("j.sales_order_item_id IN (:...lineIds)", { lineIds: [...lineToOrder.keys()] })
      .andWhere("LOWER(COALESCE(j.status, '')) NOT IN (:...dead)", { dead: ["cancelled", "canceled"] })
      .getRawMany();
    for (const j of jobs) {
      const soId = lineToOrder.get(Number(j.lineId));
      if (soId) out.get(soId)!.jobbedLineIds.add(Number(j.lineId));
    }
  }

  const notes = await AppDataSource.getRepository(DespatchNote).find({
    where: { salesOrderId: In(ids) },
    select: ["id", "salesOrderId", "despatchNumber"],
    order: { id: "ASC" },
  });
  for (const n of notes) out.get(n.salesOrderId)?.despatchNotes.push({ id: n.id, number: n.despatchNumber || `#${n.id}` });

  const cocs = await AppDataSource.getRepository(CertificateOfConformity).find({
    where: { salesOrderId: In(ids) },
    select: ["id", "salesOrderId", "despatchNoteId", "status"],
  });
  for (const c of cocs) {
    if (norm(c.status) === "void" || norm(c.status) === "cancelled") continue;
    out.get(c.salesOrderId)?.cocNoteIds.add(c.despatchNoteId);
  }
  return out;
}

const lineName = (l: SalesOrderItem, i: number) => `Line ${i + 1}: ${String(l.itemTitle || "Item").slice(0, 40)}`;

/** Every line has a job, or is fully covered from finished-goods stock. */
function jobsStep(x: SoExtras): StepState | null {
  if (!x.lines.length) return null;
  const missing = x.lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => norm(l.fulfillment_mode) !== "stockreserved" && !x.jobbedLineIds.has(l.id))
    .map(({ l, i }) => lineName(l, i));
  return { done: missing.length === 0, missing };
}

/** Finished when the whole order has shipped. */
function despatchStep(so: SalesOrder, x: SoExtras): StepState | null {
  if (!x.lines.length) return null;
  const shipped = norm(so.shipped_status);
  if (shipped === "shipped") return { done: true, missing: [] };
  return { done: false, missing: [shipped === "partial" ? "Partly shipped" : "Not shipped yet"] };
}

/** Every despatch note has its CoC. No task until there is a despatch note. */
function cocStep(x: SoExtras): StepState | null {
  if (!x.despatchNotes.length) return null;
  const missing = x.despatchNotes.filter((n) => !x.cocNoteIds.has(n.id)).map((n) => `CoC for ${n.number}`);
  return { done: missing.length === 0, missing };
}

function describeSalesOrder(so: SalesOrder, x: SoExtras): LoadedRecord {
  return {
    label: `Sales Order ${so.sales_order_number || `#${so.id}`}`,
    subtitle: so.customer_name || null,
    closed: SO_CLOSED.has(norm(so.status)) || Boolean(so.is_blank_so),
    customer: so.customer,
    state: {
      values: { ...salesOrderWorkflowFieldSnapshot({ ...so, items: x.lines }), items: x.lines.length },
      sent: false,
      steps: {
        sales_order_jobs: jobsStep(x),
        sales_order_despatch: despatchStep(so, x),
        sales_order_coc: cocStep(x),
      },
    },
  };
}

const salesOrderAdapter: RecordAdapter = {
  async loadOne(id) {
    const so = await AppDataSource.getRepository(SalesOrder).findOne({ where: { id }, relations: ["customer"] });
    if (!so) return null;
    const extras = await loadSalesOrderExtras([id]);
    return describeSalesOrder(so, extras.get(id)!);
  },
  async loadOpen() {
    const list = await AppDataSource.getRepository(SalesOrder)
      .createQueryBuilder("so")
      .leftJoinAndSelect("so.customer", "customer")
      .where("LOWER(REPLACE(COALESCE(so.status, ''), ' ', '')) NOT IN (:...closed)", { closed: [...SO_CLOSED] })
      .andWhere("so.is_blank_so = 0")
      .getMany();
    const extras = await loadSalesOrderExtras(list.map((s) => s.id));
    return list.map((so) => ({ id: so.id, record: describeSalesOrder(so, extras.get(so.id)!) }));
  },
  url(id, sectionKey) {
    return withSection(`/sales-orders/edit/${id}`, sectionKey);
  },
};

/* ------------------------------- purchase order ------------------------------- */

const PO_NOT_PLACED = new Set(["draft", "pending"]);
const PO_CANCELLED = new Set(["cancelled", "canceled"]);

const poStatusLabel = (po: PurchaseOrder) => {
  const st = String(po.status || "").trim() || "Draft";
  return st.charAt(0).toUpperCase() + st.slice(1);
};

/** Placed with the vendor: moved past Draft / Pending. */
function poStatusStep(po: PurchaseOrder): StepState | null {
  const st = norm(po.status);
  if (PO_CANCELLED.has(st)) return null;
  if (!st || PO_NOT_PLACED.has(st)) return { done: false, missing: [`Still ${poStatusLabel(po)}: set to Ordered`] };
  return { done: true, missing: [] };
}

/** Every line received. No task until the PO is placed. */
function poReceivingStep(po: PurchaseOrder): StepState | null {
  const st = norm(po.status);
  const recv = norm(po.receivingStatus);
  if (!st || PO_NOT_PLACED.has(st) || PO_CANCELLED.has(st)) return null;
  if (st === "received" || recv === "received") return { done: true, missing: [] };
  const partly = st === "partiallyreceived" || recv === "partiallyreceived";
  return { done: false, missing: [partly ? "Partly received: GRN the rest" : "Nothing received yet: create a GRN"] };
}

async function countPurchaseOrderLines(ids: number[]): Promise<Map<number, number>> {
  if (!ids.length) return new Map();
  const rows: Array<{ id: number; n: string }> = await AppDataSource.getRepository(PurchaseOrderItem)
    .createQueryBuilder("i")
    .select("i.po_id", "id")
    .addSelect("COUNT(*)", "n")
    .where("i.po_id IN (:...ids)", { ids })
    .groupBy("i.po_id")
    .getRawMany();
  return new Map(rows.map((r) => [Number(r.id), Number(r.n)]));
}

function describePurchaseOrder(po: PurchaseOrder, lineCount: number): LoadedRecord {
  const party = (po.vendor as any)?.vendorName || (po.customer as any)?.customerName || null;
  return {
    label: `Purchase Order ${po.poNumber || `#${po.id}`}`,
    subtitle: party,
    closed: PO_CANCELLED.has(norm(po.status)),
    state: {
      values: { ...purchaseOrderWorkflowFieldSnapshot(po), items: lineCount },
      sent: false,
      steps: { po_status: poStatusStep(po), po_receiving: poReceivingStep(po) },
    },
  };
}

const purchaseOrderAdapter: RecordAdapter = {
  async loadOne(id) {
    const po = await AppDataSource.getRepository(PurchaseOrder).findOne({
      where: { id },
      relations: ["vendor", "customer"],
    });
    if (!po) return null;
    const counts = await countPurchaseOrderLines([id]);
    return describePurchaseOrder(po, counts.get(id) || 0);
  },
  async loadOpen() {
    const list = await AppDataSource.getRepository(PurchaseOrder)
      .createQueryBuilder("po")
      .leftJoinAndSelect("po.vendor", "vendor")
      .leftJoinAndSelect("po.customer", "customer")
      .where("LOWER(COALESCE(po.status, '')) NOT IN (:...done)", { done: ["cancelled", "canceled", "received"] })
      .andWhere("LOWER(COALESCE(po.receiving_status, '')) <> 'received'")
      .getMany();
    const counts = await countPurchaseOrderLines(list.map((p) => p.id));
    return list.map((po) => ({ id: po.id, record: describePurchaseOrder(po, counts.get(po.id) || 0) }));
  },
  url(id, sectionKey) {
    return withSection(`/purchase-orders/edit/${id}`, sectionKey);
  },
};

/* ------------------------------- contract review ------------------------------- */

function contractClosed(c: Record<string, any>): boolean {
  const st = norm(c.status);
  return st === "approved" || st === "rejected" || st === "cancelled" || norm(c.cancellation) === "yes";
}

function describeContract(c: Record<string, any>): LoadedRecord {
  const steps: Record<string, StepState | null> = {};
  for (const r of CONTRACT_REVIEWS) steps[r.section] = contractReviewStep(c, r);
  return {
    label: `Contract Review ${c.contractNo || `#${c.id}`}`,
    subtitle: c.customerName || null,
    closed: contractClosed(c),
    state: { values: contractTagSnapshot(c), sent: false, steps },
  };
}

const contractAdapter: RecordAdapter = {
  async loadOne(id) {
    const c = await loadWorkflowEntity("contract", id);
    return c ? describeContract(c) : null;
  },
  async loadOpen() {
    const ids = await AppDataSource.getRepository(Contract)
      .createQueryBuilder("c")
      .select("c.id", "id")
      .where("LOWER(COALESCE(c.status, '')) NOT IN (:...closed)", { closed: ["approved", "rejected", "cancelled"] })
      .andWhere("LOWER(COALESCE(c.cancellation, '')) <> 'yes'")
      .getRawMany<{ id: number }>();
    const out: Array<{ id: number; record: LoadedRecord }> = [];
    for (const { id } of ids) {
      const c = await loadWorkflowEntity("contract", Number(id));
      if (c) out.push({ id: Number(id), record: describeContract(c) });
    }
    return out;
  },
  url(id, sectionKey) {
    return withSection(`/contracts/edit/${id}`, sectionKey);
  },
};

/* ------------------------------- customer / vendor ------------------------------- */

/** Archived / inactive records have no open work. */
const PARTY_CLOSED = new Set(["inactive", "archived", "blocked", "cancelled", "canceled"]);

function describeCustomer(c: Customer): LoadedRecord {
  return {
    label: `Customer ${c.customerName || `#${c.id}`}`,
    subtitle: c.customerCode || null,
    closed: PARTY_CLOSED.has(norm(c.status)),
    state: { values: customerTagSnapshot(c as any), sent: false },
  };
}

const customerAdapter: RecordAdapter = {
  async loadOne(id) {
    const c = await AppDataSource.getRepository(Customer).findOne({ where: { id } });
    return c ? describeCustomer(c) : null;
  },
  async loadOpen() {
    const list = await AppDataSource.getRepository(Customer)
      .createQueryBuilder("c")
      .where("LOWER(COALESCE(c.status, '')) NOT IN (:...closed)", { closed: [...PARTY_CLOSED] })
      .getMany();
    return list.map((c) => ({ id: c.id, record: describeCustomer(c) }));
  },
  url(id, sectionKey) {
    return withSection(`/customers/edit/${id}`, sectionKey);
  },
};

/** Approved NDA (or grandfathered). No task while NDAs are not required. */
function vendorNdaStep(v: Vendor): StepState | null {
  if (!isVendorNdaRequiredEnabled()) return null;
  if (isVendorEligibleForPurchase(v)) return { done: true, missing: [] };
  const st = String(v.ndaStatus || "").replace(/^nda_/, "").replace(/_/g, " ").trim();
  return { done: false, missing: [st ? `NDA ${st}: approve it` : "NDA not requested yet"] };
}

function describeVendor(v: Vendor): LoadedRecord {
  return {
    label: `Vendor ${v.vendorName || `#${v.id}`}`,
    subtitle: v.vendorCode || null,
    closed: PARTY_CLOSED.has(norm(v.status)),
    state: { values: vendorTagSnapshot(v as any), sent: false, steps: { vendor_nda: vendorNdaStep(v) } },
  };
}

const vendorAdapter: RecordAdapter = {
  async loadOne(id) {
    const v = await AppDataSource.getRepository(Vendor).findOne({ where: { id } });
    return v ? describeVendor(v) : null;
  },
  async loadOpen() {
    const list = await AppDataSource.getRepository(Vendor)
      .createQueryBuilder("v")
      .where("LOWER(COALESCE(v.status, '')) NOT IN (:...closed)", { closed: [...PARTY_CLOSED] })
      .getMany();
    return list.map((v) => ({ id: v.id, record: describeVendor(v) }));
  },
  url(id, sectionKey) {
    return withSection(`/vendors/edit/${id}`, sectionKey);
  },
};

/* ------------------------------- RFQ ------------------------------- */

const RFQ_SENT = new Set(["sent", "answered", "closed", "completed"]);
const RFQ_CLOSED = new Set(["closed", "completed", "cancelled", "canceled"]);

function describeRfq(r: RFQ): LoadedRecord {
  const st = norm(r.status);
  return {
    label: `RFQ ${r.rfqNumber || `#${r.id}`}`,
    subtitle: r.subject || null,
    closed: RFQ_CLOSED.has(st),
    state: { values: rfqTagSnapshot(r as any), sent: RFQ_SENT.has(st) },
  };
}

const rfqAdapter: RecordAdapter = {
  async loadOne(id) {
    const r = await AppDataSource.getRepository(RFQ).findOne({ where: { id } });
    return r ? describeRfq(r) : null;
  },
  async loadOpen() {
    const list = await AppDataSource.getRepository(RFQ)
      .createQueryBuilder("r")
      .where("LOWER(COALESCE(r.status, '')) NOT IN (:...closed)", { closed: [...RFQ_CLOSED] })
      .getMany();
    return list.map((r) => ({ id: r.id, record: describeRfq(r) }));
  },
  url(id, sectionKey) {
    return withSection(`/rfqs/edit/${id}`, sectionKey);
  },
};

/* ------------------------------- registry ------------------------------- */

const ADAPTERS: Record<string, RecordAdapter> = {
  quotation: quotationAdapter,
  sales_order: salesOrderAdapter,
  purchase_order: purchaseOrderAdapter,
  contract: contractAdapter,
  customer: customerAdapter,
  vendor: vendorAdapter,
  rfq: rfqAdapter,
};

export function recordAdapter(entityType: string): RecordAdapter | null {
  return ADAPTERS[entityType] || null;
}

export function registerRecordAdapter(entityType: string, adapter: RecordAdapter) {
  ADAPTERS[entityType] = adapter;
}
