export type InHouseRoutingFieldErrors = {
  machine?: string;
  setup?: string;
  run?: string;
};

export function routingHasInHouseResource(op: {
  machineType?: string | null;
  machineWorkCategoryId?: number | null;
}): boolean {
  const hasMachine = op.machineType != null && String(op.machineType).trim() !== "";
  const hasCategory =
    op.machineWorkCategoryId != null && Number(op.machineWorkCategoryId) > 0;
  return hasMachine || hasCategory;
}

export function isBlankInHouseRoutingDraft(op: {
  machineType?: string | null;
  machineWorkCategoryId?: number | null;
  setupTimeMinutes?: number;
  runtimePerUnitMinutes?: number;
  isSubcontracted?: boolean;
}): boolean {
  if (op.isSubcontracted) return false;
  const setup = Number(op.setupTimeMinutes ?? 0);
  const runtime = Number(op.runtimePerUnitMinutes ?? 0);
  return !routingHasInHouseResource(op) && setup <= 0 && runtime <= 0;
}

export function isInHouseRoutingOperationComplete(
  resourceSelected: boolean,
  setupMinutes: number,
  runtimePerUnitMinutes: number,
  isSubcontracted?: boolean
): boolean {
  if (isSubcontracted) return true;
  return resourceSelected && setupMinutes > 0 && runtimePerUnitMinutes > 0;
}

export function getInHouseRoutingFieldErrors(
  resourceSelected: boolean,
  setupMinutes: number,
  runtimePerUnitMinutes: number
): InHouseRoutingFieldErrors {
  const errors: InHouseRoutingFieldErrors = {};
  if (!resourceSelected) {
    errors.machine = "Select a machine, process, or work category.";
  }
  if (setupMinutes <= 0) {
    errors.setup = "Setup time must be greater than zero.";
  }
  if (runtimePerUnitMinutes <= 0) {
    errors.run = "Runtime must be greater than zero.";
  }
  return errors;
}

export function inHouseRoutingFieldErrorsFromOp(
  op: Record<string, unknown>,
  resourceSelected: boolean,
  setupMinutes: number,
  runtimePerUnitMinutes: number
): InHouseRoutingFieldErrors {
  if (op.isSubcontracted) return {};
  const isSub = Boolean(op.isSubcontracted);
  if (
    isBlankInHouseRoutingDraft({
      machineType: (op.machineType as string | null) ?? null,
      machineWorkCategoryId:
        op.machineWorkCategoryId != null
          ? Number(op.machineWorkCategoryId)
          : op.machine_work_category_id != null
            ? Number(op.machine_work_category_id)
            : null,
      setupTimeMinutes: setupMinutes,
      runtimePerUnitMinutes,
      isSubcontracted: isSub,
    })
  ) {
    return {};
  }
  if (isInHouseRoutingOperationComplete(resourceSelected, setupMinutes, runtimePerUnitMinutes, isSub)) {
    return {};
  }
  return getInHouseRoutingFieldErrors(resourceSelected, setupMinutes, runtimePerUnitMinutes);
}
