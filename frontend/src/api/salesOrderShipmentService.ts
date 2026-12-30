import { api } from "../lib/api";
import type { DespatchNoteData } from "./despatchNoteService";
import type { Invoice } from "../types/invoice.types";
import type { ShipmentSignaturePayload } from "./signatureTemplateService";
import { shareInFlight } from "../lib/shareInFlight";

export type ShippableLine = {
  salesOrderItemId: number;
  itemTitle: string;
  catalogItemId: number | null;
  orderedQty: number;
  shippedQty: number;
  /** Units ready to ship now (produced − shipped, capped by order). */
  remainingQty: number;
  producedQty?: number;
  orderRemainingQty?: number;
  jobId: number | null;
  jobNumber: string | null;
  reserved: boolean;
  canShipLine?: boolean;
  shipBlockReason?: string | null;
};

export type ShipmentContext = {
  ok: boolean;
  message?: string;
  /** Present when API is on invoice-ID flow v2+ */
  shipmentFlowVersion?: number;
  lines: ShippableLine[];
  despatchNotes: DespatchNoteData[];
  despatchNoteLineItems?: Record<number, number[]>;
  invoices?: Invoice[];
  hasRemaining: boolean;
  shippedLocked?: boolean;
  invoiceNumberBase?: string | null;
  needsInvoiceNumberBase?: boolean;
  unlinkedInvoiceCount?: number;
  unlinkedInvoices?: Array<{ id: number; invoice_number: string }>;
  userDefinedInvoiceCount?: number;
  despatchNoteCount?: number;
  canBackfillLegacyDespatch?: boolean;
  orderStatus?: string | null;
  shipped_status?: string | null;
};

export type CreateShipmentLine = {
  salesOrderItemId: number;
  quantity: number;
};

export type DespatchInvoiceChargesPreview = {
  ok: boolean;
  despatch_note_id: number;
  despatch_number: string;
  invoice_already_exists: boolean;
  line_subtotal: number;
  charges: {
    subtotal: number;
    discount_amount: number;
    shipping_amount: number;
    certifications_amount: number;
    tax_amount: number;
    total_amount: number;
    certifications_title: string | null;
  };
  so_context: {
    shipping_cost_per_line: number;
    certifications_charge_per_line: number;
    order_discount: number;
    certifications_title: string | null;
    include_tax: boolean;
    shipping_enabled: boolean;
    certification_enabled: boolean;
  };
  suggested_shipping_amount: number;
  suggested_certifications_amount: number;
  needs_invoice_number_base?: boolean;
  stored_invoice_number_base?: string | null;
  stored_charges?: { shipping_amount: number; certifications_amount: number } | null;
};

export const salesOrderShipmentService = {
  async getContext(salesOrderId: number): Promise<ShipmentContext> {
    return shareInFlight(`shipment-context:${salesOrderId}`, async () => {
      const res = await api.get(`/api/sales-orders/${salesOrderId}/shipment-context`);
      return res.data;
    });
  },

  async createShipment(
    salesOrderId: number,
    lines: CreateShipmentLine[],
    extras?: Partial<DespatchNoteData> & {
      invoiceNumberBase?: string;
      createInvoice?: boolean;
      signature?: ShipmentSignaturePayload;
      signatureTemplateId?: number;
    }
  ): Promise<{
    ok: boolean;
    message: string;
    shipmentFlowVersion?: number;
    despatchNote: DespatchNoteData;
    shipped_status?: string;
    status?: string;
    invoice?: Invoice;
    xeroWarning?: string;
  }> {
    const res = await api.post(`/api/sales-orders/${salesOrderId}/shipments`, {
      lines,
      ...extras,
    });
    return res.data;
  },

  async backfillLegacyDespatch(salesOrderId: number): Promise<{
    ok: boolean;
    message: string;
    despatchNote: DespatchNoteData;
  }> {
    const res = await api.post(`/api/sales-orders/${salesOrderId}/despatch-notes/backfill-legacy`);
    return res.data;
  },

  async previewInvoiceCharges(
    salesOrderId: number,
    despatchNoteId: number
  ): Promise<DespatchInvoiceChargesPreview> {
    const res = await api.get(
      `/api/sales-orders/${salesOrderId}/despatch-notes/${despatchNoteId}/invoice-charges-preview`
    );
    return res.data;
  },

  async confirmInvoiceCharges(
    salesOrderId: number,
    despatchNoteId: number,
    body: {
      include_shipping: boolean;
      shipping_amount: number;
      include_certification: boolean;
      certifications_amount: number;
      invoice_number_base?: string;
    }
  ): Promise<{
    ok: boolean;
    created?: boolean;
    invoice?: Invoice;
    xero_warning?: string;
    message?: string;
    code?: string;
  }> {
    const res = await api.post(
      `/api/sales-orders/${salesOrderId}/despatch-notes/${despatchNoteId}/invoice-charges-confirm`,
      body
    );
    return res.data;
  },
};
