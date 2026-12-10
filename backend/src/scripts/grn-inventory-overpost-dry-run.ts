/**
 * Dry-run: estimate warehouse over-posting from GRN lines where received > accepted.
 * Compares current on-hand vs corrected (on-hand − overposted), per catalog item.
 *
 * Usage: npx ts-node --transpile-only src/scripts/grn-inventory-overpost-dry-run.ts
 * Does NOT modify the database.
 */
import "dotenv/config";
import { AppDataSource } from "../config/data-source";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { ItemInventory } from "../entity/ItemInventory";
import { IsNull } from "typeorm";

async function main() {
  await AppDataSource.initialize();
  try {
    const itemRepo = AppDataSource.getRepository(GoodsReceiptItem);
    const lines = await itemRepo.find({
      relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
    });

    const overpostedByItem = new Map<number, number>();
    for (const line of lines) {
      const po = line.goodsReceipt?.purchaseOrder;
      if (po?.customerId && !po?.vendorId) continue;
      if (line.ownershipSource === "blank_po_replacement") continue;
      const itemId = Number(line.itemId || 0);
      if (!itemId) continue;
      const received = Number(line.receivedQty || 0);
      const accepted = Number(line.acceptedQty || 0);
      const over = Math.max(0, received - accepted);
      if (over <= 0) continue;
      overpostedByItem.set(itemId, (overpostedByItem.get(itemId) || 0) + over);
    }

    console.log("=== Inventory over-post dry-run (read-only) ===\n");
    if (overpostedByItem.size === 0) {
      console.log("(No GRN lines with received > accepted on vendor warehouse lines.)");
      return;
    }

    const invRepo = AppDataSource.getRepository(ItemInventory);
    for (const [itemId, overposted] of overpostedByItem.entries()) {
      const inv = await invRepo.findOne({ where: { itemId, locationId: IsNull() } });
      const current = Number(inv?.quantityOnHand || 0);
      const corrected = Math.max(0, current - overposted);
      console.log(
        `Item ${itemId}: current on-hand=${current}, overposted (est.)=${overposted}, corrected on-hand=${corrected}`
      );
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
