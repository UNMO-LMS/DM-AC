/** Bump when dispatch / invoice-ID behaviour changes (helps compare prod vs repo). */
export const SHIPMENT_INVOICE_FLOW_VERSION = 3;

export type ShipmentContextLogPayload = {
  salesOrderId: number;
  salesOrderNumber?: string | null;
  despatchNoteCount: number;
  invoiceCountTotal: number;
  userDefinedInvoiceCount: number;
  needsInvoiceNumberBase: boolean;
  storedInvoiceBasePresent: boolean;
  rawShipmentInvoiceNumberBase?: string | null;
  /** Per-line ship gate from getShippableLinesForOrder (prod vs local debugging). */
  shippableLines?: Array<{
    salesOrderItemId: number;
    jobId: number | null;
    remainingQty: number;
    canShipLine: boolean;
    reserved: boolean;
    shipBlockReason: string | null;
  }>;
};

export function logShipmentContextLoaded(payload: ShipmentContextLogPayload): void {
  console.info("[SO-Shipment:context]", {
    flowVersion: SHIPMENT_INVOICE_FLOW_VERSION,
    ...payload,
  });
}

export type CreateShipmentLogPayload = {
  salesOrderId: number;
  salesOrderNumber?: string | null;
  userId?: number | null;
  isFirstDespatchNote: boolean;
  needExplicitInvoiceBase: boolean;
  explicitInvoiceBaseProvided: boolean;
  createInvoice: boolean;
  lineCount: number;
  outcome: "accepted" | "rejected" | "error";
  code?: string;
  message?: string;
  despatchNoteId?: number;
  invoiceNumber?: string | null;
};

export function logCreateShipment(payload: CreateShipmentLogPayload): void {
  const level = payload.outcome === "accepted" ? "info" : "warn";
  console[level]("[SO-Shipment:create]", {
    flowVersion: SHIPMENT_INVOICE_FLOW_VERSION,
    ...payload,
  });
}
