import { In, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { isInventoryGroupParent } from "./itemGroupCatalog";

export type GroupInventoryRollup = {
  onHand: number;
  available: number;
  reserved: number;
  sizeCount: number;
};

export async function getGroupParentInventoryRollup(
  parentId: number
): Promise<GroupInventoryRollup | null> {
  const itemRepo = AppDataSource.getRepository(Item);
  const parent = await itemRepo.findOne({ where: { id: parentId }, select: ["id", "isGroup"] });
  if (!parent || !isInventoryGroupParent(parent)) return null;

  const sizeRows = await itemRepo.find({
    where: { parentItemId: parentId, isGroup: false },
    select: ["id"],
  });

  const rollup: GroupInventoryRollup = {
    onHand: 0,
    available: 0,
    reserved: 0,
    sizeCount: sizeRows.length,
  };

  if (!sizeRows.length) return rollup;

  const inventoryRepo = AppDataSource.getRepository(ItemInventory);
  const sizeInv = await inventoryRepo.find({
    where: { itemId: In(sizeRows.map((s) => s.id)), locationId: IsNull() },
  });

  for (const inv of sizeInv) {
    rollup.onHand += Number(inv.quantityOnHand || 0);
    rollup.available += Number(inv.quantityAvailable || 0);
    rollup.reserved += Number(inv.quantityReserved || 0);
  }

  return rollup;
}

export function mergeRollupIntoInventory(
  itemId: number,
  inventory: ItemInventory | null | undefined,
  rollup: GroupInventoryRollup
): ItemInventory {
  return {
    ...(inventory || ({} as ItemInventory)),
    itemId,
    quantityOnHand: rollup.onHand,
    quantityAvailable: rollup.available,
    quantityReserved: rollup.reserved,
    quantityIncoming: inventory?.quantityIncoming ?? 0,
    quantityDemand: inventory?.quantityDemand ?? 0,
  } as ItemInventory;
}
