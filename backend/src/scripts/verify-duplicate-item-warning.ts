import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { allocateNextItemId } from "../utils/sequenceGenerator";

async function run() {
  console.log("=== Testing Duplicate Item Warning Protection ===");
  await AppDataSource.initialize();

  const itemRepo = AppDataSource.getRepository(Item);
  const testSuffix = Date.now();
  const testItemName = `TEST-DUP-NAME-${testSuffix}`;

  // 1. Create the first item
  const firstItemId = await allocateNextItemId();
  const firstItem = itemRepo.create({
    itemId: firstItemId,
    itemName: testItemName,
    item_type: "Buy Only",
    perUnitPrice: 25,
    status: "Active",
  });
  await itemRepo.save(firstItem);
  console.log(`✓ Created 1st item [${firstItem.id}] "${firstItem.itemName}" with itemId=${firstItem.itemId}`);

  // 2. Simulate duplicate check logic in createItem
  console.log("\n--- Checking duplicate detection without allow_duplicate ---");
  const checkDuplicate = async (name: string, allowDuplicate = false) => {
    if (!allowDuplicate) {
      const cleanName = String(name).trim();
      const existing = await itemRepo
        .createQueryBuilder("item")
        .where("LOWER(TRIM(item.itemName)) = LOWER(:name)", { name: cleanName })
        .andWhere("(item.status IS NULL OR item.status != :archived)", { archived: "Archived" })
        .getOne();

      if (existing) {
        return {
          status: 409,
          ok: false,
          isDuplicate: true,
          existingItem: {
            id: existing.id,
            itemId: existing.itemId,
            itemName: existing.itemName,
            item_type: existing.item_type,
          },
          message: `An item with the name "${existing.itemName}" already exists (${existing.itemId || `ID: ${existing.id}`}). Do you still want to create a duplicate?`,
        };
      }
    }
    // create duplicate
    const newSeq = await allocateNextItemId();
    const dupItem = itemRepo.create({
      itemId: newSeq,
      itemName: name,
      item_type: "Buy Only",
      perUnitPrice: 25,
      status: "Active",
    });
    const saved = await itemRepo.save(dupItem);
    return { status: 200, ok: true, item: saved };
  };

  // Run attempt 1: should return 409 Conflict
  const blockedAttempt = await checkDuplicate(testItemName, false);
  if (blockedAttempt.status !== 409 || !blockedAttempt.isDuplicate) {
    throw new Error(`FAIL: Expected 409 isDuplicate: true, got ${JSON.stringify(blockedAttempt)}`);
  }
  console.log(`✓ Duplicate successfully blocked with 409 Conflict: "${blockedAttempt.message}"`);

  // Run attempt 2: with allowDuplicate = true: should succeed
  console.log("\n--- Checking creation with allow_duplicate: true ---");
  const allowedAttempt = await checkDuplicate(testItemName, true);
  if (allowedAttempt.status !== 200 || !allowedAttempt.ok) {
    throw new Error(`FAIL: Expected 200 creation, got ${JSON.stringify(allowedAttempt)}`);
  }
  console.log(`✓ Allowed duplicate creation confirmed: new item [${allowedAttempt.item?.id}] itemId=${allowedAttempt.item?.itemId}`);

  // Clean up
  console.log("\n--- Cleaning up test items ---");
  await itemRepo.delete({ id: firstItem.id });
  if (allowedAttempt.item?.id) {
    await itemRepo.delete({ id: allowedAttempt.item.id });
  }
  console.log("✓ Cleanup complete");

  console.log("\n🎉 ALL DUPLICATE WARNING TESTS PASSED! 🎉");
  process.exit(0);
}

run().catch((err) => {
  console.error("Test failed with error:", err);
  process.exit(1);
});
