import { RAW_MATERIAL_CATEGORY } from "../constants/inventoryCategories";
import type { RawMaterialForm } from "../constants/inventoryCategories";

export type RawMaterialDims = {
  material_form: RawMaterialForm;
  material_grade: string;
  outer_diameter?: string | number | null;
  inner_diameter?: string | number | null;
  stock_length?: string | number | null;
  section_profile?: string | number | null;
  thickness?: string | number | null;
  width?: string | number | null;
  length?: string | number | null;
  height?: string | number | null;
};

export class InventoryV2GroupKeyError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = "InventoryV2GroupKeyError";
  }
}

export function normGrade(raw: string): string {
  const s = String(raw || "").trim().replace(/\s+/g, " ").toUpperCase();
  if (!s) throw new InventoryV2GroupKeyError("Material grade is required");
  if (s.includes("|")) throw new InventoryV2GroupKeyError("Material grade cannot contain '|'");
  return s;
}

export function normDecimal(raw: string | number | null | undefined): string {
  if (raw == null || raw === "") throw new InventoryV2GroupKeyError("Dimension value is required");
  let s = String(raw).trim().toLowerCase().replace(/mm$/i, "").trim();
  s = s.replace(",", ".");
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) throw new InventoryV2GroupKeyError("Dimension must be a number greater than zero");
  return trimDecimal(n);
}

function trimDecimal(n: number): string {
  const fixed = n.toFixed(4);
  return fixed.replace(/\.?0+$/, "") || "0";
}

function formToken(form: RawMaterialForm): string {
  switch (form) {
    case "Round Bar":
      return "ROUND";
    case "Hollow Bar":
      return "HOLLOW";
    case "Sheet":
      return "SHEET";
    case "Block":
      return "BILLET";
    case "Hex":
      return "HEX";
    default:
      throw new InventoryV2GroupKeyError(`Unsupported material form: ${form}`);
  }
}

/** Parent key: raw material category + form + grade only (no dimensions). */
export function buildGroupKey(dims: RawMaterialDims): string {
  const grade = normGrade(dims.material_grade);
  const form = dims.material_form;
  if (!form) throw new InventoryV2GroupKeyError("Material form is required");
  return `RM|${formToken(form)}|${grade}`;
}

function normProfile(raw: string | number | null | undefined): string {
  if (raw == null || raw === "") throw new InventoryV2GroupKeyError("Section profile is required");
  const s = String(raw).trim();
  if (!s) throw new InventoryV2GroupKeyError("Section profile is required");
  if (s.includes("|")) throw new InventoryV2GroupKeyError("Section profile cannot contain '|'");
  const asNum = Number(s.replace(",", "."));
  if (Number.isFinite(asNum) && asNum > 0) return trimDecimal(asNum);
  return s.toUpperCase();
}

/** Size suffix — every dimension that identifies the SKU within the group. */
export function buildSizeSuffix(dims: RawMaterialDims): string {
  const form = dims.material_form;
  switch (form) {
    case "Round Bar": {
      const od = normDecimal(dims.outer_diameter);
      const len = normDecimal(dims.stock_length);
      return `OD${od}|L${len}`;
    }
    case "Hollow Bar": {
      const od = normDecimal(dims.outer_diameter);
      const id = normDecimal(dims.inner_diameter);
      if (Number(id) >= Number(od)) {
        throw new InventoryV2GroupKeyError("Inner diameter must be less than outer diameter");
      }
      const len = normDecimal(dims.stock_length);
      return `OD${od}|ID${id}|L${len}`;
    }
    case "Hex": {
      const af = normProfile(dims.section_profile);
      const len = normDecimal(dims.stock_length);
      return `AF${af}|L${len}`;
    }
    case "Sheet": {
      const t = normDecimal(dims.thickness);
      const w = normDecimal(dims.width);
      const len = normDecimal(dims.length);
      return `T${t}|W${w}|L${len}`;
    }
    case "Block": {
      const len = normDecimal(dims.length);
      const w = normDecimal(dims.width);
      const h = normDecimal(dims.height);
      return `L${len}|W${w}|H${h}`;
    }
    default:
      throw new InventoryV2GroupKeyError(`Unsupported material form: ${form}`);
  }
}

export function buildSizeKey(dims: RawMaterialDims): string {
  const groupKey = buildGroupKey(dims);
  return `${groupKey}|${buildSizeSuffix(dims)}`;
}

/** Catalog label for material form (Block → Billet in UI). */
export function materialFormCatalogLabel(form: string): string {
  if (form === "Block") return "Billet";
  return String(form || "").trim();
}

/** Parent catalog name — grade + form; dimensions live on size_label. */
export function buildGroupParentItemName(dims: RawMaterialDims): string {
  const grade = normGrade(dims.material_grade);
  const formLabel = materialFormCatalogLabel(dims.material_form);
  return formLabel ? `${grade} ${formLabel}` : grade;
}

/** Legacy helper — no locked dimensions on parent; returns form label only. */
export function buildGroupLockedDimSummary(dims: RawMaterialDims): string {
  const formLabel = materialFormCatalogLabel(dims.material_form);
  return formLabel || String(dims.material_form || "");
}

/** @deprecated Use buildGroupParentItemName for itemName; buildGroupLockedDimSummary for dim text. */
export function buildGroupDisplayName(dims: RawMaterialDims): string {
  return buildGroupParentItemName(dims);
}

export function buildSizeLabel(dims: RawMaterialDims): string {
  const form = dims.material_form;
  switch (form) {
    case "Round Bar":
      return `Ø${normDecimal(dims.outer_diameter)} × ${normDecimal(dims.stock_length)}mm`;
    case "Hollow Bar":
      return `Ø${normDecimal(dims.outer_diameter)} × ID${normDecimal(dims.inner_diameter)} × ${normDecimal(dims.stock_length)}mm`;
    case "Hex":
      return `A/F ${normProfile(dims.section_profile)} × ${normDecimal(dims.stock_length)}mm`;
    case "Sheet":
      return `${normDecimal(dims.thickness)}mm × W${normDecimal(dims.width)} × L${normDecimal(dims.length)}mm`;
    case "Block":
      return `L${normDecimal(dims.length)} × W${normDecimal(dims.width)} × H${normDecimal(dims.height)}mm`;
    default:
      return buildSizeSuffix(dims);
  }
}

/** Group check — grade + form only. */
export function validateRawMaterialGroupDims(dims: RawMaterialDims): void {
  if (!dims.material_form) throw new InventoryV2GroupKeyError("Material form is required");
  normGrade(dims.material_grade);
}

export function validateRawMaterialDimsForV2(dims: RawMaterialDims): void {
  validateRawMaterialGroupDims(dims);
  buildSizeKey(dims);
}

export function isRawMaterialV2Payload(category: string | null | undefined): boolean {
  return String(category || "").trim() === RAW_MATERIAL_CATEGORY;
}

/** True when two rows belong to the same material group (grade + form). */
export function materialGroupMatches(
  parent: { material_form?: string | null; material_grade?: string | null; groupKey?: string | null },
  dims: RawMaterialDims
): boolean {
  const expectedKey = buildGroupKey(dims);
  if (parent.groupKey === expectedKey) return true;
  const form = String(parent.material_form || "").trim();
  const grade = normGrade(parent.material_grade || dims.material_grade);
  return form === dims.material_form && normGrade(dims.material_grade) === grade;
}
