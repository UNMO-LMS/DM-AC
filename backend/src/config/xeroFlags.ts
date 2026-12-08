/**
 * Centralized feature flags for the Xero integration.
 *
 * Deployment philosophy mirrors QuickBooks:
 * - Every flag defaults to FALSE so a fresh deploy is inert.
 * - `XERO_INTEGRATION_ENABLED` is the master kill switch.
 * - OAuth/connect routes and read-only status endpoints still work when off.
 */

function envBool(name: string, defaultValue = false): boolean {
  const raw = process.env[name];
  if (raw == null) return defaultValue;
  const v = String(raw).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(v)) return true;
  if (["0", "false", "no", "off", ""].includes(v)) return false;
  return defaultValue;
}

export interface XeroFlagSnapshot {
  master: boolean;
  inbound: {
    purchaseOrder: boolean;
    invoice: boolean;
  };
  outbound: {
    purchaseOrder: boolean;
    salesOrder: boolean;
  };
}

export function isXeroEnabled(): boolean {
  return envBool("XERO_INTEGRATION_ENABLED", false);
}

export function isInboundXeroPurchaseOrderEnabled(): boolean {
  return isXeroEnabled() && envBool("XERO_SYNC_PO_INBOUND", false);
}

export function isInboundXeroInvoiceEnabled(): boolean {
  return isXeroEnabled() && envBool("XERO_SYNC_INVOICE_INBOUND", false);
}

export function isOutboundXeroPurchaseOrderEnabled(): boolean {
  return isXeroEnabled() && envBool("XERO_SYNC_PO_OUTBOUND", false);
}

export function isOutboundXeroSalesOrderEnabled(): boolean {
  return isXeroEnabled() && envBool("XERO_SYNC_SO_OUTBOUND", false);
}

export function getXeroFlagSnapshot(): XeroFlagSnapshot {
  const master = isXeroEnabled();
  return {
    master,
    inbound: {
      purchaseOrder: master && envBool("XERO_SYNC_PO_INBOUND", false),
      invoice: master && envBool("XERO_SYNC_INVOICE_INBOUND", false),
    },
    outbound: {
      purchaseOrder: master && envBool("XERO_SYNC_PO_OUTBOUND", false),
      salesOrder: master && envBool("XERO_SYNC_SO_OUTBOUND", false),
    },
  };
}
