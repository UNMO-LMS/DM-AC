import { EntityManager, In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

/** Item IDs that already have at least one job (any type). */
export async function getSalesOrderItemIdsWithJobs(
  itemIds: number[],
  manager?: EntityManager
): Promise<Set<number>> {
  const unique = [...new Set(itemIds.filter((id) => Number.isFinite(id) && id > 0))];
  const locked = new Set<number>();
  if (!unique.length) return locked;

  const runner = manager ?? AppDataSource;
  const rows: Array<{ sales_order_item_id: number }> = await runner.query(
    `SELECT DISTINCT sales_order_item_id FROM sales_order_item_jobs WHERE sales_order_item_id IN (?)`,
    [unique]
  );
  for (const row of rows || []) {
    const id = Number(row.sales_order_item_id);
    if (Number.isFinite(id)) locked.add(id);
  }
  return locked;
}

export async function salesOrderItemHasJobs(
  itemId: number,
  manager?: EntityManager
): Promise<boolean> {
  const set = await getSalesOrderItemIdsWithJobs([itemId], manager);
  return set.has(itemId);
}

/** Item IDs whose job status is Completed. Timeline edits stay blocked for these lines. */
export async function getSalesOrderItemIdsWithCompletedJobs(
  itemIds: number[],
  manager?: EntityManager
): Promise<Set<number>> {
  const unique = [...new Set(itemIds.filter((id) => Number.isFinite(id) && id > 0))];
  const locked = new Set<number>();
  if (!unique.length) return locked;

  const runner = manager ?? AppDataSource;
  const rows: Array<{ sales_order_item_id: number }> = await runner.query(
    `SELECT DISTINCT sales_order_item_id
     FROM sales_order_item_jobs
     WHERE sales_order_item_id IN (?)
       AND LOWER(TRIM(status)) = 'completed'`,
    [unique]
  );
  for (const row of rows || []) {
    const id = Number(row.sales_order_item_id);
    if (Number.isFinite(id)) locked.add(id);
  }
  return locked;
}

export function qtyOrPriceChanged(
  existing: { quantity?: number; price?: number; markup_pct?: number | null },
  incoming: {
    quantity?: number;
    price?: number;
    markup_pct?: number | null;
    markupPct?: number | null;
  }
): { qty: boolean; price: boolean; markup: boolean } {
  const nextQty = Math.max(1, parseInt(String(incoming.quantity), 10) || 1);
  const prevQty = Math.max(1, Number(existing.quantity) || 1);
  const nextPrice = Number(incoming.price);
  const prevPrice = Number(existing.price);
  const incomingMarkup =
    incoming.markup_pct !== undefined
      ? incoming.markup_pct
      : incoming.markupPct !== undefined
        ? incoming.markupPct
        : undefined;
  const nextMarkup =
    incomingMarkup !== undefined
      ? incomingMarkup != null
        ? Number(incomingMarkup)
        : null
      : existing.markup_pct != null
        ? Number(existing.markup_pct)
        : null;
  const prevMarkup = existing.markup_pct != null ? Number(existing.markup_pct) : null;

  return {
    qty: nextQty !== prevQty,
    price: Number.isFinite(nextPrice) && Math.abs(nextPrice - prevPrice) > 0.0001,
    markup:
      incomingMarkup !== undefined ? (nextMarkup ?? null) !== (prevMarkup ?? null) : false,
  };
}

/** Count jobs per SO item (for API enrichment). */
export async function countJobsBySalesOrderItemIds(
  itemIds: number[]
): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  const unique = [...new Set(itemIds.filter((id) => Number.isFinite(id) && id > 0))];
  if (!unique.length) return map;

  const rows: Array<{ sales_order_item_id: number; cnt: number }> = await AppDataSource.query(
    `SELECT sales_order_item_id, COUNT(*) AS cnt
     FROM sales_order_item_jobs
     WHERE sales_order_item_id IN (?)
     GROUP BY sales_order_item_id`,
    [unique]
  );
  for (const row of rows || []) {
    map.set(Number(row.sales_order_item_id), Number(row.cnt) || 0);
  }
  return map;
}

