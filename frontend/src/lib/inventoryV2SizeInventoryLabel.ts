import type { CatalogItem } from "../types/item.types";

function formatDim(value: unknown): string {
  if (value == null || value === "") return "";
  const n = Number(value);
  if (Number.isFinite(n)) {
    return Number.isInteger(n) ? String(n) : String(n);
  }
  return String(value).trim();
}

function materialFormLabel(form: string): string {
  if (form === "Block") return "Billet";
  return form;
}

/** Inventory tab / picker label for a raw material size row. */
export function formatInventoryV2RawMaterialSizeLabel(
  parent: Pick<CatalogItem, "material_grade" | "material_form">,
  size: Pick<
    CatalogItem,
    | "material_form"
    | "outer_diameter"
    | "inner_diameter"
    | "stock_length"
    | "section_profile"
    | "thickness"
    | "width"
    | "length"
    | "height"
    | "size_label"
    | "sizeLabel"
  >
): string {
  const grade = String(parent.material_grade || "").trim();
  const form = materialFormLabel(String(parent.material_form || size.material_form || "").trim());

  if (form === "Round Bar") {
    const od = formatDim(size.outer_diameter);
    const len = formatDim(size.stock_length);
    return `${grade} Round Bar Ø${od} × ${len}mm`.trim();
  }
  if (form === "Hollow Bar") {
    const od = formatDim(size.outer_diameter);
    const id = formatDim(size.inner_diameter);
    const len = formatDim(size.stock_length);
    return `${grade} Hollow Bar Ø${od} × ID${id} × ${len}mm`.trim();
  }
  if (form === "Hex") {
    const af = formatDim(size.section_profile);
    const len = formatDim(size.stock_length);
    return `${grade} Hex A/F ${af} × ${len}mm`.trim();
  }
  if (form === "Sheet" || form === "Sheet / Plate") {
    const thk = formatDim(size.thickness);
    const w = formatDim(size.width);
    const len = formatDim(size.length);
    return `${grade} Sheet ${thk}mm × ${w} × ${len}mm`.trim();
  }
  if (form === "Billet" || form === "Block" || form === "Billet / Block / Flat") {
    const l = formatDim(size.length);
    const w = formatDim(size.width);
    const h = formatDim(size.height);
    return `${grade} Billet ${l} × ${w} × ${h}mm`.trim();
  }

  const fallback = String(size.size_label ?? size.sizeLabel ?? "").trim();
  if (fallback) return grade ? `${grade} — ${fallback}` : fallback;
  return grade || form || "Size";
}

/** Inventory tab / picker label for a tooling size row. */
export function formatInventoryV2ToolingSizeLabel(
  parent: Pick<CatalogItem, "tooling_subtype" | "itemName">,
  size: Pick<CatalogItem, "tooling_diameter" | "tooling_length" | "tooling_radius" | "size_label" | "sizeLabel">
): string {
  const toolType = String(parent.tooling_subtype || "").trim() || "Tooling";
  const d = formatDim(size.tooling_diameter);
  const l = formatDim(size.tooling_length);
  const r = formatDim(size.tooling_radius);
  let sizePart = `${toolType} Ø${d} × ${l}mm`;
  if (r && Number(r) > 0) {
    sizePart += ` R${r}mm`;
  }
  const inventoryName = String(parent.itemName || "").trim();
  if (inventoryName) {
    const invLower = inventoryName.toLowerCase();
    const toolLower = toolType.toLowerCase();
    const sizeLower = sizePart.toLowerCase();
    if (invLower !== toolLower && !sizeLower.startsWith(invLower)) {
      return `${inventoryName} ${sizePart}`;
    }
  }
  return sizePart;
}

export function formatInventoryV2SizeInventoryLabel(
  parent: CatalogItem,
  size: CatalogItem
): string {
  const cat = String(parent.inventory_category || size.inventory_category || "").trim();
  if (cat === "Tooling") {
    return formatInventoryV2ToolingSizeLabel(parent, size);
  }
  return formatInventoryV2RawMaterialSizeLabel(parent, size);
}
