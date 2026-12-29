import { Quotation } from "../../entity/Quotation";
import { QuotationItem } from "../../entity/QuotationItem";
import { canonicalLineDocuments } from "../../utils/lineDocuments";
import { canonicalLinePriceTiers } from "../../utils/linePriceTiers";
import { canonicalValue } from "./tagRuleResolver";

/** Snapshot keys aligned with sectionCatalog field names for workflow diffing. */
export function quotationWorkflowFieldSnapshot(q: Quotation): Record<string, unknown> {
  return {
    customer_id: q.customer?.id ?? null,
    customer_name: q.customer_name ?? null,
    customer_phone: q.customer_phone ?? null,
    customer_email: q.customer_email ?? null,
    customer_contact: q.customer_contact ?? null,
    quotation_number: q.quotation_number ?? null,
    sales_person: q.sales_person ?? null,
    status: q.status ?? null,
    priority: q.priority ?? null,
    currency_code: q.currency_code ?? null,
    customer_tier: q.customer_tier ?? null,
    payment_terms: q.payment_terms ?? null,
    billing_address: q.customer_address ?? null,
    notes: q.customer_notes ?? null,
    quoted_date: q.quoted_date ?? null,
    expiration_date: q.expiration_date ?? null,
    rfq_number: q.customer_po ?? null,
    lead_time: q.lead_time ?? null,
    lead_time_days: q.lead_time ?? null,
    shipping_method: q.shipping_method ?? null,
    low_priority_date: q.low_priority_date ?? null,
    moderate_priority_date: q.moderate_priority_date ?? null,
    high_priority_date: q.high_priority_date ?? null,
    discount_type: q.discount_type ?? null,
    discount_value: q.discount_value ?? null,
    certifications_charge: q.certifications_charge ?? null,
    certifications_charge_mode: q.certifications_charge_mode ?? null,
    shipping_cost: q.shipping_cost ?? null,
    shipping_cost_mode: q.shipping_cost_mode ?? null,
    include_tax: q.include_tax ?? null,
    attachments: q.attachments ?? null,
  };
}

/** What a user actually filled in on a new quotation, leaving out copied and default values. */
export function quotationCreateEditedKeys(
  body: Record<string, unknown>,
  customer: Record<string, any>
): string[] {
  const defaults: Record<string, string> = {
    currency_code: "gbp",
    status: "draft",
    priority: "medium",
    discount_type: "amount",
    certifications_charge_mode: "per_item",
    shipping_cost_mode: "per_shipment",
  };
  const snapshot = quotationWorkflowFieldSnapshot({
    ...body,
    customer: { id: Number(body.customer_id) || null },
  } as unknown as Quotation);
  // Set by the form, never typed.
  for (const k of ["sales_person", "quotation_number", "customer_tier", "lead_time", "lead_time_days"]) {
    delete snapshot[k];
  }
  const copied = new Set(quotationCopiedFromCustomerKeys(snapshot, customer));
  return Object.keys(snapshot).filter((k) => {
    const value = canonicalValue(snapshot[k]).toLowerCase();
    if (!value || defaults[k] === value) return false;
    if (["customer_id", "customer_name"].includes(k)) return true;
    return !copied.has(k);
  });
}

/**
 * Keys whose value matches the chosen customer's record: picking a customer filled them in.
 * These are never the user's own edits, so a tag lock does not stop them. The owning tag checks them instead.
 */
export function quotationCopiedFromCustomerKeys(
  snapshot: Record<string, unknown>,
  customer: Record<string, any> | null | undefined
): string[] {
  if (!customer) return [];
  const customerText = JSON.stringify(customer).toLowerCase();
  const customerDigits = String(customer.phoneNo ?? "").replace(/\D/g, "");
  return [...COPIED_FROM_CUSTOMER].filter((k) => {
    const value = canonicalValue(snapshot[k]).toLowerCase();
    if (!value) return false;
    if (k === "customer_phone" && customerDigits && value.replace(/\D/g, "") === customerDigits) return true;
    return value.length > 2 && customerText.includes(JSON.stringify(value).slice(1, -1));
  });
}

const COPIED_FROM_CUSTOMER = new Set([
  "customer_phone",
  "customer_email",
  "customer_contact",
  "payment_terms",
  "billing_address",
  "shipping_method",
  "currency_code",
]);

export type NormalizedQuotationItemRow = {
  item_title: string;
  item_subtitle: string;
  item_id: number | null;
  quantity: number;
  price: number;
  total: number;
  markup_pct?: number | null;
  lead_time: string | null;
  is_subcontracted: boolean;
  vendor_id: number | null;
  subcontract_document: string | null;
  pricing_mode: string | null;
  notes: string | null;
  documents: string | null;
  price_tiers: string | null;
  isWon: boolean;
};

export function normalizeQuotationItemRow(
  item: Partial<QuotationItem> | Record<string, unknown>
): NormalizedQuotationItemRow {
  const raw = item as Record<string, unknown>;
  const pricingModeRaw = String(raw.pricing_mode ?? "").toLowerCase();
  const pricing_mode =
    pricingModeRaw === "manual" ||
    pricingModeRaw === "subcon" ||
    pricingModeRaw === "calculator" ||
    pricingModeRaw === "temporary"
      ? pricingModeRaw
      : null;
  return {
    item_title: String(raw.item_title ?? ""),
    item_subtitle: String(raw.item_subtitle ?? ""),
    item_id:
      raw.itemId != null
        ? Number(raw.itemId)
        : raw.item_id != null
          ? Number(raw.item_id)
          : null,
    quantity: Number(raw.quantity) || 1,
    price: Number(raw.price) || 0,
    total: Number(raw.total ?? raw.price) || 0,
    markup_pct:
      raw.markup_pct != null
        ? Number(raw.markup_pct)
        : raw.markup_percent != null
          ? Number(raw.markup_percent)
          : null,
    lead_time: raw.lead_time != null ? String(raw.lead_time) : raw.leadTime != null ? String(raw.leadTime) : null,
    is_subcontracted: raw.is_subcontracted === true,
    vendor_id: raw.vendor_id != null ? Number(raw.vendor_id) : null,
    subcontract_document:
      raw.subcontract_document != null ? String(raw.subcontract_document) : null,
    pricing_mode,
    notes:
      raw.notes != null
        ? String(raw.notes)
        : raw.item_notes != null
          ? String(raw.item_notes)
          : null,
    documents: canonicalLineDocuments(raw.documents),
    price_tiers: canonicalLinePriceTiers(raw.price_tiers ?? raw.priceTiers),
    isWon: raw.isWon !== false,
  };
}

export function quotationItemRowsEqualExceptNotes(
  left: NormalizedQuotationItemRow[],
  right: NormalizedQuotationItemRow[]
): boolean {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i++) {
    const a = { ...left[i], notes: null };
    const b = { ...right[i], notes: null };
    if (JSON.stringify(a) !== JSON.stringify(b)) return false;
  }
  return true;
}

export function normalizeQuotationItemRows(
  items: Array<Partial<QuotationItem> | Record<string, unknown>>
): NormalizedQuotationItemRow[] {
  return items.map(normalizeQuotationItemRow);
}

export function quotationItemRowsEqual(
  left: NormalizedQuotationItemRow[],
  right: NormalizedQuotationItemRow[]
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
