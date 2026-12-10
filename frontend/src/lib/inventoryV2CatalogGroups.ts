import type { CatalogItem } from "../types/item.types";

export type V2CatalogRow =
  | { kind: "item"; item: CatalogItem }
  | { kind: "group"; parentId: number; label: string; children: CatalogItem[] };

export function buildInventoryV2CatalogRows(items: CatalogItem[]): V2CatalogRow[] {
  const legacy: CatalogItem[] = [];
  const byParent = new Map<number, CatalogItem[]>();

  for (const item of items) {
    const parentId = item.parentItemId ?? item.parent_item_id ?? null;
    if (parentId) {
      const list = byParent.get(parentId) ?? [];
      list.push(item);
      byParent.set(parentId, list);
    } else {
      legacy.push(item);
    }
  }

  const rows: V2CatalogRow[] = legacy.map((item) => ({ kind: "item", item }));

  for (const [parentId, children] of byParent) {
    const sorted = [...children].sort((a, b) =>
      String(a.size_label ?? a.sizeLabel ?? "").localeCompare(String(b.size_label ?? b.sizeLabel ?? ""))
    );
    const label = (sorted[0]?.itemName || `Group #${parentId}`).split(" — ")[0];
    rows.push({ kind: "group", parentId, label, children: sorted });
  }

  return rows.sort((a, b) => {
    const nameA = a.kind === "item" ? a.item.itemName || "" : a.label;
    const nameB = b.kind === "item" ? b.item.itemName || "" : b.label;
    return nameA.localeCompare(nameB);
  });
}

export function flattenV2CatalogRows(
  rows: V2CatalogRow[],
  expandedParentIds: Set<number>
): CatalogItem[] {
  const out: CatalogItem[] = [];
  for (const row of rows) {
    if (row.kind === "item") {
      out.push(row.item);
      continue;
    }
    if (expandedParentIds.has(row.parentId)) {
      out.push(...row.children);
    } else {
      out.push(row.children[0]);
    }
  }
  return out;
}
