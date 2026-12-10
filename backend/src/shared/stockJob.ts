import type { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

export type JobOrigin = "sales_order" | "stock";

export function isStockJob(
  job: Pick<SalesOrderItemJob, "jobOrigin"> & { is_blank_so?: boolean; job_origin?: string }
): boolean {
  const origin = job.jobOrigin ?? job.job_origin;
  if (origin === "stock") return true;
  return Boolean((job as any).is_blank_so);
}

export function resolveCatalogItemIdForJob(
  job: Pick<SalesOrderItemJob, "catalogItemId" | "item" | "bomSnapshot">
): number | null {
  if (job.catalogItemId) return job.catalogItemId;
  return job.item?.itemId ?? null;
}