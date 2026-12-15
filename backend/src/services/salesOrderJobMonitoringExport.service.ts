import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { isTopLevelProductionJob, type JobLike } from "./salesOrderJobMonitoringExport.logic";
import { buildJobMonitoringExportRows } from "./salesOrderJobMonitoringExport.columns";
import { jobMonitoringRowsToCsv } from "./salesOrderJobMonitoringCsv";

function jobToLike(job: SalesOrderItemJob): JobLike {
  return {
    id: job.id,
    job_number: job.job_number,
    job_type: job.job_type,
    parentJobId: job.parentJobId,
    job_notes: job.job_notes,
    status: job.status,
    produced_qty: job.produced_qty,
    shipped_qty: job.shipped_qty,
    ordered_qty: job.ordered_qty,
  };
}

export async function buildSalesOrderJobMonitoringCsv(orderIds: number[]): Promise<{
  csv: string;
  rowCount: number;
}> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const orders = await soRepo.find({
    where: { id: In(orderIds) },
    relations: ["items", "customer"],
    order: { id: "DESC" },
  });

  const orderById = new Map(orders.map((o) => [o.id, o]));
  const sortedOrders = orderIds
    .map((id) => orderById.get(id))
    .filter((o): o is SalesOrder => Boolean(o));

  const itemIds = sortedOrders.flatMap((o) => (o.items || []).map((i) => i.id)).filter(Boolean);

  const jobsByItemId: Record<number, JobLike[]> = {};
  if (itemIds.length > 0) {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const jobs = await jobRepo
      .createQueryBuilder("job")
      .innerJoin("job.item", "item")
      .where("item.id IN (:...itemIds)", { itemIds })
      .select([
        "job.id",
        "job.job_number",
        "job.job_type",
        "job.parentJobId",
        "job.job_notes",
        "job.status",
        "job.produced_qty",
        "job.shipped_qty",
        "job.ordered_qty",
        "item.id",
      ])
      .getMany();

    for (const job of jobs) {
      const itemId = job.item?.id;
      if (!itemId) continue;
      if (!jobsByItemId[itemId]) jobsByItemId[itemId] = [];
      jobsByItemId[itemId].push(jobToLike(job));
    }
  }

  const exportOrders = sortedOrders.map((o) => ({
    id: o.id,
    sales_order_number: o.sales_order_number,
    customer_po: o.customer_po,
    status: o.status,
    created_at: o.created_at,
    sales_person: o.sales_person,
    currency_code: o.currency_code,
    tax_amount: o.tax_amount,
    customer: o.customer ? { customerName: o.customer.customerName } : null,
    customer_name: o.customer_name,
    items: (o.items || []).map((item) => ({
      id: item.id,
      itemTitle: item.itemTitle,
      itemSubtitle: item.itemSubtitle,
      quantity: item.quantity,
      price: item.price,
      total: item.total,
      ordered_date: item.ordered_date,
      production_due_date: item.production_due_date,
      ship_by_date: item.ship_by_date,
      delivery_due_date: item.delivery_due_date,
      is_subcontracted: item.is_subcontracted,
    })),
  }));

  const rows = buildJobMonitoringExportRows(exportOrders, jobsByItemId);
  const csv = jobMonitoringRowsToCsv(rows);
  return { csv, rowCount: rows.length };
}

/** @internal exposed for tests — production job filter aligned with rollup rules */
export function selectProductionJobsForLine(allJobs: JobLike[]): JobLike[] {
  return allJobs.filter(isTopLevelProductionJob);
}