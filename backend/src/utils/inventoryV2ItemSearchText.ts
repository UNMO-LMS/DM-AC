import { RAW_MATERIAL_CATEGORY, TOOLING_CATEGORY } from "../constants/inventoryCategories";
import type { Item } from "../entity/Item";
import { buildGroupParentItemName, materialFormCatalogLabel } from "./inventoryV2GroupKeys";
import type { RawMaterialDims } from "./inventoryV2GroupKeys";
import { parseRawMaterialForm } from "../constants/inventoryCategories";

function formatDim(value: unknown): string {
  if (value == null || value === "") return "";
  const n = Number(String(value).replace(",", "."));
  if (Number.isFinite(n)) return Number.isInteger(n) ? String(n) : String(n);
  return String(value).trim();
}

function itemAsDims(item: Item): RawMaterialDims | null {
  const form = parseRawMaterialForm(item.material_form);
  if (!form) return null;
  return {
    material_form: form,
    material_grade: String(item.material_grade || "").trim(),
    outer_diameter: item.outer_diameter,
    inner_diameter: item.inner_diameter,
    stock_length: item.stock_length,
    section_profile: item.section_profile,
    thickness: item.thickness,
    width: item.width,
    length: item.length,
    height: item.height,
  };
}

function buildToolingSizePart(item: Item, parent?: Item | null): string {
  const toolType = String(parent?.tooling_subtype || item.tooling_subtype || "Tooling").trim();
  const d = formatDim(item.tooling_diameter);
  const l = formatDim(item.tooling_length);
  const r = formatDim(item.tooling_radius);
  let label = `${toolType} Ø${d} × ${l}mm`;
  if (r && Number(r) > 0) label += ` R${r}mm`;
  return label.trim();
}

/** Inventory v2 group name (parent catalog row), not the size-only line. */
function resolveToolingInventoryName(item: Item, parent?: Item | null): string {
  const parentName = String(parent?.itemName || "").trim();
  if (parentName && parent?.id !== item.id) return parentName;
  if (!item.parentItemId) return String(item.itemName || "").trim();
  return "";
}

/** Full PO / picker label: grade + form + size dimensions (matches inventory v2 UI). */
export function buildInventoryV2PurchaseItemLabel(item: Item, parent?: Item | null): string {
  const cat = String(item.inventory_category || parent?.inventory_category || "").trim();
  if (cat === TOOLING_CATEGORY) {
    const sizePart = buildToolingSizePart(item, parent);
    const inventoryName = resolveToolingInventoryName(item, parent);
    if (inventoryName) {
      const invLower = inventoryName.toLowerCase();
      const sizeLower = sizePart.toLowerCase();
      const toolType = String(parent?.tooling_subtype || item.tooling_subtype || "").trim().toLowerCase();
      if (invLower !== toolType && !sizeLower.startsWith(invLower)) {
        return `${inventoryName} ${sizePart}`.trim();
      }
    }
    return sizePart;
  }

  if (cat === RAW_MATERIAL_CATEGORY || item.material_form || parent?.material_form) {
    const parentRow = parent ?? item;
    const grade = String(parentRow.material_grade || item.material_grade || "").trim();
    const formRaw = String(parentRow.material_form || item.material_form || "").trim();
    const form = materialFormCatalogLabel(formRaw === "Block" ? "Block" : formRaw);

    if (form === "Round Bar") {
      const od = formatDim(item.outer_diameter ?? parentRow.outer_diameter);
      const len = formatDim(item.stock_length);
      return `${grade} Round Bar Ø${od} × ${len}mm`.trim();
    }
    if (form === "Hollow Bar") {
      const od = formatDim(item.outer_diameter ?? parentRow.outer_diameter);
      const id = formatDim(item.inner_diameter ?? parentRow.inner_diameter);
      const len = formatDim(item.stock_length);
      return `${grade} Hollow Bar Ø${od} × ID${id} × ${len}mm`.trim();
    }
    if (form === "Hex") {
      const af = formatDim(item.section_profile ?? parentRow.section_profile);
      const len = formatDim(item.stock_length);
      return `${grade} Hex A/F ${af} × ${len}mm`.trim();
    }
    if (form === "Sheet" || form === "Sheet / Plate") {
      const thk = formatDim(item.thickness ?? parentRow.thickness);
      const w = formatDim(item.width);
      const len = formatDim(item.length);
      return `${grade} Sheet ${thk}mm × ${w} × ${len}mm`.trim();
    }
    if (form === "Billet" || form === "Block" || form === "Billet / Block / Flat") {
      const l = formatDim(item.length);
      const w = formatDim(item.width);
      const h = formatDim(item.height);
      return `${grade} Billet ${l} × ${w} × ${h}mm`.trim();
    }

    const dims = itemAsDims(parentRow);
    if (dims) {
      const parentName = buildGroupParentItemName(dims);
      const sizeLabel = String(item.sizeLabel || "").trim();
      return sizeLabel ? `${parentName} ${sizeLabel}` : parentName;
    }
  }

  const sizeLabel = String(item.sizeLabel || "").trim();
  const name = String(item.itemName || "").trim();
  return sizeLabel && name ? `${name} ${sizeLabel}` : name || sizeLabel;
}

/** Parent catalog line (grade + form) for subtitle / secondary search. */
export function buildInventoryV2PurchaseParentLabel(item: Item, parent?: Item | null): string {
  const parentRow = parent ?? item;
  const dims = itemAsDims(parentRow);
  if (dims) return buildGroupParentItemName(dims);
  return String(parentRow.itemName || item.itemName || "").trim();
}

export function buildInventoryV2PurchaseSearchHaystack(item: Item, parent?: Item | null): string {
  const parts = [
    item.itemName,
    item.itemId,
    item.itemSubtitle,
    item.description,
    item.sizeLabel,
    item.material_grade,
    item.material_form,
    parent?.itemName,
    parent?.material_grade,
    parent?.material_form,
    item.outer_diameter,
    item.inner_diameter,
    item.stock_length,
    item.section_profile,
    item.thickness,
    item.width,
    item.length,
    item.height,
    item.tooling_diameter,
    item.tooling_length,
    item.tooling_radius,
    parent?.outer_diameter,
    parent?.inner_diameter,
    parent?.thickness,
    parent?.section_profile,
    buildInventoryV2PurchaseParentLabel(item, parent),
    buildInventoryV2PurchaseItemLabel(item, parent),
  ];
  return parts
    .filter((p) => p != null && String(p).trim() !== "")
    .join(" ")
    .toLowerCase();
}

export function searchTokensMatchHaystack(haystack: string, searchTerm: string): boolean {
  const tokens = String(searchTerm || "")
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[×x]/g, "").trim())
    .filter(Boolean);
  if (!tokens.length) return true;
  const normalizedHay = haystack.replace(/[×x]/g, " ").replace(/ø/g, " ");
  return tokens.every((tok) => normalizedHay.includes(tok));
}
