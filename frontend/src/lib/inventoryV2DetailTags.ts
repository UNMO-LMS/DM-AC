import {
  CONSUMABLES_HARDWARE_CATEGORY,
  RAW_MATERIAL_CATEGORY,
  TOOLING_CATEGORY,
  type CatalogItem,
} from "../types/item.types";
import { resolveInventoryCategoryLabel } from "./itemFilters";
import { rawMaterialFormCatalogLabel } from "./rawMaterialCatalogName";

export type InventoryV2DetailTagTone = "category" | "muted";

export type InventoryV2DetailTag = {
  label: string;
  tone: InventoryV2DetailTagTone;
};

export type InventoryV2DetailTagFields = {
  inventory_category?: string;
  material_form?: string;
  item_type?: string;
  tooling_subtype?: string;
  inventory_group?: string;
};

/** Read-only context pills for Inventory 2 detail (category, form, type, etc.). */
export function buildInventoryV2DetailTags(
  item: CatalogItem,
  fields?: InventoryV2DetailTagFields
): InventoryV2DetailTag[] {
  const tags: InventoryV2DetailTag[] = [];
  const seen = new Set<string>();

  const push = (label: string, tone: InventoryV2DetailTagTone) => {
    const key = label.trim();
    if (!key || seen.has(key.toLowerCase())) return;
    seen.add(key.toLowerCase());
    tags.push({ label: key, tone });
  };

  const cat =
    String(fields?.inventory_category ?? item.inventory_category ?? "").trim() ||
    resolveInventoryCategoryLabel(item) ||
    "";
  if (cat) push(cat, "category");

  const materialForm = String(fields?.material_form ?? item.material_form ?? "").trim();
  if (cat === RAW_MATERIAL_CATEGORY && materialForm) {
    push(rawMaterialFormCatalogLabel(materialForm) || materialForm, "muted");
  }

  const itemType = String(fields?.item_type ?? item.item_type ?? "").trim();
  if (itemType) push(itemType, "muted");

  const toolingSub = String(fields?.tooling_subtype ?? item.tooling_subtype ?? "").trim();
  if (cat === TOOLING_CATEGORY && toolingSub && toolingSub !== "Other") {
    push(toolingSub, "muted");
  }

  const group = String(fields?.inventory_group ?? item.inventory_group ?? "").trim();
  if (cat === CONSUMABLES_HARDWARE_CATEGORY && group) {
    push(group, "muted");
  }

  if (item.v2GradeHub?.materialForms?.length) {
    for (const form of item.v2GradeHub.materialForms) {
      const label = rawMaterialFormCatalogLabel(form) || form;
      push(label, "muted");
    }
  }

  for (const raw of item.tags || []) {
    const t = String(raw || "").trim();
    if (!t) continue;
    if (t === "Material" && cat === RAW_MATERIAL_CATEGORY) continue;
    if (t === "Tools" && cat === TOOLING_CATEGORY) continue;
    push(t, "muted");
  }

  return tags;
}
