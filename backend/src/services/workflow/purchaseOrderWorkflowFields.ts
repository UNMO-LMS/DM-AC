import type { PurchaseOrder } from "../../entity/PurchaseOrder";

type Line = Record<string, any>;
const pick = (o: Record<string, any>, camel: string, snake: string) => (o[snake] !== undefined ? o[snake] : o[camel]);

/** One comparable string for the PO lines: what someone could change on the Summary card. */
export function canonicalPurchaseOrderLines(lines: Line[] | null | undefined): string {
  if (!Array.isArray(lines) || !lines.length) return "";
  return JSON.stringify(
    lines
      .map((l) => [
        Number(l.id) > 0 ? Number(l.id) : null,
        String(pick(l, "itemNumber", "item_number") ?? "").trim(),
        String(pick(l, "itemDescription", "item_description") ?? "").trim(),
        Number(pick(l, "orderQuantity", "order_quantity")) || 0,
        Math.round((Number(pick(l, "unitPrice", "unit_price")) || 0) * 100) / 100,
      ])
      .sort((a, b) => Number(a[0] ?? 1e12) - Number(b[0] ?? 1e12) || String(a[1]).localeCompare(String(b[1])))
  );
}

function normaliseAttachments(raw: unknown): string {
  if (!Array.isArray(raw) || !raw.length) return "";
  return JSON.stringify(raw.map((a: any) => String(a?.filePath ?? a?.path ?? a?.fileName ?? a?.name ?? "")).sort());
}

const num = (v: unknown) => (v == null || v === "" ? null : Math.round(Number(v) * 100) / 100);
const day = (v: unknown) => {
  if (v == null || v === "") return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString().slice(0, 10);
};

/** Snapshot keys aligned with the purchase order sections in sectionCatalog. Takes the saved PO. */
export function purchaseOrderWorkflowFieldSnapshot(po: Partial<PurchaseOrder> & Record<string, any>): Record<string, unknown> {
  return {
    vendor_id: po.vendorId ?? null,
    customer_id: po.customerId ?? null,
    vendor_phone: po.vendorPhone ?? null,
    quote_ref: po.quoteRef ?? null,
    currency_code: po.currencyCode ?? null,
    po_type: po.poType ?? null,
    priority: po.priority ?? null,
    point_of_contact: po.pointOfContact ?? null,
    vendor_specialty: po.vendorSpecialty ?? null,
    status: po.status ?? null,
    items: canonicalPurchaseOrderLines(po.items as Line[]),
    discount_type: po.discountType ?? null,
    discount_value: num(po.discountValue),
    certifications_charge: num(po.certificationsCharge),
    shipping_cost: num(po.shippingCost),
    include_tax: po.includeTax == null ? null : Boolean(po.includeTax),
    required_documentation: po.requiredDocumentation ?? null,
    payment_terms: po.paymentTerms ?? null,
    shipping_method: po.shippingMethod ?? null,
    created_date: day(po.createdDate),
    lead_time_days: po.leadTimeDays ?? null,
    vendor_address: po.vendorAddress ?? null,
    ship_to: po.shipTo ?? null,
    bill_to: po.billTo ?? null,
    attachments: normaliseAttachments(po.attachments),
    notes: po.notesToVendor ?? null,
  };
}

/** Request body keys (snake_case, a few camelCase) → PO entity properties. */
const BODY_TO_ENTITY: Record<string, string> = {
  vendor_id: "vendorId",
  customer_id: "customerId",
  vendor_phone: "vendorPhone",
  vendorPhone: "vendorPhone",
  quote_ref: "quoteRef",
  currency_code: "currencyCode",
  po_type: "poType",
  priority: "priority",
  point_of_contact: "pointOfContact",
  vendor_specialty: "vendorSpecialty",
  status: "status",
  discount_type: "discountType",
  discountType: "discountType",
  discount_value: "discountValue",
  discountValue: "discountValue",
  certifications_charge: "certificationsCharge",
  certificationsCharge: "certificationsCharge",
  shipping_cost: "shippingCost",
  shippingCost: "shippingCost",
  include_tax: "includeTax",
  required_documentation: "requiredDocumentation",
  payment_terms: "paymentTerms",
  shipping_method: "shippingMethod",
  created_date: "createdDate",
  lead_time_days: "leadTimeDays",
  vendor_address: "vendorAddress",
  ship_to: "shipTo",
  bill_to: "billTo",
  notes_to_vendor: "notesToVendor",
  items: "items",
  attachments: "attachments",
};

/** The PO as it will be once this update body is applied (fields the body leaves out keep their value). */
export function purchaseOrderAfterUpdate(po: PurchaseOrder, body: Record<string, any>): Record<string, unknown> {
  const merged: Record<string, any> = { ...po };
  for (const [k, v] of Object.entries(body || {})) {
    const prop = BODY_TO_ENTITY[k];
    if (prop && v !== undefined) merged[prop] = v;
  }
  if (merged.discountType !== po.discountType && body?.discount_type !== undefined) {
    merged.discountType = body.discount_type === "percent" ? "percent" : "amount";
  }
  const before = purchaseOrderWorkflowFieldSnapshot(po);
  const after = purchaseOrderWorkflowFieldSnapshot(merged);
  // An empty created date in the body keeps the saved one.
  if (!body?.created_date) after.created_date = before.created_date;
  return after;
}
