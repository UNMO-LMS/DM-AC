/** Must match backend SHIPMENT_INVOICE_FLOW_VERSION for deploy verification. */
export const SHIPMENT_INVOICE_FLOW_VERSION = 3;

const PREFIX_MODAL = "[SO-Shipment:modal]";
const PREFIX_DISPATCH = "[SO-Shipment:dispatch]";

export function logShipQuantitiesModal(
  event: string,
  detail: Record<string, unknown>
): void {
  console.info(PREFIX_MODAL, event, {
    clientFlowVersion: SHIPMENT_INVOICE_FLOW_VERSION,
    ...detail,
  });
}

export type DispatchSidebarLogPayload = Record<string, unknown>;

export function logDispatchSidebar(event: string, detail: DispatchSidebarLogPayload): void {
  console.info(PREFIX_DISPATCH, event, {
    clientFlowVersion: SHIPMENT_INVOICE_FLOW_VERSION,
    ...detail,
  });
}

export function logDispatchSidebarError(event: string, detail: DispatchSidebarLogPayload): void {
  console.error(PREFIX_DISPATCH, event, {
    clientFlowVersion: SHIPMENT_INVOICE_FLOW_VERSION,
    ...detail,
  });
}
