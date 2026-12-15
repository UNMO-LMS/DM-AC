/**
 * Display planning for shop-floor / schedule cards when FO_RUN_PIECE_RULE is ON.
 * Flag comes from API field `fo_run_piece_rule_enabled` (never hardcoded).
 * Run minutes on assignments are already stored per backend rule — do not re-derive qty−1 here.
 */

export type OperationPlanFields = {
  fo_run_piece_rule_enabled?: boolean | null;
  setup_time_minutes?: number | null;
  setupTimeMinutes?: number | null;
  setup_attempt_count?: number | null;
  setupAttemptCount?: number | null;
  estimated_runtime_minutes?: number | null;
  estimatedRuntimeMinutes?: number | null;
  runtime_per_unit_minutes?: number | null;
  assigned_quantity?: number | null;
  assignedQuantity?: number | null;
  fo_plan_assumes_approved?: boolean | null;
  job?: { is_fully_subcontracted?: boolean | null; ordered_qty?: number | null } | null;
};

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function isFoRunPieceRuleEnabledOnAssignment(a: OperationPlanFields | null | undefined): boolean {
  return Boolean(a?.fo_run_piece_rule_enabled);
}

export function plannedSetupMinutesTotal(a: OperationPlanFields | null | undefined): number {
  const per = Math.max(
    0,
    num(a?.setup_time_minutes ?? a?.setupTimeMinutes)
  );
  const attemptsRaw = num(a?.setup_attempt_count ?? a?.setupAttemptCount);
  const attempts = attemptsRaw >= 1 ? Math.floor(attemptsRaw) : 1;
  if (!isFoRunPieceRuleEnabledOnAssignment(a)) return per;
  return per * attempts;
}

export function plannedRuntimeMinutesTotal(a: OperationPlanFields | null | undefined): number {
  return Math.max(0, num(a?.estimated_runtime_minutes ?? a?.estimatedRuntimeMinutes));
}

export function plannedOperationMinutesTotal(a: OperationPlanFields | null | undefined): number {
  return plannedSetupMinutesTotal(a) + plannedRuntimeMinutesTotal(a);
}

/** Setup + stored run total in seconds (board cards, modals). */
export function resolveAssignmentPlanSeconds(assignment: Record<string, unknown>): {
  setupPlanSec: number;
  runtimePlanSec: number;
  totalPlanSec: number;
} {
  const fields = assignment as OperationPlanFields;
  const setupMin = plannedSetupMinutesTotal(fields);
  const runtimeMin = plannedRuntimeMinutesTotal(fields);
  const setupPlanSec = Math.max(0, Math.round(setupMin * 60));
  const runtimePlanSec = Math.max(0, Math.round(runtimeMin * 60));
  return {
    setupPlanSec,
    runtimePlanSec,
    totalPlanSec: setupPlanSec + runtimePlanSec,
  };
}

export function formatPlannedDurationHours(assignment: OperationPlanFields | null | undefined): string {
  const totalMin = plannedOperationMinutesTotal(assignment);
  if (totalMin <= 0) return "—";
  const hrs = totalMin / 60;
  if (hrs < 1) return `${Math.round(totalMin)}m`;
  return `${hrs.toFixed(1)}h`;
}

export function isZeroRunLaborPlan(assignment: OperationPlanFields | null | undefined): boolean {
  if (!isFoRunPieceRuleEnabledOnAssignment(assignment)) return false;
  if (assignment?.job?.is_fully_subcontracted) return false;
  const runtimeMin = plannedRuntimeMinutesTotal(assignment);
  const qty = Math.max(
    0,
    num(assignment?.assigned_quantity ?? assignment?.assignedQuantity ?? assignment?.job?.ordered_qty)
  );
  return qty >= 1 && runtimeMin <= 0;
}

/** FO reject rework (flag ON): machinist must redo setup; inspector still sees in rejected queue. */
export function isFoReworkAwaitingSetup(assignment: {
  fo_run_piece_rule_enabled?: boolean | null;
  fo_attempt_count?: number | null;
  foAttemptCount?: number | null;
  scheduling_status?: string | null;
  schedulingStatus?: string | null;
  first_off_required?: boolean | null;
  firstOffRequired?: boolean | null;
}): boolean {
  if (!assignment.fo_run_piece_rule_enabled) return false;
  const attempts = num(assignment.fo_attempt_count ?? assignment.foAttemptCount);
  if (attempts <= 0) return false;
  const st = String(assignment.scheduling_status ?? assignment.schedulingStatus ?? "").toLowerCase();
  if (st !== "setup_pending") return false;
  return Boolean(assignment.first_off_required ?? assignment.firstOffRequired);
}

/** Pre–FO-reject-rework rows: rejected while still setup_ready. */
export function isLegacyFoRejectedSetupReady(assignment: {
  first_off_status?: string | null;
  firstOffStatus?: string | null;
  scheduling_status?: string | null;
  schedulingStatus?: string | null;
}): boolean {
  const fo = String(assignment.first_off_status ?? assignment.firstOffStatus ?? "").toLowerCase();
  if (fo !== "rejected") return false;
  const st = String(assignment.scheduling_status ?? assignment.schedulingStatus ?? "").toLowerCase();
  return st === "setup_ready";
}

export function foPlanAssumesApprovedLabel(assignment: OperationPlanFields | null | undefined): string | null {
  if (!assignment?.fo_plan_assumes_approved) return null;
  return "FO pending — plan assumes approved";
}

/** First-Off tab / rejected filter when flag ON (includes rework awaiting setup). */
export function isFoRejectedListEntry(assignment: {
  first_off_status?: string | null;
  firstOffStatus?: string | null;
  fo_run_piece_rule_enabled?: boolean | null;
  fo_attempt_count?: number | null;
  foAttemptCount?: number | null;
  scheduling_status?: string | null;
  schedulingStatus?: string | null;
  first_off_required?: boolean | null;
  firstOffRequired?: boolean | null;
}): boolean {
  const fo = String(assignment.first_off_status ?? assignment.firstOffStatus ?? "").toLowerCase();
  if (fo === "rejected") return true;
  return isFoReworkAwaitingSetup(assignment);
}

export function foReworkBannerTitle(setupAttemptCount: number): string {
  const attempt = Math.max(1, Math.floor(Number(setupAttemptCount) || 1));
  return `First-Off rejected - redo setup (attempt ${attempt})`;
}

export const ZERO_RUN_LABOR_SUBLABEL = "No run time (setup-only qty)";

/**
 * Formats planned runtime for Machinist Portal tables/cards:
 * shows stored total when > 0, or per-unit routing rate when qty=1 under FO_RUN_PIECE_RULE or total is 0.
 */
export function formatMachinistRuntimeDisplay(
  a: OperationPlanFields | null | undefined
): { primary: string; secondary?: string; title?: string } {
  const totalMin = plannedRuntimeMinutesTotal(a);
  const perUnitRaw = Number(a?.runtime_per_unit_minutes ?? 0);
  const perUnit = Number.isFinite(perUnitRaw) && perUnitRaw > 0 ? perUnitRaw : null;
  const zeroRun = isZeroRunLaborPlan(a);

  if (totalMin > 0) {
    return {
      primary: `${totalMin}m`,
      title: perUnit != null ? `${perUnit}m/pc · ${totalMin}m total` : undefined,
    };
  }
  if (zeroRun && perUnit != null) {
    return {
      primary: `${perUnit}m/pc`,
      secondary: "0m (qty 1)",
      title: `${perUnit}m/pc · ${ZERO_RUN_LABOR_SUBLABEL}`,
    };
  }
  if (perUnit != null) {
    return {
      primary: `${perUnit}m/pc`,
      title: `${perUnit}m/pc (from routing)`,
    };
  }
  return { primary: "0m" };
}