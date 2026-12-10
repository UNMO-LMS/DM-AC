import { RAW_MATERIAL_CATEGORY, type CatalogItem } from "../types/item.types";

export function rawMaterialFormCatalogLabel(materialForm: string | null | undefined): string {
  const f = String(materialForm ?? "").trim();
  if (!f) return "";
  if (f === "Block") return "Billet";
  return f;
}

/** Inventory list / detail title for raw material: e.g. EN8 Round Bar, Stainless Steel Sheet. */
export function buildRawMaterialCatalogName(
  materialGrade: string | null | undefined,
  materialForm: string | null | undefined,
  itemName?: string | null | undefined
): string {
  const form = rawMaterialFormCatalogLabel(materialForm);
  const grade = String(materialGrade ?? "").trim();
  const name = String(itemName ?? "").trim();
  if (!form) return grade || name;
  const base = grade || name;
  if (!base) return "";
  const expected = `${base} ${form}`;
  if (name.toLowerCase() === expected.toLowerCase()) return name;
  if (name.toLowerCase().endsWith(` ${form.toLowerCase()}`) && name.length > form.length) {
    return name;
  }
  return expected;
}

export function rawMaterialCatalogDisplayName(
  item: Pick<CatalogItem, "inventory_category" | "material_grade" | "material_form" | "itemName">
): string | null {
  if (String(item.inventory_category || "").trim() !== RAW_MATERIAL_CATEGORY) return null;
  const formatted = buildRawMaterialCatalogName(item.material_grade, item.material_form, item.itemName);
  return formatted || null;
}
