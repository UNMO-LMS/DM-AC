import type { Contract } from "../types/contract.types";
import type { SalesOrderItemDto } from "../types/salesOrder.types";
import { contractReviewLineStatus, normalizePartKey } from "./quotationContractReview";

export { contractReviewLineStatus, normalizePartKey };

/** Primary line name for UI (item title, not catalog description paragraph). */
export function salesOrderLineDisplayTitle(item: SalesOrderItemDto): string {
  const raw = item as SalesOrderItemDto & {
    item_subtitle?: string | null;
    item_title?: string | null;
  };
  const title = item.itemTitle || raw.item_title || "";
  return String(title || item.itemSubtitle || raw.item_subtitle || item.id || "").trim();
}

/** Catalog / spec text when it differs from the line title. */
export function salesOrderLineCatalogDescription(item: SalesOrderItemDto): string {
  const raw = item as SalesOrderItemDto & {
    item_subtitle?: string | null;
    item_title?: string | null;
  };
  const title = salesOrderLineDisplayTitle(item);
  const sub = String(item.itemSubtitle || raw.item_subtitle || "").trim();
  if (!sub || sub === title) return "";
  return sub;
}

/** Label for contract review tabs and dialogs — same as display title. */
export function salesOrderLinePartLabel(item: SalesOrderItemDto): string {
  return salesOrderLineDisplayTitle(item);
}

/** SO lines are 1:1 with contract reviews via `sales_order_item_id` only (not part name). */
export function findContractForSalesOrderLine(
  contracts: Contract[],
  item: SalesOrderItemDto
): Contract | undefined {
  if (!item.id) return undefined;
  return contracts.find(
    (c) => Number(c.salesOrderItemId ?? c.sales_order_item_id) === Number(item.id)
  );
}

export function openNewSalesOrderContractReviewTab(params: {
  salesOrderId: number;
  salesOrderItemId: number;
  partNo: string;
  customerName?: string;
  quotationId?: number | null;
}) {
  const qs = new URLSearchParams({
    salesOrderId: String(params.salesOrderId),
    salesOrderItemId: String(params.salesOrderItemId),
    partNo: params.partNo,
  });
  if (params.customerName?.trim()) {
    qs.set("customerName", params.customerName.trim());
  }
  if (params.quotationId) {
    qs.set("quotationId", String(params.quotationId));
  }
  window.open(`/app/contracts/add?${qs.toString()}`, "_blank", "noopener,noreferrer");
}

export type SalesOrderJobCreationGate = {
  allowed: boolean;
  reason?: string;
  state?: string;
};

/** Mirrors SalesOrderJobsPanel — rejected/pending contract review blocks job creation. */
export function salesOrderItemAllowsJobCreation(
  salesOrderItemId: number,
  gates: Record<number, SalesOrderJobCreationGate>
): boolean {
  const gate = gates[salesOrderItemId];
  if (!gate) return true;
  if (!gate.allowed || gate.state === "rejected" || gate.state === "pending") {
    return false;
  }
  return true;
}
