import { AppDataSource } from "../config/data-source";
import { Quotation } from "../entity/Quotation";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { transferQuotationItemsToSalesOrder } from "./transferQuotationItemsToSalesOrder";

function recomputeOrderTotalsFromItems(order: SalesOrder, items: SalesOrderItem[]): void {
  const subtotal = items.reduce((sum, it) => sum + Number(it.total || 0), 0);
  order.subtotal = subtotal;
  order.total_amount =
    subtotal +
    Number(order.tax_amount || 0) +
    Number(order.shipping_cost || 0) +
    Number(order.certifications_charge || 0) -
    Number(order.discount || 0);
}

async function linkedQuotationsForOrder(order: SalesOrder): Promise<Quotation[]> {
  const quotationRepo = AppDataSource.getRepository(Quotation);
  const rows = await quotationRepo.find({
    where: { sales_order_id: order.id },
    relations: ["items"],
    order: { id: "ASC" },
  });
  if (
    order.quotation_id &&
    !rows.some((q) => Number(q.id) === Number(order.quotation_id))
  ) {
    const primary = await quotationRepo.findOne({
      where: { id: Number(order.quotation_id) },
      relations: ["items"],
    });
    if (primary) rows.unshift(primary);
  }
  return rows;
}

/**
 * Re-copy missing quotation lines onto a sales order (e.g. after lines were removed in error).
 * Skips lines already linked via quotation_item_id. Does not delete existing lines.
 */
export async function recoverSalesOrderLinesFromLinkedQuotations(salesOrderId: number): Promise<{
  ok: true;
  addedCount: number;
  quotationsProcessed: number;
  skippedAlreadyLinked: number;
  salesOrderId: number;
  salesOrderNumber: string;
  lineCountAfter: number;
  subtotal: number;
  totalAmount: number;
}> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const order = await soRepo.findOne({
    where: { id: salesOrderId },
    relations: ["items"],
  });
  if (!order) {
    throw Object.assign(new Error("Sales order not found"), { status: 404 });
  }

  const quotes = await linkedQuotationsForOrder(order);
  if (!quotes.length) {
    throw Object.assign(
      new Error(
        "No quotation is linked to this sales order. Link a won quotation first, or restore lines from a database backup."
      ),
      { status: 422 }
    );
  }

  let addedCount = 0;
  let skippedAlreadyLinked = 0;

  await AppDataSource.manager.transaction(async (manager) => {
    const managedOrder = await manager.getRepository(SalesOrder).findOne({
      where: { id: salesOrderId },
      relations: ["items"],
    });
    if (!managedOrder) {
      throw Object.assign(new Error("Sales order not found"), { status: 404 });
    }

    for (const quote of quotes) {
      const managedQuote = await manager.getRepository(Quotation).findOne({
        where: { id: quote.id },
        relations: ["items"],
      });
      if (!managedQuote) continue;
      const result = await transferQuotationItemsToSalesOrder(
        manager,
        managedOrder,
        managedQuote,
        null,
        true
      );
      addedCount += result.addedItems.length;
      skippedAlreadyLinked += result.skippedAlreadyLinked;
    }

    const items = await manager.getRepository(SalesOrderItem).find({
      where: { salesOrder: { id: salesOrderId } },
    });
    recomputeOrderTotalsFromItems(managedOrder, items);
    await manager.getRepository(SalesOrder).save(managedOrder);
  });

  const refreshed = await soRepo.findOne({
    where: { id: salesOrderId },
    relations: ["items"],
  });
  if (!refreshed) {
    throw Object.assign(new Error("Sales order not found after recovery"), { status: 500 });
  }

  return {
    ok: true,
    addedCount,
    quotationsProcessed: quotes.length,
    skippedAlreadyLinked,
    salesOrderId: refreshed.id,
    salesOrderNumber: refreshed.sales_order_number,
    lineCountAfter: (refreshed.items || []).length,
    subtotal: Number(refreshed.subtotal || 0),
    totalAmount: Number(refreshed.total_amount || 0),
  };
}
