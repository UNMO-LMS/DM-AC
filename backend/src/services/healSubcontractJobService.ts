import { Not } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import {
  buildSubcontractVendorSourcedNote,
  deriveJobSourceType,
} from "../types/jobSourceType";
import { isLineSubcontracted, resolveSubcontractPersistence } from "../utils/subcontractFlags";
import { resolveSubcontractVendor } from "../utils/resolveSubcontractVendor";

function isOperationJob(job: SalesOrderItemJob): boolean {
  return (
    job.job_type === "Scheduling" &&
    String(job.job_notes || "").includes("Operation:")
  );
}

function isTerminalStatus(status: string | null | undefined): boolean {
  const s = String(status || "").toLowerCase();
  return (
    s.includes("complet") ||
    s.includes("cancel") ||
    s.includes("closed") ||
    s === "done"
  );
}

async function isHybridSubcontractJob(
  job: SalesOrderItemJob,
  item: SalesOrderItem,
  catalogItemType: string | null,
  jobRepo: ReturnType<typeof AppDataSource.getRepository<SalesOrderItemJob>>
): Promise<boolean> {
  const mode = String((item as any).pricing_mode || "").toLowerCase();
  if (mode === "subcon") return false;
  if (String(catalogItemType || "") === "Buy/Outsource (Subcontract)") return false;
  const productionJobId = job.parentJobId || job.id;
  const ops = await jobRepo.find({ where: { parentJobId: productionJobId } });
  return ops.some((op) => {
    const status = String(op.status || "").toLowerCase();
    if (status.includes("cancel") || status.includes("subcontract")) return false;
    return !op.is_fully_subcontracted;
  });
}

/**
 * Heal jobs created before subcontract flag sync: SO line is subcon but job still
 * has standard_manufacture UI (allocation, BOM, routing ops, etc.).
 */
export async function healSubcontractJobIfNeeded(
  job: SalesOrderItemJob,
  opts?: { persist?: boolean }
): Promise<boolean> {
  const persist = opts?.persist !== false;
  if (!job?.item?.id) return false;

  const soiRepo = AppDataSource.getRepository(SalesOrderItem);
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

  let item = job.item;
  if (!item.pricing_mode && item.id) {
    const fresh = await soiRepo.findOne({ where: { id: item.id } });
    if (fresh) item = fresh;
  }

  let catalogItemType: string | null = null;
  if (item.itemId) {
    const catalog = await AppDataSource.getRepository(Item).findOne({
      where: { id: Number(item.itemId) },
      select: ["id", "item_type"],
    });
    catalogItemType = catalog?.item_type ?? null;
  }

  const lineSubcontracted = isLineSubcontracted({
    is_subcontracted: !!item.is_subcontracted,
    pricing_mode: (item as any).pricing_mode,
    item_type: catalogItemType,
  });

  if (!lineSubcontracted) return false;

  // Hybrid routing (some operations in-house, some outsourced): subcontracting one operation
  // flags the SO line is_subcontracted without pricing_mode "subcon". That is NOT a full
  // subcontract — never convert the job, cancel its in-house operations or re-price the line.
  if (await isHybridSubcontractJob(job, item, catalogItemType, jobRepo)) return false;

  let changed = false;

  const flags = resolveSubcontractPersistence({
    is_subcontracted: item.is_subcontracted,
    pricing_mode: (item as any).pricing_mode,
    item_type: catalogItemType,
  });
  if (
    persist &&
    (item.is_subcontracted !== flags.is_subcontracted ||
      (item as any).pricing_mode !== flags.pricing_mode)
  ) {
    item.is_subcontracted = flags.is_subcontracted;
    (item as any).pricing_mode = flags.pricing_mode;
    await soiRepo.save(item);
    job.item = item;
    changed = true;
  }

  let parentJob: SalesOrderItemJob | null = null;
  if (job.parentJobId) {
    try {
      parentJob = await jobRepo.findOne({ where: { id: job.parentJobId } });
    } catch {
      /* ignore */
    }
  }

  const effectiveJob = parentJob || job;
  const inHouseProduced = Math.max(
    0,
    Number(effectiveJob.produced_qty || 0),
    Number(job.produced_qty || 0),
    Number((effectiveJob as any).in_house_produced_qty || 0)
  );
  const totalOrder = Number(item.quantity || effectiveJob.ordered_qty || 0);
  const isPartialSubcontract = inHouseProduced > 0 && (totalOrder <= 0 || inHouseProduced < totalOrder);

  if (isPartialSubcontract) {
    if (job.is_fully_subcontracted) {
      job.is_fully_subcontracted = false;
      changed = true;
    }
    if (job.sourceType === "subcontract_full") {
      job.sourceType = "standard_manufacture";
      changed = true;
    }
    if (changed && persist) {
      await jobRepo.save(job);
    }
    return changed;
  }

  if (isOperationJob(job)) {
    if (lineSubcontracted && persist && !isTerminalStatus(job.status)) {
      job.status = "Cancelled";
      job.job_notes = job.job_notes
        ? `${job.job_notes}\n\n[Auto] Cancelled — sales order line is fully subcontracted.`
        : "[Auto] Cancelled — sales order line is fully subcontracted.";
      await jobRepo.save(job);
      return true;
    }
    return false;
  }

  const needsHeal =
    !job.is_fully_subcontracted || job.sourceType !== "subcontract_full";

  const lineQty = Number(item.quantity || 0);
  const reserveQty = Number(item.reserve_qty || 0);
  const isPartialLine = reserveQty > 0 && lineQty > 0 && reserveQty < lineQty;
  if (
    lineQty > 0 &&
    !isPartialLine &&
    !isOperationJob(job) &&
    Number(job.ordered_qty || 0) !== lineQty
  ) {
    job.ordered_qty = lineQty;
    changed = true;
  }

  if (!needsHeal) {
    if (persist) {
      if (changed) await jobRepo.save(job);
      const cancelledOps = await cancelStrayOperationJobsForLine(jobRepo, item.id, job.id);
      if (cancelledOps > 0) changed = true;
    }
    return changed;
  }

  if (!job.is_fully_subcontracted) {
    job.is_fully_subcontracted = true;
    job.fully_subcontracted_at = job.fully_subcontracted_at || new Date();
    changed = true;
  }

  if (job.sourceType !== "subcontract_full") {
    job.sourceType = "subcontract_full";
    changed = true;
  }

  const vendorResolution = await resolveSubcontractVendor(item, job, { persist });
  if (vendorResolution.vendorId && Number(job.vendor_id || 0) !== vendorResolution.vendorId) {
    job.vendor_id = vendorResolution.vendorId;
    changed = true;
  }

  const freeIssuePending =
    !!item.free_issue &&
    Number(item.received_qty || 0) < Math.max(1, lineQty || Number(job.ordered_qty || 0));

  if (
    !isTerminalStatus(job.status) &&
    !job.inventory_reserved_at &&
    !String(job.job_notes || "").includes("Awaiting reservation")
  ) {
    const nextStatus = freeIssuePending ? "Waiting for Free Issue Material" : "Subcontracted Work";
    if (job.status !== nextStatus) {
      job.status = nextStatus;
      changed = true;
    }
  }

  const notes = String(job.job_notes || "").toLowerCase();
  if (
    !notes.includes("fully subcontracted") &&
    !notes.includes("vendor sources their own material")
  ) {
    const note = buildSubcontractVendorSourcedNote();
    job.job_notes = job.job_notes ? `${job.job_notes}\n\n${note}` : note;
    changed = true;
  }

  if (persist) {
    if (changed) {
      await jobRepo.save(job);
    }
    const cancelledOps = await cancelStrayOperationJobsForLine(jobRepo, item.id, job.id);
    if (cancelledOps > 0) changed = true;
  }

  return changed;
}

async function cancelStrayOperationJobsForLine(
  jobRepo: ReturnType<typeof AppDataSource.getRepository<SalesOrderItemJob>>,
  salesOrderItemId: number,
  parentJobId: number
): Promise<number> {
  const ops = await jobRepo.find({
    where: {
      item: { id: salesOrderItemId } as any,
      job_type: "Scheduling" as any,
      id: Not(parentJobId),
    },
  });

  let count = 0;
  for (const op of ops) {
    if (!isOperationJob(op)) continue;
    if (isTerminalStatus(op.status)) continue;
    op.status = "Cancelled";
    op.job_notes = op.job_notes
      ? `${op.job_notes}\n\n[Auto] Cancelled — sales order line is fully subcontracted.`
      : "[Auto] Cancelled — sales order line is fully subcontracted.";
    await jobRepo.save(op);
    count++;
  }
  return count;
}

/** Heal all parent jobs on a sales order when SO lines are subcontracted. */
export async function healSubcontractJobsForSalesOrder(salesOrderId: number): Promise<number> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const jobs = await jobRepo
    .createQueryBuilder("job")
    .innerJoinAndSelect("job.item", "item")
    .where("item.sales_order_id = :id", { id: salesOrderId })
    .andWhere("job.parentJobId IS NULL")
    .getMany();

  let healed = 0;
  for (const job of jobs) {
    if (isOperationJob(job)) continue;
    const ok = await healSubcontractJobIfNeeded(job, { persist: true });
    if (ok) healed++;
    if (job.is_fully_subcontracted || job.sourceType === "subcontract_full") {
      try {
        const { ensureFullySubcontractSchedulingForJob } = await import(
          "./fullySubcontractSchedulingService"
        );
        await ensureFullySubcontractSchedulingForJob(AppDataSource.manager, job.id);
      } catch {
        /* non-critical */
      }
    }
  }
  return healed;
}

export function resolveEffectiveJobSourceType(job: SalesOrderItemJob): ReturnType<typeof deriveJobSourceType> {
  const item = job.item;
  const mode = String((item as any)?.fulfillment_mode || (job as any).fulfillmentMode || "").toUpperCase();
  const reserveQty = Number(item?.reserve_qty || (job as any).reserve_qty || 0);
  const qty = Number(item?.quantity || job.ordered_qty || 0);
  const notes = String(job.job_notes || "");
  const isPartialLineStock =
    mode === "PARTIAL_STOCK" || (reserveQty > 0 && qty > 0 && reserveQty < qty);
  if (
    isPartialLineStock ||
    /^\d+ units reserved from warehouse\./m.test(notes) ||
    notes.includes(" units to be subcontracted")
  ) {
    return "reserved_partial";
  }

  const isStockReserved =
    job.sourceType === "reserved" ||
    mode === "STOCK_RESERVED" ||
    (reserveQty > 0 && qty > 0 && reserveQty >= qty) ||
    notes.includes("Job completed — reserved from warehouse") ||
    notes.includes("Fulfilled using Warehouse Stock");

  if (isStockReserved) {
    return "reserved";
  }

  const lineSubcontracted = item
    ? isLineSubcontracted({
        is_subcontracted: !!item.is_subcontracted,
        pricing_mode: (item as any).pricing_mode,
      })
    : false;

  const inHouseProduced = Math.max(
    0,
    Number(job.produced_qty || 0),
    Number((job as any).in_house_produced_qty || 0)
  );

  // Persisted full-subcontract flags win: on a full subcontract, produced_qty is the VENDOR's
  // output (set when the subcontract GRN is received), not in-house work. The heal service
  // clears both flags for genuine partial/hybrid jobs, so they are reliable here.
  if (job.is_fully_subcontracted && job.sourceType === "subcontract_full") {
    return "subcontract_full";
  }

  // If in-house units were completed, this is a partial/hybrid subcontract, not subcontract_full
  if (inHouseProduced > 0) {
    if (job.sourceType && job.sourceType !== "subcontract_full") {
      return job.sourceType as any;
    }
    return "standard_manufacture";
  }

  if (job.is_fully_subcontracted || job.sourceType === "subcontract_full" || lineSubcontracted) {
    return "subcontract_full";
  }

  return deriveJobSourceType({
    freeIssue: !!item?.free_issue,
    fulfillmentMode: item?.fulfillment_mode,
    reserveQty: Number(item?.reserve_qty || 0),
    soQuantity: Number(item?.quantity || job.ordered_qty || 0),
    isFullySubcontracted: !!job.is_fully_subcontracted,
    isLineSubcontracted: lineSubcontracted,
  });
}
