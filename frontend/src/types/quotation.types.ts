/**
 * Types for the Quotation module. Mirrors the backend contract:
 *  - header lives on `quotations` (GET/POST/PUT /api/quotations)
 *  - line items live on `quotation_items` (PUT /api/quotation-items/:id/bulk)
 *  - per-item BOM/Routing costing comes from /api/quotations/item-cost/:itemId
 */

export interface QuotationCustomerLite {
  id: number;
  customerName: string;
  phoneNo?: string | null;
  emailAddress?: string | null;
  address?: string | null;
  billingAddress?: string | null;
  paymentTerms?: string | null;
  pointsOfContact?: string | null;
  profilePicture?: string | null;
  industry?: string | null;
  company?: string | null;
  status?: string | null;
  currencyCode?: string | null;
  customerTier?: string | null;
  creditLimit?: number | null;
}

/** A catalog item returned by GET /api/items?search= */
export interface CatalogItem {
  id: number;
  itemId?: string;
  itemName?: string;
  itemTitle?: string;
  itemSubtitle?: string;
  itemImage?: string | null;
  attachments?: string | Array<string | { path?: string; filePath?: string; name?: string }> | null;
  perUnitPrice?: number | null;
  default_unit_price?: number | null;
  item_type?: string;
  inventory_category?: string | null;
  unit_of_measure?: string;
  revision?: string | null;
  lot_tracked?: boolean;
  status?: string | null;
  vendorName?: string | null;
  temp_bom?: TempBomComponent[] | null;
}

/** Response of GET /api/quotations/item-cost/:itemId?quantity= */
export interface ItemCostResponse {
  ok: boolean;
  itemId: number;
  quantity: number;
  setupCost: number;
  firstOffCost?: number;
  unitRuntimeCost: number;
  unitBomCost: number;
  totalCost: number;
  bomCost: number;
  routingCost: number;
  bomComponents: { name: string }[];
  routingOperations: {
    id?: number;
    name?: string;
    displayName?: string;
    machineType?: string;
    machineId?: number | null;
    firstOffRequired?: boolean;
    firstOffDurationMinutes?: number;
    firstOffCost?: number;
  }[];
  hasBom: boolean;
  hasRouting: boolean;
  price?: number;
}

/** How a line was priced when added — independent of the add-form tab. */
export type QuotationItemPricingMode = "calculator" | "manual" | "subcon" | "temporary";

export interface TempBomComponent {
  id: string;
  name: string;
  description: string;
  quantity: number;
  unitCost: number;
  attachments?: string[];
  itemImage?: string | null;
  componentItemId?: number | null;
  convertedItemId?: number | null;
}

/**
 * Client-side line item used by the pricing canvas. A superset of the persisted
 * `quotation_items` row plus the transient BOM/Routing data used for the tags
 * and hover popups.
 */
export interface QuotationLineItem {
  /** Local row id (uuid-ish) for React keys; not persisted. */
  key: string;
  /** Persisted `quotation_items.id` after load or bulk save — not the React `key`. */
  quotationItemId?: number | null;
  item_title: string;
  item_subtitle: string;
  /** Catalog item id (null for free-form / additional rows). */
  itemId: number | null;
  quantity: number;
  /** Unit price/cost (for calculator lines: effective unit = total ÷ qty after setup spread). */
  price: number;
  /** Line total before markup. */
  total: number;
  is_subcontracted: boolean;
  vendor_id: number | null;
  /** Resolved vendor display name (API / line load). */
  vendor_name?: string | null;
  vendorName?: string | null;
  markup_pct?: number | null;
  markupPct?: number | null;
  markup_percent?: number | null;
  lead_time?: string | null;
  leadTime?: string | null;
  subcontract_document?: string | null;
  notes?: string | null;
  item_notes?: string | null;
  /** Files uploaded for this line. Shown in Documents & Files while the row is selected. */
  documents?: { name: string; path: string }[] | null;
  /** Extra quantity breaks for this line. */
  priceTiers?: {
    minQty: number;
    unitPrice: number;
    leadTime?: string | null;
    /** Manual override — skip setup-amortized recalculation. */
    unitPriceLocked?: boolean;
    /** Merged from multiple accepted price breaks — keep combined price/total. */
    acceptedMergedBatch?: boolean;
  }[] | null;
  /**
   * Pricing path used when this line was added. Tabs only control the next add;
   * this field owns the row tag and must not flip when the add-mode tab changes.
   */
  pricingMode?: QuotationItemPricingMode;
  free_issue?: boolean;
  free_issue_eta?: string | null;
  received_qty?: number;
  grn_number?: string | null;
  available_stock?: number | null;
  fulfillmentMode?: string | null;
  reserve_qty?: number;

  temp_bom?: TempBomComponent[] | null;
  free_issue_components?: string | null;
  isWon?: boolean;
  isManual?: boolean;
  isTemporary?: boolean;
  temporary_item_id?: number | null;
  quantityOnHand?: number | null;
  // Transient costing metadata (drives tags + hover popups):
  hasBom?: boolean;
  hasRouting?: boolean;
  bomComponents?: { name: string }[];
  routingOperations?: ItemCostResponse["routingOperations"];
  itemImage?: string | null;
  /** Transient catalog cover + attachments for row previews (not persisted). */
  previewCatalog?: {
    itemImage?: string | null;
    attachments?: Array<string | { path?: string; filePath?: string; name?: string }> | string | null;
  } | null;
  /** Persisted in session for qty changes — from /item-cost API. */
  setupCost?: number | null;
  firstOffCost?: number | null;
  unitRuntimeCost?: number | null;
  unitBomCost?: number | null;
  manualCostPerUnit?: number | null;
  item?: any;
}


/** Minimal fields for line total and pricing mode (quotation canvas, SO DTOs, linked quote lines). */
export type LinePricingInput = {
  quantity?: number | null;
  price?: number | null;
  total?: number | null;
  pricingMode?: QuotationItemPricingMode | string | null;
  pricing_mode?: QuotationItemPricingMode | string | null;
  is_subcontracted?: boolean;
  subcontract_document?: string | null;
  setupCost?: number | null;
  firstOffCost?: number | null;
  unitRuntimeCost?: number | null;
  unitBomCost?: number | null;
  manualCostPerUnit?: number | null;
  priceTiers?: Array<{
    minQty?: number | null;
    unitPrice?: number | null;
    unitPriceLocked?: boolean | null;
    acceptedMergedBatch?: boolean | null;
  }> | null;
  price_tiers?: Array<{
    minQty?: number | null;
    unitPrice?: number | null;
    unitPriceLocked?: boolean | null;
    acceptedMergedBatch?: boolean | null;
  }> | null;
};

/** True when a line's qty/price came from merging multiple accepted price-break batches. */
export function lineHasAcceptedMergedBatchPricing(item: {
  priceTiers?: Array<{ acceptedMergedBatch?: boolean | null }> | null;
  price_tiers?: Array<{ acceptedMergedBatch?: boolean | null }> | null;
}): boolean {
  const tiers = item.priceTiers ?? item.price_tiers;
  return Array.isArray(tiers) && tiers.some((t) => Boolean(t?.acceptedMergedBatch));
}

/** Unit price from line fields; falls back to total ÷ qty when price is unset. */
export function resolveLineUnitPrice(item: {
  price?: number | null;
  quantity?: number | null;
  total?: number | null;
}): number {
  const unit = Number(item.price) || 0;
  if (unit > 0) return unit;
  const qty = Number(item.quantity) || 0;
  const total = Number(item.total) || 0;
  if (qty > 0 && total > 0) return total / qty;
  return 0;
}

/** True when stored calculator cost fields are present on a line. */
export function lineHasStoredCalculatorBreakdown(item: {
  setupCost?: number | null;
  firstOffCost?: number | null;
  unitRuntimeCost?: number | null;
  unitBomCost?: number | null;
}): boolean {
  return (
    item.setupCost != null ||
    item.unitRuntimeCost != null ||
    item.unitBomCost != null ||
    item.firstOffCost != null
  );
}

/** Infer mode for loaded rows that predate pricingMode. */
export function inferPricingMode(item: {
  is_subcontracted?: boolean;
  subcontract_document?: string | null;
  pricingMode?: QuotationItemPricingMode | string | null;
  pricing_mode?: QuotationItemPricingMode | string | null;
  price?: number | null;
  quantity?: number | null;
  total?: number | null;
  setupCost?: number | null;
  firstOffCost?: number | null;
  unitRuntimeCost?: number | null;
  unitBomCost?: number | null;
}): QuotationItemPricingMode {
  const persisted = (item.pricingMode || item.pricing_mode || "").toLowerCase();
  if (
    persisted === "manual" ||
    persisted === "subcon" ||
    persisted === "calculator" ||
    persisted === "temporary"
  ) {
    return persisted as QuotationItemPricingMode;
  }
  if (item.is_subcontracted) return "subcon";
  if ((item as { isTemporary?: boolean }).isTemporary) return "temporary";
  if (item.subcontract_document) return "manual";
  if (lineHasStoredCalculatorBreakdown(item)) return "calculator";
  const catalogId = Number((item as { itemId?: number | null }).itemId ?? 0);
  // Legacy calculator lines: catalog-linked make items without pricing_mode.
  if (catalogId > 0) return "calculator";
  const unit = Number(item.price) || 0;
  const qty = Number(item.quantity) || 0;
  const total = Number(item.total) || 0;
  // Custom lines (no catalog id): stored unit/total without a mode → manual entry.
  if (unit > 0 || (qty > 0 && total > 0)) return "manual";
  return "calculator";
}

/** Only re-price from BOM/routing when the line is explicitly calculator (not legacy inference). */
export function shouldHydrateLineFromItemCost(item: {
  pricingMode?: QuotationItemPricingMode | string | null;
  pricing_mode?: QuotationItemPricingMode | string | null;
  setupCost?: number | null;
  firstOffCost?: number | null;
  unitRuntimeCost?: number | null;
  unitBomCost?: number | null;
  priceTiers?: Array<{ acceptedMergedBatch?: boolean | null }> | null;
  price_tiers?: Array<{ acceptedMergedBatch?: boolean | null }> | null;
}): boolean {
  if (lineHasAcceptedMergedBatchPricing(item)) return false;
  const persisted = (item.pricingMode || item.pricing_mode || "").toLowerCase();
  if (persisted === "manual" || persisted === "subcon" || persisted === "temporary") return false;
  if (persisted === "calculator") return true;
  if (lineHasStoredCalculatorBreakdown(item)) return true;
  const catalogId = Number((item as { itemId?: number | null }).itemId ?? 0);
  return catalogId > 0;
}

export interface AdditionalCost {
  name: string;
  amount: number;
}

/** Persisted line item as returned by the backend. */
export interface QuotationItemDto {
  id?: number;
  item_title: string;
  item_subtitle?: string | null;
  itemId?: number | null;
  item_id?: number | null;
  quantity: number;
  price: number;
  total?: number | null;
  is_subcontracted?: boolean;
  vendor_id?: number | null;
  subcontract_document?: string | null;
  markup_pct?: number | null;
  markupPct?: number | null;
  markup_percent?: number | null;
  lead_time?: string | null;
  leadTime?: string | null;
  pricing_mode?: QuotationItemPricingMode | null;
  temp_bom?: TempBomComponent[] | null;
  free_issue?: boolean;
  free_issue_eta?: string | null;
  free_issue_components?: string | null;
  item?: CatalogItem | null;
  /** Whether this line item was won (used in Partially Won quotations). */
  isWon?: boolean;
}

export interface Quotation {
  id: number;
  quotation_number: string;
  customer_id?: number | null;
  customer?: QuotationCustomerLite | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_contact?: string | null;
  customer_email?: string | null;
  customer_address?: string | null;
  shipping_method?: string | null;
  payment_terms?: string | null;
  customer_notes?: string | null;
  customer_po?: string | null;
  status?: string | null;
  priority?: string | null;
  currency_code?: string | null;
  customer_tier?: string | null;
  sales_person?: string | null;
  salesPersonAvatarUrl?: string | null;
  salesPersonAvatarPresetId?: string | null;
  expiration_date?: string | null;
  quoted_date?: string | null;
  low_priority_date?: string | null;
  moderate_priority_date?: string | null;
  high_priority_date?: string | null;
  quotation_type?: string | null;
  /** When true, calculator lines use material formula pricing on pieces. */
  use_material_formula_pricing?: boolean;
  subtotal?: number | null;
  include_tax?: boolean;
  markup_percent?: number | null;
  shipping_cost?: number | null;
  shipping_cost_mode?: "per_shipment" | "overall" | string | null;
  certifications_charge?: number | null;
  certifications_charge_mode?: "per_item" | "overall" | string | null;
  certifications_title?: string | null;
  discount?: number | null;
  discount_type?: string | null;
  discount_value?: number | null;
  tax_amount?: number | null;
  total_amount?: number | null;
  attachments?: string | null;
  rfq_id?: number | null;
  rfq?: { id: number; rfqNumber: string } | null;
  sales_order_id?: number | null;
  salesOrder?: any;
  linked_jobs?: any[];
  linked_purchase_orders?: any[];
  items?: QuotationItemDto[];
  lead_time?: string | null;
  createdAt?: string;
  updatedAt?: string;
  last_modified_by?: string | null;
}

/** Payload for POST /api/quotations/add and PUT /api/quotations/:id */
export interface QuotationHeaderPayload {
  quotation_number?: string;
  customer_id: number;
  customer_name?: string;
  customer_phone?: string;
  customer_contact?: string | null;
  customer_email?: string;
  customer_address?: string;
  payment_terms?: string;
  customer_notes?: string;
  customer_po?: string;
  status?: string;
  priority?: string;
  sales_person?: string;
  expiration_date?: string | null;
  quoted_date?: string | null;
  low_priority_date?: string | null;
  moderate_priority_date?: string | null;
  high_priority_date?: string | null;
  quotation_type?: string | null;
  currency_code?: string | null;
  customer_tier?: string | null;
  shipping_method?: string | null;
  lead_time?: string | null;
  subtotal?: number;
  include_tax?: boolean;
  markup_percent?: number;
  tax_amount?: number;
  total_amount?: number;
  attachments?: string;
  rfq_id?: number | null;
  auto_status_enabled?: boolean;
  use_material_formula_pricing?: boolean;
}

export const QUOTATION_STATUSES = [
  "Draft",
  "Ready",
  "Pending",
  "Sent",
  "Approved",
  "Won",
  "Partially Won",
  "Completed",
  "Rejected",
];

/** Statuses allowed on the first save while creating a new quotation. */
export const INITIAL_QUOTATION_STATUSES = ["Draft", "Ready", "Pending", "Sent", "Partially Won"];
