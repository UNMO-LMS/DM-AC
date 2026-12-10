import {
  isInHouseRoutingOperationComplete,
} from "./routingOperationValidation";

export function isLocalRoutingDraftId(id: number | string | null | undefined): boolean {
  const n = Number(id);
  return Number.isFinite(n) && n < 0;
}

export function createLocalRoutingDraftOp(params: {
  id: number;
  operationSequence: number;
  operationName?: string;
  machineType?: string | null;
  setupTimeMinutes?: number;
  runtimePerUnitMinutes?: number;
  isSubcontracted?: boolean;
  vendorId?: number | null;
}): Record<string, unknown> {
  const seq = params.operationSequence;
  return {
    id: params.id,
    operationSequence: seq,
    sequence: seq,
    operationName: params.operationName ?? `Operation ${seq}`,
    machineType: params.machineType ?? null,
    setupTimeMinutes: params.setupTimeMinutes ?? 0,
    runtimePerUnitMinutes: params.runtimePerUnitMinutes ?? 0,
    isSubcontracted: Boolean(params.isSubcontracted),
    vendorId: params.vendorId ?? null,
  };
}

export function routingOpIncludedInSummary(
  op: Record<string, unknown>,
  setupMinutes: number,
  runtimePerUnitMinutes: number,
  machineSelected: boolean
): boolean {
  if (isLocalRoutingDraftId(op.id as number)) return false;
  if (op.isSubcontracted) return true;
  return isInHouseRoutingOperationComplete(
    machineSelected,
    setupMinutes,
    runtimePerUnitMinutes,
    false
  );
}

export const ROUTING_UNSAVED_LEAVE_MESSAGE =
  "You have routing steps that are not saved yet. Leave anyway? Unsaved steps will be lost.";
