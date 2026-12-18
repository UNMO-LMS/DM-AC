/** change90: temporary line SO me permanent catalog item bani to badge "Material" dikhana hai. */
export const PROMOTED_FROM_TEMPORARY_MARKER = "Promoted from temporary line";

export function isPromotedTemporaryLine(
  line:
    | {
        itemId?: number | null;
        notes?: string | null;
        item_notes?: string | null;
      }
    | null
    | undefined
): boolean {
  if (!line || !line.itemId) return false;
  return String(line.notes ?? line.item_notes ?? "").includes(PROMOTED_FROM_TEMPORARY_MARKER);
}