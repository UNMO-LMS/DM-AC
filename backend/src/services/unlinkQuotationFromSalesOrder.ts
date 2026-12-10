import { EntityManager, In, IsNull } from "typeorm";
import { Quotation } from "../entity/Quotation";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { ItemInventory } from "../entity/ItemInventory";

export type UnlinkQuotationResult = {
  salesOrderId: number | null;
  removedItemIds: number[];
  removedCount: number;
};

/**
 * Detach a quotation from its sales order and remove SO lines that originated
 * from this quotation (matched via quotation_item_id).
 *
 * Optional `onlyQuotationItemIds` limits removal to specific quote lines
 * (e.g. the line the user tried to delete) — remaining quote lines stay on the SO
 * only if we keep the link; when fully unlinking we always remove all matching lines.
 */
export async function unlinkQuotationFromSalesOrder(
  manager: EntityManager,
  quotationId: number,
  options?: {
    /** When set, only remove SO lines for these quotation_item ids (still unlinks the quote). */
    onlyQuotationItemIds?: number[] | null;
  }
): Promise<UnlinkQuotationResult> {
  const qRepo = manager.getRepository(Quotation);
  const soRepo = manager.getRepository(SalesOrder);
  const itemRepo = manager.getRepository(SalesOrderItem);
  const jobRepo = manager.getRepository(SalesOrderItemJob);
  const invRepo = manager.getRepository(ItemInventory);

  const quotation = await qRepo.findOne({
    where: { id: quotationId },
    relations: ["items"],
  });
  if (!quotation) {
    throw Object.assign(new Error("Quotation not found"), { status: 404 });
  }

  let salesOrderId = quotation.sales_order_id ? Number(quotation.sales_order_id) : null;
  if (!salesOrderId) {
    const linkedSo = await soRepo.findOne({ where: { quotation_id: quotationId } });
    if (linkedSo) salesOrderId = linkedSo.id;
  }
  if (!salesOrderId) {
    return { salesOrderId: null, removedItemIds: [], removedCount: 0 };
  }

  const quoteItemIds = (quotation.items || [])
    .map((qi: any) => Number(qi.id))
    .filter((n) => !Number.isNaN(n));

  let targetQiIds = quoteItemIds;
  if (options?.onlyQuotationItemIds?.length) {
    const wanted = new Set(options.onlyQuotationItemIds.map(Number));
    targetQiIds = quoteItemIds.filter((id) => wanted.has(id));
  }

  const soItems = await itemRepo.find({
    where: { salesOrder: { id: salesOrderId } },
  });

  const toRemove = soItems.filter(
    (it) =>
      it.quotation_item_id != null && targetQiIds.includes(Number(it.quotation_item_id))
  );

  if (toRemove.length) {
    const itemIds = toRemove.map((it) => it.id);
    const blockingJobs = await jobRepo.count({
      where: { item: { id: In(itemIds) } as any },
    });
    if (blockingJobs > 0) {
      throw Object.assign(
        new Error(
          `Cannot unlink quotation: ${blockingJobs} associated job(s) still exist on linked sales order item(s). Delete those jobs first.`
        ),
        { status: 400 }
      );
    }

    for (const remItem of toRemove) {
      if (remItem.itemId && (remItem.reserve_qty || 0) > 0) {
        const inv = await invRepo.findOne({
          where: { itemId: remItem.itemId, locationId: IsNull() },
          lock: { mode: "pessimistic_write" },
        });
        if (inv) {
          const resQty = Number(remItem.reserve_qty || 0);
          inv.quantityReserved = Math.max(0, (Number(inv.quantityReserved) || 0) - resQty);
          inv.quantityAvailable = (Number(inv.quantityOnHand) || 0) - inv.quantityReserved;
          inv.lastTransactionDate = new Date();
          await invRepo.save(inv);
        }
      }
    }
    await itemRepo.remove(toRemove);
  }

  quotation.sales_order_id = null;
  await qRepo.save(quotation);

  const so = await soRepo.findOne({ where: { id: salesOrderId }, relations: ["items"] });
  if (so) {
    if (Number(so.quotation_id) === quotationId) {
      const other = await qRepo
        .createQueryBuilder("q")
        .where("q.sales_order_id = :soId", { soId: salesOrderId })
        .andWhere("q.id != :qid", { qid: quotationId })
        .orderBy("q.id", "ASC")
        .getOne();
      so.quotation_id = other?.id ?? null;
    }

    const remaining = await itemRepo.find({ where: { salesOrder: { id: salesOrderId } } });
    const subtotal = remaining.reduce((sum, it) => sum + Number(it.total || 0), 0);
    const shipping = Number(so.shipping_cost || 0);
    const cert = Number(so.certifications_charge || 0);
    const discount = Number(so.discount || 0);
    const taxable = Math.max(0, subtotal + shipping + cert - discount);
    const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
    so.subtotal = round2(subtotal);
    so.tax_amount = so.include_tax === false ? 0 : round2(taxable * 0.2);
    so.total_amount = round2(
      subtotal + Number(so.tax_amount || 0) + shipping + cert - discount
    );
    so.items = remaining;
    await soRepo.save(so);
  }

  return {
    salesOrderId,
    removedItemIds: toRemove.map((i) => i.id),
    removedCount: toRemove.length,
  };
}
