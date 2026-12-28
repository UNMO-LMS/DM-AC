import { AppDataSource } from "../config/data-source";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";

export function normalizePoItemId(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function resolvePoItemIdForGrnLine(
  it: { poItemId?: number | null; itemId?: number | null; itemLabel?: string | null },
  poItems: PurchaseOrderItem[]
): number | null {
  let pid = normalizePoItemId(it.poItemId ?? (it as any).po_item_id);
  if (pid == null && it.itemId != null) {
    const matched = poItems.find((p) => p.itemId === it.itemId);
    if (matched) pid = matched.id;
  }
  if (pid == null && (it as any).itemLabel) {
    const lbl = String((it as any).itemLabel).trim().toLowerCase();
    const matched = poItems.find(
      (p) =>
        (p.itemDescription && p.itemDescription.trim().toLowerCase() === lbl) ||
        (p.itemNumber && p.itemNumber.trim().toLowerCase() === lbl)
    );
    if (matched) pid = matched.id;
  }
  if (pid == null && poItems.length === 1) {
    pid = poItems[0].id;
  }
  return pid;
}

async function buildCumulativeByPoItem(
  poId: number,
  field: "received" | "accepted" | "rejected",
  excludeGrnId?: number
): Promise<Map<number, number>> {
  const grnRepo = AppDataSource.getRepository(GoodsReceipt);
  const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
  const grns = await grnRepo.find({
    where: { poId },
    relations: ["items"],
    order: { createdAt: "ASC" },
  });
  const poItems = await poItemRepo.find({ where: { poId } });
  const map = new Map<number, number>();
  for (const grn of grns) {
    if (excludeGrnId && grn.id === excludeGrnId) continue;
    for (const it of grn.items || []) {
      const pid = resolvePoItemIdForGrnLine(it, poItems);
      if (pid == null) continue;
      const qty =
        field === "accepted"
          ? Number(it.acceptedQty ?? (it as any).accepted_qty ?? 0)
          : field === "rejected"
            ? Number(it.rejectedQty ?? (it as any).rejected_qty ?? 0)
            : Number(it.receivedQty ?? (it as any).received_qty ?? 0);
      map.set(pid, (map.get(pid) ?? 0) + qty);
    }
  }
  return map;
}

export async function getCumulativeReceivedByPoItem(
  poId: number,
  excludeGrnId?: number
): Promise<Map<number, number>> {
  return buildCumulativeByPoItem(poId, "received", excludeGrnId);
}

export async function getCumulativeAcceptedByPoItem(
  poId: number,
  excludeGrnId?: number
): Promise<Map<number, number>> {
  return buildCumulativeByPoItem(poId, "accepted", excludeGrnId);
}

export async function getCumulativeRejectedByPoItem(
  poId: number,
  excludeGrnId?: number
): Promise<Map<number, number>> {
  return buildCumulativeByPoItem(poId, "rejected", excludeGrnId);
}

export function sumCumulativeAcceptedByPoItem(map: Map<number, number>): number {
  let total = 0;
  for (const qty of map.values()) total += qty;
  return total;
}

/** Accepted units only — rejected GRN lines do not count toward job / inventory receipt. */
export async function getCumulativeAcceptedTotalForPo(
  poId: number,
  excludeGrnId?: number
): Promise<number> {
  const map = await getCumulativeAcceptedByPoItem(poId, excludeGrnId);
  return sumCumulativeAcceptedByPoItem(map);
}

/** True when any PO line still needs accepted qty to meet order quantity. */
export async function poHasOpenAcceptance(poId: number): Promise<boolean> {
  const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
  const poItems = await poItemRepo.find({ where: { poId } });
  const cumulativeAccepted = await getCumulativeAcceptedByPoItem(poId);
  for (const pi of poItems) {
    const ordered = Number(pi.orderQuantity || 0);
    if (ordered <= 0) continue;
    const pid = normalizePoItemId(pi.id);
    const accepted = (pid != null ? cumulativeAccepted.get(pid) : undefined) ?? 0;
    if (accepted < ordered) return true;
  }
  return false;
}
