/** Parse line snapshots stored in item-edit-history oldValue/newValue. */

export function parseHistoryItemSnapshot(
  raw: string | null | undefined
): Record<string, unknown> | null {
  if (raw == null || String(raw).trim() === "") return null;
  const text = String(raw).trim();
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* legacy "qty × price" */
  }
  const m = text.match(/^(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)$/i);
  if (m) {
    const quantity = Math.max(1, Math.round(Number(m[1])) || 1);
    const price = Number(m[2]) || 0;
    return { quantity, price, total: quantity * price };
  }
  return null;
}

export function historySnapshotHasUsableLine(snap: Record<string, unknown> | null): boolean {
  if (!snap) return false;
  // Full JSON snapshots always have enough to rebuild; legacy qty×price needs a title from the entry.
  if (snap.item_title != null || snap.itemTitle != null || snap.itemDescription != null) return true;
  if (snap.quantity != null || snap.orderQuantity != null || snap.price != null || snap.unitPrice != null) {
    return true;
  }
  return false;
}
