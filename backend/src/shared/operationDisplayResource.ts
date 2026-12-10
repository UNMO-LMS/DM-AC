import type { JobScheduleAssignment } from "../entity/JobScheduleAssignment";

const STARTED_STATUSES = new Set([
  "setup_pending",
  "setup_ready",
  "running",
  "paused",
  "completed",
]);

export function isOperationShopFloorStarted(input: {
  schedulingStatus?: string | null;
  actualSetupStartTime?: Date | string | null;
  actualStartTime?: Date | string | null;
  actualOperationStartTime?: Date | string | null;
  setupElapsedSeconds?: number;
  runtimeElapsedSeconds?: number;
}): boolean {
  const st = String(input.schedulingStatus || "").toLowerCase();
  if (STARTED_STATUSES.has(st)) return true;
  if (input.actualSetupStartTime || input.actualStartTime || input.actualOperationStartTime) return true;
  if ((input.setupElapsedSeconds ?? 0) > 0 || (input.runtimeElapsedSeconds ?? 0) > 0) return true;
  return false;
}

export function isOperationShopFloorStartedFromAssignment(
  assignment?: JobScheduleAssignment | null,
  elapsed?: { setupElapsedSeconds?: number; runtimeElapsedSeconds?: number }
): boolean {
  if (!assignment) return false;
  return isOperationShopFloorStarted({
    schedulingStatus: assignment.schedulingStatus,
    actualSetupStartTime: assignment.actualSetupStartTime,
    actualStartTime: assignment.actualStartTime,
    actualOperationStartTime: assignment.actualOperationStartTime,
    setupElapsedSeconds: elapsed?.setupElapsedSeconds,
    runtimeElapsedSeconds: elapsed?.runtimeElapsedSeconds,
  });
}

/** Job screen UI may still show category until shop floor starts; Job Traveler PDF uses travelerOperationMachineDisplay instead. */
export function resolveOperationDisplayResource(input: {
  shopFloorStarted: boolean;
  assignedMachineName?: string | null;
  requiredMachineType?: string | null;
  categoryId?: number | null;
  categoryName?: string | null;
}): string {
  if (input.shopFloorStarted && String(input.assignedMachineName || "").trim()) {
    return String(input.assignedMachineName).trim();
  }
  const fixed = String(input.requiredMachineType || "").trim();
  if (fixed) return fixed;
  const catId = input.categoryId != null ? Number(input.categoryId) : 0;
  if (catId > 0) {
    const name = String(input.categoryName || "").trim();
    return name ? `${name} (auto-assign)` : "Work category (auto-assign)";
  }
  const assigned = String(input.assignedMachineName || "").trim();
  return assigned;
}

export function isCategoryRoutedOperation(input: {
  categoryId?: number | null;
  requiredMachineType?: string | null;
  machineType?: string | null;
}): boolean {
  const catId = input.categoryId != null ? Number(input.categoryId) : 0;
  if (catId <= 0) return false;
  const fixed = String(input.requiredMachineType ?? input.machineType ?? "").trim();
  return !fixed;
}

/** Job traveler rows: after category work runs, match fixed-machine ops (machine only, no category text). */
export function formatTravelerOperationLines(input: {
  operationName: string;
  resourceLabel: string;
  shopFloorStarted: boolean;
  isCategoryRouted: boolean;
  assignedMachineName?: string | null;
}): { name: string; detail: string } {
  const opName = String(input.operationName || "").trim();
  const machine = String(
    input.assignedMachineName || (input.isCategoryRouted && input.shopFloorStarted ? input.resourceLabel : "")
  ).trim();

  if (input.isCategoryRouted && input.shopFloorStarted && machine) {
    return { name: machine.toUpperCase(), detail: `${machine}, ${machine}` };
  }

  const label = String(input.resourceLabel || "").trim();
  if (label) {
    return { name: opName.toUpperCase(), detail: `${opName}, ${label}` };
  }
  return { name: opName.toUpperCase(), detail: opName };
}
