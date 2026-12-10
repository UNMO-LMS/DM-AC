import { In, EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Machine } from "../entity/Machine";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { BOMExplosionService } from "./bomExplosionService";
import { RoutingService } from "./routingService";
import { assignResponsibleForNewAssignments } from "./workflow/leaveJobRerouteService";
import { createCategoryAutoAssignment } from "./machineCategoryAutoAssignService";
import { applyCodedRatesToNewAssignment } from "../shared/assignmentHourlyRates";

/**
 * Automatically assigns operation jobs to matching machines if they aren't assigned yet.
 * Can be called with either a parent production job ID, an operation job ID, or an array of operation jobs.
 */
export async function autoAssignOperationsToMatchingMachines(
  target: number | SalesOrderItemJob[],
  userId?: number | null,
  manager?: EntityManager
): Promise<number> {
  const mgr = manager || AppDataSource.manager;
  const jobRepo = mgr.getRepository(SalesOrderItemJob);
  const machineRepo = mgr.getRepository(Machine);
  const assignmentRepo = mgr.getRepository(JobScheduleAssignment);

  let operationJobs: SalesOrderItemJob[] = [];

  if (typeof target === "number") {
    const targetJob = await jobRepo.findOne({
      where: { id: target },
      relations: ["item"],
    });
    if (!targetJob) return 0;

    if (targetJob.job_type === "Production") {
      operationJobs = await jobRepo.find({
        where: { parentJobId: targetJob.id, job_type: "Scheduling" },
      });
      // Fallback: check by sales_order_item_id if parentJobId isn't linked
      if (operationJobs.length === 0 && targetJob.item?.id) {
        const ops = await jobRepo.find({
          where: { item: { id: targetJob.item.id }, job_type: "Scheduling" },
        });
        operationJobs = ops.filter((o) => o.job_notes?.includes("Operation:"));
      }
    } else if (targetJob.job_type === "Scheduling") {
      operationJobs = [targetJob];
    }
  } else if (Array.isArray(target)) {
    operationJobs = target;
  }

  if (!operationJobs.length) return 0;

  const allMachines = await machineRepo.find();
  const machineList = allMachines.map((m) => ({
    id: m.id,
    name: (m.name || "").trim().toLowerCase(),
    type: (m.machineType || "").trim().toLowerCase(),
    original: m,
  }));

  const existingAssignments = await assignmentRepo.find({
    where: { job: { id: In(operationJobs.map((o) => o.id)) } },
    relations: ["job", "machine"],
  });
  const existingByJobId = new Map(existingAssignments.map((a) => [a.job?.id, a]));

  const assignmentsToSave: JobScheduleAssignment[] = [];
  let assignedCount = 0;
  const responsibleIds: number[] = [];

  for (const opJob of operationJobs) {
    if (existingByJobId.has(opJob.id)) continue;

    const categoryId =
      opJob.machineWorkCategoryId != null && Number(opJob.machineWorkCategoryId) > 0
        ? Number(opJob.machineWorkCategoryId)
        : null;

    if (categoryId) {
      try {
        const saved = await createCategoryAutoAssignment(opJob, categoryId, userId, mgr);
        if (saved) {
          assignedCount += 1;
          responsibleIds.push(saved.id);
        }
      } catch (err) {
        console.warn(`[AutoAssign] Category assign failed for job #${opJob.id}:`, err);
      }
      continue;
    }

    const required = opJob.required_machine_type?.trim().toLowerCase();
    if (!required || required === "not assigned") continue;

    // 1. Exact match by name or machineType
    let match = machineList.find((m) => m.name === required || m.type === required);

    // 2. Word boundary match
    if (!match) {
      try {
        const regex = new RegExp(`\\b${required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        match = machineList.find((m) => regex.test(m.name) || regex.test(m.type));
      } catch (e) {
        // ignore regex error
      }
    }

    // 3. Substring match
    if (!match) {
      match = machineList.find(
        (m) => m.name.includes(required) || required.includes(m.name)
      );
    }

    if (!match) {
      console.warn(
        `[AutoAssign] No machine found matching "${opJob.required_machine_type}" for Operation Job #${opJob.id}`
      );
      continue;
    }

    const scheduledStart = opJob.earliest_start_date
      ? new Date(`${opJob.earliest_start_date}T00:00:00`)
      : undefined;

    // Runtime minutes come from the op job (routingService already applied FO rule when flag ON).
    // Do not re-derive via getAssignedOperationQuantity — use ordered_qty as stored.
    const { markNotesRunRulePlanned } = await import("./operationTimePlan");
    const jobRuleMarked = Boolean((opJob as any).runRulePlanned);
    const assignment = assignmentRepo.create({
      job: opJob,
      machine: match.original,
      schedulingStatus: "pending",
      setupTimeMinutes: opJob.estimated_setup_time_minutes,
      estimatedRuntimeMinutes: opJob.estimated_runtime_minutes,
      firstOffRequired: Boolean(opJob.first_off_required),
      firstOffDurationMinutes: Number(opJob.first_off_duration_minutes || 0),
      firstOffCost: Number(opJob.first_off_cost || 0),
      firstOffStatus: opJob.first_off_required ? "pending" : "not_required",
      assignedQuantity: opJob.ordered_qty,
      assignedBy: userId || null,
      runRulePlanned: jobRuleMarked ? true : null,
      notes: jobRuleMarked ? markNotesRunRulePlanned(null) : null,
      ...(scheduledStart && { scheduledStartTime: scheduledStart }),
    });

    const jobForCoded =
      opJob.item != null
        ? opJob
        : (await jobRepo.findOne({ where: { id: opJob.id }, relations: ["item"] })) ?? opJob;
    await applyCodedRatesToNewAssignment(assignment, jobForCoded, mgr);

    assignmentsToSave.push(assignment);
  }

  if (assignmentsToSave.length > 0) {
    const saved = await assignmentRepo.save(assignmentsToSave);
    assignedCount += saved.length;
    responsibleIds.push(...saved.map((a) => a.id));
    console.log(`[AutoAssign] Automatically assigned ${saved.length} fixed-machine operation(s).`);
  }

  if (responsibleIds.length > 0) {
    try {
      await assignResponsibleForNewAssignments(responsibleIds);
    } catch (err) {
      console.warn("[AutoAssign] Failed to assign responsible for new assignments:", err);
    }
  }

  return assignedCount;
}

/**
 * Checks if a job has all BOM components fully covered by allocations.
 * If yes, marks resourcesAllocated = true, activates the job if pending,
 * ensures child operation jobs exist, and auto-assigns matching machines.
 */
export async function checkAndAutoScheduleIfFullyAllocated(
  jobId: number,
  userId?: number | null
): Promise<boolean> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  if (!job) return false;

  // If already resourcesAllocated, ensure operations are assigned to machines
  if (job.resourcesAllocated) {
    await autoAssignOperationsToMatchingMachines(jobId, userId);
    return true;
  }

  const demand = await BOMExplosionService.explodeBOMForJob(jobId);
  if (demand.length === 0) {
    if (job.item?.free_issue || job.sourceType === "reserved") {
      job.resourcesAllocated = true;
      job.allocationDate = new Date();
      if (job.status === "Pending") job.status = "In Progress";
      await jobRepo.save(job);
      await autoAssignOperationsToMatchingMachines(jobId, userId);
      return true;
    }
    return false;
  }

  const allocRepo = AppDataSource.getRepository(JobMaterialAllocation);
  const allocs = await allocRepo.find({ where: { jobId } });

  let allCovered = true;
  for (const d of demand) {
    const requiredQty = Math.round(d.totalDemand * 10000) / 10000;
    const allocatedQty = allocs
      .filter((a) => a.itemId === d.componentItemId)
      .reduce((sum, a) => sum + Number(a.quantityAllocated || 0), 0);
    if (allocatedQty + 1e-4 < requiredQty) {
      allCovered = false;
      break;
    }
  }

  if (allCovered) {
    job.resourcesAllocated = true;
    job.allocationDate = new Date();
    if (job.status === "Pending") job.status = "In Progress";
    await jobRepo.save(job);
    console.log(`[AutoAssign] Job #${jobId} BOM fully covered — marked resourcesAllocated: true`);

    const routingItemId = job.item?.itemId || job.item?.id;
    if (routingItemId && job.item?.id) {
      try {
        await RoutingService.createOperationJobsFromRouting(
          job.item.id,
          job.ordered_qty || job.item.quantity || 1,
          job
        );
      } catch (e) {
        console.warn(`[AutoAssign] createOperationJobsFromRouting error for job ${jobId}:`, e);
      }
    }

    await autoAssignOperationsToMatchingMachines(jobId, userId);
    return true;
  }

  return false;
}
