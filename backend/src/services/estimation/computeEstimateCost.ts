/**
 * Pure estimate cost — same formula as quotationItemCostService / calculator mode.
 * LLM must never invent these numbers.
 */
import {
  computeCalculatorLineAmounts,
  legacyBomUnitCostPerParent,
  roundMoney2,
} from "../../shared/calculatorLineCost";

export type EstimateBomLine = {
  name: string;
  qtyPerUnit: number;
  unitPrice: number;
  isMaterial?: boolean;
  includeCost?: boolean;
};

export type EstimateRoutingOp = {
  operationName: string;
  machineType?: string | null;
  setupTimeMinutes: number;
  runtimePerUnitMinutes: number;
  hourlyCostPerHour: number;
  firstOffRequired?: boolean;
  firstOffDurationMinutes?: number;
  firstOffCost?: number;
  isSubcontracted?: boolean;
};

export type EstimateCostInput = {
  quantity: number;
  bom: EstimateBomLine[];
  routing: EstimateRoutingOp[];
};

export type EstimateCostResult = {
  quantity: number;
  setupCost: number;
  firstOffCost: number;
  unitRuntimeCost: number;
  unitBomCost: number;
  totalCost: number;
  bomCost: number;
  routingCost: number;
  bomComponents: { name: string }[];
  routingOperations: {
    name: string;
    displayName: string;
    machineType: string | null;
    firstOffRequired: boolean;
    firstOffDurationMinutes: number;
    firstOffCost: number;
  }[];
  hasBom: boolean;
  hasRouting: boolean;
};

export function computeEstimateCost(input: EstimateCostInput): EstimateCostResult {
  const qty = Math.max(0, Number(input.quantity) || 0);
  const bom = Array.isArray(input.bom) ? input.bom : [];
  const routing = Array.isArray(input.routing) ? input.routing : [];

  let bomVariableTotal = 0;
  const bomComponents: { name: string }[] = [];

  for (const line of bom) {
    const includeCost = line.includeCost !== false;
    const unitPrice = Number(line.unitPrice) || 0;
    const qtyPerUnit = Number(line.qtyPerUnit) || 0;
    const perParent = legacyBomUnitCostPerParent(unitPrice, qtyPerUnit, includeCost);
    bomVariableTotal += perParent * qty;
    bomComponents.push({ name: line.name || "Component" });
  }

  let setupCost = 0;
  let firstOffCost = 0;
  let unitRuntimeCost = 0;
  const routingOperations: EstimateCostResult["routingOperations"] = [];

  for (const r of routing) {
    const hourly = Number(r.hourlyCostPerHour) || 0;
    const setupMin = Number(r.setupTimeMinutes) || 0;
    const runtimePerUnit = Number(r.runtimePerUnitMinutes) || 0;
    const isFoReq = Boolean(r.firstOffRequired);
    const foCostDirect = Number(r.firstOffCost || 0);
    const foDurationMins = Number(r.firstOffDurationMinutes || 0);
    const foCalculated = (foDurationMins / 60) * hourly;
    const opFirstOff = isFoReq ? (foCostDirect > 0 ? foCostDirect : foCalculated) : 0;
    const opSetup = (setupMin / 60) * hourly;
    const opUnitRuntime = (runtimePerUnit / 60) * hourly;

    setupCost += opSetup;
    firstOffCost += opFirstOff;
    unitRuntimeCost += opUnitRuntime;

    const displayName = (r.machineType || r.operationName || "Operation").trim();
    routingOperations.push({
      name: r.operationName || "Operation",
      displayName,
      machineType: r.machineType ?? null,
      firstOffRequired: isFoReq,
      firstOffDurationMinutes: foDurationMins,
      firstOffCost: opFirstOff,
    });
  }

  const roundedSetup = roundMoney2(setupCost);
  const roundedFirstOff = roundMoney2(firstOffCost);
  const roundedUnitRuntime = roundMoney2(unitRuntimeCost);
  const unitBomCost = qty > 0 ? bomVariableTotal / qty : 0;
  const { total: roundedTotal } = computeCalculatorLineAmounts(qty, {
    setupCost: roundedSetup,
    firstOffCost: roundedFirstOff,
    unitRuntimeCost: roundedUnitRuntime,
    bomCostTotal: bomVariableTotal,
  });
  const roundedBomCost = roundMoney2(bomVariableTotal);
  const roundedRoutingCost = roundMoney2(
    roundedSetup + roundedFirstOff + roundedUnitRuntime * qty
  );

  return {
    quantity: qty,
    setupCost: roundedSetup,
    firstOffCost: roundedFirstOff,
    unitRuntimeCost: roundedUnitRuntime,
    unitBomCost,
    totalCost: roundedTotal,
    bomCost: roundedBomCost,
    routingCost: roundedRoutingCost,
    bomComponents,
    routingOperations,
    hasBom: bom.length > 0,
    hasRouting: routing.length > 0,
  };
}

export type MissingCostInput = {
  field: string;
  reason: string;
};

/** Returns missing price/rate fields so the agent can ask — never invent values. */
export function listMissingEstimatePrices(input: {
  bom: EstimateBomLine[];
  routing: EstimateRoutingOp[];
  extractionConfirmed?: boolean;
}): MissingCostInput[] {
  const missing: MissingCostInput[] = [];
  if (!input.extractionConfirmed) {
    missing.push({
      field: "extraction_confirmation",
      reason: "Confirm material, grade, tolerances, and threads before costing",
    });
  }
  (input.bom || []).forEach((b, i) => {
    if (b.includeCost === false) return;
    if (!(Number(b.unitPrice) > 0)) {
      missing.push({
        field: `bom[${i}].unitPrice`,
        reason: `Price needed for BOM line "${b.name || i}"`,
      });
    }
  });
  (input.routing || []).forEach((r, i) => {
    if (!(Number(r.hourlyCostPerHour) > 0) && !r.isSubcontracted) {
      missing.push({
        field: `routing[${i}].hourlyCostPerHour`,
        reason: `Hourly rate needed for operation "${r.operationName || i}"`,
      });
    }
    if (r.isSubcontracted && !(Number(r.hourlyCostPerHour) > 0) && !(Number(r.firstOffCost) > 0)) {
      missing.push({
        field: `routing[${i}].subconCost`,
        reason: `Subcontract cost needed for "${r.operationName || i}"`,
      });
    }
  });
  return missing;
}
