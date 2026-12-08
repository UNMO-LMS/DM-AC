import { AppDataSource } from "../config/data-source";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { In } from "typeorm";
import { recordSessionStop } from "./schedulingAssignmentMeta";
import { sendBackUnallocatedBlankPo } from "./freeIssueMaterialService";

function statusKey(status: string | null | undefined): string {
  return String(status || "").toLowerCase();
}

function getAssignmentJobId(a: JobScheduleAssignment): number | null {
  const raw = a.jobId ?? a.job?.id;
  return raw != null && Number(raw) > 0 ? Number(raw) : null;
}

function isTerminalAssignmentStatus(status: string): boolean {
  const s = statusKey(status);
  return s === "completed" || s === "cancelled";
}

function isNeverStartedPending(
  a: Pick<JobScheduleAssignment, "schedulingStatus" | "actualStartTime" | "actualSetupStartTime">
): boolean {
  if (statusKey(a.schedulingStatus) !== "pending") return false;
  return !a.actualStartTime && !a.actualSetupStartTime;
}

/** Pending auto-assign rows left after a completed card — not real shop-floor WIP. */
export function filterAssignmentsForOperationStatus(
  assignments: Array<
    Pick<JobScheduleAssignment, "schedulingStatus" | "actualStartTime" | "actualSetupStartTime">
  >
): Array<Pick<JobScheduleAssignment, "schedulingStatus" | "actualStartTime" | "actualSetupStartTime">> {
  const hasCompleted = assignments.some((a) => statusKey(a.schedulingStatus) === "completed");
  if (!hasCompleted) return assignments;
  return assignments.filter((a) => {
    if (statusKey(a.schedulingStatus) === "cancelled") return true;
    if (isNeverStartedPending(a)) return false;
    return true;
  });
}

export async function cancelSupersededPendingAssignments(operationJobId: number): Promise<number> {
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const assignments = await assignmentRepo.find({ where: { job: { id: operationJobId } } });
  const hasCompleted = assignments.some((a) => statusKey(a.schedulingStatus) === "completed");
  if (!hasCompleted) return 0;
  let n = 0;
  for (const a of assignments) {
    if (!isNeverStartedPending(a)) continue;
    a.schedulingStatus = "cancelled";
    await assignmentRepo.save(a);
    n += 1;
  }
  return n;
}

/**
 * Operation jobs often have multiple machine cards (switched batches + remainder).
 * Never mark the whole operation Completed when only one card finished.
 */
export function deriveOperationJobStatusFromAssignments(
  assignments: Array<
    Pick<JobScheduleAssignment, "schedulingStatus" | "actualStartTime" | "actualSetupStartTime">
  >,
  fallbackStatus?: string | null
): string {
  const relevant = filterAssignmentsForOperationStatus(assignments);
  if (!relevant.length) return fallbackStatus || "Active";

  const statuses = relevant.map((a) => statusKey(a.schedulingStatus));
  if (statuses.some((s) => s === "running")) return "Active";
  if (statuses.some((s) => s === "paused" || s === "setup_ready")) return "On Hold";
  if (statuses.every(isTerminalAssignmentStatus)) return "Completed";
  if (statuses.some((s) => ["pending", "scheduled", "setup_pending"].includes(s))) return "Active";
  return fallbackStatus || "Active";
}

/**
 * Job Status Sync Service
 * Synchronizes operation job statuses with parent Production Jobs
 */
const ACTIVE_SHOP_FLOOR = new Set([
  "pending",
  "scheduled",
  "setup_pending",
  "setup_ready",
  "running",
  "paused",
]);

/** True when any scheduling card for this production job is still open on the floor. */
/** Completed for SO/manufacturing sync — not "Partially Completed". */
export function isStrictManufacturingJobComplete(
  status: string | null | undefined,
  job?: { ordered_qty?: number | null; produced_qty?: number | null }
): boolean {
  const st = String(status || "").toLowerCase().trim().replace(/_/g, " ");
  if (!st || st === "partially completed" || st.includes("reserve") || st.includes("waiting")) return false;
  if (!(st === "completed" || st === "done" || st === "closed" || st === "fulfilled")) {
    return false;
  }
  if (job) {
    const ordered = Number(job.ordered_qty || 0);
    const produced = Number(job.produced_qty || 0);
    if (ordered > 0 && produced < ordered) return false;
  }
  return true;
}

export function isAssignmentTerminalForManufacturingSync(status: string | null | undefined): boolean {
  const st = String(status || "").toLowerCase().trim();
  return st === "completed" || st === "cancelled" || st === "canceled";
}

export async function hasActiveShopFloorForSalesOrder(salesOrderId: number): Promise<boolean> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
  const items = await soItemRepo.find({
    where: { salesOrder: { id: salesOrderId } },
    select: ["id"],
  });
  for (const item of items) {
    const jobs = await jobRepo.find({
      where: { item: { id: item.id }, job_type: "Production" as any },
      select: ["id"],
    });
    for (const j of jobs) {
      if (await hasActiveShopFloorForProductionJob(j.id)) return true;
    }
  }
  return false;
}

export async function hasActiveShopFloorForProductionJob(productionJobId: number): Promise<boolean> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  let parent: any = null;
  if (typeof jobRepo?.findOne === "function") {
    parent = await jobRepo.findOne({
      where: { id: productionJobId },
      relations: ["item"],
    });
  } else if (typeof jobRepo?.find === "function") {
    const list = await jobRepo.find({
      where: { id: productionJobId } as any,
      relations: ["item"],
    });
    parent = list?.[0] || null;
  }
  if (!parent?.item?.id) return false;

  const allJobs = typeof jobRepo?.find === "function"
    ? await jobRepo.find({ where: { item: { id: parent.item.id } } })
    : [];
  const opIds = allJobs
    .filter(
      (j) =>
        j.job_type === "Scheduling" ||
        !!(j as any).parent_job_id ||
        j.job_notes?.includes("Operation:")
    )
    .map((j) => j.id);
  if (!opIds.length) return false;

  if (typeof assignmentRepo?.find !== "function") return false;

  const assignments = await assignmentRepo.find({ where: { job: { id: In(opIds) } } });
  for (const opId of opIds) {
    await cancelSupersededPendingAssignments(opId);
  }
  const refreshed = await assignmentRepo.find({ where: { job: { id: In(opIds) } } });
  return refreshed.some((a) => {
    if (statusKey(a.schedulingStatus) === "cancelled") return false;
    const opId = getAssignmentJobId(a);
    if (opId == null) return false;
    const opAssigns = refreshed.filter((x) => getAssignmentJobId(x) === opId);
    if (isNeverStartedPending(a) && opAssigns.some((x) => statusKey(x.schedulingStatus) === "completed")) {
      return false;
    }
    return ACTIVE_SHOP_FLOOR.has(statusKey(a.schedulingStatus));
  });
}

export class JobStatusSyncService {
  /**
   * Sync operation status when assignment status changes
   */
  static async syncOperationStatus(operationJobId: number, newStatus: string): Promise<void> {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

    try {
      // Get the operation job
      const operationJob = await jobRepo.findOne({
        where: { id: operationJobId },
        relations: ["item"],
      });

      if (!operationJob || !operationJob.item?.id) {
        return;
      }

      // Check if this is an operation job
      const isOp =
        operationJob.job_type === "Scheduling" ||
        !!(operationJob as any).parent_job_id ||
        operationJob.job_notes?.includes("Operation:");
      if (!isOp) {
        return; // Not an operation job
      }

      const assignments = await assignmentRepo.find({
        where: { job: { id: operationJobId } },
      });
      const jobStatus = deriveOperationJobStatusFromAssignments(assignments, operationJob.status);

      if (jobStatus !== operationJob.status) {
        await jobRepo.update(operationJobId, { status: jobStatus });
        console.log(`[JobStatusSync] Updated operation job ${operationJobId} status to ${jobStatus}`);
      }

      // Parent completion only when every card on this op is terminal and order qty is satisfied.
      if (jobStatus === "Completed") {
        await this.checkParentJobCompletion(operationJob.item.id);
      }
    } catch (err: any) {
      console.error(`[JobStatusSync] Error syncing operation status:`, err);
    }
  }

  /**
   * Check if all operations for a parent Production Job are completed
   */
  static async checkParentJobCompletion(salesOrderItemId: number): Promise<{
    allComplete: boolean;
    parentJobId: number | null;
    completedOperations: number;
    totalOperations: number;
  }> {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

    try {
      // Get all jobs for this SalesOrderItem
      const allJobsForItem = await jobRepo.find({
        where: { item: { id: salesOrderItemId } },
        relations: ["item"],
      });

      // Find parent Production Job
      const parentJob = allJobsForItem.find((j) => j.job_type === "Production" || !(j as any).parent_job_id);

      if (!parentJob) {
        return { allComplete: false, parentJobId: null, completedOperations: 0, totalOperations: 0 };
      }

      // Get all operation jobs
      const operationJobs = allJobsForItem.filter(
        (j) => j.job_type === "Scheduling" || !!(j as any).parent_job_id || j.job_notes?.includes("Operation:")
      );

      if (operationJobs.length === 0) {
        return { allComplete: false, parentJobId: parentJob.id, completedOperations: 0, totalOperations: 0 };
      }

      // Get assignments for all operation jobs
      const operationJobIds = operationJobs.map((j) => j.id);
      for (const opId of operationJobIds) {
        await cancelSupersededPendingAssignments(opId);
      }

      const allAssignments = await assignmentRepo.find({
        where: { job: { id: In(operationJobIds) } },
      });

      const hasActiveShopFloor = operationJobs.some((op) => {
        const opAssigns = allAssignments.filter((a) => getAssignmentJobId(a) === op.id);
        const derived = deriveOperationJobStatusFromAssignments(opAssigns, op.status);
        return derived === "Active" || derived === "On Hold";
      });

      const allOpsTerminal = operationJobs.every((op) => {
        const opAssigns = allAssignments.filter((a) => getAssignmentJobId(a) === op.id);
        return deriveOperationJobStatusFromAssignments(opAssigns, op.status) === "Completed";
      });

      const completedAssignments = allAssignments.filter((a) =>
        isTerminalAssignmentStatus(a.schedulingStatus)
      );

      let allComplete = allOpsTerminal && !hasActiveShopFloor;

      const ordered = Number(parentJob.ordered_qty || parentJob.item?.quantity || 0);
      const produced = Number(parentJob.produced_qty || 0);
      if (ordered > 0 && produced < ordered) {
        allComplete = false;
      }

      return {
        allComplete,
        parentJobId: parentJob.id,
        completedOperations: completedAssignments.length,
        totalOperations: allAssignments.length,
      };
    } catch (err: any) {
      console.error(`[JobStatusSync] Error checking parent job completion:`, err);
      return { allComplete: false, parentJobId: null, completedOperations: 0, totalOperations: 0 };
    }
  }

  /**
   * Update parent job status when all operations complete
   */
  static async updateParentJobStatus(parentJobId: number): Promise<void> {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

    try {
      const parentJob = await jobRepo.findOne({
        where: { id: parentJobId },
        relations: ["item"],
      });
      if (!parentJob) {
        return;
      }

      const ordered = Number(parentJob.ordered_qty || parentJob.item?.quantity || 0);
      const produced = Number(parentJob.produced_qty || 0);
      const orderFullyProduced = ordered <= 0 || produced >= ordered;

      if (!orderFullyProduced) {
        console.log(
          `[JobStatusSync] Skipping parent job ${parentJobId} completion cascade — produced ${produced} of ${ordered}`
        );
        return;
      }

      // Status only. A full save here can overwrite produced_qty and reserve notes
      // that a parallel completion credit just wrote.
      const statusPatch: { status?: string; inventory_posted_at?: Date } = {};
      if (parentJob.status !== "Completed") statusPatch.status = "Completed";
      if (!parentJob.inventory_posted_at) statusPatch.inventory_posted_at = new Date();
      if (Object.keys(statusPatch).length > 0) {
        await jobRepo.update(parentJobId, statusPatch);
        if (statusPatch.status) parentJob.status = statusPatch.status;
        if (statusPatch.inventory_posted_at) parentJob.inventory_posted_at = statusPatch.inventory_posted_at;
        console.log(`[JobStatusSync] Updated parent job ${parentJobId} status to Completed`);
      }

      if (parentJob.status === "Completed" || statusPatch.status === "Completed") {
        try {
          await AppDataSource.transaction(async (tx) => {
            await sendBackUnallocatedBlankPo(tx, parentJobId);
          });
        } catch (blankErr: any) {
          console.warn("[JobStatusSync] Blank PO leftover return failed:", blankErr?.message || blankErr);
        }
      }

      // Only auto-close shop-floor cards when the full order quantity is produced (force-complete uses its own path).
      if (orderFullyProduced && parentJob.item?.id) {
        try {
          const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
          const childOpJobs = await jobRepo.find({
            where: { item: { id: parentJob.item.id } },
          });
          const opJobs = childOpJobs.filter(
            (j) =>
              j.id !== parentJobId &&
              (j.job_type === "Scheduling" ||
                !!(j as any).parent_job_id ||
                j.job_notes?.includes("Operation:"))
          );

          for (const op of opJobs) {
            const opAssignments = await assignmentRepo.find({ where: { job: { id: op.id } } });
            const derived = deriveOperationJobStatusFromAssignments(opAssignments, op.status);
            if (derived !== op.status) {
              op.status = derived;
              await jobRepo.save(op);
            }
            for (const ass of opAssignments) {
              const st = String(ass.schedulingStatus || "").toLowerCase();
              if (st !== "completed" && st !== "cancelled") {
                ass.schedulingStatus = "completed";
                if (!ass.actualEndTime) ass.actualEndTime = new Date();
                ass.notes = recordSessionStop(ass.notes, "completed", ass.actualEndTime);
                await assignmentRepo.save(ass);
              }
            }
          }
        } catch (cascadeErr) {
          console.warn("[JobStatusSync] Cascade op completion warning:", cascadeErr);
        }
      }

      // When Production job completes: mark awaiting FG reserve (do not silently auto-reserve).
      if (
        parentJob.job_type === "Production" &&
        parentJob.status === "Completed" &&
        parentJob.inventory_reserved_at == null
      ) {
        try {
          const { markProductionJobAwaitingFinishedGoodsReserve } = require("./finishedGoodsAwaitingReserve");
          await markProductionJobAwaitingFinishedGoodsReserve(parentJobId);
        } catch (invErr: any) {
          console.error("[JobStatusSync] Awaiting-reserve mark on completion failed:", invErr);
        }
      }
    } catch (err: any) {
      console.error(`[JobStatusSync] Error updating parent job status:`, err);
    }
  }
}
