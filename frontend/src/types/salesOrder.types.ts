import type { QuotationCustomerLite, QuotationLineItem } from "./quotation.types";

export interface SalesOrderItemDto {
  id?: number;
  itemTitle: string;
  itemSubtitle?: string | null;
  itemId?: number | null;
  price: number;
  quantity: number;
  total: number;
  is_subcontracted?: boolean;
  vendor_id?: number | null;
  markup_pct?: number | null;
  markupPct?: number | null;
  markup_percent?: number | null;
  ordered_date?: string | null;
  production_due_date?: string | null;
  ship_by_date?: string | null;
  delivery_due_date?: string | null;
  jobs?: { id: number; job_number?: string | null }[];
  itemImage?: string | null;
  item?: {
    id?: number;
    status?: string | null;
    itemImage?: string | null;
    attachments?: string | Array<string | { path?: string; filePath?: string; name?: string }> | null;
  } | null;
  free_issue?: boolean;
  free_issue_eta?: string | null;
  received_qty?: number;
  grn_number?: string | null;
  reserve_qty?: number;
  fulfillmentMode?: string | null;
  free_issue_components?: string | null;
  subcontract_document?: string | null;
  subcontractDocument?: string | null;
  pricing_mode?: string | null;
  pricingMode?: string | null;
  notes?: string | null;
  item_notes?: string | null;
  documents?: { name: string; path: string }[] | string | null;
  /** True when at least one job exists for this line (qty/price locked). */
  hasJobs?: boolean;
  jobCount?: number;
  quotation_item_id?: number | null;
}

export type SalesOrderJobShopFloorTone = "running" | "paused" | "completed";

export type SalesOrderJobStatusIconKey =
  | "pending"
  | "ready"
  | "running"
  | "pause"
  | "completed"
  | "firstoff";

export interface SalesOrderJob {
  id: number;
  job_number?: string | null;
  status?: string;
  /** Derived from child operation scheduling_status (Associated Jobs status icon). */
  shop_floor_tone?: SalesOrderJobShopFloorTone;
  /** Aggregated shop-floor icon (matches scheduling job cards). */
  job_status_icon?: SalesOrderJobStatusIconKey;
  priority?: string;
  due_date?: string | null;
  sales_order_item_id?: number | null;
  item_id?: number | null;
  /** Present on listJobs payloads when item_id is the SO line id. */
  catalog_item_id?: number | null;
  item_title?: string | null;
  ordered_qty?: number;
  display_ordered_qty?: number;
  total_order?: number;
  /** Units reserved from warehouse on the SO line (partial reserve + remainder job). */
  warehouse_reserved_qty?: number;
  reservedQtyForJob?: number;
  /** Job manufacturing / subcontract scope (line total minus warehouse reserve). */
  job_scope_qty?: number;
  produceQty?: number;
  produced_qty?: number;
  shipped_qty?: number;
  job_type?: string;
  parent_job_id?: number | null;
  sourceType?: string;
  is_fully_subcontracted?: boolean;
  needsSubcontractPo?: boolean;
  subcontractMaterialProvided?: boolean | null;
  inventory_reserved_at?: string | null;
  job_notes?: string | null;
  is_blank_so?: boolean;
}

export interface LinkedPurchaseOrder {
  id: number;
  po_number?: string;
  status?: string;
  salesOrderItemJobId?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export interface SalesOrder {
  id: number;
  sales_order_number: string;
  is_blank_so?: boolean;
  customer_id?: number | null;
  customer?: QuotationCustomerLite | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;
  customer_address?: string | null;
  shipping_method?: string | null;
  payment_terms?: string | null;
  customer_po?: string | null;
  customer_notes?: string | null;
  status?: string | null;
  priority?: string | null;
  payment_status?: string | null;
  shipped_status?: string | null;
  currency_code?: string | null;
  customer_tier?: string | null;
  sales_person?: string | null;
  salesPersonAvatarUrl?: string | null;
  salesPersonAvatarPresetId?: string | null;
  subtotal?: number | null;
  include_tax?: boolean;
  tax_amount?: number | null;
  total_amount?: number | null;
  shipping_cost?: number | null;
  shipping_cost_mode?: string | null;
  certifications_charge?: number | null;
  certifications_charge_mode?: string | null;
  certifications_title?: string | null;
  discount?: number | null;
  discount_type?: string | null;
  discount_value?: number | null;
  attachments?: string | null;
  quotation_id?: number | null;
  use_material_formula_pricing?: boolean;
  quotation?: LinkedQuotationSummary | null;
  linked_quotations?: LinkedQuotationSummary[];
  items?: SalesOrderItemDto[];
  linked_jobs?: SalesOrderJob[];
  linked_purchase_orders?: LinkedPurchaseOrder[];
  created_at?: string;
  updated_at?: string;
}

export interface LinkedQuotationItemSummary {
  id: number;
  item_title: string;
  item_subtitle?: string | null;
  quantity: number;
  price: number;
  total: number;
  markup_pct?: number | null;
  markupPct?: number | null;
  markup_percent?: number | null;
  alreadyOnSo?: boolean;
}

export interface LinkedQuotationSummary {
  id: number;
  quotation_number?: string;
  customer_contact?: string;
  status?: string;
  markup_percent?: number | null;
  shipping_cost?: number | null;
  shipping_cost_mode?: string | null;
  certifications_charge?: number | null;
  certifications_charge_mode?: string | null;
  certifications_title?: string | null;
  discount?: number | null;
  discount_type?: string | null;
  discount_value?: number | null;
  include_tax?: boolean;
  isPrimary?: boolean;
  itemCount?: number;
  pendingItemCount?: number;
  items?: LinkedQuotationItemSummary[];
  created_at?: string | null;
  updated_at?: string | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export interface SalesOrderHeaderPayload {
  sales_order_number?: string;
  is_blank_so?: boolean;
  customer_id?: number;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  customer_address?: string;
  shipping_method?: string;
  payment_terms?: string;
  customer_notes?: string;
  customer_po?: string;
  status?: string;
  priority?: string;
  payment_status?: string;
  shipped_status?: string;
  currency_code?: string;
  customer_tier?: string;
  sales_person?: string;
  subtotal?: number;
  include_tax?: boolean;
  tax_amount?: number;
  total_amount?: number;
  attachments?: string;
  items?: SalesOrderItemPayload[];
}

export interface SalesOrderItemPayload {
  id?: number;
  itemTitle: string;
  itemSubtitle?: string;
  itemId?: number | null;
  price: number;
  quantity: number;
  total: number;
  is_subcontracted?: boolean;
  vendor_id?: number | null;
  markup_pct?: number | null;
  production_due_date?: string | null;
  ship_by_date?: string | null;
  delivery_due_date?: string | null;
  ordered_date?: string | null;
  free_issue?: boolean;
  free_issue_eta?: string | null;
  received_qty?: number;
  grn_number?: string | null;
}

export interface SalesOrderDocumentData {
  salesOrderNumber: string;
  status: string;
  paymentStatus: string;
  shippedStatus: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  salesPerson: string;
  paymentTerms: string;
  customerPo: string;
  notes: string;
  items: QuotationLineItem[];
  includeTax: boolean;
}

/** Completed-like statuses where the order header is locked except SO number. */
export function isSalesOrderStatusCompletedLike(status: string | null | undefined): boolean {
  const key = String(status || "").toLowerCase().replace(/[\s_]+/g, "");
  return key === "completed" || key === "deliver" || key === "delivered";
}

export const SALES_ORDER_STATUSES = ["Draft", "Pending", "In Progress", "Completed", "Cancelled"];
export const PAYMENT_STATUSES = [
  "Unpaid",
  "Partially Raised",
  "Invoice Raised",
  "Partially Paid",
  "Paid",
];
export const SHIPPED_STATUSES = ["Not Shipped", "Partial", "Shipped"];
