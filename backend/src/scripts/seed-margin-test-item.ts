/**
 * Seeds a make item + BOM component + inventory + 2-step routing for margin testing.
 *
 * Op 1: AZ-400A EDM Machine — 2 min setup, 2 min runtime/unit
 * Op 2: XD38 Sliding Head — 20 min setup, 20 min runtime/unit
 *
 * Usage: npx ts-node --transpile-only src/scripts/seed-margin-test-item.ts
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { BOM } from "../entity/BOM";
import { Routing } from "../entity/Routing";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";

const PARENT_NAME = "Margin Test Assembly";
const COMPONENT_NAME = "Margin Test Raw Material";
const MACHINE_OP1 = "AZ-400A EDM Machine";
const MACHINE_OP2 = "XD38 Sliding Head";

async function getNextItemCode(itemRepo: ReturnType<typeof AppDataSource.getRepository<Item>>) {
  const lastItem = await itemRepo.find({ order: { id: "DESC" }, take: 1 });
  const nextId = lastItem.length > 0 ? lastItem[0].id + 1 : 1;
  return `IT#${nextId.toString().padStart(4, "0")}`;
}

async function ensureInventory(
  inventoryRepo: ReturnType<typeof AppDataSource.getRepository<ItemInventory>>,
  itemId: number,
  qty: number
) {
  let inv = await inventoryRepo.findOne({ where: { itemId } });
  if (!inv) {
    inv = inventoryRepo.create({
      itemId,
      quantityOnHand: qty,
      quantityAvailable: qty,
      quantityReserved: 0,
      quantityIncoming: 0,
      quantityDemand: 0,
    });
  } else {
    inv.quantityOnHand = qty;
    inv.quantityAvailable = qty;
  }
  await inventoryRepo.save(inv);
}

async function ensureMachineHourlyRate(machine: Machine, defaultHourly: number): Promise<number> {
  const costVarRepo = AppDataSource.getRepository(MachineCostVariable);
  const vars = await costVarRepo.find({ where: { machineId: machine.id } });
  const total = vars.reduce((s, v) => s + Number(v.price || 0), 0);
  if (total > 0) return Math.round(total * 100) / 100;

  const variable = costVarRepo.create({
    machineId: machine.id,
    variableName: "Machine hourly rate",
    price: defaultHourly,
    notes: "Seeded for margin test — edit in Scheduling → Machine → Cost Calculator",
  });
  await costVarRepo.save(variable);
  console.log(`+ Added cost variable for ${machine.name}: £${defaultHourly}/hr`);
  return defaultHourly;
}

async function main() {
  await AppDataSource.initialize();
  console.log("✅ Database connected\n");

  const itemRepo = AppDataSource.getRepository(Item);
  const bomRepo = AppDataSource.getRepository(BOM);
  const routingRepo = AppDataSource.getRepository(Routing);
  const inventoryRepo = AppDataSource.getRepository(ItemInventory);
  const machineRepo = AppDataSource.getRepository(Machine);

  const machine1 = await machineRepo.findOne({ where: { name: MACHINE_OP1 } });
  const machine2 = await machineRepo.findOne({ where: { name: MACHINE_OP2 } });
  if (!machine1 || !machine2) {
    throw new Error(
      `Missing machines. Run npm run db:seed:machines first. Need: ${MACHINE_OP1}, ${MACHINE_OP2}`
    );
  }

  let component = await itemRepo.findOne({ where: { itemName: COMPONENT_NAME } });
  if (!component) {
    component = itemRepo.create({
      itemId: await getNextItemCode(itemRepo),
      itemName: COMPONENT_NAME,
      item_type: "Buy Only",
      status: "Active",
      unit_of_measure: "Pieces",
      perUnitPrice: 5,
      default_unit_price: 5,
      description: "BOM component for margin test item",
    });
    await itemRepo.save(component);
    console.log(`+ Created component: ${component.itemName} (id ${component.id}, ${component.itemId})`);
  } else {
    console.log(`= Component exists: ${component.itemName} (id ${component.id})`);
  }

  let parent = await itemRepo.findOne({ where: { itemName: PARENT_NAME } });
  if (!parent) {
    parent = itemRepo.create({
      itemId: await getNextItemCode(itemRepo),
      itemName: PARENT_NAME,
      item_type: "Make Sell",
      status: "Active",
      unit_of_measure: "Pieces",
      perUnitPrice: 100,
      default_unit_price: 100,
      description: "Two-op routing item for margin / labor actual-time testing",
    });
    await itemRepo.save(parent);
    console.log(`+ Created make item: ${parent.itemName} (id ${parent.id}, ${parent.itemId})`);
  } else {
    console.log(`= Make item exists: ${parent.itemName} (id ${parent.id})`);
  }

  await ensureInventory(inventoryRepo, component.id, 500);
  await ensureInventory(inventoryRepo, parent.id, 50);
  console.log("✓ Inventory set (component: 500, parent: 50)");

  let bom = await bomRepo.findOne({
    where: { parentItemId: parent.id, componentItemId: component.id },
  });
  if (!bom) {
    bom = bomRepo.create({
      parentItemId: parent.id,
      componentItemId: component.id,
      quantityPerUnit: 1,
      unitOfMeasure: "Pieces",
      includeCostInBom: true,
    });
    await bomRepo.save(bom);
    console.log("+ BOM line created (1× component per assembly)");
  } else {
    console.log("= BOM line already exists");
  }

  const routingSteps = [
    {
      sequence: 1,
      name: MACHINE_OP1,
      machineType: machine1.name,
      setup: 2,
      runtime: 2,
      hourly: await ensureMachineHourlyRate(machine1, 55),
    },
    {
      sequence: 2,
      name: MACHINE_OP2,
      machineType: machine2.name,
      setup: 20,
      runtime: 20,
      hourly: await ensureMachineHourlyRate(machine2, 48),
    },
  ];

  for (const step of routingSteps) {
    const existing = await routingRepo.findOne({
      where: { itemId: parent.id, operationSequence: step.sequence },
    });
    if (existing) {
      existing.operationName = step.name;
      existing.machineType = step.machineType;
      existing.setupTimeMinutes = step.setup;
      existing.runtimePerUnitMinutes = step.runtime;
      existing.hourlyCostPerHour = step.hourly;
      existing.isSubcontracted = false;
      await routingRepo.save(existing);
      console.log(`= Updated routing op ${step.sequence}: ${step.machineType} (${step.setup}+${step.runtime} min)`);
    } else {
      const routing = routingRepo.create({
        itemId: parent.id,
        operationSequence: step.sequence,
        operationName: step.name,
        machineType: step.machineType,
        setupTimeMinutes: step.setup,
        runtimePerUnitMinutes: step.runtime,
        hourlyCostPerHour: step.hourly,
        isSubcontracted: false,
      });
      await routingRepo.save(routing);
      console.log(`+ Created routing op ${step.sequence}: ${step.machineType} (${step.setup}+${step.runtime} min)`);
    }
  }

  console.log("\n=== Margin test item ready ===");
  console.log(`Parent item id: ${parent.id} (${parent.itemId}) — ${PARENT_NAME}`);
  console.log(`Component id: ${component.id} (${component.itemId})`);
  console.log(`Routing: ${MACHINE_OP1} 2+2 min → ${MACHINE_OP2} 20+20 min`);
  console.log("\nTo test margin: create a sales order/job for this item, run op 1 at planned time,");
  console.log("then complete op 2 with 1 min setup + 1 min labor (via machinist portal actual-time prompt).");

  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
