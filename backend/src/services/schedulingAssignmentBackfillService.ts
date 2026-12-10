import { Not } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { autoAssignOperationsToMatchingMachines } from "./jobSchedulingAutoAssignService";
import { retryUnassignedCategoryOperations } from "./schedulingCategoryBackfillService";

let lastBackfillTimestamp = 0;

/**
 * Creates machine assignments for operation jobs that exist but were never auto-assigned
 * (e.g. GRN auto-allocate marked resourcesAllocated without scheduling unlock).
 */
export async function backfillMissingSchedulingAssignments(cooldownMs = 60_000): Promise<number> {
  const now = Date.now();
  if (now - lastBackfillTimestamp < cooldownMs) {
    return 0;
  }
  lastBackfillTimestamp = now;

  try {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const assignRepo = AppDataSource.getRepository(JobScheduleAssignment);

    const opJobs = await jobRepo.find({
      where: { job_type: "Scheduling" },
      relations: ["item"],
    });
    const operationJobs = opJobs.filter((op) => op.job_notes?.includes("Operation:"));
    if (operationJobs.length === 0) return 0;

    const existingAssignments = await assignRepo.find({
      where: { schedulingStatus: Not("cancelled") },
      relations: ["job"],
    });
    const assignedJobIds = new Set(
      existingAssignments
        .map((a) => a.job?.id ?? (a as { job_id?: number }).job_id)
        .filter((id): id is number => id != null && id > 0)
    );

    const unassigned = operationJobs.filter((op) => !assignedJobIds.has(op.id));
    if (unassigned.length === 0) return 0;

    const created = await autoAssignOperationsToMatchingMachines(unassigned, null);
    const categoryCreated = await retryUnassignedCategoryOperations();
    const total = created + categoryCreated;
    if (total > 0) {
      console.log(`[SchedulingBackfill] Auto-created ${total} missing machine assignment(s).`);
    }
    return total;
  } catch (err) {
    console.warn("[SchedulingBackfill] Assignment backfill warning:", err);
    return 0;
  }
}
