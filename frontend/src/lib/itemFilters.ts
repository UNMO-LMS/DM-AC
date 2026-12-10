import {
  ASSEMBLIES_COMPONENT_CATEGORY,
  CONSUMABLES_HARDWARE_CATEGORY,
  RAW_MATERIAL_CATEGORY,
  TOOLING_CATEGORY,
  type CatalogItem,
} from "../types/item.types";
import { rawMaterialCatalogDisplayName } from "./rawMaterialCatalogName";

type CategorySignals = Pick<
  CatalogItem,
  "inventory_category" | "material_form" | "inventory_group" | "tool_id" | "tags"
> & { inventoryCategory?: string | null };

export type CatalogMode = "items" | "items-v2" | "inventory" | "inventory-v2" | "all";

export function isAssembliesComponent(item: Pick<CatalogItem, "inventory_category">): boolean {
  return String(item.inventory_category || "").trim() === ASSEMBLIES_COMPONENT_CATEGORY;
}

export function isConsumablesHardware(item: Pick<CatalogItem, "inventory_category">): boolean {
  return String(item.inventory_category || "").trim() === CONSUMABLES_HARDWARE_CATEGORY;
}

export function isRawMaterialCategory(item: Pick<CatalogItem, "inventory_category">): boolean {
  return String(item.inventory_category || "").trim() === RAW_MATERIAL_CATEGORY;
}

/** Category label for list UI (star tooltip), including legacy Material/Tools tags. */
export function resolveInventoryCategoryLabel(item: CategorySignals): string | null {
  const direct = String(item.inventory_category || item.inventoryCategory || "").trim();
  if (direct) return direct;

  const tags = (item.tags || []).map((t) => String(t || "").trim());
  if (tags.includes("Material")) return RAW_MATERIAL_CATEGORY;
  if (tags.includes("Tools")) return TOOLING_CATEGORY;

  if (String(item.tool_id || "").trim()) return TOOLING_CATEGORY;
  if (String(item.material_form || "").trim()) return RAW_MATERIAL_CATEGORY;
  if (String(item.inventory_group || "").trim()) return CONSUMABLES_HARDWARE_CATEGORY;

  return null;
}

export function hasInventoryCategory(item: CategorySignals): boolean {
  return resolveInventoryCategoryLabel(item) != null;
}

export function getAvailableQty(item: CatalogItem): number {
  const inv = item.inventory;
  if (!inv) return 0;
  if (inv.quantityAvailable != null && inv.quantityAvailable !== undefined) {
    return Number(inv.quantityAvailable) || 0;
  }
  return Number(inv.quantityOnHand) || 0;
}

export function getMinimumStock(item: CatalogItem): number {
  return Number(item.minimum_stock_level ?? item.minStockOnHand ?? 0) || 0;
}

/** True when available qty is below a configured minimum stock level. */
export function isLowStock(item: CatalogItem): boolean {
  const min = getMinimumStock(item);
  if (min <= 0) return false;
  return getAvailableQty(item) < min;
}

/**
 * BOM / routing / jobs: Make types plus Assemblies Component (inventory assemblies).
 * Catalog lists use isManufacturedCatalogItem; assemblies stay on Inventory only.
 */
export function isMakeItem(item: CatalogItem): boolean {
  if (isAssembliesComponent(item)) return true;
  const type = item.item_type;
  if (type === "Make Sell" || type === "Make Only") return true;
  if (type === "Buy Sell" || type === "Buy Only" || type === "Buy Lot Tracked") return false;
  return !type && !item.vendorId && !item.vendorName && !item.primaryVendorId;
}

/** Any buy-side catalog row (vendors / pricing), including Assemblies Component. */
export function isBuyItem(item: CatalogItem): boolean {
  const type = item.item_type;
  if (type === "Buy Sell" || type === "Buy Only" || type === "Buy Lot Tracked") return true;
  if (type === "Make Sell" || type === "Make Only") return false;
  return !type && !!(item.vendorId || item.vendorName || item.primaryVendorId);
}

/**
 * Items / Items 2 catalogs: parts without an inventory category.
 * Includes Make* and Buy* so changing type on an Items row (e.g. Make Only → Buy Only)
 * does not remove it from the Items list. Rows with an inventory category stay on Inventory.
 */
export function isManufacturedCatalogItem(item: CatalogItem): boolean {
  if (hasInventoryCategory(item)) return false;
  const type = item.item_type;
  if (
    type === "Make Sell" ||
    type === "Make Only" ||
    type === "Buy Sell" ||
    type === "Buy Only" ||
    type === "Buy Lot Tracked"
  ) {
    return true;
  }
  return (
    !type &&
    !item.vendorId &&
    !item.vendorName &&
    !item.primaryVendorId
  );
}

/** @deprecated alias — use isManufacturedCatalogItem */
export function isFinishedCatalogItem(item: CatalogItem): boolean {
  return isManufacturedCatalogItem(item);
}

export function isItemsV2ListedFlag(item: CatalogItem): boolean {
  const raw = item.items_v2_listed ?? item.itemsV2Listed;
  return raw === true || raw === 1 || String(raw) === "1";
}

function isInventoryV2ListedFlag(item: CatalogItem): boolean {
  const raw = item.inventory_v2_listed ?? item.inventoryV2Listed;
  return raw === true || raw === 1 || String(raw) === "1";
}

/** Inventory v2 assemblies dual-listed on Items 2 (same DB row). */
export function isItemsV2AssemblyCatalogItem(item: CatalogItem): boolean {
  return isAssembliesComponent(item) && isInventoryV2ListedFlag(item);
}

/** Items catalog (unified): all manufactured parts (legacy + v2) + dual-listed assemblies. */
export function isLegacyItemsCatalogItem(item: CatalogItem): boolean {
  return isManufacturedCatalogItem(item) || isItemsV2AssemblyCatalogItem(item);
}

export function isItemsV2CatalogItem(item: CatalogItem): boolean {
  return (
    isManufacturedCatalogItem(item) ||
    isItemsV2AssemblyCatalogItem(item)
  );
}

/**
 * Inventory module catalog: Buy* types (includes Assemblies Component).
 */
export function isInventoryCatalogItem(item: CatalogItem): boolean {
  const type = item.item_type;
  return type === "Buy Sell" || type === "Buy Only" || type === "Buy Lot Tracked";
}

export function filterByMode(items: CatalogItem[], mode: CatalogMode): CatalogItem[] {
  if (mode === "items-v2" || mode === "items") return items.filter(isItemsV2CatalogItem);
  if (mode === "inventory" || mode === "inventory-v2") return items.filter(isInventoryCatalogItem);
  return items;
}

export function expectedSupplyDelta(item: CatalogItem): number {
  const inv = item.inventory || {};
  return (Number(inv.quantityIncoming) || 0) - (Number(inv.quantityDemand) || 0);
}

export function itemDisplayName(item: CatalogItem): string {
  if (item.v2GradeHub?.materialGrade) {
    return item.v2GradeHub.materialGrade;
  }
  const rmName = rawMaterialCatalogDisplayName(item);
  const base =
    rmName || item.itemName || item.itemTitle || meaningfulItemCode(item.itemId) || "—";
  const sizeLabel = (item.size_label ?? item.sizeLabel ?? "").trim();
  const isGroup = item.is_group ?? item.isGroup;
  if (sizeLabel && !isGroup) return `${base} — ${sizeLabel}`;
  return base;
}

/** True for auto-generated codes like IT#0059 / Item #12 — not real part numbers. */
export function isAutoGeneratedItemCode(value?: string | null): boolean {
  const v = (value || "").trim();
  if (!v) return true;
  return /^IT#?\d+$/i.test(v) || /^Item\s*#?\d+$/i.test(v) || /^\d+$/.test(v);
}

/** Prefer real part codes; skip IT# / numeric auto ids. */
export function meaningfulItemCode(value?: string | null): string | null {
  const v = (value || "").trim();
  if (!v || isAutoGeneratedItemCode(v)) return null;
  return v;
}

/**
 * Catalog code for headers/lists.
 * Prefer item name when itemId is an auto IT#… code (e.g. name WEA-1290, id IT#0059).
 */
export function itemDisplayCode(
  item: Pick<CatalogItem, "itemId" | "itemName" | "itemTitle"> | {
    itemId?: string | null;
    itemName?: string | null;
    itemTitle?: string | null;
    itemSubtitle?: string | null;
  }
): string {
  const name = (item.itemName || ("itemTitle" in item ? item.itemTitle : "") || "").trim();
  const code = meaningfulItemCode(item.itemId);
  if (code) return code;
  if (name) return name;
  const subtitle = "itemSubtitle" in item ? (item.itemSubtitle || "").trim() : "";
  if (subtitle) return subtitle;
  return "—";
}

export function itemSearchText(item: CatalogItem): string {
  return [
    itemDisplayName(item),
    item.itemName,
    item.itemTitle,
    item.material_grade,
    item.itemId,
    item.itemSubtitle,
    item.description,
    item.location,
    item.status,
    item.item_type,
    item.inventory_category,
    item.inventory_group,
    item.material_form,
    item.vendorName,
    ...(item.tags || []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}
