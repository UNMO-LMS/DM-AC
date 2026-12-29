import type { SalesOrder } from "../../entity/SalesOrder";

type Line = Record<string, any>;

/** One comparable string for the line items: what someone could change on the Summary card. */
export function canonicalSalesOrderLines(lines: Line[] | null | undefined): string {
  if (!Array.isArray(lines) || !lines.length) return "";
  return JSON.stringify(
    lines
      .map((l) => [
        l.id ?? null,
        String(l.itemTitle ?? l.item_title ?? "").trim(),
        l.itemId ?? null,
        Number(l.quantity) || 0,
        Math.round((Number(l.price) || 0) * 100) / 100,
        l.markup_pct == null || l.markup_pct === "" ? null : Number(l.markup_pct),
      ])
      .sort((a, b) => Number(a[0] ?? 1e12) - Number(b[0] ?? 1e12))
  );
}

/**
 * Snapshot keys aligned with the sales order sections in sectionCatalog.
 * Takes the saved entity, or the entity with a request body laid over it.
 */
export function salesOrderWorkflowFieldSnapshot(so: Partial<SalesOrder> & Record<string, any>): Record<string, unknown> {
  return {
    customer_id: so.customer?.id ?? so.customer_id ?? null,
    customer_name: so.customer_name ?? null,
    customer_phone: so.customer_phone ?? null,
    customer_email: so.customer_email ?? null,
    customer_contact: so.customer_contact ?? null,
    sales_order_number: so.sales_order_number ?? null,
    sales_person: so.sales_person ?? null,
    status: so.status ?? null,
    priority: so.priority ?? null,
    currency_code: so.currency_code ?? null,
    customer_po: so.customer_po ?? null,
    payment_terms: so.payment_terms ?? null,
    billing_address: so.customer_address ?? null,
    shipping_method: so.shipping_method ?? null,
    notes: so.customer_notes ?? null,
    discount_type: so.discount_type ?? null,
    discount_value: so.discount_value ?? null,
    certifications_charge: so.certifications_charge ?? null,
    certifications_charge_mode: so.certifications_charge_mode ?? null,
    shipping_cost: so.shipping_cost ?? null,
    shipping_cost_mode: so.shipping_cost_mode ?? null,
    include_tax: so.include_tax ?? null,
    attachments: normaliseAttachments(so.attachments),
    items: canonicalSalesOrderLines(so.items as Line[]),
  };
}

/** The order as it will be once this update body is applied (fields the body leaves out keep their value). */
export function salesOrderAfterUpdate(order: SalesOrder, body: Record<string, any>): Record<string, unknown> {
  const merged: Record<string, any> = { ...order };
  for (const [k, v] of Object.entries(body || {})) if (v !== undefined) merged[k] = v;
  if (body?.customer_id !== undefined) merged.customer = { id: Number(body.customer_id) || null };
  return salesOrderWorkflowFieldSnapshot(merged);
}

function normaliseAttachments(raw: unknown): string {
  if (raw == null || raw === "") return "";
  try {
    const list = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(list) || !list.length) return "";
    return JSON.stringify(list.map((f: any) => String(f?.name ?? f?.path ?? f ?? "")).sort());
  } catch {
    return String(raw);
  }
}
