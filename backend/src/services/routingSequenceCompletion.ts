import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { extractOperationSequence } from "./machinistRoutingLockService";

function isCompletedStatus(status?: string | null): boolean {
  const s = String(status || "").toLowerCase().trim();
  if (s.includes("partial")) return false;
  return s.includes("complet") || s === "done" || s === "closed";
}

export function sortRoutingOperationJobs<T extends { job_notes?: string | null; job_number?: string | null; id?: number }>(
  opJobs: T[]
): T[] {
  return [...opJobs].sort(
    (a, b) =>
      extractOperationSequence(a.job_notes ?? null, a.job_number ?? null) -
      extractOperationSequence(b.job_notes ?? null, b.job_number ?? null)
  );
}

/**
 * Units that finished the entire routing chain (final operation / parent finished goods).
 * WIP on earlier ops from switch does not count.
 */
export function countUnitsCompletedFullRoutingSequence(
  productionJob: {
    produced_qty?: number | null;
    ordered_qty?: number | null;
    item?: { quantity?: number | null; reserve_qty?: number | null } | null;
  },
  opJobs: Array<{
    job_notes?: string | null;
    job_number?: string | null;
    produced_qty?: number | null;
    status?: string | null;
  }>
): number {
  const fromParent = Math.max(0, Number(productionJob.produced_qty || 0));
  const sorted = sortRoutingOperationJobs(opJobs);
  if (!sorted.length) return fromParent;
  const finalOp = sorted[sorted.length - 1];
  const fromFinal = Math.max(0, Number(finalOp.produced_qty || 0));
  const isSubcontracted = Boolean((productionJob as any).is_fully_subcontracted) || (productionJob as any).sourceType === "subcontract_full";
  if (isSubcontracted && fromFinal > 0) return fromFinal;
  return Math.max(fromParent, fromFinal);
}

export function orderedProduceQuantity(productionJob: {
  ordered_qty?: number | null;
  item?: { quantity?: number | null; reserve_qty?: number | null } | null;
}): number {
  const soQty = Number(productionJob.item?.quantity ?? productionJob.ordered_qty ?? 0);
  const reserveQty = Number(productionJob.item?.reserve_qty ?? 0);
  return Math.max(0, Number(productionJob.ordered_qty ?? Math.max(0, soQty - reserveQty)));
}

/**
 * Best estimate of units already manufactured in-house (any op or parent FG),
 * capped at the produce order qty. Used for subcontract PO remainder.
 */
export function inHouseManufacturedQuantity(
  productionJob: {
    produced_qty?: number | null;
    ordered_qty?: number | null;
    item?: { quantity?: number | null; reserve_qty?: number | null } | null;
  },
  opJobs: Array<{
    job_notes?: string | null;
    job_number?: string | null;
    produced_qty?: number | null;
    status?: string | null;
  }>
): number {
  const orderedProduce = orderedProduceQuantity(productionJob);
  if (orderedProduce <= 0) return 0;
  const routingOps = opJobs.filter((op) => op.job_notes?.includes("Operation:"));
  const parentFg = Math.max(0, Number(productionJob.produced_qty || 0));
  const routingComplete = countUnitsCompletedFullRoutingSequence(productionJob, routingOps);
  const isSubcontracted = Boolean((productionJob as any).is_fully_subcontracted) || (productionJob as any).sourceType === "subcontract_full";
  const inHouse = isSubcontracted && routingComplete > 0 ? routingComplete : Math.max(parentFg, routingComplete);
  return Math.min(orderedProduce, inHouse);
}

/** Qty still eligible to subcontract (not finished through full routing). */
export function computeSubcontractEligibleQuantity(
  productionJob: {
    produced_qty?: number | null;
    ordered_qty?: number | null;
    item?: { quantity?: number | null; reserve_qty?: number | null } | null;
  },
  opJobs: Array<{
    job_notes?: string | null;
    job_number?: string | null;
    produced_qty?: number | null;
    status?: string | null;
  }>
): number {
  const orderedProduce = orderedProduceQuantity(productionJob);
  const inHouse = inHouseManufacturedQuantity(productionJob, opJobs);
  return Math.max(0, orderedProduce - inHouse);
}

export function computeSubcontractUiState(
  productionJob: SalesOrderItemJob,
  opJobs: SalesOrderItemJob[]
): {
  units_completed_full_routing_sequence: number;
  subcontract_eligible_qty: number;
  subcontract_toggle_available: boolean;
  routing_all_operations_complete: boolean;
} {
  const routingOps = opJobs.filter((op) => op.job_notes?.includes("Operation:"));
  const orderedProduce = orderedProduceQuantity(productionJob);
  const units_completed_full_routing_sequence = countUnitsCompletedFullRoutingSequence(
    productionJob,
    routingOps
  );
  const subcontract_eligible_qty = computeSubcontractEligibleQuantity(productionJob, routingOps);
  const routing_all_operations_complete =
    routingOps.length > 0 && routingOps.every((op) => isCompletedStatus(op.status));
  const fullyProducedThroughRouting =
    orderedProduce > 0 && units_completed_full_routing_sequence >= orderedProduce;
  const subcontract_toggle_available =
    !productionJob.is_fully_subcontracted &&
    productionJob.sourceType !== "subcontract_full" &&
    !(routing_all_operations_complete && fullyProducedThroughRouting);

  return {
    units_completed_full_routing_sequence,
    subcontract_eligible_qty,
    subcontract_toggle_available,
    routing_all_operations_complete,
  };
}
