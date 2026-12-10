import type { PurchaseOrder, PurchaseOrderItemDto } from "../types/purchaseOrder.types";

export interface PoGrnLineSnapshot {
  po_item_id?: number;
  poItemId?: number;
  ordered_qty?: number;
  orderedQty?: number;
  received_qty?: number;
  receivedQty?: number;
  accepted_qty?: number;
  acceptedQty?: number;
}

export interface PoGrnSnapshot {
  id?: number;
  items?: PoGrnLineSnapshot[];
}

export interface PoPendingLine {
  poItemId: number;
  itemLabel: string;
  orderedQty: number;
  receivedQty: number;
  pendingQty: number;
}

export interface PoPendingSummary {
  totalPendingQty: number;
  linesWithPending: number;
  totalLines: number;
  lines: PoPendingLine[];
}

const poItemKey = (id?: number | null) => (id != null ? Number(id) : null);

export function computePoPendingSummary(po: PurchaseOrder & { grns?: PoGrnSnapshot[] }): PoPendingSummary | null {
  const status = (po.status || po.receivingStatus || "").toLowerCase();
  const isReceiving = status === "partially received" || status === "received";
  if (!isReceiving) return null;

  const poItems = po.items || [];
  if (poItems.length === 0) return null;

  const acceptedByPoItem = new Map<number, number>();
  for (const grn of po.grns || []) {
    for (const it of grn.items || []) {
      let pid = poItemKey(it.po_item_id ?? it.poItemId);
      if (pid == null && (it as any).item_id != null) {
        const matched = poItems.find((p) => p.itemId === (it as any).item_id);
        if (matched?.id) pid = Number(matched.id);
      }
      if (pid == null && poItems.length === 1 && poItems[0].id) {
        pid = Number(poItems[0].id);
      }
      if (pid == null) continue;
      const aq = Number(it.accepted_qty ?? it.acceptedQty ?? it.received_qty ?? it.receivedQty ?? 0);
      acceptedByPoItem.set(pid, (acceptedByPoItem.get(pid) || 0) + aq);
    }
  }

  const lines: PoPendingLine[] = [];
  let totalPendingQty = 0;

  for (const item of poItems) {
    const pid = poItemKey(item.id);
    const orderedQty = Number(item.orderQuantity) || 0;
    const acceptedQty = pid != null ? acceptedByPoItem.get(pid) || 0 : 0;
    const pendingQty = Math.max(0, orderedQty - acceptedQty);
    if (pendingQty > 0) {
      lines.push({
        poItemId: pid || 0,
        itemLabel: item.itemDescription || item.itemNumber || "Item",
        orderedQty,
        receivedQty: acceptedQty,
        pendingQty,
      });
      totalPendingQty += pendingQty;
    }
  }

  if (lines.length === 0 && status !== "partially received") return null;

  return {
    totalPendingQty,
    linesWithPending: lines.length,
    totalLines: poItems.length,
    lines,
  };
}

export function pendingForPoItem(
  summary: PoPendingSummary | null | undefined,
  item: PurchaseOrderItemDto
): { receivedQty: number; pendingQty: number } | null {
  if (!summary || !item.id) return null;
  const line = summary.lines.find((l) => l.poItemId === item.id);
  if (!line) {
    const ordered = Number(item.orderQuantity) || 0;
    return { receivedQty: ordered, pendingQty: 0 };
  }
  return { receivedQty: line.receivedQty, pendingQty: line.pendingQty };
}
