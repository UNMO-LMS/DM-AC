import type { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { parseFreeIssueComponentIds } from "./jobPurchasableMaterialService";
import { subconJobAudit } from "./subconJobAuditLog";

export type WarehouseAllocationContext = {
  /** Allocating on-hand stock with no GRN batch */
  unbatchedOnHand?: boolean;
  /** Catalog item being allocated */
  catalogItemId?: number;
};

function lineIsSubcontracted(job: SalesOrderItemJob): boolean {
  const item = job.item as any;
  if (!item) return false;
  const mode = String(item.pricing_mode || item.pricingMode || "").toLowerCase();
  if (mode === "subcon") return true;
  // is_subcontracted with a non-subcon pricing mode (calculator/manual/temporary) is the marker a
  // hybrid routing leaves when one operation is outsourced — the job itself is still made in-house.
  // Only treat the flag as a full line subcontract for legacy lines with no pricing mode.
  return !!item.is_subcontracted && !mode;
}

export function isSubcontractedJob(job: SalesOrderItemJob): boolean {
  return (
    !!job.is_fully_subcontracted ||
    job.sourceType === "subcontract_full" ||
    lineIsSubcontracted(job)
  );
}

export function isFreeIssueJob(job: SalesOrderItemJob): boolean {
  return !!job.item?.free_issue || job.sourceType === "free_issue";
}

export function isManualPricingJob(job: SalesOrderItemJob): boolean {
  const item = job.item as any;
  if (!item) return false;
  const mode = String(item.pricing_mode || item.pricingMode || "").toLowerCase();
  return mode === "manual" || (!item.itemId && !item.is_subcontracted);
}

export function customerFreeIssueGrnReceived(job: SalesOrderItemJob): boolean {
  if (job.freeIssueReceivedDate) return true;
  if (Number(job.item?.received_qty || 0) > 0) return true;
  return false;
}

/**
 * Warehouse / on-hand allocation rules:
 * - Subcontracted: never from warehouse
 * - Free issue: only customer GRN batches for free-issue components; warehouse allowed for in-house components
 * - Manual (no free issue GRN): warehouse allowed (UI may prompt)
 * - Standard manufacture: warehouse allowed
 */
export function assertWarehouseMaterialAllocationAllowed(
  job: SalesOrderItemJob,
  ctx: WarehouseAllocationContext = {}
): void {
  if (isSubcontractedJob(job)) {
    if (job.subcontractMaterialProvided === true || job.resourcesAllocated) {
      return;
    }
    throw new Error(
      "This is a Subcontracted job with vendor-sourced material — warehouse stock cannot be allocated. When subcontracting, choose \"Yes, issue materials\" to provide company material to the vendor, or convert the line to standard manufacturing."
    );
  }

  if (isFreeIssueJob(job)) {
    const freeIssueIds = parseFreeIssueComponentIds((job.item as any)?.free_issue_material_ids);
    const allocId = Number(ctx.catalogItemId || 0);
    const isThisComponentFreeIssue = freeIssueIds.size === 0 || (allocId > 0 && freeIssueIds.has(allocId));

    if (isThisComponentFreeIssue) {
      if (ctx.unbatchedOnHand) {
        throw new Error(
          "Free Issue components must use customer-provided material from the Free Issue GRN for this sales order line. Warehouse on-hand stock cannot be allocated."
        );
      }
      const jobCatalogId = Number(job.item?.itemId || 0);
      if (jobCatalogId > 0 && allocId === jobCatalogId) {
        throw new Error(
          "You cannot allocate finished goods from your warehouse for a Free Issue job. Use the customer's Free Issue GRN material to manufacture this order."
        );
      }
    }
  }
}

export function warehouseOnHandAllowedForJob(job: SalesOrderItemJob, componentItemId?: number): boolean {
  if (isSubcontractedJob(job)) {
    return job.subcontractMaterialProvided === true || !!job.resourcesAllocated;
  }
  if (isFreeIssueJob(job)) {
    if (componentItemId != null) {
      const freeIssueIds = parseFreeIssueComponentIds((job.item as any)?.free_issue_material_ids);
      const isThisCompFreeIssue = freeIssueIds.size === 0 || freeIssueIds.has(Number(componentItemId));
      return !isThisCompFreeIssue;
    }
    return false;
  }
  return true;
}

/**
 * Free-issue job completed with finished goods already on inventory (skip-ops, etc.).
 * Reserving for the SO must use fromStock — not manufacture/receipt again.
 */
export function isFreeIssueFinishedGoodsOnInventory(job: SalesOrderItemJob): boolean {
  if (!isFreeIssueJob(job)) return false;
  return job.inventory_posted_at != null;
}

const VENDOR_RECEIVED_NOTE =
  "Awaiting reservation for Sales Order — vendor goods received; reserve finished units when ready.";

function notesIndicateVendorGoodsReceived(job: SalesOrderItemJob): boolean {
  const notes = String(job.job_notes || "").toLowerCase();
  return (
    notes.includes("completed from grn") ||
    notes.includes("completed from po receipt") ||
    notes.includes("awaiting reservation for sales order") ||
    notes.includes("vendor goods received")
  );
}

function isPurchaseOrderFullyReceived(po: {
  status?: string | null;
  receivingStatus?: string | null;
}): boolean {
  const status = String(po.status || "").toLowerCase().trim();
  const receiving = String(po.receivingStatus || "").toLowerCase().trim();
  if (status.includes("partial") || receiving.includes("partial")) return false;
  return (
    status === "received" ||
    receiving === "received" ||
    status.includes("fully received") ||
    receiving.includes("fully received") ||
    (status.includes("received") && !status.includes("await")) ||
    (receiving.includes("received") && !receiving.includes("await"))
  );
}

/** Vendor subcontract PO/GRN posted finished units — OK to reserve from on-hand (no double receipt). */
export function isVendorSubcontractFinishedGoodsReceived(job: SalesOrderItemJob): boolean {
  if (!isSubcontractedJob(job)) return false;
  // Hybrid FI + subcontract still receives finished goods via the vendor PO — do not
  // treat customer free-issue BOM as blocking vendor FG receipt.
  if (Number(job.produced_qty || 0) > 0) return true;
  return notesIndicateVendorGoodsReceived(job);
}

/**
 * If the linked subcontract PO is fully received but the job never got produced_qty / notes
 * (e.g. job was already Completed when GRN posted), heal the job and return true.
 */
export async function ensureVendorSubcontractFinishedGoodsReceived(
  manager: import("typeorm").EntityManager,
  job: SalesOrderItemJob
): Promise<boolean> {
  if (!isSubcontractedJob(job)) return false;
  if (isVendorSubcontractFinishedGoodsReceived(job)) return true;

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PurchaseOrder } = require("../entity/PurchaseOrder");
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { SalesOrderItemJob } = require("../entity/SalesOrderItemJob");
  const jobRepo = manager.getRepository(SalesOrderItemJob);
  const jobIds = new Set<number>([Number(job.id)]);

  if (job.item?.id) {
    try {
      const siblings = await jobRepo.find({
        where: { item: { id: job.item.id } },
        select: ["id"],
      });
      for (const s of siblings) {
        if (s?.id) jobIds.add(Number(s.id));
      }
    } catch {
      /* optional */
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { In } = require("typeorm");
  const linkedPos = await manager.getRepository(PurchaseOrder).find({
    where: { salesOrderItemJobId: In([...jobIds]) },
  });

  const receivedPo = (linkedPos || []).find(
    (po: any) =>
      (String(po.poType || po.po_type || "").toLowerCase().includes("subcontract") ||
        String(po.notesToVendor || po.notes_to_vendor || "").toLowerCase().includes("subcontracted production") ||
        String(po.notesToVendor || po.notes_to_vendor || "").toLowerCase().includes("subcontracted operation")) &&
      isPurchaseOrderFullyReceived(po)
  );
  if (!receivedPo) return false;

  const priorProduced = Number(job.produced_qty || 0);
  const ordered = Number(job.ordered_qty || job.item?.quantity || 0);
  const {
    getCumulativeAcceptedTotalForPo,
  } = require("./grnReceivingMetrics.service") as typeof import("./grnReceivingMetrics.service");
  const poQty = await getCumulativeAcceptedTotalForPo(Number(receivedPo.id));
  if (poQty <= 0) return false;
  const combined = (priorProduced > 0 && ordered > 0 && priorProduced < ordered)
    ? Math.min(ordered, priorProduced + poQty)
    : Math.max(1, poQty, priorProduced, ordered);

  const priorStatus = job.status;
  job.is_fully_subcontracted = true;
  job.produced_qty = combined;
  let completeReason = "status_unchanged";
  if (!String(job.status || "").toLowerCase().includes("complet") || (ordered > 0 && combined >= ordered)) {
    job.status = "Completed";
    completeReason = "vendor_fg_received_heal";
  }
  subconJobAudit("ensure_vendor_subcontract_fg_received", {
    jobId: job.id,
    priorStatus,
    newStatus: job.status,
    ordered,
    received: poQty,
    totalProduced: combined,
    reason: completeReason,
    poId: receivedPo.id,
  });
  if (
    job.inventory_reserved_at == null &&
    !String(job.job_notes || "").includes(VENDOR_RECEIVED_NOTE)
  ) {
    job.job_notes = job.job_notes
      ? `${job.job_notes}\n\n${VENDOR_RECEIVED_NOTE}`
      : VENDOR_RECEIVED_NOTE;
  }

  await jobRepo.save(job);
  return true;
}
