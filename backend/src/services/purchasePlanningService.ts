import { AppDataSource } from "../config/data-source";
import { In, IsNull } from "typeorm";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import {
  getFreeIssueMaterialLines,
  getPurchasableMaterialRequirements,
  listOpenProductionJobsForPlanning,
} from "./jobPurchasableMaterialService";

export interface LinkedSalesOrderDemand {
  soId: number;
  soNumber: string;
  jobId: number;
  jobNumber: string | null;
  requiredQty: number;
  requiredByDate: string | null;
  needsManualReview?: boolean;
}

export interface DemandLine {
  itemId: number;
  itemName: string;
  itemSubtitle: string | null;
  itemImage: string | null;
  /** Catalog type e.g. Buy Only, Make Sell */
  itemType: string | null;
  /** purchase = order from vendor; manufacture = produce in-house */
  procurementAction: "purchase" | "manufacture";
  sourceType: "buy" | "make" | "subcontract" | "free_issue";
  unitCost: number;
  totalRequiredQty: number;
  onHandQty: number;
  reservedQty: number;
  incomingQty: number;
  netRequiredQty: number;
  linkedSalesOrders: LinkedSalesOrderDemand[];
  isBatchable: boolean;
  needsManualReview: boolean;
  agentInsight: string;
}

export interface DemandAggregationResult {
  demandLines: DemandLine[];
  stats: {
    totalNetValue: number;
    batchableCount: number;
    freeIssuePendingCount: number;
    subcontractedJobCount: number;
    batchWindowDays: number;
    buyMaterialCount: number;
    makeMaterialCount: number;
    coveredCount: number;
    shortfallCount: number;
  };
  agentSummary: string;
}

const DEFAULT_BATCH_WINDOW_DAYS = 21;
/** Cap at 6 months — large / monthly orders still share one bulk buy window. */
export const MAX_BATCH_WINDOW_DAYS = 183;

function clampBatchWindowDays(raw: number | undefined | null): number {
  if (raw == null || !Number.isFinite(raw) || raw <= 0) {
    const envRaw = Number(process.env.PURCHASE_PLANNING_BATCH_WINDOW_DAYS);
    return Number.isFinite(envRaw) && envRaw > 0
      ? Math.min(Math.floor(envRaw), MAX_BATCH_WINDOW_DAYS)
      : DEFAULT_BATCH_WINDOW_DAYS;
  }
  return Math.min(Math.max(1, Math.floor(raw)), MAX_BATCH_WINDOW_DAYS);
}

function procurementActionFromItemType(itemType: string | null | undefined): "purchase" | "manufacture" {
  const t = (itemType || "").toLowerCase();
  if (t.includes("make")) return "manufacture";
  return "purchase";
}

function buildAgentInsight(
  line: Omit<DemandLine, "agentInsight">,
  windowDays: number
): string {
  const parts: string[] = [];
  const distinctSos = new Set(line.linkedSalesOrders.map((o) => o.soId).filter(Boolean)).size;
  const distinctJobs = new Set(line.linkedSalesOrders.map((o) => o.jobId).filter(Boolean)).size;

  if (line.procurementAction === "manufacture") {
    parts.push(`Manufacture in-house (${line.itemType || "Make item"})`);
  } else {
    parts.push(`Purchase from vendor (${line.itemType || "Buy material"})`);
  }

  if (line.netRequiredQty <= 0) {
    parts.push("stock and incoming POs cover current job demand");
  } else {
    parts.push(
      `shortfall of ${line.netRequiredQty} units after ${line.onHandQty} on hand and ${line.incomingQty} incoming`
    );
  }

  if (line.isBatchable) {
    parts.push(
      `bulk opportunity: same material on ${distinctJobs} job${distinctJobs === 1 ? "" : "s"} / ${distinctSos} sales order${distinctSos === 1 ? "" : "s"} within ${windowDays} days — consolidate into one buy`
    );
  } else if (distinctJobs > 0) {
    parts.push(
      `needed by ${distinctJobs} job${distinctJobs === 1 ? "" : "s"} across ${distinctSos || 1} sales order${distinctSos === 1 ? "" : "s"}`
    );
  }

  if (line.needsManualReview) {
    parts.push("manual review recommended (partial subcontract on a linked job)");
  }

  return parts.join(" · ");
}

function resolveRequiredByDate(job: {
  item?: {
    ship_by_date?: string | null;
    delivery_due_date?: string | null;
    production_due_date?: string | null;
  } | null;
  due_date?: string | null;
}): string | null {
  return (
    job.item?.ship_by_date ||
    job.item?.delivery_due_date ||
    job.item?.production_due_date ||
    job.due_date ||
    null
  );
}

/**
 * Batchable = same BOM material needed on 2+ jobs OR 2+ sales orders
 * with at least one pair whose required-by dates fall within the window.
 * (We do NOT require every linked job to sit inside one span — monthly
 * orders over 6 months still batch within any local cluster.)
 */
export function isBatchable(
  linkedOrders: LinkedSalesOrderDemand[],
  windowDays: number
): boolean {
  const distinctSOs = new Set(linkedOrders.map((o) => o.soId).filter((id) => id > 0));
  const distinctJobs = new Set(linkedOrders.map((o) => o.jobId).filter((id) => id > 0));
  if (distinctSOs.size < 2 && distinctJobs.size < 2) return false;

  const dated = linkedOrders
    .map((o) => ({
      soId: o.soId,
      jobId: o.jobId,
      t: o.requiredByDate ? new Date(String(o.requiredByDate)).getTime() : NaN,
    }))
    .filter((o) => Number.isFinite(o.t));

  // No usable dates → multi-job / multi-SO demand is still a bulk opportunity
  if (dated.length < 2) return true;

  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  for (let i = 0; i < dated.length; i++) {
    for (let j = i + 1; j < dated.length; j++) {
      const a = dated[i];
      const b = dated[j];
      const differentSo = a.soId > 0 && b.soId > 0 && a.soId !== b.soId;
      const differentJob = a.jobId > 0 && b.jobId > 0 && a.jobId !== b.jobId;
      if (!differentSo && !differentJob) continue;
      if (Math.abs(a.t - b.t) <= windowMs) return true;
    }
  }
  return false;
}

async function sumReceivedByPoLine(): Promise<Map<number, number>> {
  const griRepo = AppDataSource.getRepository(GoodsReceiptItem);
  const rows = await griRepo
    .createQueryBuilder("gri")
    .select("gri.poItemId", "poItemId")
    .addSelect("COALESCE(SUM(gri.receivedQty), 0)", "total")
    .where("gri.poItemId IS NOT NULL")
    .groupBy("gri.poItemId")
    .getRawMany();

  const map = new Map<number, number>();
  for (const row of rows) {
    const id = Number(row.poItemId);
    if (id) map.set(id, Number(row.total) || 0);
  }
  return map;
}

async function getIncomingPOQty(itemId: number, receivedByPoLine: Map<number, number>): Promise<number> {
  const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
  const lines = await poItemRepo
    .createQueryBuilder("poi")
    .innerJoin("poi.purchaseOrder", "po")
    .where("poi.itemId = :itemId", { itemId })
    .andWhere("po.status IN (:...statuses)", {
      statuses: ["Ordered", "Partially Received", "Approved"],
    })
    .getMany();

  let incoming = 0;
  for (const poi of lines) {
    const ordered = Number(poi.orderQuantity || 0);
    const received = receivedByPoLine.get(poi.id) || 0;
    incoming += Math.max(0, ordered - received);
  }
  return incoming;
}

async function getOnHandAndReserved(itemId: number): Promise<{ onHand: number; reserved: number }> {
  const inventoryRepo = AppDataSource.getRepository(ItemInventory);
  const inv = await inventoryRepo.findOne({
    where: { itemId, locationId: IsNull() },
  });
  return {
    onHand: Number(inv?.quantityOnHand || 0),
    reserved: Number(inv?.quantityReserved || 0),
  };
}

export async function computeDemandAggregation(options?: {
  batchWindowDays?: number;
}): Promise<DemandAggregationResult> {
  const windowDays = clampBatchWindowDays(options?.batchWindowDays);
  const openJobs = await listOpenProductionJobsForPlanning();
  const itemRepo = AppDataSource.getRepository(Item);
  const receivedByPoLine = await sumReceivedByPoLine();

  type Acc = {
    itemId: number;
    totalRequiredQty: number;
    sourceType: DemandLine["sourceType"];
    needsManualReview: boolean;
    linkedSalesOrders: LinkedSalesOrderDemand[];
  };

  const demandMap = new Map<number, Acc>();
  let freeIssuePendingCount = 0;
  let subcontractedJobCount = 0;

  for (const job of openJobs) {
    if (job.is_fully_subcontracted || job.sourceType === "subcontract_full") {
      subcontractedJobCount++;
      // Vendor-sourced (or undecided) subcontract: no purchasable demand from this job.
      // Company-provided material: still aggregate BOM requirements below.
      if (job.subcontractMaterialProvided !== true) {
        continue;
      }
    }

    const so = job.item?.salesOrder;
    const soId = so?.id ?? 0;
    const soNumber = so?.sales_order_number || (soId ? `SO-${soId}` : "Unlinked");
    const requiredByDate = resolveRequiredByDate(job);

    const freeIssueLines = await getFreeIssueMaterialLines(job.id);
    if (freeIssueLines.length > 0) {
      const pendingQty = Math.max(
        0,
        Number(job.ordered_qty ?? job.item?.quantity ?? 0) - Number(job.item?.received_qty ?? 0)
      );
      if (pendingQty > 0) freeIssuePendingCount += 1;
    }

    const requirements = await getPurchasableMaterialRequirements(job.id);
    for (const req of requirements) {
      const existing = demandMap.get(req.itemId) ?? {
        itemId: req.itemId,
        totalRequiredQty: 0,
        sourceType: (req.sourceType || "buy") as DemandLine["sourceType"],
        needsManualReview: false,
        linkedSalesOrders: [],
      };

      existing.totalRequiredQty += req.quantity;
      existing.needsManualReview = existing.needsManualReview || !!req.needsManualReview;
      if (req.sourceType === "make") existing.sourceType = "make";

      // Always link the job so same material across jobs can be batchable
      // (even when finished goods / SOs differ).
      existing.linkedSalesOrders.push({
        soId,
        soNumber,
        jobId: job.id,
        jobNumber: job.job_number,
        requiredQty: req.quantity,
        requiredByDate,
        needsManualReview: req.needsManualReview,
      });

      demandMap.set(req.itemId, existing);
    }
  }

  const itemIds = Array.from(demandMap.keys());
  const items =
    itemIds.length > 0
      ? await itemRepo.find({ where: { id: In(itemIds) } })
      : [];
  const itemById = new Map(items.map((i) => [i.id, i]));

  const demandLines: DemandLine[] = [];

  for (const acc of demandMap.values()) {
    const item = itemById.get(acc.itemId);
    const { onHand, reserved } = await getOnHandAndReserved(acc.itemId);
    const incomingQty = await getIncomingPOQty(acc.itemId, receivedByPoLine);
    const netRequiredQty = Math.max(0, acc.totalRequiredQty - onHand - incomingQty);
    const itemType = item?.item_type ?? null;
    const procurementAction = procurementActionFromItemType(itemType);

    const baseLine = {
      itemId: acc.itemId,
      itemName: item?.itemName || `Item #${acc.itemId}`,
      itemSubtitle: item?.itemSubtitle ?? null,
      itemImage: item?.itemImage ?? null,
      itemType,
      procurementAction,
      sourceType: acc.sourceType,
      unitCost: Number(item?.perUnitPrice || 0),
      totalRequiredQty: acc.totalRequiredQty,
      onHandQty: onHand,
      reservedQty: reserved,
      incomingQty,
      netRequiredQty,
      linkedSalesOrders: acc.linkedSalesOrders,
      isBatchable: isBatchable(acc.linkedSalesOrders, windowDays),
      needsManualReview: acc.needsManualReview,
    };

    demandLines.push({
      ...baseLine,
      agentInsight: buildAgentInsight(baseLine, windowDays),
    });
  }

  demandLines.sort((a, b) => {
    if (a.isBatchable !== b.isBatchable) return a.isBatchable ? -1 : 1;
    return b.netRequiredQty - a.netRequiredQty || a.itemName.localeCompare(b.itemName);
  });

  const totalNetValue = demandLines.reduce(
    (sum, l) => sum + l.netRequiredQty * l.unitCost,
    0
  );
  const batchableCount = demandLines.filter((l) => l.isBatchable && l.netRequiredQty > 0).length;
  const buyMaterialCount = demandLines.filter((l) => l.procurementAction === "purchase").length;
  const makeMaterialCount = demandLines.filter((l) => l.procurementAction === "manufacture").length;
  const coveredCount = demandLines.filter((l) => l.netRequiredQty <= 0).length;
  const shortfallCount = demandLines.filter((l) => l.netRequiredQty > 0).length;

  const agentSummary =
    demandLines.length === 0
      ? "No open production jobs are requesting purchasable materials right now. Demand appears when jobs are Active/In Progress and have BOM components that are not free-issue or fully subcontracted."
      : `Tracking ${demandLines.length} material${demandLines.length === 1 ? "" : "s"} from open jobs (batch window ${windowDays} days / ~${Math.round(windowDays / 30)} mo): ${buyMaterialCount} to purchase, ${makeMaterialCount} to manufacture. ${shortfallCount} need action (${batchableCount} batchable across multiple jobs/SOs). Net purchase exposure ≈ £${totalNetValue.toLocaleString("en-GB", { maximumFractionDigits: 0 })}.`;

  return {
    demandLines,
    stats: {
      totalNetValue: Number(totalNetValue.toFixed(2)),
      batchableCount,
      freeIssuePendingCount,
      subcontractedJobCount,
      batchWindowDays: windowDays,
      buyMaterialCount,
      makeMaterialCount,
      coveredCount,
      shortfallCount,
    },
    agentSummary,
  };
}
