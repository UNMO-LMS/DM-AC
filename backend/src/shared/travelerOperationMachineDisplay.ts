const RUNNING_OR_COMPLETED = new Set([
  "setup_pending",
  "setup_ready",
  "running",
  "paused",
  "completed",
]);

const PENDING_LIKE = new Set(["pending", "scheduled"]);

export type TravelerOperationMachineInput = {
  schedulingStatus?: string | null;
  /** Machine recorded on the schedule assignment (actual or planned). */
  assignedMachineName?: string | null;
  /** Fixed machine / process from routing (not a work category). */
  fixedMachineType?: string | null;
  categoryId?: number | null;
  /** Preloaded: first active machine name for categoryId (sort order, then id). */
  firstActiveMachineInCategory?: string | null;
};

export function isRunningOrCompletedTravelerStatus(status?: string | null): boolean {
  const st = String(status || "").toLowerCase();
  return RUNNING_OR_COMPLETED.has(st);
}

export function isPendingTravelerStatus(status?: string | null): boolean {
  const st = String(status || "").toLowerCase();
  return PENDING_LIKE.has(st) || st === "" || st === "not_scheduled";
}

/**
 * Job Traveler PDF / label machine line — never emits category names or auto-assign copy.
 */
export function resolveTravelerOperationMachineDisplay(input: TravelerOperationMachineInput): string {
  const assigned = String(input.assignedMachineName || "").trim();
  const fixed = String(input.fixedMachineType || "").trim();
  const status = String(input.schedulingStatus || "").toLowerCase();

  if (isRunningOrCompletedTravelerStatus(status)) {
    if (assigned) return assigned;
    if (fixed) return fixed;
    const first = String(input.firstActiveMachineInCategory || "").trim();
    if (first) return first;
    return "Unassigned";
  }

  if (assigned) return assigned;

  if (fixed) return fixed;

  const catId = input.categoryId != null ? Number(input.categoryId) : 0;
  if (catId > 0) {
    const first = String(input.firstActiveMachineInCategory || "").trim();
    if (first) return first;
    return "Unassigned";
  }

  return "Unassigned";
}

/** Internal routing step labels — not shown on Job Traveler PDF (machine is the headline). */
export function isInternalTravelerOperationLabel(operationName: string): boolean {
  const s = String(operationName || "").trim();
  if (!s) return false;
  if (/^PROOF_/i.test(s)) return true;
  if (/auto.?assign/i.test(s)) return true;
  if (/^PROOF_/i.test(s.replace(/\s+/g, "_"))) return true;
  return false;
}

export function formatTravelerOperationPdfLines(input: {
  operationName: string;
  machineDisplay: string;
}): { name: string; detail: string } {
  const opName = String(input.operationName || "Operation").trim();
  const machine = String(input.machineDisplay || "Unassigned").trim() || "Unassigned";
  /** Primary PDF line = machine (never operation/category codes like PROOF_AUTO_ASSIGN). */
  const name = machine.toUpperCase();
  let detail = "";
  if (
    opName &&
    opName.toLowerCase() !== machine.toLowerCase() &&
    !isInternalTravelerOperationLabel(opName)
  ) {
    detail = opName;
  }
  return { name, detail };
}

/** Forbidden in traveler PDF output after machine resolution. */
export const TRAVELER_FORBIDDEN_MACHINE_TOKENS = [
  "(auto-assign)",
  "auto-assign",
  "Work category",
  "work category",
] as const;

export function assertNoForbiddenTravelerMachineCopy(text: string, categoryNames: string[] = []): void {
  const lower = text.toLowerCase();
  for (const token of TRAVELER_FORBIDDEN_MACHINE_TOKENS) {
    if (lower.includes(token.toLowerCase())) {
      throw new Error(`Forbidden traveler copy: ${token}`);
    }
  }
  for (const cat of categoryNames) {
    const c = String(cat || "").trim();
    if (c && lower.includes(c.toLowerCase())) {
      throw new Error(`Forbidden category name in traveler output: ${c}`);
    }
  }
}
