import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { appendAwaitingReserveNoteIfNeeded } from "./jobFinishedGoodsReservation";
import {
  computeSubcontractEligibleQuantity,
  countUnitsCompletedFullRoutingSequence,
  orderedProduceQuantity,
} from "./routingSequenceCompletion";
import { getCumulativeAcceptedTotalForPo } from "./grnReceivingMetrics.service";

function isPoFullyReceived(po: PurchaseOrder): boolean {
  const status = String(po.status || "").toLowerCase();
  const recv = String(po.receivingStatus || "").toLowerCase();
  return (status === "received" || recv === "received") && !recv.includes("partial");
}

async function vendorAcceptedQtyForPo(po: PurchaseOrder): Promise<number> {
  const accepted = await getCumulativeAcceptedTotalForPo(Number(po.id));
  return Math.max(0, accepted);
}

export function isSubcontractPo(
  po:
    | {
        poType?: string | null;
        po_type?: string | null;
        notesToVendor?: string | null;
        notes_to_vendor?: string | null;
      }
    | null
    | undefined
): boolean {
  if (!po) return false;
  const t = String(po.poType || po.po_type || "").toLowerCase();
  const n = String(po.notesToVendor || po.notes_to_vendor || "").toLowerCase();
  return (
    t.includes("subcontract") ||
    n.includes("subcontracted production") ||
    n.includes("subcontracted operation")
  );
}

/** Sync produced_qty + awaiting-reserve note after vendor PO receipt (or heal false component-PO completion). */
export async function healSubcontractJobProducedAfterVendorReceipt(
  productionJob: SalesOrderItemJob,
  linkedPos: PurchaseOrder[],
  routingOpJobs?: SalesOrderItemJob[]
): Promise<boolean> {
  if (productionJob.job_type !== "Production") return false;
  const lineQty = Number(productionJob.item?.quantity || productionJob.ordered_qty || 0);
  const warehouseReserved = Number(productionJob.item?.reserve_qty || 0);
  const hybridPartialStock =
    String(productionJob.item?.fulfillment_mode || "").toUpperCase() === "PARTIAL_STOCK" ||
    (lineQty > 0 && warehouseReserved > 0 && warehouseReserved < lineQty);
  const fullySub =
    !!productionJob.is_fully_subcontracted || productionJob.sourceType === "subcontract_full";
  if (!fullySub && !hybridPartialStock) return false;

  const jobPos = linkedPos.filter(
    (p) => Number(p.salesOrderItemJobId) === Number(productionJob.id)
  );
  const subcontractPos = jobPos.filter((p) => isSubcontractPo(p));
  const nonSubcontractReceived = jobPos.some((p) => !isSubcontractPo(p) && isPoFullyReceived(p));

  const po = subcontractPos.find((p) => isPoFullyReceived(p));
  const ordered = Number(productionJob.ordered_qty || productionJob.item?.quantity || 0);
  const priorProduced = Number(productionJob.produced_qty || 0);
  const hasRoutingOps = Array.isArray(routingOpJobs) && routingOpJobs.length > 0;
  const inHouse = hasRoutingOps
    ? countUnitsCompletedFullRoutingSequence(productionJob, routingOpJobs)
    : priorProduced;

  if (!po) {
    let partialSubReceived = 0;
    for (const p of subcontractPos) {
      partialSubReceived += await vendorAcceptedQtyForPo(p);
    }
    const expectedProduced =
      ordered > 0 ? Math.min(ordered, inHouse + partialSubReceived) : inHouse + partialSubReceived;

    let changed = false;
    // Heal if a Standard BOM component PO falsely inflated produced_qty or marked the subcontract job Completed
    if (
      (hasRoutingOps || nonSubcontractReceived) &&
      priorProduced > expectedProduced &&
      (nonSubcontractReceived || subcontractPos.length === 0)
    ) {
      productionJob.produced_qty = expectedProduced;
      changed = true;
    } else if (partialSubReceived > 0 && expectedProduced > priorProduced) {
      productionJob.produced_qty = expectedProduced;
      changed = true;
    } else if (
      partialSubReceived === 0 &&
      subcontractPos.some((p) => poHasReceiptActivity(p)) &&
      priorProduced > 0 &&
      !hasRoutingOps
    ) {
      productionJob.produced_qty = 0;
      changed = true;
    }

    const statusLower = String(productionJob.status || "").toLowerCase();
    if (
      (statusLower.includes("complet") ||
        statusLower.includes("waiting for reserve")) &&
      !statusLower.includes("partial") &&
      ordered > 0 &&
      (Number(productionJob.produced_qty || 0) < ordered || partialSubReceived === 0)
    ) {
      productionJob.status =
        partialSubReceived > 0 ? "In Progress" : subcontractPos.length > 0 ? "In Progress" : "Subcontracted";
      if (productionJob.job_notes) {
        productionJob.job_notes = productionJob.job_notes
          .split("\n\n")
          .filter(
            (line) =>
              !line.includes("Awaiting reservation for Sales Order — vendor goods received") &&
              !line.includes("Subcontracted operation completed from PO receipt") &&
              !line.includes("Fully Subcontracted job completed from GRN")
          )
          .join("\n\n");
      }
      changed = true;
    }

    if (!changed) return false;
    await AppDataSource.getRepository(SalesOrderItemJob).save(productionJob);
    return true;
  }

  const receivedQty = await vendorAcceptedQtyForPo(po);
  if (receivedQty <= 0) return false;

  const baseInHouse = hasRoutingOps ? inHouse : priorProduced < ordered ? priorProduced : 0;
  const combined =
    baseInHouse > 0 && ordered > 0 && baseInHouse < ordered
      ? Math.min(ordered, baseInHouse + receivedQty)
      : Math.max(priorProduced, receivedQty);

  let changed = false;
  if (combined !== priorProduced && combined >= baseInHouse) {
    productionJob.produced_qty = combined;
    changed = true;
  }
  if (appendAwaitingReserveNoteIfNeeded(productionJob)) {
    changed = true;
  }

  if (!changed) return false;
  await AppDataSource.getRepository(SalesOrderItemJob).save(productionJob);
  return true;
}

function isDraftPo(po: PurchaseOrder): boolean {
  return String(po.status || "").toLowerCase().trim() === "draft";
}

function poHasReceiptActivity(po: PurchaseOrder): boolean {
  const recv = String(po.receivingStatus || "").toLowerCase();
  if (recv.includes("received") || recv.includes("partial")) return true;
  const ordered = Number(po.receivedQuantityTotal || 0);
  return ordered > 0;
}

/**
 * Draft subcontract POs created before remainder logic used full order qty.
 * Sync line qty to (produce order − in-house progress) when nothing was received yet.
 */
export async function healSubcontractDraftPoQuantityForJob(
  productionJob: SalesOrderItemJob,
  routingOpJobs: SalesOrderItemJob[],
  linkedPos: PurchaseOrder[]
): Promise<number> {
  if (productionJob.job_type !== "Production") return 0;
  const fullySub =
    !!productionJob.is_fully_subcontracted || productionJob.sourceType === "subcontract_full";
  if (!fullySub) return 0;

  const eligible = computeSubcontractEligibleQuantity(productionJob, routingOpJobs);
  const orderedProduce = orderedProduceQuantity(productionJob);
  if (eligible <= 0 || eligible >= orderedProduce) return 0;

  const itemRepo = AppDataSource.getRepository(PurchaseOrderItem);
  let healed = 0;

  for (const po of linkedPos) {
    if (!isDraftPo(po) || !isSubcontractPo(po) || poHasReceiptActivity(po)) continue;
    if (Number(po.salesOrderItemJobId) !== Number(productionJob.id)) continue;

    const items = po.items || [];
    if (items.length !== 1) continue;

    const line = items[0];
    const currentQty = Math.max(0, Number(line.orderQuantity || 0));
    if (currentQty === eligible) continue;

    const unitPrice = Number(line.unitPrice || 0);
    line.orderQuantity = eligible;
    line.pieces = eligible;
    line.subtotal = Math.round(unitPrice * eligible * 100) / 100;
    await itemRepo.save(line);
    healed += 1;
  }

  return healed;
}

export async function healSubcontractDraftPoQuantityForPurchaseOrder(
  po: PurchaseOrder
): Promise<boolean> {
  if (!po?.id || !isDraftPo(po) || !isSubcontractPo(po) || poHasReceiptActivity(po)) {
    return false;
  }
  const jobId = Number(po.salesOrderItemJobId || 0);
  if (!jobId) return false;

  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const productionJob = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  if (!productionJob || productionJob.job_type !== "Production") return false;

  const siblings = productionJob.item?.id
    ? await jobRepo.find({ where: { item: { id: productionJob.item.id } } })
    : [];
  const routingOps = siblings.filter(
    (j) =>
      j.id !== productionJob.id &&
      j.job_type === "Scheduling" &&
      j.job_notes?.includes("Operation:")
  );

  const count = await healSubcontractDraftPoQuantityForJob(productionJob, routingOps, [po]);
  return count > 0;
}
