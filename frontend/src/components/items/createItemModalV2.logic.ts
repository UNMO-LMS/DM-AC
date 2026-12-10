import { RAW_MATERIAL_CATEGORY, TOOLING_CATEGORY } from "../../types/item.types";
import { buildRawMaterialCatalogName } from "../../lib/rawMaterialCatalogName";
import type { GroupLockedSnapshot } from "../../api/inventoryV2GroupService";

/** Inventory 2: hide Inventory Name until category is chosen; Raw Material uses material grade on save. */
export function showInventoryNameField(inventoryV2: boolean, inventoryCategory: string): boolean {
  if (!inventoryV2) return true;
  if (!String(inventoryCategory ?? "").trim()) return false;
  return inventoryCategory !== RAW_MATERIAL_CATEGORY;
}

export function isInventoryNameRequired(inventoryV2: boolean, inventoryCategory: string): boolean {
  return showInventoryNameField(inventoryV2, inventoryCategory);
}

export function isMaterialGradeRequired(inventoryV2: boolean, inventoryCategory: string): boolean {
  return inventoryV2 && inventoryCategory === RAW_MATERIAL_CATEGORY;
}

export function resolveSubmitItemName(
  inventoryV2: boolean,
  inventoryCategory: string,
  itemName: string,
  materialGrade: string
): string {
  if (inventoryV2 && inventoryCategory === RAW_MATERIAL_CATEGORY) {
    return materialGrade.trim();
  }
  return itemName.trim();
}

/** Grade + form label for v2 raw material group parent (not OD / length). */
export function v2GroupParentLabel(
  locked: GroupLockedSnapshot | null | undefined,
  materialGrade: string,
  materialForm?: string
): string {
  const grade = (locked?.material_grade || materialGrade || "").trim();
  const form = locked?.material_form || materialForm || "";
  const label = buildRawMaterialCatalogName(grade, form);
  return label || "—";
}

export function v2GroupLockedDimSummary(
  materialForm: string,
  locked: GroupLockedSnapshot | null | undefined
): string | null {
  if (!locked || !materialForm) return null;
  const od = locked.outer_diameter;
  const id = locked.inner_diameter;
  const af = locked.section_profile;
  const thk = locked.thickness;
  switch (materialForm) {
    case "Round Bar":
      return "Round Bar";
    case "Hollow Bar":
      return od != null
        ? `Hollow Bar · Ø ${od} mm${id != null ? ` · ID ${id} mm` : ""}`
        : "Hollow Bar";
    case "Hex":
      return af != null ? `Hex · A/F ${af} mm` : "Hex";
    case "Sheet":
      return thk != null ? `Sheet · ${thk} mm thick` : "Sheet";
    case "Block":
      return "Billet";
    default:
      return null;
  }
}

export function resolveNameForDuplicateCheck(
  inventoryV2: boolean,
  inventoryCategory: string,
  itemName: string,
  materialGrade: string
): string {
  return resolveSubmitItemName(inventoryV2, inventoryCategory, itemName, materialGrade);
}

/** Consumables, hardware, assemblies, etc. — no material group / size flow. */
export function inventoryV2FlatDuplicateMessage(): string {
  return "This item already exists.";
}

export function rawMaterialGroupExistsHint(materialForm: string): string {
  switch (materialForm) {
    case "Round Bar":
      return "This Round Bar group already exists — enter outer diameter and stock length to add a size.";
    case "Hollow Bar":
      return "This hollow bar group already exists — enter OD, ID, and stock length to add a size.";
    case "Hex":
      return "This hex group already exists — enter section profile and stock length to add a size.";
    case "Sheet":
      return "This sheet group already exists — enter width and length to add a size.";
    case "Block":
      return "This billet group already exists — enter length, width, and height to add a size.";
    default:
      return "This material group already exists — enter the size dimensions to add a size.";
  }
}

/** Inventory v2 raw material uses group/size APIs — not legacy item name check. */
export function useV2RawMaterialGroupFlow(inventoryV2: boolean, inventoryCategory: string): boolean {
  return inventoryV2 && inventoryCategory === RAW_MATERIAL_CATEGORY;
}

export function useV2ToolingGroupFlow(inventoryV2: boolean, inventoryCategory: string): boolean {
  return inventoryV2 && inventoryCategory === TOOLING_CATEGORY;
}

export type ToolingFormFields = {
  toolId: string;
  toolingSubtype: string;
  toolingSubtypeOther: string;
  toolingLength: string;
  toolingDiameter: string;
  toolingRadius: string;
  toolingRegrindable: string;
};

export function resolveToolingSubtype(fields: ToolingFormFields): string {
  return fields.toolingSubtype === "Other"
    ? fields.toolingSubtypeOther.trim()
    : fields.toolingSubtype.trim();
}

/** Parent is canonical; fall back to first size row for legacy groups. */
export async function resolveGroupParentDescriptionForModal(
  parent: { id: number; description?: string | null },
  deps: {
    getGroupContext: (id: number) => Promise<{ sizes?: Array<{ id: number }> }>;
    getItemById: (id: number) => Promise<{ description?: string | null }>;
  }
): Promise<string> {
  const direct = String(parent.description ?? "").trim();
  if (direct) return direct;
  try {
    const ctx = await deps.getGroupContext(parent.id);
    const firstId = ctx.sizes?.[0]?.id;
    if (!firstId) return "";
    const size = await deps.getItemById(firstId);
    return String(size.description ?? "").trim();
  } catch {
    return "";
  }
}

export function toolingGroupCheckParamsFromCatalogItem(
  item: {
    tool_id?: string | null;
    tooling_subtype?: string | null;
  },
  subtypePresets: readonly string[]
): Record<string, string> | null {
  return buildV2ToolingGroupCheckParams(toolingFieldsFromGroupParentItem(item, subtypePresets));
}

export function buildV2ToolingGroupCheckParams(
  fields: ToolingFormFields,
  itemName = ""
): Record<string, string> | null {
  const subtype = resolveToolingSubtype(fields);
  const groupId = fields.toolId.trim() || itemName.trim();
  if (!groupId || !subtype) return null;
  return {
    inventory_category: TOOLING_CATEGORY,
    tool_id: groupId,
    tooling_subtype: subtype,
  };
}

export function buildV2ToolingSizeCheckParams(
  fields: ToolingFormFields,
  itemName = ""
): Record<string, string> | null {
  const base = buildV2ToolingGroupCheckParams(fields, itemName);
  if (!base) return null;
  const regrind =
    fields.toolingRegrindable === "yes" ? "true" : fields.toolingRegrindable === "no" ? "false" : "";
  if (!regrind) return null;
  const body: Record<string, string> = {
    ...base,
    tooling_regrindable: regrind,
  };
  if (isPositiveDimension(fields.toolingLength)) {
    body.tooling_length = fields.toolingLength.trim();
  }
  if (isPositiveDimension(fields.toolingDiameter)) {
    body.tooling_diameter = fields.toolingDiameter.trim();
  }
  if (isPositiveDimension(fields.toolingRadius)) {
    body.tooling_radius = fields.toolingRadius.trim();
  }
  return body;
}

export function buildV2ToolingCreateBody(
  fields: ToolingFormFields,
  extras: Record<string, string | number | boolean | null | undefined>,
  itemName: string
): Record<string, string | number | boolean> {
  const sizeParams = buildV2ToolingSizeCheckParams(fields, itemName);
  if (!sizeParams) throw new Error("Incomplete tooling dimensions");
  return {
    ...sizeParams,
    itemName: itemName.trim() || fields.toolId.trim(),
    ...extras,
  } as Record<string, string | number>;
}

export function toolingFieldsFromGroupParentItem(
  item: {
    tool_id?: string | null;
    tooling_subtype?: string | null;
    tooling_regrindable?: boolean | null;
    itemName?: string | null;
  },
  subtypePresets: readonly string[]
): ToolingFormFields {
  const rawSubtype = String(item.tooling_subtype || "").trim();
  const inList = rawSubtype && subtypePresets.includes(rawSubtype);
  return {
    toolId: String(item.tool_id || "").trim(),
    toolingSubtype: inList ? rawSubtype : rawSubtype ? "Other" : "",
    toolingSubtypeOther: inList ? "" : rawSubtype,
    toolingLength: "",
    toolingDiameter: "",
    toolingRadius: "",
    toolingRegrindable: item.tooling_regrindable ? "yes" : "no",
  };
}

export type RawMaterialFormFields = {
  materialForm: string;
  materialGrade: string;
  outerDiameter: string;
  innerDiameter: string;
  stockLength: string;
  thickness: string;
  width: string;
  length: string;
  height: string;
  sectionProfile: string;
};

export function isPositiveDimension(value: string): boolean {
  const s = String(value ?? "").trim();
  if (!s) return false;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n > 0;
}

export function v2LockedDimensionsComplete(fields: RawMaterialFormFields): boolean {
  return buildV2GroupCheckParams(fields) != null;
}

export function v2SizeDimensionsComplete(fields: RawMaterialFormFields): boolean {
  return buildV2SizeCheckParams(fields) != null;
}

export function buildV2GroupCheckParams(fields: RawMaterialFormFields): Record<string, string> | null {
  if (!fields.materialForm || !fields.materialGrade.trim()) return null;
  const base: Record<string, string> = {
    material_form: fields.materialForm,
    material_grade: fields.materialGrade.trim(),
  };
  switch (fields.materialForm) {
    case "Round Bar":
    case "Hollow Bar":
    case "Hex":
    case "Sheet":
    case "Block":
      return base;
    default:
      return null;
  }
}

export function buildV2SizeCheckParams(fields: RawMaterialFormFields): Record<string, string> | null {
  const locked = buildV2GroupCheckParams(fields);
  if (!locked) return null;
  switch (fields.materialForm) {
    case "Round Bar":
      if (!isPositiveDimension(fields.outerDiameter) || !isPositiveDimension(fields.stockLength)) {
        return null;
      }
      return {
        ...locked,
        outer_diameter: fields.outerDiameter.trim(),
        stock_length: fields.stockLength.trim(),
      };
    case "Hollow Bar":
      if (
        !isPositiveDimension(fields.outerDiameter) ||
        !isPositiveDimension(fields.innerDiameter) ||
        !isPositiveDimension(fields.stockLength)
      ) {
        return null;
      }
      return {
        ...locked,
        outer_diameter: fields.outerDiameter.trim(),
        inner_diameter: fields.innerDiameter.trim(),
        stock_length: fields.stockLength.trim(),
      };
    case "Hex":
      if (!fields.sectionProfile.trim() || !isPositiveDimension(fields.stockLength)) return null;
      return {
        ...locked,
        section_profile: fields.sectionProfile.trim(),
        stock_length: fields.stockLength.trim(),
      };
    case "Sheet":
      if (
        !isPositiveDimension(fields.thickness) ||
        !isPositiveDimension(fields.width) ||
        !isPositiveDimension(fields.length)
      ) {
        return null;
      }
      return {
        ...locked,
        thickness: fields.thickness.trim(),
        width: fields.width.trim(),
        length: fields.length.trim(),
      };
    case "Block":
      if (
        !isPositiveDimension(fields.length) ||
        !isPositiveDimension(fields.width) ||
        !isPositiveDimension(fields.height)
      )
        return null;
      return {
        ...locked,
        length: fields.length.trim(),
        width: fields.width.trim(),
        height: fields.height.trim(),
      };
    default:
      return null;
  }
}

export function mergeFieldsWithGroupLocked(
  fields: RawMaterialFormFields,
  locked: {
    material_form?: string;
    material_grade?: string;
  }
): RawMaterialFormFields {
  return {
    ...fields,
    materialForm: locked.material_form || fields.materialForm,
    materialGrade: locked.material_grade || fields.materialGrade,
  };
}

export function buildV2GroupCreateBody(
  fields: RawMaterialFormFields,
  extras: Record<string, string | number | null | undefined>,
  locked?: GroupLockedSnapshot | null
): Record<string, string | number> {
  const merged = locked ? mergeFieldsWithGroupLocked(fields, locked) : fields;
  const sizeParams = buildV2SizeCheckParams(merged);
  if (!sizeParams) throw new Error("Incomplete dimensions");
  return { ...sizeParams, ...extras } as Record<string, string | number>;
}

/** Dropdown label only; stored `material_form` value stays canonical (e.g. Block). */
export function rawMaterialFormOptionLabel(form: string, inventoryV2: boolean): string {
  if (inventoryV2 && form === "Block") return "Billet";
  return form;
}

export type RawMaterialFormKey = "Round Bar" | "Hollow Bar" | "Sheet" | "Block" | "Hex" | "";

/** Which dimension fields are visible for a raw material form (V2 uses same set as v1). */
/** Prefill create modal from a v2 group parent row (add-size flow). */
export function rawFieldsFromGroupParentItem(item: {
  material_form?: string | null;
  material_grade?: string | null;
  grade?: string | null;
  outer_diameter?: number | string | null;
  inner_diameter?: number | string | null;
  section_profile?: number | string | null;
  thickness?: string | null;
  width?: string | null;
  length?: string | null;
  height?: string | null;
}): RawMaterialFormFields {
  const str = (v: unknown) => (v == null || v === "" ? "" : String(v));
  return {
    materialForm: str(item.material_form),
    materialGrade: str(item.material_grade || item.grade),
    outerDiameter: str(item.outer_diameter),
    innerDiameter: str(item.inner_diameter),
    stockLength: "",
    sectionProfile: str(item.section_profile),
    thickness: str(item.thickness),
    width: "",
    length: "",
    height: "",
  };
}

export function rawMaterialVisibleDimensionFields(materialForm: string): string[] {
  switch (materialForm) {
    case "Round Bar":
      return ["outerDiameter", "stockLength"];
    case "Hollow Bar":
      return ["outerDiameter", "innerDiameter", "stockLength"];
    case "Sheet":
      return ["thickness", "width", "length"];
    case "Block":
      return ["length", "height", "width"];
    case "Hex":
      return ["sectionProfile", "stockLength"];
    default:
      return [];
  }
}
