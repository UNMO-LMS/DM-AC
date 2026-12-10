import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { In } from "typeorm";
import { resolveAssignmentLaborHourlyRate } from "../shared/assignmentHourlyRates";

const DEFAULT_HOURLY_RATE = 30;

function parseNotesMeta(notes: string | null): Record<string, unknown> {
  if (!notes) return {};
  try {
    return JSON.parse(notes) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function assignmentActualLaborSeconds(assignment: JobScheduleAssignment): number {
  const meta = parseNotesMeta(assignment.notes);
  const setupSec = Number(meta._setupElapsedSeconds ?? 0) || 0;
  const runtimeSec =
    Number(meta._runtimeActualSeconds ?? 0) ||
    (assignment.actualRuntimeMinutes != null ? Number(assignment.actualRuntimeMinutes) * 60 : 0);
  return Math.max(0, setupSec + runtimeSec);
}

async function resolveMachineHourlyRate(machine: Machine | null | undefined): Promise<number> {
  if (!machine?.id) return DEFAULT_HOURLY_RATE;
  const vars = await AppDataSource.getRepository(MachineCostVariable).find({
    where: { machineId: machine.id },
  });
  const total = vars.reduce((sum, v) => sum + Number(v.price || 0), 0);
  return total > 0 ? Math.round(total * 100) / 100 : DEFAULT_HOURLY_RATE;
}

function isInternalOperationJob(job: SalesOrderItemJob | null | undefined): boolean {
  if (!job) return false;
  if (job.is_fully_subcontracted || job.vendor_id) return false;
  return String(job.job_type || "") === "Scheduling" && String(job.job_notes || "").includes("Operation:");
}

/**
 * Roll up actual labor cost from completed / in-progress internal operation assignments
 * onto the parent Production job (margin_actual uses item revenue minus actual costs).
 */
export async function rollupProductionJobLaborCost(itemId: number): Promise<void> {
  if (!itemId) return;

  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

  const productionJob = await jobRepo.findOne({
    where: { item: { id: itemId }, job_type: "Production" as any },
    relations: ["item"],
  });
  if (!productionJob || productionJob.is_fully_subcontracted) return;

  const opJobs = await jobRepo.find({
    where: { item: { id: itemId }, job_type: "Scheduling" as any },
  });
  const internalOpIds = opJobs.filter(isInternalOperationJob).map((j) => j.id);
  if (!internalOpIds.length) return;

  const assignments = await assignmentRepo.find({
    where: { job: { id: In(internalOpIds) } },
    relations: ["job", "machine"],
  });

  let laborCost = 0;
  for (const assignment of assignments) {
    const seconds = assignmentActualLaborSeconds(assignment);
    if (seconds <= 0) continue;
    const rate = await resolveAssignmentLaborHourlyRate(assignment);
    laborCost += (seconds / 3600) * rate;
  }

  laborCost = Math.round(laborCost * 100) / 100;
  const material = Number(productionJob.material_cost_actual || 0);
  const totalCost = Math.round((material + laborCost) * 100) / 100;
  const itemPrice = Number(productionJob.item?.price || 0);
  const itemQuantity = Number(productionJob.item?.quantity || 0);
  const revenue = itemPrice * itemQuantity;
  const margin = Math.round((revenue - totalCost) * 100) / 100;

  productionJob.labor_cost_actual = laborCost;
  productionJob.total_cost_actual = totalCost;
  productionJob.margin_actual = margin;
  await jobRepo.save(productionJob);
}

export async function rollupProductionJobLaborCostForAssignment(
  assignment: JobScheduleAssignment | null | undefined
): Promise<void> {
  const itemId = assignment?.job?.item?.id;
  if (!itemId) return;
  await rollupProductionJobLaborCost(itemId);
}
