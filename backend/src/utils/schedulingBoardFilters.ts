import type { PurchaseOrder } from "../entity/PurchaseOrder";

/** Scheduling card label for fully subcontracted jobs from linked PO status. */
export function subcontractPoDisplayLabel(
  po: Pick<PurchaseOrder, "status" | "receivingStatus"> | null
): string {
  if (!po) return "Waiting for PO";
  const s = String(po.status || "").trim().toLowerCase();
  const r = String(po.receivingStatus || "").trim().toLowerCase();
  if (r === "received" || s === "received") return "Completed";
  if (s === "cancelled") return "Cancelled";
  if (s === "partially received") return "Subcontract in progress";
  if (s === "draft") return "Waiting for PO";
  if (s === "pending") return "Awaiting PO approval";
  if (s === "approved" || s === "ordered") return "Subcontract in progress";
  return "Waiting for PO";
}

/** Kanban scheduling_status driven by subcontract PO lifecycle (not machine timers). */
export function subcontractSchedulingFromPo(
  po: Pick<PurchaseOrder, "status" | "receivingStatus"> | null
): {
  schedulingStatus: "pending" | "running" | "completed" | "cancelled";
  displayStatus: string;
} {
  const displayStatus = subcontractPoDisplayLabel(po);
  if (displayStatus === "Completed") {
    return { schedulingStatus: "completed", displayStatus };
  }
  if (displayStatus === "Cancelled") {
    return { schedulingStatus: "cancelled", displayStatus };
  }
  if (displayStatus === "Subcontract in progress") {
    return { schedulingStatus: "running", displayStatus };
  }
  return { schedulingStatus: "pending", displayStatus };
}

/** Progress bar for fully subcontracted cards until PO is received. */
export function subcontractPoProgressPercent(
  po: Pick<PurchaseOrder, "status" | "receivingStatus"> | null
): number {
  const label = subcontractPoDisplayLabel(po);
  if (label === "Completed") return 100;
  if (label === "Subcontract in progress") return 65;
  if (label === "Awaiting PO approval") return 35;
  if (label === "Waiting for PO") return 15;
  return 0;
}

/** True when a subcontract assignment should appear on the scheduling subcontractor board. */
export function isSubcontractAssignmentInProgress(
  schedulingStatus: string | null | undefined,
  displayStatus: string | null | undefined
): boolean {
  const label = String(displayStatus || "").trim();
  if (label === "Completed" || label === "Cancelled") return false;

  const s = String(schedulingStatus || "").toLowerCase();
  if (s === "completed" || s === "cancelled") return false;
  if (["running", "paused", "setup_ready", "pending", "scheduled"].includes(s)) return true;

  if (label === "Subcontract in progress" || label === "Awaiting PO approval") return true;
  if (label === "Pending subcontract PO" || label === "Waiting for PO") return true;
  return false;
}
