import { EntityManager, In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { TOOLING_CATEGORY } from "../constants/inventoryCategories";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { allocateNextItemId } from "../utils/sequenceGenerator";
import { InventoryV2GroupKeyError } from "../utils/inventoryV2GroupKeys";
import {
  ToolingDims,
  buildToolingGroupKey,
  buildToolingSizeKey,
  buildToolingSizeLabel,
  validateToolingDimsForV2,
  validateToolingGroupDims,
} from "../utils/inventoryV2ToolingKeys";
import type { GroupCheckResult, GroupLockedSnapshot } from "./inventoryV2GroupService";
import { parseAttachmentsField } from "../utils/catalogCoverPreview";
import {
  pickGroupSizeDescription,
  resolveGroupDescriptionForDisplay,
  shouldUpdateParentDescription,
} from "../utils/inventoryV2GroupDescription";

export type ToolingLockedSnapshot = GroupLockedSnapshot & {
  tool_id: string;
  tooling_subtype: string;
  tooling_regrindable: boolean;
};

function parseToolingDimsFromBody(body: Record<string, unknown>): ToolingDims {
  return {
    tool_id: String(body.tool_id ?? "").trim(),
    tooling_subtype: String(body.tooling_subtype ?? "").trim(),
    tooling_length: body.tooling_length as string | number | undefined,
    tooling_diameter: body.tooling_diameter as string | number | undefined,
    tooling_radius: body.tooling_radius as string | number | undefined,
    item_name: body.itemName != null ? String(body.itemName).trim() : undefined,
  };
}

export function parseToolingGroupDimsFromRequest(body: Record<string, unknown>): ToolingDims {
  const dims = parseToolingDimsFromBody(body);
  validateToolingGroupDims(dims);
  return dims;
}

export function parseToolingDimsFromRequest(body: Record<string, unknown>): ToolingDims {
  const dims = parseToolingDimsFromBody(body);
  validateToolingDimsForV2(dims);
  return dims;
}

function parseBoolRegrind(raw: unknown): boolean {
  if (raw === true || raw === "true" || raw === 1 || raw === "1" || raw === "yes") return true;
  return false;
}

function parseInitialOnHand(body: Record<string, unknown>): number {
  const raw = body.onHand ?? body.quantityOnHand ?? body.quantity_on_hand;
  if (raw == null || raw === "") return 0;
  const n = Number(String(raw).replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function buildCreateInput(body: Record<string, unknown>) {
  return {
    perUnitPrice: Number(body.perUnitPrice ?? body.per_unit_price ?? 0) || 0,
    onHand: parseInitialOnHand(body),
    minimum_stock_level: Number(body.minimum_stock_level ?? 0) || 0,
    vendorId: body.vendorId != null ? Number(body.vendorId) : null,
    vendorName: body.vendorName ? String(body.vendorName) : null,
    status: body.status ? String(body.status) : "Active",
    location: body.location ? String(body.location) : null,
    unit_of_measure: body.unit_of_measure ? String(body.unit_of_measure) : "Pieces",
    description: body.description ? String(body.description) : null,
    revision: body.revision != null ? String(body.revision).trim() || null : null,
    itemName: body.itemName ? String(body.itemName).trim() : "",
    tooling_regrindable: parseBoolRegrind(body.tooling_regrindable),
    itemImage: body.itemImage != null ? String(body.itemImage).trim() || null : null,
    attachments: parseAttachmentsField(body.attachments),
  };
}

function applyCatalogMediaFromInput(
  item: Item,
  input: { itemImage?: string | null; attachments?: string[] | null }
): void {
  const cover = input.itemImage?.trim();
  if (cover) item.itemImage = cover;
  const paths = input.attachments?.filter(Boolean) ?? [];
  if (paths.length) item.attachments = paths;
}

function applyToolingIdentity(item: Item, dims: ToolingDims, regrindable: boolean, itemName: string): void {
  item.inventory_category = TOOLING_CATEGORY;
  item.tool_id = dims.tool_id;
  item.tooling_subtype = dims.tooling_subtype;
  item.tooling_regrindable = regrindable;
  if (itemName) item.itemName = itemName;
}

function applyToolingSizeDims(item: Item, dims: ToolingDims): void {
  const num = (v: string | number | null | undefined) => {
    if (v == null || v === "") return null;
    const n = Number(String(v).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  };
  item.tooling_length = num(dims.tooling_length);
  item.tooling_diameter = num(dims.tooling_diameter);
  item.tooling_radius = num(dims.tooling_radius);
}

function clearToolingSizeDims(item: Item): void {
  item.tooling_length = null;
  item.tooling_diameter = null;
  item.tooling_radius = null;
}

async function createToolingSizeRow(
  manager: EntityManager,
  parent: Item,
  dims: ToolingDims,
  input: ReturnType<typeof buildCreateInput>
): Promise<Item> {
  const itemRepo = manager.getRepository(Item);
  const inventoryRepo = manager.getRepository(ItemInventory);
  const sizeKey = buildToolingSizeKey(dims);
  const dup = await itemRepo.findOne({ where: { sizeKey, isGroup: false } });
  if (dup) {
    const err = new Error("This size already exists for the group");
    (err as any).statusCode = 409;
    (err as any).code = "SIZE_EXISTS";
    (err as any).itemId = dup.id;
    throw err;
  }
  const sizeLabel = buildToolingSizeLabel(dims);
  const onHand = Math.max(0, Math.round(Number(input.onHand ?? 0) || 0));
  const sizeItemName = parent.itemName?.trim() || parent.tool_id || "Tooling";
  const itemId = await allocateNextItemId({ manager });
  const sizeItem = itemRepo.create({
    itemId,
    itemName: sizeItemName,
    item_type: "Buy Only",
    isGroup: false,
    parentItemId: parent.id,
    groupKey: parent.groupKey,
    sizeKey,
    sizeLabel,
    inventory_category: TOOLING_CATEGORY,
    tool_id: parent.tool_id,
    tooling_subtype: parent.tooling_subtype,
    tooling_regrindable: parent.tooling_regrindable,
    perUnitPrice: Number(input.perUnitPrice ?? parent.perUnitPrice ?? 0) || 0,
    default_unit_price: Number(input.perUnitPrice ?? parent.perUnitPrice ?? 0) || 0,
    status: input.status || "Active",
    location: input.location || null,
    unit_of_measure: input.unit_of_measure || parent.unit_of_measure || "Pieces",
    description: pickGroupSizeDescription(input.description, parent.description),
    vendorId: input.vendorId ?? parent.vendorId ?? null,
    vendorName: input.vendorName ?? parent.vendorName ?? null,
    minimum_stock_level: Number(input.minimum_stock_level ?? parent.minimum_stock_level ?? 0) || 0,
    revision: input.revision ?? parent.revision ?? null,
    inventoryV2Listed: true,
  } as Item);
  applyToolingSizeDims(sizeItem, dims);
  applyCatalogMediaFromInput(sizeItem, {
    itemImage: input.itemImage ?? parent.itemImage ?? null,
    attachments:
      input.attachments && input.attachments.length
        ? input.attachments
        : parent.attachments ?? null,
  });
  await itemRepo.save(sizeItem);
  const inv = inventoryRepo.create({
    itemId: sizeItem.id,
    locationId: null,
    quantityOnHand: onHand,
    quantityAvailable: onHand,
    quantityReserved: 0,
    quantityIncoming: 0,
    quantityDemand: 0,
  });
  await inventoryRepo.save(inv);
  return sizeItem;
}

async function createToolingParentRow(
  manager: EntityManager,
  dims: ToolingDims,
  input: ReturnType<typeof buildCreateInput>
): Promise<Item> {
  const itemRepo = manager.getRepository(Item);
  const groupKey = buildToolingGroupKey(dims);
  const existing = await itemRepo.findOne({ where: { groupKey, isGroup: true } });
  if (existing) {
    const err = new Error("Group already exists");
    (err as any).statusCode = 409;
    (err as any).code = "GROUP_EXISTS";
    (err as any).parentId = existing.id;
    throw err;
  }
  const itemId = await allocateNextItemId({ manager });
  const parentName = input.itemName || dims.tool_id;
  const parent = itemRepo.create({
    itemId,
    itemName: parentName,
    item_type: "Buy Only",
    isGroup: true,
    parentItemId: null,
    groupKey,
    sizeKey: null,
    sizeLabel: null,
    perUnitPrice: Number(input.perUnitPrice ?? 0) || 0,
    default_unit_price: Number(input.perUnitPrice ?? 0) || 0,
    status: input.status || "Active",
    location: input.location || null,
    unit_of_measure: input.unit_of_measure || "Pieces",
    description: input.description || null,
    vendorId: input.vendorId ?? null,
    vendorName: input.vendorName ?? null,
    minimum_stock_level: Number(input.minimum_stock_level ?? 0) || 0,
    revision: input.revision ?? null,
    inventoryV2Listed: true,
  } as Item);
  applyToolingIdentity(parent, dims, input.tooling_regrindable, parentName);
  applyCatalogMediaFromInput(parent, input);
  clearToolingSizeDims(parent);
  await itemRepo.save(parent);
  return parent;
}

export async function checkToolingGroup(dims: ToolingDims): Promise<GroupCheckResult> {
  validateToolingGroupDims(dims);
  const groupKey = buildToolingGroupKey(dims);
  const displayName = dims.tool_id;
  const itemRepo = AppDataSource.getRepository(Item);
  const parent = await itemRepo.findOne({ where: { groupKey, isGroup: true } });
  if (!parent) {
    return { exists: false, parentId: null, groupKey, displayName, locked: null, defaults: null, sizes: [] };
  }
  const locked: ToolingLockedSnapshot = {
    material_form: "",
    material_grade: "",
    tool_id: parent.tool_id || dims.tool_id,
    tooling_subtype: parent.tooling_subtype || dims.tooling_subtype,
    tooling_regrindable: !!parent.tooling_regrindable,
  };
  const sizes = await itemRepo.find({
    where: { parentItemId: parent.id, isGroup: false },
    order: { sizeLabel: "ASC", id: "ASC" },
    select: ["id", "itemId", "sizeLabel", "sizeKey"],
  });
  const sharedDescription = await resolveGroupDescriptionForDisplay(itemRepo, parent);
  return {
    exists: true,
    parentId: parent.id,
    groupKey,
    displayName: parent.itemName?.trim() || displayName,
    locked,
    defaults: {
      perUnitPrice: Number(parent.perUnitPrice ?? 0) || 0,
      vendorId: parent.vendorId ?? null,
      vendorName: parent.vendorName ?? null,
      unit_of_measure: parent.unit_of_measure ?? null,
      minimum_stock_level: Number(parent.minimum_stock_level ?? 0) || 0,
      description: sharedDescription,
      revision: parent.revision ?? null,
    },
    sizes: sizes.map((s) => ({
      id: s.id,
      itemId: s.itemId,
      sizeLabel: s.sizeLabel,
      sizeKey: s.sizeKey,
    })),
  };
}

export async function checkToolingSize(dims: ToolingDims): Promise<{ exists: boolean; itemId: number | null }> {
  validateToolingDimsForV2(dims);
  const sizeKey = buildToolingSizeKey(dims);
  const itemRepo = AppDataSource.getRepository(Item);
  const existing = await itemRepo.findOne({ where: { sizeKey, isGroup: false } });
  return { exists: Boolean(existing), itemId: existing?.id ?? null };
}

export async function createToolingGroupWithFirstSize(
  body: Record<string, unknown>
): Promise<{ parent: Item; size: Item }> {
  const dims = parseToolingDimsFromRequest(body);
  const input = buildCreateInput(body);
  if (!input.itemName && !dims.tool_id) {
    throw new InventoryV2GroupKeyError("Inventory name or Tool ID is required");
  }
  return AppDataSource.manager.transaction(async (manager) => {
    const parent = await createToolingParentRow(manager, dims, input);
    const size = await createToolingSizeRow(manager, parent, dims, input);
    return { parent, size };
  });
}

export async function addToolingSizeToGroup(
  parentId: number,
  body: Record<string, unknown>
): Promise<{ parent: Item; size: Item }> {
  const dims = parseToolingDimsFromRequest(body);
  const input = buildCreateInput(body);
  return AppDataSource.manager.transaction(async (manager) => {
    const itemRepo = manager.getRepository(Item);
    const parent = await itemRepo.findOne({ where: { id: parentId, isGroup: true } });
    if (!parent) {
      const err = new Error("Group parent not found");
      (err as any).statusCode = 404;
      throw err;
    }
    if (parent.groupKey !== buildToolingGroupKey(dims)) {
      const err = new Error("Tool identity does not match this tooling group");
      (err as any).statusCode = 400;
      throw err;
    }
    const nextMin = Number(input.minimum_stock_level ?? 0) || 0;
    let dirty = false;
    if (nextMin !== Number(parent.minimum_stock_level ?? 0)) {
      parent.minimum_stock_level = nextMin;
      dirty = true;
    }
    if (input.revision != null && input.revision !== (parent.revision ?? null)) {
      parent.revision = input.revision;
      dirty = true;
    }
    const nextDescription = pickGroupSizeDescription(input.description, parent.description);
    if (shouldUpdateParentDescription(parent, nextDescription)) {
      parent.description = nextDescription;
      dirty = true;
    }
    if (dirty) await itemRepo.save(parent);
    const size = await createToolingSizeRow(manager, parent, dims, input);
    return { parent, size };
  });
}

export type ToolingGroupParentSearchHit = {
  parentId: number;
  displayName: string;
  tool_id: string;
  tooling_subtype: string;
  tooling_regrindable: boolean;
  sizeCount: number;
  itemImage: string | null;
};

/** Search v2 tooling group parents (BOM / pickers). */
export async function searchToolingGroupParents(q?: string): Promise<ToolingGroupParentSearchHit[]> {
  const itemRepo = AppDataSource.getRepository(Item);
  let parents = await itemRepo
    .createQueryBuilder("item")
    .where("item.is_group = :ig", { ig: true })
    .andWhere("item.inventory_category = :cat", { cat: TOOLING_CATEGORY })
    .orderBy("item.itemName", "ASC")
    .addOrderBy("item.tool_id", "ASC")
    .addOrderBy("item.id", "ASC")
    .limit(200)
    .getMany();

  const term = String(q || "").trim();
  if (term) {
    const tokens = term
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    parents = parents.filter((p) => {
      const hay = [
        p.itemName,
        p.tool_id,
        p.tooling_subtype,
        p.description,
        p.itemSubtitle,
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }

  if (!parents.length) return [];

  const ids = parents.map((p) => p.id);
  const countRows = await itemRepo
    .createQueryBuilder("s")
    .select("s.parentItemId", "parentId")
    .addSelect("COUNT(s.id)", "cnt")
    .where("s.parentItemId IN (:...ids)", { ids })
    .andWhere("s.is_group = :ig", { ig: false })
    .groupBy("s.parentItemId")
    .getRawMany<{ parentId: number; cnt: string }>();
  const countMap = new Map(countRows.map((r) => [Number(r.parentId), Number(r.cnt)]));

  return parents.slice(0, 40).map((p) => ({
    parentId: p.id,
    displayName: p.itemName?.trim() || p.tool_id || "Tooling",
    tool_id: String(p.tool_id || "").trim(),
    tooling_subtype: String(p.tooling_subtype || "").trim(),
    tooling_regrindable: Boolean(p.tooling_regrindable),
    sizeCount: countMap.get(p.id) ?? 0,
    itemImage: p.itemImage?.trim() ? p.itemImage : null,
  }));
}

export function isToolingGroupRequest(body: Record<string, unknown>): boolean {
  const cat = String(body.inventory_category ?? "").trim();
  if (cat === TOOLING_CATEGORY) return true;
  return Boolean(String(body.tool_id ?? "").trim() && String(body.tooling_subtype ?? "").trim());
}
