/** Canonical `internal_note_reactions.note_type` values. */
export const REACTION_NOTE_TYPES = new Set([
  "quotation",
  "sales_order",
  "purchase_order",
  "customer",
  "vendor",
  "contract",
]);

/** Map UI / history aliases to the stored reaction note_type. */
export function normalizeReactionNoteType(raw: unknown): string {
  const t = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (!t) return "";
  if (t === "contract-review" || t === "contract_review" || t === "contracts") {
    return "contract";
  }
  if (t === "purchase-order" || t === "purchaseorder") return "purchase_order";
  if (t === "sales-order" || t === "salesorder") return "sales_order";
  return t;
}

export function isAllowedReactionNoteType(noteType: string): boolean {
  return REACTION_NOTE_TYPES.has(noteType);
}