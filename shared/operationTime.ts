/**
 * Planned / remaining operation minutes when FO_RUN_PIECE_RULE is ON.
 * Callers must gate with the feature flag. Money/quotes are out of scope.
 *
 * Rule (!subcontract):
 *   runPieces = max(0, qty - 1)  // setup always produces 1 piece (FO or not)
 *   setupMinutesTotal = setupMinutes × setupAttemptCount
 * Subcontract: runPieces = max(0, qty) (unchanged).
 *
 * FO required only affects inspection / reject rework, not runPieces.
 * qty is never coerced to 1. qty ≤ 0 ⇒ runPieces = 0.
 */

export type OperationFoStatus = "not_required" | "pending" | "approved" | "rejected";

export type CalculateOperationTimeInput = {
  setupMinutes: number;
  runPerPieceMinutes: number;
  /** Ordered / assigned quantity. May be 0; never silently treated as 1. */
  qty: number;
  /** Kept for callers; does not change runPieces under the current client rule. */
  foRequired?: boolean;
  foStatus?: OperationFoStatus | null;
  /** Default 1. Increases after FO-reject rework. */
  setupAttemptCount?: number;
  /**
   * Good units already on produced_qty (may include the setup/FO credit of 1).
   * Used only for remainingRunPieces — not for planned runPieces.
   */
  baselineProduced?: number;
  /**
   * True when setup/FO already credited exactly one piece to produced_qty
   * (`_setupPieceCredited` in assignment notes).
   */
  setupPieceCredited?: boolean;
  /** @deprecated alias of setupPieceCredited */
  foPieceCredited?: boolean;
  /** Subcontract ops never use the run-piece rule. */
  isSubcontracted?: boolean;
};

export type CalculateOperationTimeResult = {
  setupMinutesTotal: number;
  runPieces: number;
  runMinutesTotal: number;
  totalMinutes: number;
  remainingRunPieces: number;
  remainingRunMinutes: number;
};

function asNonNegNumber(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

/**
 * Planned run pieces under the run-piece rule (flag ON callers only).
 * Setup produces 1 piece on every non-subcontract op → run = qty - 1.
 */
export function plannedRunPieces(input: {
  qty: number;
  /** @deprecated ignored for run pieces; kept for call-site compatibility */
  foRequired?: boolean;
  isSubcontracted?: boolean;
}): number {
  const qty = asNonNegNumber(input.qty);
  if (qty <= 0) return 0;
  if (input.isSubcontracted) return qty;
  return Math.max(0, qty - 1);
}

/**
 * Remaining run pieces after produced baseline, without double-counting the setup piece credit.
 *
 * Example: qty 10 → runPieces 9. After setup/FO credit, produced_qty = 1 and
 * setupPieceCredited = true → remainingRunPieces = 9 (not 8).
 */
export function remainingRunPiecesAfterBaseline(
  runPieces: number,
  baselineProduced: number,
  setupPieceCredited: boolean
): number {
  const planned = asNonNegNumber(runPieces);
  const baseline = asNonNegNumber(baselineProduced);
  const credit = setupPieceCredited ? 1 : 0;
  const runBaseline = Math.max(0, baseline - credit);
  return Math.max(0, planned - runBaseline);
}

export function calculateOperationTime(
  input: CalculateOperationTimeInput
): CalculateOperationTimeResult {
  const setupMinutes = asNonNegNumber(input.setupMinutes);
  const runPerPieceMinutes = asNonNegNumber(input.runPerPieceMinutes);
  const qty = asNonNegNumber(input.qty);
  const attemptsRaw = Number(input.setupAttemptCount);
  const setupAttemptCount =
    Number.isFinite(attemptsRaw) && attemptsRaw >= 1 ? Math.floor(attemptsRaw) : 1;

  const setupMinutesTotal = setupMinutes * setupAttemptCount;
  const runPieces = plannedRunPieces({
    qty,
    isSubcontracted: Boolean(input.isSubcontracted),
  });
  const runMinutesTotal = runPieces * runPerPieceMinutes;
  const setupPieceCredited = Boolean(input.setupPieceCredited ?? input.foPieceCredited);
  const remainingRunPieces = remainingRunPiecesAfterBaseline(
    runPieces,
    asNonNegNumber(input.baselineProduced),
    setupPieceCredited
  );
  const remainingRunMinutes = remainingRunPieces * runPerPieceMinutes;

  return {
    setupMinutesTotal,
    runPieces,
    runMinutesTotal,
    totalMinutes: setupMinutesTotal + runMinutesTotal,
    remainingRunPieces,
    remainingRunMinutes,
  };
}
