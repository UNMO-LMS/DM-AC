import { AppDataSource } from "../config/data-source";
import type { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

/**
 * Catalog assembly for a job: stock jobs use catalog_item_id; SO lines use item.itemId.
 * Raw SQL fallback when TypeORM hydration omits catalogItemId (e.g. stale dev metadata).
 */
export async function resolveJobCatalogItemId(
  job: SalesOrderItemJob,
  jobId?: number
): Promise<number | null> {
  const fromEntity = job.catalogItemId ?? job.item?.itemId ?? null;
  if (fromEntity != null && Number(fromEntity) > 0) {
    return Number(fromEntity);
  }

  const id = jobId ?? job.id;
  if (!id) return null;

  try {
    const rows: Array<{ catalogItemId?: number | null }> = await AppDataSource.query(
      "SELECT catalog_item_id AS catalogItemId FROM sales_order_item_jobs WHERE id = ? LIMIT 1",
      [id]
    );
    const raw = rows?.[0]?.catalogItemId;
    return raw != null && Number(raw) > 0 ? Number(raw) : null;
  } catch {
    return null;
  }
}