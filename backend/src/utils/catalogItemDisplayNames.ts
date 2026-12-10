import { In, Repository } from "typeorm";
import { Item } from "../entity/Item";
import {
  buildInventoryV2PurchaseItemLabel,
  buildInventoryV2PurchaseParentLabel,
} from "./inventoryV2ItemSearchText";
import { isInventoryGroupParent } from "./itemGroupCatalog";

const DISPLAY_SELECT: (keyof Item)[] = [
  "id",
  "itemName",
  "inventory_category",
  "material_grade",
  "material_form",
  "outer_diameter",
  "inner_diameter",
  "stock_length",
  "section_profile",
  "thickness",
  "width",
  "length",
  "height",
  "sizeLabel",
  "isGroup",
  "parentItemId",
  "tooling_subtype",
  "tooling_diameter",
  "tooling_length",
  "tooling_radius",
];

/** Human-readable catalog line including v2 size dimensions (length, OD, etc.). */
export function resolveCatalogItemDisplayName(item: Item | null | undefined, parent?: Item | null): string {
  if (!item) return "Item";
  if (isInventoryGroupParent(item)) {
    const parentLine = buildInventoryV2PurchaseParentLabel(item, parent);
    return parentLine || String(item.itemName || "").trim() || "Item";
  }
  const label = buildInventoryV2PurchaseItemLabel(item, parent);
  const name = String(item.itemName || "").trim();
  if (label && name && label !== name) return label;
  const sizeLabel = String(item.sizeLabel || "").trim();
  if (sizeLabel && sizeLabel.toLowerCase() !== name.toLowerCase()) {
    return sizeLabel;
  }
  return label || name || "Item";
}

export async function loadCatalogDisplayNamesByIds(
  itemRepo: Repository<Item>,
  itemIds: number[]
): Promise<Map<number, string>> {
  const ids = [...new Set(itemIds.filter((id) => Number.isFinite(id) && id > 0))];
  const map = new Map<number, string>();
  if (ids.length === 0) return map;

  const rows = await itemRepo.find({
    where: { id: In(ids) },
    select: DISPLAY_SELECT,
  });

  const parentIds = [
    ...new Set(
      rows
        .map((r) => r.parentItemId)
        .filter((id): id is number => id != null && id > 0)
    ),
  ];
  const parentRows =
    parentIds.length > 0
      ? await itemRepo.find({
          where: { id: In(parentIds) },
          select: DISPLAY_SELECT,
        })
      : [];
  const parentById = new Map(parentRows.map((p) => [p.id, p]));

  for (const row of rows) {
    const parent = row.parentItemId ? parentById.get(row.parentItemId) : undefined;
    map.set(row.id, resolveCatalogItemDisplayName(row, parent));
  }
  return map;
}

/** PO line text: v2 size label when the client only sent the inventory parent name. */
export async function resolvePoLineCatalogDescription(
  itemRepo: Repository<Item>,
  catalogItemId: number,
  clientDescription?: string | null
): Promise<string> {
  const names = await loadCatalogDisplayNamesByIds(itemRepo, [catalogItemId]);
  const resolved = names.get(catalogItemId);
  if (!resolved) return String(clientDescription || "").trim() || "Item";
  const fromClient = String(clientDescription || "").trim();
  if (!fromClient || fromClient === resolved) return resolved;
  const row = await itemRepo.findOne({
    where: { id: catalogItemId },
    select: ["itemName"],
  });
  const inventoryName = String(row?.itemName || "").trim();
  if (fromClient === inventoryName) return resolved;
  return fromClient;
}

/** Resolve display names for items already loaded (batch-loads missing parents). */
export async function enrichCatalogDisplayNames(
  itemRepo: Repository<Item>,
  items: Item[]
): Promise<Map<number, string>> {
  const byId = new Map(items.map((i) => [i.id, i]));
  const missingParentIds = [
    ...new Set(
      items
        .map((i) => i.parentItemId)
        .filter((id): id is number => id != null && id > 0 && !byId.has(id))
    ),
  ];
  if (missingParentIds.length > 0) {
    const parents = await itemRepo.find({
      where: { id: In(missingParentIds) },
      select: DISPLAY_SELECT,
    });
    for (const p of parents) byId.set(p.id, p);
  }
  const map = new Map<number, string>();
  for (const item of items) {
    const parent = item.parentItemId ? byId.get(item.parentItemId) : undefined;
    map.set(item.id, resolveCatalogItemDisplayName(item, parent));
  }
  return map;
}
