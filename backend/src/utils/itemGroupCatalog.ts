import type { ObjectLiteral, SelectQueryBuilder } from "typeorm";
import type { Item } from "../entity/Item";
import { ASSEMBLIES_COMPONENT_CATEGORY } from "../constants/inventoryCategories";

/** Raw SQL predicate: exclude inventory v2 group parent rows (alias without backticks). */
export function sqlExcludeGroupParents(alias = "i"): string {
  return `COALESCE(${alias}.is_group, 0) = 0`;
}

/** Inventory v1 / legacy catalogs: hide v2 size children (stock lives on size rows only). */
export function sqlExcludeV2SizeChildren(alias = "i"): string {
  return `${alias}.parent_item_id IS NULL`;
}

/** Legacy inventory & items lists: stockable rows only (no group parents, no v2 size children). */
export function sqlLegacyCatalogListRow(alias = "i"): string {
  return `(${sqlExcludeGroupParents(alias)} AND ${sqlExcludeV2SizeChildren(alias)})`;
}

const ITEMS_CATALOG_TYPES_SQL = `'Make Sell', 'Make Only', 'Buy Only', 'Buy Sell', 'Buy Lot Tracked'`;

/** Items catalog (unified): uncategorized Make/Buy parts + dual-listed assemblies. */
export function sqlLegacyItemsListRow(alias = "item"): string {
  const catalogParts = `(${alias}.inventory_category IS NULL AND (${alias}.item_type IN (${ITEMS_CATALOG_TYPES_SQL}) OR ${alias}.item_type IS NULL))`;
  const assemblyV2 = `(${alias}.inventory_category = '${ASSEMBLIES_COMPONENT_CATEGORY}' AND COALESCE(${alias}.inventory_v2_listed, 0) = 1)`;
  return `(${sqlLegacyCatalogListRow(alias)} AND (${catalogParts} OR ${assemblyV2}))`;
}

/**
 * Items v2 list (unified):
 * - Uncategorized Make/Buy parts (type changes must not orphan Items rows)
 * - Inventory v2 Assemblies Component (inventory_v2_listed) — dual-listed as items
 */
export function sqlItemsV2ListRow(alias = "item"): string {
  const catalogParts = `(${alias}.inventory_category IS NULL AND (${alias}.item_type IN (${ITEMS_CATALOG_TYPES_SQL}) OR ${alias}.item_type IS NULL OR COALESCE(${alias}.items_v2_listed, 0) = 1))`;
  const assemblyV2 = `(${alias}.inventory_category = '${ASSEMBLIES_COMPONENT_CATEGORY}' AND COALESCE(${alias}.inventory_v2_listed, 0) = 1)`;
  return `(${sqlLegacyCatalogListRow(alias)} AND (${catalogParts} OR ${assemblyV2}))`;
}

/**
 * Inventory v2 list: only rows created for Inventory v2 (not legacy inventory v1).
 * - Material group parents (is_group + group_key)
 * - Standalone buy inventory flagged at create time (inventory_v2_listed)
 * Excludes size children and legacy standalone rows.
 */
export function sqlInventoryV2ListRow(alias = "item"): string {
  const groupParent = `(COALESCE(${alias}.is_group, 0) = 1 AND ${alias}.group_key IS NOT NULL AND TRIM(${alias}.group_key) != '')`;
  const flaggedStandalone = `COALESCE(${alias}.inventory_v2_listed, 0) = 1`;
  return `(${alias}.parent_item_id IS NULL AND (${groupParent} OR ${flaggedStandalone}))`;
}

export function andWhereExcludeGroupParents<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  alias = "item"
): SelectQueryBuilder<T> {
  return qb.andWhere(sqlExcludeGroupParents(alias));
}

export function andWhereLegacyCatalogList<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  alias = "item"
): SelectQueryBuilder<T> {
  return qb.andWhere(sqlLegacyCatalogListRow(alias));
}

export function isInventoryGroupParent(
  item: Pick<Item, "isGroup"> | { is_group?: boolean | number; isGroup?: boolean }
): boolean {
  const raw = (item as { isGroup?: boolean }).isGroup ?? (item as { is_group?: boolean | number }).is_group;
  return raw === true || raw === 1;
}

export function excludeGroupParentItems<T extends { isGroup?: boolean }>(items: T[]): T[] {
  return items.filter((row) => !isInventoryGroupParent(row));
}

export const GROUP_PARENT_HIDDEN_FROM_CATALOG = true;

/**
 * Catalog/list surfaces that must not return is_group=1 parents (Inventory v2 Step 1).
 * Step 4 may add an explicit v2 parent list; until then parents are API-internal only.
 */
export const CATALOG_SURFACES_EXCLUDING_GROUP_PARENTS = [
  "GET /api/items",
  "GET /api/items/all-with-inventory",
  "GET /api/items/search (searchQuotableItems)",
  "GET /api/items/summary",
  "GET /api/purchasing/recommendations",
  "GET /api/purchasing/recommendations-v2",
  "GET /api/purchasing/batch-recommendations",
  "Dashboard low-stock count SQL",
  "Dashboard global search (items + inventory SQL)",
  "Dashboard inventory value SQL",
  "accountingMapping.listMrpItemsForMapping",
] as const;

export function legacyGroupFieldsInBody(body: Record<string, unknown>): boolean {
  return (
    body.parent_item_id !== undefined ||
    body.parentItemId !== undefined ||
    body.is_group !== undefined ||
    body.isGroup !== undefined ||
    body.group_key !== undefined ||
    body.groupKey !== undefined ||
    body.size_key !== undefined ||
    body.sizeKey !== undefined ||
    body.size_label !== undefined ||
    body.sizeLabel !== undefined
  );
}

export const LEGACY_GROUP_FIELDS_MESSAGE =
  "Inventory group parents and sizes cannot be created or updated via this endpoint yet.";

export const GROUP_PARENT_NO_STOCK_MESSAGE =
  "Group parent items do not hold stock. Add or adjust inventory on a size row instead.";
