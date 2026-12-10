import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { JobProductionPart } from "../entity/JobProductionPart";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { getAssignedOperationQuantity, parseAssignmentNotes } from "./schedulingAssignmentMeta";
import { extractOperationSequence } from "./machinistRoutingLockService";
import { TaskQueueService } from "./taskQueueService";
import { resolveResponsibleUserIdForMachine } from "./workflow/resourceTagAccess";
import {
  isFoRunPieceRuleEnabled,
  isProcessWorkcenter,
  isRunRulePlanned,
  markNotesRunRulePlanned,
  plannedEstimatedRuntimeMinutes,
  runPerPieceFromStoredTotal,
} from "./operationTimePlan";

/**
 * Units still to make (ordered − finished goods on parent job).
 */
function unitsStillToProduce(parent: SalesOrderItemJob): number {
  const ordered = Math.max(0, Number(parent.ordered_qty || 0));
  const produced = Math.max(0, Number(parent.produced_qty || 0));
  return Math.max(0, ordered - produced);
}

async function schedulingOpsForParent(parentJobId: number): Promise<SalesOrderItemJob[]> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const rows = await jobRepo.find({ where: { parentJobId } });
  return rows
    .filter((j) => j.job_type === "Scheduling" && j.job_notes?.includes("Operation:"))
    .sort(
      (a, b) =>
        extractOperationSequence(a.job_notes ?? null, a.job_number ?? null) -
        extractOperationSequence(b.job_notes ?? null, b.job_number ?? null)
    );
}

/** Qty currently on open scheduling cards / waiting switched batches (not finished goods). */
export async function countOpenPipelineQuantity(parentJobId: number): Promise<number> {
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const partRepo = AppDataSource.getRepository(JobProductionPart);
  const ops = await schedulingOpsForParent(parentJobId);

  let sum = 0;
  for (const op of ops) {
    const rows = await aRepo.find({ where: { job: { id: op.id } } });
    for (const row of rows) {
      const st = String(row.schedulingStatus || "").toLowerCase();
      if (st === "cancelled" || st === "completed") continue;
      sum += getAssignedOperationQuantity(row);
    }
  }

  const waitingParts = await partRepo.find({
    where: { parentJobId, status: "waiting" as const },
  });
  for (const part of waitingParts) {
    sum += Math.max(0, Number(part.quantity || 0));
  }

  return sum;
}

/**
 * When switches/heals cancel main-line cards, qty can drop out of the pipeline while
 * parent produced_qty is still short of ordered — restore a main-line card on OP1.
 */
export async function reconcileMissingWipForProductionJob(parentJobId: number): Promise<number> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const parent = await jobRepo.findOne({ where: { id: parentJobId } });
  if (!parent || parent.job_type !== "Production") return 0;

  const stillToMake = unitsStillToProduce(parent);
  if (stillToMake <= 0) return 0;

  const pipeline = await countOpenPipelineQuantity(parentJobId);
  const missing = stillToMake - pipeline;
  if (missing <= 0) return 0;

  const ops = await schedulingOpsForParent(parentJobId);
  if (!ops.length) return 0;

  const firstOp = ops[0];

  for (const row of await aRepo.find({ where: { job: { id: firstOp.id } } })) {
    const st = String(row.schedulingStatus || "").toLowerCase();
    if (st !== "pending" && st !== "scheduled") continue;
    if (!parseAssignmentNotes(row.notes)._restoredMissingWip) continue;
    return 0;
  }

  if (String(firstOp.status || "").toLowerCase() === "completed") {
    firstOp.status = "Active";
    await jobRepo.save(firstOp);
  }

  const existingMain = await aRepo.find({
    where: { job: { id: firstOp.id } },
    relations: ["machine"],
    order: { id: "ASC" },
  });
  const openMain = existingMain.find((row) => {
    if (row.productionPartId != null) return false;
    const st = String(row.schedulingStatus || "").toLowerCase();
    return st !== "cancelled" && st !== "completed";
  });
  if (openMain) {
    const cur = Number(openMain.assignedQuantity ?? 0);
    const target = cur + missing;
    const runtime = Number(openMain.estimatedRuntimeMinutes ?? 0);
    const isSub = Boolean(firstOp.is_fully_subcontracted);
    const perUnit =
      cur > 0 && runtime > 0
        ? runPerPieceFromStoredTotal(runtime, cur, {
            isSubcontracted: isSub,
            runRulePlanned: isRunRulePlanned(openMain),
          })
        : 0;
    openMain.assignedQuantity = target;
    const openMainIsProc = isProcessWorkcenter(openMain.machine);
    if (perUnit > 0) {
      openMain.estimatedRuntimeMinutes = plannedEstimatedRuntimeMinutes({
        qty: target,
        runPerPieceMinutes: perUnit,
        isSubcontracted: isSub,
        isProcess: openMainIsProc,
        legacyMinOne: true,
      });
      if (isFoRunPieceRuleEnabled() && !isSub && !openMainIsProc) {
        openMain.runRulePlanned = true;
        openMain.notes = markNotesRunRulePlanned(openMain.notes);
      }
    }
    await aRepo.save(openMain);
    if (openMain.machine?.id) {
      try {
        await TaskQueueService.buildMachineQueue(openMain.machine.id);
      } catch {
        /* ignore */
      }
    }
    console.log(
      `[WipReconcile] Job ${parentJobId}: topped up OP1 main card ${openMain.id} by ${missing} (now ${target})`
    );
    return missing;
  }

  const template =
    existingMain.find((r) => r.machine) ||
    (await aRepo.findOne({
      where: { job: { id: firstOp.id } },
      relations: ["machine"],
      order: { id: "DESC" },
    }));
  if (!template?.machine) return 0;

  const orderedOp = Number(firstOp.ordered_qty || parent.ordered_qty || 0);
  const setupMin = template.setupTimeMinutes ?? firstOp.estimated_setup_time_minutes ?? 0;
  const isSub = Boolean(firstOp.is_fully_subcontracted);
  const opJobMarked = Boolean((firstOp as any).runRulePlanned) || isRunRulePlanned(template);
  const perUnitFromOp =
    firstOp.estimated_runtime_minutes && orderedOp > 0
      ? runPerPieceFromStoredTotal(Number(firstOp.estimated_runtime_minutes), orderedOp, {
          isSubcontracted: isSub,
          runRulePlanned: opJobMarked,
        })
      : 0;
  const templateIsProc = isProcessWorkcenter(template.machine);
  const runtimeMin =
    perUnitFromOp > 0
      ? plannedEstimatedRuntimeMinutes({
          qty: missing,
          runPerPieceMinutes: perUnitFromOp,
          isSubcontracted: isSub,
          isProcess: templateIsProc,
          legacyMinOne: true,
        })
      : template.estimatedRuntimeMinutes;

  const responsibleUserId = await resolveResponsibleUserIdForMachine(template.machine.id);
  const markRule = isFoRunPieceRuleEnabled() && !isSub && !templateIsProc && perUnitFromOp > 0;
  const created = aRepo.create({
    job: firstOp,
    machine: template.machine,
    assignedQuantity: missing,
    setupTimeMinutes: setupMin,
    estimatedRuntimeMinutes: runtimeMin,
    firstOffRequired: template.firstOffRequired,
    firstOffDurationMinutes: template.firstOffDurationMinutes,
    firstOffCost: template.firstOffCost,
    firstOffStatus: template.firstOffRequired ? "pending" : "not_required",
    schedulingStatus: "pending",
    sequenceOrder: template.sequenceOrder,
    responsibleUserId,
    runRulePlanned: markRule ? true : null,
    notes: markRule
      ? markNotesRunRulePlanned(
          JSON.stringify({ _restoredMissingWip: true, _restoredQty: missing })
        )
      : JSON.stringify({ _restoredMissingWip: true, _restoredQty: missing }),
  });
  await aRepo.save(created);
  try {
    await TaskQueueService.buildMachineQueue(template.machine.id);
  } catch {
    /* ignore */
  }
  console.log(
    `[WipReconcile] Job ${parentJobId}: created OP1 main card ${created.id} qty ${missing} (pipeline was short by ${missing})`
  );
  return missing;
}

export async function reconcileMissingWipForActiveProductionJobs(): Promise<number> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const parents = await jobRepo
    .createQueryBuilder("j")
    .where("j.job_type = :t", { t: "Production" })
    .andWhere("j.status IN (:...st)", { st: ["Active", "Partially Completed"] })
    .getMany();

  let total = 0;
  for (const parent of parents) {
    total += await reconcileMissingWipForProductionJob(parent.id);
  }
  return total;
}
