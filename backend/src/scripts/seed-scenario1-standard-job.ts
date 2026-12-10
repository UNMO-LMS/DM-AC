/**
 * Scenario 1 — standard sales-order job with mixed BOM stock (one component short).
 *
 * Creates: customer, make item, 2 BOM lines (screw in stock, stand out of stock),
 * single-op routing, quotation → sales order → production job.
 *
 * Usage (from backend/):
 *   npx ts-node --transpile-only src/scripts/seed-scenario1-standard-job.ts
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Customer } from "../entity/Customer";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { BOM } from "../entity/BOM";
import { Routing } from "../entity/Routing";
import { Quotation } from "../entity/Quotation";
import { QuotationItem } from "../entity/QuotationItem";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Machine } from "../entity/Machine";

const STAMP = `SC1-${Date.now().toString(36).toUpperCase()}`;
const PARENT_NAME = `Scenario 1 Wooden Table ${STAMP}`;
const SCREW_NAME = `Scenario 1 Metal Screw ${STAMP}`;
const STAND_NAME = `Scenario 1 Metal Stand ${STAMP}`;

async function nextItemCode(itemRepo: ReturnType<typeof AppDataSource.getRepository<Item>>) {
  const last = await itemRepo.find({ order: { id: "DESC" }, take: 1 });
  const nextId = last.length ? last[0].id + 1 : 1;
  return `IT#${String(nextId).padStart(4, "0")}`;
}

async function ensureStock(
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

async function main() {
  await AppDataSource.initialize();
  console.log("✅ Database connected\n");

  const customerRepo = AppDataSource.getRepository(Customer);
  const itemRepo = AppDataSource.getRepository(Item);
  const bomRepo = AppDataSource.getRepository(BOM);
  const routingRepo = AppDataSource.getRepository(Routing);
  const inventoryRepo = AppDataSource.getRepository(ItemInventory);
  const quotationRepo = AppDataSource.getRepository(Quotation);
  const quotationItemRepo = AppDataSource.getRepository(QuotationItem);
  const salesOrderRepo = AppDataSource.getRepository(SalesOrder);
  const salesOrderItemRepo = AppDataSource.getRepository(SalesOrderItem);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const machineRepo = AppDataSource.getRepository(Machine);

  const machine =
    (await machineRepo.findOne({ where: { status: "Active" }, order: { id: "ASC" } })) ||
    (await machineRepo.findOne({ where: {}, order: { id: "ASC" } }));

  const customer = await customerRepo.save(
    customerRepo.create({
      customerCode: STAMP,
      customerName: `Scenario 1 Customer ${STAMP}`,
      phoneNo: "0000000000",
      emailAddress: `scenario1-${STAMP.toLowerCase()}@example.invalid`,
      status: "Active",
    })
  );

  const screw = await itemRepo.save(
    itemRepo.create({
      itemId: await nextItemCode(itemRepo),
      itemName: SCREW_NAME,
      item_type: "Buy Only",
      status: "Active",
      unit_of_measure: "Pieces",
      perUnitPrice: 2,
      default_unit_price: 2,
    })
  );
  const stand = await itemRepo.save(
    itemRepo.create({
      itemId: await nextItemCode(itemRepo),
      itemName: STAND_NAME,
      item_type: "Buy Only",
      status: "Active",
      unit_of_measure: "Pieces",
      perUnitPrice: 15,
      default_unit_price: 15,
    })
  );
  const parent = await itemRepo.save(
    itemRepo.create({
      itemId: await nextItemCode(itemRepo),
      itemName: PARENT_NAME,
      item_type: "Make Sell",
      status: "Active",
      unit_of_measure: "Pieces",
      perUnitPrice: 120,
      default_unit_price: 120,
      description: "End-to-end Scenario 1 test item (SO → job → BOM shortage → PO → allocate → machinist)",
    })
  );

  await ensureStock(inventoryRepo, screw.id, 48);
  await ensureStock(inventoryRepo, stand.id, 0);

  await bomRepo.save(
    bomRepo.create({
      parentItemId: parent.id,
      componentItemId: screw.id,
      quantityPerUnit: 2,
      unitOfMeasure: "Pieces",
      includeCostInBom: true,
      unitPrice: 2,
      notes: "Scenario 1 — in stock",
    })
  );
  await bomRepo.save(
    bomRepo.create({
      parentItemId: parent.id,
      componentItemId: stand.id,
      quantityPerUnit: 2,
      unitOfMeasure: "Pieces",
      includeCostInBom: true,
      unitPrice: 15,
      notes: "Scenario 1 — intentionally out of stock",
    })
  );

  await routingRepo.save(
    routingRepo.create({
      itemId: parent.id,
      operationName: "Mill / machine op",
      operationSequence: 1,
      machineType: machine?.name || "CNC Mill",
      setupTimeMinutes: 2,
      runtimePerUnitMinutes: 2,
      firstOffRequired: true,
      firstOffDurationMinutes: 5,
      firstOffCost: 0,
      isSubcontracted: false,
    })
  );

  const quotation = await quotationRepo.save(
    quotationRepo.create({
      quotation_number: `Q-${STAMP}`,
      customer_id: customer.id,
      customer_name: customer.customerName,
      customer_phone: customer.phoneNo,
      customer_email: customer.emailAddress,
      status: "Won",
      quotation_type: "calculator",
      currency_code: "GBP",
      quoted_date: new Date().toISOString().slice(0, 10),
      auto_status_enabled: false,
      subtotal: 120,
      total_amount: 120,
      include_tax: false,
    })
  );

  const quotationItem = await quotationItemRepo.save(
    quotationItemRepo.create({
      quotation,
      item_title: parent.itemName,
      item_subtitle: "Scenario 1 lifecycle test",
      itemId: parent.id,
      quantity: 1,
      price: 120,
      total: 120,
      isWon: true,
    })
  );

  const salesOrder = await salesOrderRepo.save(
    salesOrderRepo.create({
      sales_order_number: `SO-${STAMP}`,
      quotation_id: quotation.id,
      customer_id: customer.id,
      customer_name: customer.customerName,
      customer_phone: customer.phoneNo,
      customer_email: customer.emailAddress,
      status: "In Progress",
      currency_code: "GBP",
      subtotal: 120,
      total_amount: 120,
      include_tax: false,
    })
  );
  quotation.sales_order_id = salesOrder.id;
  await quotationRepo.save(quotation);

  const soItem = await salesOrderItemRepo.save(
    salesOrderItemRepo.create({
      salesOrder,
      itemTitle: parent.itemName,
      itemSubtitle: "Scenario 1 lifecycle test",
      itemId: parent.id,
      quotation_item_id: quotationItem.id,
      quantity: 1,
      price: 120,
      total: 120,
      reserve_qty: 0,
      received_qty: 0,
      fulfillment_mode: "make",
    })
  );

  const job = await jobRepo.save(
    jobRepo.create({
      item: soItem,
      job_number: `J-${STAMP}`,
      status: "Pending",
      priority: "Medium",
      ordered_qty: 1,
      produced_qty: 0,
      shipped_qty: 0,
      job_notes: "Scenario 1 standard manufacture — BOM shortage on stand component",
    })
  );

  console.log("\n--- Scenario 1 test data ---");
  console.log(`Customer:     ${customer.customerName} (id ${customer.id})`);
  console.log(`Make item:    ${parent.itemName} (catalog id ${parent.id}, ${parent.itemId})`);
  console.log(`Screw stock:  48 pcs (component id ${screw.id})`);
  console.log(`Stand stock:  0 pcs (component id ${stand.id}) — expect BOM alert + Create PO`);
  console.log(`Sales order:  ${salesOrder.sales_order_number} (id ${salesOrder.id})`);
  console.log(`Job:          ${job.job_number} (id ${job.id})`);
  console.log(`\nOpen job:     /jobs/${job.id}`);
  console.log(`Open SO:      /sales-orders/edit/${salesOrder.id}`);
  console.log("\nFlow: Check Components → Create PO → receive GRN → Allocate Resources → schedule ops → machinist portal.\n");

  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
