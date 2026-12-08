import {
  formatInventoryV2RawMaterialSizeLabel,
  formatInventoryV2ToolingSizeLabel,
} from "./inventoryV2SizeInventoryLabel";

/** Same v2 size-aware label as job / machinist BOM (e.g. EN8 Round Bar Ø20 × 1000mm). */
export function bomComponentDisplayName(entry: unknown): string {
  if (!entry || typeof entry !== "object") return "Component";
  const row = entry as Record<string, unknown>;
  const comp = (row.componentItem as Record<string, unknown> | undefined) ?? row;
  const cat = String(comp.inventory_category ?? row.inventory_category ?? "").trim();

  if (cat === "Tooling" && comp.tooling_diameter != null) {
    const parentItem = comp.parentItem as Record<string, unknown> | undefined;
    const inventoryName =
      String(comp.parentItemName ?? comp.parent_item_name ?? parentItem?.itemName ?? "").trim() ||
      (comp.parentItemId == null && comp.parent_item_id == null
        ? String(comp.itemName ?? "").trim()
        : "");
    return formatInventoryV2ToolingSizeLabel(
      {
        tooling_subtype: String(comp.tooling_subtype ?? parentItem?.tooling_subtype ?? ""),
        itemName: inventoryName,
      },
      comp as Parameters<typeof formatInventoryV2ToolingSizeLabel>[1]
    );
  }

  const hasRmDims =
    comp.outer_diameter != null ||
    comp.stock_length != null ||
    comp.thickness != null ||
    comp.section_profile != null;
  if ((cat === "Raw Material" || comp.material_form) && hasRmDims) {
    return formatInventoryV2RawMaterialSizeLabel(
      {
        material_grade: String(comp.material_grade ?? ""),
        material_form: String(comp.material_form ?? ""),
      },
      comp as Parameters<typeof formatInventoryV2RawMaterialSizeLabel>[1]
    );
  }

  const sizeLabel = String(comp.sizeLabel ?? comp.size_label ?? row.sizeLabel ?? "").trim();
  if (sizeLabel) return sizeLabel;

  const named =
    String(row.name ?? "").trim() ||
    String(row.itemName ?? "").trim() ||
    String(row.componentItemName ?? "").trim() ||
    String(comp.itemName ?? "").trim();
  return named || "Component";
}
