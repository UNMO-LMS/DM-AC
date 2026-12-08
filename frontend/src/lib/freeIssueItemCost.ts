/** Parse `free_issue_components` JSON (ids or { itemId } objects). */
export function parseFreeIssueComponentIds(raw: string | null | undefined): number[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const ids: number[] = [];
    for (const entry of parsed) {
      if (typeof entry === "number" && entry > 0) {
        ids.push(entry);
        continue;
      }
      if (entry && typeof entry === "object") {
        const id = Number(
          (entry as { itemId?: number; componentItemId?: number }).itemId ??
            (entry as { componentItemId?: number }).componentItemId
        );
        if (Number.isFinite(id) && id > 0) ids.push(id);
      }
    }
    return [...new Set(ids)];
  } catch {
    return [];
  }
}

export type FreeIssueItemCostOptions = {
  freeIssue?: boolean;
  freeIssueComponents?: number[];
};

/** Query/body flags for `/api/quotations/item-cost/:id`. */
export function freeIssueCostOptionsForLine(line: {
  free_issue?: boolean | null;
  free_issue_components?: string | null;
}): FreeIssueItemCostOptions {
  if (!line.free_issue) return {};
  if (String(line.free_issue_components || "").trim() === "[]") return {};
  const ids = parseFreeIssueComponentIds(line.free_issue_components);
  if (ids.length > 0) return { freeIssueComponents: ids };
  /** Whole-line free issue — customer material; quote routing only. */
  return { freeIssue: true };
}
