import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { ItemTag } from "../entity/ItemTag";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { BOM } from "../entity/BOM";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { RAW_MATERIAL_CATEGORY, TOOLING_CATEGORY } from "../constants/inventoryCategories";

export type GroupItemDeleteBlockers = {
  purchaseOrders: string[];
  goodsReceipts: string[];
  salesOrders: string[];
  bomParentItemIds: number[];
  jobAllocations: number[];
};

/** Full catalog delete guard (e.g. reporting). */
export function hasDeleteBlockers(blockers: GroupItemDeleteBlockers): boolean {
  return (
    blockers.purchaseOrders.length > 0 ||
    blockers.goodsReceipts.length > 0 ||
    blockers.salesOrders.length > 0 ||
    blockers.bomParentItemIds.length > 0 ||
    blockers.jobAllocations.length > 0
  );
}

/** V2 size row: no GRN receipt yet — open POs alone do not block removal. */
export function hasV2SizeDeleteBlockers(blockers: GroupItemDeleteBlockers): boolean {
  return (
    blockers.goodsReceipts.length > 0 ||
    blockers.salesOrders.length > 0 ||
    blockers.bomParentItemIds.length > 0 ||
    blockers.jobAllocations.length > 0
  );
}

export async function collectGroupItemDeleteBlockers(
  manager: EntityManager,
  itemId: number
): Promise<GroupItemDeleteBlockers> {
  const poItems = await manager.getRepository(PurchaseOrderItem).find({
    where: { itemId },
    relations: ["purchaseOrder"],
  });
  const purchaseOrders = [
    ...new Set(
      poItems.map((p) => p.purchaseOrder?.poNumber).filter((n): n is string => Boolean(n))
    ),
  ];

  const grnItems = await manager.getRepository(GoodsReceiptItem).find({
    where: { itemId },
    relations: ["goodsReceipt"],
  });
  const goodsReceipts = [
    ...new Set(
      grnItems
        .map((g) => g.goodsReceipt?.grnNumber || (g.goodsReceiptId ? `GRN #${g.goodsReceiptId}` : null))
        .filter((n): n is string => Boolean(n))
    ),
  ];

  const soItems = await manager.getRepository(SalesOrderItem).find({
    where: { itemId },
    relations: ["salesOrder"],
  });
  const salesOrders = [
    ...new Set(
      soItems.map((s) => s.salesOrder?.sales_order_number).filter((n): n is string => Boolean(n))
    ),
  ];

  const bomRows = await manager.getRepository(BOM).find({
    where: { componentItemId: itemId },
    select: ["parentItemId"],
  });
  const bomParentItemIds = [...new Set(bomRows.map((b) => b.parentItemId))];

  const jobAllocs = await manager.getRepository(JobMaterialAllocation).find({
    where: { itemId },
    select: ["id"],
  });
  const jobAllocations = jobAllocs.map((j) => j.id);

  return {
    purchaseOrders,
    goodsReceipts,
    salesOrders,
    bomParentItemIds,
    jobAllocations,
  };
}

function deleteBlockedMessage(blockers: GroupItemDeleteBlockers, label: string): string {
  const parts: string[] = [];
  if (blockers.purchaseOrders.length) {
    parts.push(`purchase order(s): ${blockers.purchaseOrders.join(", ")}`);
  }
  if (blockers.goodsReceipts.length) {
    parts.push(`goods receipt(s): ${blockers.goodsReceipts.join(", ")}`);
  }
  if (blockers.salesOrders.length) {
    parts.push(`sales order(s): ${blockers.salesOrders.join(", ")}`);
  }
  if (blockers.bomParentItemIds.length) {
    parts.push(`BOM on assembly item id(s): ${blockers.bomParentItemIds.join(", ")}`);
  }
  if (blockers.jobAllocations.length) {
    parts.push(`job material allocation(s)`);
  }
  return `Cannot delete ${label}: in use (${parts.join("; ")})`;
}

function throwIfBlocked(
  blockers: GroupItemDeleteBlockers,
  label: string,
  mode: "full" | "v2-size" = "full"
): void {
  const blocked =
    mode === "v2-size" ? hasV2SizeDeleteBlockers(blockers) : hasDeleteBlockers(blockers);
  if (!blocked) return;
  const err = new Error(deleteBlockedMessage(blockers, label));
  (err as any).statusCode = 409;
  (err as any).code = "ITEM_IN_USE";
  (err as any).blockers = blockers;
  throw err;
}

function isV2GroupCatalogItem(item: Item): boolean {
  const cat = String(item.inventory_category || "").trim();
  return cat === RAW_MATERIAL_CATEGORY || cat === TOOLING_CATEGORY;
}

async function removeCatalogItemRow(manager: EntityManager, item: Item): Promise<void> {
  await manager.getRepository(ItemInventory).delete({ itemId: item.id });
  await manager.getRepository(ItemTag).delete({ itemId: item.id });
  await manager.getRepository(Item).remove(item);
}

export async function deleteV2GroupSize(sizeId: number): Promise<void> {
  await AppDataSource.manager.transaction(async (manager) => {
    const itemRepo = manager.getRepository(Item);
    const size = await itemRepo.findOne({ where: { id: sizeId, isGroup: false } });
    if (!size || !size.parentItemId) {
      const err = new Error("Size row not found");
      (err as any).statusCode = 404;
      throw err;
    }
    if (!isV2GroupCatalogItem(size)) {
      const err = new Error("Not an inventory v2 group size row");
      (err as any).statusCode = 400;
      throw err;
    }
    const blockers = await collectGroupItemDeleteBlockers(manager, sizeId);
    throwIfBlocked(blockers, "this size", "v2-size");
    await removeCatalogItemRow(manager, size);
  });
}

export async function deleteV2GroupParent(parentId: number): Promise<void> {
  await AppDataSource.manager.transaction(async (manager) => {
    const itemRepo = manager.getRepository(Item);
    const parent = await itemRepo.findOne({ where: { id: parentId, isGroup: true } });
    if (!parent) {
      const err = new Error("Group parent not found");
      (err as any).statusCode = 404;
      throw err;
    }
    if (!isV2GroupCatalogItem(parent)) {
      const err = new Error("Not an inventory v2 group parent");
      (err as any).statusCode = 400;
      throw err;
    }

    const children = await itemRepo.find({
      where: { parentItemId: parentId, isGroup: false },
      order: { id: "ASC" },
    });

    for (const child of children) {
      const blockers = await collectGroupItemDeleteBlockers(manager, child.id);
      if (hasV2SizeDeleteBlockers(blockers)) {
        const label = child.sizeLabel || child.itemId || `size #${child.id}`;
        throwIfBlocked(blockers, `size ${label}`, "v2-size");
      }
    }

    for (const child of children) {
      await removeCatalogItemRow(manager, child);
    }
    await itemRepo.remove(parent);
  });
}

export async function getV2GroupSizeDeletable(sizeId: number): Promise<{
  deletable: boolean;
  blockers: GroupItemDeleteBlockers;
}> {
  const itemRepo = AppDataSource.getRepository(Item);
  const size = await itemRepo.findOne({ where: { id: sizeId, isGroup: false } });
  if (!size?.parentItemId) {
    const err = new Error("Size row not found");
    (err as any).statusCode = 404;
    throw err;
  }
  const blockers = await collectGroupItemDeleteBlockers(AppDataSource.manager, sizeId);
  return { deletable: !hasV2SizeDeleteBlockers(blockers), blockers };
}
