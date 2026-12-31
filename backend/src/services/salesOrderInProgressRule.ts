import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";

/**
 * Issue 126 rule: a sales order is only "In Progress" while it has at least one live
 * (non-cancelled) job. No job → Pending. First job created on a Pending/Draft order → In Progress.
 */

const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[\s_]+/g, "");

export const isInProgressSoStatus = (s: unknown) => {
  const k = norm(s);
  return k === "inprogress" || k === "active" || k === "processing";
};

export async function salesOrderHasLiveJob(
  salesOrderId: number,
  manager: EntityManager = AppDataSource.manager
): Promise<boolean> {
  const rows = await manager.query(
    `SELECT 1 FROM sales_order_item_jobs j
       JOIN sales_order_items i ON i.id = j.sales_order_item_id
      WHERE i.sales_order_id = ? AND LOWER(COALESCE(j.status, '')) NOT IN ('cancelled', 'canceled')
      LIMIT 1`,
    [salesOrderId]
  );
  return Array.isArray(rows) && rows.length > 0;
}

/** Pending/Draft → In Progress when a job now exists for one of the order's lines. */
export async function promoteSalesOrderForJobLine(
  salesOrderItemId: number,
  manager: EntityManager = AppDataSource.manager
): Promise<void> {
  const res = await manager.query(
    `UPDATE sales_orders so
       JOIN sales_order_items i ON i.sales_order_id = so.id
        SET so.status = 'In Progress'
      WHERE i.id = ? AND LOWER(REPLACE(COALESCE(so.status, ''), '_', ' ')) IN ('pending', 'draft')`,
    [salesOrderItemId]
  );
  if (Number(res?.affectedRows || 0) > 0) {
    console.log(
      `[SalesOrderInProgressRule] SO line ${salesOrderItemId}: first job created → sales order In Progress`
    );
  }
}
