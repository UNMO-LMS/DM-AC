import { EntityManager, In } from "typeorm";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Machine } from "../entity/Machine";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { RoutingService } from "./routingService";
import { assignResponsibleForNewAssignments } from "./workflow/leaveJobRerouteService";

/**
 * After free-issue material is received, unlock scheduling:
 * activate/create Active operation jobs and auto-assign them to matching machines.
 * Mirrors the allocate-resources path (which is hidden for free_issue jobs).
 */
export async function unlockFreeIssueJobForScheduling(
  manager: EntityManager,
  opts: {
    salesOrderItemId: number;
    parentJob: SalesOrderItemJob;
    catalogItemId: number | null | undefined;
    scheduleQty: number;
  }
): Promise<SalesOrderItemJob[]> {
  const { salesOrderItemId, parentJob, catalogItemId, scheduleQty } = opts;
  if (parentJob.is_fully_subcontracted || parentJob.sourceType === "subcontract_full") {
    return [];
  }

  const jobRepo = manager.getRepository(SalesOrderItemJob);
  let operationJobs = (
    await jobRepo.find({
      where: {
        item: { id: salesOrderItemId } as any,
        job_type: "Scheduling" as any,
      },
    })
  ).filter((j) => j.job_notes?.includes("Operation:"));

  if (operationJobs.length > 0) {
    for (const op of operationJobs) {
      if (String(op.status || "").toLowerCase().includes("waiting for free issue")) {
        op.status = "Active";
        await jobRepo.save(op);
      }
    }
  } else if (catalogItemId) {
    const hasRouting = await RoutingService.checkRoutingExists(Number(catalogItemId));
    if (hasRouting) {
      operationJobs = await RoutingService.createOperationJobsFromRouting(
        salesOrderItemId,
        Math.max(1, scheduleQty),
        parentJob,
        { forceStatus: "Active", manager }
      );
    }
  }

  if (!operationJobs.length) return [];

  // Scheduling window from parent due date
  const dueDateStr = parentJob.due_date || parentJob.item?.production_due_date || null;
  if (dueDateStr) {
    try {
      const totalSetup = operationJobs.reduce(
        (s, o) => s + (Number(o.estimated_setup_time_minutes) || 0),
        0
      );
      const totalRuntime = operationJobs.reduce(
        (s, o) => s + (Number(o.estimated_runtime_minutes) || 0),
        0
      );
      const totalMinutes = totalSetup + totalRuntime;
      const due = new Date(`${String(dueDateStr).slice(0, 10)}T00:00:00`);
      const earliest = new Date(due);
      earliest.setDate(earliest.getDate() - Math.max(1, Math.ceil(totalMinutes / (60 * 8))));
      const earliestStr = earliest.toISOString().slice(0, 10);
      const latestStr = String(dueDateStr).slice(0, 10);
      for (const op of operationJobs) {
        if (!op.earliest_start_date) op.earliest_start_date = earliestStr;
        if (!op.latest_completion_date) op.latest_completion_date = latestStr;
      }
      await jobRepo.save(operationJobs);
    } catch (err) {
      console.warn("[FreeIssueUnlock] Failed to set operation dates:", err);
    }
  }

  await autoAssignOperationJobs(manager, operationJobs);
  return operationJobs;
}

async function autoAssignOperationJobs(
  manager: EntityManager,
  operationJobs: SalesOrderItemJob[]
): Promise<void> {
  if (!operationJobs.length) return;

  const machineRepo = manager.getRepository(Machine);
  const assignmentRepo = manager.getRepository(JobScheduleAssignment);

  const allMachines = await machineRepo.find();
  const machineList = allMachines.map((m) => ({
    id: m.id,
    name: (m.name || "").trim().toLowerCase(),
    type: (m.machineType || "").trim().toLowerCase(),
    original: m,
  }));

  const existingAssignments = await assignmentRepo.find({
    where: { job: { id: In(operationJobs.map((o) => o.id)) } as any },
    relations: ["job"],
  });
  const existingByJobId = new Map(existingAssignments.map((a) => [a.job?.id, a]));

  const assignmentsToSave: JobScheduleAssignment[] = [];
  for (const opJob of operationJobs) {
    const required = opJob.required_machine_type?.trim().toLowerCase();
    if (!required || required === "not assigned") continue;
    if (existingByJobId.has(opJob.id)) continue;

    const exactMatch = machineList.find((m) => m.name === required || m.type === required);
    
    let machineMatch = exactMatch;
    
    if (!machineMatch) {
      try {
        const regex = new RegExp(`\\b${required.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        machineMatch = machineList.find(m => regex.test(m.name) || regex.test(m.type));
      } catch (e) {}
    }
    
    if (!machineMatch) {
      machineMatch = machineList.find(
        (m) => m.name.includes(required) || required.includes(m.name)
      );
    }
    if (!machineMatch) {
      console.warn(
        `[FreeIssueUnlock] No machine matching "${opJob.required_machine_type}" for op ${opJob.id}`
      );
      continue;
    }

    const scheduledStart = opJob.earliest_start_date
      ? new Date(`${opJob.earliest_start_date}T00:00:00`)
      : undefined;
    const { markNotesRunRulePlanned } = await import("./operationTimePlan");
    const jobRuleMarked = Boolean((opJob as any).runRulePlanned);
    assignmentsToSave.push(
      assignmentRepo.create({
        job: opJob,
        machine: machineMatch.original,
        schedulingStatus: "pending",
        setupTimeMinutes: opJob.estimated_setup_time_minutes,
        estimatedRuntimeMinutes: opJob.estimated_runtime_minutes,
        firstOffRequired: Boolean(opJob.first_off_required),
        firstOffDurationMinutes: Number(opJob.first_off_duration_minutes || 0),
        firstOffCost: Number(opJob.first_off_cost || 0),
        firstOffStatus: opJob.first_off_required ? "pending" : "not_required",
        assignedQuantity: opJob.ordered_qty,
        runRulePlanned: jobRuleMarked ? true : null,
        notes: jobRuleMarked ? markNotesRunRulePlanned(null) : null,
        ...(scheduledStart ? { scheduledStartTime: scheduledStart } : {}),
      })
    );
  }

  if (assignmentsToSave.length > 0) {
    const saved = await assignmentRepo.save(assignmentsToSave);
    console.log(
      `[FreeIssueUnlock] Auto-assigned ${saved.length} operation(s) to machines`
    );
    // Leave-aware responsible assignment (uses AppDataSource; safe after rows exist)
    try {
      await assignResponsibleForNewAssignments(saved.map((a) => a.id));
    } catch (err) {
      console.warn("[FreeIssueUnlock] leave-aware responsible assign skipped:", err);
    }
  }
}
