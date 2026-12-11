import type { GoodsReceipt, GrnItemDraft, GrnPendingItem, GrnReceivingLine } from "../types/goodsReceipt.types";
import { PO_STATUSES } from "../types/purchaseOrder.types";
import { goodsReceiptService } from "../api/goodsReceiptService";
import { api } from "./api";

export const normalizePoStatusLabel = (value: string): string => {
  const lower = (value || "draft").toLowerCase();
  const match = PO_STATUSES.find((s) => s.toLowerCase() === lower);
  return match || value || "Draft";
};

export type GrnModalMode = "first" | "new" | "edit" | "view";

/**
 * A partial receipt can still correct the quantity.
 * Marking the purchase order Received fixes the quantity, including on the goods receipt that follows.
 */
export function shouldLockGrnReceivedQty(_mode: GrnModalMode, poStatus: string): boolean {
  return isReceivedPoStatus(poStatus);
}

const localYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const looksLikeItemCode = (value: string) =>
  /^IT#?\d+$/i.test(value.trim()) || /^Item\s*#?\d+$/i.test(value.trim()) || /^\d+$/.test(value.trim());

/** Prefer human item name; never fall back to bare IT# / Item #id codes. */
export const resolveGrnItemLabel = (label?: string | null) => {
  const raw = (label || "").trim();
  if (!raw || looksLikeItemCode(raw)) return "Item";
  const namePart = raw.split(/\s+[—–-]\s+/)[0]?.trim() || raw;
  return namePart || "Item";
};

async function getCurrentUserDisplayName(): Promise<string> {
  try {
    const res = await api.get("/api/auth/me");
    const u = res.data?.user;
    return (u?.fullName || u?.email || "").trim();
  } catch {
    try {
      const res = await api.get("/api/dashboard-data");
      const u = res.data?.user || res.data;
      return (u?.fullName || u?.name || u?.email || "").trim();
    } catch {
      return "";
    }
  }
}

export const isPartialPoStatus = (status: string) =>
  (status || "").toLowerCase() === "partially received";

export const isReceivedPoStatus = (status: string) =>
  (status || "").toLowerCase() === "received";

/** Display label for GRN Receipt Details "Source" — derived, not a DB column. */
export function resolveGrnSourceLabel(input: {
  isFreeIssue?: boolean;
  grnNumber?: string | null;
  poId?: number | null;
  poType?: string | null;
  isBlankPo?: boolean;
  customerId?: number | null;
  vendorId?: number | null;
  ownershipSource?: string | null;
}): string {
  const ownership = String(input.ownershipSource || "").toLowerCase();
  // Blank PO replacements also use GRN-FREE-* numbers — classify ownership / blank PO first.
  if (ownership === "blank_po_replacement") return "Blank PO Replacement";
  const blankPo =
    input.isBlankPo === true ||
    (input.customerId != null && Number(input.customerId) > 0 && !input.vendorId);
  if (blankPo) return "Blank PO Replacement";

  if (ownership === "customer_free_issue") return "Customer Free Issue";

  const grn = String(input.grnNumber || "").toUpperCase();
  const freeIssue =
    input.isFreeIssue === true ||
    !input.poId ||
    (grn.startsWith("GRN-FREE") && !input.poId);
  if (freeIssue) return "Customer Free Issue";

  const poType = String(input.poType || "").toLowerCase();
  if (poType === "subcontractor" || poType === "subcontract") {
    return "Subcontract";
  }

  return "Vendor Purchase";
}

export async function loadGrnModalDraft(
  poId: number,
  poStatus: string,
  mode: GrnModalMode,
  grnId?: number | null
): Promise<{
  items: GrnItemDraft[];
  grnNumber: string;
  lotNumber: string;
  receivedDate: string;
  receivedBy: string;
  status: string;
  notes: string;
  attachments: string[];
  editGrnId: number | null;
}> {
  const isPartial = isPartialPoStatus(poStatus);

  if ((mode === "edit" || mode === "view") && grnId) {
    // Prefer PO-scoped list — it enriches itemLabel with item names (not IT# codes).
    const [list, pendingResult] = await Promise.all([
      goodsReceiptService.listByPurchaseOrder(poId),
      goodsReceiptService.getPendingItems(poId).catch(() => ({ pendingItems: [] as GrnPendingItem[] })),
    ]);
    const grn = list.find((g) => g.id === Number(grnId)) ?? (await goodsReceiptService.getById(grnId));
    if (!grn) throw new Error("Goods receipt not found");
    const pendingByPoItem = new Map(pendingResult.pendingItems.map((p) => [Number(p.poItemId), p]));

    return {
      editGrnId: grn.id,
      grnNumber: grn.grnNumber || "",
      lotNumber: grn.lotNumber || "",
      receivedDate: (grn.receivedDate || localYmd()).toString().slice(0, 10),
      receivedBy: grn.receivedBy || "",
      status: grn.status || "Received",
      notes: grn.notes || "",
      attachments: Array.isArray(grn.attachments) ? grn.attachments : [],
      items: (grn.items || []).map((it) => {
        const received = Number(it.receivedQty) || 0;
        const storedOrdered = Number(it.orderedQty) || 0;
        const pending = it.poItemId != null ? pendingByPoItem.get(Number(it.poItemId)) : undefined;
        // Cap is this receipt plus whatever is still open, so a partial line can be
        // raised or lowered without exceeding the PO quantity already taken elsewhere.
        const stillOpen = pending ? Math.max(0, Number(pending.pendingQty) || 0) : 0;
        const receivedSoFar = pending ? Math.max(0, Number(pending.receivedSoFar) || 0) : received;
        const otherReceived = Math.max(0, receivedSoFar - received);
        const cap = pending ? received + stillOpen : Math.max(storedOrdered, received);
        const poOrdered = pending ? Math.max(0, Number(pending.orderedQty) || 0) : storedOrdered;
        const openAcceptance = pending ? Math.max(0, Number(pending.pendingQty) || 0) : Math.max(0, poOrdered - (Number(it.acceptedQty) || 0));
        const lineFullyReceived = received > 0 && openAcceptance <= 0;
        return {
          id: it.id,
          poItemId: it.poItemId ?? null,
          itemId: it.itemId ?? null,
          itemLabel: resolveGrnItemLabel(it.itemLabel),
          poOrderedQty: poOrdered || storedOrdered,
          openAcceptanceQty: openAcceptance,
          orderedQty: cap,
          previousReceivedQty: otherReceived,
          receivedQty: Math.min(received, cap),
          receivedQtyLocked: isReceivedPoStatus(poStatus) || lineFullyReceived,
          acceptedQty: Number(it.acceptedQty ?? (it as any).accepted_qty) || 0,
          rejectedQty: Number(it.rejectedQty ?? (it as any).rejected_qty) || 0,
          qualityStatus: it.qualityStatus || "Good",
          issueNotes: it.issueNotes || "",
          expectedRemainingDate: toDateInputValue(it.expectedRemainingDate),
          attachments: Array.isArray(it.attachments) ? it.attachments : [],
        };
      }),
    };
  }

  const [{ pendingItems }, next, currentUserName] = await Promise.all([
    goodsReceiptService.getPendingItems(poId),
    goodsReceiptService.getNextNumber(poId),
    getCurrentUserDisplayName(),
  ]);
  if (pendingItems.length === 0) {
    throw new Error("All items have been fully received for this purchase order.");
  }

  const items = mapPendingToDraft(pendingItems, mode, isPartial);

  return {
    editGrnId: null,
    grnNumber: next.grnNumber,
    lotNumber: next.lotNumber,
    receivedDate: localYmd(),
    receivedBy: currentUserName,
    status: isPartial ? "Partially Received" : "Received",
    notes: "",
    attachments: [],
    items,
  };
}

/** HTML date inputs only accept YYYY-MM-DD. Anything else is shown as empty so a new date can be entered. */
export function toDateInputValue(value: unknown): string {
  if (value == null || value === "") return "";
  const match = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function mapPendingToDraft(
  pendingItems: GrnPendingItem[],
  _mode: GrnModalMode,
  _isPartial: boolean
): GrnItemDraft[] {
  return pendingItems.map((p) => {
    const orderedQty = Math.max(0, Number(p.pendingQty) || 0);

    return {
      poItemId: p.poItemId,
      itemId: p.itemId,
      itemLabel: resolveGrnItemLabel(p.itemLabel),
      poOrderedQty: p.orderedQty,
      openAcceptanceQty: Math.max(0, Number(p.pendingQty) || 0),
      orderedQty,
      previousReceivedQty: p.receivedSoFar,
      receivedQty: orderedQty,
      acceptedQty: orderedQty,
      rejectedQty: 0,
      qualityStatus: "Good",
      issueNotes: "",
      expectedRemainingDate: toDateInputValue(p.expectedReceiveDate),
      attachments: [],
    };
  });
}

export function validateGrnItems(items: GrnItemDraft[], poStatus: string): string | null {
  if (items.length === 0) return "No line items to save";

  for (const item of items) {
    const ordered = Math.max(0, item.orderedQty);
    const received = Math.max(0, item.receivedQty);
    const accepted = Math.max(0, item.acceptedQty);
    const rejected = Math.max(0, item.rejectedQty);

    if (received > ordered) {
      return `Received quantity cannot exceed ordered quantity for ${item.itemLabel}.`;
    }
    if (accepted > received) {
      return `Accepted quantity cannot exceed received quantity for ${item.itemLabel}.`;
    }
    if (rejected > received) {
      return `Rejected quantity cannot exceed received quantity for ${item.itemLabel}.`;
    }
    if (received > 0 && accepted + rejected !== received) {
      return `Accepted quantity (${accepted}) plus rejected quantity (${rejected}) must equal received quantity (${received}) for ${item.itemLabel}.`;
    }
  }

  const receivingSomething = items.some((it) => Math.max(0, it.receivedQty) > 0);
  if (!receivingSomething) {
    return "Enter the quantity received on at least one line.";
  }

  // A short delivery is a partial receipt whether or not the PO was already partial.
  const partialReceipt = isPartialPoStatus(poStatus) || grnHasPendingQty(items);
  if (partialReceipt) {
    const missingDate = items.some((it) => {
      const pending = grnLinePendingQty(it);
      return Math.max(0, it.receivedQty) > 0 && pending > 0 && !toDateInputValue(it.expectedRemainingDate);
    });
    if (missingDate) {
      return "When there is pending quantity, please select an Expected By Date for the remaining quantity.";
    }
  }

  return null;
}

/**
 * Pending shown on the GRN grid:
 * - Saved GRN line (has id): PO still to accept (openAcceptanceQty).
 * - New GRN line: PO qty still open after this receipt —
 *   full delivery (received ≥ open): Received − Accepted;
 *   short delivery: (open − Received) plus Rejected on this line, unless the whole delivery is rejected
 *   (then still open − Received only, same as qty not on the truck).
 */
export function grnLinePendingQty(item: GrnItemDraft): number {
  const open =
    item.openAcceptanceQty != null && Number.isFinite(Number(item.openAcceptanceQty))
      ? Math.max(0, Number(item.openAcceptanceQty))
      : Math.max(
          0,
          Math.max(0, Number(item.poOrderedQty ?? item.orderedQty) || 0) -
            Math.max(0, Number(item.acceptedQty) || 0)
        );

  if (item.id == null) {
    const received = Math.max(0, Number(item.receivedQty) || 0);
    const accepted = Math.max(0, Number(item.acceptedQty) || 0);
    const rejected = Math.max(0, Number(item.rejectedQty) || 0);
    if (received >= open) {
      return Math.max(0, received - accepted);
    }
    const notOnThisDelivery = Math.max(0, open - received);
    if (received > 0 && rejected >= received) {
      return notOnThisDelivery;
    }
    return notOnThisDelivery + rejected;
  }
  return open;
}

export function grnHasPendingQty(items: GrnItemDraft[]) {
  return items.some((it) => grnLinePendingQty(it) > 0);
}

/** Rejected on a line: stored rejected_qty, or received minus accepted when legacy rows omitted reject. */
export function grnLineRejectedQty(
  received: number,
  accepted: number,
  storedRejected?: number
): number {
  const r = Math.max(0, Number(received) || 0);
  const a = Math.min(Math.max(0, Number(accepted) || 0), r);
  const stored = Math.max(0, Number(storedRejected) || 0);
  return Math.max(stored, r - a);
}

export function grnLineHasAcceptRejectDetail(
  item: Pick<GrnItemDraft, "receivedQty" | "acceptedQty" | "rejectedQty">
): boolean {
  const received = Math.max(0, Number(item.receivedQty) || 0);
  if (received <= 0) return false;
  return grnLineRejectedQty(received, item.acceptedQty, item.rejectedQty) > 0;
}

export function grnPoRejectedSoFar(
  receivedSoFar: number,
  acceptedSoFar: number,
  storedRejectedSoFar?: number
): number {
  return grnLineRejectedQty(receivedSoFar, acceptedSoFar, storedRejectedSoFar);
}

/** Cumulative receiving per PO line from saved GRNs (source of truth for PO item grid). */
export function buildReceivingLinesFromGrnList(
  grnList: GoodsReceipt[],
  poItems: { id?: number; orderQuantity?: number | string }[]
): GrnReceivingLine[] {
  const byPoItem = new Map<number, { received: number; accepted: number; rejected: number }>();

  for (const grn of grnList) {
    for (const it of grn.items || []) {
      const pid = Number(it.poItemId ?? (it as { po_item_id?: number }).po_item_id);
      if (!Number.isFinite(pid)) continue;
      const cur = byPoItem.get(pid) ?? { received: 0, accepted: 0, rejected: 0 };
      cur.received += Number(it.receivedQty ?? (it as { received_qty?: number }).received_qty) || 0;
      cur.accepted += Number(it.acceptedQty ?? (it as { accepted_qty?: number }).accepted_qty) || 0;
      cur.rejected += Number(it.rejectedQty ?? (it as { rejected_qty?: number }).rejected_qty) || 0;
      byPoItem.set(pid, cur);
    }
  }

  return poItems
    .filter((pi) => pi.id != null)
    .map((pi) => {
      const poItemId = Number(pi.id);
      const orderedQty = Number(pi.orderQuantity) || 0;
      const agg = byPoItem.get(poItemId) ?? { received: 0, accepted: 0, rejected: 0 };
      const acceptedSoFar = agg.accepted;
      const pendingQty = Math.max(0, orderedQty - acceptedSoFar);
      const receivedSoFar = agg.received;
      const rejectedSoFar = grnPoRejectedSoFar(receivedSoFar, acceptedSoFar, agg.rejected);
      return {
        poItemId,
        orderedQty,
        receivedSoFar,
        acceptedSoFar,
        rejectedSoFar,
        pendingQty,
      };
    });
}
