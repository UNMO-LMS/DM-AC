/** SELL / MAKE pill for quotation catalog search rows (simplified from full item_type label). */
export type CatalogSearchTagKind = "sell" | "make";

export function catalogSearchTypeTag(
  itemType?: string | null
): CatalogSearchTagKind | null {
  const t = String(itemType || "").trim().toLowerCase();
  if (!t) return null;
  if (t === "make only" || (t.includes("make") && !t.includes("sell") && !t.includes("buy"))) {
    return "make";
  }
  if (t.includes("sell") || t.includes("buy")) return "sell";
  if (t.includes("make")) return "make";
  return null;
}