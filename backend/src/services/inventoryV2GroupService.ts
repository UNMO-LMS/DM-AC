import { Brackets, EntityManager, In, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { allocateNextItemId } from "../utils/sequenceGenerator";
import {
  buildGroupParentItemName,
  buildGroupLockedDimSummary,
  buildGroupKey,
  buildSizeKey,
  buildSizeLabel,
  InventoryV2GroupKeyError,
  RawMaterialDims,
  validateRawMaterialDimsForV2,
  validateRawMaterialGroupDims,
  normDecimal,
  normGrade,
  materialGroupMatches,
} from "../utils/inventoryV2GroupKeys";
import {
  pickGroupSizeDescription,
  resolveGroupDescriptionForDisplay,
  shouldUpdateParentDescription,
} from "../utils/inventoryV2GroupDescription";
import { parseAttachmentsField } from "../utils/catalogCoverPreview";

function parentMatchesDims(parent: Item, dims: RawMaterialDims): boolean {
  return materialGroupMatches(parent, dims);
}
import { RAW_MATERIAL_CATEGORY } from "../constants/inventoryCategories";
import { parseRawMaterialForm } from "../constants/inventoryCategories";

export type GroupLockedSnapshot = {
  material_form: string;
  material_grade: string;
};

export type GroupParentDefaults = {
  perUnitPrice: number;
  vendorId: number | null;
  vendorName: string | null;
  unit_of_measure: string | null;
  minimum_stock_level: number;
  description: string | null;
  revision: string | null;
};

export type GroupCheckResult = {
  exists: boolean;
  parentId: number | null;
  groupKey: string;
  displayName: string;
  locked: GroupLockedSnapshot | null;
  defaults: GroupParentDefaults | null;
  sizes: Array<{
    id: number;
    itemId: string;
    sizeLabel: string | null;
    sizeKey: string | null;
  }>;
};

export type CreateRawMaterialV2Input = RawMaterialDims & {
  perUnitPrice?: number;
  onHand?: number;
  minimum_stock_level?: number;
  vendorId?: number | null;
  vendorName?: string | null;
  status?: string;
  location?: string | null;
  unit_of_measure?: string;
  description?: string | null;
  revision?: string | null;
  itemImage?: string | null;
  attachments?: string[] | null;
};

function applyCatalogMediaFromInput(
  item: Item,
  input: Pick<CreateRawMaterialV2Input, "itemImage" | "attachments">
): void {
  const cover = input.itemImage?.trim();
  if (cover) item.itemImage = cover;
  const paths = input.attachments?.filter(Boolean) ?? [];
  if (paths.length) item.attachments = paths;
}

function revisionFromBody(body: Record<string, unknown>): string | null {
  const raw = body.revision;
  if (raw == null) return null;
  const s = String(raw).trim();
  return s || null;
}

function parseInitialOnHand(body: Record<string, unknown>): number {
  const raw = body.onHand ?? body.quantityOnHand ?? body.quantity_on_hand;
  if (raw == null || raw === "") return 0;
  const n = Number(String(raw).replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function buildCreateInputFromBody(body: Record<string, unknown>): CreateRawMaterialV2Input {
  const dims = parseDimsFromBody(body);
  return {
    ...dims,
    perUnitPrice: Number(body.perUnitPrice ?? body.per_unit_price ?? 0) || 0,
    onHand: parseInitialOnHand(body),
    minimum_stock_level: Number(body.minimum_stock_level ?? 0) || 0,
    vendorId: body.vendorId != null ? Number(body.vendorId) : null,
    vendorName: body.vendorName ? String(body.vendorName) : null,
    status: body.status ? String(body.status) : "Active",
    location: body.location ? String(body.location) : null,
    unit_of_measure: body.unit_of_measure ? String(body.unit_of_measure) : "Pieces",
    description: body.description ? String(body.description) : null,
    revision: revisionFromBody(body),
    itemImage: body.itemImage != null ? String(body.itemImage).trim() || null : null,
    attachments: parseAttachmentsField(body.attachments),
  };
}

function parseDimsFromBody(body: Record<string, unknown>): RawMaterialDims {
  const form = parseRawMaterialForm(body.material_form);
  if (!form) throw new InventoryV2GroupKeyError("Invalid material form");
  return {
    material_form: form,
    material_grade: String(body.material_grade ?? body.grade ?? "").trim(),
    outer_diameter: body.outer_diameter as string | number | undefined,
    inner_diameter: body.inner_diameter as string | number | undefined,
    stock_length: body.stock_length as string | number | undefined,
    section_profile: body.section_profile as string | number | undefined,
    thickness: body.thickness as string | number | undefined,
    width: body.width as string | number | undefined,
    length: body.length as string | number | undefined,
    height: body.height as string | number | undefined,
  };
}

/** Group lookup (check-group) — locked dims only; stock length not required. */
export function parseRawMaterialGroupDimsFromRequest(body: Record<string, unknown>): RawMaterialDims {
  const dims = parseDimsFromBody(body);
  validateRawMaterialGroupDims(dims);
  return dims;
}

/** Full size payload (create / add-size / check-size). */
export function parseRawMaterialDimsFromRequest(body: Record<string, unknown>): RawMaterialDims {
  const dims = parseDimsFromBody(body);
  validateRawMaterialDimsForV2(dims);
  return dims;
}

export async function checkMaterialGroup(dims: RawMaterialDims): Promise<GroupCheckResult> {
  validateRawMaterialGroupDims(dims);
  const groupKey = buildGroupKey(dims);
  const previewName = buildGroupParentItemName(dims);
  const itemRepo = AppDataSource.getRepository(Item);

  const parent = await itemRepo.findOne({
    where: { groupKey, isGroup: true },
  });

  if (!parent) {
    return { exists: false, parentId: null, groupKey, displayName: previewName, locked: null, defaults: null, sizes: [] };
  }

  const locked: GroupLockedSnapshot = {
    material_form: parent.material_form || dims.material_form,
    material_grade: parent.material_grade || dims.material_grade,
  };

  const sizes = await itemRepo.find({
    where: { parentItemId: parent.id, isGroup: false },
    order: { sizeLabel: "ASC", id: "ASC" },
    select: ["id", "itemId", "sizeLabel", "sizeKey"],
  });

  const sharedDescription = await resolveGroupDescriptionForDisplay(itemRepo, parent);

  const defaults: GroupParentDefaults = {
    perUnitPrice: Number(parent.perUnitPrice ?? parent.default_unit_price ?? 0) || 0,
    vendorId: parent.vendorId ?? null,
    vendorName: parent.vendorName ?? null,
    unit_of_measure: parent.unit_of_measure ?? null,
    minimum_stock_level: Number(parent.minimum_stock_level ?? 0) || 0,
    description: sharedDescription,
    revision: parent.revision ?? null,
  };

  const displayName = parent.itemName?.trim() || previewName;

  return {
    exists: true,
    parentId: parent.id,
    groupKey,
    displayName,
    locked,
    defaults,
    sizes: sizes.map((s) => ({
      id: s.id,
      itemId: s.itemId,
      sizeLabel: s.sizeLabel,
      sizeKey: s.sizeKey,
    })),
  };
}

export async function checkMaterialSize(dims: RawMaterialDims): Promise<{ exists: boolean; itemId: number | null }> {
  validateRawMaterialDimsForV2(dims);
  const sizeKey = buildSizeKey(dims);
  const itemRepo = AppDataSource.getRepository(Item);
  const existing = await itemRepo.findOne({ where: { sizeKey, isGroup: false } });
  return { exists: Boolean(existing), itemId: existing?.id ?? null };
}

function applyRawMaterialColumns(item: Item, dims: RawMaterialDims): void {
  item.inventory_category = RAW_MATERIAL_CATEGORY;
  item.material_form = dims.material_form;
  item.material_grade = dims.material_grade;
  item.grade = dims.material_grade;
  item.outer_diameter = dims.outer_diameter != null ? Number(String(dims.outer_diameter).replace(",", ".")) : null;
  item.inner_diameter = dims.inner_diameter != null ? Number(String(dims.inner_diameter).replace(",", ".")) : null;
  item.stock_length = dims.stock_length != null ? Number(String(dims.stock_length).replace(",", ".")) : null;
  if (dims.section_profile != null && String(dims.section_profile).trim() !== "") {
    const p = String(dims.section_profile).replace(",", ".");
    const n = Number(p);
    item.section_profile = Number.isFinite(n) && n > 0 ? n : null;
  } else {
    item.section_profile = null;
  }
  item.thickness = dims.thickness != null ? String(dims.thickness).replace(",", ".") : null;
  item.width = dims.width != null ? String(dims.width).replace(",", ".") : null;
  item.length = dims.length != null ? String(dims.length).replace(",", ".") : null;
  item.height = dims.height != null ? String(dims.height).replace(",", ".") : null;
}

async function createSizeRow(
  manager: EntityManager,
  parent: Item,
  dims: RawMaterialDims,
  input: CreateRawMaterialV2Input
): Promise<Item> {
  const itemRepo = manager.getRepository(Item);
  const inventoryRepo = manager.getRepository(ItemInventory);

  const sizeKey = buildSizeKey(dims);
  const dup = await itemRepo.findOne({ where: { sizeKey, isGroup: false } });
  if (dup) {
    const err = new Error("This size already exists for the group");
    (err as any).statusCode = 409;
    (err as any).code = "SIZE_EXISTS";
    (err as any).itemId = dup.id;
    throw err;
  }

  const sizeLabel = buildSizeLabel(dims);
  const onHand = Math.max(0, Math.round(Number(input.onHand ?? 0) || 0));
  const sizeItemName = parent.itemName?.trim() || buildGroupParentItemName(dims);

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
    inventory_category: RAW_MATERIAL_CATEGORY,
  } as Item);
  applyRawMaterialColumns(sizeItem, dims);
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

async function createParentRow(manager: EntityManager, dims: RawMaterialDims, input: CreateRawMaterialV2Input): Promise<Item> {
  const itemRepo = manager.getRepository(Item);
  const groupKey = buildGroupKey(dims);
  const existing = await itemRepo.findOne({ where: { groupKey, isGroup: true } });
  if (existing) {
    const err = new Error("Group already exists");
    (err as any).statusCode = 409;
    (err as any).code = "GROUP_EXISTS";
    (err as any).parentId = existing.id;
    throw err;
  }

  const parentItemName = buildGroupParentItemName(dims);
  const itemId = await allocateNextItemId({ manager });
  const parent = itemRepo.create({
    itemId,
    itemName: parentItemName,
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
    inventory_category: RAW_MATERIAL_CATEGORY,
  } as Item);
  applyRawMaterialColumns(parent, dims);
  applyCatalogMediaFromInput(parent, input);
  clearAllSizeDimensionsOnItem(parent);
  await itemRepo.save(parent);
  return parent;
}

/** Group parent rows must not carry size-level dimensions. */
function clearAllSizeDimensionsOnItem(item: Item): void {
  item.outer_diameter = null;
  item.inner_diameter = null;
  item.stock_length = null;
  item.section_profile = null;
  item.thickness = null;
  item.width = null;
  item.length = null;
  item.height = null;
}

export async function createRawMaterialGroupWithFirstSize(
  body: Record<string, unknown>
): Promise<{ parent: Item; size: Item }> {
  const dims = parseDimsFromBody(body);
  validateRawMaterialDimsForV2(dims);
  const input = buildCreateInputFromBody(body);

  return AppDataSource.manager.transaction(async (manager) => {
    let parent: Item;
    try {
      parent = await createParentRow(manager, dims, input);
    } catch (e: any) {
      if (e?.code === "GROUP_EXISTS" && e.parentId) {
        throw e;
      }
      throw e;
    }
    const size = await createSizeRow(manager, parent, dims, input);
    return { parent, size };
  });
}

export async function addRawMaterialSizeToGroup(
  parentId: number,
  body: Record<string, unknown>
): Promise<{ parent: Item; size: Item }> {
  const dims = parseDimsFromBody(body);
  validateRawMaterialDimsForV2(dims);
  const input = buildCreateInputFromBody(body);

  return AppDataSource.manager.transaction(async (manager) => {
    const itemRepo = manager.getRepository(Item);
    const parent = await itemRepo.findOne({ where: { id: parentId, isGroup: true } });
    if (!parent) {
      const err = new Error("Group parent not found");
      (err as any).statusCode = 404;
      throw err;
    }
    if (!parentMatchesDims(parent, dims)) {
      const err = new Error("Dimensions do not match this material group");
      (err as any).statusCode = 400;
      throw err;
    }
    const nextMin = Number(input.minimum_stock_level ?? 0) || 0;
    let parentDirty = false;
    if (nextMin !== Number(parent.minimum_stock_level ?? 0)) {
      parent.minimum_stock_level = nextMin;
      parentDirty = true;
    }
    if (input.revision != null && input.revision !== (parent.revision ?? null)) {
      parent.revision = input.revision;
      parentDirty = true;
    }
    const nextDescription = pickGroupSizeDescription(input.description, parent.description);
    if (shouldUpdateParentDescription(parent, nextDescription)) {
      parent.description = nextDescription;
      parentDirty = true;
    }
    if (input.itemImage?.trim() && !parent.itemImage?.trim()) {
      parent.itemImage = input.itemImage.trim();
      parentDirty = true;
    }
    if (input.attachments?.length && (!parent.attachments || !parent.attachments.length)) {
      parent.attachments = input.attachments;
      parentDirty = true;
    }
    if (parentDirty) {
      await itemRepo.save(parent);
    }
    const size = await createSizeRow(manager, parent, dims, input);
    return { parent, size };
  });
}

export async function listGroupSizes(parentId: number): Promise<Item[]> {
  const itemRepo = AppDataSource.getRepository(Item);
  const parent = await itemRepo.findOne({ where: { id: parentId, isGroup: true } });
  if (!parent) return [];
  return itemRepo.find({
    where: { parentItemId: parentId, isGroup: false },
    order: { sizeLabel: "ASC", id: "ASC" },
  });
}

export type MaterialGroupParentOption = {
  parentId: number;
  displayName: string;
  material_form: string;
  material_grade: string;
  outer_diameter: number | null;
  inner_diameter: number | null;
  section_profile: number | null;
  thickness: string | null;
};

/** Distinct grades on v2 raw-material group parents for a material form. */
export async function searchMaterialGrades(materialForm: string, q?: string): Promise<string[]> {
  const itemRepo = AppDataSource.getRepository(Item);
  const qb = itemRepo
    .createQueryBuilder("item")
    .select("DISTINCT item.material_grade", "grade")
    .where("item.is_group = :ig", { ig: true })
    .andWhere("item.material_form = :form", { form: materialForm })
    .andWhere("item.material_grade IS NOT NULL")
    .andWhere("TRIM(item.material_grade) != ''");
  if (q?.trim()) {
    qb.andWhere("LOWER(item.material_grade) LIKE :q", { q: `%${q.trim().toLowerCase()}%` });
  }
  qb.orderBy("item.material_grade", "ASC").limit(40);
  const rows = await qb.getRawMany<{ grade: string }>();
  return rows.map((r) => String(r.grade || "").trim()).filter(Boolean);
}

export type MaterialGroupParentSearchHit = MaterialGroupParentOption & {
  sizeCount: number;
  itemImage: string | null;
};

/** Search v2 raw-material group parents by form + free text (grade, name, locked dims). */
export async function searchMaterialGroupParents(
  materialForm: string,
  q?: string
): Promise<MaterialGroupParentSearchHit[]> {
  const form = String(materialForm || "").trim();
  if (!form) return [];
  const itemRepo = AppDataSource.getRepository(Item);
  let parents = await itemRepo
    .createQueryBuilder("item")
    .where("item.is_group = :ig", { ig: true })
    .andWhere("item.material_form = :form", { form })
    .orderBy("item.itemName", "ASC")
    .addOrderBy("item.outer_diameter", "ASC")
    .addOrderBy("item.inner_diameter", "ASC")
    .addOrderBy("item.id", "ASC")
    .limit(200)
    .getMany();

  const term = String(q || "").trim();
  if (term) {
    const tokens = term
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/[×xø]/g, "").trim())
      .filter(Boolean);
    parents = parents.filter((p) => {
      let lockedSummary = "";
      try {
        const parsed = parseRawMaterialForm(p.material_form);
        if (parsed) {
          lockedSummary = buildGroupLockedDimSummary({
            material_form: parsed,
            material_grade: p.material_grade || "",
            outer_diameter: p.outer_diameter,
            inner_diameter: p.inner_diameter,
            section_profile: p.section_profile,
            thickness: p.thickness,
          });
        }
      } catch {
        lockedSummary = "";
      }
      const hay = [
        p.itemName,
        p.material_grade,
        p.material_form,
        lockedSummary,
        p.outer_diameter,
        p.inner_diameter,
        p.section_profile,
        p.thickness,
      ]
        .join(" ")
        .toLowerCase()
        .replace(/[×xø]/g, " ");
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

  return parents.slice(0, 40).map((p) => {
    const parsed = parseRawMaterialForm(p.material_form);
    const displayName =
      p.itemName?.trim() ||
      (parsed
        ? buildGroupParentItemName({
            material_form: parsed,
            material_grade: p.material_grade || "UNKNOWN",
          })
        : "");
    return {
      parentId: p.id,
      displayName,
      material_form: p.material_form || form,
      material_grade: p.material_grade || "",
      outer_diameter: p.outer_diameter != null ? Number(p.outer_diameter) : null,
      inner_diameter: p.inner_diameter != null ? Number(p.inner_diameter) : null,
      section_profile: p.section_profile != null ? Number(p.section_profile) : null,
      thickness: p.thickness != null ? String(p.thickness) : null,
      sizeCount: countMap.get(p.id) ?? 0,
      itemImage: p.itemImage?.trim() ? p.itemImage : null,
    };
  });
}

export type StandaloneV2CatalogHit = {
  id: number;
  itemId: string;
  itemName: string;
  itemSubtitle: string | null;
  onHand: number;
  available: number;
  itemImage: string | null;
};

/** Consumables, assemblies, and other non-group v2 catalog rows (stock on the row itself). */
export async function searchStandaloneV2CatalogItems(
  inventoryCategory: string,
  q?: string
): Promise<StandaloneV2CatalogHit[]> {
  const cat = String(inventoryCategory || "").trim();
  if (!cat) return [];
  const itemRepo = AppDataSource.getRepository(Item);
  let qb = itemRepo
    .createQueryBuilder("item")
    .where("item.inventory_category = :cat", { cat })
    .andWhere("item.parent_item_id IS NULL")
    .andWhere("COALESCE(item.is_group, 0) = 0")
    .andWhere("(item.status IS NULL OR item.status IN (:...statuses))", {
      statuses: ["Active", "Draft"],
    });

  const term = String(q || "").trim();
  if (term) {
    const like = `%${term.toLowerCase()}%`;
    qb = qb.andWhere(
      new Brackets((sub) => {
        sub
          .where("LOWER(item.itemName) LIKE :like", { like })
          .orWhere("LOWER(item.itemId) LIKE :like", { like })
          .orWhere("LOWER(COALESCE(item.itemSubtitle, '')) LIKE :like", { like })
          .orWhere("LOWER(COALESCE(item.description, '')) LIKE :like", { like });
      })
    );
  }

  const items = await qb.orderBy("item.itemName", "ASC").addOrderBy("item.id", "ASC").take(40).getMany();
  if (!items.length) return [];

  const invRepo = AppDataSource.getRepository(ItemInventory);
  const invRows = await invRepo.find({
    where: { itemId: In(items.map((i) => i.id)), locationId: IsNull() },
  });
  const invByItem = new Map(invRows.map((inv) => [inv.itemId, inv]));

  return items.map((item) => {
    const inv = invByItem.get(item.id);
    return {
      id: item.id,
      itemId: item.itemId,
      itemName: item.itemName || "",
      itemSubtitle: item.itemSubtitle ?? null,
      onHand: Number(inv?.quantityOnHand ?? 0),
      available: Number(inv?.quantityAvailable ?? 0),
      itemImage: item.itemImage?.trim() ? item.itemImage : null,
    };
  });
}

export type RawMaterialGradeHubParent = {
  parentId: number;
  material_form: string;
  itemId: string;
  itemName: string;
  outer_diameter: number | null;
  inner_diameter: number | null;
  section_profile: number | null;
  thickness: string | null;
  itemImage: string | null;
};

/** All v2 raw-material group parents for one material grade (Inventory 2 grade hub). */
export async function listRawMaterialParentsByGrade(
  materialGrade: string
): Promise<RawMaterialGradeHubParent[]> {
  const grade = normGrade(String(materialGrade || ""));
  if (!grade) return [];
  const itemRepo = AppDataSource.getRepository(Item);
  const parents = await itemRepo
    .createQueryBuilder("item")
    .where("item.is_group = :ig", { ig: true })
    .andWhere("item.inventory_category = :cat", { cat: RAW_MATERIAL_CATEGORY })
    .andWhere("item.parent_item_id IS NULL")
    .andWhere("LOWER(TRIM(item.material_grade)) = LOWER(:grade)", { grade })
    .orderBy("item.material_form", "ASC")
    .addOrderBy("item.id", "ASC")
    .getMany();

  return parents.map((p) => ({
    parentId: p.id,
    material_form: String(p.material_form || "").trim(),
    itemId: p.itemId,
    itemName: p.itemName || "",
    outer_diameter: p.outer_diameter != null ? Number(p.outer_diameter) : null,
    inner_diameter: p.inner_diameter != null ? Number(p.inner_diameter) : null,
    section_profile: p.section_profile != null ? Number(p.section_profile) : null,
    thickness: p.thickness != null ? String(p.thickness) : null,
    itemImage: p.itemImage != null && String(p.itemImage).trim() !== "" ? String(p.itemImage) : null,
  }));
}

export async function listMaterialGroupParents(
  materialForm: string,
  materialGrade: string
): Promise<MaterialGroupParentOption[]> {
  const grade = materialGrade.trim();
  if (!grade) return [];
  const itemRepo = AppDataSource.getRepository(Item);
  const parents = await itemRepo
    .createQueryBuilder("item")
    .where("item.is_group = :ig", { ig: true })
    .andWhere("item.material_form = :form", { form: materialForm })
    .andWhere("LOWER(item.material_grade) = LOWER(:grade)", { grade })
    .orderBy("item.outer_diameter", "ASC")
    .addOrderBy("item.inner_diameter", "ASC")
    .addOrderBy("item.id", "ASC")
    .getMany();

  return parents.map((p) => ({
    parentId: p.id,
    displayName: p.itemName || "",
    material_form: p.material_form || materialForm,
    material_grade: p.material_grade || grade,
    outer_diameter: p.outer_diameter != null ? Number(p.outer_diameter) : null,
    inner_diameter: p.inner_diameter != null ? Number(p.inner_diameter) : null,
    section_profile: p.section_profile != null ? Number(p.section_profile) : null,
    thickness: p.thickness != null ? String(p.thickness) : null,
  }));
}

export async function listGroupSizesWithInventory(parentId: number): Promise<
  Array<{
    id: number;
    itemId: string;
    sizeLabel: string | null;
    onHand: number;
    available: number;
  }>
> {
  const sizes = await listGroupSizes(parentId);
  if (!sizes.length) return [];
  const invRepo = AppDataSource.getRepository(ItemInventory);
  const invRows = await invRepo.find({ where: { itemId: In(sizes.map((s) => s.id)) } });
  const invByItem = new Map<number, ItemInventory>();
  for (const inv of invRows) {
    const existing = invByItem.get(inv.itemId);
    if (!existing) {
      invByItem.set(inv.itemId, inv);
      continue;
    }
    if (inv.locationId == null && existing.locationId != null) {
      invByItem.set(inv.itemId, inv);
    }
  }
  return sizes.map((s) => {
    const inv = invByItem.get(s.id);
    return {
      id: s.id,
      itemId: s.itemId,
      sizeLabel: s.sizeLabel,
      onHand: Number(inv?.quantityOnHand ?? 0),
      available: Number(inv?.quantityAvailable ?? 0),
    };
  });
}

export async function getGroupContextForItem(itemId: number): Promise<{
  parent: Item | null;
  sizes: Item[];
  isGroupParent: boolean;
}> {
  const itemRepo = AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { id: itemId } });
  if (!item) {
    return { parent: null, sizes: [], isGroupParent: false };
  }
  if (item.isGroup) {
    const sizes = await listGroupSizes(item.id);
    return { parent: item, sizes, isGroupParent: true };
  }
  if (item.parentItemId) {
    const parent = await itemRepo.findOne({ where: { id: item.parentItemId } });
    const sizes = parent ? await listGroupSizes(parent.id) : [];
    return { parent, sizes, isGroupParent: false };
  }
  return { parent: null, sizes: [], isGroupParent: false };
}

function assertSizeIdentityUnchanged(
  body: Record<string, unknown>,
  parent: Item
): void {
  if (body.material_form != null && String(body.material_form).trim() !== String(parent.material_form || "").trim()) {
    const err = new Error("Material form cannot be changed on a size row");
    (err as any).statusCode = 400;
    throw err;
  }
  if (body.material_grade != null) {
    const g = normGrade(String(body.material_grade));
    const pg = normGrade(parent.material_grade || "");
    if (g !== pg) {
      const err = new Error("Material grade cannot be changed on a size row");
      (err as any).statusCode = 400;
      throw err;
    }
  }
}

export async function updateRawMaterialSizeDimensions(
  sizeId: number,
  body: Record<string, unknown>
): Promise<Item> {
  const itemRepo = AppDataSource.getRepository(Item);
  const size = await itemRepo.findOne({ where: { id: sizeId, isGroup: false } });
  if (!size || !size.parentItemId) {
    const err = new Error("Size row not found");
    (err as any).statusCode = 404;
    throw err;
  }
  const parent = await itemRepo.findOne({ where: { id: size.parentItemId, isGroup: true } });
  if (!parent) {
    const err = new Error("Group parent not found");
    (err as any).statusCode = 404;
    throw err;
  }
  assertSizeIdentityUnchanged(body, parent);
  const mergedBody = {
    ...body,
    material_form: parent.material_form,
    material_grade: parent.material_grade,
  };
  const dims = parseDimsFromBody(mergedBody);
  validateRawMaterialDimsForV2(dims);
  if (!materialGroupMatches(parent, dims)) {
    const err = new Error("Dimensions do not match this material group");
    (err as any).statusCode = 400;
    throw err;
  }

  const sizeKey = buildSizeKey(dims);
  const dup = await itemRepo.findOne({ where: { sizeKey, isGroup: false } });
  if (dup && dup.id !== size.id) {
    const err = new Error("Another size with these dimensions already exists for this group");
    (err as any).statusCode = 409;
    (err as any).code = "SIZE_EXISTS";
    (err as any).itemId = dup.id;
    (err as any).parentId = parent.id;
    throw err;
  }

  const sizeLabel = buildSizeLabel(dims);
  applyRawMaterialColumns(size, dims);
  size.sizeKey = sizeKey;
  size.sizeLabel = sizeLabel;
  size.groupKey = parent.groupKey;
  await itemRepo.save(size);
  return size;
}
