import { AppDataSource } from "../config/data-source";
import { IsNull } from "typeorm";
import { ItemInventory } from "../entity/ItemInventory";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Item } from "../entity/Item";
import { ItemTag } from "../entity/ItemTag";
import { isRawMaterial } from "../utils/itemCategoryUtils";
import { isRawMaterialCategory } from "../constants/inventoryCategories";

export type ToolCondition = "usable" | "damaged";

export interface ToolConditionInput {
  componentItemId: number;
  requiredQuantity: number;
  condition: ToolCondition;
}

export interface DamagedItem {
  componentItemId: number;
  componentItemName: string;
  quantity: number;
  unitOfMeasure: string | null;
}

export interface ReturnedItem {
  componentItemId: number;
  componentItemName: string;
  quantity: number;
  unitOfMeasure: string | null;
}

/**
 * Submit tool condition confirmation for a completed job.
 * - Still usable: Returns items to inventory (releases from reserved, adds back to onHand)
 * - Destroyed: Consumes items (reduces reserved if allocated, or deducts from onHand if not)
 * Materials are handled by reserveFinishedGoodsForJob and are excluded from this flow.
 */
export async function submitToolCondition(
  jobId: number,
  toolConditions: ToolConditionInput[]
): Promise<{ damagedItems: DamagedItem[]; returnedItems: ReturnedItem[] }> {
  const damagedItems: DamagedItem[] = [];
  const returnedItems: ReturnedItem[] = [];

  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const itemRepo = AppDataSource.getRepository(Item);
  const tagRepo = AppDataSource.getRepository(ItemTag);

  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item"],
  });

  if (!job) {
    throw new Error(`Job ${jobId} not found`);
  }

  await AppDataSource.transaction(async (tx) => {
    const inventoryRepo = tx.getRepository(ItemInventory);

    for (const input of toolConditions) {
      const item = await itemRepo.findOne({
        where: { id: input.componentItemId },
      });
      const itemName = item?.itemName || "Unknown";

      // Raw materials are deducted on job completion — never process via tool condition.
      if (item && isRawMaterialCategory(item.inventory_category)) {
        console.log(
          `[ToolCondition] Skipping Raw Material component ${input.componentItemId} (${itemName})`
        );
        continue;
      }
      if (item) {
        const tags = await tagRepo.find({
          where: { itemId: item.id },
          select: ["tagName"],
        });
        const tagNames = tags.map((t) => t.tagName).filter(Boolean) as string[];
        if (isRawMaterial(tagNames)) {
          console.log(
            `[ToolCondition] Skipping legacy Material-tagged component ${input.componentItemId} (${itemName})`
          );
          continue;
        }
      }

      const inventory = await inventoryRepo.findOne({
        where: { itemId: input.componentItemId, locationId: IsNull() },
        lock: { mode: "pessimistic_write" },
      });

      if (!inventory) {
        if (input.condition === "damaged") {
          damagedItems.push({
            componentItemId: input.componentItemId,
            componentItemName: itemName,
            quantity: input.requiredQuantity,
            unitOfMeasure: (item as any)?.unit_of_measure || null,
          });
        }
        continue;
      }

      const onHand = Number(inventory.quantityOnHand || 0);
      const reserved = Number(inventory.quantityReserved || 0);
      const qty = input.requiredQuantity;

      if (input.condition === "usable") {
        // Still usable: return to inventory (add to onHand, release from reserved if any)
        inventory.quantityOnHand = onHand + qty;
        const releaseQty = Math.min(qty, reserved);
        if (releaseQty > 0) {
          inventory.quantityReserved = Math.max(0, reserved - releaseQty);
        }
        inventory.quantityAvailable = Math.max(
          0,
          inventory.quantityOnHand - inventory.quantityReserved
        );
        inventory.lastTransactionDate = new Date();
        await inventoryRepo.save(inventory);
        console.log(
          `[ToolCondition] Returned ${qty} of item ${input.componentItemId} (${itemName}) to inventory`
        );
        returnedItems.push({
          componentItemId: input.componentItemId,
          componentItemName: itemName,
          quantity: qty,
          unitOfMeasure: (item as any)?.unit_of_measure || null,
        });
      } else {
        // Damaged: consume items
        // If allocated (in reserved): reduce reserved only
        // If not allocated (in onHand): deduct from onHand
        const fromReserved = Math.min(qty, reserved);
        const fromOnHand = Math.min(qty - fromReserved, onHand);

        if (fromReserved > 0) {
          inventory.quantityReserved = Math.max(0, reserved - fromReserved);
        }
        if (fromOnHand > 0) {
          inventory.quantityOnHand = Math.max(0, onHand - fromOnHand);
        }

        if (fromReserved > 0 || fromOnHand > 0) {
          inventory.quantityAvailable = Math.max(
            0,
            Number(inventory.quantityOnHand) - Number(inventory.quantityReserved)
          );
          inventory.lastTransactionDate = new Date();
          await inventoryRepo.save(inventory);
          console.log(
            `[ToolCondition] Consumed ${fromReserved + fromOnHand} of damaged tool/other item ${input.componentItemId} (${itemName})`
          );
        }

        damagedItems.push({
          componentItemId: input.componentItemId,
          componentItemName: itemName,
          quantity: input.requiredQuantity,
          unitOfMeasure: (item as any)?.unit_of_measure || null,
        });
      }
    }
  });

  return { damagedItems, returnedItems };
}
