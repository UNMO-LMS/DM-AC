import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { JobProductionPart } from "../entity/JobProductionPart";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import {
  estimateProducedFromRuntimeElapsed,
  getAssignedOperationQuantity,
  getBaselineProducedQty,
  getBaselineProducedQtyForPartSwitch,
  finalizeSessionsOnBreak,
  parseAssignmentNotes,
  sumCompletedSessionSeconds,
  isSetupCompleteOnAssignment,
  cardHasStartedSetupOrLaborOnThisOperation,
} from "./schedulingAssignmentMeta";
import {
  resolveNextMachinistOperation,
  resolveSiblingOperationJobs,
} from "./resolveNextMachinistOperation";
import { resolveResponsibleUserIdForMachine } from "./workflow/resourceTagAccess";
import { TaskTimerService } from "./taskTimerService";
import { TaskQueueService } from "./taskQueueService";
import {
  isFoRunPieceRuleEnabled,
  isProcessWorkcenter,
  isRunRulePlanned,
  markNotesRunRulePlanned,
  plannedEstimatedRuntimeMinutes,
  runPerPieceFromStoredTotal,
} from "./operationTimePlan";

/** Per-card planned run minutes. Flag OFF keeps Math.max(1, qty×perUnit); flag ON uses (qty-1). */
function cardEstimatedRuntimeMinutes(
  cardQty: number,
  runPerPieceMinutes: number,
  _foRequired: boolean,
  isSubcontracted?: boolean,
  isProcess?: boolean
): number {
  return plannedEstimatedRuntimeMinutes({
    qty: cardQty,
    runPerPieceMinutes,
    isSubcontracted: Boolean(isSubcontracted),
    isProcess: Boolean(isProcess),
    legacyMinOne: true,
  });
}

function applyCardRuntimeMinutes(
  row: {
    estimatedRuntimeMinutes?: number | null;
    notes?: string | null;
    runRulePlanned?: boolean | null;
    machine?: { category?: string | null } | null;
  },
  cardQty: number,
  runPerPieceMinutes: number,
  isSubcontracted?: boolean
): void {
  const isProc = isProcessWorkcenter(row.machine);
  row.estimatedRuntimeMinutes = cardEstimatedRuntimeMinutes(
    cardQty,
    runPerPieceMinutes,
    false,
    isSubcontracted,
    isProc
  );
  if (isFoRunPieceRuleEnabled() && !isSubcontracted && !isProc) {
    row.runRulePlanned = true;
    row.notes = markNotesRunRulePlanned(row.notes);
  }
}

function perPieceFromRow(
  storedRuntime: number,
  qty: number,
  row: { notes?: string | null; runRulePlanned?: boolean | null },
  isSubcontracted?: boolean
): number {
  return runPerPieceFromStoredTotal(storedRuntime, qty, {
    isSubcontracted: Boolean(isSubcontracted),
    runRulePlanned: isRunRulePlanned(row),
  });
}

/** Grep backend logs: `[SwitchOp]` — set SWITCH_OP_DEBUG=0 to silence. */
function logSwitchOp(event: string, payload: Record<string, unknown> = {}): void {
  if (process.env.SWITCH_OP_DEBUG === "0") return;
  const jobNum =
    payload.parentJobNumber ??
    payload.productionJobNumber ??
    (payload.parentJobId != null ? `parent#${payload.parentJobId}` : undefined);
  const prefix = jobNum ? `[SwitchOp job ${jobNum}]` : "[SwitchOp]";
  console.log(`${prefix} ${event}`, payload);
}

function summarizeSwitchedCard(a: JobScheduleAssignment): Record<string, unknown> {
  const meta = parseAssignmentNotes(a.notes);
  return {
    assignmentId: a.id,
    opJobId: (a as any).job?.id ?? (a as any).job_id,
    productionPartId: a.productionPartId,
    partLabel: meta._switchedPartLabel || null,
    status: a.schedulingStatus,
    qty: getAssignedOperationQuantity(a),
    mergeable: isMergeableSwitchedPartCard(a),
    setupComplete: isSetupCompleteOnAssignment(a),
    hasOperationStart: Boolean(a.actualOperationStartTime),
  };
}

/** Machinist list dedup used to cancel pending switched rows — restore them for active parts. */
/**
 * Legacy repair: prepend each waiting production part's current assignment to machine backlog front.
 * Not called from scheduling listAll (manual reorder is authoritative). Use scripts/repair-switched-part-queue-legacy.ts.
 */
export async function healSwitchedPartQueuePositions(): Promise<number> {
  const partRepo = AppDataSource.getRepository(JobProductionPart);
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const waiting = await partRepo.find({
    where: { status: "waiting" as const },
    select: ["id", "currentAssignmentId"],
  });
  let healed = 0;
  for (const part of waiting) {
    const aid = part.currentAssignmentId;
    if (!aid) continue;
    const row = await aRepo.findOne({ where: { id: aid }, relations: ["machine"] });
    if (!row?.machine?.id) continue;
    if (String(row.schedulingStatus).toLowerCase() === "cancelled") continue;
    try {
      await TaskQueueService.prependAssignmentToMachineQueue(row.machine.id, row.id);
      healed += 1;
    } catch {
      /* ignore */
    }
  }
  return healed;
}

/**
 * Job 419-style duplicate: Part B + Part C on same OP, both never started setup.
 * Fold mergeable switched cards on each operation job (scheduling board load + after switch).
 */
export async function healMergeableSwitchedCardsAcrossShopFloor(): Promise<number> {
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const rows = await aRepo.find({ relations: ["job", "machine"] });
  const opJobIds = new Set<number>();

  for (const row of rows) {
    const opJobId = row.job?.id;
    if (!opJobId) continue;
    if (isMergeableSwitchedPartCard(row) || isRemainingTemplateCard(row)) {
      opJobIds.add(opJobId);
    }
  }

  let foldedQty = 0;
  for (const opJobId of opJobIds) {
    foldedQty += await consolidateRemainingIntoUntouchedSwitchedBatch(opJobId);
    const folded = await consolidateMergeableSwitchedCardsOnOp(opJobId);
    if (folded > 0) {
      logSwitchOp("heal_duplicate_switched_cards", { opJobId, foldedQty: folded });
    }
    foldedQty += folded;
  }
  if (foldedQty > 0) {
    logSwitchOp("heal_duplicate_switched_cards_done", { foldedQty });
  }

  const parentJobIds = new Set<number>();
  const partRepo = AppDataSource.getRepository(JobProductionPart);
  const waitingParts = await partRepo.find({ where: { status: "waiting" as const } });
  for (const p of waitingParts) {
    if (p.currentOperationJobId && opJobIds.has(p.currentOperationJobId)) {
      parentJobIds.add(p.parentJobId);
    }
  }
  for (const parentJobId of parentJobIds) {
    foldedQty += await reconcileSwitchedPartQuantitiesForProductionJob(parentJobId);
  }

  return foldedQty;
}

export async function healCancelledSwitchedPartAssignments(): Promise<number> {
  const partRepo = AppDataSource.getRepository(JobProductionPart);
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const waitingParts = await partRepo.find({
    where: { status: "waiting" as const },
    select: ["id", "currentAssignmentId"],
  });
  let healed = 0;
  for (const part of waitingParts) {
    const aid = part.currentAssignmentId;
    if (!aid) continue;
    const row = await aRepo.findOne({ where: { id: aid } });
    if (!row || String(row.schedulingStatus).toLowerCase() !== "cancelled") continue;
    row.schedulingStatus = "pending";
    await aRepo.save(row);
    healed += 1;
  }
  return healed;
}

/** Partial batch moved to next op — may run before prior op finishes on another machine. */
export function isSwitchedProductionPartAssignment(assignment: {
  productionPartId?: number | null;
  notes?: string | null;
}): boolean {
  if (assignment.productionPartId) return true;
  const meta = parseAssignmentNotes(assignment.notes);
  return Boolean(meta._switchedPart || meta._productionPartTag);
}

export function getSwitchedOutQty(notes: string | null | undefined): number {
  const meta = parseAssignmentNotes(notes);
  return Math.max(0, Number(meta._switchedOutQty ?? 0) || 0);
}

export function mergeAssignmentNotes(
  existing: string | null | undefined,
  patch: Record<string, unknown>
): string {
  const meta = parseAssignmentNotes(existing);
  return JSON.stringify({ ...meta, ...patch });
}

export async function getProductionParentJob(
  opJob: SalesOrderItemJob
): Promise<SalesOrderItemJob | null> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  if (opJob.job_type === "Production" && !opJob.parentJobId) return opJob;
  if (opJob.parentJobId) {
    return jobRepo.findOne({ where: { id: opJob.parentJobId } });
  }
  return null;
}

function partLabelForIndex(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  const cycle = Math.floor(index / 26);
  return cycle > 0 ? `Part ${letter}${cycle + 1}` : `Part ${letter}`;
}

/**
 * Switched batch on the next op that can still fold in more qty (setup once).
 * Broken-pending with zero Op2 break progress is mergeable — break resets setup,
 * so a later main-line switch should consolidate into that card (e.g. 5+5→10).
 * Cards that recorded break produced/scrap stay separate.
 */
export function isMergeableSwitchedPartCard(assignment: JobScheduleAssignment): boolean {
  if (!assignment.productionPartId) return false;
  const meta = parseAssignmentNotes(assignment.notes);
  if (!meta._switchedPart && !meta._productionPartTag) return false;
  const status = String(assignment.schedulingStatus || "").toLowerCase();
  if (["completed", "cancelled", "running"].includes(status)) return false;
  if (assignment.isSetupBroken) {
    const breakScrapped = Math.max(0, Number(meta._breakScrappedQty ?? 0) || 0);
    if (status !== "pending" || breakScrapped > 0) return false;
    if (assignment.actualOperationStartTime) return false;
    return true;
  }
  if (assignment.actualOperationStartTime) return false;
  // Once setup/labor has started on this op card, later switches must land on a new card.
  if (cardHasStartedSetupOrLaborOnThisOperation(assignment)) return false;
  return ["pending", "scheduled", "setup_pending", "setup_ready", "paused"].includes(status);
}

/** Pending switched rows on a new op are mergeable until setup/labor actually starts on that row. */
function switchedBatchSetupFinishedOnThisAssignment(assignment: JobScheduleAssignment): boolean {
  const status = String(assignment.schedulingStatus || "").toLowerCase();
  if (["pending", "scheduled", "setup_pending"].includes(status)) return false;
  if (assignment.actualOperationStartTime) return true;
  return isSetupCompleteOnAssignment(assignment);
}

function isRemainingTemplateCard(
  assignment: JobScheduleAssignment,
  allowWithSwitchedOut = false
): boolean {
  if (assignment.productionPartId != null) return false;
  const meta = parseAssignmentNotes(assignment.notes);
  if (!meta._remainingAfterPartialSwitch) return false;
  // Main-line backlog on an op (units not yet switched) is tagged after partial switches
  // but must stay separate from switched batches — do not fold into Part A/B cards.
  if (Number(meta._switchedOutQty ?? 0) > 0) return false;
  if (!allowWithSwitchedOut && Number(meta._switchedOutToPartQty ?? 0) > 0) return false;
  return true;
}

/** Units that left an operation via switch (order qty minus active main-line remainder on that op). */
export async function computeTotalSwitchedQtyFromOperation(opJobId: number): Promise<number> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const opJob = await jobRepo.findOne({ where: { id: opJobId } });
  if (!opJob) return 0;
  const ordered = Number(opJob.ordered_qty || 0);
  const rows = await aRepo.find({ where: { job: { id: opJobId } } });
  let mainRemaining = 0;
  let switchedLedger = 0;
  for (const row of rows) {
    if (row.productionPartId != null) continue;
    switchedLedger = Math.max(switchedLedger, getSwitchedOutQty(row.notes));
    const st = String(row.schedulingStatus || "").toLowerCase();
    if (st === "cancelled" && getAssignedOperationQuantity(row) <= 0) continue;
    if (st === "completed") continue;
    mainRemaining += getAssignedOperationQuantity(row);
  }
  const derived = Math.max(0, ordered - mainRemaining);
  // Break/switch writes _switchedOutQty on the source op — prefer that over derived remainder math.
  if (switchedLedger > 0) return switchedLedger;
  return derived;
}

async function restoreWrongfullyMergedMainLineBacklog(opJobId: number): Promise<number> {
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const opJob = await jobRepo.findOne({ where: { id: opJobId } });
  if (!opJob) return 0;

  const ordered = Number(opJob.ordered_qty || 0);
  const rows = await aRepo.find({ where: { job: { id: opJobId } }, relations: ["machine"] });

  let switchedQtyOnOp = 0;
  for (const row of rows) {
    if (!row.productionPartId) continue;
    const meta = parseAssignmentNotes(row.notes);
    if (!meta._switchedPart && !meta._productionPartTag) continue;
    const st = String(row.schedulingStatus || "").toLowerCase();
    if (st === "cancelled" || st === "completed") continue;
    switchedQtyOnOp += getAssignedOperationQuantity(row);
  }

  const mainExpected = Math.max(0, ordered - switchedQtyOnOp);
  if (mainExpected <= 0) return 0;

  const activeMainQty = rows
    .filter((r) => {
      if (r.productionPartId != null) return false;
      const st = String(r.schedulingStatus || "").toLowerCase();
      return st !== "cancelled" && st !== "completed";
    })
    .reduce((sum, r) => sum + getAssignedOperationQuantity(r), 0);

  if (activeMainQty >= mainExpected) return 0;

  const need = mainExpected - activeMainQty;
  const mergedAway = rows.filter((r) => {
    if (r.productionPartId != null) return false;
    const meta = parseAssignmentNotes(r.notes);
    return Boolean(meta._mergedIntoSwitchedPartAssignmentId);
  });

  const isSubcontracted = Boolean(opJob.is_fully_subcontracted);
  const perUnit =
    ordered > 0 && opJob.estimated_runtime_minutes
      ? runPerPieceFromStoredTotal(Number(opJob.estimated_runtime_minutes), ordered, {
          isSubcontracted,
          runRulePlanned: Boolean((opJob as any).runRulePlanned),
        })
      : 0;

  for (const row of mergedAway) {
    row.assignedQuantity = need;
    row.schedulingStatus = "pending";
    if (perUnit > 0) {
      applyCardRuntimeMinutes(row, need, perUnit, isSubcontracted);
    }
    const meta = parseAssignmentNotes(row.notes);
    delete meta._mergedIntoSwitchedPartAssignmentId;
    delete meta._mergedIntoProductionPartId;
    row.notes = mergeAssignmentNotes(JSON.stringify(meta), {
      _remainingAfterPartialSwitch: true,
      _switchedOutToPartQty: switchedQtyOnOp,
    });
    await aRepo.save(row);
    if (row.machine?.id) {
      try {
        await TaskQueueService.buildMachineQueue(row.machine.id);
      } catch {
        /* ignore */
      }
    }
    logSwitchOp("heal_restored_main_line_backlog", { opJobId, assignmentId: row.id, qty: need });
    return need;
  }

  return 0;
}

/**
 * Repair inflated switched cards (e.g. main backlog wrongly folded into Part A) using
 * upstream op main-line remainder: switched total = ordered − main remaining on from-op.
 */
export async function reconcileSwitchedPartQuantitiesForProductionJob(
  parentJobId: number
): Promise<number> {
  const partRepo = AppDataSource.getRepository(JobProductionPart);
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const parts = await partRepo.find({
    where: { parentJobId, status: "waiting" as const },
  });
  if (!parts.length) return 0;

  let fixes = 0;
  const touchedOpJobs = new Set<number>();

  for (const part of parts) {
    if (!part.fromOperationJobId) continue;
    const originCap = await computeTotalSwitchedQtyFromOperation(part.fromOperationJobId);
    const downstream =
      part.currentOperationJobId != null &&
      part.currentOperationJobId !== part.fromOperationJobId;

    const assignments = await aRepo.find({
      where: { productionPartId: part.id },
      relations: ["job"],
    });
    const activeRows = assignments.filter((row) => {
      const st = String(row.schedulingStatus || "").toLowerCase();
      return st !== "cancelled" && st !== "completed";
    });

    if (downstream) {
      // OP2+ batches (Part B on OP3, etc.): qty is per switch transaction on JobProductionPart.
      // Never apply OP1/OP2 "total switched off this op" — that sums every batch, not one part.
      const partQty = Math.max(0, Number(part.quantity || 0));
      for (const row of activeRows) {
        const cur = getAssignedOperationQuantity(row);
        if (cur > partQty && partQty > 0) {
          const runtime = Number(row.estimatedRuntimeMinutes ?? 0);
          const isSub = Boolean(row.job?.is_fully_subcontracted);
          const perUnit =
            cur > 0 && runtime > 0
              ? perPieceFromRow(runtime, cur, row, isSub)
              : 0;
          row.assignedQuantity = partQty;
          if (perUnit > 0) {
            applyCardRuntimeMinutes(row, partQty, perUnit, isSub);
          }
          await aRepo.save(row);
          fixes += 1;
          if (row.job?.id) touchedOpJobs.add(row.job.id);
          logSwitchOp("heal_reconciled_switched_qty_downstream", {
            parentJobId,
            partId: part.id,
            assignmentId: row.id,
            fromQty: cur,
            toQty: partQty,
          });
        } else if (cur > 0 && cur < partQty) {
          part.quantity = cur;
          await partRepo.save(part);
          fixes += 1;
        }
      }
      if (part.currentOperationJobId) touchedOpJobs.add(part.currentOperationJobId);
      continue;
    }

    const siblings = await partRepo.find({
      where: { parentJobId, fromOperationJobId: part.fromOperationJobId },
    });
    const activeSiblings = siblings.filter((p) => p.status !== "completed");
    const sumStored = activeSiblings.reduce((s, p) => s + Math.max(0, Number(p.quantity || 0)), 0);

    let expectedForPart = Math.max(0, Number(part.quantity || 0));
    if (activeSiblings.length === 1) {
      expectedForPart = originCap;
    } else if (sumStored > originCap && originCap >= 0 && sumStored > 0) {
      expectedForPart = Math.max(
        0,
        Math.round((Number(part.quantity || 0) / sumStored) * originCap)
      );
    }

    if (expectedForPart <= 0 && originCap <= 0) continue;

    for (const row of activeRows) {
      const cur = getAssignedOperationQuantity(row);
      if (cur === expectedForPart) continue;
      const runtime = Number(row.estimatedRuntimeMinutes ?? 0);
      const isSub = Boolean(row.job?.is_fully_subcontracted);
      const perUnit =
        cur > 0 && runtime > 0
          ? perPieceFromRow(runtime, cur, row, isSub)
          : 0;
      row.assignedQuantity = expectedForPart;
      if (perUnit > 0) {
        applyCardRuntimeMinutes(row, expectedForPart, perUnit, isSub);
      }
      await aRepo.save(row);
      fixes += 1;
      if (row.job?.id) touchedOpJobs.add(row.job.id);
      logSwitchOp("heal_reconciled_switched_qty", {
        parentJobId,
        partId: part.id,
        assignmentId: row.id,
        fromQty: cur,
        toQty: expectedForPart,
        originCap,
      });
    }

    if (Number(part.quantity || 0) !== expectedForPart) {
      part.quantity = expectedForPart;
      await partRepo.save(part);
      fixes += 1;
    }
    if (part.currentOperationJobId) touchedOpJobs.add(part.currentOperationJobId);
  }

  for (const opJobId of touchedOpJobs) {
    fixes += await restoreWrongfullyMergedMainLineBacklog(opJobId);
  }

  return fixes;
}

/** @internal Exported for regression tests on switch-merge rules. */
export function pickMergeableSwitchedTarget(
  candidates: JobScheduleAssignment[],
  opts: { sourcePartId?: number | null; preferMachineId?: number | null }
): JobScheduleAssignment | undefined {
  const sourcePartId =
    opts.sourcePartId != null && Number(opts.sourcePartId) > 0 ? Number(opts.sourcePartId) : null;
  if (sourcePartId == null) return undefined;

  const mergeable = candidates.filter(isMergeableSwitchedPartCard);
  if (!mergeable.length) return undefined;
  const samePart = mergeable.find((r) => Number(r.productionPartId) === sourcePartId);
  if (samePart) return samePart;
  const machineId = opts.preferMachineId != null ? Number(opts.preferMachineId) : null;
  if (machineId) {
    const sameMachine = mergeable.find((r) => r.machine?.id === machineId);
    if (sameMachine) return sameMachine;
  }
  return mergeable.sort((a, b) => a.id - b.id)[0];
}

/** Pick one switched batch on the next op to absorb more qty (same part id, else same machine). */
function resolveNextOpSwitchMergeTarget(
  candidates: JobScheduleAssignment[],
  opts: { sourcePartId?: number | null; preferMachineId?: number | null }
): JobScheduleAssignment | undefined {
  const fromPart = pickMergeableSwitchedTarget(candidates, opts);
  if (fromPart) return fromPart;
  return pickConsolidationTargetForRemainingTemplate(candidates, opts.preferMachineId ?? null);
}

/** Fold "Remaining" template qty into any untouched switched batch on the same next op. */
/** @internal Exported for merge regression tests. */
export function pickConsolidationTargetForRemainingTemplate(
  candidates: JobScheduleAssignment[],
  preferMachineId?: number | null
): JobScheduleAssignment | undefined {
  const mergeable = candidates.filter(isMergeableSwitchedPartCard);
  if (!mergeable.length) return undefined;
  const machineId = preferMachineId != null ? Number(preferMachineId) : null;
  if (machineId) {
    const sameMachine = mergeable.find((r) => r.machine?.id === machineId);
    if (sameMachine) return sameMachine;
  }
  return mergeable.sort((a, b) => a.id - b.id)[0];
}

/** Match machinist portal progress: baseline + units from live labor timer (not notes-only). */
async function resolveProducedQtyForSwitch(assignment: JobScheduleAssignment): Promise<{
  producedLive: number;
  switchable: number;
}> {
  const meta = parseAssignmentNotes(assignment.notes);
  let runtimeSec = Number(meta._runtimeActualSeconds ?? 0) || 0;
  let estimatedRuntimeMinutes = Number(assignment.estimatedRuntimeMinutes ?? 0);
  try {
    const timerInfo = await TaskTimerService.getTaskTimerInfo(assignment.id);
    runtimeSec = Math.max(runtimeSec, Number(timerInfo.runtime_elapsed_seconds ?? 0) || 0);
    const timerPlanSec = Number(timerInfo.runtime_total_seconds ?? 0);
    if (estimatedRuntimeMinutes <= 0 && timerPlanSec > 0) {
      estimatedRuntimeMinutes = timerPlanSec / 60;
    }
  } catch {
    /* timer optional */
  }
  const switchBaseline = getBaselineProducedQtyForPartSwitch(assignment);
  const producedLive = estimateProducedFromRuntimeElapsed(
    {
      assignedQuantity: assignment.assignedQuantity,
      estimatedRuntimeMinutes,
      job: assignment.job,
      notes: assignment.notes,
      productionPartId: assignment.productionPartId,
      firstOffRequired: assignment.firstOffRequired,
      firstOffStatus: assignment.firstOffStatus,
      schedulingStatus: assignment.schedulingStatus,
      actualOperationStartTime: assignment.actualOperationStartTime,
    },
    runtimeSec,
    { baseline: switchBaseline }
  );
  const assigned = getAssignedOperationQuantity(assignment);
  const producedOnCard = Math.floor(producedLive);
  // Produced-on-card already excludes units moved on an earlier switch
  // (assigned qty was reduced and the baseline drops _switchedOutQty).
  // Subtracting that history again hides units made on the remaining quantity.
  const switchable = switchableUnitsOnCard(assigned, producedOnCard);
  return { producedLive, switchable };
}

/** Partial switch from a switched batch, or switch while setup/labor already started → new next-op card. */
export function shouldCreateSeparateNextOpBatchForSwitch(
  assignment: JobScheduleAssignment,
  moveQty: number,
  assignedBefore: number
): boolean {
  if (!assignment.productionPartId) return false;
  if (moveQty < assignedBefore) return true;
  return cardHasStartedSetupOrLaborOnThisOperation(assignment);
}

/** Units on this card that can move. A finished card must be completed, not switched. */
export function switchableUnitsOnCard(assigned: number, producedOnCard: number): number {
  const onCard = Math.max(0, Math.floor(producedOnCard) || 0);
  const total = Math.max(0, Math.floor(assigned) || 0);
  if (total > 0 && onCard >= total) return 0;
  return onCard;
}

/**
 * Gross finished qty stored in `_breakProducedQty` after a switch.
 * The card baseline subtracts `_switchedOutQty`, so this must include both
 * the units that leave and the units that stay. `producedOnCard` already
 * excludes units moved on an earlier switch.
 */
export function breakProducedQtyAfterSwitch(
  producedOnCard: number,
  alreadySwitchedOut: number
): number {
  const onCard = Math.max(0, Math.floor(producedOnCard) || 0);
  const prior = Math.max(0, Math.floor(alreadySwitchedOut) || 0);
  return onCard + prior;
}

export async function getSwitchToNextOperationContext(assignmentId: number): Promise<{
  ok: boolean;
  error?: string;
  produced_qty?: number;
  assigned_quantity?: number;
  switchable_qty?: number;
  next_operation_name?: string | null;
  next_operation_sequence?: number | null;
  has_next_operation?: boolean;
  next_is_subcontracted?: boolean;
  next_has_machine?: boolean;
  next_error?: string | null;
}> {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const assignment = await repo.findOne({
    where: { id: assignmentId },
    relations: ["job", "job.item"],
  });
  if (!assignment?.job) return { ok: false, error: "Assignment not found" };

  const assigned = getAssignedOperationQuantity(assignment);
  const { producedLive, switchable } = await resolveProducedQtyForSwitch(assignment);

  const next = await resolveNextMachinistOperation(assignment);

  let nextError: string | null = null;
  if (!next?.job_id) {
    nextError = "There is no next operation for this job.";
  } else if (next.is_subcontracted) {
    nextError = "Next operation is subcontracted.";
  } else if (!next.machine_id) {
    nextError = "Next operation is not assigned to a machine yet.";
  }

  return {
    ok: true,
    produced_qty: Math.floor(producedLive),
    assigned_quantity: assigned,
    switchable_qty: switchable,
    next_operation_name: next?.operation_name ?? null,
    next_operation_sequence: next?.operation_sequence ?? null,
    has_next_operation: Boolean(next?.job_id),
    next_is_subcontracted: Boolean(next?.is_subcontracted),
    next_has_machine: Boolean(next?.machine_id),
    next_error: nextError,
  };
}

export async function switchProducedUnitsToNextOperation(
  assignmentId: number,
  quantity: number,
  userId?: number | null
): Promise<{
  ok: boolean;
  error?: string;
  code?: string;
  moved_qty?: number;
  remaining_on_operation?: number;
  part_label?: string;
  merged?: boolean;
  next_assignment_id?: number;
  next_operation_name?: string | null;
}> {
  const qty = Math.trunc(Number(quantity));
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, code: "INVALID_QTY", error: "Enter a valid quantity to move." };
  }

  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const partRepo = AppDataSource.getRepository(JobProductionPart);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

  const assignment = await assignmentRepo.findOne({
    where: { id: assignmentId },
    relations: ["job", "job.item", "machine"],
  });
  if (!assignment?.job) return { ok: false, error: "Assignment not found" };

  const next = await resolveNextMachinistOperation(assignment);
  if (!next?.job_id) {
    return { ok: false, code: "NO_NEXT_OP", error: "There is no next operation for this job." };
  }

  const assigned = getAssignedOperationQuantity(assignment);
  const { producedLive, switchable } = await resolveProducedQtyForSwitch(assignment);
  if (assigned > 0 && Math.floor(producedLive) >= assigned) {
    return {
      ok: false,
      code: "ALL_QTY_PRODUCED",
      error:
        "All quantity on this operation is already produced. Complete this operation instead of switching.",
    };
  }
  if (Math.floor(producedLive) <= 0 || switchable <= 0) {
    return {
      ok: false,
      code: "NO_PRODUCED_UNITS_TO_SWITCH",
      error: "Cannot switch units: 0 units have been produced on this operation yet.",
    };
  }
  if (qty > switchable) {
    return {
      ok: false,
      code: "EXCEEDS_PRODUCED",
      error: `Only ${switchable} unit(s) produced on this operation are ready to switch.`,
    };
  }

  const parentJob = await getProductionParentJob(assignment.job);
  if (!parentJob) {
    return { ok: false, error: "Production job not found for this operation." };
  }

  logSwitchOp("switch_start", {
    parentJobId: parentJob.id,
    parentJobNumber: parentJob.job_number,
    sourceAssignmentId: assignmentId,
    sourceOpJobId: assignment.job.id,
    sourcePartId: assignment.productionPartId,
    moveQty: qty,
    switchable,
    producedLive: Math.floor(producedLive),
    assignedOnSource: assigned,
    nextOpJobId: next.job_id,
    nextOpName: next.operation_name,
  });

  const nextOpJob = await jobRepo.findOne({ where: { id: next.job_id } });
  if (!nextOpJob) return { ok: false, error: "Next operation job not found." };

  const templateAssignment = next.assignment_id
    ? await assignmentRepo.findOne({
        where: { id: next.assignment_id },
        relations: ["machine"],
      })
    : await assignmentRepo.findOne({
        where: { job: { id: nextOpJob.id } },
        relations: ["machine"],
        order: { id: "ASC" },
      });

  if (!templateAssignment?.machine) {
    return {
      ok: false,
      code: "NEXT_NOT_SCHEDULED",
      error: next.is_subcontracted
        ? "Next operation is subcontracted. Switch OP is only supported between machine operations."
        : "Next operation is not scheduled on a machine yet. Please ask planner to assign a machine to the next operation first.",
    };
  }

  const existingPartCount = await partRepo.count({ where: { parentJobId: parentJob.id } });
  const partLabel = partLabelForIndex(existingPartCount);

  let merged = false;
  let nextAssignmentId: number | undefined;
  let partId: number | undefined;
  let createdSeparateNextOpBatch = false;

  await AppDataSource.manager.transaction(async (manager) => {
    const aRepo = manager.getRepository(JobScheduleAssignment);
    const pRepo = manager.getRepository(JobProductionPart);
    const freshSource = await aRepo.findOne({
      where: { id: assignmentId },
      relations: ["job", "machine"],
    });
    if (!freshSource) throw new Error("Assignment not found");

    const assignedBefore = getAssignedOperationQuantity(freshSource);
    const remaining = Math.max(0, assignedBefore - qty);
    if (remaining < 0) throw new Error("Invalid remaining quantity");

    // Keep per-unit runtime stable for units left on this op (e.g. 1 min/unit after switching 2 of 5).
    const sourceRuntimeBefore = Number(freshSource.estimatedRuntimeMinutes ?? 0);
    const sourceIsSub = Boolean(freshSource.job?.is_fully_subcontracted);
    const sourcePerUnit =
      assignedBefore > 0 && sourceRuntimeBefore > 0
        ? perPieceFromRow(sourceRuntimeBefore, assignedBefore, freshSource, sourceIsSub)
        : 0;

    const switchedOut = getSwitchedOutQty(freshSource.notes);
    const now = new Date();
    const priorMeta = parseAssignmentNotes(freshSource.notes);
    const statusBeforeSwitch = String(freshSource.schedulingStatus || "").toLowerCase();
    const wasBrokenWaitingInQueue =
      Boolean(freshSource.isSetupBroken) ||
      (statusBeforeSwitch === "pending" && Boolean(priorMeta._brokenAt));
    const onCardFinished = Math.min(
      assignedBefore,
      Math.max(0, getBaselineProducedQty(freshSource))
    );
    const onCardAfter = Math.max(0, onCardFinished - qty);
    const nextSwitchedOut = switchedOut + qty;
    const breakProducedQty =
      freshSource.productionPartId != null
        ? Math.max(0, onCardAfter)
        : breakProducedQtyAfterSwitch(onCardAfter, nextSwitchedOut);
    const bookedRuntimeSec = Math.max(0, Number(priorMeta._runtimeActualSeconds ?? 0) || 0);
    const existingHistoricSetup = Math.max(0, Number(priorMeta._historicSetupSeconds ?? 0) || 0);
    const existingHistoricLabor = Math.max(0, Number(priorMeta._historicLaborSeconds ?? 0) || 0);

    // Close the open setup/labor segment like a break so PRIOR keeps machine time after switch.
    let nextNotes = finalizeSessionsOnBreak(freshSource.notes, now);
    const sessionSetup = sumCompletedSessionSeconds(nextNotes, "setup");
    const sessionLabor = sumCompletedSessionSeconds(nextNotes, "labor");

    const wasInLaborOrSetupComplete =
      !wasBrokenWaitingInQueue &&
      (Boolean((freshSource as any).setupCompleted) ||
        Boolean(freshSource.actualOperationStartTime) ||
        existingHistoricSetup > 0 ||
        sessionSetup > 0);

    const setupCompletedAt =
      !wasBrokenWaitingInQueue &&
      (priorMeta._setupCompletedAt ||
        (wasInLaborOrSetupComplete ? now.toISOString() : null));

    nextNotes = mergeAssignmentNotes(nextNotes, {
      _switchedOutQty: nextSwitchedOut,
      ...(remaining > 0 ? { _remainingAfterPartialSwitch: true } : {}),
      _breakProducedQty: breakProducedQty,
      _runtimeActualSeconds: 0,
      _historicSetupSeconds: Math.max(existingHistoricSetup, sessionSetup),
      _historicLaborSeconds: Math.max(existingHistoricLabor, sessionLabor, bookedRuntimeSec),
      _segmentSwitchedAt: now.toISOString(),
      _lastSwitchByUserId: userId ?? null,
      ...(setupCompletedAt ? { _setupCompletedAt: setupCompletedAt } : {}),
    });

    if (wasBrokenWaitingInQueue) {
      const cleaned = parseAssignmentNotes(nextNotes);
      delete cleaned._setupCompletedAt;
      delete cleaned._setupCompleted;
      delete cleaned._setupCompletedByUserId;
      nextNotes = JSON.stringify(cleaned);
    }

    freshSource.notes = nextNotes;
    freshSource.actualOperationStartTime = null;

    // Units that left this op were produced here. Record them so a later
    // completion of the remainder is not one short after switched-out is subtracted.
    if (freshSource.job && qty > 0) {
      const ordered = Number(freshSource.job.ordered_qty || 0);
      const current = Number(freshSource.job.produced_qty || 0);
      const priorBreakGross = Math.max(0, Number(priorMeta._breakProducedQty ?? 0) || 0);
      // Break already credited produced units on the op job — do not add again when switching them.
      const next =
        priorBreakGross > 0
          ? Math.max(current, priorBreakGross)
          : current + qty;
      freshSource.job.produced_qty = ordered > 0 ? Math.min(ordered, next) : next;
      await manager.save(freshSource.job);
    }

    if (remaining > 0) {
      freshSource.assignedQuantity = remaining;
      if (sourcePerUnit > 0) {
        applyCardRuntimeMinutes(freshSource, remaining, sourcePerUnit, sourceIsSub);
      }
      // Broken-for-queue jobs must stay pending (tier 2) — paused/setup_ready jumps ahead and can auto-start.
      if (wasBrokenWaitingInQueue) {
        freshSource.schedulingStatus = "pending";
        freshSource.isSetupBroken = true;
      } else {
        freshSource.isSetupBroken = false;
        freshSource.schedulingStatus = wasInLaborOrSetupComplete ? "paused" : "setup_ready";
      }
    } else {
      // All remaining quantity moved. Only mark completed if labor was actually performed on all assigned units.
      const hasActualLabor = bookedRuntimeSec > 0 || sessionLabor > 0 || existingHistoricLabor > 0;
      if (hasActualLabor && Math.floor(producedLive) >= assignedBefore) {
        freshSource.assignedQuantity = Math.max(1, qty);
        freshSource.schedulingStatus = "completed";
        freshSource.actualEndTime = freshSource.actualEndTime || now;
        freshSource.completedAt = freshSource.completedAt || now;
        if (sourcePerUnit > 0) {
          applyCardRuntimeMinutes(freshSource, qty, sourcePerUnit, sourceIsSub);
        }
      } else {
        // Units were transferred out rather than completed here
        freshSource.assignedQuantity = 0;
        freshSource.schedulingStatus = "cancelled";
        freshSource.notes = mergeAssignmentNotes(freshSource.notes, {
          _transferredAllUnitsToNextOp: true,
        });
      }
    }
    await aRepo.save(freshSource);

    if (freshSource.productionPartId && remaining > 0) {
      const srcPart = await pRepo.findOne({ where: { id: freshSource.productionPartId } });
      if (srcPart) {
        srcPart.quantity = remaining;
        await pRepo.save(srcPart);
      }
    }

    const mergeCandidates = await aRepo.find({
      where: { job: { id: nextOpJob.id } },
      relations: ["machine"],
    });
    const sourcePartId =
      freshSource.productionPartId != null && Number(freshSource.productionPartId) > 0
        ? Number(freshSource.productionPartId)
        : null;
    // Continue this switched batch only. Do not fold it into the remainder
    // still sitting on an earlier machine, or into a different part.
    // Only fold into an existing next-op switched card when continuing the same
    // production part. Fresh switches from the main/remainder card always get
    // their own batch so unrelated quantities are not merged before setup.
    const preferMachineId = freshSource.machine?.id ?? templateAssignment.machine?.id ?? null;
    const forceSeparateNextOpBatch = shouldCreateSeparateNextOpBatchForSwitch(
      freshSource,
      qty,
      assignedBefore
    );
    const mergeTarget = forceSeparateNextOpBatch
      ? undefined
      : resolveNextOpSwitchMergeTarget(mergeCandidates, {
          sourcePartId,
          preferMachineId,
        });

    logSwitchOp("switch_merge_decision", {
      parentJobId: parentJob.id,
      parentJobNumber: parentJob.job_number,
      nextOpJobId: nextOpJob.id,
      sourcePartId,
      mergedIntoExisting: Boolean(mergeTarget),
      mergeTargetAssignmentId: mergeTarget?.id ?? null,
      mergeTargetPartId: mergeTarget?.productionPartId ?? null,
      forceSeparateNextOpBatch,
      reasonNoMerge:
        mergeTarget
          ? null
          : forceSeparateNextOpBatch
            ? "partial_or_active_source_requires_new_next_op_card"
            : sourcePartId == null
              ? "no_mergeable_switched_batch_on_next_op_same_machine"
              : "no_mergeable_card_with_same_production_part_id",
      candidatesOnNextOp: mergeCandidates
        .filter((c) => c.productionPartId != null)
        .map(summarizeSwitchedCard),
    });

    const nextFoRequired = Boolean(
      nextOpJob.first_off_required ?? templateAssignment.firstOffRequired
    );
    const nextIsSub = Boolean(nextOpJob.is_fully_subcontracted);
    const nextOrdered = Number(nextOpJob.ordered_qty || 0);
    const runtimePerUnit =
      nextOrdered > 0 && nextOpJob.estimated_runtime_minutes
        ? runPerPieceFromStoredTotal(Number(nextOpJob.estimated_runtime_minutes), nextOrdered, { isSubcontracted: Boolean(nextIsSub), runRulePlanned: Boolean((nextOpJob as any).runRulePlanned) })
        : templateAssignment.estimatedRuntimeMinutes &&
            Number(templateAssignment.assignedQuantity ?? 0) > 0
          ? perPieceFromRow(
              Number(templateAssignment.estimatedRuntimeMinutes),
              Number(templateAssignment.assignedQuantity),
              templateAssignment,
              nextIsSub
            )
          : 0;
    const nextIsProc = isProcessWorkcenter(templateAssignment.machine);
    const runtimeForQty =
      runtimePerUnit > 0
        ? cardEstimatedRuntimeMinutes(qty, runtimePerUnit, nextFoRequired, nextIsSub, nextIsProc)
        : null;

    if (mergeTarget && mergeTarget.productionPartId) {
      merged = true;
      const part = await pRepo.findOne({ where: { id: mergeTarget.productionPartId } });
      if (part) {
        part.quantity += qty;
        part.currentAssignmentId = mergeTarget.id;
        await pRepo.save(part);
      }
      mergeTarget.assignedQuantity = (mergeTarget.assignedQuantity || 0) + qty;
      if (runtimePerUnit > 0) {
        // Recompute full card from new qty (FO rule is not additive).
        applyCardRuntimeMinutes(mergeTarget, Number(mergeTarget.assignedQuantity || 0), runtimePerUnit, nextIsSub);
      }
      mergeTarget.notes = mergeAssignmentNotes(mergeTarget.notes, {
        _switchedPart: true,
        _switchedPartLabel: part?.partLabel ?? partLabel,
      });
      await aRepo.save(mergeTarget);
      nextAssignmentId = mergeTarget.id;
      partId = mergeTarget.productionPartId;
    } else {
      const responsibleUserId = await resolveResponsibleUserIdForMachine(
        templateAssignment.machine.id
      );
      let part = sourcePartId
        ? await pRepo.findOne({ where: { id: sourcePartId } })
        : null;
      let label = part?.partLabel || partLabel;
      if (forceSeparateNextOpBatch && sourcePartId) {
        if (part) {
          part.quantity = remaining;
          await pRepo.save(part);
        }
        const partCount = await pRepo.count({ where: { parentJobId: parentJob.id } });
        label = partLabelForIndex(partCount);
        part = null;
        createdSeparateNextOpBatch = true;
      } else if (part && qty < part.quantity) {
        // Only some of this batch moves on. Leave the rest on the current part.
        part.quantity -= qty;
        await pRepo.save(part);
        part = null;
        label = partLabel;
        createdSeparateNextOpBatch = true;
      }
      if (!part) {
        part = pRepo.create({
          parentJobId: parentJob.id,
          partLabel: label,
          quantity: qty,
          fromOperationJobId: assignment.job.id,
          currentOperationJobId: nextOpJob.id,
          status: "waiting",
          currentAssignmentId: null,
        });
        await pRepo.save(part);
      } else {
        part.quantity = qty;
        part.currentOperationJobId = nextOpJob.id;
        part.status = "waiting";
        await pRepo.save(part);
      }
      partId = part.id;

      const switchNotesBase = JSON.stringify({
        _switchedPart: true,
        _switchedPartLabel: label,
        _productionPartTag: "SWITCHED PART",
        Operation: `Switched batch · ${label}`,
      });
      const nextIsProc = isProcessWorkcenter(templateAssignment.machine);
      const markNextRule =
        isFoRunPieceRuleEnabled() && !nextIsSub && !nextIsProc && runtimePerUnit > 0;
      const newAssignment = aRepo.create({
        job: nextOpJob,
        machine: templateAssignment.machine,
        assignedQuantity: qty,
        setupTimeMinutes: templateAssignment.setupTimeMinutes ?? nextOpJob.estimated_setup_time_minutes,
        estimatedRuntimeMinutes: runtimeForQty ?? templateAssignment.estimatedRuntimeMinutes,
        firstOffRequired: templateAssignment.firstOffRequired,
        firstOffDurationMinutes: templateAssignment.firstOffDurationMinutes,
        firstOffCost: templateAssignment.firstOffCost,
        firstOffStatus: templateAssignment.firstOffRequired ? "pending" : "not_required",
        schedulingStatus: "pending",
        sequenceOrder: templateAssignment.sequenceOrder,
        assignedBy: userId ?? null,
        responsibleUserId,
        productionPartId: part.id,
        runRulePlanned: markNextRule ? true : null,
        notes: markNextRule ? markNotesRunRulePlanned(switchNotesBase) : switchNotesBase,
      });
      await aRepo.save(newAssignment);
      part.currentAssignmentId = newAssignment.id;
      await pRepo.save(part);
      nextAssignmentId = newAssignment.id;
    }

    // Reduce the main/template next-op card so remaining qty is not double-counted with the switched batch.
    const nextOpRows = await aRepo.find({
      where: { job: { id: nextOpJob.id } },
      relations: ["machine"],
    });
    for (const row of nextOpRows) {
      if (row.id === nextAssignmentId) continue;
      if (row.productionPartId != null) continue;
      const st = String(row.schedulingStatus || "").toLowerCase();
      if (["completed", "cancelled"].includes(st)) continue;
      // Do not touch an already-running main OP — only pending/scheduled template backlog.
      if (row.actualOperationStartTime || ["running", "paused"].includes(st)) continue;

      const mainAssigned = getAssignedOperationQuantity(row);
      const mainRuntime = Number(row.estimatedRuntimeMinutes ?? 0);
      const mainPerUnit =
        mainAssigned > 0 && mainRuntime > 0
          ? perPieceFromRow(mainRuntime, mainAssigned, row, nextIsSub)
          : runtimePerUnit;
      const mainRemaining = Math.max(0, mainAssigned - qty);
      if (mainRemaining <= 0) {
        row.schedulingStatus = "cancelled";
        row.assignedQuantity = 0;
        row.notes = mergeAssignmentNotes(row.notes, {
          _cancelledByPartialSwitch: true,
          _switchedOutToPartQty: qty,
        });
      } else {
        row.assignedQuantity = mainRemaining;
        if (mainPerUnit > 0) {
          applyCardRuntimeMinutes(row, mainRemaining, mainPerUnit, nextIsSub);
        }
        row.notes = mergeAssignmentNotes(row.notes, {
          _remainingAfterPartialSwitch: true,
          _switchedOutToPartQty: (Number(parseAssignmentNotes(row.notes)._switchedOutToPartQty) || 0) + qty,
        });
      }
      await aRepo.save(row);
    }

    if (parentJob.status === "Completed" && remaining > 0) {
      parentJob.status = "Active";
      await manager.save(parentJob);
    } else if (parentJob.produced_qty > 0 && parentJob.produced_qty < parentJob.ordered_qty) {
      parentJob.status = "Partially Completed";
      await manager.save(parentJob);
    }
  });

  const refreshed = await assignmentRepo.findOne({ where: { id: assignmentId } });
  const remainingOnOp = refreshed
    ? String(refreshed.schedulingStatus || "").toLowerCase() === "completed"
      ? 0
      : getAssignedOperationQuantity(refreshed)
    : 0;

  if (templateAssignment.machine?.id) {
    try {
      await TaskQueueService.buildMachineQueue(templateAssignment.machine.id);
    } catch (err) {
      console.warn("[productionPartSwitch] queue rebuild after switch failed:", err);
    }
  }

  const refreshedSource = await assignmentRepo.findOne({
    where: { id: assignmentId },
    relations: ["job"],
  });
  if (refreshedSource) {
    try {
      await maybeConsolidateNextOpAfterPriorOpFinished(refreshedSource);
    } catch (consolidateErr) {
      console.warn("[productionPartSwitch] consolidate after switch failed:", consolidateErr);
    }
  }

  try {
    const folded =
      createdSeparateNextOpBatch
        ? 0
        : await consolidateMergeableSwitchedCardsOnOp(nextOpJob.id);
    if (folded > 0) {
      logSwitchOp("switch_folded_duplicate_next_op_cards", {
        parentJobNumber: parentJob.job_number,
        nextOpJobId: nextOpJob.id,
        foldedQty: folded,
        note: "Part B + Part C style batches merged — setup runs once",
      });
    }
  } catch (foldErr) {
    console.warn("[SwitchOp] consolidate mergeable on next op after switch failed:", foldErr);
  }

  logSwitchOp("switch_done", {
    parentJobNumber: parentJob.job_number,
    moved_qty: qty,
    merged,
    nextAssignmentId,
    remaining_on_operation: remainingOnOp,
    part_label: merged ? undefined : partLabel,
  });

  return {
    ok: true,
    moved_qty: qty,
    remaining_on_operation: remainingOnOp,
    part_label: merged ? undefined : partLabel,
    merged,
    next_assignment_id: nextAssignmentId,
    next_operation_name: next.operation_name,
  };
}

/**
 * After every assignment on a prior operation is finished, fold the next op's
 * "Remaining" template card into an untouched switched batch so setup runs once.
 */
async function isPriorOperationFinished(nextOpJobId: number): Promise<boolean> {
  try {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const nextOpJob = await jobRepo.findOne({ where: { id: nextOpJobId }, relations: ["item"] });
    if (!nextOpJob) return false;
    const { opJobs } = await resolveSiblingOperationJobs(nextOpJob);
    if (!opJobs || opJobs.length < 2) return false;

    const opSeq = (j: SalesOrderItemJob) => {
      const m = j.job_notes?.match(/Sequence:\s*(\d+)/);
      return m ? parseInt(m[1], 10) : j.id;
    };
    const sorted = [...opJobs].sort((a, b) => opSeq(a) - opSeq(b));
    const currentIdx = sorted.findIndex((j) => j.id === nextOpJobId);
    if (currentIdx <= 0) return false;

    const priorOpJob = sorted[currentIdx - 1];
    let openCount = 0;
    if (typeof aRepo.createQueryBuilder === "function") {
      openCount = await aRepo
        .createQueryBuilder("a")
        .where("a.job_id = :jobId", { jobId: priorOpJob.id })
        .andWhere("LOWER(a.scheduling_status) NOT IN ('completed', 'cancelled')")
        .getCount();
    } else {
      const rows = await aRepo.find({ where: { job: { id: priorOpJob.id } } as any });
      openCount = rows.filter(
        (a) => !["completed", "cancelled"].includes(String(a.schedulingStatus || "").toLowerCase())
      ).length;
    }

    return openCount === 0;
  } catch {
    return false;
  }
}

/**
 * After every assignment on a prior operation is finished, fold the next op's
 * "Remaining" template card into an untouched switched batch so setup runs once.
 */
export async function consolidateRemainingIntoUntouchedSwitchedBatch(
  nextOpJobId: number,
  options?: { forcePriorOpFinished?: boolean }
): Promise<number> {
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const pRepo = AppDataSource.getRepository(JobProductionPart);
  const rows = await aRepo.find({
    where: { job: { id: nextOpJobId } },
    relations: ["machine", "job"],
  });

  const allowWithSwitchedOut =
    options?.forcePriorOpFinished ?? (await isPriorOperationFinished(nextOpJobId));

  let moved = 0;
  const remainingCards = rows.filter((r) => {
    if (!isRemainingTemplateCard(r, allowWithSwitchedOut)) return false;
    const st = String(r.schedulingStatus || "").toLowerCase();
    if (["completed", "cancelled"].includes(st)) return false;
    if (r.actualOperationStartTime) return false;
    if (switchedBatchSetupFinishedOnThisAssignment(r)) return false;
    return getAssignedOperationQuantity(r) > 0;
  });

  for (const rem of remainingCards) {
    const remQty = getAssignedOperationQuantity(rem);
    const target = pickConsolidationTargetForRemainingTemplate(rows, rem.machine?.id ?? null);
    if (!target?.productionPartId) continue;

    const part = await pRepo.findOne({ where: { id: target.productionPartId } });
    if (!part) continue;

    const targetAssigned = getAssignedOperationQuantity(target);
    const targetRuntime = Number(target.estimatedRuntimeMinutes ?? 0);
    const targetSub = Boolean(target.job?.is_fully_subcontracted);
    const perUnit =
      targetAssigned > 0 && targetRuntime > 0
        ? perPieceFromRow(targetRuntime, targetAssigned, target, targetSub)
        : 0;

    const newTargetAssigned = targetAssigned + remQty;
    target.assignedQuantity = newTargetAssigned;
    if (perUnit > 0) {
      applyCardRuntimeMinutes(target, newTargetAssigned, perUnit, targetSub);
    }
    part.quantity = Math.max(part.quantity || 0, 0) + remQty;

    const ordered = Number(target.job?.ordered_qty || rem.job?.ordered_qty || 0);
    // If target now holds all ordered quantity on this operation, dissolve the "Part A" split back to main OP
    if (ordered > 0 && newTargetAssigned >= ordered) {
      target.productionPartId = null;
      const targetMeta = parseAssignmentNotes(target.notes);
      delete targetMeta._switchedPart;
      delete targetMeta._switchedPartLabel;
      delete targetMeta._productionPartTag;
      if (typeof targetMeta.Operation === "string" && targetMeta.Operation.startsWith("Switched batch ·")) {
        const opNameMatch = target.job?.job_notes?.match(/Operation:\s*(.+?)\s*\(/);
        targetMeta.Operation = opNameMatch ? opNameMatch[1].trim() : "Operation";
      }
      target.notes = JSON.stringify(targetMeta);
      part.status = "completed";
      await pRepo.save(part);
    } else {
      await pRepo.save(part);
    }
    await aRepo.save(target);

    rem.assignedQuantity = 0;
    rem.schedulingStatus = "cancelled";
    rem.notes = mergeAssignmentNotes(rem.notes, {
      _mergedIntoSwitchedPartAssignmentId: target.id,
      _mergedIntoProductionPartId: target.productionPartId ?? undefined,
    });
    await aRepo.save(rem);
    moved += remQty;
  }

  return moved;
}

/**
 * Multiple switched batches landed on the next op before any setup ran.
 * Fold them into one card so setup runs once.
 */
export async function consolidateMergeableSwitchedCardsOnOp(nextOpJobId: number): Promise<number> {
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const pRepo = AppDataSource.getRepository(JobProductionPart);
  const rows = await aRepo.find({
    where: { job: { id: nextOpJobId } },
    relations: ["machine"],
  });

  const mergeable = rows.filter(isMergeableSwitchedPartCard);
  if (mergeable.length < 2) {
    if (mergeable.length === 1) {
      logSwitchOp("consolidate_switched_skip", {
        opJobId: nextOpJobId,
        reason: "only_one_mergeable_switched_card",
        card: summarizeSwitchedCard(mergeable[0]),
      });
    }
    return 0;
  }

  const byMachine = new Map<number, JobScheduleAssignment[]>();
  for (const row of mergeable) {
    const machineId = row.machine?.id ?? 0;
    const list = byMachine.get(machineId) || [];
    list.push(row);
    byMachine.set(machineId, list);
  }

  let totalMerged = 0;
  for (const [machineId, group] of byMachine) {
    if (group.length < 2) continue;

    logSwitchOp("consolidate_switched_start", {
      opJobId: nextOpJobId,
      machineId,
      cardCount: group.length,
      cards: group.map(summarizeSwitchedCard),
    });

    const ordered = group.sort((a, b) => a.id - b.id);
    const primary = ordered[0];
    if (!primary.productionPartId) continue;
    const primaryPart = await pRepo.findOne({ where: { id: primary.productionPartId } });
    if (!primaryPart) continue;

    let mergedQty = 0;
    let primaryAssigned = getAssignedOperationQuantity(primary);
    const primaryRuntime = Number(primary.estimatedRuntimeMinutes ?? 0);
    const primarySub = Boolean(primary.job?.is_fully_subcontracted);
    const perUnit =
      primaryAssigned > 0 && primaryRuntime > 0
        ? perPieceFromRow(primaryRuntime, primaryAssigned, primary, primarySub)
        : 0;

    for (const other of ordered.slice(1)) {
      const otherQty = getAssignedOperationQuantity(other);
      if (otherQty <= 0) continue;
      mergedQty += otherQty;
      primaryAssigned += otherQty;
      primary.assignedQuantity = primaryAssigned;
      if (perUnit > 0) {
        applyCardRuntimeMinutes(primary, primaryAssigned, perUnit, primarySub);
      }

      if (other.productionPartId && other.productionPartId !== primary.productionPartId) {
        const otherPart = await pRepo.findOne({ where: { id: other.productionPartId } });
        if (otherPart) {
          primaryPart.quantity =
            Math.max(primaryPart.quantity || 0, 0) + Math.max(otherPart.quantity || 0, otherQty);
          otherPart.status = "completed";
          await pRepo.save(otherPart);
        }
      } else {
        primaryPart.quantity = Math.max(primaryPart.quantity || 0, 0) + otherQty;
      }

      other.assignedQuantity = 0;
      other.schedulingStatus = "cancelled";
      other.notes = mergeAssignmentNotes(other.notes, {
        _mergedIntoSwitchedPartAssignmentId: primary.id,
        _mergedIntoProductionPartId: primary.productionPartId,
      });
      await aRepo.save(other);
    }

    if (mergedQty > 0) {
      await aRepo.save(primary);
      await pRepo.save(primaryPart);
      totalMerged += mergedQty;
      logSwitchOp("consolidate_switched_done", {
        opJobId: nextOpJobId,
        machineId,
        primaryAssignmentId: primary.id,
        primaryPartId: primary.productionPartId,
        primaryPartLabel: primaryPart.partLabel,
        mergedQty,
        finalAssignedQty: primaryAssigned,
      });
    }
  }
  return totalMerged;
}

export async function maybeConsolidateNextOpAfterPriorOpFinished(
  completedAssignment: JobScheduleAssignment
): Promise<void> {
  if (!completedAssignment.job?.id) return;
  const aRepo = AppDataSource.getRepository(JobScheduleAssignment);
  let openOnOp = 0;
  if (typeof aRepo.createQueryBuilder === "function") {
    openOnOp = await aRepo
      .createQueryBuilder("a")
      .where("a.job_id = :jobId", { jobId: completedAssignment.job.id })
      .andWhere("LOWER(a.scheduling_status) NOT IN ('completed', 'cancelled')")
      .getCount();
  } else {
    const rows = await aRepo.find({ where: { job: { id: completedAssignment.job.id } } as any });
    openOnOp = rows.filter(
      (a) => !["completed", "cancelled"].includes(String(a.schedulingStatus || "").toLowerCase())
    ).length;
  }
  if (openOnOp > 0) {
    logSwitchOp("consolidate_after_prior_op_skip", {
      completedAssignmentId: completedAssignment.id,
      opJobId: completedAssignment.job.id,
      reason: "sibling_assignments_still_open_on_same_op",
      openCount: openOnOp,
    });
    return;
  }

  const next = await resolveNextMachinistOperation(completedAssignment);
  if (!next?.job_id) {
    logSwitchOp("consolidate_after_prior_op_skip", {
      completedAssignmentId: completedAssignment.id,
      reason: "no_next_operation",
    });
    return;
  }
  logSwitchOp("consolidate_after_prior_op_finished", {
    completedAssignmentId: completedAssignment.id,
    fromOpJobId: completedAssignment.job.id,
    nextOpJobId: next.job_id,
  });
  const remMoved = await consolidateRemainingIntoUntouchedSwitchedBatch(next.job_id, {
    forcePriorOpFinished: true,
  });
  const folded = await consolidateMergeableSwitchedCardsOnOp(next.job_id);
  if (remMoved > 0 || folded > 0) {
    logSwitchOp("consolidate_after_prior_op_result", {
      nextOpJobId: next.job_id,
      remainingTemplateQtyMoved: remMoved,
      switchedCardsFoldedQty: folded,
    });
  }
}

/**
 * A switched batch finished this operation. Put only that batch on the next
 * machine. Units still running on an earlier operation stay on the remainder card.
 */
export async function advanceCompletedPartToNextOperation(
  assignment: JobScheduleAssignment
): Promise<number | null> {
  if (!assignment.productionPartId || !assignment.job) return null;

  const next = await resolveNextMachinistOperation(assignment);
  if (!next?.job_id) return null;

  const partRepo = AppDataSource.getRepository(JobProductionPart);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

  const part = await partRepo.findOne({ where: { id: assignment.productionPartId } });
  if (!part || part.status === "completed") return null;

  const qty = Math.max(
    1,
    Math.trunc(Number(assignment.assignedQuantity) || Number(part.quantity) || 1)
  );

  const nextRows = await assignmentRepo.find({
    where: { job: { id: next.job_id } },
    relations: ["machine", "job"],
  });
  const alreadyThere = nextRows.find(
    (row) =>
      Number(row.productionPartId) === part.id &&
      !["completed", "cancelled"].includes(String(row.schedulingStatus || "").toLowerCase())
  );
  if (alreadyThere) {
    part.currentOperationJobId = next.job_id;
    part.currentAssignmentId = alreadyThere.id;
    part.status = "waiting";
    await partRepo.save(part);
    return alreadyThere.id;
  }

  const template =
    nextRows.find((row) => row.productionPartId == null && row.machine) ||
    nextRows.find((row) => row.machine);
  if (!template?.machine) return null;

  const nextOpJob = await jobRepo.findOne({ where: { id: next.job_id } });
  if (!nextOpJob) return null;

  const foldTarget = resolveNextOpSwitchMergeTarget(nextRows, {
    sourcePartId: part.id,
    preferMachineId: template.machine.id,
  });
  if (foldTarget?.productionPartId && foldTarget.id !== assignment.id) {
    const foldPart = await partRepo.findOne({ where: { id: foldTarget.productionPartId } });
    const foldAssigned = getAssignedOperationQuantity(foldTarget);
    const foldRuntime = Number(foldTarget.estimatedRuntimeMinutes ?? 0);
    const foldSub = Boolean(nextOpJob.is_fully_subcontracted);
    const perUnit =
      foldAssigned > 0 && foldRuntime > 0
        ? perPieceFromRow(foldRuntime, foldAssigned, foldTarget, foldSub)
        : 0;
    foldTarget.assignedQuantity = foldAssigned + qty;
    if (perUnit > 0) {
      applyCardRuntimeMinutes(foldTarget, Number(foldTarget.assignedQuantity || 0), perUnit, foldSub);
    }
    if (foldPart) {
      foldPart.quantity = Math.max(foldPart.quantity || 0, 0) + qty;
      await partRepo.save(foldPart);
    }
    part.status = "completed";
    part.currentOperationJobId = next.job_id;
    part.currentAssignmentId = foldTarget.id;
    await partRepo.save(part);
    await assignmentRepo.save(foldTarget);
    try {
      await TaskQueueService.buildMachineQueue(template.machine.id);
    } catch (err) {
      console.warn("[productionPartSwitch] advance fold queue rebuild failed:", err);
    }
    await consolidateMergeableSwitchedCardsOnOp(next.job_id);
    return foldTarget.id;
  }

  const advanceFo = Boolean(nextOpJob.first_off_required ?? template.firstOffRequired);
  const advanceSub = Boolean(nextOpJob.is_fully_subcontracted);
  const advanceOrdered = Number(nextOpJob.ordered_qty || 0);
  const runtimePerUnit =
    advanceOrdered > 0 && nextOpJob.estimated_runtime_minutes
      ? runPerPieceFromStoredTotal(Number(nextOpJob.estimated_runtime_minutes), advanceOrdered, { isSubcontracted: Boolean(advanceSub), runRulePlanned: Boolean((nextOpJob as any).runRulePlanned) })
      : template.estimatedRuntimeMinutes && Number(template.assignedQuantity ?? 0) > 0
        ? perPieceFromRow(
            Number(template.estimatedRuntimeMinutes),
            Number(template.assignedQuantity),
            template,
            advanceSub
          )
        : 0;
  const advanceIsProc = isProcessWorkcenter(template.machine);
  const runtimeForQty =
    runtimePerUnit > 0
      ? cardEstimatedRuntimeMinutes(qty, runtimePerUnit, advanceFo, advanceSub, advanceIsProc)
      : null;
  const responsibleUserId = await resolveResponsibleUserIdForMachine(template.machine.id);

  const advanceNotesBase = JSON.stringify({
    _switchedPart: true,
    _switchedPartLabel: part.partLabel,
    _productionPartTag: "SWITCHED PART",
    Operation: `Switched batch · ${part.partLabel}`,
  });
  const markAdvanceRule =
    isFoRunPieceRuleEnabled() && !advanceSub && !advanceIsProc && runtimePerUnit > 0;
  const created = assignmentRepo.create({
    job: nextOpJob,
    machine: template.machine,
    assignedQuantity: qty,
    setupTimeMinutes: template.setupTimeMinutes ?? nextOpJob.estimated_setup_time_minutes,
    estimatedRuntimeMinutes: runtimeForQty ?? template.estimatedRuntimeMinutes,
    firstOffRequired: template.firstOffRequired,
    firstOffDurationMinutes: template.firstOffDurationMinutes,
    firstOffCost: template.firstOffCost,
    firstOffStatus: template.firstOffRequired ? "pending" : "not_required",
    schedulingStatus: "pending",
    sequenceOrder: template.sequenceOrder,
    responsibleUserId,
    productionPartId: part.id,
    runRulePlanned: markAdvanceRule ? true : null,
    notes: markAdvanceRule ? markNotesRunRulePlanned(advanceNotesBase) : advanceNotesBase,
  });
  await assignmentRepo.save(created);

  for (const row of nextRows) {
    if (row.productionPartId != null) continue;
    const st = String(row.schedulingStatus || "").toLowerCase();
    if (["completed", "cancelled"].includes(st)) continue;
    if (row.actualOperationStartTime || ["running", "paused"].includes(st)) continue;
    const mainAssigned =
      row.assignedQuantity != null
        ? Math.max(0, Number(row.assignedQuantity) || 0)
        : getAssignedOperationQuantity(row);
    const mainRuntime = Number(row.estimatedRuntimeMinutes ?? 0);
    const mainPerUnit =
      mainAssigned > 0 && mainRuntime > 0
        ? perPieceFromRow(mainRuntime, mainAssigned, row, advanceSub)
        : runtimePerUnit;
    const mainRemaining = Math.max(0, mainAssigned - qty);
    if (mainRemaining <= 0) {
      row.schedulingStatus = "cancelled";
      row.assignedQuantity = 0;
      row.notes = mergeAssignmentNotes(row.notes, {
        _cancelledByPartialSwitch: true,
        _switchedOutToPartQty: qty,
      });
    } else {
      row.assignedQuantity = mainRemaining;
      if (mainPerUnit > 0) {
        applyCardRuntimeMinutes(row, mainRemaining, mainPerUnit, advanceSub);
      }
      row.notes = mergeAssignmentNotes(row.notes, {
        _remainingAfterPartialSwitch: true,
        _switchedOutToPartQty:
          (Number(parseAssignmentNotes(row.notes)._switchedOutToPartQty) || 0) + qty,
      });
    }
    await assignmentRepo.save(row);
  }

  part.currentOperationJobId = next.job_id;
  part.currentAssignmentId = created.id;
  part.status = "waiting";
  if (part.quantity < qty) part.quantity = qty;
  await partRepo.save(part);

  try {
    await TaskQueueService.buildMachineQueue(template.machine.id);
  } catch (err) {
    console.warn("[productionPartSwitch] advance queue rebuild failed:", err);
  }

  try {
    await consolidateMergeableSwitchedCardsOnOp(next.job_id);
  } catch (mergeErr) {
    console.warn("[productionPartSwitch] consolidate switched cards after advance failed:", mergeErr);
  }

  return created.id;
}

/** When a switched-part assignment completes the final operation, credit parent finished goods. */
export async function creditParentJobWhenPartCompletesFinalOp(
  assignment: JobScheduleAssignment
): Promise<void> {
  if (!assignment.productionPartId || !assignment.job) return;

  const next = await resolveNextMachinistOperation(assignment);
  if (next?.job_id) return;

  const partRepo = AppDataSource.getRepository(JobProductionPart);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const part = await partRepo.findOne({ where: { id: assignment.productionPartId } });
  if (!part || part.status === "completed") return;

  const parent = await jobRepo.findOne({ where: { id: part.parentJobId } });
  if (!parent) return;

  part.status = "completed";
  await partRepo.save(part);
}
