import type { PurchaseOrder } from "./purchaseOrder.types";
import type { Vendor } from "./vendor.types";

export interface GoodsReceiptItem {
  id?: number;
  goodsReceiptId?: number;
  poItemId?: number | null;
  itemId?: number | null;
  orderedQty?: number;
  receivedQty?: number;
  acceptedQty?: number;
  rejectedQty?: number;
  remainingQty?: number;
  qualityStatus?: string | null;
  issueNotes?: string | null;
  expectedRemainingDate?: string | null;
  attachments?: string[] | null;
  itemLabel?: string;
  ownershipSource?: string | null;
  ownership_source?: string | null;
}

export interface GoodsReceipt {
  id: number;
  poId?: number | null;
  jobId?: number | null;
  grnNumber: string;
  lotNumber?: string | null;
  receivedDate?: string | null;
  receivedBy?: string | null;
  status: string;
  notes?: string | null;
  totalReceivedQty?: number;
  totalAcceptedQty?: number;
  totalRejectedQty?: number;
  attachments?: string[] | null;
  items?: GoodsReceiptItem[];
  purchaseOrder?: PurchaseOrder & { vendor?: Vendor };
  isFreeIssue?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GoodsReceiptSummary {
  total: number;
  totalReceivedQty: number;
  totalAcceptedQty: number;
  totalRejectedQty: number;
}

export interface GrnPendingItem {
  poItemId: number;
  itemId: number | null;
  itemLabel: string;
  orderedQty: number;
  receivedSoFar: number;
  pendingQty: number;
  rejectedSoFar?: number;
  expectedReceiveDate?: string | null;
}

/** Per-line receiving totals on a PO (all lines, for PO form display). */
export interface GrnReceivingLine {
  poItemId: number;
  orderedQty: number;
  receivedSoFar: number;
  acceptedSoFar?: number;
  rejectedSoFar: number;
  pendingQty: number;
}

export interface GrnItemDraft {
  id?: number;
  poItemId: number | null;
  itemId: number | null;
  itemLabel: string;
  /** Full PO line quantity (context for partial receipts). */
  poOrderedQty?: number;
  /** PO-wide open acceptance (ordered − cumulative accepted). Used for Pending column on saved GRNs. */
  openAcceptanceQty?: number;
  orderedQty: number;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  qualityStatus: string;
  issueNotes: string;
  expectedRemainingDate: string;
  attachments: string[];
  previousReceivedQty?: number;
  /** Set when this line is already fully received and the quantity must stay fixed. */
  receivedQtyLocked?: boolean;
}

export interface VendorPerformanceRow {
  vendorId?: number;
  vendorName: string;
  city?: string;
  grnCount: number;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  acceptanceRate: number;
  rejectionRate: number;
}

const num = (v: unknown) => Number(v) || 0;

export function grnItemOrdered(item: GoodsReceiptItem): number {
  return num(item.orderedQty ?? (item as any).ordered_qty);
}

export function grnItemReceived(item: GoodsReceiptItem): number {
  return num(item.receivedQty ?? (item as any).received_qty);
}

export function grnItemAccepted(item: GoodsReceiptItem): number {
  return num(item.acceptedQty ?? (item as any).accepted_qty);
}

export function grnItemRejected(item: GoodsReceiptItem): number {
  return num(item.rejectedQty ?? (item as any).rejected_qty);
}

export function grnTotalsFromItems(grn: GoodsReceipt) {
  const items = grn.items || [];
  const totalOrdered = items.reduce((s, i) => s + grnItemOrdered(i), 0);
  const totalReceived =
    items.reduce((s, i) => s + grnItemReceived(i), 0) || num(grn.totalReceivedQty);
  const totalAccepted =
    items.reduce((s, i) => s + grnItemAccepted(i), 0) || num(grn.totalAcceptedQty);
  const totalRejected =
    items.reduce((s, i) => s + grnItemRejected(i), 0) || num(grn.totalRejectedQty);
  const totalPending = Math.max(0, totalOrdered - totalReceived);
  return { totalOrdered, totalReceived, totalAccepted, totalRejected, totalPending };
}

export function grnDisplayStatus(grn: GoodsReceipt): { label: string; key: string } {
  const grnStatus = (grn.status || "").toLowerCase();
  const poStatus = (grn.purchaseOrder?.status || "").toLowerCase();
  const { totalPending } = grnTotalsFromItems(grn);

  if (grnStatus === "draft") return { label: "Pending", key: "pending" };
  if (totalPending > 0 || poStatus === "partially received") {
    return { label: "Partially Received", key: "partial" };
  }
  return { label: "Received", key: "received" };
}

export function grnDisplayNumber(grn: GoodsReceipt): { grn: string; lot: string } {
  let grnDisplay = grn.grnNumber || `GRN-${grn.id}`;
  let lotDisplay = grn.lotNumber || "—";
  if (String(grnDisplay).startsWith("LOT No.") && (!grn.lotNumber || grn.lotNumber === "—")) {
    lotDisplay = grnDisplay;
    grnDisplay = `GRN-${grn.id}`;
  }
  return { grn: grnDisplay, lot: lotDisplay };
}

export function computeVendorPerformance(grns: GoodsReceipt[]): VendorPerformanceRow[] {
  const map = new Map<string, VendorPerformanceRow>();

  for (const g of grns) {
    const vendor = g.purchaseOrder?.vendor;
    const name = vendor?.vendorName || "Unknown Vendor";
    const key = String(vendor?.id ?? name);
    const existing = map.get(key) || {
      vendorId: vendor?.id,
      vendorName: name,
      city: vendor?.billingAddress || vendor?.address || undefined,
      grnCount: 0,
      receivedQty: 0,
      acceptedQty: 0,
      rejectedQty: 0,
      acceptanceRate: 0,
      rejectionRate: 0,
    };
    existing.grnCount += 1;
    existing.receivedQty += num(g.totalReceivedQty);
    existing.acceptedQty += num(g.totalAcceptedQty);
    existing.rejectedQty += num(g.totalRejectedQty);
    map.set(key, existing);
  }

  return Array.from(map.values())
    .map((v) => ({
      ...v,
      acceptanceRate: v.receivedQty > 0 ? Math.round((v.acceptedQty / v.receivedQty) * 1000) / 10 : 0,
      rejectionRate: v.receivedQty > 0 ? Math.round((v.rejectedQty / v.receivedQty) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.receivedQty - a.receivedQty);
}
