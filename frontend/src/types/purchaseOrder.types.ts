import type { Vendor } from "./vendor.types";

export interface PurchaseOrderItemDto {
  id?: number;
  itemNumber: string;
  itemDescription: string;
  unitPrice: number;
  orderQuantity: number;
  pieces: number;
  subtotal: number;
  accountingCode?: string | null;
  itemNotes?: string | null;
  expectedReceiveDate?: string | null;
  itemId?: number | null;
  /** Catalog subtitle for the line label. Not persisted. */
  itemSubtitle?: string | null;
  quantityOnHand?: number | null;
  addToCalendar?: boolean;
}

export interface PurchaseOrderGrnSnapshot {
  id?: number;
  grn_number?: string;
  grnNumber?: string;
  status?: string;
  items?: Array<{
    po_item_id?: number;
    poItemId?: number;
    ordered_qty?: number;
    orderedQty?: number;
    received_qty?: number;
    receivedQty?: number;
    remaining_qty?: number;
    remainingQty?: number;
  }>;
}

export interface PurchaseOrder {
  id: number;
  poNumber: string;
  vendorId?: number | null;
  customerId?: number | null;
  customer_name?: string | null;
  is_blank_po?: boolean;
  vendor?: Vendor | null;
  createdDate?: string;
  status?: string | null;
  poType?: string | null;
  receivingStatus?: string | null;
  notesToVendor?: string | null;
  additionalNote?: string | null;
  discount?: number | string | null;
  discountType?: string | null;
  discountValue?: number | string | null;
  tax?: number | string | null;
  includeTax?: boolean;
  shipTo?: string | null;
  billTo?: string | null;
  leadTimeDays?: number | null;
  quoteRef?: string | null;
  xeroPoId?: string | null;
  xeroPoNumber?: string | null;
  xeroTenantId?: string | null;
  currencyCode?: string | null;
  priority?: string | null;
  shippingMethod?: string | null;
  paymentTerms?: string | null;
  vendorAddress?: string | null;
  vendorPhone?: string | null;
  vendorSpecialty?: string | null;
  pointOfContact?: string | null;
  requiredDocumentation?: string | null;
  salesOrderId?: number | null;
  salesOrderItemJobId?: number | null;
  items?: PurchaseOrderItemDto[];
  itemsTotal?: number;
  total?: number;
  createdByUserId?: number | null;
  createdByUserName?: string | null;
  created_by_user_name?: string | null;
  createdByUserAvatarUrl?: string | null;
  createdByUserAvatarPresetId?: string | null;
  linked_sales_order_id?: number | null;
  linked_sales_order_number?: string | null;
  linked_job_id?: number | null;
  linked_quotation_id?: number | null;
  linked_quotation_number?: string | null;
  free_issue_blocks_po_progress?: boolean | null;
  free_issue_expected_date?: string | null;
  grnId?: number | null;
  grnStatus?: string | null;
  grns?: PurchaseOrderGrnSnapshot[];
  grn_count?: number;
  attachments?: any[];
  shippingCost?: number | null;
  certificationsCharge?: number | null;
  certificationsTitle?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PurchaseOrderHeaderPayload {
  po_number?: string;
  vendor_id?: number | null;
  customer_id?: number | null;
  created_date?: string;
  status?: string;
  po_type?: string;
  receiving_status?: string | null;
  notes_to_vendor?: string;
  additional_note?: string;
  discount?: number;
  discount_type?: string;
  discount_value?: number;
  tax?: number;
  include_tax?: boolean;
  ship_to?: string;
  bill_to?: string;
  lead_time_days?: number;
  quote_ref?: string;
  currency_code?: string;
  priority?: string;
  shipping_method?: string;
  payment_terms?: string;
  vendor_address?: string;
  vendor_phone?: string | null;
  vendor_specialty?: string;
  point_of_contact?: string;
  required_documentation?: string[];
  sales_order_id?: number | null;
  sales_order_item_job_id?: number | null;
  created_by_user_id?: number;
  items?: PurchaseOrderItemPayload[];
}

export interface PurchaseOrderItemPayload {
  id?: number;
  item_number: string;
  item_description: string;
  unit_price: number;
  order_quantity: number;
  pieces?: number;
  subtotal: number;
  accounting_code?: string;
  item_notes?: string;
  expected_receive_date?: string | null;
  item_id?: number | null;
  add_to_calendar?: boolean;
}

export interface PurchaseOrderDocumentData {
  poNumber: string;
  status: string;
  vendorName: string;
  vendorEmail: string;
  vendorPhone: string;
  shipTo: string;
  billTo: string;
  notesToVendor: string;
  quoteRef: string;
  pointOfContact: string;
  items: PurchaseOrderItemDto[];
  includeTax: boolean;
  discount: number;
  tax: number;
}

export const PO_STATUSES = ["Draft", "Pending", "Ordered", "Received", "Partially Received", "Cancelled"];
export const PO_TYPES = ["Standard", "Subcontractor", "Material"];
