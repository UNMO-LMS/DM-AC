import { TOOLING_CATEGORY } from "../constants/inventoryCategories";
import { InventoryV2GroupKeyError, normDecimal } from "./inventoryV2GroupKeys";

export type ToolingDims = {
  tool_id: string;
  tooling_subtype: string;
  tooling_length?: string | number | null;
  tooling_diameter?: string | number | null;
  tooling_radius?: string | number | null;
  /** Group key fallback when tool_id is empty (inventory name). */
  item_name?: string;
};

function normToken(raw: string, label: string): string {
  const s = String(raw || "").trim().replace(/\s+/g, " ");
  if (!s) throw new InventoryV2GroupKeyError(`${label} is required`);
  if (s.includes("|")) throw new InventoryV2GroupKeyError(`${label} cannot contain '|'`);
  return s.toUpperCase();
}

function resolveToolingGroupId(dims: Pick<ToolingDims, "tool_id" | "item_name">): string {
  const idRaw = String(dims.tool_id || "").trim() || String(dims.item_name || "").trim();
  return normToken(idRaw, "Tool ID or inventory name");
}

export function buildToolingGroupKey(
  dims: Pick<ToolingDims, "tool_id" | "tooling_subtype" | "item_name">
): string {
  const id = resolveToolingGroupId(dims);
  const sub = normToken(dims.tooling_subtype, "Sub-type");
  return `TL|${id}|${sub}`;
}

/** Missing size dims use 0 in the size key (DB stores null). */
function normOptionalToolingDim(raw: string | number | null | undefined): string {
  if (raw == null || String(raw).trim() === "") return "0";
  return normDecimal(raw);
}

export function buildToolingSizeSuffix(dims: ToolingDims): string {
  const l = normOptionalToolingDim(dims.tooling_length);
  const d = normOptionalToolingDim(dims.tooling_diameter);
  const r = normOptionalToolingDim(dims.tooling_radius);
  return `L${l}|D${d}|R${r}`;
}

export function buildToolingSizeKey(dims: ToolingDims): string {
  return `${buildToolingGroupKey(dims)}|${buildToolingSizeSuffix(dims)}`;
}

export function buildToolingSizeLabel(dims: ToolingDims): string {
  const parts: string[] = [];
  if (dims.tooling_length != null && String(dims.tooling_length).trim() !== "") {
    parts.push(`L ${normDecimal(dims.tooling_length)} mm`);
  }
  if (dims.tooling_diameter != null && String(dims.tooling_diameter).trim() !== "") {
    parts.push(`Ø ${normDecimal(dims.tooling_diameter)} mm`);
  }
  if (dims.tooling_radius != null && String(dims.tooling_radius).trim() !== "") {
    parts.push(`R ${normDecimal(dims.tooling_radius)} mm`);
  }
  return parts.length ? parts.join(" · ") : "Default size";
}

export function validateToolingGroupDims(dims: ToolingDims): void {
  resolveToolingGroupId(dims);
  normToken(dims.tooling_subtype, "Sub-type");
}

export function validateToolingDimsForV2(dims: ToolingDims): void {
  validateToolingGroupDims(dims);
  buildToolingSizeKey(dims);
}

export function isToolingV2Payload(category: string | null | undefined): boolean {
  return String(category || "").trim() === TOOLING_CATEGORY;
}
