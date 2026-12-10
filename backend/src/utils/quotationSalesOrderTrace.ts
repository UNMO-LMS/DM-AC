/**
 * Structured logs for Quotation → Sales Order create / append.
 * Filter server output with: QO→SO
 */
export function qoSoTrace(
  phase: string,
  payload: Record<string, unknown> = {}
): void {
  const ts = new Date().toISOString();
  try {
    console.log(`[QO→SO] ${ts} ${phase}`, JSON.stringify(payload));
  } catch {
    console.log(`[QO→SO] ${ts} ${phase}`, payload);
  }
}

export function summarizeQuoteLines(
  items: Array<{
    id?: number | null;
    item_title?: string | null;
    itemTitle?: string | null;
    quantity?: number | null;
    price?: number | null;
    isWon?: boolean | null;
    itemId?: number | null;
    item_id?: number | null;
    item_subtitle?: string | null;
  }> | null | undefined
) {
  return (items || []).map((qi) => ({
    qiId: qi.id ?? null,
    title: qi.item_title || qi.itemTitle || null,
    qty: Number(qi.quantity) || 0,
    price: Number(qi.price) || 0,
    isWon: qi.isWon !== false,
    catalogId: qi.itemId ?? qi.item_id ?? null,
    additionalCost: String(qi.item_subtitle || "") === "__ADDITIONAL_COST__",
  }));
}

export function summarizeSoLines(
  items: Array<{
    id?: number | null;
    itemTitle?: string | null;
    item_title?: string | null;
    quantity?: number | null;
    price?: number | null;
    quotation_item_id?: number | null;
    itemId?: number | null;
    item_id?: number | null;
  }> | null | undefined
) {
  return (items || []).map((soi) => ({
    soiId: soi.id ?? null,
    title: soi.itemTitle || soi.item_title || null,
    qty: Number(soi.quantity) || 0,
    price: Number(soi.price) || 0,
    quotationItemId: soi.quotation_item_id ?? null,
    catalogId: soi.itemId ?? soi.item_id ?? null,
  }));
}
