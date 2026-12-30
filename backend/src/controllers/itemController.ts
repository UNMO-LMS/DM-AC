import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { In, IsNull, Brackets, DeepPartial, EntityManager } from "typeorm";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { ItemTransaction } from "../entity/ItemTransaction";
import { ItemTag } from "../entity/ItemTag";
import { ItemLot } from "../entity/ItemLot";
import { ItemVendor } from "../entity/ItemVendor";
import { Vendor } from "../entity/Vendor";
import { BOM } from "../entity/BOM";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { QuotationItem } from "../entity/QuotationItem";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { SalesOrderItemAttachment } from "../entity/SalesOrderItemAttachment";
import { BOMExplosionService } from "../services/bomExplosionService";
import { buildItemManufacturingTravelerPdfData } from "../services/itemManufacturingTravelerService";
import { generateItemManufacturingTravelerPdf } from "../utils/itemManufacturingTravelerPdfGenerator";
import {
  addCadModel,
  CAD_ALLOWED_EXTENSIONS,
  ensureLegacyMigrated,
  getCadSummaryByItemIds,
  listCadModelsForItem,
  serializeCadModel,
} from "../services/cadModelService";
import { linkItemToMatchingCustomers, listCustomersForItem } from "../services/customerKeywordLinkService";
import * as fs from 'fs';
import * as path from "path";
import { getUploadsRoot, getUploadReadRoots, resolveUploadOnDisk, normalizeUploadUrlPath } from "../utils/uploadsPath";
import { allocateNextItemId, withCollisionRetry } from "../utils/sequenceGenerator";
import { sortBySearchRelevance } from "../utils/searchRelevance";
import {
  buildInventoryV2PurchaseItemLabel,
  buildInventoryV2PurchaseParentLabel,
  buildInventoryV2PurchaseSearchHaystack,
  searchTokensMatchHaystack,
} from "../utils/inventoryV2ItemSearchText";
import {
  andWhereExcludeGroupParents,
  andWhereLegacyCatalogList,
  GROUP_PARENT_NO_STOCK_MESSAGE,
  isInventoryGroupParent,
  legacyGroupFieldsInBody,
  LEGACY_GROUP_FIELDS_MESSAGE,
  sqlInventoryV2ListRow,
  sqlLegacyCatalogListRow,
  sqlLegacyItemsListRow,
  sqlItemsV2ListRow,
} from "../utils/itemGroupCatalog";
import {
  getGroupParentInventoryRollup,
  mergeRollupIntoInventory,
} from "../utils/groupParentInventoryRollup";
import { InventoryService } from "../services/InventoryService";
import {
  ASSEMBLIES_COMPONENT_CATEGORY,
  CONSUMABLES_HARDWARE_GROUPS,
  INVENTORY_CATEGORIES,
  RAW_MATERIAL_FORMS,
  isAssembliesComponent,
  isConsumablesHardware,
  isInventoryBuyType,
  isItemLike,
  isRawMaterialCategory,
  isToolingCategory,
  inventoryItemTypeConflict,
  MAKE_ITEM_TYPES,
  parseInventoryCategory,
  parseInventoryGroup,
  parseRawMaterialForm,
} from "../constants/inventoryCategories";
import {
  resolveMaterialDensity,
  validateRawMaterialCatalogFields,
} from "../utils/rawMaterialConsumption";

type ItemAction = "created" | "updated" | "deleted";

type InventoryOwnershipBreakdown = {
  freeIssueAvailable: number;
  freeIssueAllocated: number;
  warehouseAvailable: number;
  totalPieces: number;
};

async function getInventoryOwnershipBreakdown(itemIds: number[]): Promise<Map<number, InventoryOwnershipBreakdown>> {
  const result = new Map<number, InventoryOwnershipBreakdown>();
  if (itemIds.length === 0) return result;

  const empty = (): InventoryOwnershipBreakdown => ({
    freeIssueAvailable: 0,
    freeIssueAllocated: 0,
    warehouseAvailable: 0,
    totalPieces: 0,
  });
  itemIds.forEach((id) => result.set(id, empty()));

  const freeIssueRows = await AppDataSource.getRepository(GoodsReceiptItem)
    .createQueryBuilder("gri")
    .innerJoin("gri.goodsReceipt", "gr")
    .leftJoin(PurchaseOrder, "po", "po.id = gr.po_id")
    .select("gri.item_id", "itemId")
    .addSelect("COALESCE(SUM(gri.remaining_qty), 0)", "quantity")
    .where("gri.item_id IN (:...itemIds)", { itemIds })
    .andWhere(`(
      gri.ownership_source = 'customer_free_issue'
      OR (
        gr.grn_number LIKE 'GRN-FREE-%'
        AND COALESCE(gri.ownership_source, '') != 'blank_po_replacement'
        AND (po.id IS NULL OR po.vendor_id IS NOT NULL OR po.customer_id IS NULL)
      )
    )`)
    .groupBy("gri.item_id")
    .getRawMany();
  for (const row of freeIssueRows) {
    const breakdown = result.get(Number(row.itemId));
    if (breakdown) breakdown.freeIssueAvailable = Number(row.quantity || 0);
  }

  const allocationRows = await AppDataSource.getRepository(JobMaterialAllocation)
    .createQueryBuilder("allocation")
    .innerJoin(GoodsReceiptItem, "gri", "gri.id = allocation.grn_item_id")
    .innerJoin("gri.goodsReceipt", "gr", "gr.id = gri.goods_receipt_id")
    .leftJoin(PurchaseOrder, "po", "po.id = gr.po_id")
    .select("allocation.item_id", "itemId")
    .addSelect("COALESCE(SUM(allocation.quantity_allocated), 0)", "quantity")
    .where("allocation.item_id IN (:...itemIds)", { itemIds })
    .andWhere("allocation.quantity_allocated > 0")
    .andWhere(`(
      gri.ownership_source = 'customer_free_issue'
      OR (
        gr.grn_number LIKE 'GRN-FREE-%'
        AND COALESCE(gri.ownership_source, '') != 'blank_po_replacement'
        AND (po.id IS NULL OR po.vendor_id IS NOT NULL OR po.customer_id IS NULL)
      )
    )`)
    .groupBy("allocation.item_id")
    .getRawMany();
  for (const row of allocationRows) {
    const breakdown = result.get(Number(row.itemId));
    if (breakdown) breakdown.freeIssueAllocated = Number(row.quantity || 0);
  }

  const inventories = await AppDataSource.getRepository(ItemInventory).find({
    where: { itemId: In(itemIds), locationId: IsNull() },
  });
  for (const inventory of inventories) {
    const breakdown = result.get(inventory.itemId);
    if (!breakdown) continue;
    breakdown.warehouseAvailable = Math.max(
      0,
      Number(inventory.quantityOnHand || 0) - breakdown.freeIssueAvailable - breakdown.freeIssueAllocated
    );
    breakdown.totalPieces =
      breakdown.warehouseAvailable +
      breakdown.freeIssueAvailable +
      breakdown.freeIssueAllocated;
  }
  return result;
}

async function getFreeIssueGrnDetails(itemId: number) {
  const rows = await AppDataSource.getRepository(GoodsReceiptItem).find({
    where: { itemId },
    relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
    order: { id: "DESC" },
  });
  return rows
    .filter((row) => {
      const grn = row.goodsReceipt;
      const po = grn?.purchaseOrder;
      const isBlankPo =
        row.ownershipSource === "blank_po_replacement" || Boolean(po?.customerId && !po.vendorId);
      if (isBlankPo) return false;
      return row.ownershipSource === "customer_free_issue" ||
        String(grn?.grnNumber || "").startsWith("GRN-FREE-");
    })
    .map((row) => ({
      id: row.id,
      grnNumber: row.goodsReceipt?.grnNumber || `GRN #${row.goodsReceiptId}`,
      ownershipSource: row.ownershipSource || "customer_free_issue",
      receivedQty: Number(row.acceptedQty || row.receivedQty || 0),
      remainingQty: Number(row.remainingQty || 0),
      receivedDate: row.goodsReceipt?.receivedDate || null,
      jobId: row.goodsReceipt?.jobId || null,
      poId: row.goodsReceipt?.poId || null,
    }));
}

function isStepMulterFile(file: Express.Multer.File): boolean {
  return CAD_ALLOWED_EXTENSIONS.has(path.extname(file.originalname || "").toLowerCase());
}

function relocateMulterToCad(file: Express.Multer.File): Express.Multer.File {
  const cadDir = path.join(getUploadsRoot(), "items-cad");
  if (!fs.existsSync(cadDir)) fs.mkdirSync(cadDir, { recursive: true });
  const dest = path.join(cadDir, file.filename);
  if (path.resolve(file.path) !== path.resolve(dest)) {
    fs.renameSync(file.path, dest);
    file.path = dest;
    file.destination = cadDir;
  }
  return file;
}

async function routeStepFilesToCad(
  itemId: number,
  files: Express.Multer.File[],
  userId?: number,
  manager?: EntityManager
): Promise<Express.Multer.File[]> {
  const docs: Express.Multer.File[] = [];
  for (const f of files) {
    if (isStepMulterFile(f)) {
      await addCadModel(itemId, relocateMulterToCad(f), userId, undefined, manager);
    } else {
      docs.push(f);
    }
  }
  return docs;
}
async function broadcastItemNotification(
  item: any,
  action: ItemAction,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id", "fullName"] });
    if (!users.length) return;
    const actor = users.find((u) => u.id === actorId);
    const actorName = actor?.fullName || "Someone";
    const identifier = item.itemName || item.itemId || "Item";
    let message = "";
    switch (action) {
      case "created":
        message = `🔔 New item created by ${actorName}: ${identifier}`;
        break;
      case "updated":
        message = `🔔 Item updated by ${actorName}: ${identifier}`;
        break;
      case "deleted":
        message = `🔔 Item deleted by ${actorName}: ${identifier}`;
        break;
    }
    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "item",
        icon: "🔔",
        meta: { itemId: item.id, action },
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("Item notification error:", err);
  }
}

const getNextItemId = async (manager?: any) => {
  return allocateNextItemId({ manager });
};

/** Form posts send tags as a string, a JSON array string, or a real array. */
const parseTagNames = (raw: unknown): string[] => {
  if (raw == null) return [];
  if (Array.isArray(raw)) {
    return raw.flatMap((entry) => parseTagNames(entry));
  }
  const text = String(raw).trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return [...new Set(parsed.map((entry) => String(entry).trim()).filter(Boolean))];
      }
    } catch {
      /* single tag that happens to start with [ */
    }
  }
  if (text.includes(",")) {
    return [...new Set(text.split(",").map((entry) => entry.trim()).filter(Boolean))];
  }
  return [text];
};

const parseFormBool = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const text = String(value).trim().toLowerCase();
  return text === "true" || text === "1" || text === "yes";
};

const ITEM_TYPE_VALUES = ["Make Sell", "Buy Sell", "Buy Lot Tracked", "Make Only", "Buy Only"] as const;

const ITEM_TYPE_ALIASES: Record<string, (typeof ITEM_TYPE_VALUES)[number]> = {
  buy: "Buy Only",
  make: "Make Only",
  sell: "Make Sell",
  "buy/sell": "Buy Sell",
  "make/sell": "Make Sell",
  "make/buy": "Make Sell",
};

/** Keep item type inside the database enum, including the details-screen labels. */
const normalizeItemType = (raw: unknown): string | null => {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const exact = ITEM_TYPE_VALUES.find((value) => value === text);
  if (exact) return exact;
  return ITEM_TYPE_ALIASES[text.toLowerCase()] ?? null;
};

const parseAttachments = (value: any): string[] => {
  if (!value) return [];
  let list: any[] = [];
  if (Array.isArray(value)) {
    list = value;
  } else if (typeof value === "string") {
    const raw = value.trim();
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
      else if (parsed && typeof parsed === "object") list = [parsed];
      else list = [raw];
    } catch (_) {
      list = raw.split(",").map((entry) => entry.trim()).filter(Boolean);
    }
  } else if (typeof value === "object") {
    list = [value];
  }

  const result: string[] = [];
  for (const item of list) {
    if (!item) continue;
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (!trimmed) continue;
      if ((trimmed.startsWith("[") || trimmed.startsWith("{")) && trimmed.includes('"')) {
        try {
          const nested = JSON.parse(trimmed);
          if (Array.isArray(nested)) {
            result.push(...parseAttachments(nested));
            continue;
          }
        } catch (_) { }
      }
      result.push(trimmed);
    } else if (typeof item === "object") {
      const path = (item.path || item.filePath || item.url || item.fileName || item.name || "").toString().trim();
      if (path) result.push(path);
    }
  }
  return result;
};

/** Normalize and dedupe attachment paths (keeps first occurrence order). */
const dedupeAttachments = (paths: any[] | null | undefined): string[] => {
  if (!paths?.length) return [];
  const parsed = parseAttachments(paths);
  const seenKeys = new Set<string>();
  const seenBasenames = new Set<string>();
  const out: string[] = [];

  for (const raw of parsed) {
    if (!raw || typeof raw !== "string") continue;
    let p = raw.trim().replace(/\\/g, "/");
    if (!p) continue;

    if (!p.startsWith("http") && !p.startsWith("/")) {
      if (p.startsWith("uploads/")) {
        p = "/" + p;
      } else {
        p = "/uploads/items and inventory/" + p;
      }
    }

    const key = p.toLowerCase();
    const basename = p.split("/").pop()?.toLowerCase() || key;

    if (seenKeys.has(key) || (basename && seenBasenames.has(basename))) continue;

    seenKeys.add(key);
    if (basename) seenBasenames.add(basename);
    out.push(p);
  }
  return out;
};

/** Exact name check for manual quotation / sales order lines. */
export const checkItemNameExists = async (req: Request, res: Response) => {
  try {
    const name = String(req.query.name ?? req.query.q ?? "").trim();
    if (!name) {
      return res.json({ ok: true, exists: false, item: null });
    }
    const { findActiveItemByExactName } = await import("../services/manualLineCatalogService");
    const existing = await findActiveItemByExactName(name);
    return res.json({
      ok: true,
      exists: Boolean(existing),
      item: existing
        ? { id: existing.id, itemId: existing.itemId, itemName: existing.itemName }
        : null,
    });
  } catch (error) {
    console.error("Error checking item name:", error);
    return res.status(500).json({ ok: false, message: "Failed to check item name" });
  }
};

/** Quotation canvas search — sellable/quotable items only (not inventory/materials). */
export const searchQuotableItems = async (req: Request, res: Response) => {
  try {
    const searchTerm = String(req.query.q ?? req.query.search ?? "").trim();
    if (!searchTerm) {
      return res.json({ ok: true, items: [] });
    }

    const itemRepo = AppDataSource.getRepository(Item);
    const tagRepo = AppDataSource.getRepository(ItemTag);

    const forBlankSo = req.query.forBlankSo === "true";
    const forQuotation = req.query.forQuotation === "true";
    const forBomPick = req.query.forBomPick === "true";
    const forPurchaseOrder =
      req.query.forPurchaseOrder === "true" || req.query.forPurchase === "true";

    const inventoryCategoryFilter = req.query.inventoryCategory ?? req.query.inventory_category;
    const parsedBomCategory =
      inventoryCategoryFilter != null && String(inventoryCategoryFilter).trim() !== ""
        ? parseInventoryCategory(inventoryCategoryFilter)
        : null;
    const bomInventoryPick =
      Boolean(forBomPick || parsedBomCategory) && !forBlankSo && !forPurchaseOrder;

    let query = itemRepo.createQueryBuilder("item");
    if (forPurchaseOrder) {
      query = query.leftJoinAndSelect("item.parentItem", "parent");
    }

    if (forBlankSo) {
      // Blank SO strictly allows only Assemblies Component
      query = query.where("item.inventory_category = :assembliesCategory", {
        assembliesCategory: ASSEMBLIES_COMPONENT_CATEGORY,
      });
    } else if (bomInventoryPick && parsedBomCategory) {
      // BOM drawer: inventory items in the selected category (Tooling, Raw Material, etc.)
      query = query.where("item.inventory_category = :bomInventoryCategory", {
        bomInventoryCategory: parsedBomCategory,
      });
    } else if (forQuotation) {
      // Items catalog only (uncategorized Make/Buy items) + Assemblies Component (dual-listed).
      // Excludes Inventory categories (Raw Material, Tooling, Consumables, etc.).
      query = query.where(
        new Brackets((qb) => {
          qb.where(
            "(item.inventory_category IS NULL AND (item.item_type IN (:...quotableTypes) OR item.item_type IS NULL))",
            {
              quotableTypes: [
                ...MAKE_ITEM_TYPES,
                "Buy Only",
                "Buy Sell",
                "Buy Lot Tracked",
              ],
            }
          ).orWhere("item.inventory_category = :assembliesCategory", {
            assembliesCategory: ASSEMBLIES_COMPONENT_CATEGORY,
          });
        })
      );
    } else if (forPurchaseOrder) {
      query = query.where(
        new Brackets((qb) => {
          qb.where("item.item_type IN (:...buyTypes)", {
            buyTypes: ["Buy Only", "Buy Sell", "Buy Lot Tracked"],
          }).orWhere("item.inventory_category IS NOT NULL AND TRIM(item.inventory_category) != ''");
        })
      );
    } else {
      query = query.where("1=1");
    }

    const materialFormFilter = req.query.materialForm ?? req.query.material_form;
    if (materialFormFilter != null && String(materialFormFilter).trim() !== "") {
      query = query.andWhere("TRIM(item.material_form) = :bomMaterialForm", {
        bomMaterialForm: String(materialFormFilter).trim(),
      });
    }

    const lowerQ = searchTerm.toLowerCase();
    const searchParams = {
      lowerQ,
      startsWith: `${lowerQ}%`,
      wordStarts: `% ${lowerQ}%`,
      search: `%${searchTerm}%`,
    };

    let listQuery = andWhereExcludeGroupParents(query, "item")
      .andWhere("(item.status IS NULL OR item.status IN (:...quotableStatuses))", {
        quotableStatuses: ["Active", "Draft"],
      })
      .andWhere(
        new Brackets((qb) => {
          qb.where("item.itemName LIKE :search", { search: `%${searchTerm}%` })
            .orWhere("item.itemId LIKE :search", { search: `%${searchTerm}%` })
            .orWhere("item.itemSubtitle LIKE :search", { search: `%${searchTerm}%` })
            .orWhere("item.description LIKE :search", { search: `%${searchTerm}%` });
          const bomToolingPick =
            bomInventoryPick && parsedBomCategory && isToolingCategory(parsedBomCategory);
          if (forPurchaseOrder || bomToolingPick) {
            qb.orWhere("item.material_grade LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("item.material_form LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("item.sizeLabel LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("CAST(item.outer_diameter AS CHAR) LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("CAST(item.inner_diameter AS CHAR) LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("CAST(item.stock_length AS CHAR) LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("CAST(item.tooling_diameter AS CHAR) LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("CAST(item.tooling_length AS CHAR) LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("CAST(item.tooling_radius AS CHAR) LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("item.tool_id LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("item.tooling_subtype LIKE :search", { search: `%${searchTerm}%` });
          }
          if (forPurchaseOrder) {
            qb.orWhere("parent.itemName LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("parent.material_grade LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("parent.material_form LIKE :search", { search: `%${searchTerm}%` });
          }
        })
      )
      .setParameters(searchParams);

    // TypeORM mishandles CASE ORDER BY when parent join is present — relevance sort runs in memory for PO.
    if (!forPurchaseOrder) {
      listQuery = listQuery.addOrderBy(
        "CASE WHEN LOWER(item.itemName) = :lowerQ THEN 1 WHEN LOWER(item.itemName) LIKE :startsWith THEN 2 WHEN LOWER(item.itemName) LIKE :wordStarts THEN 3 WHEN LOWER(item.itemId) = :lowerQ THEN 4 WHEN LOWER(item.itemId) LIKE :startsWith THEN 5 WHEN LOWER(COALESCE(item.itemSubtitle, '')) LIKE :startsWith THEN 6 WHEN LOWER(item.itemName) LIKE :search THEN 7 ELSE 8 END",
        "ASC"
      );
    }
    const items = await listQuery
      .addOrderBy("item.id", "DESC")
      .take(forPurchaseOrder ? 150 : 50)
      .getMany();

    const purchaseFiltered = forPurchaseOrder
      ? items.filter((item) =>
          searchTokensMatchHaystack(
            buildInventoryV2PurchaseSearchHaystack(item, item.parentItem ?? null),
            searchTerm
          )
        )
      : items;

    const itemIds = purchaseFiltered.map((i) => i.id);
    const materialIds = new Set<number>();
    if (itemIds.length) {
      const materialTags = await tagRepo.find({
        where: { itemId: In(itemIds), tagName: "Material" },
      });
      materialTags.forEach((t) => materialIds.add(t.itemId));
    }

    const inventoryRepo = AppDataSource.getRepository(ItemInventory);
    const inventories = itemIds.length
      ? await inventoryRepo.find({ where: { itemId: In(itemIds) } })
      : [];
    const invByItemId = new Map(inventories.map((inv) => [inv.itemId, inv]));

    const quotable = purchaseFiltered
      // Legacy Material-tagged rows stay out of quotation/SO pickers (unchanged).
      // Assemblies Component is dual-listed and remains selectable even if tagged.
      .filter((i) => {
        if (forBlankSo) return isAssembliesComponent(i.inventory_category);
        if (bomInventoryPick) return true;
        return (
          !forQuotation ||
          !materialIds.has(i.id) ||
          isAssembliesComponent(i.inventory_category)
        );
      })
      .map((item) => {
        const inv = invByItemId.get(item.id);
        const parent = item.parentItem ?? null;
        const displayName = forPurchaseOrder
          ? buildInventoryV2PurchaseItemLabel(item, parent)
          : item.itemName;
        const displaySubtitle = forPurchaseOrder
          ? buildInventoryV2PurchaseParentLabel(item, parent)
          : item.itemSubtitle;
        return {
          id: item.id,
          itemId: item.itemId,
          itemName: displayName,
          itemTitle: displayName,
          itemSubtitle: displaySubtitle,
          description: item.description,
          itemImage: item.itemImage,
          attachments: item.attachments ?? null,
          item_type: item.item_type,
          inventory_category: item.inventory_category,
          revision: item.revision ?? null,
          unit_of_measure: item.unit_of_measure ?? "EA",
          lot_tracked: Boolean(item.lot_tracked),
          status: item.status ?? null,
          default_unit_price: item.default_unit_price ?? item.perUnitPrice,
          perUnitPrice: item.perUnitPrice,
          minimum_stock_level: item.minimum_stock_level ?? 0,
          inventory: {
            quantityOnHand: inv?.quantityOnHand ?? 0,
            quantityAvailable: inv?.quantityAvailable ?? 0,
          },
        };
      });

    const sortedQuotable = sortBySearchRelevance(quotable, searchTerm, (it) => [
      { text: it.itemName, weight: 1.0 },
      { text: it.itemId, weight: 0.9 },
      { text: it.itemSubtitle, weight: 0.85 },
      { text: it.description, weight: 0.5 },
    ]).slice(0, 50);

    res.json({ ok: true, items: sortedQuotable });
  } catch (err) {
    console.error("Error searching quotable items:", err);
    res.status(500).json({ ok: false, message: "Error searching items" });
  }
};

export const getAllItems = async (req: Request, res: Response) => {
  try {
    const itemRepo = AppDataSource.getRepository(Item);
    const tagRepo = AppDataSource.getRepository(ItemTag);
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);
    const itemVendorRepo = AppDataSource.getRepository(ItemVendor);

    const type = req.query.type as string;
    const searchTerm = req.query.search as string;
    let items;

    if (searchTerm) {
      let queryBuilder = itemRepo
        .createQueryBuilder("item")
        .leftJoinAndSelect("item.vendor", "vendor")
        .where(
          new Brackets((qb) => {
            qb.where("item.itemName LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("item.itemId LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("item.itemSubtitle LIKE :search", { search: `%${searchTerm}%` })
              .orWhere("item.description LIKE :search", { search: `%${searchTerm}%` });
          })
        );

      if (type === "make" || type === "items") {
        queryBuilder = queryBuilder
          .andWhere("item.item_type IN (:...makeTypes)", {
            makeTypes: [...MAKE_ITEM_TYPES],
          })
          .andWhere(
            "(item.inventory_category IS NULL OR TRIM(item.inventory_category) = '')"
          );
      }

      const lowerQ = searchTerm.toLowerCase();
      items = await andWhereLegacyCatalogList(queryBuilder, "item")
        .addOrderBy(
          `CASE
            WHEN LOWER(item.itemName) = :lowerQ THEN 1
            WHEN LOWER(item.itemName) LIKE :startsWith THEN 2
            WHEN LOWER(item.itemName) LIKE :wordStarts THEN 3
            WHEN LOWER(item.itemId) = :lowerQ THEN 4
            WHEN LOWER(item.itemId) LIKE :startsWith THEN 5
            WHEN LOWER(COALESCE(item.itemSubtitle, '')) LIKE :startsWith THEN 6
            WHEN LOWER(item.itemName) LIKE :search THEN 7
            ELSE 8
          END`,
          "ASC"
        )
        .addOrderBy("item.id", "DESC")
        .setParameters({
          lowerQ,
          startsWith: `${lowerQ}%`,
          wordStarts: `% ${lowerQ}%`,
          search: `%${searchTerm}%`,
          makeTypes: [...MAKE_ITEM_TYPES],
          assembliesCategory: ASSEMBLIES_COMPONENT_CATEGORY,
        })
        .take(50)
        .getMany();
    } else {
      const legacyListBase = { isGroup: false, parentItemId: IsNull() };
      const findOptions: any = {
        order: { id: "DESC" },
        relations: ["vendor"],
        where: legacyListBase,
      };
      if (type === "make" || type === "items") {
        items = await itemRepo
          .createQueryBuilder("item")
          .leftJoinAndSelect("item.vendor", "vendor")
          .where("item.item_type IN (:...makeTypes)", { makeTypes: [...MAKE_ITEM_TYPES] })
          .andWhere("COALESCE(item.is_group, 0) = 0")
          .andWhere("item.parent_item_id IS NULL")
          .andWhere("(item.inventory_category IS NULL OR TRIM(item.inventory_category) = '')")
          .orderBy("item.id", "DESC")
          .getMany();
      } else {
        items = await itemRepo.find(findOptions);
      }
    }

    const itemIds = items.map(item => item.id);
    const primaryVendorMap = new Map<number, ItemVendor>();
    const inventoryMap = new Map<number, ItemInventory>();
    const ownershipMap = new Map<number, InventoryOwnershipBreakdown>();
    const tagsMap = new Map<number, string[]>();
    const soDemandMap = new Map<number, number>();
    const jobDemandMap = new Map<number, number>();
    const jobParentDemandMap = new Map<number, number>();
    const incomingPOMap = new Map<number, number>();

    if (itemIds.length > 0) {
      // 1. Primary Vendors
      const primaryVendors = await itemVendorRepo.find({
        where: { itemId: In(itemIds), isPrimary: true },
        relations: ["vendor"],
      });
      primaryVendors.forEach((pv) => primaryVendorMap.set(pv.itemId, pv));

      await AppDataSource.transaction(async (manager) => {
        await InventoryService.detachBlankPoReceiptsFromWarehouse(manager, itemIds);
      });

      // 2. Inventories
      const inventories = await inventoryRepo.find({
        where: { itemId: In(itemIds), locationId: IsNull() },
      });
      inventories.forEach(inv => inventoryMap.set(inv.itemId, inv));
      const ownership = await getInventoryOwnershipBreakdown(itemIds);
      ownership.forEach((value, key) => ownershipMap.set(key, value));

      // 3. Tags
      const allTags = await tagRepo.find({
        where: { itemId: In(itemIds) },
      });
      allTags.forEach((t) => {
        const list = tagsMap.get(t.itemId) || [];
        list.push(t.tagName);
        tagsMap.set(t.itemId, list);
      });

      // 4. SO Demand
      try {
        const soDemandRows = await AppDataSource.getRepository(SalesOrderItem)
          .createQueryBuilder("soi")
          .innerJoin("soi.salesOrder", "so")
          .select("soi.item_id", "itemId")
          .addSelect("SUM(soi.quantity)", "totalQty")
          .where("soi.item_id IN (:...itemIds)", { itemIds })
          .andWhere("so.status NOT IN (:...statuses)", { statuses: ["Completed", "Cancelled"] })
          .groupBy("soi.item_id")
          .getRawMany();
        soDemandRows.forEach((row) => {
          soDemandMap.set(Number(row.itemId), Number(row.totalQty) || 0);
        });
      } catch (err) {
        console.error("Error batch fetching SO demand:", err);
      }

      // 5. Job recursive component demand
      try {
        const jobDemandRows = await AppDataSource.getRepository(SalesOrderItemJob)
          .createQueryBuilder("job")
          .innerJoin("job.item", "soi")
          .innerJoin(BOM, "bom", "bom.parentItemId = soi.itemId")
          .select("bom.componentItemId", "componentItemId")
          .addSelect("SUM(job.ordered_qty * bom.quantityPerUnit)", "totalQty")
          .where("bom.componentItemId IN (:...itemIds)", { itemIds })
          .andWhere("job.status IN (:...statuses)", { statuses: ["Active", "In Progress"] })
          .andWhere("job.job_type = :jobType", { jobType: "Production" })
          .groupBy("bom.componentItemId")
          .getRawMany();
        jobDemandRows.forEach((row) => {
          jobDemandMap.set(Number(row.componentItemId), Number(row.totalQty) || 0);
        });
      } catch (err) {
        try {
          const jobDemandRows = await AppDataSource.getRepository(SalesOrderItemJob)
            .createQueryBuilder("job")
            .innerJoin("job.item", "soi")
            .innerJoin(BOM, "bom", "bom.parentItemId = soi.itemId")
            .select("bom.componentItemId", "componentItemId")
            .addSelect("SUM(job.ordered_qty * bom.quantityPerUnit)", "totalQty")
            .where("bom.componentItemId IN (:...itemIds)", { itemIds })
            .andWhere("job.status IN (:...statuses)", { statuses: ["Active", "In Progress"] })
            .groupBy("bom.componentItemId")
            .getRawMany();
          jobDemandRows.forEach((row) => {
            jobDemandMap.set(Number(row.componentItemId), Number(row.totalQty) || 0);
          });
        } catch (innerErr) {
          console.error("Error batch fetching job demand:", innerErr);
        }
      }

      // 6. Job Parent Demand
      try {
        const jobParentDemandRows = await AppDataSource.getRepository(SalesOrderItemJob)
          .createQueryBuilder("job")
          .innerJoin("job.item", "soi")
          .select("soi.itemId", "itemId")
          .addSelect("SUM(job.ordered_qty)", "totalQty")
          .where("soi.itemId IN (:...itemIds)", { itemIds })
          .andWhere("job.status IN (:...statuses)", { statuses: ["Active", "In Progress"] })
          .groupBy("soi.itemId")
          .getRawMany();
        jobParentDemandRows.forEach((row) => {
          jobParentDemandMap.set(Number(row.itemId), Number(row.totalQty) || 0);
        });
      } catch (err) {
        console.error("Error batch fetching job parent demand:", err);
      }

      // 7. Incoming PO
      try {
        const incomingPORows = await AppDataSource.getRepository(PurchaseOrderItem)
          .createQueryBuilder("poi")
          .innerJoin("poi.purchaseOrder", "po")
          .select("poi.item_id", "itemId")
          .addSelect("SUM(poi.orderQuantity)", "totalQty")
          .where("poi.item_id IN (:...itemIds)", { itemIds })
          .andWhere("po.status = :status", { status: "Ordered" })
          .andWhere("(po.receivingStatus IS NULL OR po.receivingStatus = 'Partial')")
          .groupBy("poi.item_id")
          .getRawMany();
        incomingPORows.forEach((row) => {
          incomingPOMap.set(Number(row.itemId), Number(row.totalQty) || 0);
        });
      } catch (err) {
        console.error("Error batch fetching incoming PO:", err);
      }
    }

    const itemsWithData = items.map((item) => {
      const primaryVendor = primaryVendorMap.get(item.id);
      const inventory = inventoryMap.get(item.id);
      const ownership = ownershipMap.get(item.id) || {
        freeIssueAvailable: 0,
        freeIssueAllocated: 0,
        warehouseAvailable: Number(inventory?.quantityOnHand || 0),
        totalPieces: Number(inventory?.quantityOnHand || 0),
      };
      const tags = tagsMap.get(item.id) || [];
      const soDemandQty = soDemandMap.get(item.id) || 0;
      const jobDemandTotal = jobDemandMap.get(item.id) || 0;
      const jobParentDemandTotal = jobParentDemandMap.get(item.id) || 0;
      const incomingPO = incomingPOMap.get(item.id) || 0;

      const demandTotal = soDemandQty + jobDemandTotal + jobParentDemandTotal;
      const onHand = inventory?.quantityOnHand || 0;
      const reserved = inventory?.quantityReserved || 0;
      const availableInventory = onHand + reserved;
      const toBuy = Math.max(0, demandTotal - (availableInventory + incomingPO));

      const inventoryResponse = {
        ...(inventory || {
          quantityOnHand: 0,
          quantityAvailable: 0,
          quantityReserved: 0,
          quantityIncoming: 0,
          quantityDemand: 0,
        }),
        // Customer-owned free-issue stock is never general "available" stock.
        quantityAvailable: Math.max(
          0,
          Math.min(
            Number(inventory?.quantityAvailable || 0) -
              ownership.freeIssueAvailable -
              ownership.freeIssueAllocated,
            ownership.warehouseAvailable
          )
        ),
        quantityIncoming: incomingPO,
        quantityDemand: demandTotal,
        totalPieces: ownership.totalPieces,
        warehousePieces: ownership.warehouseAvailable,
        freeIssuePieces: ownership.freeIssueAvailable + ownership.freeIssueAllocated,
        freeIssueAvailable: ownership.freeIssueAvailable,
        freeIssueAllocated: ownership.freeIssueAllocated,
      };

      const primaryVendorPrice = primaryVendor
        ? Number(primaryVendor.unitPrice)
        : Number(item.default_unit_price ?? item.perUnitPrice ?? 0);

      return {
        ...item,
        toBuy,
        incoming: incomingPO,
        demand: demandTotal,
        inventory: inventoryResponse,
        tags,
        primaryVendorId: primaryVendor?.vendorId || item.vendorId || null,
        primaryVendorName: primaryVendor?.vendor?.vendorName || item.vendorName || null,
        primaryVendorPrice,
      };
    });

    const finalItems = searchTerm ? sortBySearchRelevance(itemsWithData, searchTerm, (it: any) => [
      { text: it.itemName, weight: 1.0 },
      { text: it.itemId, weight: 0.9 },
      { text: it.itemSubtitle, weight: 0.8 },
      { text: it.description, weight: 0.5 },
    ]) : itemsWithData;

    res.json({ ok: true, items: finalItems });
  } catch (err) {
    console.error("Error fetching items:", err);
    res.status(500).json({ ok: false, message: "Error fetching items" });
  }
};

export const getItemById = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }
    const itemRepo = AppDataSource.getRepository(Item);
    const tagRepo = AppDataSource.getRepository(ItemTag);
    const itemVendorRepo = AppDataSource.getRepository(ItemVendor);
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);

    const item = await itemRepo.findOne({
      where: { id },
      relations: ["vendor"],
    });
    if (!item) {
      return res.status(404).json({ ok: false, message: "Item not found" });
    }

    const tags = await tagRepo.find({
      where: { itemId: id },
    });

    const primaryVendor = await itemVendorRepo.findOne({
      where: { itemId: id, isPrimary: true },
      relations: ["vendor"],
    });
    const primaryVendorPrice = primaryVendor
      ? Number(primaryVendor.unitPrice)
      : Number(item.default_unit_price ?? item.perUnitPrice ?? 0);

    let inventory = await inventoryRepo.findOne({
      where: { itemId: id, locationId: IsNull() },
    });

    const groupRollup = await getGroupParentInventoryRollup(id);
    if (groupRollup) {
      inventory = mergeRollupIntoInventory(id, inventory, groupRollup);
    }

    await ensureLegacyMigrated(id);
    const cadModels = await listCadModelsForItem(id);

    const itemWithTags = {
      ...item,
      attachments: dedupeAttachments(item.attachments),
      tags: tags.map(t => t.tagName),
      itemTitle: item.supplier_notes || null,
      primaryVendorId: primaryVendor?.vendorId || item.vendorId || null,
      primaryVendorName: primaryVendor?.vendor?.vendorName || item.vendorName || null,
      primaryVendorPrice,
      cadModels: cadModels.map((m) => serializeCadModel(m, id)),
      inventory,
    };

    res.json({ ok: true, item: itemWithTags });
  } catch (err) {
    console.error("Error fetching item:", err);
    res.status(500).json({ ok: false, message: "Error fetching item" });
  }
};

/** Directory of customers linked to this item via Customer Keyword. */
export const getItemCustomers = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const item = await AppDataSource.getRepository(Item).findOne({ where: { id } });
    if (!item) {
      return res.status(404).json({ ok: false, message: "Item not found" });
    }

    const customers = await listCustomersForItem(id);
    return res.json({ ok: true, itemId: id, customers });
  } catch (error) {
    console.error("Error fetching item customers:", error);
    return res.status(500).json({ ok: false, message: "Internal server error" });
  }
};

function formatCreateItemError(err: unknown): { status: number; message: string } {
  const e = err as { isCustomDuplicate?: boolean; code?: string; message?: string };
  if (e?.isCustomDuplicate) {
    return { status: 400, message: "Item ID already exists" };
  }
  const code = e?.code;
  if (code === "ER_DUP_ENTRY") {
    return { status: 400, message: "Item ID already exists" };
  }
  if (code === "ER_TRUNCATED_WRONG_VALUE_FOR_FIELD" || code === "WARN_DATA_TRUNCATED") {
    return {
      status: 400,
      message: "Invalid value for item type, status, or stock fields. Check your entries and try again.",
    };
  }
  if (code === "ER_BAD_FIELD_ERROR") {
    return {
      status: 500,
      message: "Server database schema is out of date — contact support to run migrations.",
    };
  }
  if (err instanceof SyntaxError) {
    return { status: 400, message: "Invalid temporary BOM JSON" };
  }
  const raw = typeof e?.message === "string" ? e.message.trim() : "";
  if (raw === "ITEM_NOT_FOUND") {
    return {
      status: 500,
      message:
        "Could not attach CAD file while saving the item. Retry without a STEP attachment, or deploy the latest backend fix.",
    };
  }
  if (raw && raw.length <= 240 && !raw.includes("stack")) {
    return { status: 500, message: raw };
  }
  return { status: 500, message: "Error creating item" };
}

function parseOptionalIntField(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = parseInt(String(value), 10);
  return Number.isFinite(n) ? n : null;
}

function parseRequiredIntField(value: unknown, fallback = 0): number {
  const n = parseOptionalIntField(value);
  return n == null ? fallback : n;
}

export const createItem = async (req: Request, res: Response) => {
  try {
    const {
      itemName,
      itemImage,
      itemSubtitle,
      perUnitPrice,
      vendorId,
      vendorName,
      speciality,
    } = req.body;

    // Handle multiple file uploads — STEP files route to item_cad_models after item exists
    let uploadedFiles: string[] = [];
    let uploadedImagePath: string | null = null;
    let pendingMulterFiles: Express.Multer.File[] = [];

    if ((req as any).files && Array.isArray((req as any).files)) {
      pendingMulterFiles = (req as any).files as Express.Multer.File[];
    } else if ((req as any).file) {
      pendingMulterFiles = [(req as any).file as Express.Multer.File];
    }

    if (!itemName) {
      return res
        .status(400)
        .json({ ok: false, message: "Item name is required" });
    }

    if (legacyGroupFieldsInBody(req.body)) {
      return res.status(400).json({ ok: false, message: LEGACY_GROUP_FIELDS_MESSAGE });
    }

    const allowDuplicate = req.body.allow_duplicate === true || req.body.allow_duplicate === "true";
    if (!allowDuplicate) {
      const cleanName = String(itemName).trim();
      const existing = await AppDataSource.getRepository(Item)
        .createQueryBuilder("item")
        .where("LOWER(TRIM(item.itemName)) = LOWER(:name)", { name: cleanName })
        .andWhere("(item.status IS NULL OR item.status != :archived)", { archived: "Archived" })
        .getOne();

      if (existing) {
        return res.status(409).json({
          ok: false,
          isDuplicate: true,
          existingItem: {
            id: existing.id,
            itemId: existing.itemId,
            itemName: existing.itemName,
            item_type: existing.item_type,
          },
          message: `An item with the name "${existing.itemName}" already exists (${existing.itemId || `ID: ${existing.id}`}). Do you still want to create a duplicate?`,
        });
      }
    }

    // Validation
    if (parseFloat(perUnitPrice) < 0) return res.status(400).json({ ok: false, message: "Price cannot be negative" });
    const onHand = parseRequiredIntField(req.body.onHand ?? req.body.quantityOnHand, 0);
    if (onHand < 0) return res.status(400).json({ ok: false, message: "Initial stock cannot be negative" });

    const requestedItemId = req.body.itemId && String(req.body.itemId).trim();
    const isCustom = Boolean(req.body.is_custom_number);

    let tempBomParsed: unknown = null;
    if (req.body.temp_bom != null && req.body.temp_bom !== "") {
      try {
        tempBomParsed =
          typeof req.body.temp_bom === "string" ? JSON.parse(req.body.temp_bom) : req.body.temp_bom;
      } catch {
        return res.status(400).json({ ok: false, message: "Invalid temporary BOM JSON" });
      }
    }

    let resolvedItemType =
      (req.body.item_type && String(req.body.item_type).trim()) ||
      (vendorId || vendorName ? "Buy Sell" : "Make Sell");

    const inventoryCategoryRaw = req.body.inventory_category;
    let inventoryCategory: string | null = null;
    if (inventoryCategoryRaw != null && String(inventoryCategoryRaw).trim() !== "") {
      inventoryCategory = parseInventoryCategory(inventoryCategoryRaw);
      if (!inventoryCategory) {
        return res.status(400).json({
          ok: false,
          message: `Invalid inventory category. Allowed: ${INVENTORY_CATEGORIES.join(", ")}`,
        });
      }
    }
    // Assemblies Component is always Buy Sell (dual-listed inventory).
    if (isAssembliesComponent(inventoryCategory)) {
      resolvedItemType = "Buy Sell";
    }
    const typeConflict = inventoryItemTypeConflict(inventoryCategory, resolvedItemType);
    if (typeConflict) {
      return res.status(400).json({ ok: false, message: typeConflict });
    }
    // New inventory (buy-type) records must have a category; legacy/make items may omit it.
    if (isInventoryBuyType(resolvedItemType) && !inventoryCategory) {
      return res.status(400).json({
        ok: false,
        message: "Category is required for new inventory items",
      });
    }

    let inventoryGroup: string | null = null;
    if (req.body.inventory_group != null && String(req.body.inventory_group).trim() !== "") {
      inventoryGroup = parseInventoryGroup(req.body.inventory_group);
      if (!inventoryGroup && String(req.body.inventory_group || "").trim()) {
        return res.status(400).json({
          ok: false,
          message: `Please specify the group (select Other and enter a custom value). Allowed presets: ${CONSUMABLES_HARDWARE_GROUPS.join(", ")}`,
        });
      }
    }
    if (isConsumablesHardware(inventoryCategory)) {
      if (!inventoryGroup) {
        return res.status(400).json({
          ok: false,
          message: "Group is required for Consumables & Hardware",
        });
      }
      const minStock = parseRequiredIntField(req.body.minimum_stock_level, 0);
      if (minStock <= 0) {
        return res.status(400).json({
          ok: false,
          message: "Minimum stock level is required for Consumables & Hardware",
        });
      }
    } else {
      inventoryGroup = null;
    }

    const parseOptionalDecimal = (raw: unknown): number | null => {
      if (raw == null || String(raw).trim() === "") return null;
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    };
    const parseOptionalBool = (raw: unknown): boolean =>
      raw === true || raw === "true" || raw === 1 || raw === "1";

    let toolId: string | null = req.body.tool_id != null ? String(req.body.tool_id).trim() || null : null;
    let toolingSubtype: string | null =
      req.body.tooling_subtype != null ? String(req.body.tooling_subtype).trim() || null : null;
    let toolingDiameter = parseOptionalDecimal(req.body.tooling_diameter);
    let toolingLength = parseOptionalDecimal(req.body.tooling_length);
    let toolingRadius = parseOptionalDecimal(req.body.tooling_radius);
    let toolingMinRegrind: number | null = null; // legacy column; no longer collected
    const hasYesNo = (raw: unknown) =>
      raw === true ||
      raw === false ||
      raw === "true" ||
      raw === "false" ||
      raw === 1 ||
      raw === 0 ||
      raw === "1" ||
      raw === "0" ||
      raw === "yes" ||
      raw === "no";

    let toolingRegrindable = false;
    let consumablesReorderable = false;
    let materialForm: string | null = null;
    let outerDiameter: number | null = null;
    let innerDiameter: number | null = null;
    let stockLength: number | null = null;
    let sectionProfile: number | null = null;
    let materialGrade: string | null = null;
    let materialDensity: number | null = null;

    if (isRawMaterialCategory(inventoryCategory)) {
      if (!req.body.material_form || String(req.body.material_form).trim() === "") {
        return res.status(400).json({ ok: false, message: "Material Form is required for Raw Material" });
      }
      materialForm = parseRawMaterialForm(req.body.material_form);
      if (!materialForm) {
        return res.status(400).json({
          ok: false,
          message: `Invalid material form. Allowed: ${RAW_MATERIAL_FORMS.join(", ")}`,
        });
      }
      outerDiameter = parseOptionalDecimal(req.body.outer_diameter);
      innerDiameter = parseOptionalDecimal(req.body.inner_diameter);
      stockLength = parseOptionalDecimal(req.body.stock_length);
      sectionProfile = parseOptionalDecimal(req.body.section_profile);
      materialGrade = req.body.material_grade ? String(req.body.material_grade).trim() : null;
      materialDensity = parseOptionalDecimal(req.body.material_density);
      if (materialDensity == null && materialGrade) {
        materialDensity = resolveMaterialDensity(materialGrade);
      }
      {
        const dimError = validateRawMaterialCatalogFields({
          materialForm,
          outerDiameter,
          innerDiameter,
          stockLength,
          sectionProfile,
          thickness: req.body.thickness,
          width: req.body.width,
          length: req.body.length,
          height: req.body.height,
        });
        if (dimError) {
          return res.status(400).json({ ok: false, message: dimError });
        }
      }
      toolId = null;
      toolingSubtype = null;
      toolingDiameter = null;
      toolingLength = null;
      toolingRadius = null;
      toolingRegrindable = false;
      toolingMinRegrind = null;
      consumablesReorderable = false;
    } else if (isToolingCategory(inventoryCategory)) {
      if (!toolId) {
        return res.status(400).json({ ok: false, message: "Tool ID is required for Tooling" });
      }
      if (!toolingSubtype || toolingSubtype.toLowerCase() === "other") {
        return res.status(400).json({
          ok: false,
          message: "Sub-type is required for Tooling (select Other and enter a custom value)",
        });
      }
      if (!hasYesNo(req.body.tooling_regrindable)) {
        return res.status(400).json({ ok: false, message: "Reusable Yes/No is required for Tooling" });
      }
      toolingRegrindable = parseOptionalBool(req.body.tooling_regrindable) || req.body.tooling_regrindable === "yes";
      consumablesReorderable = false;
    } else if (isConsumablesHardware(inventoryCategory)) {
      if (!hasYesNo(req.body.consumables_reorderable)) {
        return res.status(400).json({
          ok: false,
          message: "Reorder Yes/No is required for Consumables & Hardware",
        });
      }
      consumablesReorderable =
        parseOptionalBool(req.body.consumables_reorderable) || req.body.consumables_reorderable === "yes";
      toolId = null;
      toolingSubtype = null;
      toolingDiameter = null;
      toolingLength = null;
      toolingRadius = null;
      toolingRegrindable = false;
      toolingMinRegrind = null;
    } else {
      toolId = null;
      toolingSubtype = null;
      toolingDiameter = null;
      toolingLength = null;
      toolingRadius = null;
      toolingRegrindable = false;
      toolingMinRegrind = null;
      consumablesReorderable = false;
    }

    const result = await withCollisionRetry(async () => {
      return await AppDataSource.manager.transaction(async (manager) => {
        const itemRepo = manager.getRepository(Item);
        const vendorRepo = manager.getRepository(Vendor);
        const inventoryRepo = manager.getRepository(ItemInventory);

        // If vendorId is provided, fetch vendor details
        let vendor: Vendor | null = null;
        let finalVendorName = vendorName;
        let finalSpeciality = speciality;

        if (vendorId) {
          vendor = await vendorRepo.findOne({ where: { id: vendorId } });
          if (vendor) {
            finalVendorName = vendor.vendorName;
            finalSpeciality = vendor.speciality || speciality;
          }
        } else if (vendorName) {
          // If vendorName is provided but no vendorId, try to find vendor by name
          vendor = await vendorRepo.findOne({
            where: { vendorName: vendorName },
          });
          if (vendor) {
            finalVendorName = vendor.vendorName;
            finalSpeciality = vendor.speciality || speciality;
          }
        }

        const itemId = await allocateNextItemId({
          manager,
          requestedNumber: requestedItemId,
          isCustom,
        });
        const newItem = itemRepo.create({
          itemId,
        itemName,
        itemImage: (itemImage && String(itemImage).trim()) || uploadedImagePath || null,
        itemSubtitle: itemSubtitle || null,
        perUnitPrice: parseFloat(perUnitPrice) || 0,
        vendorId: vendor ? vendor.id : null,
        vendorName: finalVendorName || null,
        speciality: finalSpeciality || null,
        item_type: resolvedItemType,
        inventory_category: inventoryCategory,
        inventory_group: inventoryGroup,
        material_form: materialForm,
        outer_diameter: outerDiameter,
        inner_diameter: innerDiameter,
        stock_length: stockLength,
        section_profile: sectionProfile,
        material_grade: materialGrade,
        material_density: materialDensity,
        tool_id: toolId,
        tooling_subtype: toolingSubtype,
        tooling_diameter: toolingDiameter,
        tooling_length: toolingLength,
        tooling_radius: toolingRadius,
        tooling_regrindable: toolingRegrindable,
        tooling_min_regrind_count: toolingMinRegrind,
        consumables_reorderable: !!consumablesReorderable,
        revision: req.body.revision || null,
        status: req.body.status || "Active",
        location: req.body.location || null,
        lot_tracked: req.body.lot_tracked || false,
        unit_of_measure: req.body.unit_of_measure || "Pieces",
        default_unit_price: req.body.default_unit_price ? parseFloat(req.body.default_unit_price) : parseFloat(perUnitPrice),
        description: req.body.description || null,
        material: req.body.material || null,
        grade: req.body.grade || null,
        material_grade_spec: req.body.material_grade_spec || null,
        shelf_life_days: req.body.shelf_life_days !== undefined && req.body.shelf_life_days !== null
          ? parseInt(req.body.shelf_life_days)
          : null,
        hazardous_flag: req.body.hazardous_flag === true || req.body.hazardous_flag === "true",
        storage_temperature: req.body.storage_temperature || null,
        material_notes: req.body.material_notes || null,
        supplier_notes: req.body.supplier_notes || null,
        shape: req.body.shape || null,
        thickness: req.body.thickness || null,
        length: req.body.length || null,
        width: req.body.width || null,
        height: req.body.height || null,
        reqExpDate: req.body.reqExpDate === true || req.body.reqExpDate === "true",
        attachments: dedupeAttachments([...(parseAttachments(req.body.attachments) || [])]),
        minimum_stock_level: parseRequiredIntField(req.body.minimum_stock_level, 0),
        maximum_stock_level: parseOptionalIntField(req.body.maximum_stock_level),
        lead_time_days: parseOptionalIntField(req.body.lead_time_days),
        temp_bom: tempBomParsed,
        inventoryV2Listed:
          req.body.inventory_v2_listed === true ||
          req.body.inventory_v2_listed === "true" ||
          req.body.inventory_v2_listed === 1 ||
          req.body.inventory_v2_listed === "1",
        itemsV2Listed:
          req.body.items_v2_listed === true ||
          req.body.items_v2_listed === "true" ||
          req.body.items_v2_listed === 1 ||
          req.body.items_v2_listed === "1",
      } as unknown as DeepPartial<Item>);

      await itemRepo.save(newItem);

      // Route STEP → CAD; remaining files → attachments
      const userId = (req as any).user?.id ? Number((req as any).user.id) : undefined;
      const docFiles = await routeStepFilesToCad(newItem.id, pendingMulterFiles, userId, manager);
      uploadedFiles = docFiles.map((f) => `/uploads/items and inventory/${f.filename}`);
      if (uploadedFiles.length > 0) {
        newItem.attachments = dedupeAttachments([
          ...(parseAttachments(newItem.attachments) || []),
          ...uploadedFiles,
        ]);
        if (!newItem.itemImage) {
          newItem.itemImage = uploadedFiles[0];
        }
        await itemRepo.save(newItem);
      }

      // Create initial inventory record (group parents never hold stock)
      if (!isInventoryGroupParent(newItem)) {
        const inventory = inventoryRepo.create({
          itemId: newItem.id,
          quantityOnHand: onHand,
          quantityAvailable: onHand, // Initially available equals on-hand
          quantityReserved: 0,
          quantityIncoming: 0,
          quantityDemand: 0,
        });
        await inventoryRepo.save(inventory);
      }

      // Tags are legacy-only. Once an inventory category is set, do not store tags.
      if (!inventoryCategory) {
        const tagNames = req.body.tags != null && req.body.tags !== ""
          ? parseTagNames(req.body.tags)
          : [];
        if (tagNames.length > 0) {
          const tagRepo = manager.getRepository(ItemTag);
          for (const tagName of tagNames) {
            await tagRepo.save(tagRepo.create({ itemId: newItem.id, tagName }));
          }
        }
      }

      return newItem;
    });
  });

    const userId = (req as any).userId || null;
    try {
      await broadcastItemNotification(result, "created", userId);
    } catch (e) { console.error("Notification failed", e); } // Don't fail request if notification fails

    let linkedCustomers: { customerId: number; customerName: string; keyword: string }[] = [];
    try {
      linkedCustomers = await linkItemToMatchingCustomers(result);
    } catch (e) {
      console.warn("Customer keyword auto-link failed:", e);
    }

    res.json({
      ok: true,
      message: "Item created successfully",
      item: result,
      linkedCustomers,
    });
  } catch (err: any) {
    const formatted = formatCreateItemError(err);
    console.error("Error creating item:", err);
    return res.status(formatted.status).json({ ok: false, message: formatted.message });
  }
};

/**
 * UPDATE Item
 * PUT /api/items/:id
 */
export const updateItem = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const {
      itemName,
      itemImage,
      itemSubtitle,
      perUnitPrice,
      vendorId,
      vendorName,
      speciality,
    } = req.body;

    // Handle multiple file uploads — STEP files route to CAD after item is loaded
    let uploadedFiles: string[] = [];
    let uploadedImagePath: string | null = null;
    let pendingMulterFiles: Express.Multer.File[] = [];

    if ((req as any).files && Array.isArray((req as any).files)) {
      pendingMulterFiles = (req as any).files as Express.Multer.File[];
    } else if ((req as any).file) {
      pendingMulterFiles = [(req as any).file as Express.Multer.File];
    }

    let parsedInventoryCategory: string | null | undefined = undefined;
    if (req.body.inventory_category !== undefined) {
      const raw = req.body.inventory_category;
      if (raw == null || String(raw).trim() === "") {
        parsedInventoryCategory = null;
      } else {
        const parsed = parseInventoryCategory(raw);
        if (!parsed) {
          return res.status(400).json({
            ok: false,
            message: `Invalid inventory category. Allowed: ${INVENTORY_CATEGORIES.join(", ")}`,
          });
        }
        parsedInventoryCategory = parsed;
      }
    }

    let parsedInventoryGroup: string | null | undefined = undefined;
    if (req.body.inventory_group !== undefined) {
      const raw = req.body.inventory_group;
      if (raw == null || String(raw).trim() === "") {
        parsedInventoryGroup = null;
      } else {
        const parsed = parseInventoryGroup(raw);
        if (!parsed) {
          return res.status(400).json({
            ok: false,
            message: `Please specify the group (select Other and enter a custom value). Allowed presets: ${CONSUMABLES_HARDWARE_GROUPS.join(", ")}`,
          });
        }
        parsedInventoryGroup = parsed;
      }
    }

    let parsedMaterialForm: string | null | undefined = undefined;
    if (req.body.material_form !== undefined) {
      const raw = req.body.material_form;
      if (raw == null || String(raw).trim() === "") {
        parsedMaterialForm = null;
      } else {
        const parsed = parseRawMaterialForm(raw);
        if (!parsed) {
          return res.status(400).json({
            ok: false,
            message: `Invalid material form. Allowed: ${RAW_MATERIAL_FORMS.join(", ")}`,
          });
        }
        parsedMaterialForm = parsed;
      }
    }

    if (legacyGroupFieldsInBody(req.body)) {
      return res.status(400).json({ ok: false, message: LEGACY_GROUP_FIELDS_MESSAGE });
    }

    {
      const existing = await AppDataSource.getRepository(Item).findOne({ where: { id } });
      if (!existing) {
        return res.status(404).json({ ok: false, message: "Item not found" });
      }
      const effectiveCategory =
        parsedInventoryCategory !== undefined ? parsedInventoryCategory : existing.inventory_category;
      if (isConsumablesHardware(effectiveCategory)) {
        const effectiveGroup =
          parsedInventoryGroup !== undefined ? parsedInventoryGroup : existing.inventory_group;
        if (!effectiveGroup) {
          return res.status(400).json({
            ok: false,
            message: "Group is required for Consumables & Hardware",
          });
        }
        const nextMin =
          req.body.minimum_stock_level !== undefined || req.body.minStockOnHand !== undefined
            ? parseInt(
                String(
                  req.body.minimum_stock_level !== undefined && String(req.body.minimum_stock_level) !== ""
                    ? req.body.minimum_stock_level
                    : req.body.minStockOnHand
                ),
                10
              ) || 0
            : Number(existing.minimum_stock_level) || 0;
        if (nextMin <= 0) {
          return res.status(400).json({
            ok: false,
            message: "Minimum stock level is required for Consumables & Hardware",
          });
        }
      }
      if (isToolingCategory(effectiveCategory)) {
        const nextToolId =
          req.body.tool_id !== undefined
            ? String(req.body.tool_id || "").trim()
            : String(existing.tool_id || "").trim();
        const nextSubtype =
          req.body.tooling_subtype !== undefined
            ? String(req.body.tooling_subtype || "").trim()
            : String(existing.tooling_subtype || "").trim();
        if (!nextToolId) {
          return res.status(400).json({ ok: false, message: "Tool ID is required for Tooling" });
        }
        if (!nextSubtype || nextSubtype.toLowerCase() === "other") {
          return res.status(400).json({
            ok: false,
            message: "Sub-type is required for Tooling (select Other and enter a custom value)",
          });
        }
        if (req.body.tooling_regrindable !== undefined) {
          const raw = req.body.tooling_regrindable;
          if (raw !== true && raw !== false && raw !== "true" && raw !== "false" && raw !== 1 && raw !== 0 && raw !== "1" && raw !== "0") {
            return res.status(400).json({ ok: false, message: "Regrindable Yes/No is required for Tooling" });
          }
        } else if (existing.tooling_regrindable == null) {
          return res.status(400).json({ ok: false, message: "Regrindable Yes/No is required for Tooling" });
        }
      }
      if (isConsumablesHardware(effectiveCategory)) {
        if (req.body.consumables_reorderable !== undefined) {
          const raw = req.body.consumables_reorderable;
          if (raw !== true && raw !== false && raw !== "true" && raw !== "false" && raw !== 1 && raw !== 0 && raw !== "1" && raw !== "0") {
            return res.status(400).json({
              ok: false,
              message: "Reorder Yes/No is required for Consumables & Hardware",
            });
          }
        }
      }
      if (isRawMaterialCategory(effectiveCategory)) {
        const effectiveForm =
          parsedMaterialForm !== undefined ? parsedMaterialForm : existing.material_form;
        if (!effectiveForm) {
          return res.status(400).json({
            ok: false,
            message: "Material Form is required for Raw Material",
          });
        }
        const parseOpt = (raw: unknown, fallback: number | null) => {
          if (raw === undefined) return fallback;
          if (raw == null || String(raw).trim() === "") return null;
          const n = Number(raw);
          return Number.isFinite(n) ? n : null;
        };
        const dimError = validateRawMaterialCatalogFields({
          materialForm: String(effectiveForm),
          outerDiameter: parseOpt(
            req.body.outer_diameter,
            existing.outer_diameter != null ? Number(existing.outer_diameter) : null
          ),
          innerDiameter: parseOpt(
            req.body.inner_diameter,
            existing.inner_diameter != null ? Number(existing.inner_diameter) : null
          ),
          stockLength: parseOpt(
            req.body.stock_length,
            existing.stock_length != null ? Number(existing.stock_length) : null
          ),
          sectionProfile: parseOpt(
            req.body.section_profile,
            existing.section_profile != null ? Number(existing.section_profile) : null
          ),
          thickness: req.body.thickness !== undefined ? req.body.thickness : existing.thickness,
          width: req.body.width !== undefined ? req.body.width : existing.width,
          length: req.body.length !== undefined ? req.body.length : existing.length,
          height: req.body.height !== undefined ? req.body.height : existing.height,
        });
        if (dimError) {
          return res.status(400).json({ ok: false, message: dimError });
        }
      }
      let effectiveType = existing.item_type || "";
      if (req.body.item_type !== undefined) {
        effectiveType = normalizeItemType(req.body.item_type) || String(req.body.item_type || "").trim();
      }
      if (isAssembliesComponent(effectiveCategory)) {
        effectiveType = "Buy Sell";
      }
      const typeConflict = inventoryItemTypeConflict(effectiveCategory, effectiveType);
      if (typeConflict) {
        return res.status(400).json({ ok: false, message: typeConflict });
      }
    }

    const result = await AppDataSource.manager.transaction(async (manager) => {
      const itemRepo = manager.getRepository(Item);
      const vendorRepo = manager.getRepository(Vendor);

      const item = await itemRepo.findOne({ where: { id } });
      if (!item) throw new Error("Item not found");

      const userId = (req as any).user?.id ? Number((req as any).user.id) : undefined;
      const docFiles = await routeStepFilesToCad(id, pendingMulterFiles, userId, manager);
      uploadedFiles = docFiles.map((f) => `/uploads/items and inventory/${f.filename}`);
      if (uploadedFiles.length > 0) {
        uploadedImagePath = uploadedFiles[0];
      }

      const vendorCleared =
        req.body.vendorId !== undefined &&
        (req.body.vendorId === "" || req.body.vendorId === null || req.body.vendorId === "null");

      // If vendorId is provided, fetch vendor details
      let vendor: Vendor | null = null;
      let finalVendorName = vendorName !== undefined ? vendorName : item.vendorName;
      let finalSpeciality = speciality !== undefined ? speciality : item.speciality;

      if (!vendorCleared && vendorId) {
        vendor = await vendorRepo.findOne({ where: { id: Number(vendorId) } });
        if (vendor) {
          finalVendorName = vendor.vendorName;
          finalSpeciality = vendor.speciality || speciality || item.speciality;
        }
      } else if (!vendorCleared && vendorName) {
        // If vendorName is provided but no vendorId, try to find vendor by name
        vendor = await vendorRepo.findOne({
          where: { vendorName: vendorName },
        });
        if (vendor) {
          finalVendorName = vendor.vendorName;
          finalSpeciality = vendor.speciality || speciality || item.speciality;
        }
      }

      if (vendorCleared) {
        finalVendorName = vendorName || null;
        finalSpeciality = speciality || null;
      }

      // Update item fields
      item.itemName = itemName || item.itemName;
      // Prefer explicit itemImage from body (URL/path). Multipart `files` are documents, not cover.
      if (itemImage !== undefined) {
        item.itemImage = itemImage || null;
      } else if (uploadedImagePath !== null && !item.itemImage) {
        item.itemImage = uploadedImagePath;
      }
      item.itemSubtitle = itemSubtitle !== undefined ? itemSubtitle : item.itemSubtitle;
      item.perUnitPrice = perUnitPrice !== undefined ? parseFloat(perUnitPrice) : item.perUnitPrice;
      if (
        perUnitPrice !== undefined &&
        req.body.default_unit_price === undefined &&
        !Number.isNaN(Number(item.perUnitPrice))
      ) {
        item.default_unit_price = item.perUnitPrice;
      }
      item.vendorId = vendor
        ? vendor.id
        : vendorCleared
          ? (null as unknown as number)
          : vendorId
            ? Number(vendorId) || item.vendorId
            : item.vendorId;
      item.vendorName = finalVendorName;
      item.speciality = finalSpeciality || null;
      // Update new inventory fields
      if (req.body.item_type !== undefined) {
        const normalizedType = normalizeItemType(req.body.item_type);
        if (normalizedType) item.item_type = normalizedType;
      }
      if (parsedInventoryCategory !== undefined) {
        item.inventory_category = parsedInventoryCategory;
      }
      const effectiveCategory =
        parsedInventoryCategory !== undefined ? parsedInventoryCategory : item.inventory_category;
      // Assemblies Component is always Buy Sell (dual-listed inventory).
      if (isAssembliesComponent(effectiveCategory)) {
        item.item_type = "Buy Sell";
      }
      if (parsedInventoryGroup !== undefined) {
        item.inventory_group = isConsumablesHardware(effectiveCategory) ? parsedInventoryGroup : null;
      } else if (parsedInventoryCategory !== undefined && !isConsumablesHardware(parsedInventoryCategory)) {
        item.inventory_group = null;
      }
      if (parsedMaterialForm !== undefined) {
        item.material_form = isRawMaterialCategory(effectiveCategory) ? parsedMaterialForm : null;
      } else if (parsedInventoryCategory !== undefined && !isRawMaterialCategory(parsedInventoryCategory)) {
        item.material_form = null;
      }

      const parseOptDec = (raw: unknown): number | null => {
        if (raw == null || String(raw).trim() === "") return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
      };
      if (isToolingCategory(effectiveCategory)) {
        if (req.body.tool_id !== undefined) item.tool_id = String(req.body.tool_id || "").trim() || null;
        if (req.body.tooling_subtype !== undefined) {
          item.tooling_subtype = String(req.body.tooling_subtype || "").trim() || null;
        }
        if (req.body.tooling_diameter !== undefined) item.tooling_diameter = parseOptDec(req.body.tooling_diameter);
        if (req.body.tooling_length !== undefined) item.tooling_length = parseOptDec(req.body.tooling_length);
        if (req.body.tooling_radius !== undefined) item.tooling_radius = parseOptDec(req.body.tooling_radius);
        if (req.body.tooling_regrindable !== undefined) {
          item.tooling_regrindable =
            req.body.tooling_regrindable === true ||
            req.body.tooling_regrindable === "true" ||
            req.body.tooling_regrindable === 1 ||
            req.body.tooling_regrindable === "1";
        }
        // Min regrind count is no longer collected; clear on save when present in body as empty.
        item.tooling_min_regrind_count = null;
        item.consumables_reorderable = false;
      } else if (isConsumablesHardware(effectiveCategory)) {
        if (req.body.consumables_reorderable !== undefined) {
          item.consumables_reorderable =
            req.body.consumables_reorderable === true ||
            req.body.consumables_reorderable === "true" ||
            req.body.consumables_reorderable === 1 ||
            req.body.consumables_reorderable === "1";
        }
        if (parsedInventoryCategory !== undefined && !isToolingCategory(parsedInventoryCategory)) {
          item.tool_id = null;
          item.tooling_subtype = null;
          item.tooling_diameter = null;
          item.tooling_length = null;
          item.tooling_radius = null;
          item.tooling_regrindable = false;
          item.tooling_min_regrind_count = null;
        }
      } else if (parsedInventoryCategory !== undefined && !isToolingCategory(parsedInventoryCategory)) {
        item.tool_id = null;
        item.tooling_subtype = null;
        item.tooling_diameter = null;
        item.tooling_length = null;
        item.tooling_radius = null;
        item.tooling_regrindable = false;
        item.tooling_min_regrind_count = null;
        item.consumables_reorderable = false;
      }

      if (isRawMaterialCategory(effectiveCategory)) {
        if (req.body.outer_diameter !== undefined) item.outer_diameter = parseOptDec(req.body.outer_diameter);
        if (req.body.inner_diameter !== undefined) item.inner_diameter = parseOptDec(req.body.inner_diameter);
        if (req.body.stock_length !== undefined) item.stock_length = parseOptDec(req.body.stock_length);
        if (req.body.section_profile !== undefined) item.section_profile = parseOptDec(req.body.section_profile);
        if (req.body.material_grade !== undefined) {
          item.material_grade = req.body.material_grade ? String(req.body.material_grade).trim() : null;
        }
        if (req.body.material_density !== undefined) {
          item.material_density = parseOptDec(req.body.material_density);
        } else if (item.material_grade && item.material_density == null) {
          item.material_density = resolveMaterialDensity(item.material_grade);
        }
      } else if (parsedInventoryCategory !== undefined && !isRawMaterialCategory(parsedInventoryCategory)) {
        item.outer_diameter = null;
        item.inner_diameter = null;
        item.stock_length = null;
        item.section_profile = null;
        item.material_grade = null;
        item.material_density = null;
      }

      if (req.body.revision !== undefined) item.revision = req.body.revision;
      if (req.body.status !== undefined) item.status = req.body.status;
      if (req.body.location !== undefined) item.location = req.body.location;
      if (req.body.lot_tracked !== undefined) item.lot_tracked = parseFormBool(req.body.lot_tracked);
      if (req.body.unit_of_measure !== undefined) item.unit_of_measure = req.body.unit_of_measure;
      if (req.body.default_unit_price !== undefined) item.default_unit_price = parseFloat(req.body.default_unit_price);
      if (req.body.description !== undefined) item.description = req.body.description;
      if (req.body.itemTitle !== undefined && req.body.supplier_notes === undefined) {
        item.supplier_notes = req.body.itemTitle ? String(req.body.itemTitle) : null;
      }
      if (req.body.material !== undefined) item.material = req.body.material;
      if (req.body.grade !== undefined) item.grade = req.body.grade;
      if (req.body.material_grade_spec !== undefined) item.material_grade_spec = req.body.material_grade_spec;
      if (req.body.shelf_life_days !== undefined) {
        item.shelf_life_days = req.body.shelf_life_days !== null && req.body.shelf_life_days !== ""
          ? parseInt(req.body.shelf_life_days)
          : null;
      }
      if (req.body.hazardous_flag !== undefined) {
        item.hazardous_flag = req.body.hazardous_flag === true || req.body.hazardous_flag === "true";
      }
      if (req.body.storage_temperature !== undefined) item.storage_temperature = req.body.storage_temperature || null;
      if (req.body.material_notes !== undefined) item.material_notes = req.body.material_notes || null;
      if (req.body.supplier_notes !== undefined) item.supplier_notes = req.body.supplier_notes || null;
      if (req.body.routing_notes !== undefined) item.routing_notes = req.body.routing_notes || null;
      if (req.body.bom_notes !== undefined) item.bom_notes = req.body.bom_notes || null;
      if (req.body.shape !== undefined) item.shape = req.body.shape;
      if (req.body.thickness !== undefined) item.thickness = req.body.thickness;
      if (req.body.length !== undefined) item.length = req.body.length;
      if (req.body.width !== undefined) item.width = req.body.width;
      if (req.body.height !== undefined) item.height = req.body.height;
      if (req.body.reqExpDate !== undefined) {
        item.reqExpDate = req.body.reqExpDate === true || req.body.reqExpDate === "true";
      }
      if (req.body.attachments !== undefined || uploadedFiles.length > 0) {
        const currentAttachments = item.attachments || [];
        const bodyAttachments = req.body.attachments !== undefined
          ? (parseAttachments(req.body.attachments) || [])
          : currentAttachments;

        item.attachments = dedupeAttachments([...bodyAttachments, ...uploadedFiles]);
      }
      if (req.body.minimum_stock_level !== undefined || req.body.minStockOnHand !== undefined) {
        const rawMin =
          req.body.minimum_stock_level !== undefined && String(req.body.minimum_stock_level) !== ""
            ? req.body.minimum_stock_level
            : req.body.minStockOnHand;
        item.minimum_stock_level = rawMin === "" || rawMin == null ? 0 : parseInt(String(rawMin), 10) || 0;
      }
      if (req.body.maximum_stock_level !== undefined) item.maximum_stock_level = req.body.maximum_stock_level ? parseInt(req.body.maximum_stock_level) : null;
      if (req.body.lead_time_days !== undefined) item.lead_time_days = req.body.lead_time_days ? parseInt(req.body.lead_time_days) : null;
      if (req.body.temp_bom !== undefined) {
        item.temp_bom = typeof req.body.temp_bom === 'string' ? JSON.parse(req.body.temp_bom) : req.body.temp_bom;
      }

      await itemRepo.save(item);

      // Update Inventory Fields if present
      const inventoryRepo = manager.getRepository(ItemInventory);
      const wantsInventoryWrite =
        req.body.quantityOnHand !== undefined ||
        req.body.quantityAvailable !== undefined ||
        req.body.quantityDemand !== undefined ||
        req.body.quantityReserved !== undefined;
      if (isInventoryGroupParent(item) && wantsInventoryWrite) {
        throw new Error(GROUP_PARENT_NO_STOCK_MESSAGE);
      }

      let inventory = await inventoryRepo.findOne({
        where: { itemId: item.id, locationId: IsNull() }
      });

      if (!inventory && (req.body.quantityOnHand !== undefined || req.body.quantityAvailable !== undefined || req.body.quantityDemand !== undefined)) {
        inventory = inventoryRepo.create({
          itemId: item.id,
          locationId: null,
          quantityOnHand: 0,
          quantityAvailable: 0,
          quantityReserved: 0,
          quantityIncoming: 0,
          quantityDemand: 0
        });
      }

      if (inventory) {
        let inventoryChanged = false;
        if (req.body.quantityOnHand !== undefined) {
          inventory.quantityOnHand = parseInt(req.body.quantityOnHand) || 0;
          inventoryChanged = true;
        }
        if (req.body.quantityAvailable !== undefined) {
          inventory.quantityAvailable = parseInt(req.body.quantityAvailable) || 0;
          inventoryChanged = true;
        } else if (req.body.quantityOnHand !== undefined) {
          const reserved = Number(inventory.quantityReserved || 0);
          inventory.quantityAvailable = Math.max(0, Number(inventory.quantityOnHand || 0) - reserved);
          inventoryChanged = true;
        }
        if (req.body.quantityReserved !== undefined) {
          inventory.quantityReserved = parseInt(req.body.quantityReserved) || 0;
          inventoryChanged = true;
        }
        if (req.body.quantityDemand !== undefined) {
          inventory.quantityDemand = parseInt(req.body.quantityDemand) || 0;
          inventoryChanged = true;
        }

        if (inventoryChanged) {
          inventory.lastTransactionDate = new Date();
          await inventoryRepo.save(inventory);
        }
      }

      // Tags are legacy-only. Selecting any inventory category clears tags permanently.
      const tagRepo = manager.getRepository(ItemTag);
      if (effectiveCategory) {
        await tagRepo.delete({ itemId: id });
        (item as Item & { tags?: string[] }).tags = [];
      } else if (req.body.tags !== undefined) {
        // Replace tags whenever the field is sent, including a cleared value.
        const tagNames = parseTagNames(req.body.tags);
        await tagRepo.delete({ itemId: id });
        if (tagNames.length > 0) {
          const newTags = tagNames.map((tagName) => tagRepo.create({ itemId: id, tagName }));
          await tagRepo.save(newTags);
        }
        (item as Item & { tags?: string[] }).tags = tagNames;
      }
      return item;
    });

    const userId = (req as any).userId || null;
    try {
      await broadcastItemNotification(result, "updated", userId);
    } catch (e) { console.error("Notification failed", e); }

    let linkedCustomers: { customerId: number; customerName: string; keyword: string }[] = [];
    try {
      linkedCustomers = await linkItemToMatchingCustomers(result);
    } catch (e) {
      console.warn("Customer keyword auto-link failed:", e);
    }

    res.json({
      ok: true,
      message: "Item updated successfully",
      item: result,
      linkedCustomers,
    });
  } catch (err: any) {
    console.error("Error updating item:", err);
    if (err.message === GROUP_PARENT_NO_STOCK_MESSAGE) {
      return res.status(400).json({ ok: false, message: err.message });
    }
    res.status(err.message === "Item not found" ? 404 : 500).json({ ok: false, message: err.message === "Item not found" ? "Item not found" : "Error updating item" });
  }
};

/**
 * DELETE Item
 * DELETE /api/items/:id
 */
export const deleteItem = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    await AppDataSource.manager.transaction(async (manager) => {
      const itemRepo = manager.getRepository(Item);
      const soItemRepo = manager.getRepository(SalesOrderItem);
      const poItemRepo = manager.getRepository(PurchaseOrderItem);

      const item = await itemRepo.findOne({ where: { id } });
      if (!item) throw new Error("Item not found");

      if (isInventoryGroupParent(item)) {
        const childCount = await itemRepo.count({ where: { parentItemId: id } });
        if (childCount > 0) {
          const error = new Error(
            "Cannot delete group parent while size rows exist. Archive the group or remove sizes first."
          );
          (error as any).statusCode = 409;
          throw error;
        }
      }

      // Check for dependencies based on context
      const checkContext = (req.query.checkContext as string || "").toLowerCase();

      let soItems: SalesOrderItem[] = [];
      let poItems: PurchaseOrderItem[] = [];

      // if context is 'items' -> only check Sales Orders
      // if context is 'inventory' -> only check Purchase Orders
      // if context is 'all' or empty -> check BOTH

      if (checkContext === "items" || !checkContext || checkContext === "all") {
        soItems = await soItemRepo.find({
          where: { itemId: id },
          relations: ["salesOrder"],
          select: {
            id: true,
            salesOrder: {
              id: true,
              sales_order_number: true
            }
          }
        });
      }

      if (checkContext === "inventory" || !checkContext || checkContext === "all") {
        poItems = await poItemRepo.find({
          where: { itemId: id },
          relations: ["purchaseOrder"],
          select: {
            id: true,
            purchaseOrder: {
              id: true,
              poNumber: true
            }
          }
        });
      }

      if (soItems.length > 0 || poItems.length > 0) {
        const soNumbers = [...new Set(soItems.map(i => i.salesOrder?.sales_order_number).filter(Boolean))];
        const poNumbers = [...new Set(poItems.map(i => i.purchaseOrder?.poNumber).filter(Boolean))];

        const dependencies = {
          salesOrders: soNumbers,
          purchaseOrders: poNumbers
        };

        let errorMsg = "Item is in use";
        if (soNumbers.length > 0 && poNumbers.length === 0) errorMsg = "Item is in active Sales Orders";
        if (poNumbers.length > 0 && soNumbers.length === 0) errorMsg = "Item is in active Purchase Orders";

        const error = new Error(errorMsg);
        (error as any).dependencies = dependencies;
        throw error;
      }

      await itemRepo.remove(item);

      const userId = (req as any).userId || null;
      try {
        await broadcastItemNotification(item, "deleted", userId);
      } catch (e) { console.error("Notification failed", e); }
    });

    res.json({ ok: true, message: "Item deleted successfully" });
  } catch (err: any) {
    console.error("Error deleting item:", err);
    // If it's a specific dependency error
    if (err.dependencies) {
      return res.status(400).json({ ok: false, message: "Item is in active use", dependencies: err.dependencies });
    }
    // Fallback for other constraints or errors
    if (err.message && err.message.includes("Item is used")) {
      return res.status(400).json({ ok: false, message: err.message });
    }
    if (err.statusCode === 409) {
      return res.status(409).json({ ok: false, message: err.message });
    }
    res.status(err.message === "Item not found" ? 404 : 500).json({ ok: false, message: err.message === "Item not found" ? "Item not found" : "Error deleting item" });
  }
};

/** Add already-uploaded files onto an item without replacing its other documents. */
export const appendItemAttachments = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }
    const incoming = parseAttachments(req.body?.paths ?? req.body?.attachments);
    if (!incoming.length) {
      return res.status(400).json({ ok: false, message: "No files to attach" });
    }
    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id } });
    if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

    item.attachments = dedupeAttachments([...(item.attachments || []), ...incoming]);
    await itemRepo.save(item);
    return res.json({ ok: true, attachments: item.attachments });
  } catch (err: any) {
    console.error("Error appending item attachments:", err);
    return res.status(500).json({ ok: false, message: "Failed to attach files to the item" });
  }
};

export const deleteItemAttachment = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }
    const { filePath } = req.body || {};
    if (!filePath || typeof filePath !== "string") {
      return res.status(400).json({ ok: false, message: "filePath is required" });
    }
    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id } });
    if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

    const current = parseAttachments(item.attachments);
    const updated = current ? current.filter((entry) => entry !== filePath) : [];
    item.attachments = updated;
    await itemRepo.save(item);

    if (filePath.startsWith("/uploads/")) {
      const resolved = resolveUploadOnDisk(filePath);
      if (resolved) {
        fs.unlinkSync(resolved);
      }
    }

    return res.json({ ok: true, attachments: updated });
  } catch (err: any) {
    console.error("Error deleting item attachment:", err);
    return res.status(500).json({ ok: false, message: "Failed to delete attachment" });
  }
};

export const getItemCertificationRaw = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }
    const filePath = String(req.query.path || "");
    if (!filePath || typeof filePath !== "string") {
      return res.status(400).json({ ok: false, message: "path is required" });
    }
    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id } });
    if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

    const certifications = normalizeItemFileList(item.certifications);
    const hasPath = certifications.some(c => {
      const p = (typeof c === 'object' && c !== null) ? c.path : c;
      return p === filePath;
    });

    if (!hasPath) {
      return res.status(403).json({ ok: false, message: "Certification not found on item" });
    }

    if (!filePath.startsWith("/uploads/")) {
      return res.status(400).json({ ok: false, message: "Invalid certification path" });
    }

    const resolved = resolveUploadOnDisk(filePath);
    if (!resolved) {
      return res.status(404).json({ ok: false, message: "File not found" });
    }

    const ext = path.extname(resolved).toLowerCase();
    const mime =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".png"
          ? "image/png"
          : ext === ".jpg" || ext === ".jpeg"
            ? "image/jpeg"
            : "application/octet-stream";
    res.setHeader("Content-Type", mime);
    return res.sendFile(resolved);
  } catch (err: any) {
    console.error("Error fetching certification file:", err);
    return res.status(500).json({ ok: false, message: "Failed to load certification" });
  }
};

export const addItemCertification = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }
    if (!req.file) {
      return res.status(400).json({ ok: false, message: "No file uploaded" });
    }
    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id } });
    if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

    const { notes } = req.body || {};
    const filePath = `/uploads/items and inventory/${req.file.filename}`;
    const current = normalizeItemFileList(item.certifications);

    // New structured format
    const newEntry = {
      path: filePath,
      notes: notes || "",
      uploadedAt: new Date()
    };

    const updated = [...current, newEntry];
    item.certifications = updated;
    await itemRepo.save(item);

    return res.json({ ok: true, certifications: updated, filePath });
  } catch (err: any) {
    console.error("Error adding item certification:", err);
    return res.status(500).json({ ok: false, message: "Failed to add certification" });
  }
};

export const updateItemCertificationNotes = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const index = Number(req.params.index);
    if (Number.isNaN(id) || Number.isNaN(index)) {
      return res.status(400).json({ ok: false, message: "Invalid parameters" });
    }

    const { notes, status } = req.body || {};
    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id } });
    if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

    const certifications = normalizeItemFileList(item.certifications);
    if (index < 0 || index >= certifications.length) {
      return res.status(400).json({ ok: false, message: "Invalid index" });
    }

    const cert = certifications[index];
    if (typeof cert === 'string') {
      // Migrate old string record to object
      certifications[index] = {
        path: cert,
        notes: notes !== undefined ? notes : "",
        status: status !== undefined ? status : "pending",
        uploadedAt: new Date()
      };
    } else if (typeof cert === 'object' && cert !== null) {
      if (notes !== undefined) cert.notes = notes;
      if (status !== undefined) cert.status = status;
    }

    item.certifications = certifications;
    await itemRepo.save(item);
    return res.json({ ok: true, certifications });
  } catch (err) {
    console.error("Error updating certification notes:", err);
    res.status(500).json({ ok: false, message: "Failed to update notes" });
  }
};

export const deleteItemCertification = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }
    const { filePath } = req.body || {};
    if (!filePath || typeof filePath !== "string") {
      return res.status(400).json({ ok: false, message: "filePath is required" });
    }
    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id } });
    if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

    const current = normalizeItemFileList(item.certifications);
    const updated = current.filter((entry) => {
      const path = (typeof entry === 'object' && entry !== null) ? entry.path : entry;
      return path !== filePath;
    });
    item.certifications = updated;
    await itemRepo.save(item);

    if (filePath.startsWith("/uploads/")) {
      const resolved = resolveUploadOnDisk(filePath);
      if (resolved) {
        fs.unlinkSync(resolved);
      }
    }

    return res.json({ ok: true, certifications: updated });
  } catch (err: any) {
    console.error("Error deleting item certification:", err);
    return res.status(500).json({ ok: false, message: "Failed to delete certification" });
  }
};

export const getItemAttachmentRaw = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }
    const filePath = String(req.query.path || "");
    if (!filePath || typeof filePath !== "string") {
      return res.status(400).json({ ok: false, message: "path is required" });
    }
    const normalizedPath = normalizeUploadUrlPath(filePath);
    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id } });
    if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

    const attachments = parseAttachments(item.attachments) || [];
    const norm = (p: string) => normalizeUploadUrlPath(p);
    const wanted = norm(normalizedPath);
    const onItem =
      attachments.some((a) => norm(a) === wanted) ||
      (item.itemImage && norm(item.itemImage) === wanted);
    if (!onItem) {
      return res.status(403).json({ ok: false, message: "Attachment not found on item" });
    }

    if (!normalizedPath.startsWith("/uploads/")) {
      return res.status(400).json({ ok: false, message: "Invalid attachment path" });
    }

    const resolved =
      resolveUploadOnDisk(normalizedPath) ||
      resolveUploadOnDisk(filePath) ||
      (() => {
        const base = path.basename(normalizedPath.split("?")[0] || "");
        if (!base) return null;
        return (
          resolveUploadOnDisk(`/uploads/items and inventory/${base}`) ||
          resolveUploadOnDisk(`/uploads/misc/${base}`)
        );
      })();
    if (!resolved) {
      console.warn(
        `[getItemAttachmentRaw] missing on disk item=${id} path=${normalizedPath} roots=${getUploadReadRoots().join(",")}`
      );
      return res.status(404).json({ ok: false, message: "File not found" });
    }

    const ext = path.extname(resolved).toLowerCase();
    const mime =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".png"
          ? "image/png"
          : ext === ".jpg" || ext === ".jpeg"
            ? "image/jpeg"
            : ext === ".webp"
              ? "image/webp"
              : ext === ".gif"
                ? "image/gif"
                : "application/octet-stream";

    const fileBuffer = fs.readFileSync(resolved);
    const fileName = path.basename(resolved);
    const inline =
      req.query.inline === "1" ||
      req.query.inline === "true" ||
      String(req.query.mode || "") === "inline";
    const download =
      req.query.download === "1" ||
      req.query.download === "true" ||
      String(req.query.mode || "") === "download";
    const asJson =
      req.query.format === "json" ||
      req.query.format === "base64" ||
      String(req.query.mode || "") === "json";
    // Browser <img src> / PDF iframe need raw bytes — default to inline for image/pdf
    const isPreviewable = mime.startsWith("image/") || mime === "application/pdf";

    if (download || inline || (isPreviewable && !asJson)) {
      res.setHeader("Content-Type", mime);
      res.setHeader(
        "Content-Disposition",
        `${download ? "attachment" : "inline"}; filename="${fileName}"`
      );
      return res.send(fileBuffer);
    }

    const base64 = fileBuffer.toString("base64");
    return res.json({ ok: true, mime, data: base64 });
  } catch (err: any) {
    console.error("Error fetching attachment:", err);
    return res.status(500).json({ ok: false, message: "Failed to load attachment" });
  }
};

/**
 * GET Items Summary (for summary cards)
 * GET /api/items/summary
 */
export const getItemsSummary = async (req: Request, res: Response) => {
  try {
    const itemRepo = AppDataSource.getRepository(Item);
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);

    // Make / Items catalog: manufactured rows only (no inventory-category stock)
    const makeItems = await itemRepo
      .createQueryBuilder("item")
      .where("item.item_type IN (:...makeTypes)", { makeTypes: [...MAKE_ITEM_TYPES] })
      .andWhere("COALESCE(item.is_group, 0) = 0")
      .andWhere("(item.inventory_category IS NULL OR TRIM(item.inventory_category) = '')")
      .getCount();

    // Count items: Buy includes "Buy Sell", "Buy Only", and "Buy Lot Tracked"
    const buyItems = await itemRepo.count({
      where: { item_type: In(["Buy Sell", "Buy Only", "Buy Lot Tracked"]), isGroup: false },
    });

    // Count items: Sell includes "Make Sell" and "Buy Sell"
    const sellItems = await itemRepo.count({
      where: { item_type: In(["Make Sell", "Buy Sell"]), isGroup: false },
    });

    const draftItems = await itemRepo.count({ where: { status: "Draft", isGroup: false } });
    const archivedItems = await itemRepo.count({ where: { status: "Archived", isGroup: false } });

    // Calculate total values - get all items with their inventory
    const makeItemsList = await itemRepo
      .createQueryBuilder("item")
      .where("item.item_type IN (:...makeTypes)", { makeTypes: [...MAKE_ITEM_TYPES] })
      .andWhere("COALESCE(item.is_group, 0) = 0")
      .andWhere("(item.inventory_category IS NULL OR TRIM(item.inventory_category) = '')")
      .getMany();

    const buyItemsList = await itemRepo.find({
      where: { item_type: In(["Buy Sell", "Buy Only", "Buy Lot Tracked"]), isGroup: false },
    });

    const sellItemsList = await itemRepo.find({
      where: { item_type: In(["Make Sell", "Buy Sell"]), isGroup: false },
    });

    // Calculate values with inventory
    let makeValue = 0;
    for (const item of makeItemsList) {
      const inventory = await inventoryRepo.findOne({
        where: { itemId: item.id, locationId: IsNull() },
      });
      const qty = inventory?.quantityOnHand || 0;
      const price = item.default_unit_price || item.perUnitPrice || 0;
      makeValue += price * qty;
    }

    let buyValue = 0;
    for (const item of buyItemsList) {
      const inventory = await inventoryRepo.findOne({
        where: { itemId: item.id, locationId: IsNull() },
      });
      const qty = inventory?.quantityOnHand || 0;
      const price = item.default_unit_price || item.perUnitPrice || 0;
      buyValue += price * qty;
    }

    let sellValue = 0;
    for (const item of sellItemsList) {
      const inventory = await inventoryRepo.findOne({
        where: { itemId: item.id, locationId: IsNull() },
      });
      const qty = inventory?.quantityOnHand || 0;
      const price = item.default_unit_price || item.perUnitPrice || 0;
      sellValue += price * qty;
    }

    res.json({
      ok: true,
      summary: {
        make: { count: makeItems, value: makeValue },
        buy: { count: buyItems, value: buyValue },
        sell: { count: sellItems, value: sellValue },
        draft: { count: draftItems },
        archived: { count: archivedItems },
      },
    });
  } catch (err) {
    console.error("Error fetching items summary:", err);
    res.status(500).json({ ok: false, message: "Error fetching items summary" });
  }
};

/**
 * GET Item Inventory Details
 * GET /api/items/inventory/:itemId
 */
export const getItemInventory = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    console.log(`[ItemInventory] Fetching inventory for item ID: ${itemId}`);
    const itemRepo = AppDataSource.getRepository(Item);
    const catalogItem = await itemRepo.findOne({ where: { id: itemId } });
    if (!catalogItem) {
      return res.status(404).json({ ok: false, message: "Item not found" });
    }
    if (isInventoryGroupParent(catalogItem)) {
      return res.status(400).json({ ok: false, message: GROUP_PARENT_NO_STOCK_MESSAGE });
    }

    await AppDataSource.transaction(async (manager) => {
      await InventoryService.detachBlankPoReceiptsFromWarehouse(manager, [itemId]);
    });
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);
    const transactionRepo = AppDataSource.getRepository(ItemTransaction);

    const inventory = await inventoryRepo.findOne({
      where: { itemId, locationId: IsNull() }, // Default location
      relations: ["item"],
    });

    if (!inventory) {
      console.log(`[ItemInventory] No inventory found for item ${itemId}, creating default`);
      // Create default inventory if it doesn't exist
      const newInventory = inventoryRepo.create({
        itemId,
        quantityOnHand: 0,
        quantityAvailable: 0,
        quantityReserved: 0,
        quantityIncoming: 0,
        quantityDemand: 0,
      });
      await inventoryRepo.save(newInventory);
      console.log(`[ItemInventory] Created default inventory for item ${itemId}:`, newInventory);
      return res.json({
        ok: true,
        inventory: {
          ...newInventory,
          reorderLevel: catalogItem.minimum_stock_level ?? 0,
          restockLevel: catalogItem.maximum_stock_level ?? 0,
          totalPieces: 0,
          warehousePieces: 0,
          freeIssuePieces: 0,
          freeIssueAvailable: 0,
          freeIssueAllocated: 0,
          inventoryCode: `INV#${String(newInventory.id).padStart(4, "0")}`,
          inventoryValue: 0,
        },
        transactions: [],
        freeIssueGrns: [],
      });
    }

    const transactions = await transactionRepo.find({
      where: { itemId },
      order: { transactionDate: "DESC" },
      take: 50,
    });

    console.log(`[ItemInventory] Returning inventory for item ${itemId}:`, {
      quantityOnHand: inventory.quantityOnHand,
      quantityAvailable: inventory.quantityAvailable,
      quantityReserved: inventory.quantityReserved,
      quantityIncoming: inventory.quantityIncoming,
      quantityDemand: inventory.quantityDemand,
    });

    const ownershipBreakdownMap = await getInventoryOwnershipBreakdown([itemId]);
    const ownership = ownershipBreakdownMap.get(itemId);
    const freeIssueGrns = await getFreeIssueGrnDetails(itemId);

    // Customer-owned free-issue stock sits in on-hand but is never free for general use.
    // "Available" must only count our own warehouse stock (as the Pieces Breakdown does).
    const freeIssueTotal = (ownership?.freeIssueAvailable ?? 0) + (ownership?.freeIssueAllocated ?? 0);
    const generalAvailable = Math.max(
      0,
      Math.min(
        Number(inventory.quantityAvailable || 0) - freeIssueTotal,
        ownership?.warehouseAvailable ?? Number(inventory.quantityAvailable || 0)
      )
    );

    res.json({
      ok: true,
      inventory: {
        ...inventory,
        quantityAvailable: generalAvailable,
        reorderLevel: catalogItem.minimum_stock_level ?? 0,
        restockLevel: catalogItem.maximum_stock_level ?? 0,
        totalPieces: ownership?.totalPieces ?? 0,
        warehousePieces: ownership?.warehouseAvailable ?? 0,
        freeIssuePieces: (ownership?.freeIssueAvailable ?? 0) + (ownership?.freeIssueAllocated ?? 0),
        freeIssueAvailable: ownership?.freeIssueAvailable ?? 0,
        freeIssueAllocated: ownership?.freeIssueAllocated ?? 0,
        inventoryCode: `INV#${String(inventory.id).padStart(4, "0")}`,
        inventoryValue: (inventory.quantityOnHand || 0) * (parseFloat(String(inventory.item?.perUnitPrice || 0)) || 0),
      },
      transactions,
      freeIssueGrns,
    });
  } catch (err) {
    console.error("[ItemInventory] Error fetching item inventory:", err);
    res.status(500).json({ ok: false, message: "Error fetching item inventory" });
  }
};

/** Sum received_qty on all GRN lines per purchase order line (open PO remaining = ordered − this). */
async function sumReceivedQtyByPoItemIds(poItemIds: number[]): Promise<Map<number, number>> {
  if (!poItemIds.length) return new Map();
  const griRepo = AppDataSource.getRepository(GoodsReceiptItem);
  const raw = await griRepo
    .createQueryBuilder("gri")
    .select("gri.poItemId", "poItemId")
    .addSelect("COALESCE(SUM(gri.receivedQty), 0)", "sumQty")
    .where("gri.poItemId IN (:...ids)", { ids: poItemIds })
    .groupBy("gri.poItemId")
    .getRawMany();
  const m = new Map<number, number>();
  for (const r of raw) {
    const id = Number((r as any).poItemId);
    if (!Number.isNaN(id)) m.set(id, Number((r as any).sumQty) || 0);
  }
  return m;
}

/** Latest "expected by" from partial GRN lines (user-set per part), most recent GRN first. */
async function latestExpectedRemainingByPoItemIds(poItemIds: number[]): Promise<Map<number, string>> {
  if (!poItemIds.length) return new Map();
  const griRepo = AppDataSource.getRepository(GoodsReceiptItem);
  const lines = await griRepo
    .createQueryBuilder("gri")
    .innerJoin("gri.goodsReceipt", "gr")
    .where("gri.poItemId IN (:...ids)", { ids: poItemIds })
    .andWhere("gri.expectedRemainingDate IS NOT NULL")
    .orderBy("gr.createdAt", "DESC")
    .addOrderBy("gri.id", "DESC")
    .getMany();
  const m = new Map<number, string>();
  for (const line of lines) {
    const pid = line.poItemId;
    if (pid == null || m.has(pid)) continue;
    const ed = line.expectedRemainingDate;
    if (ed) m.set(pid, String(ed).slice(0, 10));
  }
  return m;
}

/**
 * GET Expected Supply/Demand for Item
 * GET /api/items/expected-supply/:itemId
 */
export const getExpectedSupply = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    console.log(`[ExpectedSupply] Fetching expected supply for item ID: ${itemId}`);
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);
    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
    const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);

    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id: itemId } });

    const inventory = await inventoryRepo.findOne({
      where: [{ itemId, locationId: IsNull() }, { itemId }],
      order: { quantityOnHand: "DESC" },
    });

    console.log(`[ExpectedSupply] Inventory found:`, inventory ? {
      quantityOnHand: inventory.quantityOnHand,
      quantityReserved: inventory.quantityReserved,
    } : 'null');

    // Get pending sales orders (demand)
    // IMPORTANT: Exclude "In Progress" status because those jobs are already running and fulfilling demand
    console.log(`[ExpectedSupply] Fetching sales orders for item ${itemId}`);
    const pendingSOItems = await soItemRepo
      .createQueryBuilder("soi")
      .leftJoin("soi.salesOrder", "so")
      .where("soi.item_id = :itemId", { itemId })
      .andWhere("so.status NOT IN (:...statuses)", { statuses: ["Completed", "Cancelled", "In Progress"] })
      .getMany();

    console.log(`[ExpectedSupply] Found ${pendingSOItems.length} pending sales order items for item ${itemId} (excluding In Progress)`);



    // Get production job demand (use BOM explosion for components)
    console.log(`[ExpectedSupply] Calculating job demand for item ${itemId}`);
    const jobDemandResult = await BOMExplosionService.getTotalComponentDemand(itemId);
    const jobDemandTotal = jobDemandResult.totalDemand || 0;
    console.log(`[ExpectedSupply] Job demand total: ${jobDemandTotal}`);

    // Get production job demand for this item as parent (when SO item is not linked or to reflect make-item demand)
    let jobParentDemandTotal = 0;
    try {
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const jobsForParent = await jobRepo.find({
        where: {
          item: {
            itemId, // SalesOrderItem.itemId points to catalog item
          } as any,
          status: In(["Active", "In Progress"]) as any,
        },
        relations: ["item"],
      });
      jobParentDemandTotal = jobsForParent.reduce((sum, j) => sum + (j.ordered_qty || 0), 0);
    } catch (err) {
      console.warn("[ExpectedSupply] job parent demand lookup failed:", err);
    }

    // Open PO supply: Ordered or partially received (remaining qty still incoming)
    const pendingPOItems = await poItemRepo
      .createQueryBuilder("poi")
      .leftJoinAndSelect("poi.purchaseOrder", "po")
      .where("poi.item_id = :itemId", { itemId })
      .andWhere("po.status IN (:...poStatuses)", { poStatuses: ["Ordered", "Partially Received"] })
      .getMany();

    const poItemIds = pendingPOItems.map((p) => p.id);
    const receivedByPoItem = await sumReceivedQtyByPoItemIds(poItemIds);
    const grnExpectedByPoItem = await latestExpectedRemainingByPoItemIds(poItemIds);

    type OpenPoLine = { poi: PurchaseOrderItem; remaining: number; expected: string | null };
    const openPoLines: OpenPoLine[] = [];
    for (const poi of pendingPOItems) {
      const ordered = Number(poi.orderQuantity || 0);
      const got = receivedByPoItem.get(poi.id) ?? 0;
      const remaining = Math.max(0, ordered - got);
      if (remaining <= 0) continue;
      const fromGrn = grnExpectedByPoItem.get(poi.id) ?? null;
      const fromPoi =
        poi.expectedReceiveDate != null ? String(poi.expectedReceiveDate).slice(0, 10) : null;
      const expected =
        fromGrn && /^\d{4}-\d{2}-\d{2}$/.test(fromGrn)
          ? fromGrn
          : fromPoi && /^\d{4}-\d{2}-\d{2}$/.test(fromPoi)
            ? fromPoi
            : null;
      openPoLines.push({ poi, remaining, expected });
    }

    const soDemand = pendingSOItems.reduce((sum, item) => sum + (item.quantity || 0), 0);
    const demand = soDemand + jobDemandTotal + jobParentDemandTotal;
    const incoming = openPoLines.reduce((sum, x) => sum + x.remaining, 0);
    let onHand = Number(inventory?.quantityOnHand || 0);
    let reserved = Number(inventory?.quantityReserved || 0);
    const groupRollup = item && isInventoryGroupParent(item)
      ? await getGroupParentInventoryRollup(itemId)
      : null;
    let availableFromInv = Number(inventory?.quantityAvailable || 0);
    if (groupRollup) {
      onHand = groupRollup.onHand;
      reserved = groupRollup.reserved;
      availableFromInv = groupRollup.available;
    }
    const availableInventory = Math.max(onHand + reserved, availableFromInv + reserved, onHand);
    const shortage = Math.max(0, demand - (availableInventory + incoming));
    const hasSufficientStock = shortage <= 0;

    console.log(`[ExpectedSupply] Calculated values for item ${itemId}:`, {
      soDemand,
      jobDemandTotal,
      jobParentDemandTotal,
      demand,
      incoming,
      onHand,
      reserved,
      availableInventory,
      shortage,
    });

    // Expected supply graph: phase in remaining PO qty and phase out SO/Job demand by month using actual dates
    const base = new Date();
    const pad2 = (n: number) => String(n).padStart(2, "0");
    const defaultYm = `${base.getFullYear()}-${pad2(base.getMonth() + 1)}`;

    const monthlyIncoming = new Map<string, number>();
    for (const line of openPoLines) {
      let ym = defaultYm;
      if (line.expected && /^\d{4}-\d{2}-\d{2}$/.test(line.expected)) {
        ym = line.expected.slice(0, 7);
      }
      monthlyIncoming.set(ym, (monthlyIncoming.get(ym) ?? 0) + line.remaining);
    }

    const monthlyDemand = new Map<string, number>();

    // Map Sales Order item demand by delivery due date / order date
    for (const soi of pendingSOItems) {
      let ym = defaultYm;
      const dueDate = soi.delivery_due_date || soi.ordered_date;
      if (dueDate && /^\d{4}-\d{2}-\d{2}$/.test(String(dueDate).slice(0, 10))) {
        ym = String(dueDate).slice(0, 7);
      }
      monthlyDemand.set(ym, (monthlyDemand.get(ym) ?? 0) + (soi.quantity || 0));
    }

    // Map BOM component job demand by job due date / start date
    if (jobDemandResult?.demandSources) {
      for (const src of jobDemandResult.demandSources) {
        let ym = defaultYm;
        const dDate = src.dueDate || src.startDate;
        if (dDate && /^\d{4}-\d{2}-\d{2}$/.test(String(dDate).slice(0, 10))) {
          ym = String(dDate).slice(0, 7);
        }
        monthlyDemand.set(ym, (monthlyDemand.get(ym) ?? 0) + (src.quantity || 0));
      }
    }

    const graphData: { date: string; quantity: number }[] = [];
    let projectedQuantity = availableInventory;

    for (let i = 0; i < 6; i++) {
      const dt = new Date(base.getFullYear(), base.getMonth() + i, 1);
      const ym = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;

      const addIn = monthlyIncoming.get(ym) ?? 0;
      const subOut = monthlyDemand.get(ym) ?? 0;

      projectedQuantity = Math.max(0, projectedQuantity + addIn - subOut);

      graphData.push({
        date: `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`,
        quantity: Math.round(projectedQuantity),
      });
    }

    res.json({
      ok: true,
      onHand: inventory?.quantityOnHand || 0,
      reserved: reserved,
      available: availableInventory, // Available = on-hand + reserved
      availableForNew: onHand, // On-hand only (not reserved) for new allocations
      incoming,
      demand,
      graphData,
      supplyDemand: [
        ...openPoLines.map(({ poi, remaining, expected }) => {
          const po = (poi as any).purchaseOrder;
          const created = po?.createdDate;
          const orderDate =
            created instanceof Date
              ? created.toISOString().split("T")[0]
              : created
                ? String(created).slice(0, 10)
                : null;
          return {
            source: `PO#${String(poi.poId).padStart(5, "0")}`,
            qtyChange: remaining,
            status: po?.status || "Pending",
            orderDate,
            expected,
          };
        }),
        ...pendingSOItems.map(soi => ({
          source: (soi as any).salesOrder?.sales_order_number || `SO-${(soi as any).salesOrder?.id || soi.id}`,
          qtyChange: -soi.quantity,
          status: (soi as any).salesOrder?.status || "Pending",
          orderDate: soi.ordered_date || null,
          expected: soi.delivery_due_date || null,
        })),
        ...jobDemandResult.demandSources.map(src => ({
          source: `JOB-${src.sourceId}`,
          qtyChange: -src.quantity,
          status: "Job",
          orderDate: src.startDate || null,
          expected: src.dueDate || null,
        }))
      ],
      sufficiency: {
        hasSufficientStock,
        shortage,
      }
    });
  } catch (err) {
    console.error("Error calculating expected supply:", err);
    res.status(500).json({ ok: false, message: "Error calculating expected supply" });
  }
};

/**
 * GET Item Order Status (for suggestions)
 * GET /api/items/:itemId/order-status
 */
export const getItemOrderStatus = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
    const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
    const quoteItemRepo = AppDataSource.getRepository(QuotationItem);

    const [hasSalesOrders, hasPurchaseOrders, hasQuotations] = await Promise.all([
      soItemRepo.count({ where: { itemId } }),
      poItemRepo.count({ where: { itemId } }),
      quoteItemRepo.count({ where: { itemId } }),
    ]);

    res.json({
      ok: true,
      hasSalesOrders: hasSalesOrders > 0,
      hasPurchaseOrders: hasPurchaseOrders > 0,
      hasQuotations: hasQuotations > 0,
    });
  } catch (err) {
    console.error("Error checking item order status:", err);
    res.status(500).json({ ok: false, message: "Error checking item order status" });
  }
};

/**
 * GET All Items with Inventory (for main list)
 * GET /api/items/all-with-inventory
 */
/**
 * GET Sales Orders for Item
 * GET /api/items/:itemId/sales-orders
 */
export const getItemSalesOrders = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    console.log(`[ItemSalesOrders] Fetching sales orders for item ID: ${itemId}`);
    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);

    // Use query builder to handle nullable itemId properly
    // Also check by item title/subtitle in case item_id is not set
    const salesOrderItems = await soItemRepo
      .createQueryBuilder("soi")
      .leftJoinAndSelect("soi.salesOrder", "so")
      .leftJoinAndSelect("so.customer", "customer")
      .where("soi.item_id = :itemId", { itemId })
      .orderBy("soi.id", "DESC")
      .getMany();

    console.log(`[ItemSalesOrders] Found ${salesOrderItems.length} sales order items by item_id for item ${itemId}`);



    const salesOrders = salesOrderItems.map(soi => ({
      id: soi.salesOrder.id,
      salesOrderNumber: soi.salesOrder.sales_order_number,
      customerName: soi.salesOrder.customer_name || soi.salesOrder.customer?.customerName || "N/A",
      // Keep canonical SO lifecycle status for filtering; expose fulfillment as display hints.
      status: soi.salesOrder.status,
      displayStatus:
        soi.salesOrder.shipped_status === "shipped"
          ? "Shipped"
          : soi.reserve_qty && soi.reserve_qty > 0
            ? "Reserved"
            : soi.salesOrder.status,
      orderDate: soi.ordered_date || soi.salesOrder.created_at || new Date(),
      deliveryDate: soi.delivery_due_date,
      itemQuantity: soi.quantity,
      reservedQuantity: soi.reserve_qty || 0,
      fulfillmentMode: soi.fulfillment_mode || null,
      itemPrice: soi.price,
      itemTotal: soi.total,
      orderTotal: soi.salesOrder.total_amount,
      salesOrderItemId: soi.id,
    }));

    console.log(`[ItemSalesOrders] Returning ${salesOrders.length} sales orders for item ${itemId}`);
    res.json({ ok: true, salesOrders });
  } catch (err) {
    console.error("[ItemSalesOrders] Error fetching item sales orders:", err);
    res.status(500).json({ ok: false, message: "Error fetching sales orders" });
  }
};

/**
 * GET Purchase Orders for Item
 * GET /api/items/:itemId/purchase-orders
 */
export const getItemPurchaseOrders = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
    const purchaseOrderItems = await poItemRepo.find({
      where: { itemId },
      relations: ["purchaseOrder", "purchaseOrder.vendor"],
      order: { id: "DESC" },
    });

    const purchaseOrders = purchaseOrderItems.map(poi => ({
      id: poi.purchaseOrder.id,
      purchaseOrderNumber: poi.purchaseOrder.poNumber || `PO#${String(poi.purchaseOrder.id).padStart(5, "0")}`,
      vendorName: poi.purchaseOrder.vendor?.vendorName || "N/A",
      status: poi.purchaseOrder.status,
      orderDate: poi.purchaseOrder.createdDate || poi.purchaseOrder.createdAt || new Date(),
      expectedReceiveDate: poi.expectedReceiveDate,
      itemQuantity: poi.orderQuantity,
      itemPieces: poi.pieces,
      itemPrice: poi.unitPrice,
      itemSubtotal: poi.subtotal,
      orderTotal: (parseFloat(String(poi.purchaseOrder.discount || '0')) + parseFloat(String(poi.purchaseOrder.tax || '0')) + parseFloat(String(poi.subtotal || '0'))).toFixed(2),
      purchaseOrderItemId: poi.id,
    }));

    res.json({ ok: true, purchaseOrders });
  } catch (err) {
    console.error("Error fetching item purchase orders:", err);
    res.status(500).json({ ok: false, message: "Error fetching purchase orders" });
  }
};

/**
 * GET Quotations for Item
 * GET /api/items/:itemId/quotations
 */
export const getItemQuotations = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const quoteItemRepo = AppDataSource.getRepository(QuotationItem);
    const quoteItems = await quoteItemRepo.find({
      where: { itemId },
      relations: ["quotation"],
      order: { id: "DESC" },
    });

    const quotations = quoteItems.map((qi) => ({
      id: qi.quotation?.id,
      quotationNumber: qi.quotation?.quotation_number || `Q-${qi.quotation?.id}`,
      customerName: qi.quotation?.customer_name || "N/A",
      status: qi.quotation?.status || "Pending",
      quotedDate: qi.quotation?.quoted_date || qi.quotation?.createdAt || null,
      expirationDate: qi.quotation?.expiration_date || null,
      itemQuantity: qi.quantity,
      itemPrice: qi.price,
      itemTotal: qi.total ?? (qi.quantity || 0) * (qi.price || 0),
      quotationItemId: qi.id,
    }));

    res.json({ ok: true, quotations });
  } catch (err) {
    console.error("Error fetching item quotations:", err);
    res.status(500).json({ ok: false, message: "Error fetching quotations" });
  }
};

/**
 * GET Item History (Purchase Orders, Jobs, Sales Orders)
 * GET /api/items/:itemId/history
 */
export const getItemHistory = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id: itemId } });
    if (!item) {
      return res.status(404).json({ ok: false, message: "Item not found" });
    }

    const isBuyItem = item.item_type === 'Buy Only' || item.item_type === 'Buy Sell' || item.item_type === 'Buy Lot Tracked';
    const isMakeItem = isItemLike(item);

    const sourceTable: Array<{
      source: string;
      change: number;
      status: string;
      date: string | null;
      expectedOnHand?: number;
      type: "PO" | "Job" | "SO";
      sourceId?: number;
    }> = [];

    // Get Purchase Orders (for Buy items)
    if (isBuyItem) {
      try {
        const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
        const distinctPOIds = await poItemRepo
          .createQueryBuilder("poi")
          .select("DISTINCT poi.po_id", "poId")
          .where("poi.item_id = :itemId", { itemId })
          .getRawMany();

        const poIds = distinctPOIds.map((row: any) => row.poId).filter((id: any) => id != null);

        if (poIds.length > 0) {
          const PurchaseOrderRepo = AppDataSource.getRepository(PurchaseOrder);
          const purchaseOrders = await PurchaseOrderRepo
            .createQueryBuilder("po")
            .leftJoinAndSelect("po.items", "items", "items.item_id = :itemId", { itemId })
            .leftJoinAndSelect("po.vendor", "vendor")
            .where("po.id IN (:...poIds)", { poIds })
            .orderBy("po.updatedAt", "DESC")
            .getMany();

          purchaseOrders.forEach((po: any) => {
            if (!po || !po.id) return;

            let totalQuantity = 0;
            let earliestExpected: string | null = null;
            if (po.items && Array.isArray(po.items)) {
              po.items.forEach((poItem: any) => {
                if (poItem && (poItem.itemId === itemId || poItem.item_id === itemId) && poItem.orderQuantity) {
                  totalQuantity += Number(poItem.orderQuantity) || 0;
                  const erd = poItem.expectedReceiveDate || poItem.expected_receive_date;
                  if (erd) {
                    const y = String(erd).slice(0, 10);
                    if (/^\d{4}-\d{2}-\d{2}$/.test(y) && (!earliestExpected || y < earliestExpected)) {
                      earliestExpected = y;
                    }
                  }
                }
              });
            }

            if (totalQuantity > 0) {
              const dateForRow =
                earliestExpected ||
                (po.createdDate ? new Date(po.createdDate).toISOString().split("T")[0] : null);
              sourceTable.push({
                source: po.poNumber || `PO#${String(po.id).padStart(5, "0")}`,
                change: totalQuantity,
                status: po.status || "Unknown",
                date: dateForRow,
                type: "PO",
                sourceId: po.id,
              });
            }
          });
        }
      } catch (err: any) {
        console.error("[ItemHistory] Error fetching purchase orders:", err);
      }

      // Get Jobs for Buy items (if any exist)
      // Jobs are linked through SalesOrderItem, so we need to join through that
      try {
        const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
        const jobs = await jobRepo
          .createQueryBuilder("job")
          .leftJoinAndSelect("job.item", "soItem")
          .where("soItem.item_id = :itemId", { itemId: itemId })
          .getMany();

        jobs.forEach((job: any) => {
          if (!job || !job.id) return;
          sourceTable.push({
            source: `Job #${job.job_number || job.id}`,
            change: -(job.ordered_qty || 0),
            status: job.status || "Not Started",
            date: job.due_date || (job.created_at ? new Date(job.created_at).toISOString() : null),
            type: "Job",
            sourceId: job.id,
          });
        });
      } catch (err: any) {
        console.error("[ItemHistory] Error fetching jobs:", err);
      }
    }

    // Get Sales Orders and Production Jobs (for Make Sell items)
    if (isMakeItem) {
      try {
        console.log(`[ItemHistory] Fetching sales orders for Make item ${itemId}`);
        const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
        const salesOrderItems = await soItemRepo
          .createQueryBuilder("soi")
          .leftJoinAndSelect("soi.salesOrder", "so")
          .where("soi.item_id = :itemId", { itemId })
          .orderBy("soi.id", "DESC")
          .getMany();

        console.log(`[ItemHistory] Found ${salesOrderItems.length} sales order items by item_id for item ${itemId}`);



        salesOrderItems.forEach((soi: any) => {
          if (!soi) {
            console.warn(`[ItemHistory] Skipping null sales order item`);
            return;
          }
          if (!soi.salesOrder) {
            console.warn(`[ItemHistory] Sales order item ${soi.id} has no salesOrder relation`);
            return;
          }
          const soNumber = soi.salesOrder.sales_order_number || `SO-${soi.salesOrder.id}`;
          const quantity = soi.quantity || 0;
          const status = soi.salesOrder.status || "Pending";
          console.log(`[ItemHistory] Adding sales order to source table:`, {
            source: soNumber,
            quantity: quantity,
            status: status,
            salesOrderId: soi.salesOrder.id,
            salesOrderItemId: soi.id,
            itemId: soi.itemId,
            itemTitle: soi.itemTitle,
          });
          sourceTable.push({
            source: soNumber,
            change: -quantity,
            status: status,
            date: soi.ordered_date || soi.salesOrder.created_at?.toString() || null,
            type: "SO",
            sourceId: soi.salesOrder.id,
          });
        });

        console.log(`[ItemHistory] Added ${salesOrderItems.length} sales orders to source table`);
      } catch (err: any) {
        console.error("[ItemHistory] Error fetching sales orders:", err);
      }

      // Get Production Jobs for Make Sell items
      // Jobs are linked through SalesOrderItem, so we need to join through that
      try {
        const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
        let jobs;
        try {
          jobs = await jobRepo
            .createQueryBuilder("job")
            .leftJoinAndSelect("job.item", "soItem")
            .where("soItem.item_id = :itemId", { itemId: itemId })
            .andWhere("(job.job_type IS NULL OR job.job_type = :productionType)", { productionType: "Production" })
            .getMany();
        } catch (err: any) {
          // Fallback if job_type column doesn't exist
          jobs = await jobRepo
            .createQueryBuilder("job")
            .leftJoinAndSelect("job.item", "soItem")
            .where("soItem.item_id = :itemId", { itemId: itemId })
            .getMany();
        }

        jobs.forEach((job: any) => {
          if (!job || !job.id) return;
          sourceTable.push({
            source: `Job #${job.job_number || job.id}`,
            change: -(job.ordered_qty || 0),
            status: job.status || "Not Started",
            date: job.due_date || (job.created_at ? new Date(job.created_at).toISOString() : null),
            type: "Job",
            sourceId: job.id,
          });
        });
      } catch (err: any) {
        console.error("[ItemHistory] Error fetching production jobs:", err);
      }
    }

    // Sort by date
    sourceTable.sort((a, b) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return new Date(a.date).getTime() - new Date(b.date).getTime();
    });

    /** GRN lines for this catalog item (goods received for this item_id), one row per GRN with summed qty */
    const grnTable: Array<{
      grnId: number;
      grnNumber: string;
      lotNumber: string | null;
      receivedQty: number;
      acceptedQty: number;
      receivedDate: string | null;
      /** Latest "expected by" on a GRN line for this item (partial receipts). */
      expectedRemainingDate: string | null;
      status: string;
      poId: number;
      poNumber: string;
    }> = [];

    try {
      const griRepo = AppDataSource.getRepository(GoodsReceiptItem);
      const lines = await griRepo.find({
        where: { itemId },
        relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
        order: { id: "DESC" },
      });
      const byGrn = new Map<
        number,
        {
          grnId: number;
          grnNumber: string;
          lotNumber: string | null;
          receivedQty: number;
          acceptedQty: number;
          receivedDate: string | null;
          expectedRemainingDate: string | null;
          status: string;
          poId: number;
          poNumber: string;
        }
      >();
      const laterYmd = (a: string | null, b: string | null): string | null => {
        if (!a) return b;
        if (!b) return a;
        return a >= b ? a : b;
      };
      for (const line of lines) {
        const gr = line.goodsReceipt as any;
        if (!gr?.id) continue;
        const po = gr.purchaseOrder as any;
        const poId = Number(po?.id ?? gr.poId ?? 0);
        if (!poId) continue;
        const existing = byGrn.get(gr.id);
        const recv = Number(line.receivedQty ?? (line as any).received_qty ?? 0);
        const acc = Number(line.acceptedQty ?? (line as any).accepted_qty ?? 0);
        const lineExp =
          line.expectedRemainingDate ?? (line as any).expected_remaining_date ?? null;
        const lineExpY = lineExp ? String(lineExp).slice(0, 10) : null;
        if (existing) {
          existing.receivedQty += recv;
          existing.acceptedQty += acc;
          existing.expectedRemainingDate = laterYmd(
            existing.expectedRemainingDate,
            lineExpY && /^\d{4}-\d{2}-\d{2}$/.test(lineExpY) ? lineExpY : null
          );
        } else {
          byGrn.set(gr.id, {
            grnId: gr.id,
            grnNumber: String(gr.grnNumber ?? gr.grn_number ?? `LOT No. ${String(gr.id).padStart(5, "0")}`),
            lotNumber: (gr.lotNumber ?? (gr as any).lot_number ?? null) ? String(gr.lotNumber ?? (gr as any).lot_number) : null,
            receivedQty: recv,
            acceptedQty: acc,
            receivedDate: (() => {
              const rd = gr.receivedDate ?? gr.received_date ?? null;
              if (rd == null || rd === "") return null;
              const y = String(rd).slice(0, 10);
              return /^\d{4}-\d{2}-\d{2}$/.test(y) ? y : null;
            })(),
            expectedRemainingDate:
              lineExpY && /^\d{4}-\d{2}-\d{2}$/.test(lineExpY) ? lineExpY : null,
            status: String(gr.status ?? "Received"),
            poId,
            poNumber: String(po?.poNumber ?? po?.po_number ?? `PO#${poId}`),
          });
        }
      }
      grnTable.push(
        ...Array.from(byGrn.values()).sort((a, b) => {
          const da = a.receivedDate ? new Date(a.receivedDate).getTime() : 0;
          const db = b.receivedDate ? new Date(b.receivedDate).getTime() : 0;
          if (db !== da) return db - da;
          return b.grnId - a.grnId;
        })
      );
    } catch (err: any) {
      console.error("[ItemHistory] Error fetching GRN lines for item:", err);
    }

    console.log(`[ItemHistory] Returning source table with ${sourceTable.length} entries for item ${itemId}:`,
      sourceTable.map(s => ({ source: s.source, type: s.type, change: s.change, status: s.status }))
    );

    res.json({ ok: true, sourceTable, grnTable, itemType: item.item_type });
  } catch (err) {
    console.error("Error fetching item history:", err);
    res.status(500).json({ ok: false, message: "Error fetching item history" });
  }
};

/**
 * GET /api/items/:itemId/finished-goods-lots?filter=all|available|shipped|on_hand
 */
export const getFinishedGoodsLots = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (!Number.isFinite(itemId) || itemId <= 0) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }
    const filterRaw = String(req.query.filter || "all").toLowerCase();
    const filter =
      filterRaw === "available" || filterRaw === "shipped" || filterRaw === "on_hand"
        ? filterRaw
        : "all";
    const { listFinishedGoodsLotsForItem, summarizeFinishedGoodsLots } = await import(
      "../services/finishedGoodsLotService"
    );
    const lots = await listFinishedGoodsLotsForItem(itemId, filter, { includeReservations: true });
    const onHand = lots.reduce(
      (s, lot) => s + Number(lot.qtyAvailable || 0) + Number(lot.qtyReserved || 0),
      0
    );
    const summary = { ...summarizeFinishedGoodsLots(lots), onHand };
    return res.json({ ok: true, lots, onHand, summary, filter });
  } catch (err: any) {
    console.error("[Items] finished-goods-lots error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to load lots" });
  }
};

/**
 * GET Consolidated Certifications for Item
 * GET /api/items/:id/consolidated-certifications
 */
export const getConsolidatedCertifications = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id } });
    if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

    const consolidated: any[] = [];

    // 1. Item Master Certifications
    const masterCerts = normalizeItemFileList(item.certifications);
    masterCerts.forEach((cert: any, index) => {
      // Handle both string paths and objects (future-proofing)
      const isObj = typeof cert === 'object' && cert !== null;
      const path = isObj ? (cert.path || '') : String(cert || '');

      // Skip invalid entries that resulted from object stringification leaks
      if (!path || path === '[object Object]') return;

      consolidated.push({
        id: `master-${index}`,
        path: path,
        name: path.split(/[/\\]/).pop(),
        masterIndex: index,
        label: 'Master Record',
        notes: isObj ? (cert.notes || '') : '',
        date: item.updatedAt || item.createdAt,
      });
    });

    // 2. GRN Attachments
    try {
      const griRepo = AppDataSource.getRepository(GoodsReceiptItem);
      const grItems = await griRepo.find({
        where: { itemId: id },
        relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"]
      });

      grItems.forEach(gri => {
        const rawAttachments = gri.attachments;
        const normalized = normalizeItemFileList(rawAttachments);
        normalized.forEach((path, idx) => {
          consolidated.push({
            id: `grn-${gri.id}-${idx}`,
            path: path,
            fileName: path.split('/').pop(),
            type: 'GRN',
            label: `GRN #${gri.goodsReceipt?.grnNumber || gri.goodsReceiptId}`,
            notes: gri.issueNotes || '',
            date: gri.createdAt,
            originId: gri.goodsReceiptId,
            originNumber: gri.goodsReceipt?.grnNumber,
            poNumber: gri.goodsReceipt?.purchaseOrder?.poNumber
          });
        });
      });
    } catch (err) {
      console.warn("[ConsolidatedCerts] GRN lookup failed:", err);
    }

    // 3. Sales Order / Job Attachments
    try {
      const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
      const soAttachmentRepo = AppDataSource.getRepository(SalesOrderItemAttachment);

      const soItems = await soItemRepo.find({ where: { itemId: id }, relations: ["salesOrder"] });
      const soItemIds = soItems.map(soi => soi.id);

      if (soItemIds.length > 0) {
        const soAttachments = await soAttachmentRepo.find({
          where: { item: { id: In(soItemIds) } },
          relations: ["item", "salesOrder"]
        });

        soAttachments.forEach(soa => {
          consolidated.push({
            id: `so-${soa.id}`,
            path: soa.filePath,
            fileName: soa.fileName,
            type: 'SO',
            label: `SO #${soa.salesOrder?.sales_order_number || soa.salesOrder?.id}`,
            notes: '', // SO attachments don't have notes field in current schema
            date: soa.createdAt,
            originId: soa.salesOrder?.id,
            originNumber: soa.salesOrder?.sales_order_number
          });
        });
      }
    } catch (err) {
      console.warn("[ConsolidatedCerts] SO lookup failed:", err);
    }

    // Sort by date descending
    consolidated.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    res.json({ ok: true, certifications: consolidated });
  } catch (err) {
    console.error("Error fetching consolidated certifications:", err);
    res.status(500).json({ ok: false, message: "Error fetching certifications" });
  }
};

const normalizeItemFileList = (value: any): any[] => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.filter(v => {
      if (!v) return false;
      // Filter out literal "[object Object]" strings if they leaked into the DB
      if (typeof v === 'string' && v === '[object Object]') return false;
      return true;
    });
  }
  if (typeof value === "string") {
    const raw = value.trim();
    if (!raw || raw === '[object Object]') return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(v => v && v !== '[object Object]');
      }
    } catch (_) {
      // ignore
    }
    return raw.split(",").map((entry) => entry.trim()).filter(v => v && v !== '[object Object]');
  }
  return [];
};

export const getAllItemsWithInventory = async (req: Request, res: Response) => {
  try {
    const itemRepo = AppDataSource.getRepository(Item);
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);
    const tagRepo = AppDataSource.getRepository(ItemTag);
    const itemVendorRepo = AppDataSource.getRepository(ItemVendor);

    const catalog = String(req.query.catalog || "").trim();
    let items: Item[];
    if (catalog === "inventory-v2") {
      // One list row per material group (parent) or legacy standalone item — not per size child.
      items = await itemRepo
        .createQueryBuilder("item")
        .leftJoinAndSelect("item.vendor", "vendor")
        .where(sqlInventoryV2ListRow("item"))
        .orderBy("item.id", "DESC")
        .getMany();
    } else if (catalog === "items-v2") {
      items = await itemRepo
        .createQueryBuilder("item")
        .leftJoinAndSelect("item.vendor", "vendor")
        .where(sqlItemsV2ListRow("item"))
        .orderBy("item.id", "DESC")
        .getMany();
    } else {
      items = await itemRepo
        .createQueryBuilder("item")
        .leftJoinAndSelect("item.vendor", "vendor")
        .where(sqlLegacyItemsListRow("item"))
        .orderBy("item.id", "DESC")
        .getMany();
    }

    const itemIds = items.map(item => item.id);
    const groupParentIds = items.filter((i) => i.isGroup).map((i) => i.id);
    const primaryVendorMap = new Map<number, ItemVendor>();
    const inventoryMap = new Map<number, ItemInventory>();
    const tagsMap = new Map<number, string[]>();

    if (itemIds.length > 0) {
      const primaryVendors = await itemVendorRepo.find({
        where: { itemId: In(itemIds), isPrimary: true },
        relations: ["vendor"],
      });
      primaryVendors.forEach((pv) => primaryVendorMap.set(pv.itemId, pv));

      const inventories = await inventoryRepo.find({
        where: { itemId: In(itemIds), locationId: IsNull() },
      });
      inventories.forEach(inv => inventoryMap.set(inv.itemId, inv));

      const allTags = await tagRepo.find({
        where: { itemId: In(itemIds) },
      });
      allTags.forEach((t) => {
        const list = tagsMap.get(t.itemId) || [];
        list.push(t.tagName);
        tagsMap.set(t.itemId, list);
      });
    }

    const childInventoryRollup = new Map<
      number,
      { onHand: number; available: number; reserved: number; sizeCount: number }
    >();
    if (groupParentIds.length > 0) {
      const sizeRows = await itemRepo.find({
        where: { parentItemId: In(groupParentIds), isGroup: false },
        select: ["id", "parentItemId"],
      });
      const sizeIds = sizeRows.map((s) => s.id);
      const sizeInv =
        sizeIds.length > 0
          ? await inventoryRepo.find({ where: { itemId: In(sizeIds), locationId: IsNull() } })
          : [];
      const invByItem = new Map(sizeInv.map((inv) => [inv.itemId, inv]));
      for (const size of sizeRows) {
        const pid = size.parentItemId!;
        const acc = childInventoryRollup.get(pid) ?? {
          onHand: 0,
          available: 0,
          reserved: 0,
          sizeCount: 0,
        };
        acc.sizeCount += 1;
        const inv = invByItem.get(size.id);
        if (inv) {
          acc.onHand += Number(inv.quantityOnHand || 0);
          acc.available += Number(inv.quantityAvailable || 0);
          acc.reserved += Number(inv.quantityReserved || 0);
        }
        childInventoryRollup.set(pid, acc);
      }
    }

    const cadSummaryMap = await getCadSummaryByItemIds(itemIds);

    // Get inventory and tags for each item
    const itemsWithData = items.map((item) => {
      const primaryVendor = primaryVendorMap.get(item.id);
      let inventory = inventoryMap.get(item.id);
      const rollup = item.isGroup ? childInventoryRollup.get(item.id) : undefined;
      if (rollup) {
        inventory = {
          ...(inventory || ({} as ItemInventory)),
          itemId: item.id,
          quantityOnHand: rollup.onHand,
          quantityAvailable: rollup.available,
          quantityReserved: rollup.reserved,
          quantityIncoming: 0,
          quantityDemand: 0,
        } as ItemInventory;
      }
      const tags = tagsMap.get(item.id) || [];
      const cadSummary = cadSummaryMap.get(item.id);

      return {
        ...item,
        cadModelCount: cadSummary?.cadModelCount ?? 0,
        cadThumbnailUrl: cadSummary?.thumbnailUrl ?? null,
        inventory: inventory
          ? { ...inventory, inventoryCode: `INV#${String(inventory.id).padStart(4, "0")}` }
          : {
            quantityOnHand: 0,
            quantityAvailable: 0,
            quantityReserved: 0,
            quantityIncoming: 0,
            quantityDemand: 0,
          },
        tags,
        primaryVendorId: primaryVendor?.vendorId || item.vendorId || null,
        primaryVendorName: primaryVendor?.vendor?.vendorName || item.vendorName || null,
        primaryVendorPrice: primaryVendor
          ? Number(primaryVendor.unitPrice)
          : Number(item.default_unit_price ?? item.perUnitPrice ?? 0),
        v2SizeCount: rollup?.sizeCount ?? undefined,
        isGroup: item.isGroup,
        parentItemId: item.parentItemId,
      };
    });

    res.json({ ok: true, items: itemsWithData });
  } catch (err) {
    console.error("Error fetching items with inventory:", err);
    res.status(500).json({ ok: false, message: "Error fetching items" });
  }
};

export const adjustInventory = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    const { delta, reference, reason } = req.body;
    const userId = (req as any).userId || null;

    if (Number.isNaN(itemId) || typeof delta !== "number" || delta === 0) {
      return res.status(400).json({ ok: false, message: "Invalid payload" });
    }

    const catalogItem = await AppDataSource.getRepository(Item).findOne({ where: { id: itemId } });
    if (!catalogItem) {
      return res.status(404).json({ ok: false, message: "Item not found" });
    }
    if (isInventoryGroupParent(catalogItem)) {
      return res.status(400).json({ ok: false, message: GROUP_PARENT_NO_STOCK_MESSAGE });
    }

    const invRepo = AppDataSource.getRepository(ItemInventory);
    const txRepo = AppDataSource.getRepository(ItemTransaction);

    let inv = await invRepo.findOne({ where: { itemId, locationId: IsNull() } });
    if (!inv) {
      inv = invRepo.create({
        itemId,
        locationId: null,
        quantityOnHand: 0,
        quantityAvailable: 0,
        quantityReserved: 0,
        quantityIncoming: 0,
        quantityDemand: 0,
        lastTransactionDate: new Date(),
      });
    }

    const onHand = Number(inv.quantityOnHand || 0) + delta;
    const avail = Number(inv.quantityAvailable || 0) + delta;

    if (onHand < 0 || avail < 0) {
      return res.status(400).json({ ok: false, message: "Resulting inventory cannot be negative" });
    }

    inv.quantityOnHand = onHand;
    inv.quantityAvailable = avail;
    inv.lastTransactionDate = new Date();

    const noteParts = [];
    if (reference) noteParts.push(`Ref: ${reference}`);
    if (reason) noteParts.push(reason);
    const notesContent = noteParts.join(" - ") || "Manual stock adjustment";

    const tx = txRepo.create({
      itemId,
      transactionType: "adjusted",
      quantityChange: delta,
      transactionDate: new Date(),
      createdBy: userId,
      notes: notesContent
    });

    await AppDataSource.transaction(async (manager) => {
      await manager.save(inv);
      await manager.save(tx);
    });

    res.json({ ok: true, inventory: inv });
  } catch (err) {
    console.error("Error adjusting inventory:", err);
    res.status(500).json({ ok: false, message: "Error adjusting inventory" });
  }
};



export const convertTempBomToItems = async (req: Request, res: Response) => {
  try {
    const { conversions, quotationId, salesOrderId } = req.body;
    if (!conversions || !Array.isArray(conversions)) {
      return res.status(400).json({ ok: false, message: "Invalid payload, expected array of conversions" });
    }

    const itemRepo = AppDataSource.getRepository(Item);
    const bomRepo = AppDataSource.getRepository(BOM);
    const invRepo = AppDataSource.getRepository(ItemInventory);
    const qItemRepo = AppDataSource.getRepository(QuotationItem);
    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);

    const results: any[] = [];
    const convertedMap = new Map<string, number>();

    await AppDataSource.transaction(async (manager) => {
      for (const conv of conversions) {
        const {
          parentItemId,
          name,
          description,
          quantity,
          unitCost,
          vendorName,
          vendorId,
          existingItemId,
          tempId,
          item_type,
          unit_of_measure,
        } = conv;

        const cleanName = String(name || "").trim();
        if (!cleanName) continue;

        // 1. Deduplication / Find existing item
        let childItem: Item | null = null;
        if (existingItemId) {
          childItem = await manager.findOne(Item, { where: { id: Number(existingItemId) } });
        }
        if (!childItem) {
          // Check if item with identical name already exists (case-insensitive)
          childItem = await manager
            .createQueryBuilder(Item, "i")
            .where("LOWER(TRIM(i.itemName)) = LOWER(:name)", { name: cleanName })
            .getOne();
        }

        // 2. If not found, create new Item with sequence ID
        if (!childItem) {
          const generatedItemId = await allocateNextItemId({ manager });
          childItem = itemRepo.create({
            itemId: generatedItemId,
            itemName: cleanName,
            description: description || "",
            perUnitPrice: Number(unitCost) || 0,
            item_type: item_type || (vendorId || vendorName ? "Buy Only" : "Buy Sell"),
            unit_of_measure: unit_of_measure || "Pieces",
            vendorId: vendorId ? Number(vendorId) : null,
            vendorName: vendorName || null,
            status: "Active",
          } as unknown as DeepPartial<Item>);
          childItem = await manager.save(Item, childItem);

          // Create inventory entry for new item
          const inv = invRepo.create({
            itemId: childItem.id,
            quantityOnHand: 0,
            quantityAvailable: 0,
            quantityReserved: 0,
            quantityIncoming: 0,
            quantityDemand: 0,
          });
          await manager.save(ItemInventory, inv);
        } else {
          // If existing item lacks vendor and vendor is provided, link it
          if (vendorId && !childItem.vendorId) {
            childItem.vendorId = Number(vendorId);
            if (vendorName) childItem.vendorName = vendorName;
            await manager.save(Item, childItem);
          }
        }

        if (tempId) convertedMap.set(String(tempId), childItem.id);
        convertedMap.set(cleanName.toLowerCase(), childItem.id);

        // 3. Link to BOM if parentItemId is provided
        let bomRowId: number | null = null;
        if (parentItemId && Number(parentItemId) > 0) {
          let bomRow = await manager.findOne(BOM, {
            where: { parentItemId: Number(parentItemId), componentItemId: childItem.id },
          });
          if (bomRow) {
            bomRow.quantityPerUnit = Number(quantity) || 1;
          } else {
            bomRow = bomRepo.create({
              parentItemId: Number(parentItemId),
              componentItemId: childItem.id,
              quantityPerUnit: Number(quantity) || 1,
            });
          }
          await manager.save(BOM, bomRow);
          bomRowId = bomRow.id;

          // Update parent item's temp_bom on Item entity if present
          const parentItem = await manager.findOne(Item, { where: { id: Number(parentItemId) } });
          if (parentItem && Array.isArray(parentItem.temp_bom)) {
            parentItem.temp_bom = parentItem.temp_bom.map((temp: any) =>
              ((tempId && temp.id === tempId) || (!tempId && temp.name === cleanName))
                ? { ...temp, convertedItemId: childItem!.id, componentItemId: childItem!.id }
                : temp
            );
            await manager.save(Item, parentItem);
          }
        }

        results.push({
          tempBomName: cleanName,
          componentId: childItem.id,
          itemId: childItem.itemId,
          bomRowId,
        });
      }

      // 4. Update QuotationItem.temp_bom if quotationId is provided
      if (quotationId) {
        const qItems = await manager.find(QuotationItem, {
          where: { quotation: { id: Number(quotationId) } },
        });
        for (const qi of qItems) {
          if (Array.isArray(qi.temp_bom) && qi.temp_bom.length > 0) {
            const updated = qi.temp_bom.map((tb: any) => {
              const matchedId =
                (tb.id && convertedMap.get(String(tb.id))) ||
                (tb.name && convertedMap.get(String(tb.name).trim().toLowerCase()));
              if (matchedId) {
                return { ...tb, convertedItemId: matchedId, componentItemId: matchedId };
              }
              return tb;
            });
            const allConverted = updated.every((tb: any) => Boolean(tb.convertedItemId || tb.componentItemId));
            qi.temp_bom = allConverted ? [] : updated;
            await manager.save(QuotationItem, qi);
          }
        }
      }

      // 5. Update SalesOrderItem.temp_bom if salesOrderId is provided
      if (salesOrderId) {
        const soItems = await manager.find(SalesOrderItem, {
          where: { salesOrder: { id: Number(salesOrderId) } },
        });
        for (const soi of soItems) {
          if (Array.isArray(soi.temp_bom) && soi.temp_bom.length > 0) {
            const updated = soi.temp_bom.map((tb: any) => {
              const matchedId =
                (tb.id && convertedMap.get(String(tb.id))) ||
                (tb.name && convertedMap.get(String(tb.name).trim().toLowerCase()));
              if (matchedId) {
                return { ...tb, convertedItemId: matchedId, componentItemId: matchedId };
              }
              return tb;
            });
            const allConverted = updated.every((tb: any) => Boolean(tb.convertedItemId || tb.componentItemId));
            soi.temp_bom = allConverted ? [] : updated;
            await manager.save(SalesOrderItem, soi);
          }
        }
      }
    });

    res.json({ ok: true, message: "Converted temp BOM items to actual inventory", results });
  } catch (err) {
    console.error("Error converting temp BOM:", err);
    res.status(500).json({ ok: false, message: "Error converting temp BOM items" });
  }
};

export const getManufacturingTravelerPdf = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (!itemId || Number.isNaN(itemId)) {
      res.setHeader("Content-Type", "application/json");
      return res.status(400).json({ ok: false, message: "Invalid item ID" });
    }
    const proto = req.get("x-forwarded-proto") || req.protocol;
    const host = req.get("x-forwarded-host") || req.get("host");
    const publicBaseUrl = host ? `${proto}://${host}` : undefined;
    const data = await buildItemManufacturingTravelerPdfData(itemId, publicBaseUrl);
    if (!data) {
      res.setHeader("Content-Type", "application/json");
      return res.status(404).json({ ok: false, message: "Item not found" });
    }
    const pdfBuffer = await generateItemManufacturingTravelerPdf(data);
    const safeCode = String(data.itemCode).replace(/[^\w.-]+/g, "-");
    const filename = `Item-Report-${safeCode}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", String(pdfBuffer.length));
    return res.send(pdfBuffer);
  } catch (err: any) {
    console.error("[Items] getManufacturingTravelerPdf error", err);
    res.setHeader("Content-Type", "application/json");
    return res.status(500).json({
      ok: false,
      message: err?.message ? String(err.message).slice(0, 300) : "Failed to generate PDF",
    });
  }
};

