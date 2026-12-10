import { EntityManager, In } from "typeorm";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { MachineCategoryAssignmentLog } from "../entity/MachineCategoryAssignmentLog";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { applyCodedRatesToNewAssignment } from "../shared/assignmentHourlyRates";

const ELIGIBLE_MACHINE_CATEGORY = "machine";

/** Active execution on the machine — not counted as pending cards. */
export const BUSY_ASSIGNMENT_STATUSES = ["running", "setup_ready", "paused"] as const;

/**
 * Queued cards waiting on the machine (pending cards for tie-break and FREE checks).
 * Does NOT include running, setup_ready, or paused.
 */
export const PENDING_CARD_STATUSES = ["pending", "scheduled", "setup_pending"] as const;

export type CategoryMachineCandidate = {
  id: number;
  hourlyRate: number;
  /** Count of assignments in PENDING_CARD_STATUSES only. */
  pendingCount: number;
  busy: boolean;
  eligible: boolean;
};

export function isCategoryMachineFree(candidate: CategoryMachineCandidate): boolean {
  return candidate.eligible && !candidate.busy && candidate.pendingCount === 0;
}

/** Prefer FREE machines; else fewest pending → lowest rate → lowest id. */
export function pickMachineFromCategoryCandidates(
  candidates: CategoryMachineCandidate[]
): { machineId: number; reason: "free" | "min_pending" } | null {
  const eligible = candidates.filter((c) => c.eligible);
  if (!eligible.length) return null;

  const freePool = eligible.filter(isCategoryMachineFree);
  const pool = freePool.length > 0 ? freePool : eligible;

  const sorted = [...pool].sort((a, b) => {
    if (a.pendingCount !== b.pendingCount) return a.pendingCount - b.pendingCount;
    if (a.hourlyRate !== b.hourlyRate) return a.hourlyRate - b.hourlyRate;
    return a.id - b.id;
  });

  const chosen = sorted[0];
  const reason: "free" | "min_pending" = isCategoryMachineFree(chosen) ? "free" : "min_pending";
  return { machineId: chosen.id, reason };
}

export function isMachineEligibleForCategoryAutoAssign(machine: Machine): boolean {
  if (machine.category !== ELIGIBLE_MACHINE_CATEGORY) return false;
  if (machine.status !== "active") return false;
  if (!machine.isActive) return false;
  if (machine.activeBreakdown && machine.activeBreakdown.status === "open") return false;
  return true;
}

async function hourlyRatesForMachines(
  mgr: EntityManager,
  machineIds: number[]
): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  if (!machineIds.length) return map;
  const vars = await mgr.getRepository(MachineCostVariable).find({
    where: { machineId: In(machineIds) },
  });
  for (const id of machineIds) {
    const total = vars.filter((v) => v.machineId === id).reduce((s, v) => s + Number(v.price || 0), 0);
    map.set(id, Math.round(total * 100) / 100);
  }
  return map;
}

async function pendingCountsByMachine(
  mgr: EntityManager,
  machineIds: number[]
): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  for (const id of machineIds) map.set(id, 0);
  if (!machineIds.length) return map;

  const rows = await mgr
    .getRepository(JobScheduleAssignment)
    .createQueryBuilder("a")
    .select("a.machine_id", "machineId")
    .addSelect("COUNT(*)", "cnt")
    .where("a.machine_id IN (:...ids)", { ids: machineIds })
    .andWhere("LOWER(a.scheduling_status) IN (:...pending)", {
      pending: PENDING_CARD_STATUSES,
    })
    .groupBy("a.machine_id")
    .getRawMany<{ machineId: number; cnt: string }>();

  for (const row of rows) {
    map.set(Number(row.machineId), Number(row.cnt) || 0);
  }
  return map;
}

async function busyMachineIds(mgr: EntityManager, machineIds: number[]): Promise<Set<number>> {
  const busy = new Set<number>();
  if (!machineIds.length) return busy;

  const rows = await mgr
    .getRepository(JobScheduleAssignment)
    .createQueryBuilder("a")
    .select("DISTINCT a.machine_id", "machineId")
    .where("a.machine_id IN (:...ids)", { ids: machineIds })
    .andWhere("LOWER(a.scheduling_status) IN (:...busy)", { busy: [...BUSY_ASSIGNMENT_STATUSES] })
    .getRawMany<{ machineId: number }>();

  for (const row of rows) busy.add(Number(row.machineId));
  return busy;
}

export async function pickMachineForCategoryJob(
  categoryId: number,
  mgr: EntityManager
): Promise<{
  machine: Machine;
  reason: "free" | "min_pending";
  pendingCounts: Record<string, number>;
} | null> {
  const locked = await mgr
    .getRepository(Machine)
    .createQueryBuilder("m")
    .setLock("pessimistic_write") // SELECT ... FOR UPDATE (same connection as GET_LOCK transaction)
    .where("m.work_category_id = :categoryId", { categoryId })
    .andWhere("m.category = :cat", { cat: ELIGIBLE_MACHINE_CATEGORY })
    .orderBy("m.id", "ASC")
    .getMany();

  const eligibleMachines = locked.filter(isMachineEligibleForCategoryAutoAssign);
  if (!eligibleMachines.length) {
    if (locked.length === 0) {
      console.warn(`[AutoAssign] Category #${categoryId} has no shop machines assigned`);
    } else {
      console.warn(
        `[AutoAssign] Category #${categoryId} has ${locked.length} machine(s) but none eligible (active, no open breakdown)`
      );
    }
    return null;
  }

  const ids = eligibleMachines.map((m) => m.id);
  const [rates, pending, busySet] = await Promise.all([
    hourlyRatesForMachines(mgr, ids),
    pendingCountsByMachine(mgr, ids),
    busyMachineIds(mgr, ids),
  ]);

  const pendingCounts: Record<string, number> = {};
  const candidates: CategoryMachineCandidate[] = eligibleMachines.map((m) => {
    const pendingCount = pending.get(m.id) ?? 0;
    pendingCounts[String(m.id)] = pendingCount;
    return {
      id: m.id,
      hourlyRate: rates.get(m.id) ?? 0,
      pendingCount,
      busy: busySet.has(m.id),
      eligible: true,
    };
  });

  const pick = pickMachineFromCategoryCandidates(candidates);
  if (!pick) return null;

  const machine = eligibleMachines.find((m) => m.id === pick.machineId);
  if (!machine) return null;

  return { machine, reason: pick.reason, pendingCounts };
}

export async function createCategoryAutoAssignment(
  opJob: SalesOrderItemJob,
  categoryId: number,
  userId: number | null | undefined,
  mgr: EntityManager
): Promise<JobScheduleAssignment | null> {
  return mgr.transaction(async (tx) => {
    const lockName = `mrp_category_assign_${categoryId}`;
    const lockRows = (await tx.query(`SELECT GET_LOCK(?, 15) AS acquired`, [lockName])) as {
      acquired: number;
    }[];
    const acquired = Number(lockRows?.[0]?.acquired ?? 0);
    if (acquired !== 1) {
      console.warn(`[AutoAssign] Could not acquire category lock for #${categoryId}`);
      return null;
    }

    try {
      const assignRepo = tx.getRepository(JobScheduleAssignment);
      const activeCount = await assignRepo
        .createQueryBuilder("a")
        .where("a.job_id = :jobId", { jobId: opJob.id })
        .andWhere("a.scheduling_status NOT IN ('completed','cancelled')")
        .getCount();
      if (activeCount > 0) return null;

      const picked = await pickMachineForCategoryJob(categoryId, tx);
      if (!picked) {
        console.warn(
          `[AutoAssign] No eligible machine in category #${categoryId} for Operation Job #${opJob.id}`
        );
        return null;
      }

      const scheduledStart = opJob.earliest_start_date
        ? new Date(`${opJob.earliest_start_date}T00:00:00`)
        : undefined;

      const { markNotesRunRulePlanned } = await import("./operationTimePlan");
      const jobRuleMarked = Boolean((opJob as any).runRulePlanned);
      const assignment = assignRepo.create({
        job: opJob,
        machine: picked.machine,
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
          : (await tx.getRepository(SalesOrderItemJob).findOne({
              where: { id: opJob.id },
              relations: ["item"],
            })) ?? opJob;
      await applyCodedRatesToNewAssignment(assignment, jobForCoded, tx);

      const saved = await assignRepo.save(assignment);

      const logRepo = tx.getRepository(MachineCategoryAssignmentLog);
      const opMatch = /Operation:\s*([^(]+)/i.exec(opJob.job_notes || "");
      await logRepo.save(
        logRepo.create({
          jobId: opJob.id,
          operationName: opMatch?.[1]?.trim() || null,
          operationSequence: null,
          categoryId,
          chosenMachineId: picked.machine.id,
          reason: picked.reason,
          pendingCountsJson: picked.pendingCounts,
          assignedByUserId: userId ?? null,
        })
      );

      console.log(
        `[AutoAssign] Category #${categoryId} → ${picked.machine.name} (#${picked.machine.id}, ${picked.reason}) for Operation Job #${opJob.id}`
      );

      return saved;
    } finally {
      await tx.query(`SELECT RELEASE_LOCK(?)`, [lockName]);
    }
  });
}
