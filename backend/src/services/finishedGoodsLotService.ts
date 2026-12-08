import { EntityManager, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { FinishedGoodsLot } from "../entity/FinishedGoodsLot";
import { SalesOrderItemFgReservation } from "../entity/SalesOrderItemFgReservation";
import { ItemInventory } from "../entity/ItemInventory";
import { ItemTransaction } from "../entity/ItemTransaction";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { InventoryService } from "./InventoryService";

export async function postFinishedGoodsToJobLot(
  manager: EntityManager,
  job: SalesOrderItemJob,
  catalogItemId: number,
  qty: number
): Promise<FinishedGoodsLot> {
  const postQty = Math.max(0, Math.floor(Number(qty) || 0));
  if (!catalogItemId || postQty <= 0) {
    throw new Error("Invalid finished goods lot post.");
  }

  let lot = await manager.findOne(FinishedGoodsLot, {
    where: { productionJobId: job.id, itemId: catalogItemId },
    lock: { mode: "pessimistic_write" },
  });

  if (!lot) {
    lot = manager.create(FinishedGoodsLot, {
      productionJobId: job.id,
      itemId: catalogItemId,
      qtyProduced: 0,
      qtyAvailable: 0,
      qtyReserved: 0,
      qtyShipped: 0,
      postedAt: new Date(),
    });
  }

  lot.qtyProduced = Number(lot.qtyProduced || 0) + postQty;
  lot.qtyAvailable = Number(lot.qtyAvailable || 0) + postQty;
  lot.postedAt = lot.postedAt || new Date();
  await manager.save(lot);

  await InventoryService.postFinishedGoodsToGeneralPool(manager, catalogItemId, postQty);

  const tx = manager.create(ItemTransaction, {
    itemId: catalogItemId,
    transactionType: "made",
    quantityChange: postQty,
    sourceType: "JobFinishedGoods",
    sourceId: lot.id,
    locationId: null,
    transactionDate: new Date(),
    notes: `Posted ${postQty} from job ${job.job_number || job.id}`,
    createdBy: null,
  });
  await manager.save(tx);

  return lot;
}

export type FinishedGoodsLotReservationDto = {
  id: number;
  quantity: number;
  qtyShipped: number;
  qtyOpen: number;
  shippedAt: Date | null;
  salesOrderItemId: number;
  salesOrderId: number | null;
  salesOrderNumber: string | null;
  lineTitle: string | null;
  orderedQty: number | null;
  qtyStillToReserve: number | null;
};

export async function listFinishedGoodsLotReservationsForItem(
  itemId: number
): Promise<Map<number, FinishedGoodsLotReservationDto[]>> {
  const resRepo = AppDataSource.getRepository(SalesOrderItemFgReservation);
  const rows = await resRepo
    .createQueryBuilder("r")
    .innerJoin("r.finishedGoodsLot", "lot")
    .leftJoinAndSelect("r.salesOrderItem", "soi")
    .leftJoinAndSelect("soi.salesOrder", "so")
    .where("lot.item_id = :itemId", { itemId })
    .orderBy("r.id", "ASC")
    .getMany();

  const byLot = new Map<number, FinishedGoodsLotReservationDto[]>();
  for (const r of rows) {
    const lotId = r.finishedGoodsLotId;
    const qty = Number(r.quantity || 0);
    const shipped = r.shippedAt ? qty : 0;
    const ordered = r.salesOrderItem ? Number(r.salesOrderItem.quantity || 0) : null;
    const lineReserved = r.salesOrderItem ? Number(r.salesOrderItem.reserve_qty || 0) : null;
    const dto: FinishedGoodsLotReservationDto = {
      id: r.id,
      quantity: qty,
      qtyShipped: shipped,
      qtyOpen: qty - shipped,
      shippedAt: r.shippedAt,
      salesOrderItemId: r.salesOrderItemId,
      salesOrderId: r.salesOrderItem?.salesOrder?.id ?? null,
      salesOrderNumber: r.salesOrderItem?.salesOrder?.sales_order_number ?? null,
      lineTitle: r.salesOrderItem?.itemTitle ?? null,
      orderedQty: ordered,
      qtyStillToReserve:
        ordered != null && lineReserved != null ? Math.max(0, ordered - lineReserved) : null,
    };
    const list = byLot.get(lotId) || [];
    list.push(dto);
    byLot.set(lotId, list);
  }
  return byLot;
}

export async function listFgReservationsForSalesOrderItem(salesOrderItemId: number) {
  const resRepo = AppDataSource.getRepository(SalesOrderItemFgReservation);
  const rows = await resRepo
    .createQueryBuilder("r")
    .leftJoinAndSelect("r.finishedGoodsLot", "lot")
    .leftJoinAndSelect("lot.productionJob", "job")
    .where("r.sales_order_item_id = :salesOrderItemId", { salesOrderItemId })
    .orderBy("r.id", "ASC")
    .getMany();

  return rows.map((r) => ({
    id: r.id,
    quantity: r.quantity,
    qtyShipped: r.shippedAt ? Number(r.quantity || 0) : 0,
    qtyOpen: r.shippedAt ? 0 : Number(r.quantity || 0),
    shippedAt: r.shippedAt,
    lotId: r.finishedGoodsLotId,
    jobNumber: r.finishedGoodsLot?.productionJob?.job_number || null,
    productionJobId: r.finishedGoodsLot?.productionJobId ?? null,
  }));
}

export async function listFinishedGoodsLotsForItem(
  itemId: number,
  filter?: "all" | "available" | "shipped" | "on_hand",
  opts?: { includeReservations?: boolean }
) {
  const repo = AppDataSource.getRepository(FinishedGoodsLot);
  const rows = await repo
    .createQueryBuilder("lot")
    .leftJoinAndSelect("lot.productionJob", "job")
    .where("lot.item_id = :itemId", { itemId })
    .orderBy("lot.posted_at", "DESC")
    .addOrderBy("lot.id", "DESC")
    .getMany();

  const filtered = rows.filter((lot) => {
    if (filter === "available") return Number(lot.qtyAvailable || 0) > 0;
    if (filter === "shipped") return Number(lot.qtyShipped || 0) > 0;
    if (filter === "on_hand") return Number(lot.qtyAvailable || 0) + Number(lot.qtyReserved || 0) > 0;
    return true;
  });

  const reservationsByLot =
    opts?.includeReservations !== false
      ? await listFinishedGoodsLotReservationsForItem(itemId)
      : new Map<number, FinishedGoodsLotReservationDto[]>();

  return filtered.map((lot) => ({
    id: lot.id,
    productionJobId: lot.productionJobId,
    jobNumber: lot.productionJob?.job_number || `Job ${lot.productionJobId}`,
    itemId: lot.itemId,
    qtyProduced: lot.qtyProduced,
    qtyAvailable: lot.qtyAvailable,
    qtyReserved: lot.qtyReserved,
    qtyShipped: lot.qtyShipped,
    postedAt: lot.postedAt,
    createdAt: lot.createdAt,
    reservations: reservationsByLot.get(lot.id) || [],
  }));
}

export function summarizeFinishedGoodsLots(
  lots: Array<{
    qtyProduced?: number;
    qtyAvailable?: number;
    qtyReserved?: number;
    qtyShipped?: number;
  }>
) {
  return lots.reduce(
    (acc, lot) => ({
      totalProduced: acc.totalProduced + Number(lot.qtyProduced || 0),
      totalAvailable: acc.totalAvailable + Number(lot.qtyAvailable || 0),
      totalReserved: acc.totalReserved + Number(lot.qtyReserved || 0),
      totalShipped: acc.totalShipped + Number(lot.qtyShipped || 0),
    }),
    { totalProduced: 0, totalAvailable: 0, totalReserved: 0, totalShipped: 0 }
  );
}

/** Align SO line reserve_qty / fulfillment_mode with FG reservation rows. */
export async function syncSalesOrderItemReserveFromFgReservations(manager?: EntityManager) {
  const em = manager ?? AppDataSource.manager;
  const resRepo = em.getRepository(SalesOrderItemFgReservation);
  const soiRepo = em.getRepository(SalesOrderItem);
  const rows = await resRepo
    .createQueryBuilder("r")
    .select("r.sales_order_item_id", "soiId")
    .addSelect("SUM(r.quantity)", "totalQty")
    .groupBy("r.sales_order_item_id")
    .getRawMany();

  for (const row of rows) {
    const soiId = Number(row.soiId);
    const totalQty = Number(row.totalQty || 0);
    if (!soiId || totalQty <= 0) continue;
    const soi = await soiRepo.findOne({ where: { id: soiId } });
    if (!soi) continue;
    const ordered = Math.max(0, Number(soi.quantity || 0));
    const clamped = Math.min(totalQty, ordered || totalQty);
    soi.reserve_qty = clamped;
    soi.fulfillment_mode =
      ordered > 0 && clamped >= ordered ? "STOCK_RESERVED" : clamped > 0 ? "PARTIAL_STOCK" : soi.fulfillment_mode;
    await soiRepo.save(soi);
  }
}

export async function reserveSalesOrderFromLots(
  manager: EntityManager,
  salesOrderItemId: number,
  catalogItemId: number,
  allocations: Array<{ lotId: number; quantity: number }>
): Promise<number> {
  let total = 0;
  for (const row of allocations) {
    const qty = Math.max(0, Math.floor(Number(row.quantity) || 0));
    if (qty <= 0) continue;
    const lot = await manager.findOne(FinishedGoodsLot, {
      where: { id: row.lotId, itemId: catalogItemId },
      lock: { mode: "pessimistic_write" },
    });
    if (!lot) throw new Error(`Finished goods lot ${row.lotId} not found.`);
    if (Number(lot.qtyAvailable || 0) < qty) {
      throw new Error(
        `Insufficient quantity on job lot ${lot.productionJobId}. Available ${lot.qtyAvailable}, required ${qty}.`
      );
    }
    lot.qtyAvailable = Number(lot.qtyAvailable || 0) - qty;
    lot.qtyReserved = Number(lot.qtyReserved || 0) + qty;
    await manager.save(lot);

    const reservation = manager.create(SalesOrderItemFgReservation, {
      salesOrderItemId,
      finishedGoodsLotId: lot.id,
      quantity: qty,
    });
    await manager.save(reservation);
    total += qty;
  }

  if (total > 0) {
    const inv = await manager.findOne(ItemInventory, {
      where: { itemId: catalogItemId, locationId: IsNull() },
      lock: { mode: "pessimistic_write" },
    });
    if (inv) {
      inv.quantityReserved = Number(inv.quantityReserved || 0) + total;
      inv.quantityAvailable = Math.max(
        0,
        Number(inv.quantityOnHand || 0) - Number(inv.quantityReserved || 0)
      );
      inv.lastTransactionDate = new Date();
      await manager.save(inv);
    }
  }

  return total;
}

export async function allocateFromFinishedGoodsLot(
  manager: EntityManager,
  jobId: number,
  itemId: number,
  finishedGoodsLotId: number,
  qty: number
): Promise<void> {
  const lot = await manager.findOne(FinishedGoodsLot, {
    where: { id: finishedGoodsLotId, itemId },
    lock: { mode: "pessimistic_write" },
  });
  if (!lot) throw new Error("Finished goods lot not found");
  const need = Number(qty);
  if (Number(lot.qtyAvailable || 0) < need) {
    throw new Error(`Insufficient stock in job lot. Available: ${lot.qtyAvailable}, Required: ${need}`);
  }
  lot.qtyAvailable = Number(lot.qtyAvailable || 0) - need;
  await manager.save(lot);

  const inv = await manager.findOne(ItemInventory, {
    where: { itemId, locationId: IsNull() },
    lock: { mode: "pessimistic_write" },
  });
  if (inv) {
    inv.quantityOnHand = Math.max(0, Number(inv.quantityOnHand || 0) - need);
    inv.quantityAvailable = Math.max(
      0,
      Number(inv.quantityOnHand || 0) - Number(inv.quantityReserved || 0)
    );
    inv.lastTransactionDate = new Date();
    await manager.save(inv);
  }

  const existing = await manager.findOne(JobMaterialAllocation, {
    where: { jobId, itemId, finishedGoodsLotId },
  });
  if (existing) {
    existing.quantityAllocated = Number(existing.quantityAllocated || 0) + need;
    await manager.save(existing);
  } else {
    await manager.save(
      manager.create(JobMaterialAllocation, {
        jobId,
        itemId,
        grnItemId: null,
        finishedGoodsLotId,
        quantityAllocated: need,
        originalQuantityAllocated: need,
      })
    );
  }
}