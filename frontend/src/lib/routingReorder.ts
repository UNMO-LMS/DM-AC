export function routingSetupMinutes(op: Record<string, unknown>) {
  return Number(op.setupTimeMinutes ?? op.setupTime ?? op.setup_time ?? 0) || 0;
}

export function routingRuntimeMinutes(op: Record<string, unknown>) {
  return Number(op.runtimePerUnitMinutes ?? op.runTime ?? op.run_time ?? 0) || 0;
}

export function buildReorderOperations(orderedList: Record<string, unknown>[]) {
  return orderedList.map((op, index) => ({
    id: op.id,
    colorPaletteIndex: op.color_palette_index ?? op.colorPaletteIndex ?? null,
    operationName: op.operationName || op.name || `Operation ${index + 1}`,
    operationSequence: index + 1,
    workCenterId: op.workCenterId ?? null,
    machineType: op.machineType ?? null,
    machineWorkCategoryId:
      op.machineWorkCategoryId != null
        ? Number(op.machineWorkCategoryId)
        : op.machine_work_category_id != null
          ? Number(op.machine_work_category_id)
          : null,
    setupTimeMinutes: routingSetupMinutes(op),
    runtimePerUnitMinutes: routingRuntimeMinutes(op),
    notes: op.notes ?? null,
    isSubcontracted: Boolean(op.isSubcontracted),
    vendorId: op.vendorId ?? (op.vendor as { id?: number } | undefined)?.id ?? null,
    expectedLeadTimeDays: op.expectedLeadTimeDays ?? null,
    firstOffRequired: Boolean(op.firstOffRequired),
    firstOffDurationMinutes: Number(op.firstOffDurationMinutes ?? 0),
    firstOffCost: Number(op.firstOffCost ?? 0),
    imageUrl: op.imageUrl ?? null,
    hourlyCostPerHour: op.hourlyCostPerHour ?? op.hourly_cost_per_hour ?? null,
    assignedMachinistId: op.assignedMachinistId ?? null,
    assignedMachinistName: op.assignedMachinistName ?? null,
  }));
}