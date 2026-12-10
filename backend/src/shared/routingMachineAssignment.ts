import { averageHourlyRateForCategory } from "../services/machineWorkCategoryService";
import { AppDataSource } from "../config/data-source";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { MachineWorkCategory } from "../entity/MachineWorkCategory";
import type { Routing } from "../entity/Routing";

export type RoutingResourceInput = {
  workCenterId?: number | null;
  machineType?: string | null;
  machineWorkCategoryId?: number | null;
  isSubcontracted?: boolean;
};

export function hasFixedMachineResource(input: RoutingResourceInput): boolean {
  if (input.workCenterId != null && Number(input.workCenterId) > 0) return true;
  return Boolean(String(input.machineType || "").trim());
}

export function hasCategoryResource(input: RoutingResourceInput): boolean {
  return input.machineWorkCategoryId != null && Number(input.machineWorkCategoryId) > 0;
}

/** In-house ops must not combine fixed machine with work category. */
export function validateRoutingMachineOrCategoryXor(input: RoutingResourceInput): string | null {
  if (input.isSubcontracted) return null;
  if (hasFixedMachineResource(input) && hasCategoryResource(input)) {
    return "Choose either a specific machine or a work category, not both.";
  }
  return null;
}

export function hasInHouseRoutingResource(input: RoutingResourceInput): boolean {
  return hasFixedMachineResource(input) || hasCategoryResource(input);
}

export async function resolveHourlyCostForRoutingResource(input: RoutingResourceInput): Promise<number | null> {
  if (input.isSubcontracted) return null;
  if (hasCategoryResource(input)) {
    return averageHourlyRateForCategory(Number(input.machineWorkCategoryId));
  }
  if (!hasFixedMachineResource(input)) return null;
  const machineRepo = AppDataSource.getRepository(Machine);
  const costVarRepo = AppDataSource.getRepository(MachineCostVariable);
  const mt = String(input.machineType || "").trim();
  const machine = mt
    ? await machineRepo.findOne({ where: [{ name: mt }, { code: mt }] })
    : input.workCenterId
      ? await machineRepo.findOne({ where: { id: Number(input.workCenterId) } })
      : null;
  if (!machine) return null;
  const vars = await costVarRepo.find({ where: { machineId: machine.id } });
  const total = vars.reduce((s, v) => s + Number(v.price || 0), 0);
  return Math.round(total * 100) / 100;
}

export async function assertCategoryExists(categoryId: number): Promise<MachineWorkCategory> {
  const cat = await AppDataSource.getRepository(MachineWorkCategory).findOne({ where: { id: categoryId } });
  if (!cat) throw new Error("Work category not found");
  return cat;
}

/** Apply machine vs category fields on a routing row (mutates target). */
export function applyRoutingResourceFields(
  target: Pick<Routing, "workCenterId" | "machineType" | "machineWorkCategoryId">,
  input: RoutingResourceInput
) {
  if (input.isSubcontracted) {
    target.machineWorkCategoryId = null;
    return;
  }
  if (hasCategoryResource(input)) {
    target.machineWorkCategoryId = Number(input.machineWorkCategoryId);
    target.workCenterId = null;
    target.machineType = null;
    return;
  }
  if (input.workCenterId !== undefined) target.workCenterId = input.workCenterId ?? null;
  if (input.machineType !== undefined) target.machineType = input.machineType ?? null;
  if (hasFixedMachineResource(target)) {
    target.machineWorkCategoryId = null;
  }
}

export function parseCategoryIdFromBody(body: Record<string, unknown>): number | null | undefined {
  if (!Object.prototype.hasOwnProperty.call(body, "machineWorkCategoryId")) return undefined;
  const raw = body.machineWorkCategoryId;
  if (raw === null || raw === "" || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}
