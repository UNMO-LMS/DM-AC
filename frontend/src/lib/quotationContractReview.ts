import type { QuotationLineItem } from "../types/quotation.types";
import type { Contract } from "../types/contract.types";

export function quotationLinePartLabel(item: QuotationLineItem): string {
  const label =
    item.item_subtitle ||
    item.item_title ||
    (item as any).item?.itemId ||
    (item as any).item?.itemName ||
    "";
  return String(label || item.key || "").trim();
}

export function normalizePartKey(part: string | null | undefined): string {
  return String(part || "").trim().toLowerCase();
}

export function findContractForLine(
  contracts: Contract[],
  partLabel: string
): Contract | undefined {
  const key = normalizePartKey(partLabel);
  if (!key) return undefined;
  return contracts.find((c) => normalizePartKey(c.partNo) === key);
}

export function contractReviewLineStatus(contract?: Contract | null): "none" | "pending" | "approved" | "rejected" {
  if (!contract) return "none";
  const st = String(contract.status || "").toLowerCase();
  if (st === "rejected" || contract.cancellation === "Yes") return "rejected";
  if (st === "approved" || contract.is_completed) return "approved";
  return "pending";
}

export function openNewContractReviewTab(params: {
  quotationId: number;
  partNo: string;
  customerName?: string;
}) {
  const qs = new URLSearchParams({
    quotationId: String(params.quotationId),
    partNo: params.partNo,
  });
  if (params.customerName?.trim()) {
    qs.set("customerName", params.customerName.trim());
  }
  window.open(`/app/contracts/add?${qs.toString()}`, "_blank", "noopener,noreferrer");
}
