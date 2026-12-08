import type { CatalogItem } from "../types/item.types";
import {
  ASSEMBLIES_COMPONENT_CATEGORY,
  CONSUMABLES_HARDWARE_CATEGORY,
  RAW_MATERIAL_CATEGORY,
  TOOLING_CATEGORY,
} from "../types/item.types";
import { itemDisplayName } from "./itemFilters";
import { buildRawMaterialCatalogName } from "./rawMaterialCatalogName";
import { formatInventoryV2SizeInventoryLabel } from "./inventoryV2SizeInventoryLabel";

/** BOM table category column — inventory category (Raw Material, Tooling, etc.). */
export function bomComponentCategoryLabel(item: CatalogItem | null | undefined): string {
  if (!item) return "—";
  const cat = String(item.inventory_category || "").trim();
  if (cat === RAW_MATERIAL_CATEGORY) return RAW_MATERIAL_CATEGORY;
  if (cat === TOOLING_CATEGORY) return TOOLING_CATEGORY;
  if (cat === CONSUMABLES_HARDWARE_CATEGORY) return CONSUMABLES_HARDWARE_CATEGORY;
  if (cat === ASSEMBLIES_COMPONENT_CATEGORY) return ASSEMBLIES_COMPONENT_CATEGORY;
  return cat || "—";
}

export function bomComponentDisplayLines(
  item: CatalogItem | null | undefined,
  fallback = "Item"
): { title: string; subtitle: string } {
  if (!item) return { title: fallback, subtitle: "" };
  const cat = String(item.inventory_category || "").trim();
  if (cat === RAW_MATERIAL_CATEGORY) {
    const parentName =
      buildRawMaterialCatalogName(item.material_grade, item.material_form, item.itemName) ||
      item.itemName ||
      fallback;
    const full = formatInventoryV2SizeInventoryLabel(item, item);
    if (full && full !== parentName && full.startsWith(parentName)) {
      return { title: parentName, subtitle: full.slice(parentName.length).trim() };
    }
    const sizeOnly = String(item.size_label ?? item.sizeLabel ?? "").trim();
    if (sizeOnly && (full === parentName || !full)) {
      return { title: parentName, subtitle: sizeOnly };
    }
    return { title: full || parentName, subtitle: "" };
  }
  if (cat === TOOLING_CATEGORY) {
    const parentName = String(item.itemName || item.tool_id || "Tooling").trim();
    const full = formatInventoryV2SizeInventoryLabel(item, item);
    if (full && full !== parentName) {
      return { title: parentName, subtitle: full };
    }
    return { title: full || parentName, subtitle: "" };
  }
  const title = itemDisplayName(item) || item.itemName || fallback;
  return { title, subtitle: bomComponentSecondaryLine(item) };
}

/** Primary line: inventory v2 size label or catalog name. */
export function bomComponentPrimaryTitle(
  item: CatalogItem | null | undefined,
  fallback = "Item"
): string {
  return bomComponentDisplayLines(item, fallback).title;
}

/** Secondary line when title is parent-only (non-v2 rows). */
export function bomComponentSecondaryLine(item: CatalogItem | null | undefined): string {
  if (!item) return "";
  const sub = String(item.itemSubtitle || "").trim();
  const name = String(item.itemName || "").trim();
  if (sub && sub.toLowerCase() !== name.toLowerCase()) return sub;
  const desc = String(item.description || "").trim();
  if (desc && desc.toLowerCase() !== name.toLowerCase()) return desc;
  return "";
}
