import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { normalizeJobStatusKey } from "./jobsAiSummary";

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function buildJobsCsvContent(): Promise<string> {
  if (!AppDataSource.isInitialized) return "Job ID,Part,Customer,Status,Due Date,Ordered,Produced,Sales Order,Fully Subcontracted,Resources Allocated\n";

  const jobs = await AppDataSource.getRepository(SalesOrderItemJob)
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .leftJoinAndSelect("item.salesOrder", "order")
    .leftJoinAndSelect("job.vendor", "vendor")
    .where("job.job_type = :type", { type: "Production" })
    .orderBy("job.id", "ASC")
    .getMany();

  const headers = [
    "Job ID",
    "Part",
    "Customer",
    "Status",
    "Due Date",
    "Ordered Qty",
    "Produced Qty",
    "Sales Order",
    "Fully Subcontracted",
    "Subcontract Vendor",
    "Resources Allocated",
  ];

  const rows = jobs.map((job) => {
    const due = job.due_date || job.item?.production_due_date || "";
    return [
      job.id,
      job.item?.itemTitle || "",
      job.item?.salesOrder?.customer_name || "",
      normalizeJobStatusKey(job.status),
      due,
      job.ordered_qty ?? 0,
      job.produced_qty ?? 0,
      job.item?.salesOrder?.sales_order_number || "",
      job.is_fully_subcontracted ? "Yes" : "No",
      job.vendor?.vendorName || "",
      job.resourcesAllocated ? "Yes" : "No",
    ]
      .map(csvEscape)
      .join(",");
  });

  return [headers.join(","), ...rows].join("\n");
}

export function formatJobsCsvDownloadReply(): string {
  return [
    "I can export all production jobs to CSV for you.",
    "[Click to download Jobs CSV](/api/ai/jobs-export.csv)",
  ].join("\n");
}
