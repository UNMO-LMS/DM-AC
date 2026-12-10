export const INVENTORY_CATEGORIES = [
  "Assemblies Component",
  "Tooling",
  "Consumables & Hardware",
  "Raw Material",
] as const;

export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

export const ASSEMBLIES_COMPONENT_CATEGORY: InventoryCategory = "Assemblies Component";
export const CONSUMABLES_HARDWARE_CATEGORY: InventoryCategory = "Consumables & Hardware";
export const TOOLING_CATEGORY: InventoryCategory = "Tooling";
export const RAW_MATERIAL_CATEGORY: InventoryCategory = "Raw Material";

export const RAW_MATERIAL_FORMS = [
  "Round Bar",
  "Hollow Bar",
  "Sheet",
  "Block",
  "Hex",
] as const;
export type RawMaterialForm = (typeof RAW_MATERIAL_FORMS)[number];

export const CONSUMABLES_HARDWARE_GROUPS = [
  "Fastener",
  "Fluid/Chemical",
  "Packaging",
  "General",
  "Other",
] as const;
export type ConsumablesHardwareGroup = (typeof CONSUMABLES_HARDWARE_GROUPS)[number];

/** Preset tooling sub-types; "Other" requires a custom free-text value. */
export const TOOLING_SUBTYPES = [
  "Turning",
  "Milling",
  "Threading",
  "Boring",
  "Other",
] as const;
export type ToolingSubtype = (typeof TOOLING_SUBTYPES)[number];

export const CONSUMABLES_HARDWARE_UOMS = ["Each", "Litre", "Pack"] as const;

export const INVENTORY_BUY_TYPES = ["Buy Sell", "Buy Only", "Buy Lot Tracked"] as const;
export const MAKE_ITEM_TYPES = ["Make Sell", "Make Only"] as const;

export function isInventoryCategory(value: unknown): value is InventoryCategory {
  return typeof value === "string" && (INVENTORY_CATEGORIES as readonly string[]).includes(value);
}

export function isInventoryBuyType(itemType: unknown): boolean {
  return typeof itemType === "string" && (INVENTORY_BUY_TYPES as readonly string[]).includes(itemType);
}

export function isMakeItemType(itemType: unknown): boolean {
  return typeof itemType === "string" && (MAKE_ITEM_TYPES as readonly string[]).includes(itemType);
}

/**
 * Non-Assemblies inventory (Tooling / Consumables / Raw Material) must stay buy-types.
 * Only Assemblies Component is dual-listed as an item (always Buy Sell).
 * Returns an error message, or null when allowed.
 */
export function inventoryItemTypeConflict(
  category: unknown,
  itemType: unknown
): string | null {
  if (!category || !isInventoryCategory(category)) return null;
  if (isAssembliesComponent(category)) {
    if (String(itemType || "").trim() !== "Buy Sell") {
      return "Assemblies Component inventory type must be Buy Sell";
    }
    return null;
  }
  if (isMakeItemType(itemType)) {
    return "Only Assemblies Component can appear as an item. Other inventory categories cannot be converted to Make Sell / Make Only";
  }
  return null;
}

export function isAssembliesComponent(category: unknown): boolean {
  return String(category || "").trim() === ASSEMBLIES_COMPONENT_CATEGORY;
}

export function isConsumablesHardware(category: unknown): boolean {
  return String(category || "").trim() === CONSUMABLES_HARDWARE_CATEGORY;
}

export function isToolingCategory(category: unknown): boolean {
  return String(category || "").trim() === TOOLING_CATEGORY;
}

export function isRawMaterialCategory(category: unknown): boolean {
  return String(category || "").trim() === RAW_MATERIAL_CATEGORY;
}

export function isRawMaterialForm(value: unknown): value is RawMaterialForm {
  return typeof value === "string" && (RAW_MATERIAL_FORMS as readonly string[]).includes(value as RawMaterialForm);
}

export function parseRawMaterialForm(raw: unknown): RawMaterialForm | null {
  if (raw == null || raw === "") return null;
  const value = String(raw).trim();
  if (isRawMaterialForm(value)) return value;
  const lower = value.toLowerCase();
  if (lower === "sheet / plate" || lower === "sheet/plate") return "Sheet";
  if (
    lower === "billet / block / flat" ||
    lower === "block / billet / flat" ||
    lower === "billet"
  ) {
    return "Block";
  }
  if (
    lower === "hex / profile bar" ||
    lower === "hex / structural profile" ||
    lower === "hex / profile"
  ) {
    return "Hex";
  }
  return null;
}

/**
 * Destroying materials / reporting breakage in a Job:
 * Both Tooling and Consumables & Hardware materials appear when destroying an item or reporting breakage.
 * Raw Material and Assemblies Component inventory items included in the Job's BOM must NOT appear.
 */
export function isJobDestructionEligible(
  item: {
    inventory_category?: string | null;
    tooling_regrindable?: boolean | null;
  } | null | undefined,
  tagNames: string[] = []
): boolean {
  if (!item) return false;
  const category = String(item.inventory_category || "").trim();
  if (category) {
    return isToolingCategory(category) || isConsumablesHardware(category);
  }
  const tags = (tagNames || []).map((t) => String(t || "").trim()).filter(Boolean);
  if (tags.some((t) => /tool|consumable|hardware/i.test(t))) return true;
  if (tags.includes("Consumable Tool") || tags.includes("Asset Tool") || tags.includes("Consumables")) return true;
  return false;
}

/**
 * Reusable items when completing a Job:
 * - Tooling materials: eligible if Reusable in inventory (tooling_regrindable = true).
 * - Consumables & Hardware: eligible if Reorder = Yes in inventory (consumables_reorderable !== false).
 * - Raw Material and Assemblies: must NOT appear.
 */
export function isJobReusableEligible(
  item: {
    inventory_category?: string | null;
    tooling_regrindable?: boolean | null;
    consumables_reorderable?: boolean | null;
  } | null | undefined
): boolean {
  if (!item) return false;
  const category = String(item.inventory_category || "").trim();
  if (!category) return false;
  if (isToolingCategory(category)) {
    return Boolean(item.tooling_regrindable);
  }
  if (isConsumablesHardware(category)) {
    return item.consumables_reorderable !== false;
  }
  return false;
}

/**
 * Legacy breakage/reusable combined check.
 * Deprecated: Use isJobDestructionEligible for job destruction and isJobReusableEligible for job completion.
 */
export function isBreakageReusableEligible(item: {
  inventory_category?: string | null;
  tooling_regrindable?: boolean | null;
  consumables_reorderable?: boolean | null;
}): boolean {
  return isJobReusableEligible(item);
}

/**
 * Tool breakage / reportable items during a job:
 * Tooling and Consumables & Hardware materials (Raw Material and Assemblies are excluded).
 */
export function isReportableBreakageItem(
  item: {
    inventory_category?: string | null;
    tooling_regrindable?: boolean | null;
    consumables_reorderable?: boolean | null;
  } | null | undefined,
  tagNames: string[] = []
): boolean {
  return isJobDestructionEligible(item, tagNames);
}

export function isConsumablesHardwareGroup(value: unknown): value is ConsumablesHardwareGroup {
  return typeof value === "string" && (CONSUMABLES_HARDWARE_GROUPS as readonly string[]).includes(value);
}

/**
 * Accept preset groups or a custom free-text value (when UI selects Other).
 * Literal "Other" alone is rejected — caller must send the typed custom value.
 */
export function parseInventoryGroup(raw: unknown): string | null {
  if (raw == null || raw === "") return null;
  const value = String(raw).trim();
  if (!value) return null;
  if (value.toLowerCase() === "other") return null;
  return value;
}

/**
 * BOM / routing / jobs: Make types and Assemblies Component (inventory assemblies).
 * Catalog lists keep inventory categories on Inventory only; quotation search still includes assemblies.
 */
export function isItemLike(item: {
  item_type?: string | null;
  inventory_category?: string | null;
  vendorId?: number | null;
}): boolean {
  const type = item.item_type || "";
  if ((MAKE_ITEM_TYPES as readonly string[]).includes(type)) return true;
  if (isAssembliesComponent(item.inventory_category)) return true;
  // Legacy untyped rows without a vendor behave as Make.
  if (!type && !item.vendorId) return true;
  return false;
}

export function parseInventoryCategory(raw: unknown): InventoryCategory | null {
  if (raw == null || raw === "") return null;
  const value = String(raw).trim();
  return isInventoryCategory(value) ? value : null;
}
