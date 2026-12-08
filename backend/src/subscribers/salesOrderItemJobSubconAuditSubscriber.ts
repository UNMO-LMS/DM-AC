import {
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
  UpdateEvent,
} from "typeorm";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import {
  isJobStatusCompleted,
  subconJobAuditJobCompleted,
} from "../services/subconJobAuditLog";

/**
 * Diagnostic-only: logs whenever a SalesOrderItemJob is persisted with status Completed.
 * Does not alter entity data.
 */
@EventSubscriber()
export class SalesOrderItemJobSubconAuditSubscriber implements EntitySubscriberInterface<SalesOrderItemJob> {
  listenTo() {
    return SalesOrderItemJob;
  }

  beforeInsert(event: InsertEvent<SalesOrderItemJob>): void {
    const job = event.entity;
    if (!job || !isJobStatusCompleted(job.status)) return;
    subconJobAuditJobCompleted({
      jobId: job.id ?? null,
      priorStatus: null,
      newStatus: job.status,
      caller: "SalesOrderItemJobSubconAuditSubscriber.beforeInsert",
      reason: "insert_with_completed_status",
      extra: {
        sourceType: job.sourceType ?? null,
        is_fully_subcontracted: !!job.is_fully_subcontracted,
        salesOrderItemId: (job as any).item?.id ?? null,
      },
    });
  }

  beforeUpdate(event: UpdateEvent<SalesOrderItemJob>): void {
    const job = event.entity as SalesOrderItemJob | undefined;
    if (!job || !isJobStatusCompleted(job.status)) return;
    const prior =
      (event.databaseEntity as SalesOrderItemJob | undefined)?.status ??
      null;
    if (prior !== null && isJobStatusCompleted(prior)) return;
    subconJobAuditJobCompleted({
      jobId: job.id ?? (event.databaseEntity as SalesOrderItemJob | undefined)?.id ?? null,
      priorStatus: prior,
      newStatus: job.status,
      caller: "SalesOrderItemJobSubconAuditSubscriber.beforeUpdate",
      reason: "update_transition_to_completed",
      extra: {
        sourceType: job.sourceType ?? null,
        is_fully_subcontracted: !!job.is_fully_subcontracted,
      },
    });
  }
}