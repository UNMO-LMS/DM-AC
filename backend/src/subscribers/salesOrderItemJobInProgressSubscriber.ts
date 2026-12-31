import { EntitySubscriberInterface, EventSubscriber, InsertEvent } from "typeorm";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { promoteSalesOrderForJobLine } from "../services/salesOrderInProgressRule";

/**
 * Issue 126: the sales order becomes In Progress when its first job is created
 * (Set up job, Create jobs, stock reservation…), never by picking the status by hand.
 * Runs in the same transaction as the job insert.
 */
@EventSubscriber()
export class SalesOrderItemJobInProgressSubscriber implements EntitySubscriberInterface<SalesOrderItemJob> {
  listenTo() {
    return SalesOrderItemJob;
  }

  async afterInsert(event: InsertEvent<SalesOrderItemJob>): Promise<void> {
    const job = event.entity as any;
    if (!job) return;
    if (["cancelled", "canceled"].includes(String(job.status || "").toLowerCase())) return;
    let lineId = Number(job.item?.id ?? job.sales_order_item_id ?? 0);
    if (!lineId && job.id) {
      const rows = await event.manager.query(
        "SELECT sales_order_item_id AS lineId FROM sales_order_item_jobs WHERE id = ?",
        [job.id]
      );
      lineId = Number(rows?.[0]?.lineId || 0);
    }
    if (!lineId) return; // stock job with no SO line
    try {
      await promoteSalesOrderForJobLine(lineId, event.manager);
    } catch (err) {
      console.error("[SalesOrderInProgressRule] promote on job insert failed:", err);
    }
  }
}
