import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

/**
 * Resolves all linked Purchase Order reference numbers for a Sales Order.
 * Checks direct SO link (po.salesOrderId) and job links (po.salesOrderItemJobId via SO items).
 */
export async function getLinkedPoNumbersForSalesOrder(salesOrderId?: number | null): Promise<string[]> {
  if (!salesOrderId || !AppDataSource.isInitialized) return [];

  try {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const jobs = await jobRepo
      .createQueryBuilder("job")
      .innerJoin("job.item", "item")
      .where("item.sales_order_id = :salesOrderId", { salesOrderId })
      .select(["job.id"])
      .getMany();
    const jobIds = jobs.map((j) => j.id).filter((id) => Number(id) > 0);

    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const qb = poRepo
      .createQueryBuilder("po")
      .select(["po.id", "po.poNumber"])
      .orderBy("po.id", "ASC");

    if (jobIds.length > 0) {
      qb.where("po.salesOrderId = :salesOrderId OR po.salesOrderItemJobId IN (:...jobIds)", {
        salesOrderId,
        jobIds,
      });
    } else {
      qb.where("po.salesOrderId = :salesOrderId", { salesOrderId });
    }

    const pos = await qb.getMany();
    const poNums = Array.from(
      new Set(
        pos
          .map((p: any) => {
            const raw = p.poNumber || (p.id ? `PO#${p.id}` : "");
            return String(raw || "").trim();
          })
          .filter(Boolean)
      )
    );
    return poNums;
  } catch (err) {
    console.error("Error fetching linked PO numbers for sales order:", err);
    return [];
  }
}

/** Customer PO on sales orders is user-entered text only (not RFQ or linked internal POs). */
export function formatExplicitSalesOrderCustomerPo(explicitPo?: string | null): string {
  const trimmed = String(explicitPo || "").trim();
  return trimmed && trimmed !== "-" ? trimmed : "-";
}

/**
 * Display customer PO for SO-related documents — explicit `customer_po` only.
 */
export async function resolveSalesOrderCustomerPo(
  explicitPo?: string | null,
  _salesOrderId?: number | null
): Promise<string> {
  return formatExplicitSalesOrderCustomerPo(explicitPo);
}
