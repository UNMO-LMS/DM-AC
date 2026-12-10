/**
 * Demo data for finished-goods lots, stock jobs, SO reservations, and shipped qty.
 *
 * Creates ~12 stock jobs across up to 4 assembly catalog items, posts FG lots
 * (available / reserved / shipped mix), and ties some lots to existing SO lines.
 *
 * Usage (from backend/):
 *   npx ts-node --transpile-only src/scripts/seed-fg-tracking-demo.ts
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { FinishedGoodsLot } from "../entity/FinishedGoodsLot";
import { SalesOrderItemFgReservation } from "../entity/SalesOrderItemFgReservation";
import { ASSEMBLIES_COMPONENT_CATEGORY } from "../constants/inventoryCategories";
import {
  postFinishedGoodsToJobLot,
  reserveSalesOrderFromLots,
  syncSalesOrderItemReserveFromFgReservations,
} from "../services/finishedGoodsLotService";

const STAMP = `FGDEMO-${Date.now().toString(36).toUpperCase()}`;

async function findAssemblyItems(itemRepo: ReturnType<typeof AppDataSource.getRepository<Item>>) {
  const qb = itemRepo
    .createQueryBuilder("item")
    .where("item.inventory_category = :cat", { cat: ASSEMBLIES_COMPONENT_CATEGORY })
    .andWhere("COALESCE(item.inventory_v2_listed, 0) = 1")
    .andWhere("EXISTS (SELECT 1 FROM bom b WHERE b.parent_item_id = item.id)")
    .andWhere("EXISTS (SELECT 1 FROM routing r WHERE r.item_id = item.id)")
    .orderBy("item.id", "ASC")
    .take(4);
  return qb.getMany();
}

async function createStockJob(
  jobRepo: ReturnType<typeof AppDataSource.getRepository<SalesOrderItemJob>>,
  catalogItemId: number,
  qty: number,
  status: string
) {
  const job = jobRepo.create({
    item: null,
    catalogItemId,
    jobOrigin: "stock",
    status,
    priority: "Medium",
    ordered_qty: qty,
    produced_qty: status === "Completed" ? qty : 0,
    shipped_qty: 0,
    job_type: "Production",
    job_notes: `[${STAMP}] Demo stock job for FG tracking.`,
    sourceType: "stock_manufacture",
    resourcesAllocated: status === "Completed",
    is_fully_subcontracted: false,
  });
  await jobRepo.save(job);
  job.job_number = `SJ-${String(job.id).padStart(5, "0")}`;
  await jobRepo.save(job);
  return job;
}

async function main() {
  await AppDataSource.initialize();
  console.log("✅ Database connected\n");

  const itemRepo = AppDataSource.getRepository(Item);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const soItemRepo = AppDataSource.getRepository(SalesOrderItem);

  const assemblies = await findAssemblyItems(itemRepo);
  if (!assemblies.length) {
    console.error(
      "No assembly components with BOM+routing found. List assemblies in Inventory v2 first."
    );
    await AppDataSource.destroy();
    process.exit(1);
  }

  console.log(
    `Using ${assemblies.length} assembly item(s): ${assemblies.map((a) => a.itemName).join(", ")}\n`
  );

  const jobsCreated: SalesOrderItemJob[] = [];
  const qtyPattern = [24, 18, 12, 30, 8, 20, 15, 10, 6, 22, 14, 16];
  let qi = 0;

  for (let i = 0; i < 12; i++) {
    const assembly = assemblies[i % assemblies.length];
    const qty = qtyPattern[i % qtyPattern.length];
    const status = i < 8 ? "Completed" : "Active";
    const job = await createStockJob(jobRepo, assembly.id, qty, status);
    jobsCreated.push(job);
    console.log(`  Job ${job.job_number} · ${assembly.itemName} · qty ${qty} · ${status}`);
  }

  const lots: FinishedGoodsLot[] = [];
  await AppDataSource.transaction(async (tx) => {
    for (const job of jobsCreated) {
      if (job.status !== "Completed" || !job.catalogItemId) continue;
      const postQty = Number(job.ordered_qty || 0);
      const lot = await postFinishedGoodsToJobLot(tx, job, job.catalogItemId, postQty);
      lots.push(lot);
    }
  });
  console.log(`\n✅ Posted ${lots.length} finished-goods lot(s)\n`);

  const lotRepo = AppDataSource.getRepository(FinishedGoodsLot);
  const refreshedLots = await lotRepo.find({ order: { id: "ASC" } });

  const soLines = await soItemRepo
    .createQueryBuilder("soi")
    .innerJoinAndSelect("soi.salesOrder", "so")
    .where("soi.itemId IS NOT NULL")
    .orderBy("soi.id", "DESC")
    .take(8)
    .getMany();

  let reserved = 0;
  if (soLines.length && refreshedLots.length) {
    await AppDataSource.transaction(async (tx) => {
      for (let i = 0; i < Math.min(5, soLines.length, refreshedLots.length); i++) {
        const line = soLines[i];
        const catalogId = Number(line.itemId);
        if (!catalogId) continue;
        const lot = refreshedLots.find((l) => l.itemId === catalogId && Number(l.qtyAvailable) > 0);
        if (!lot) continue;
        const take = Math.min(3, Number(lot.qtyAvailable), Number(line.quantity || 1));
        if (take <= 0) continue;
        try {
          await reserveSalesOrderFromLots(tx, line.id, catalogId, [{ lotId: lot.id, quantity: take }]);
          reserved += take;
          console.log(`  Reserved ${take} from lot ${lot.id} → SO line ${line.id} (${line.itemTitle})`);
        } catch (e) {
          console.warn("  Skip reserve:", (e as Error).message);
        }
      }
    });
  }

  const resRepo = AppDataSource.getRepository(SalesOrderItemFgReservation);
  const reservations = await resRepo.find({ take: 3, order: { id: "ASC" } });
  for (const res of reservations) {
    const lot = await lotRepo.findOne({ where: { id: res.finishedGoodsLotId } });
    if (!lot) continue;
    const shipQty = Math.min(Number(res.quantity), 1);
    lot.qtyReserved = Math.max(0, Number(lot.qtyReserved) - shipQty);
    lot.qtyShipped = Number(lot.qtyShipped || 0) + shipQty;
    await lotRepo.save(lot);
    res.shippedAt = new Date();
    await resRepo.save(res);
    console.log(`  Shipped ${shipQty} from reservation ${res.id} on lot ${lot.id}`);
  }

  await syncSalesOrderItemReserveFromFgReservations();
  console.log("  Synced sales order line reserve_qty from FG reservations");

  const soJobs = await jobRepo.find({
    where: { jobOrigin: "sales_order" },
    order: { id: "DESC" },
    take: 5,
  });
  for (let i = 0; i < soJobs.length; i++) {
    const j = soJobs[i];
    if (i % 2 === 0) {
      j.shipped_qty = Math.min(Number(j.produced_qty || j.ordered_qty || 0), Math.max(1, i + 1));
      j.status = j.shipped_qty >= Number(j.ordered_qty || 0) ? "Completed" : j.status;
    }
    await jobRepo.save(j);
  }

  console.log(`\n✅ Demo seed complete (${STAMP})`);
  console.log(`   Stock jobs: ${jobsCreated.length}`);
  console.log(`   FG lots posted: ${lots.length}`);
  console.log(`   SO reserve units: ${reserved}`);
  console.log("\nView: Items → Assembly → Production receipts tab");
  console.log("      Sales order → line → warehouse reserve / item lots");

  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});