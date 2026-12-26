import type { QuotationLineItem } from "../types/quotation.types";
import type { SalesOrderItemDto } from "../types/salesOrder.types";

/** True when `key` is a persisted sales_order_items.id. */
export function isPersistedSalesOrderLineKey(key: string | null | undefined): boolean {
  return Boolean(key && /^\d+$/.test(String(key)));
}

const newCanvasLineKey = () => Math.random().toString(36).slice(2, 10);

/** Ensure each canvas row has a unique `key` (duplicate SO ids break React rows and inline edit). */
export function ensureUniqueCanvasLineKeys(lines: QuotationLineItem[]): QuotationLineItem[] {
  const seen = new Set<string>();
  return lines.map((line) => {
    const k = String(line.key);
    if (!seen.has(k)) {
      seen.add(k);
      return line;
    }
    const fresh = newCanvasLineKey();
    seen.add(fresh);
    return { ...line, key: fresh };
  });
}

function lineIndexByKey(canvasLines: QuotationLineItem[], selectedKey: string): number {
  return canvasLines.findIndex((i) => String(i.key) === String(selectedKey));
}

/** True when a canvas row is the same persisted SO line (not a replacement row at the same index). */
export function canvasLineLikelyMatchesSoRow(
  line: QuotationLineItem,
  soRow: SalesOrderItemDto
): boolean {
  if (isPersistedSalesOrderLineKey(line.key) && Number(line.key) === Number(soRow.id)) {
    return true;
  }
  const title = (line.item_title || "").trim();
  const soTitle = (soRow.itemTitle || "").trim();
  if (!title || title !== soTitle) return false;

  const lineItemId = Number(line.itemId ?? 0);
  const soItemId = Number(soRow.itemId ?? 0);
  if (lineItemId > 0 || soItemId > 0) {
    if (lineItemId !== soItemId) return false;
  }

  const qtyMatch = Number(line.quantity || 0) === Number(soRow.quantity || 0);
  const priceMatch = Math.abs(Number(line.price) - Number(soRow.price || 0)) < 0.02;
  return qtyMatch && priceMatch;
}

/** Same order as SO API items ↔ canvas rows (required for duplicate catalog lines). */
export function salesOrderLineIdAtCanvasIndex(
  _canvasLines: QuotationLineItem[],
  soLines: SalesOrderItemDto[],
  index: number
): number | null {
  if (index < 0) return null;
  const id = soLines[index]?.id;
  return id != null && Number(id) > 0 ? Number(id) : null;
}

/** Resolve sales_order_items.id for a canvas line (key may be stale or ambiguous). */
export function resolveSalesOrderLineId(
  selectedKey: string | null | undefined,
  canvasLines: QuotationLineItem[],
  soLines: SalesOrderItemDto[]
): number | null {
  if (!selectedKey) return null;

  const idx = lineIndexByKey(canvasLines, selectedKey);
  // When multiple canvas rows share a key, findIndex returns the first — prefer explicit index APIs instead.
  const duplicateKeys =
    canvasLines.filter((l) => String(l.key) === String(selectedKey)).length > 1;

  if (!duplicateKeys) {
    const byIndex = idx >= 0 ? salesOrderLineIdAtCanvasIndex(canvasLines, soLines, idx) : null;
    if (byIndex != null && idx >= 0) {
      const soRow = soLines[idx];
      if (soRow && canvasLineLikelyMatchesSoRow(canvasLines[idx], soRow)) return byIndex;
    }
  }

  // Stale duplicate keys: never return a shared key id — caller must use canvas index.
  if (isPersistedSalesOrderLineKey(selectedKey)) {
    if (duplicateKeys) return null;
    if (idx >= 0) {
      const atIdx = salesOrderLineIdAtCanvasIndex(canvasLines, soLines, idx);
      if (atIdx != null) return atIdx;
    }
    return Number(selectedKey);
  }

  const line = idx >= 0 ? canvasLines[idx] : canvasLines.find((i) => String(i.key) === String(selectedKey));
  if (!line) return null;

  const qid = (line as { quotation_item_id?: number | null }).quotation_item_id;
  if (qid != null) {
    const byQuote = soLines.find((s) => s.id && Number(s.quotation_item_id) === Number(qid));
    if (byQuote?.id) return byQuote.id;
  }

  if (line.itemId != null) {
    const title = (line.item_title || "").trim();
    const price = Number(line.price);
    const matches = soLines.filter(
      (s) =>
        s.id &&
        Number(s.itemId) === Number(line.itemId) &&
        Number(s.quantity) === Number(line.quantity || 0) &&
        (s.itemTitle || "").trim() === title &&
        Math.abs(Number(s.price) - price) < 0.02
    );
    if (matches.length === 1) return matches[0].id!;
    // Duplicate catalog lines: prefer the SO row at the same canvas index.
    if (idx >= 0 && matches.length > 1) {
      const atIdx = soLines[idx];
      if (atIdx?.id && matches.some((m) => Number(m.id) === Number(atIdx.id))) {
        return Number(atIdx.id);
      }
    }
    if (idx >= 0) {
      const atIdx = soLines[idx];
      if (atIdx?.id && Number(atIdx.itemId) === Number(line.itemId)) {
        return Number(atIdx.id);
      }
    }
  }

  return null;
}

/**
 * Resolve persisted sales_order_items.id for save — index-first, never reuse an id twice.
 * Rows beyond `soLines.length` are treated as new lines (no id) unless already consumed.
 */
export function resolveCanvasLineIdForSave(
  canvasLines: QuotationLineItem[],
  soLines: SalesOrderItemDto[],
  index: number,
  consumedIds: Set<number>
): number | undefined {
  const line = canvasLines[index];
  if (!line) return undefined;

  // Another earlier canvas row already owns this key → this row must be a new SO line.
  const key = String(line.key ?? "");
  if (key) {
    const earlierOwnsKey = canvasLines.some((l, i) => i < index && String(l.key) === key);
    if (earlierOwnsKey) return undefined;
  }

  const soRow = soLines[index];
  const byIndex = salesOrderLineIdAtCanvasIndex(canvasLines, soLines, index);
  if (
    byIndex != null &&
    !consumedIds.has(byIndex) &&
    soRow &&
    canvasLineLikelyMatchesSoRow(line, soRow)
  ) {
    consumedIds.add(byIndex);
    return byIndex;
  }

  // Unique persisted key that still exists on the server and isn't used yet.
  if (isPersistedSalesOrderLineKey(key)) {
    const keyId = Number(key);
    if (
      !consumedIds.has(keyId) &&
      soLines.some((s) => Number(s.id) === keyId)
    ) {
      consumedIds.add(keyId);
      return keyId;
    }
  }

  return undefined;
}

/** Align canvas `key` with persisted SO line ids (fixes stale / ambiguous keys). */
export function reconcileCanvasLineKeysWithSoItems(
  canvasLines: QuotationLineItem[],
  soLines: SalesOrderItemDto[]
): QuotationLineItem[] {
  if (!soLines.length || !canvasLines.length) return ensureUniqueCanvasLineKeys(canvasLines);

  const usedSoIds = new Set<number>();
  const sameLength = canvasLines.length === soLines.length;

  const reconciled = canvasLines.map((line, idx) => {
    if (idx < soLines.length && soLines[idx]?.id) {
      const soRow = soLines[idx]!;
      const id = soRow.id!;
      if (canvasLineLikelyMatchesSoRow(line, soRow)) {
        usedSoIds.add(id);
        return { ...line, key: String(id) };
      }
    }

    // Extra canvas rows (not yet on server) must not steal an existing SO line id.
    if (idx >= soLines.length) {
      if (isPersistedSalesOrderLineKey(line.key) && usedSoIds.has(Number(line.key))) {
        return { ...line, key: newCanvasLineKey() };
      }
      if (isPersistedSalesOrderLineKey(line.key) && !usedSoIds.has(Number(line.key))) {
        usedSoIds.add(Number(line.key));
        return line;
      }
      return line;
    }

    if (isPersistedSalesOrderLineKey(line.key) && !usedSoIds.has(Number(line.key))) {
      usedSoIds.add(Number(line.key));
      return line;
    }

    const qid = (line as { quotation_item_id?: number | null }).quotation_item_id;
    let match: SalesOrderItemDto | undefined;

    if (qid != null) {
      match = soLines.find(
        (s) => s.id && !usedSoIds.has(s.id) && Number(s.quotation_item_id) === Number(qid)
      );
    }

    // Only fuzzy-match when canvas and server line counts match (avoid linking new rows to old SO lines).
    if (!match && sameLength && line.itemId != null) {
      const title = (line.item_title || "").trim();
      const price = Number(line.price);
      const candidates = soLines.filter(
        (s) =>
          s.id &&
          !usedSoIds.has(s.id) &&
          Number(s.itemId) === Number(line.itemId) &&
          Number(s.quantity) === Number(line.quantity || 0) &&
          (s.itemTitle || "").trim() === title &&
          Math.abs(Number(s.price) - price) < 0.02
      );
      if (candidates.length === 1) match = candidates[0];
    }

    if (match?.id) {
      usedSoIds.add(match.id);
      return { ...line, key: String(match.id) };
    }

    if (isPersistedSalesOrderLineKey(line.key) && usedSoIds.has(Number(line.key))) {
      return { ...line, key: newCanvasLineKey() };
    }

    return line;
  });

  return ensureUniqueCanvasLineKeys(reconciled);
}
