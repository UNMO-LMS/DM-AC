/**
 * Derive item category from tags (replaces legacy item_category column).
 * Used for filtering materials vs tools in tool condition modal, inventory deduction, etc.
 */
export type ItemCategoryLegacy = "Raw Material" | "Consumable Tool" | "Asset Tool";

export function getItemCategoryFromTags(tagNames: string[]): ItemCategoryLegacy | null {
  if (!tagNames || tagNames.length === 0) return null;
  const tags = tagNames.map((t) => (t || "").trim());
  if (tags.includes("Material")) return "Raw Material";
  if (tags.includes("Tools")) return "Consumable Tool";
  return null;
}

export function isRawMaterial(tagNames: string[]): boolean {
  return getItemCategoryFromTags(tagNames) === "Raw Material";
}
