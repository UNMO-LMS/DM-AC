import type { CatalogItem } from "../types/item.types";
import { RAW_MATERIAL_CATEGORY, TOOLING_CATEGORY } from "../types/item.types";
import { formatCatalogPoItemDescription } from "./catalogItemDisplay";
import { formatInventoryV2SizeInventoryLabel } from "./inventoryV2SizeInventoryLabel";

function parentIdOf(item: CatalogItem): number | null {
  const raw = item.parentItemId ?? item.parent_item_id;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function isGroupParentRow(item: CatalogItem): boolean {
  if (parentIdOf(item)) return false;
  return Boolean(item.is_group ?? item.isGroup);
}

/** PO line description: v2 raw/tooling size label (e.g. Threading Ø8 × 10mm), not parent itemName. */
export function formatPoCatalogItemDescription(
  catalog: CatalogItem,
  parent?: CatalogItem | null
): string {
  const cat = String(catalog.inventory_category || parent?.inventory_category || "").trim();
  if (cat === RAW_MATERIAL_CATEGORY || cat === TOOLING_CATEGORY) {
    if (isGroupParentRow(catalog)) {
      return formatCatalogPoItemDescription(catalog);
    }
    const pid = parentIdOf(catalog);
    if (pid && parent) {
      return formatInventoryV2SizeInventoryLabel(parent, catalog);
    }
    if (!pid) {
      return formatInventoryV2SizeInventoryLabel(catalog, catalog);
    }
    const sizeLabel = String(catalog.size_label ?? catalog.sizeLabel ?? "").trim();
    if (sizeLabel) return sizeLabel;
  }
  return formatCatalogPoItemDescription(catalog);
}

export async function loadPoCatalogItemDescription(
  getById: (id: number) => Promise<CatalogItem>,
  catalogItemId: number,
  fallback = ""
): Promise<string> {
  try {
    const catalog = await getById(catalogItemId);
    const pid = parentIdOf(catalog);
    let parent: CatalogItem | null = null;
    if (pid) {
      try {
        parent = await getById(pid);
      } catch {
        parent = null;
      }
    }
    return formatPoCatalogItemDescription(catalog, parent) || fallback;
  } catch {
    return fallback;
  }
}

export async function loadPoCatalogDescriptionsByIds(
  getById: (id: number) => Promise<CatalogItem>,
  catalogItemIds: number[]
): Promise<Map<number, string>> {
  const map = new Map<number, string>();
  const unique = [...new Set(catalogItemIds.filter((id) => Number.isFinite(id) && id > 0))];
  if (!unique.length) return map;

  const byId = new Map<number, CatalogItem>();
  await Promise.all(
    unique.map(async (id) => {
      try {
        byId.set(id, await getById(id));
      } catch {
        /* skip */
      }
    })
  );

  const parentIds = [
    ...new Set(
      [...byId.values()]
        .map((row) => parentIdOf(row))
        .filter((id): id is number => id != null && !byId.has(id))
    ),
  ];
  await Promise.all(
    parentIds.map(async (pid) => {
      try {
        byId.set(pid, await getById(pid));
      } catch {
        /* skip */
      }
    })
  );

  for (const id of unique) {
    const catalog = byId.get(id);
    if (!catalog) continue;
    const pid = parentIdOf(catalog);
    const parent = pid ? byId.get(pid) ?? null : null;
    map.set(id, formatPoCatalogItemDescription(catalog, parent));
  }
  return map;
}
