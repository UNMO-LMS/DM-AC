import { AppDataSource } from "./src/data-source";
import { Item } from "./src/entity/Item";

async function run() {
  await AppDataSource.initialize();
  const itemRepo = AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { itemName: "testingggggg" } });
  console.log("ITEM ID:", item?.id);
  console.log("TEMP BOM TYPE:", typeof item?.temp_bom);
  console.log("TEMP BOM VALUE:", item?.temp_bom);
  process.exit(0);
}

run().catch(console.error);
