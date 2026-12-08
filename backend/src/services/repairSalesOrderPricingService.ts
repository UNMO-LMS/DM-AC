import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { QuotationItem } from "../entity/QuotationItem";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemEditHistory } from "../entity/SalesOrderItemEditHistory";

export type RepairPricingLineResult = {
  salesOrderItemId: number;
  salesOrderId: number;
  itemTitle: string;
  source: "quotation" | "edit_history";
  previousPrice: number;
  restoredPrice: number;
  previousPricingMode: string | null;
  restoredPricingMode: string | null;
};

function recomputeOrderTotals(order: SalesOrder, items: SalesOrderItem[]): void {
  const subtotal = items.reduce((sum, it) => sum + Number(it.total || 0), 0);
  order.subtotal = subtotal;
  order.total_amount =
    subtotal +
    Number(order.tax_amount || 0) +
    Number(order.shipping_cost || 0) +
    Number(order.certifications_charge || 0) -
    Number(order.discount || 0);
}

async function lastGoodPriceFromHistory(salesOrderItemId: number): Promise<number | null> {
  const histRepo = AppDataSource.getRepository(SalesOrderItemEditHistory);
  const rows = await histRepo.find({
    where: { salesOrderItemId, fieldName: "price", changeType: "update" },
    order: { id: "DESC" },
    take: 30,
  });
  for (const row of rows) {
    const oldP = Number(row.oldValue) || 0;
    const newP = Number(row.newValue) || 0;
    if (oldP > 0 && newP === 0) return oldP;
  }
  const earliest = await histRepo.findOne({
    where: { salesOrderItemId, fieldName: "price" },
    order: { id: "ASC" },
  });
  if (earliest) {
    const first = Number(earliest.newValue ?? earliest.oldValue) || 0;
    if (first > 0) return first;
  }
  return null;
}

/**
 * Restore unit price / pricing_mode on lines corrupted when the UI treated null pricing_mode
 * as calculator and overwrote manual prices with £0 on save.
 */
export async function repairCorruptedSalesOrderPricing(args: {
  salesOrderId?: number;
  dryRun?: boolean;
}): Promise<{
  dryRun: boolean;
  scanned: number;
  repaired: number;
  skipped: number;
  lines: RepairPricingLineResult[];
  salesOrdersUpdated: number[];
}> {
  const dryRun = args.dryRun !== false;
  const itemRepo = AppDataSource.getRepository(SalesOrderItem);
  const qb = itemRepo
    .createQueryBuilder("i")
    .innerJoinAndSelect("i.salesOrder", "o")
    .where("i.pricing_mode = :calc", { calc: "calculator" })
    .andWhere("(i.price = 0 OR i.total = 0)");

  if (args.salesOrderId) {
    qb.andWhere("o.id = :soId", { soId: args.salesOrderId });
  }

  const suspects = await qb.getMany();
  const lines: RepairPricingLineResult[] = [];
  const touchedOrderIds = new Set<number>();
  const qiRepo = AppDataSource.getRepository(QuotationItem);

  for (const item of suspects) {
    let restoredPrice: number | null = null;
    let restoredMode: string | null = null;
    let source: "quotation" | "edit_history" | null = null;

    if (item.quotation_item_id) {
      const qi = await qiRepo.findOne({ where: { id: Number(item.quotation_item_id) } });
      const qp = qi ? Number(qi.price) || 0 : 0;
      if (qi && qp > 0) {
        restoredPrice = qp;
        restoredMode =
          qi.pricing_mode === "calculator" || qi.pricing_mode === "subcon" || qi.pricing_mode === "manual"
            ? qi.pricing_mode
            : "manual";
        source = "quotation";
      }
    }

    if (restoredPrice == null) {
      const fromHist = await lastGoodPriceFromHistory(item.id);
      if (fromHist != null && fromHist > 0) {
        restoredPrice = fromHist;
        restoredMode = "manual";
        source = "edit_history";
      }
    }

    if (restoredPrice == null || restoredPrice <= 0) {
      continue;
    }

    const qty = Math.max(1, Number(item.quantity) || 1);
    const prevPrice = Number(item.price) || 0;
    const prevMode = item.pricing_mode;

    lines.push({
      salesOrderItemId: item.id,
      salesOrderId: item.salesOrder.id,
      itemTitle: item.itemTitle,
      source: source!,
      previousPrice: prevPrice,
      restoredPrice,
      previousPricingMode: prevMode,
      restoredPricingMode: restoredMode,
    });

    if (!dryRun) {
      item.price = restoredPrice;
      item.total = restoredPrice * qty;
      item.pricing_mode = restoredMode;
      await itemRepo.save(item);
      touchedOrderIds.add(item.salesOrder.id);
    }
  }

  if (!dryRun && touchedOrderIds.size) {
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const orders = await soRepo.find({
      where: { id: In([...touchedOrderIds]) },
      relations: ["items"],
    });
    for (const order of orders) {
      recomputeOrderTotals(order, order.items || []);
      await soRepo.save(order);
    }
  }

  return {
    dryRun,
    scanned: suspects.length,
    repaired: lines.length,
    skipped: suspects.length - lines.length,
    lines,
    salesOrdersUpdated: dryRun ? [] : [...touchedOrderIds],
  };
}
