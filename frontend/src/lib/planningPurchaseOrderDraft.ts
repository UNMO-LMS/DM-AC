import type { DemandLine, LinkedSalesOrderDemand } from "../types/purchasePlanning.types";

export const PLANNING_PO_DRAFT_KEY = "pendingPlanningPoDraft";

export type PlanningPoDraftLine = {
  itemId: number;
  itemName: string;
  quantity: number;
  unitPrice?: number;
};

export type PlanningPoDraft = {
  itemId: number;
  itemName: string;
  netRequiredQty: number;
  unitPrice?: number;
  isBatchable: boolean;
  note: string;
  linkedSalesOrders: Array<{
    soId: number;
    soNumber: string;
    jobId: number;
    requiredQty: number;
  }>;
};

export function buildPlanningPurchaseOrderUrl(line: DemandLine): string {
  const primary = line.linkedSalesOrders[0];
  const search = new URLSearchParams({
    item_id: String(line.itemId),
    item_title: line.itemName,
    quantity: String(Math.max(1, Math.ceil(line.netRequiredQty))),
    unit_price: String(line.unitCost || 0),
    planning: "1",
  });
  if (primary?.soId) search.set("sales_order_id", String(primary.soId));
  if (primary?.jobId) search.set("job_id", String(primary.jobId));
  if (line.isBatchable) search.set("batch", "1");
  return `/purchase-orders/add?${search.toString()}`;
}

export function openPlanningPurchaseOrderDraft(line: DemandLine): void {
  const draft: PlanningPoDraft = {
    itemId: line.itemId,
    itemName: line.itemName,
    netRequiredQty: line.netRequiredQty,
    unitPrice: line.unitCost,
    isBatchable: line.isBatchable,
    note: buildPlanningPoNote(line),
    linkedSalesOrders: line.linkedSalesOrders.map((so: LinkedSalesOrderDemand) => ({
      soId: so.soId,
      soNumber: so.soNumber,
      jobId: so.jobId,
      requiredQty: so.requiredQty,
    })),
  };
  // localStorage, not sessionStorage: the PO opens in a new tab with noopener, and browsers
  // do not copy sessionStorage into such a tab, so the draft would be lost.
  try {
    localStorage.setItem(PLANNING_PO_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* storage blocked: the PO form falls back to the URL parameters */
  }
  window.open(buildPlanningPurchaseOrderUrl(line), "_blank", "noopener,noreferrer");
}

export function readPlanningPoDraft(): PlanningPoDraft | null {
  try {
    const raw =
      localStorage.getItem(PLANNING_PO_DRAFT_KEY) ?? sessionStorage.getItem(PLANNING_PO_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PlanningPoDraft;
  } catch {
    return null;
  }
}

export function clearPlanningPoDraft(): void {
  try {
    localStorage.removeItem(PLANNING_PO_DRAFT_KEY);
    sessionStorage.removeItem(PLANNING_PO_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export function buildPlanningPoNote(line: DemandLine): string {
  const soList = [...new Set(line.linkedSalesOrders.map((s: LinkedSalesOrderDemand) => s.soNumber))].join(", ");
  if (line.isBatchable) {
    return `Consolidated purchase for ${line.itemName} — batch covering ${line.linkedSalesOrders.length} job requirement(s) across SO(s): ${soList}.`;
  }
  return `Purchase planning — ${line.itemName} for SO(s): ${soList}.`;
}
