import type { QuotationItemDto, QuotationLineItem } from "../types/quotation.types";

const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";

/** Detect canvas edits during an in-flight save (line count, keys, pricing). */
export function canvasLineItemsFingerprint(lines: QuotationLineItem[]): string {
  return JSON.stringify(
    lines.map((l) => ({
      k: l.key,
      itemId: l.itemId,
      q: l.quantity,
      p: l.price,
      t: l.item_title,
      v: l.vendor_id,
      pm: l.pricingMode,
      s: l.item_subtitle,
      lt: l.lead_time || l.leadTime || null,
      mp: l.markup_pct ?? null,
      pt: l.priceTiers ?? null,
      n: l.notes ?? null,
      d: l.documents ?? null,
      fi: l.free_issue ?? false,
      fic: l.free_issue_components ?? null,
      w: l.isWon !== false,
    }))
  );
}

/** Database id for accept / SO transfer — never infer from React `key`. */
export function getPersistedQuotationItemId(line: QuotationLineItem): number | null {
  const id = line.quotationItemId;
  if (id == null || !Number.isFinite(Number(id))) return null;
  return Number(id);
}

/** Bulk save replaces rows; response may include additional-cost rows and id-ASC order. */
export function quotationItemIdsForLineKeys(
  lineItems: QuotationLineItem[],
  keys: string[]
): number[] {
  return keys
    .map((k) => {
      const line = lineItems.find((it) => it.key === k);
      return line ? getPersistedQuotationItemId(line) : null;
    })
    .filter((n): n is number => n != null);
}

function lineSaveSignature(row: {
  item_title?: string | null;
  item_subtitle?: string | null;
  quantity?: number | null;
  price?: number | null;
}): string {
  return [
    String(row.item_title || "")
      .trim()
      .toLowerCase(),
    String(row.item_subtitle || "")
      .trim()
      .toLowerCase(),
    Number(row.quantity) || 0,
    Number(row.price) || 0,
  ].join("|");
}

function isAdditionalCostRow(row: { item_subtitle?: string | null }): boolean {
  return String(row.item_subtitle || "") === ADDITIONAL_COST_SENTINEL;
}

/**
 * Map bulk-save response ids onto canvas lines.
 * Prefer id match, then title/qty/price signature, then remaining product rows in order.
 * Ignores additional-cost rows so they never steal a product line's id.
 */
export function mergeQuotationLineItemIdsFromBulkSave(
  lineItems: QuotationLineItem[],
  saved: QuotationItemDto[] | undefined | null
): QuotationLineItem[] {
  if (!saved?.length || !lineItems.length) return lineItems;

  const unused = saved.filter((row) => !isAdditionalCostRow(row));

  const takeById = (id: number | null | undefined): QuotationItemDto | null => {
    if (id == null || !Number.isFinite(Number(id))) return null;
    const idx = unused.findIndex((row) => Number(row.id) === Number(id));
    if (idx < 0) return null;
    return unused.splice(idx, 1)[0] ?? null;
  };

  const takeBySignature = (line: QuotationLineItem): QuotationItemDto | null => {
    const sig = lineSaveSignature(line);
    const idx = unused.findIndex((row) => lineSaveSignature(row) === sig);
    if (idx < 0) return null;
    return unused.splice(idx, 1)[0] ?? null;
  };

  return lineItems.map((line) => {
    const row = takeById(line.quotationItemId) || takeBySignature(line) || unused.shift() || null;
    if (!row?.id || !Number.isFinite(Number(row.id))) return line;
    const nextId = Number(row.id);
    if (nextId === line.quotationItemId) return line;
    return { ...line, quotationItemId: nextId };
  });
}

export function hasUnpersistedQuotationLines(lineItems: QuotationLineItem[]): boolean {
  return lineItems.some(
    (it) =>
      (!it.item_subtitle || it.item_subtitle !== ADDITIONAL_COST_SENTINEL) &&
      getPersistedQuotationItemId(it) == null
  );
}
