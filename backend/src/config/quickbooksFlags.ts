/**
 * Centralized feature flags for the QuickBooks integration.
 *
 * Deployment philosophy:
 * - Every flag defaults to FALSE so a fresh deploy is inert.
 * - The master flag `QUICKBOOKS_INTEGRATION_ENABLED` acts as a kill switch: if
 *   it is false, no inbound or outbound sync runs regardless of the per-flow
 *   flags. OAuth/connect routes and read-only status endpoints still work so
 *   you can reconnect or inspect state.
 * - Enable one direction at a time during rollout:
 *     1. Master ON + inbound PO ON (read from QB to MRP, validate)
 *     2. Add inbound SO / Invoice
 *     3. Add outbound once inbound looks clean
 */

function envBool(name: string, defaultValue = false): boolean {
  const raw = process.env[name];
  if (raw == null) return defaultValue;
  const v = String(raw).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(v)) return true;
  if (["0", "false", "no", "off", ""].includes(v)) return false;
  return defaultValue;
}

export interface QuickBooksFlagSnapshot {
  master: boolean;
  inbound: {
    purchaseOrder: boolean;
    salesOrder: boolean;
    invoice: boolean;
  };
  outbound: {
    purchaseOrder: boolean;
    salesOrder: boolean;
  };
}

export function isQuickBooksEnabled(): boolean {
  return envBool("QUICKBOOKS_INTEGRATION_ENABLED", false);
}

export function isInboundPurchaseOrderEnabled(): boolean {
  return isQuickBooksEnabled() && envBool("QUICKBOOKS_SYNC_PO_INBOUND", false);
}

export function isInboundSalesOrderEnabled(): boolean {
  return isQuickBooksEnabled() && envBool("QUICKBOOKS_SYNC_SO_INBOUND", false);
}

export function isInboundInvoiceEnabled(): boolean {
  return isQuickBooksEnabled() && envBool("QUICKBOOKS_SYNC_INVOICE_INBOUND", false);
}

export function isOutboundPurchaseOrderEnabled(): boolean {
  return isQuickBooksEnabled() && envBool("QUICKBOOKS_SYNC_PO_OUTBOUND", false);
}

export function isOutboundSalesOrderEnabled(): boolean {
  return isQuickBooksEnabled() && envBool("QUICKBOOKS_SYNC_SO_OUTBOUND", false);
}

export function getQuickBooksFlagSnapshot(): QuickBooksFlagSnapshot {
  const master = isQuickBooksEnabled();
  return {
    master,
    inbound: {
      purchaseOrder: master && envBool("QUICKBOOKS_SYNC_PO_INBOUND", false),
      salesOrder: master && envBool("QUICKBOOKS_SYNC_SO_INBOUND", false),
      invoice: master && envBool("QUICKBOOKS_SYNC_INVOICE_INBOUND", false),
    },
    outbound: {
      purchaseOrder: master && envBool("QUICKBOOKS_SYNC_PO_OUTBOUND", false),
      salesOrder: master && envBool("QUICKBOOKS_SYNC_SO_OUTBOUND", false),
    },
  };
}
