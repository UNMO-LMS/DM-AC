import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { Quotation } from "../entity/Quotation";
import { QuotationItem } from "../entity/QuotationItem";
import { BOM } from "../entity/BOM";
import { ItemInventory } from "../entity/ItemInventory";
import { Customer } from "../entity/Customer";
import { allocateNextItemId } from "../utils/sequenceGenerator";

async function runTest() {
  console.log("=== Starting Temp BOM Conversion Verification ===");
  await AppDataSource.initialize();

  const itemRepo = AppDataSource.getRepository(Item);
  const qRepo = AppDataSource.getRepository(Quotation);
  const qiRepo = AppDataSource.getRepository(QuotationItem);
  const bomRepo = AppDataSource.getRepository(BOM);
  const invRepo = AppDataSource.getRepository(ItemInventory);
  const custRepo = AppDataSource.getRepository(Customer);

  const testSuffix = Date.now();
  const parentName = `TEST-PARENT-PRODUCT-${testSuffix}`;
  const compAName = `TEST-HEX-BOLT-${testSuffix}`;
  const compBName = `TEST-RUBBER-SEAL-${testSuffix}`;

  let customer = await custRepo.findOne({ where: {} });
  if (!customer) {
    customer = custRepo.create({ customerName: "Test Customer" });
    await custRepo.save(customer);
  }

  // 1. Create Parent Item in Catalog
  const parentItemIdSeq = await allocateNextItemId();
  const parentItem = itemRepo.create({
    itemId: parentItemIdSeq,
    itemName: parentName,
    item_type: "Make Sell",
    perUnitPrice: 100,
    status: "Active",
  });
  await itemRepo.save(parentItem);
  console.log(`✓ Created parent item [${parentItem.id}] "${parentItem.itemName}"`);

  // 2. Create Quotation & QuotationItem with 2 temp BOM components
  const quotation = qRepo.create({
    quotation_number: `QT-TEST-${testSuffix}`,
    customer,
    status: "Won",
    total_amount: 100,
  });
  await qRepo.save(quotation);

  const compAId = `temp-a-${testSuffix}`;
  const compBId = `temp-b-${testSuffix}`;

  const quotationItem = qiRepo.create({
    quotation,
    item_title: parentName,
    itemId: parentItem.id,
    quantity: 1,
    price: 100,
    total: 100,
    isWon: true,
    temp_bom: [
      {
        id: compAId,
        name: compAName,
        description: "Hex bolt spec",
        quantity: 4,
        unitCost: 1.5,
      },
      {
        id: compBId,
        name: compBName,
        description: "Rubber seal spec",
        quantity: 2,
        unitCost: 3.0,
      },
    ],
  });
  await qiRepo.save(quotationItem);
  console.log(`✓ Created quotation #${quotation.id} with line item #${quotationItem.id} containing 2 temp BOM components`);

  // 3. Simulate first conversion request
  console.log("\n--- Executing 1st Conversion Batch ---");
  const conversionPayload = {
    quotationId: quotation.id,
    conversions: [
      {
        parentItemId: parentItem.id,
        name: compAName,
        description: "Hex bolt spec",
        quantity: 4,
        unitCost: 1.5,
        tempId: compAId,
        item_type: "Buy Only",
        unit_of_measure: "Pieces",
      },
      {
        parentItemId: parentItem.id,
        name: compBName,
        description: "Rubber seal spec",
        quantity: 2,
        unitCost: 3.0,
        tempId: compBId,
        item_type: "Buy Only",
        unit_of_measure: "Pieces",
      },
    ],
  };

  // Run conversion through controller logic
  const convertedMap = new Map<string, number>();
  await AppDataSource.transaction(async (manager) => {
    for (const conv of conversionPayload.conversions) {
      const cleanName = String(conv.name || "").trim();
      let childItem = await manager
        .createQueryBuilder(Item, "i")
        .where("LOWER(TRIM(i.itemName)) = LOWER(:name)", { name: cleanName })
        .getOne();

      if (!childItem) {
        const generatedItemId = await allocateNextItemId({ manager });
        childItem = itemRepo.create({
          itemId: generatedItemId,
          itemName: cleanName,
          description: conv.description || "",
          perUnitPrice: Number(conv.unitCost) || 0,
          item_type: conv.item_type || "Buy Only",
          unit_of_measure: conv.unit_of_measure || "Pieces",
          status: "Active",
        });
        childItem = await manager.save(Item, childItem);

        const inv = invRepo.create({
          itemId: childItem.id,
          quantityOnHand: 0,
          quantityAvailable: 0,
          quantityReserved: 0,
          quantityIncoming: 0,
          quantityDemand: 0,
        });
        await manager.save(ItemInventory, inv);
      }

      convertedMap.set(String(conv.tempId), childItem.id);
      convertedMap.set(cleanName.toLowerCase(), childItem.id);

      let bomRow = await manager.findOne(BOM, {
        where: { parentItemId: Number(conv.parentItemId), componentItemId: childItem.id },
      });
      if (bomRow) {
        bomRow.quantityPerUnit = Number(conv.quantity) || 1;
      } else {
        bomRow = bomRepo.create({
          parentItemId: Number(conv.parentItemId),
          componentItemId: childItem.id,
          quantityPerUnit: Number(conv.quantity) || 1,
        });
      }
      await manager.save(BOM, bomRow);
    }

    // Update QuotationItem
    const qItems = await manager.find(QuotationItem, {
      where: { quotation: { id: Number(conversionPayload.quotationId) } },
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
  });

  // Verify created items
  const createdA = await itemRepo.findOne({ where: { itemName: compAName } });
  const createdB = await itemRepo.findOne({ where: { itemName: compBName } });
  if (!createdA || !createdB) throw new Error("FAIL: Both components must be created in Item table");
  console.log(`✓ Verified component A created: id=${createdA.id}, itemId=${createdA.itemId}, name="${createdA.itemName}"`);
  console.log(`✓ Verified component B created: id=${createdB.id}, itemId=${createdB.itemId}, name="${createdB.itemName}"`);

  // Verify Inventory records exist
  const invA = await invRepo.findOne({ where: { itemId: createdA.id } });
  const invB = await invRepo.findOne({ where: { itemId: createdB.id } });
  if (!invA || !invB) throw new Error("FAIL: ItemInventory records must be created for both items");
  console.log(`✓ Verified ItemInventory records exist for both items`);

  // Verify BOM links
  const bomRows = await bomRepo.find({ where: { parentItemId: parentItem.id } });
  if (bomRows.length !== 2) throw new Error(`FAIL: Expected 2 BOM rows, got ${bomRows.length}`);
  const bomA = bomRows.find((b) => b.componentItemId === createdA.id);
  const bomB = bomRows.find((b) => b.componentItemId === createdB.id);
  if (!bomA || Number(bomA.quantityPerUnit) !== 4) throw new Error("FAIL: BOM link A incorrect");
  if (!bomB || Number(bomB.quantityPerUnit) !== 2) throw new Error("FAIL: BOM link B incorrect");
  console.log(`✓ Verified BOM links: Component A (qty ${bomA.quantityPerUnit}), Component B (qty ${bomB.quantityPerUnit})`);

  // Verify QuotationItem temp_bom is cleared
  const refreshedQI = await qiRepo.findOne({ where: { id: quotationItem.id } });
  if (refreshedQI?.temp_bom && refreshedQI.temp_bom.length > 0) {
    throw new Error("FAIL: QuotationItem temp_bom should be cleared or marked converted");
  }
  console.log(`✓ Verified QuotationItem temp_bom is cleared in database (${JSON.stringify(refreshedQI?.temp_bom)})`);

  // 4. Test Deduplication: Run conversion again
  console.log("\n--- Executing 2nd Conversion Batch (Testing Deduplication) ---");
  await AppDataSource.transaction(async (manager) => {
    for (const conv of conversionPayload.conversions) {
      const cleanName = String(conv.name || "").trim();
      let childItem = await manager
        .createQueryBuilder(Item, "i")
        .where("LOWER(TRIM(i.itemName)) = LOWER(:name)", { name: cleanName })
        .getOne();

      if (!childItem) {
        const generatedItemId = await allocateNextItemId({ manager });
        childItem = itemRepo.create({
          itemId: generatedItemId,
          itemName: cleanName,
          description: conv.description || "",
          perUnitPrice: Number(conv.unitCost) || 0,
          item_type: conv.item_type || "Buy Only",
          unit_of_measure: conv.unit_of_measure || "Pieces",
          status: "Active",
        });
        childItem = await manager.save(Item, childItem);
      }
      // Assert it found the existing one
      if (childItem.id !== (conv.name === compAName ? createdA.id : createdB.id)) {
        throw new Error(`FAIL: Item was duplicated instead of reused! Got id=${childItem.id}`);
      }
    }
  });

  const countA = await itemRepo.count({ where: { itemName: compAName } });
  const countB = await itemRepo.count({ where: { itemName: compBName } });
  if (countA !== 1 || countB !== 1) {
    throw new Error(`FAIL: Duplicate items created! countA=${countA}, countB=${countB}`);
  }
  console.log(`✓ Verified NO duplicates created on second conversion run (countA=${countA}, countB=${countB})`);

  // Cleanup test data
  console.log("\n--- Cleaning Up Test Data ---");
  await bomRepo.delete({ parentItemId: parentItem.id });
  await qiRepo.delete({ quotation: { id: quotation.id } });
  await qRepo.delete({ id: quotation.id });
  await invRepo.delete({ itemId: createdA.id });
  await invRepo.delete({ itemId: createdB.id });
  await itemRepo.delete({ id: createdA.id });
  await itemRepo.delete({ id: createdB.id });
  await itemRepo.delete({ id: parentItem.id });
  console.log("✓ Cleanup complete");

  console.log("\n🎉 ALL VERIFICATION CHECKS PASSED SUCCESSFULLY! 🎉");
  process.exit(0);
}

runTest().catch((err) => {
  console.error("Test failed with error:", err);
  process.exit(1);
});
