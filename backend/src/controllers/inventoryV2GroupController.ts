import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { isInventoryV2GroupsEnabled } from "../config/inventoryV2GroupsFlags";
import { InventoryV2GroupKeyError } from "../utils/inventoryV2GroupKeys";
import {
  addRawMaterialSizeToGroup,
  checkMaterialGroup,
  checkMaterialSize,
  createRawMaterialGroupWithFirstSize,
  listGroupSizes,
  listGroupSizesWithInventory,
  listMaterialGroupParents,
  listRawMaterialParentsByGrade,
  searchMaterialGroupParents,
  searchMaterialGrades,
  searchStandaloneV2CatalogItems,
  parseRawMaterialDimsFromRequest,
  parseRawMaterialGroupDimsFromRequest,
  getGroupContextForItem,
  updateRawMaterialSizeDimensions,
} from "../services/inventoryV2GroupService";
import {
  deleteV2GroupParent,
  deleteV2GroupSize,
  getV2GroupSizeDeletable,
} from "../services/inventoryV2GroupDeleteService";
import {
  addToolingSizeToGroup,
  checkToolingGroup,
  checkToolingSize,
  createToolingGroupWithFirstSize,
  isToolingGroupRequest,
  parseToolingDimsFromRequest,
  parseToolingGroupDimsFromRequest,
  searchToolingGroupParents,
} from "../services/inventoryV2ToolingGroupService";
import { parseRawMaterialForm } from "../constants/inventoryCategories";
import {
  notifyInventoryV2GroupCreatedWithFirstSize,
  notifyInventoryV2VariationAdded,
} from "../services/inventoryV2NotificationService";

function requestActorId(req: Request): number | undefined {
  const raw = (req as any).userId ?? (req as any).user?.id;
  if (raw == null || raw === "") return undefined;
  const id = Number(raw);
  return Number.isFinite(id) ? id : undefined;
}

function requireV2Groups(_req: Request, res: Response): boolean {
  if (!isInventoryV2GroupsEnabled()) {
    res.status(404).json({ ok: false, message: "Inventory v2 groups are not enabled" });
    return false;
  }
  return true;
}

function handleKeyError(res: Response, err: unknown) {
  if (err instanceof InventoryV2GroupKeyError) {
    return res.status(err.status).json({ ok: false, message: err.message });
  }
  return null;
}

export async function handleCheckMaterialGroup(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const q = req.query as Record<string, unknown>;
    if (isToolingGroupRequest(q)) {
      const dims = parseToolingGroupDimsFromRequest(q);
      const result = await checkToolingGroup(dims);
      return res.json({ ok: true, ...result });
    }
    const dims = parseRawMaterialGroupDimsFromRequest(q);
    const result = await checkMaterialGroup(dims);
    return res.json({ ok: true, ...result });
  } catch (err) {
    const handled = handleKeyError(res, err);
    if (handled) return handled;
    console.error("checkMaterialGroup:", err);
    return res.status(500).json({ ok: false, message: "Failed to check material group" });
  }
}

export async function handleCheckMaterialSize(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const q = req.query as Record<string, unknown>;
    if (isToolingGroupRequest(q)) {
      const dims = parseToolingDimsFromRequest(q);
      const result = await checkToolingSize(dims);
      return res.json({ ok: true, ...result });
    }
    const dims = parseRawMaterialDimsFromRequest(q);
    const result = await checkMaterialSize(dims);
    return res.json({ ok: true, ...result });
  } catch (err) {
    const handled = handleKeyError(res, err);
    if (handled) return handled;
    console.error("checkMaterialSize:", err);
    return res.status(500).json({ ok: false, message: "Failed to check material size" });
  }
}

export async function handleCreateRawMaterialGroup(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const body = req.body as Record<string, unknown>;
    const { parent, size } = isToolingGroupRequest(body)
      ? await createToolingGroupWithFirstSize(body)
      : await createRawMaterialGroupWithFirstSize(body);
    await notifyInventoryV2GroupCreatedWithFirstSize(parent, size, requestActorId(req));
    return res.status(201).json({
      ok: true,
      parent: { id: parent.id, itemId: parent.itemId, itemName: parent.itemName, groupKey: parent.groupKey },
      size: {
        id: size.id,
        itemId: size.itemId,
        itemName: size.itemName,
        sizeLabel: size.sizeLabel,
        sizeKey: size.sizeKey,
        parentItemId: size.parentItemId,
      },
    });
  } catch (err: any) {
    const handled = handleKeyError(res, err);
    if (handled) return handled;
    if (err?.code === "GROUP_EXISTS") {
      return res.status(409).json({
        ok: false,
        code: "GROUP_EXISTS",
        message: "Material group already exists",
        parentId: err.parentId,
      });
    }
    if (err?.code === "SIZE_EXISTS") {
      return res.status(409).json({
        ok: false,
        code: "SIZE_EXISTS",
        message: err.message,
        itemId: err.itemId,
      });
    }
    if (err?.statusCode === 409) {
      return res.status(409).json({ ok: false, message: err.message });
    }
    console.error("createRawMaterialGroup:", err);
    return res.status(500).json({ ok: false, message: "Failed to create material group" });
  }
}

export async function handleAddRawMaterialSize(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const parentId = Number(req.params.parentId);
    if (Number.isNaN(parentId)) {
      return res.status(400).json({ ok: false, message: "Invalid parent id" });
    }
    const body = req.body as Record<string, unknown>;
    const itemRepo = AppDataSource.getRepository(Item);
    const parentRow = await itemRepo.findOne({ where: { id: parentId, isGroup: true } });
    const useTooling =
      isToolingGroupRequest(body) ||
      (parentRow?.inventory_category === "Tooling" && parentRow.groupKey?.startsWith("TL|"));
    const { parent, size } = useTooling
      ? await addToolingSizeToGroup(parentId, body)
      : await addRawMaterialSizeToGroup(parentId, body);
    await notifyInventoryV2VariationAdded(parent, size, requestActorId(req));
    return res.status(201).json({
      ok: true,
      parent: { id: parent.id, itemId: parent.itemId, itemName: parent.itemName },
      size: {
        id: size.id,
        itemId: size.itemId,
        itemName: size.itemName,
        sizeLabel: size.sizeLabel,
        sizeKey: size.sizeKey,
        parentItemId: size.parentItemId,
      },
    });
  } catch (err: any) {
    const handled = handleKeyError(res, err);
    if (handled) return handled;
    if (err?.statusCode === 404) {
      return res.status(404).json({ ok: false, message: err.message });
    }
    if (err?.code === "SIZE_EXISTS" || err?.code === "LENGTH_EXISTS") {
      return res.status(409).json({
        ok: false,
        code: err.code,
        message: err.message,
        itemId: err.itemId,
      });
    }
    if (err?.statusCode === 400) {
      return res.status(400).json({ ok: false, message: err.message });
    }
    console.error("addRawMaterialSize:", err);
    return res.status(500).json({ ok: false, message: "Failed to add size" });
  }
}

export async function handleListGroupSizes(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const parentId = Number(req.params.parentId);
    if (Number.isNaN(parentId)) {
      return res.status(400).json({ ok: false, message: "Invalid parent id" });
    }
    if (String(req.query.includeInventory || "") === "1") {
      const withInv = await listGroupSizesWithInventory(parentId);
      return res.json({ ok: true, sizes: withInv });
    }
    const sizes = await listGroupSizes(parentId);
    return res.json({
      ok: true,
      sizes: sizes.map((s) => ({
        id: s.id,
        itemId: s.itemId,
        itemName: s.itemName,
        sizeLabel: s.sizeLabel,
        sizeKey: s.sizeKey,
        status: s.status,
        outer_diameter: s.outer_diameter != null ? Number(s.outer_diameter) : null,
        stock_length: s.stock_length != null ? Number(s.stock_length) : null,
        material_form: s.material_form,
      })),
    });
  } catch (err) {
    console.error("listGroupSizes:", err);
    return res.status(500).json({ ok: false, message: "Failed to list sizes" });
  }
}

export async function handleSearchMaterialGrades(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const form = parseRawMaterialForm(req.query.material_form);
    if (!form) {
      return res.status(400).json({ ok: false, message: "material_form is required" });
    }
    const q = String(req.query.q || "");
    const grades = await searchMaterialGrades(form, q);
    return res.json({ ok: true, grades });
  } catch (err) {
    console.error("searchMaterialGrades:", err);
    return res.status(500).json({ ok: false, message: "Failed to search grades" });
  }
}

export async function handleSearchToolingGroupParents(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const q = String(req.query.q || "");
    const parents = await searchToolingGroupParents(q);
    return res.json({ ok: true, parents });
  } catch (err) {
    console.error("searchToolingGroupParents:", err);
    return res.status(500).json({ ok: false, message: "Failed to search tooling groups" });
  }
}

export async function handleSearchStandaloneV2Catalog(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const category = String(req.query.inventory_category || req.query.category || "").trim();
    if (!category) {
      return res.status(400).json({ ok: false, message: "inventory_category is required" });
    }
    const q = String(req.query.q || "");
    const items = await searchStandaloneV2CatalogItems(category, q);
    return res.json({ ok: true, items });
  } catch (err) {
    console.error("searchStandaloneV2Catalog:", err);
    return res.status(500).json({ ok: false, message: "Failed to search catalog items" });
  }
}

export async function handleSearchMaterialGroupParents(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const form = parseRawMaterialForm(req.query.material_form);
    if (!form) {
      return res.status(400).json({ ok: false, message: "material_form is required" });
    }
    const q = String(req.query.q || "");
    const parents = await searchMaterialGroupParents(form, q);
    return res.json({ ok: true, parents });
  } catch (err) {
    console.error("searchMaterialGroupParents:", err);
    return res.status(500).json({ ok: false, message: "Failed to search material groups" });
  }
}

export async function handleListMaterialGroupParents(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const form = parseRawMaterialForm(req.query.material_form);
    if (!form) {
      return res.status(400).json({ ok: false, message: "material_form is required" });
    }
    const grade = String(req.query.material_grade || "").trim();
    if (!grade) {
      return res.status(400).json({ ok: false, message: "material_grade is required" });
    }
    const parents = await listMaterialGroupParents(form, grade);
    return res.json({ ok: true, parents });
  } catch (err) {
    console.error("listMaterialGroupParents:", err);
    return res.status(500).json({ ok: false, message: "Failed to list material groups" });
  }
}

export async function handleListRawMaterialParentsByGrade(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const grade = String(req.query.material_grade || req.query.grade || "").trim();
    if (!grade) {
      return res.status(400).json({ ok: false, message: "material_grade is required" });
    }
    const parents = await listRawMaterialParentsByGrade(grade);
    return res.json({ ok: true, parents });
  } catch (err) {
    console.error("listRawMaterialParentsByGrade:", err);
    return res.status(500).json({ ok: false, message: "Failed to list material grade groups" });
  }
}

export async function handleUpdateRawMaterialSizeDimensions(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const sizeId = Number(req.params.sizeId);
    if (Number.isNaN(sizeId)) {
      return res.status(400).json({ ok: false, message: "Invalid size id" });
    }
    const body = req.body as Record<string, unknown>;
    const size = await updateRawMaterialSizeDimensions(sizeId, body);
    return res.json({
      ok: true,
      size: {
        id: size.id,
        itemId: size.itemId,
        sizeLabel: size.sizeLabel,
        sizeKey: size.sizeKey,
        parentItemId: size.parentItemId,
      },
    });
  } catch (err: any) {
    const handled = handleKeyError(res, err);
    if (handled) return handled;
    if (err?.statusCode === 404) {
      return res.status(404).json({ ok: false, message: err.message });
    }
    if (err?.code === "SIZE_EXISTS" || err?.statusCode === 409) {
      return res.status(409).json({
        ok: false,
        code: err.code || "SIZE_EXISTS",
        message: err.message,
        itemId: err.itemId,
        parentId: err.parentId,
        inventoryV2Path: err.parentId ? `/inventory-v2/view/${err.parentId}` : undefined,
      });
    }
    if (err?.statusCode === 400) {
      return res.status(400).json({ ok: false, message: err.message });
    }
    console.error("updateRawMaterialSizeDimensions:", err);
    return res.status(500).json({ ok: false, message: "Failed to update size dimensions" });
  }
}

export async function handleDeleteV2GroupSize(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const sizeId = Number(req.params.sizeId);
    if (Number.isNaN(sizeId)) {
      return res.status(400).json({ ok: false, message: "Invalid size id" });
    }
    await deleteV2GroupSize(sizeId);
    return res.json({ ok: true, message: "Size removed" });
  } catch (err: any) {
    if (err?.statusCode === 404) {
      return res.status(404).json({ ok: false, message: err.message });
    }
    if (err?.statusCode === 409) {
      return res.status(409).json({
        ok: false,
        code: err.code || "ITEM_IN_USE",
        message: err.message,
        blockers: err.blockers,
      });
    }
    if (err?.statusCode === 400) {
      return res.status(400).json({ ok: false, message: err.message });
    }
    console.error("deleteV2GroupSize:", err);
    return res.status(500).json({ ok: false, message: "Failed to remove size" });
  }
}

export async function handleDeleteV2GroupParent(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const parentId = Number(req.params.parentId);
    if (Number.isNaN(parentId)) {
      return res.status(400).json({ ok: false, message: "Invalid parent id" });
    }
    await deleteV2GroupParent(parentId);
    return res.json({ ok: true, message: "Material group removed" });
  } catch (err: any) {
    if (err?.statusCode === 404) {
      return res.status(404).json({ ok: false, message: err.message });
    }
    if (err?.statusCode === 409) {
      return res.status(409).json({
        ok: false,
        code: err.code || "ITEM_IN_USE",
        message: err.message,
        blockers: err.blockers,
      });
    }
    if (err?.statusCode === 400) {
      return res.status(400).json({ ok: false, message: err.message });
    }
    console.error("deleteV2GroupParent:", err);
    return res.status(500).json({ ok: false, message: "Failed to remove group" });
  }
}

export async function handleGetV2GroupSizeDeletable(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const sizeId = Number(req.params.sizeId);
    if (Number.isNaN(sizeId)) {
      return res.status(400).json({ ok: false, message: "Invalid size id" });
    }
    const result = await getV2GroupSizeDeletable(sizeId);
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    if (err?.statusCode === 404) {
      return res.status(404).json({ ok: false, message: err.message });
    }
    console.error("getV2GroupSizeDeletable:", err);
    return res.status(500).json({ ok: false, message: "Failed to check size" });
  }
}

export async function handleGetItemGroupContext(req: Request, res: Response) {
  if (!requireV2Groups(req, res)) return;
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }
    const ctx = await getGroupContextForItem(itemId);
    return res.json({
      ok: true,
      isGroupParent: ctx.isGroupParent,
      parent: ctx.parent
        ? {
            id: ctx.parent.id,
            itemId: ctx.parent.itemId,
            itemName: ctx.parent.itemName,
            groupKey: ctx.parent.groupKey,
          }
        : null,
      sizes: ctx.sizes.map((s) => ({
        id: s.id,
        itemId: s.itemId,
        itemName: s.itemName,
        sizeLabel: s.sizeLabel,
        sizeKey: s.sizeKey,
      })),
    });
  } catch (err) {
    console.error("getItemGroupContext:", err);
    return res.status(500).json({ ok: false, message: "Failed to load group context" });
  }
}
