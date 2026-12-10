import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { Routing } from "../entity/Routing";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { averageHourlyRateForCategory } from "../services/machineWorkCategoryService";

const DEFAULT_HOURLY_RATE = 30;

export async function resolveLiveMachineHourlyRate(
  machine: Machine | null | undefined,
  mgr: EntityManager = AppDataSource.manager
): Promise<number> {
  if (!machine?.id) return DEFAULT_HOURLY_RATE;
  const vars = await mgr.getRepository(MachineCostVariable).find({
    where: { machineId: machine.id },
  });
  const total = vars.reduce((sum, v) => sum + Number(v.price || 0), 0);
  return total > 0 ? Math.round(total * 100) / 100 : DEFAULT_HOURLY_RATE;
}

function extractSequenceFromNotes(notes: string | null): number | null {
  if (!notes) return null;
  const m = notes.match(/Sequence:\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}

/** Coded rate from routing row or category average at assignment time. */
export async function resolveCodedHourlyRateForOpJob(
  opJob: SalesOrderItemJob,
  mgr: EntityManager = AppDataSource.manager
): Promise<number | null> {
  const categoryId = opJob.machineWorkCategoryId;
  if (categoryId != null && Number(categoryId) > 0) {
    return averageHourlyRateForCategory(Number(categoryId));
  }

  const seq = extractSequenceFromNotes(opJob.job_notes);
  const itemId = opJob.item?.itemId ?? opJob.item?.id;
  if (seq != null && itemId) {
    const routing = await mgr.getRepository(Routing).findOne({
      where: { itemId: Number(itemId), operationSequence: seq },
    });
    if (routing?.hourlyCostPerHour != null && Number(routing.hourlyCostPerHour) > 0) {
      return Number(routing.hourlyCostPerHour);
    }
  }

  if (opJob.required_machine_type) {
    const machineRepo = mgr.getRepository(Machine);
    const mt = String(opJob.required_machine_type).trim();
    const machine = await machineRepo.findOne({ where: [{ name: mt }, { code: mt }] });
    if (machine) return resolveLiveMachineHourlyRate(machine, mgr);
  }

  return null;
}

export async function applyCodedRatesToNewAssignment(
  assignment: JobScheduleAssignment,
  opJob: SalesOrderItemJob,
  mgr: EntityManager = AppDataSource.manager
): Promise<void> {
  const codedRate = await resolveCodedHourlyRateForOpJob(opJob, mgr);
  if (codedRate != null) {
    assignment.codedHourlyRate = codedRate;
  }
  assignment.codedSetupMinutes = opJob.estimated_setup_time_minutes ?? assignment.setupTimeMinutes;
  assignment.codedRuntimeMinutes = opJob.estimated_runtime_minutes ?? assignment.estimatedRuntimeMinutes;
}

export function operationRunHasStarted(assignment: JobScheduleAssignment): boolean {
  if (assignment.actualOperationStartTime) return true;
  const st = String(assignment.schedulingStatus || "").toLowerCase();
  return st === "running" || st === "paused";
}

/** Machine move: clear actual rate only before run has started (re-snapshot on next running). */
export function applyActualRateOnMachineMove(assignment: JobScheduleAssignment): void {
  if (!operationRunHasStarted(assignment)) {
    assignment.actualHourlyRate = null;
  }
}

/** When status first enters running, snapshot live machine rate if not already set. */
export async function snapshotActualHourlyRateOnRunning(
  assignment: JobScheduleAssignment,
  previousStatus: string | null | undefined,
  mgr: EntityManager = AppDataSource.manager
): Promise<void> {
  const prev = String(previousStatus || "").toLowerCase();
  const next = String(assignment.schedulingStatus || "").toLowerCase();
  if (next !== "running" || prev === "running") return;
  if (assignment.actualHourlyRate != null && Number(assignment.actualHourlyRate) > 0) return;
  assignment.actualHourlyRate = await resolveLiveMachineHourlyRate(assignment.machine, mgr);
}

export async function resolveAssignmentLaborHourlyRate(
  assignment: JobScheduleAssignment,
  mgr: EntityManager = AppDataSource.manager
): Promise<number> {
  if (assignment.actualHourlyRate != null && Number(assignment.actualHourlyRate) > 0) {
    return Number(assignment.actualHourlyRate);
  }
  return resolveLiveMachineHourlyRate(assignment.machine, mgr);
}
