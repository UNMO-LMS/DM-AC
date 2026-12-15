import { isFoRunPieceRuleEnabled } from "../config/foRunPieceRule";
import {
  calculateOperationTime,
  plannedRunPieces,
  remainingRunPiecesAfterBaseline,
} from "../shared/operationTime";
import { resolveAssignmentFirstOff } from "./assignmentFirstOffResolver";
import { mergeAssignmentNotes, parseAssignmentNotes } from "./schedulingAssignmentMeta";

export { isFoRunPieceRuleEnabled };

/**
 * Returns true if the workcenter is a Process (not a Machine).
 * FO_RUN_PIECE_RULE applies to Machines only — never Processes.
 */
export function isProcessWorkcenter(
  machineOrCategory?: { category?: string | null } | string | null
): boolean {
  const raw =
    typeof machineOrCategory === "string"
      ? machineOrCategory
      : machineOrCategory?.category;
  return String(raw || "").trim().toLowerCase() === "process";
}

/** Additive API fields so frontend never hardcodes FO_RUN_PIECE_RULE. */
export function foRunPieceRuleApiFields(assignment?: {
  setupAttemptCount?: number | null;
  foAttemptCount?: number | null;
  machine?: { category?: string | null } | null;
} | null): {
  fo_run_piece_rule_enabled: boolean;
  setup_attempt_count: number;
  fo_attempt_count: number;
} {
  return {
    fo_run_piece_rule_enabled:
      isFoRunPieceRuleEnabled() && !isProcessWorkcenter(assignment?.machine),
    setup_attempt_count: Math.max(1, Number(assignment?.setupAttemptCount) || 1),
    fo_attempt_count: Math.max(0, Number(assignment?.foAttemptCount) || 0),
  };
}

/** Notes / column marker: estimated_runtime_minutes was written under FO_RUN_PIECE_RULE. */
export const RUN_RULE_PLANNED_KEY = "_runRulePlanned";
/** Notes marker: setup (or FO) already credited exactly one piece to produced_qty. */
export const SETUP_PIECE_CREDITED_KEY = "_setupPieceCredited";

function asFiniteNumber(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function isRunRulePlanned(row: {
  runRulePlanned?: boolean | number | null;
  notes?: string | null;
}): boolean {
  if (row.runRulePlanned === true || row.runRulePlanned === 1) return true;
  return Boolean(parseAssignmentNotes(row.notes)[RUN_RULE_PLANNED_KEY]);
}

export function markNotesRunRulePlanned(notes: string | null | undefined): string {
  return mergeAssignmentNotes(notes ?? null, { [RUN_RULE_PLANNED_KEY]: true });
}

export function readSetupPieceCredited(notes: string | null | undefined): boolean {
  const meta = parseAssignmentNotes(notes);
  return Boolean(meta[SETUP_PIECE_CREDITED_KEY] || meta._foPieceCredited);
}

export function markNotesSetupPieceCredited(notes: string | null | undefined): string {
  return mergeAssignmentNotes(notes ?? null, {
    [SETUP_PIECE_CREDITED_KEY]: true,
    _setupPieceCreditedAt: new Date().toISOString(),
  });
}

/**
 * Planned `estimated_runtime_minutes` for an op job or assignment card.
 * Flag OFF / subcontract → legacy `round(qty × runPerPiece)` (+ optional min 1).
 * Flag ON + non-subcontract → (qty - 1) × runPerPiece (setup produces 1 piece).
 */
export function plannedEstimatedRuntimeMinutes(opts: {
  qty: number;
  runPerPieceMinutes: number;
  foRequired?: boolean;
  isSubcontracted?: boolean;
  isProcess?: boolean;
  legacyMinOne?: boolean;
}): number {
  const per = asFiniteNumber(opts.runPerPieceMinutes) ?? 0;
  const qty = asFiniteNumber(opts.qty) ?? 0;
  const perSafe = per > 0 ? per : 0;
  const qtySafe = qty > 0 ? qty : 0;

  if (!isFoRunPieceRuleEnabled() || opts.isSubcontracted || opts.isProcess) {
    if (!(perSafe > 0)) return 0;
    const rounded = Math.round(Math.max(0, qtySafe) * perSafe);
    return opts.legacyMinOne ? Math.max(1, rounded) : rounded;
  }

  const r = calculateOperationTime({
    setupMinutes: 0,
    runPerPieceMinutes: perSafe,
    qty: qtySafe < 0 ? 0 : qtySafe,
    isSubcontracted: false,
  });
  return Math.round(r.runMinutesTotal);
}

export function isRuntimePlanBackfillEligible(input: {
  estimatedRuntimeMinutes?: number | null;
  schedulingStatus?: string | null;
  actualSetupStartTime?: Date | string | null;
  actualStartTime?: Date | string | null;
  actualOperationStartTime?: Date | string | null;
  actualEndTime?: Date | string | null;
  completedAt?: Date | string | null;
}): boolean {
  const status = String(input.schedulingStatus || "").toLowerCase();
  return (
    !(Number(input.estimatedRuntimeMinutes) > 0) &&
    ["pending", "scheduled", "setup_pending", "setup_ready"].includes(status) &&
    !input.actualSetupStartTime &&
    !input.actualStartTime &&
    !input.actualOperationStartTime &&
    !input.actualEndTime &&
    !input.completedAt
  );
}

export function runtimePlanFromRouting(input: {
  qty: number;
  runPerPieceMinutes: number;
  isSubcontracted?: boolean;
  isProcess?: boolean;
}): number | null {
  if (!(Number(input.runPerPieceMinutes) > 0)) return null;
  const runtime = plannedEstimatedRuntimeMinutes(input);
  return runtime > 0 ? runtime : null;
}

/** Resolve planning quantity for an assignment, falling back to job.ordered_qty when assignedQuantity is null or 0. */
export function resolveAssignmentPlanningQty(
  assignedQuantity?: number | null,
  orderedQty?: number | null
): number {
  const assigned = Number(assignedQuantity);
  if (Number.isFinite(assigned) && assigned > 0) return assigned;
  const ordered = Number(orderedQty);
  if (Number.isFinite(ordered) && ordered > 0) return ordered;
  return 0;
}

/** Extract operation sequence and operation name from job_notes (e.g. "Operation: Mill (Sequence: 2)"). */
export function extractRoutingLookupFromJobNotes(jobNotes?: string | null): {
  sequence: number;
  operationName: string | null;
} {
  if (!jobNotes) return { sequence: 0, operationName: null };
  const seqMatch = jobNotes.match(/Sequence:\s*(\d+)/i);
  const sequence = seqMatch ? Number(seqMatch[1]) : 0;
  const opMatch = jobNotes.match(/Operation:\s*([^\n(]+)/i);
  const operationName = opMatch ? opMatch[1].trim() || null : null;
  return {
    sequence: Number.isFinite(sequence) && sequence > 0 ? sequence : 0,
    operationName,
  };
}

/**
 * Recover run-per-piece from a stored total.
 * Without an explicit `runRulePlanned` marker, always divides by full qty (legacy-safe).
 * Legacy 4-arg `(stored, qty, foRequired, isSub)` is accepted but never treats the total
 * as rule-adjusted (foRequired alone is not enough).
 * When stored total is 0 (e.g. qty=1 under the rule), returns 0 — caller must read
 * `routing.runtime_per_unit_minutes` (see resolveRunPerPieceWithRoutingFallback).
 */
export function runPerPieceFromStoredTotal(
  storedRuntimeMinutes: number,
  qty: number,
  foRequiredOrOpts?:
    | boolean
    | {
        isSubcontracted?: boolean;
        runRulePlanned?: boolean;
      },
  isSubcontractedLegacy?: boolean
): number {
  const stored = asFiniteNumber(storedRuntimeMinutes) ?? 0;
  const q = asFiniteNumber(qty) ?? 0;
  if (stored <= 0 || q <= 0) return 0;

  const opts =
    typeof foRequiredOrOpts === "object" && foRequiredOrOpts != null
      ? foRequiredOrOpts
      : {
          isSubcontracted: Boolean(isSubcontractedLegacy),
          // boolean 3rd arg was foRequired — never invert with (qty-1) without a marker
          runRulePlanned: false,
        };

  if (opts.isSubcontracted) return stored / q;

  if (opts.runRulePlanned) {
    const pieces = plannedRunPieces({ qty: q, isSubcontracted: false });
    if (pieces <= 0) return 0;
    return stored / pieces;
  }

  return stored / q;
}

/**
 * Prefer derived per-piece from a stored total; when that is 0 (qty=1 / zero runtime),
 * fall back to routing.runtimePerUnitMinutes.
 */
export function resolveRunPerPieceWithRoutingFallback(opts: {
  storedRuntimeMinutes: number;
  qty: number;
  isSubcontracted?: boolean;
  runRulePlanned?: boolean;
  routingRuntimePerUnitMinutes?: number | null;
}): number {
  const derived = runPerPieceFromStoredTotal(opts.storedRuntimeMinutes, opts.qty, {
    isSubcontracted: opts.isSubcontracted,
    runRulePlanned: opts.runRulePlanned,
  });
  if (derived > 0) return derived;
  const fromRouting = Number(opts.routingRuntimePerUnitMinutes);
  return Number.isFinite(fromRouting) && fromRouting > 0 ? fromRouting : 0;
}

/** @deprecated use readSetupPieceCredited */
export function readFoPieceCreditedFromNotes(notes: string | null | undefined): boolean {
  return readSetupPieceCredited(notes);
}

/** Additive API: plan used (qty-1) while FO still pending (FO ops only). */
export function foPlanAssumesApproved(input: {
  firstOffRequired?: boolean | null;
  firstOffStatus?: string | null;
  firstOffDurationMinutes?: number | null;
  firstOffCost?: number | null;
  schedulingStatus?: string | null;
  machine?: { category?: string | null } | null;
  job?: {
    first_off_required?: boolean | null;
    is_fully_subcontracted?: boolean | null;
  } | null;
}): boolean {
  if (!isFoRunPieceRuleEnabled()) return false;
  if (input.job?.is_fully_subcontracted) return false;
  if (isProcessWorkcenter(input.machine)) return false;
  const fo = resolveAssignmentFirstOff({
    firstOffRequired: input.firstOffRequired,
    firstOffDurationMinutes: input.firstOffDurationMinutes,
    firstOffCost: input.firstOffCost,
    firstOffStatus: input.firstOffStatus,
    schedulingStatus: input.schedulingStatus,
    job: input.job,
  });
  return fo.required && fo.status === "pending";
}

/**
 * Labor progress plan under FO_RUN_PIECE_RULE (flag ON, non-subcontract).
 * Applies to FO and non-FO ops (setup always produces 1 piece).
 */
export function foRuleLaborRuntimePlan(assignment: {
  estimatedRuntimeMinutes?: number | null;
  assignedQuantity?: number | null;
  firstOffRequired?: boolean | null;
  firstOffStatus?: string | null;
  notes?: string | null;
  runRulePlanned?: boolean | number | null;
  machine?: { category?: string | null } | null;
  job?: {
    ordered_qty?: number | null;
    produced_qty?: number | null;
    first_off_required?: boolean | null;
    is_fully_subcontracted?: boolean | null;
  } | null;
  baselineProduced?: number;
}): {
  plannedRunMinutes: number;
  remainingRunPieces: number;
  remainingRunMinutes: number;
  runPieces: number;
} | null {
  if (!isFoRunPieceRuleEnabled()) return null;
  if (assignment.job?.is_fully_subcontracted) return null;
  if (isProcessWorkcenter(assignment.machine)) return null;

  const qtyRaw = asFiniteNumber(assignment.assignedQuantity);
  const qty =
    qtyRaw != null ? qtyRaw : asFiniteNumber(assignment.job?.ordered_qty) ?? 0;

  const plannedRunMinutes = Math.max(0, Number(assignment.estimatedRuntimeMinutes) || 0);
  const runPieces = plannedRunPieces({
    qty: qty < 0 ? 0 : qty,
    isSubcontracted: false,
  });

  const baseline =
    assignment.baselineProduced != null
      ? Math.max(0, Number(assignment.baselineProduced) || 0)
      : Math.max(0, Number(assignment.job?.produced_qty) || 0);

  const credited = readSetupPieceCredited(assignment.notes);
  const remainingRunPieces = remainingRunPiecesAfterBaseline(runPieces, baseline, credited);

  const remainingRunMinutes =
    runPieces > 0 ? (remainingRunPieces / runPieces) * plannedRunMinutes : 0;

  return {
    plannedRunMinutes,
    remainingRunPieces,
    remainingRunMinutes,
    runPieces,
  };
}

/** Qty 1 (or zero run pieces): setup produces the only unit — no labor runtime plan. */
export function isZeroRunShopFloorAssignment(assignment: {
  assignedQuantity?: number | null;
  machine?: { category?: string | null } | null;
  job?: {
    ordered_qty?: number | null;
    is_fully_subcontracted?: boolean | null;
  } | null;
}): boolean {
  if (!isFoRunPieceRuleEnabled()) return false;
  if (assignment.job?.is_fully_subcontracted) return false;
  if (isProcessWorkcenter(assignment.machine)) return false;
  const qtyRaw = asFiniteNumber(assignment.assignedQuantity);
  const qty =
    qtyRaw != null && qtyRaw > 0
      ? qtyRaw
      : asFiniteNumber(assignment.job?.ordered_qty) ?? 0;
  if (qty <= 0) return false;
  return plannedRunPieces({ qty, isSubcontracted: false }) <= 0;
}
