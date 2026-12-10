/**
 * Re-runnable QA fixture: quotation QT-QA-BOM-RESPONSIVE
 * — one catalog line with long title/description, 4+ BOM components, 7+ routing ops.
 *
 * Usage (from backend/):
 *   npm run db:seed:quotation-bom-responsive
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

const QUOTE_NUMBER = "QT-QA-BOM-RESPONSIVE";
const PARENT_NAME = "QA BOM Responsive Battery Assembly";
const PARENT_DESC =
  "Precision ER Collet (10 Micron Run-Out) — extended description for responsive QA: verify header stacking, currency £12,345.67 totals, and BOM card layout on narrow viewports.";

const COMPONENT_TITLES = [
  "QA Consumable Grade 5 Titanium Fastener with Extended Catalog Label A",
  "QA Raw Material Billet Stock Inconel 718 Long Name for Overflow Test",
  "QA Tooling Carbide Insert Holder Assembly Sub-Label C",
  "QA Assembly Sub-Panel Wiring Harness Kit Long Descriptor D",
] as const;

const OPERATIONS = [
  "Pick and kit components",
  "Doosan Puma 2600 turning centre",
  "HAAS VF-2SS milling operation",
  "Manual deburr and inspection",
  "CMM dimensional verification",
  "Ultrasonic cleaning cycle",
  "Final pack and dispatch prep",
] as const;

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

  let customer =
    (await customerRepo.findOne({ where: { customerName: "QA BOM Responsive Customer" } })) ||
    (await customerRepo.save(
      customerRepo.create({
        customerCode: "QA-BOM-RSP",
        customerName: "QA BOM Responsive Customer",
        phoneNo: "+442070000000",
        emailAddress: "qa-bom-responsive@example.invalid",
        status: "Active",
        paymentTerms: "Net 30",
        currencyCode: "GBP",
      })
    ));

  let parent = await itemRepo.findOne({ where: { itemName: PARENT_NAME } });
  if (!parent) {
    parent = await itemRepo.save(
      itemRepo.create({
        itemId: await nextItemCode(itemRepo),
        itemName: PARENT_NAME,
        item_type: "Make Sell",
        status: "Active",
        unit_of_measure: "Pieces",
        perUnitPrice: 12345.67,
        default_unit_price: 12345.67,
        description: PARENT_DESC,
        itemSubtitle: PARENT_DESC,
      })
    );
  } else {
    parent.description = PARENT_DESC;
    parent.itemSubtitle = PARENT_DESC;
    parent.perUnitPrice = 12345.67;
    parent.default_unit_price = 12345.67;
    parent.status = "Active";
    await itemRepo.save(parent);
  }

  await bomRepo.delete({ parentItemId: parent.id });
  await routingRepo.delete({ itemId: parent.id });

  const componentIds: number[] = [];
  for (let i = 0; i < COMPONENT_TITLES.length; i++) {
    const title = COMPONENT_TITLES[i];
    let comp = await itemRepo.findOne({ where: { itemName: title } });
    if (!comp) {
      comp = await itemRepo.save(
        itemRepo.create({
          itemId: await nextItemCode(itemRepo),
          itemName: title,
          item_type: "Buy Only",
          status: "Active",
          unit_of_measure: "Pieces",
          perUnitPrice: 10 + i * 5,
          default_unit_price: 10 + i * 5,
        })
      );
    }
    componentIds.push(comp.id);
    await ensureStock(inventoryRepo, comp.id, 100);
    await bomRepo.save(
      bomRepo.create({
        parentItemId: parent.id,
        componentItemId: comp.id,
        quantityPerUnit: 1 + i * 0.25,
        unitOfMeasure: "Pieces",
        includeCostInBom: true,
        unitPrice: 10 + i * 5,
        notes: `QA BOM responsive line ${i + 1}`,
      })
    );
  }

  for (let i = 0; i < OPERATIONS.length; i++) {
    await routingRepo.save(
      routingRepo.create({
        itemId: parent.id,
        operationName: OPERATIONS[i],
        operationSequence: i + 1,
        machineType: "CNC Mill",
        setupTimeMinutes: 10 + i * 5,
        runtimePerUnitMinutes: 2 + i,
        firstOffRequired: i === 0,
        firstOffDurationMinutes: i === 0 ? 5 : 0,
        firstOffCost: 0,
        isSubcontracted: false,
      })
    );
  }

  let quotation = await quotationRepo.findOne({ where: { quotation_number: QUOTE_NUMBER } });
  if (!quotation) {
    quotation = quotationRepo.create({
      quotation_number: QUOTE_NUMBER,
      customer_id: customer.id,
      customer_name: customer.customerName,
      customer_phone: customer.phoneNo,
      customer_email: customer.emailAddress,
      customer_address: "QA Responsive Test Address",
      status: "Active",
      quotation_type: "calculator",
      currency_code: "GBP",
      quoted_date: new Date().toISOString().slice(0, 10),
      expiration_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      auto_status_enabled: false,
      subtotal: 12345.67,
      total_amount: 12345.67,
      include_tax: false,
      payment_terms: "70% upfront",
    });
  } else {
    quotation.customer_id = customer.id;
    quotation.customer_name = customer.customerName;
    quotation.status = "Active";
    quotation.currency_code = "GBP";
    quotation.subtotal = 12345.67;
    quotation.total_amount = 12345.67;
  }
  quotation = await quotationRepo.save(quotation);

  const existingLines = await quotationItemRepo.find({
    where: { quotation: { id: quotation.id } as any },
  });
  if (existingLines.length > 0) {
    await quotationItemRepo.remove(existingLines);
  }

  await quotationItemRepo.save(
    quotationItemRepo.create({
      quotation,
      item_title: parent.itemName,
      item_subtitle: PARENT_DESC,
      itemId: parent.id,
      quantity: 1,
      price: 12345.67,
      total: 12345.67,
      pricing_mode: "calculator",
      isWon: true,
      lead_time: "4 weeks",
    })
  );

  console.log("\n--- QT-QA-BOM-RESPONSIVE ready ---");
  console.log(`Quotation id: ${quotation.id}`);
  console.log(`Quotation number: ${QUOTE_NUMBER}`);
  console.log(`Parent item id: ${parent.id} (${parent.itemId})`);
  console.log(`BOM lines: ${COMPONENT_TITLES.length}`);
  console.log(`Routing ops: ${OPERATIONS.length}`);
  console.log(`Open: http://localhost:4000/app/quotations/edit/${quotation.id}`);
  console.log("Select the line → Open full item (BOM / Routing overlay).\n");

  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});