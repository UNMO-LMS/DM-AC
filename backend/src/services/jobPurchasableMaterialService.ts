import { AppDataSource } from "../config/data-source";
import { In, Not } from "typeorm";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Item } from "../entity/Item";
import { BOMExplosionService } from "./bomExplosionService";
import type {
  FreeIssueMaterialLine,
  PurchasableMaterialRequirement,
  PurchasableMaterialSourceType,
} from "../types/purchasableMaterialRequirement";

const CLOSED_JOB_STATUSES = new Set([
  "Completed",
  "Cancelled",
  "Canceled",
  "Shipped",
  "Closed",
]);

export function parseFreeIssueComponentIds(raw: string | null | undefined): Set<number> {
  if (!raw?.trim()) return new Set();
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(
        parsed
          .map((x) => {
            if (typeof x === "number" || typeof x === "string") return Number(x);
            if (x && typeof x === "object") {
              return Number(
                (x as { itemId?: number; componentItemId?: number; id?: number }).itemId ??
                  (x as { componentItemId?: number }).componentItemId ??
                  (x as { id?: number }).id
              );
            }
            return NaN;
          })
          .filter((n) => Number.isFinite(n) && n > 0)
      );
    }
  } catch {
    /* legacy plain-text — ignore */
  }
  return new Set();
}

function itemSourceType(itemType: string | null | undefined): PurchasableMaterialSourceType {
  const t = (itemType || "").toLowerCase();
  if (t.includes("make")) return "make";
  if (t.includes("buy")) return "buy";
  return "buy";
}

function jobNeedsManualMaterialReview(job: SalesOrderItemJob): boolean {
  if (job.is_fully_subcontracted) return false;
  if (job.item?.is_subcontracted) return true;
  if (job.item?.free_issue) return false;
  return false;
}

/**
 * Returns material quantities the Job module considers still purchasable for this job.
 * Owns free-issue exclusion and subcontract material-provided rules.
 */
export async function getPurchasableMaterialRequirements(
  jobId: number
): Promise<PurchasableMaterialRequirement[]> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item", "item.salesOrder"],
  });

  if (!job) return [];
  if (job.job_type !== "Production") return [];
  if (CLOSED_JOB_STATUSES.has(job.status || "")) return [];

  // Fully subcontracted with vendor-sourced material (or undecided): nothing to purchase here.
  // When company provides material, BOM components remain purchasable.
  const sourceType = job.sourceType || (job.is_fully_subcontracted ? "subcontract_full" : null);
  if (sourceType === "subcontract_full" || job.is_fully_subcontracted) {
    if (job.subcontractMaterialProvided !== true) {
      return [];
    }
  }

  const needsManualReview = jobNeedsManualMaterialReview(job);
  const freeIssueIds = parseFreeIssueComponentIds(job.item?.free_issue_components);
  const requirements = new Map<number, PurchasableMaterialRequirement>();

  const addReq = (itemId: number, qty: number, sourceType: PurchasableMaterialSourceType) => {
    if (qty <= 0) return;
    const existing = requirements.get(itemId);
    if (existing) {
      existing.quantity += qty;
      existing.needsManualReview = existing.needsManualReview || needsManualReview;
    } else {
      requirements.set(itemId, {
        itemId,
        quantity: qty,
        needsManualReview,
        sourceType,
      });
    }
  };

  const componentDemand = await BOMExplosionService.explodeBOMForJob(jobId);

  if (componentDemand.length === 0) {
    // Free-issue finished good with no BOM — customer supplies the material; nothing to purchase.
    if (job.item?.free_issue || job.sourceType === "free_issue") return [];
    return [];
  }

  const itemRepo = AppDataSource.getRepository(Item);
  for (const demand of componentDemand) {
    const componentId = demand.componentItemId;
    if (freeIssueIds.has(componentId)) continue;
    if (job.item?.free_issue && job.item.itemId === componentId) continue;

    const component = demand.componentItem ?? (await itemRepo.findOne({ where: { id: componentId } }));
    addReq(componentId, demand.totalDemand, itemSourceType(component?.item_type));
  }

  return Array.from(requirements.values());
}

/** Customer-supplied materials still expected — for KPI visibility only. */
export async function getFreeIssueMaterialLines(jobId: number): Promise<FreeIssueMaterialLine[]> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  if (!job?.item?.free_issue) return [];

  const lines: FreeIssueMaterialLine[] = [];
  const freeIssueIds = parseFreeIssueComponentIds(job.item.free_issue_components);
  const jobQty =
    job.ordered_qty != null ? Number(job.ordered_qty) : Number(job.item.quantity || 1);

  if (freeIssueIds.size > 0) {
    const componentDemand = await BOMExplosionService.explodeBOMForJob(jobId);
    const demandById = new Map(
      componentDemand.map((d) => [d.componentItemId, Number(d.totalDemand) || jobQty])
    );
    for (const itemId of freeIssueIds) {
      lines.push({
        itemId,
        quantity: demandById.get(itemId) ?? jobQty,
        sourceType: "free_issue",
      });
    }
    return lines;
  }

  const componentDemand = await BOMExplosionService.explodeBOMForJob(jobId);
  if (componentDemand.length > 0) {
    for (const demand of componentDemand) {
      lines.push({
        itemId: demand.componentItemId,
        quantity: Number(demand.totalDemand) || jobQty,
        sourceType: "free_issue",
      });
    }
    return lines;
  }

  if (job.item.itemId) {
    lines.push({ itemId: job.item.itemId, quantity: jobQty, sourceType: "free_issue" });
  }

  return lines;
}

/** Open production jobs eligible for purchase planning aggregation. */
export async function listOpenProductionJobsForPlanning(): Promise<SalesOrderItemJob[]> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const jobs = await jobRepo.find({
    where: {
      job_type: "Production" as any,
      status: Not(In(Array.from(CLOSED_JOB_STATUSES))),
    },
    relations: ["item", "item.salesOrder"],
    order: { id: "ASC" },
  });

  return jobs.filter((j) => !CLOSED_JOB_STATUSES.has(j.status || ""));
}
