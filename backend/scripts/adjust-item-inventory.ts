/**
 * One-off adjustment for default-location inventory (e.g. after a GRN posted 0 delta).
 * Usage: npx ts-node scripts/adjust-item-inventory.ts <catalogItemId> <delta>
 * Example: npx ts-node scripts/adjust-item-inventory.ts 42 200
 */
import "dotenv/config";
import { AppDataSource } from "../src/config/data-source";
import { ItemInventory } from "../src/entity/ItemInventory";

async function main() {
  const itemId = Number(process.argv[2]);
  const delta = Number(process.argv[3]);
  if (!Number.isFinite(itemId) || itemId <= 0 || !Number.isFinite(delta) || delta === 0) {
    console.error("Usage: npx ts-node scripts/adjust-item-inventory.ts <catalogItemId> <delta>");
    process.exit(1);
  }

  await AppDataSource.initialize();
  try {
    const repo = AppDataSource.getRepository(ItemInventory);
    let inv = await repo.findOne({ where: { itemId, locationId: null } });
    if (!inv) {
      inv = repo.create({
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
      console.error("Result would be negative; aborting.");
      process.exit(1);
    }
    inv.quantityOnHand = onHand;
    inv.quantityAvailable = avail;
    inv.lastTransactionDate = new Date();
    await repo.save(inv);
    console.log(`Item ${itemId}: onHand=${inv.quantityOnHand}, available=${inv.quantityAvailable} (applied delta ${delta})`);
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
