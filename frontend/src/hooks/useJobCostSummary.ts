import { useMemo } from "react";
import type { JobComponentBreakdown, JobDetail, JobRoutingOperation } from "../types/job.types";
import { isSubcontractLinkedPo, resolveJobSourceType } from "../lib/jobLifecycleRules";

export interface JobCostSummary {
  materialCost: number;
  laborCost: number;
  subcontractCost: number;
  totalCost: number;
  margin: number;
  revenue: number;
  showMaterialCostCard: boolean;
  showLaborCostCard: boolean;
  showTotalCostCard: boolean;
  showMarginCard: boolean;
  showRevenueCard: boolean;
  laborCostEstimateLabel: string;
  hasSubcontractOps: boolean;
}

const minutesToHours = (m: number) => (Number(m) || 0) / 60;

function calcMaterialCost(components: JobComponentBreakdown[] | undefined): number {
  if (!components?.length) return 0;
  return components.reduce((sum, c) => {
    const unit = Number(c.componentPrice) || 0;
    const qty = Number(c.requiredQuantity) || 0;
    return sum + unit * qty;
  }, 0);
}

function opHourlyRate(op: JobRoutingOperation): number {
  const anyOp = op as unknown as Record<string, unknown>;
  return (
    Number(anyOp.hourly_cost_per_hour) ||
    Number(anyOp.hourlyCostPerHour) ||
    Number(anyOp.machineHourlyRate) ||
    Number(anyOp.hourlyCost) ||
    Number(anyOp.machine_hourly_rate) ||
    Number(anyOp.hourly_cost) ||
    0
  );
}

function isSubcontractedOp(op: JobRoutingOperation): boolean {
  const anyOp = op as unknown as Record<string, unknown>;
  return (
    !!op.is_subcontracted ||
    !!anyOp.is_fully_subcontracted ||
    !!op.vendor_id ||
    String(op.machine_type || "").toLowerCase().includes("subcontract")
  );
}

function calcLaborCostFromRouting(job: JobDetail): {
  laborCost: number;
  totalOpsCount: number;
  internalOpsCount: number;
  subcontractOpsCount: number;
} {
  const ops = job.routing_operations || [];
  if (!ops.length) return { laborCost: 0, totalOpsCount: 0, internalOpsCount: 0, subcontractOpsCount: 0 };

  const qty = Number(job.item_quantity ?? job.total_order ?? 1) || 1;
  let internalOpsCount = 0;
  let subcontractOpsCount = 0;

  const laborCost = ops.reduce((sum, op) => {
    if (isSubcontractedOp(op)) {
      subcontractOpsCount++;
      return sum;
    }
    internalOpsCount++;
    const setupMin = Number(op.setup_time ?? (op as unknown as Record<string, unknown>).setupTimeMinutes ?? 0);
    const runPerUnitMin = Number(op.runtime_per_unit ?? (op as unknown as Record<string, unknown>).runtimePerUnitMinutes ?? 0);
    const hours = minutesToHours(setupMin + runPerUnitMin * qty);
    const rate = opHourlyRate(op);
    const foReq = Boolean(op.first_off_required || (op as unknown as Record<string, unknown>).firstOffRequired || (op as unknown as Record<string, unknown>).first_off_required);
    const foCost = Number(op.first_off_cost || (op as unknown as Record<string, unknown>).firstOffCost || (op as unknown as Record<string, unknown>).first_off_cost || 0);
    return sum + hours * rate + (foReq ? foCost : 0);
  }, 0);

  return { laborCost, totalOpsCount: ops.length, internalOpsCount, subcontractOpsCount };
}

function calcLaborCostFromOperationJobs(job: JobDetail): {
  laborCost: number;
  totalOpsCount: number;
  internalOpsCount: number;
  subcontractOpsCount: number;
} {
  const ops = job.operation_jobs || [];
  if (!ops.length) return { laborCost: 0, totalOpsCount: 0, internalOpsCount: 0, subcontractOpsCount: 0 };

  let internalOpsCount = 0;
  let subcontractOpsCount = 0;

  const laborCost = ops.reduce((sum, op) => {
    const isSub =
      !!op.is_fully_subcontracted ||
      !!op.vendor_id ||
      String(op.machine_type || "").toLowerCase().includes("subcontract");
    if (isSub) {
      subcontractOpsCount++;
      return sum;
    }
    internalOpsCount++;
    const setupMin = Number(op.setup_time_minutes ?? 0);
    const runtimeMin = Number(op.runtime_minutes ?? 0);
    const hours = minutesToHours(setupMin + runtimeMin);
    const rate = 30;
    const foReq = Boolean(op.first_off_required || (op as unknown as Record<string, unknown>).firstOffRequired);
    const foCost = Number((op as any).first_off_cost || (op as any).firstOffCost || 0);
    return sum + hours * rate + (foReq ? foCost : 0);
  }, 0);

  return { laborCost, totalOpsCount: ops.length, internalOpsCount, subcontractOpsCount };
}

function calcSubcontractCost(job: JobDetail): number {
  const pos = (job.job_linked_purchase_orders || (job as unknown as Record<string, unknown>).linked_purchase_orders || []) as Array<Record<string, unknown>>;
  if (!pos.length) return 0;
  return pos.reduce((sum, po) => {
    if (!isSubcontractLinkedPo(po as any) || po.is_blank_po || Boolean((po as any).customer_name) || Boolean((po as any).customerId) || Boolean((po as any).customer_id)) {
      return sum;
    }
    const direct =
      Number(po.total_cost) ||
      Number(po.total) ||
      Number(po.total_amount) ||
      Number(po.subtotal) ||
      0;
    if (direct > 0) return sum + direct;
    const itemsTotal = Number(po.items_total ?? po.itemsTotal ?? 0);
    if (itemsTotal > 0) {
      const discount = Number(po.discount ?? 0);
      const tax = Number(po.tax ?? 0);
      const shipping = Number(po.shipping_cost ?? po.shippingCost ?? 0);
      return sum + Math.max(0, itemsTotal - discount + tax + shipping);
    }
    return sum;
  }, 0);
}

function calcRevenue(job: JobDetail): number {
  const qty = Number(job.item_quantity ?? job.total_order ?? 0) || 0;
  const price = Number((job as unknown as Record<string, unknown>).item_price ?? (job as unknown as Record<string, unknown>).itemPrice ?? 0) || 0;
  return Number(job.revenue) || price * qty;
}

export function useJobCostSummary(job: JobDetail | null): JobCostSummary {
  return useMemo(() => {
    if (!job) {
      return {
        materialCost: 0,
        laborCost: 0,
        subcontractCost: 0,
        totalCost: 0,
        margin: 0,
        revenue: 0,
        showMaterialCostCard: false,
        showLaborCostCard: false,
        showTotalCostCard: false,
        showMarginCard: false,
        showRevenueCard: false,
        laborCostEstimateLabel: "From routing / machines",
        hasSubcontractOps: false,
      };
    }

    const sourceType = resolveJobSourceType(job);

    const isFullySubcontracted = sourceType === "subcontract_full" || !!job.is_fully_subcontracted;
    const isFreeIssueMaterial = sourceType === "free_issue" || !!job.item?.free_issue;

    // When item is reserved completely from warehouse, show all cards
    const showMaterialCostCard = !isFullySubcontracted && !isFreeIssueMaterial;
    const showLaborCostCard = !isFullySubcontracted;

    const hasBomDefined = Array.isArray(job.component_breakdown);
    let materialCost = 0;
    if (showMaterialCostCard) {
      if (hasBomDefined) {
        // If BOM array exists (even if empty []), strictly sum BOM components
        materialCost = calcMaterialCost(job.component_breakdown);
      } else if (Number(job.materialCostActual || (job as any).material_cost_actual || 0) > 0) {
        materialCost = Number(job.materialCostActual || (job as any).material_cost_actual);
      }
    }

    const routingRes = calcLaborCostFromRouting(job);
    const opJobsRes = calcLaborCostFromOperationJobs(job);
    const apiLabor = Number(job.laborCostEstimated) || 0;
    const actualLabor = Number(job.laborCostActual || (job as any).labor_cost_actual || 0);

    const estimatedLabor =
      routingRes.laborCost > 0 ? routingRes.laborCost : apiLabor > 0 ? apiLabor : opJobsRes.laborCost;
    const laborCostVal = actualLabor > 0 ? actualLabor : estimatedLabor;

    const laborCost = showLaborCostCard ? laborCostVal : 0;
    const subcontractCost = calcSubcontractCost(job);

    const hasSubcontractOps = routingRes.subcontractOpsCount > 0 || opJobsRes.subcontractOpsCount > 0;
    let laborCostEstimateLabel =
      actualLabor > 0 ? "From actual shop-floor time" : "From routing / machines";

    if (hasSubcontractOps && showLaborCostCard) {
      const internalCount = routingRes.internalOpsCount || opJobsRes.internalOpsCount;
      const subCount = routingRes.subcontractOpsCount || opJobsRes.subcontractOpsCount;
      laborCostEstimateLabel = `Internal ops (${internalCount} company op${internalCount === 1 ? "" : "s"}, ${subCount} subcontracted excluded)`;
    }

    const totalCost = isFullySubcontracted
      ? subcontractCost
      : materialCost + laborCost + subcontractCost;
    const revenue = calcRevenue(job);
    const rawMargin = revenue - totalCost;
    const margin = Math.abs(rawMargin) < 0.0001 ? 0 : rawMargin;

    const showTotalCostCard = !isFullySubcontracted;
    const showMarginCard = true;
    const showRevenueCard = !isFullySubcontracted;

    return {
      materialCost,
      laborCost,
      subcontractCost,
      totalCost,
      margin,
      revenue,
      showMaterialCostCard,
      showLaborCostCard,
      showTotalCostCard,
      showMarginCard,
      showRevenueCard,
      laborCostEstimateLabel,
      hasSubcontractOps,
    };
  }, [job]);
}
