import { Not } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Machine } from "../entity/Machine";
import { autoAssignOperationsToMatchingMachines } from "./jobSchedulingAutoAssignService";

/**
 * Retry auto-assign for operation jobs routed to a work category but still without
 * a schedule assignment (e.g. category was empty, all machines in maintenance, or concurrency).
 */
export async function retryUnassignedCategoryOperations(categoryId?: number): Promise<number> {
  try {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const assignRepo = AppDataSource.getRepository(JobScheduleAssignment);

    const opJobs = await jobRepo.find({
      where: { job_type: "Scheduling" },
      relations: ["item"],
    });
    const operationJobs = opJobs.filter(
      (op) =>
        op.job_notes?.includes("Operation:") &&
        op.machineWorkCategoryId != null &&
        Number(op.machineWorkCategoryId) > 0 &&
        (categoryId == null || Number(op.machineWorkCategoryId) === Number(categoryId))
    );
    if (operationJobs.length === 0) return 0;

    const existingAssignments = await assignRepo.find({
      where: { schedulingStatus: Not("cancelled") },
      relations: ["job"],
    });
    const assignedJobIds = new Set(
      existingAssignments
        .map((a) => a.job?.id)
        .filter((id): id is number => id != null && id > 0)
    );

    const unassigned = operationJobs.filter((op) => !assignedJobIds.has(op.id));
    if (unassigned.length === 0) return 0;

    const created = await autoAssignOperationsToMatchingMachines(unassigned, null);
    if (created > 0) {
      console.log(
        `[SchedulingBackfill] Category retry assigned ${created} operation(s)${
          categoryId ? ` for category #${categoryId}` : ""
        }.`
      );
    }
    return created;
  } catch (err) {
    console.warn("[SchedulingBackfill] Category retry warning:", err);
    return 0;
  }
}

export async function countEligibleMachinesInCategory(categoryId: number): Promise<number> {
  const machines = await AppDataSource.getRepository(Machine).find({
    where: {
      workCategoryId: categoryId,
      category: "machine",
      status: "active",
      isActive: true,
    },
  });
  return machines.filter((m) => !m.activeBreakdown || m.activeBreakdown.status !== "open").length;
}

export async function unassignedReasonForCategoryJob(
  categoryId: number,
  categoryName?: string | null
): Promise<string> {
  const totalInCategory = await AppDataSource.getRepository(Machine).count({
    where: { workCategoryId: categoryId, category: "machine" },
  });
  if (totalInCategory === 0) {
    return `Work category "${categoryName || categoryId}" has no machines — add machines in Machine Setup.`;
  }
  const eligible = await countEligibleMachinesInCategory(categoryId);
  if (eligible === 0) {
    return `No eligible machines in "${categoryName || categoryId}" (active, no open breakdown) — check machine status.`;
  }
  return `Waiting for automatic assignment to "${categoryName || categoryId}".`;
}
