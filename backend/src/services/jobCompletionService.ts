import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { JobStatusSyncService, hasActiveShopFloorForProductionJob } from "./jobStatusSyncService";
import { In } from "typeorm";
import { SalesOrderStatusSyncService } from "./salesOrderStatusSyncService";
import { InventoryService } from "./InventoryService";
import { sendBackUnallocatedBlankPo } from "./freeIssueMaterialService";

export function operationSequenceFromNotes(notes: string | null | undefined): number {
  const match = String(notes || "").match(/Sequence:\s*(\d+)/i);
  return match ? parseInt(match[1], 10) : 0;
}

/** Finished goods are the completed cards on the last routing operation, added together. */
export function finishedQtyOnFinalOperation(
  operations: Array<{ id: number; notes?: string | null }>,
  completed: Array<{ jobId: number; assignedQuantity?: number | null }>
): number {
  if (!operations.length) return 0;
  const lastSeq = Math.max(...operations.map((op) => operationSequenceFromNotes(op.notes)));
  const lastIds = new Set(
    operations
      .filter((op) => operationSequenceFromNotes(op.notes) === lastSeq)
      .map((op) => op.id)
  );
  return completed.reduce((sum, row) => {
    if (!lastIds.has(row.jobId)) return sum;
    return sum + Math.max(0, Number(row.assignedQuantity || 0));
  }, 0);
}

/** Finished units ready for reserve — completed cards on the last operation + received subcontract goods. */
export async function computeFinishedGoodsCountForProductionJob(
  productionJobId: number
): Promise<number> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const parent = await jobRepo.findOne({
    where: { id: productionJobId },
    relations: ["item"],
  });
  if (!parent?.item?.id) return Math.max(0, Number(parent.produced_qty || 0));

  const operationJobs = await jobRepo.find({
    where: { item: { id: parent.item.id }, job_type: "Scheduling" as any },
  });
  const opIds = operationJobs
    .filter(
      (j) =>
        j.job_type === "Scheduling" ||
        !!(j as any).parent_job_id ||
        j.job_notes?.includes("Operation:")
    )
    .map((j) => j.id);

  let finishedInHouse = 0;
  if (opIds.length > 0) {
    const completedAssignments = await assignmentRepo.find({
      where: { job: { id: In(opIds) }, schedulingStatus: "completed" },
      relations: ["job"],
    });
    finishedInHouse = finishedQtyOnFinalOperation(
      operationJobs.map((op) => ({ id: op.id, notes: op.job_notes })),
      completedAssignments
        .map((row) => ({
          jobId: row.job?.id,
          assignedQuantity: row.assignedQuantity,
        }))
        .filter((row): row is { jobId: number; assignedQuantity: number | null } => row.jobId != null)
    );
  }

  // Count received subcontract goods from linked purchase orders
  let subcontractReceived = 0;
  try {
    const { PurchaseOrder } = require("../entity/PurchaseOrder");
    const allJobIds = [productionJobId, ...opIds];
    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const linkedPos = await poRepo.find({
      where: { salesOrderItemJobId: In(allJobIds) },
    });
    for (const po of linkedPos) {
      const isSub =
        String(po.poType || (po as any).po_type || "").toLowerCase().includes("subcontract") ||
        String(po.poType || (po as any).po_type || "").toLowerCase().includes("subcontract") ||
        String(po.notesToVendor || (po as any).notes_to_vendor || "").toLowerCase().includes("subcontracted production") ||
        String(po.notesToVendor || (po as any).notes_to_vendor || "").toLowerCase().includes("subcontracted operation");
      const _parentSubFlags =
        Boolean((parent.item as any)?.is_subcontracted) ||
        Boolean(parent.is_fully_subcontracted);
      void _parentSubFlags;
      if (isSub) {
        const {
          getCumulativeAcceptedTotalForPo,
        } = require("./grnReceivingMetrics.service") as typeof import("./grnReceivingMetrics.service");
        subcontractReceived += Math.max(0, await getCumulativeAcceptedTotalForPo(Number(po.id)));
      }
    }
  } catch {
    /* po optional */
  }

  const finishedTotal = Math.max(
    finishedInHouse + subcontractReceived,
    Number(parent.produced_qty || 0)
  );
  const ordered = Number(parent.ordered_qty || parent.item?.quantity || 0);
  return ordered > 0 ? Math.min(ordered, finishedTotal) : finishedTotal;
}

/**
 * Job Completion Service
 * Detects when all operations for a Production Job are completed
 * Triggers alarms and notifications
 */
export class JobCompletionService {
  /**
   * Check if all operations for a parent job are completed
   * Trigger alarm if yes
   */
  static async checkAndTriggerCompletionAlarm(parentJobId: number): Promise<boolean> {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

    try {
      // Get parent job
      const parentJob = await jobRepo.findOne({
        where: { id: parentJobId },
        relations: ["item"],
      });

      if (!parentJob || !parentJob.item?.id) {
        return false;
      }

      // Check completion status
      const completionStatus = await JobStatusSyncService.checkParentJobCompletion(parentJob.item.id);

      if (completionStatus.allComplete && completionStatus.totalOperations > 0) {
        await this.updateParentProducedQty(parentJobId);
        await JobStatusSyncService.updateParentJobStatus(parentJobId);
        // Trigger alarm with popup
        await this.triggerCompletionAlarm(parentJobId, completionStatus);
        return true;
      }

      return false;
    } catch (err: any) {
      console.error(`[JobCompletion] Error checking completion:`, err);
      return false;
    }
  }

  /**
   * Update parent job produced_qty from completed operations
   */
  static async updateParentProducedQty(parentJobId: number): Promise<void> {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

    try {
      const parentJob = await jobRepo.findOne({
        where: { id: parentJobId },
        relations: ["item"],
      });
      if (!parentJob || !parentJob.item?.id) return;

      const operationJobs = await jobRepo.find({
        where: { item: { id: parentJob.item.id }, job_type: "Scheduling" as any },
      });
      const opIds = operationJobs
        .filter((j) => j.job_type === "Scheduling" || !!(j as any).parent_job_id || j.job_notes?.includes("Operation:"))
        .map((j) => j.id);
      if (opIds.length === 0) return;

      const completedAssignments = await assignmentRepo.find({
        where: { job: { id: In(opIds) }, schedulingStatus: "completed" },
        relations: ["job"],
      });
      const finished = finishedQtyOnFinalOperation(
        operationJobs.map((op) => ({ id: op.id, notes: op.job_notes })),
        completedAssignments.map((row) => ({
          jobId: row.job?.id,
          assignedQuantity: row.assignedQuantity,
        })).filter((row): row is { jobId: number; assignedQuantity: number | null } => row.jobId != null)
      );
      const ordered = Number(parentJob.ordered_qty || parentJob.item?.quantity || 0);
      const capped = ordered > 0 ? Math.min(ordered, finished) : finished;
      const priorProduced = Number(parentJob.produced_qty || 0);
      const nextProduced = Math.max(priorProduced, capped);
      if (nextProduced !== priorProduced) {
        parentJob.produced_qty = nextProduced;
        const shopFloorActive = await hasActiveShopFloorForProductionJob(parentJobId);
        if (shopFloorActive) {
          parentJob.status =
            nextProduced > 0 ? "Partially Completed" : parentJob.status || "Active";
        } else if (ordered > 0 && nextProduced >= ordered) {
          parentJob.status = "Completed";
        } else if (nextProduced > 0 && !String(parentJob.status || "").toLowerCase().includes("complet")) {
          parentJob.status = "Partially Completed";
        }
        await jobRepo.save(parentJob);
        console.log(`[JobCompletion] Updated parent job ${parentJobId} produced_qty to ${parentJob.produced_qty}`);
      }
      if (nextProduced > priorProduced) {
        const { markProductionJobAwaitingFinishedGoodsReserve } = await import(
          "./finishedGoodsAwaitingReserve"
        );
        await markProductionJobAwaitingFinishedGoodsReserve(parentJobId);
      }
    } catch (err: any) {
      console.error(`[JobCompletion] Error updating parent produced_qty:`, err);
    }
  }

  /**
   * Trigger completion alarm for a job
   */
  static async triggerCompletionAlarm(
    parentJobId: number,
    completionStatus: { completedOperations: number; totalOperations: number }
  ): Promise<void> {
    const notificationRepo = AppDataSource.getRepository(Notification);
    const userRepo = AppDataSource.getRepository(User);
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

    try {
      // Get all users to notify
      const users = await userRepo.find({ select: ["id"] });

      if (users.length === 0) {
        return;
      }

      // Get job details for notification
      const job = await jobRepo.findOne({
        where: { id: parentJobId },
        relations: ["item", "item.salesOrder"],
      });

      const jobIdentifier = job
        ? `Job #${job.id} - ${job.item?.itemTitle || "Untitled"}`
        : `Job #${parentJobId}`;
      const producedQty = job?.produced_qty ?? 0;
      const salesOrderId = job?.item?.salesOrder?.id ?? null;
      const salesOrderNumber =
        (job?.item?.salesOrder as any)?.sales_order_number ||
        (salesOrderId ? `SO-${String(salesOrderId).padStart(4, "0")}` : null);

      const isBlankSo = Boolean(job?.item?.salesOrder?.is_blank_so);
      const soHint = isBlankSo
        ? ` (Blank SO: Open job to release finished units into warehouse stock).`
        : salesOrderNumber
          ? ` Please open ${salesOrderNumber} and ship the produced quantity when ready.`
          : ` Please open the related sales order and ship the produced quantity when ready.`;
      const message = `✅ Job completed: ${jobIdentifier}. ${producedQty} unit(s) produced.${soHint}`;

      // Create notifications for all users (with show_popup for frontend to display modal)
      const notifications = users.map((user) =>
        notificationRepo.create({
          userId: user.id,
          message,
          type: "job_completion",
          icon: "✅",
          meta: {
            jobId: parentJobId,
            salesOrderId,
            salesOrderNumber,
            is_blank_so: isBlankSo,
            action: "all_operations_complete",
            completedOperations: completionStatus.completedOperations,
            totalOperations: completionStatus.totalOperations,
            produced_qty: producedQty,
            show_popup: true,
            jobIdentifier,
            actionUrl: `/app/jobs/${parentJobId}`,
          },
        })
      );

      await notificationRepo.save(notifications);

      console.log(
        `[JobCompletion] Triggered completion alarm for job ${parentJobId}. Notified ${users.length} user(s).`
      );
    } catch (err: any) {
      console.error(`[JobCompletion] Error triggering alarm:`, err);
    }
  }

  /**
   * Mark a job as complete (called when user clicks "Complete Job")
   */
  static async completeJob(jobId: number, userId?: number): Promise<void> {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const userRepo = AppDataSource.getRepository(User);

    try {
      const job = await jobRepo.findOne({
        where: { id: jobId },
        relations: ["item", "item.salesOrder"],
      });

      if (!job) {
        throw new Error(`Job ${jobId} not found`);
      }

      // Update job status
      job.status = "Completed";
      if (!job.inventory_posted_at) {
        job.inventory_posted_at = new Date();
      }
      await jobRepo.save(job);

      // Close open assignments for this job and any child operation jobs
      try {
        const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
        const openAssignments = await assignmentRepo
          .createQueryBuilder("a")
          .leftJoinAndSelect("a.machine", "m")
          .innerJoin("a.job", "j")
          .leftJoin("j.parentJob", "p")
          .where("(j.id = :jobId OR p.id = :jobId)", { jobId })
          .andWhere("a.scheduling_status NOT IN ('completed', 'cancelled')")
          .getMany();

        const affectedMachineIds = new Set<number>();
        for (const ass of openAssignments) {
          ass.schedulingStatus = "completed";
          ass.queuePosition = null as any;
          if (!ass.actualEndTime) ass.actualEndTime = new Date();
          const mId = ass.machine?.id || (ass as any).machine_id;
          if (mId) affectedMachineIds.add(mId);
          await assignmentRepo.save(ass);
        }

        const { TaskQueueService } = await import("./taskQueueService");
        for (const mid of affectedMachineIds) {
          try {
            await TaskQueueService.buildMachineQueue(mid);
          } catch (qErr) {
            console.warn(`[JobCompletion] Queue rebuild failed for machine ${mid}:`, qErr);
          }
        }
      } catch (assErr) {
        console.error("[JobCompletion] Failed completing open assignments:", assErr);
      }

      try {
        await AppDataSource.transaction(async (tx) => {
          await sendBackUnallocatedBlankPo(tx, jobId);
        });
      } catch (blankErr: any) {
        console.error("[JobCompletion] Blank PO leftover return failed:", blankErr?.message || blankErr);
      }

      // Mark awaiting finished-goods reserve (explicit confirm on job detail — no silent auto-reserve)
      if (
        job.job_type === "Production" &&
        job.status === "Completed" &&
        job.inventory_reserved_at == null
      ) {
        try {
          const { markProductionJobAwaitingFinishedGoodsReserve } = require("./finishedGoodsAwaitingReserve");
          await markProductionJobAwaitingFinishedGoodsReserve(jobId);
        } catch (invErr: any) {
          console.error("[JobCompletion] Awaiting-reserve mark on completion failed:", invErr);
        }
      }

      // Sync sales order status after marking job as completed
      if (job.item?.salesOrder?.id) {
        await SalesOrderStatusSyncService.syncOnAllJobsComplete(job.item.salesOrder.id);
      }

      // Notify users
      const users = await userRepo.find({ select: ["id", "fullName"] });
      const actor = userId ? users.find((u) => u.id === userId) : null;
      const actorName = actor?.fullName || "Someone";

      const message = `🎉 Job #${jobId} marked as complete by ${actorName}`;

      const notifications = users.map((user) =>
        notificationRepo.create({
          userId: user.id,
          message,
          type: "job_completed",
          icon: "🎉",
          meta: { jobId, action: "completed", completedBy: userId },
        })
      );

      await notificationRepo.save(notifications);

      console.log(`[JobCompletion] Job ${jobId} marked as complete by user ${userId}`);
    } catch (err: any) {
      console.error(`[JobCompletion] Error completing job:`, err);
      throw err;
    }
  }
}
