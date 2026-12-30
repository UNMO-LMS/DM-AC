import { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { Brackets, In, IsNull } from "typeorm";
import { isInventoryGroupParent } from "../utils/itemGroupCatalog";
import { AppDataSource } from "../config/data-source";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { CalendarEvent } from "../entity/CalendarEvent";
import { InventoryService } from "../services/InventoryService";
import { JobStatusSyncService } from "../services/jobStatusSyncService";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Item } from "../entity/Item";
import { loadCatalogDisplayNamesByIds } from "../utils/catalogItemDisplayNames";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { resolveUploadOnDisk } from "../utils/uploadsPath";
import { ItemInventory } from "../entity/ItemInventory";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { buildFreeIssueReceivedNote, cleanFreeIssuePendingFromJobNotes, updateJobNotesOnFreeIssueReceived } from "../types/jobSourceType";
import { unlockFreeIssueJobForScheduling } from "../services/freeIssueSchedulingUnlock";
import { generateCustomerFreeIssueGrnNumber } from "../services/freeIssueGrnService";
import {
  recordBlankPoReplacementReceived,
  autoAllocateBlankPoReplacementToJob,
  sendBackUnallocatedBlankPo,
  capFreeIssueReceiveQuantities,
  getFreeIssueComponentReceiptRows,
  isBlankPurchaseOrder,
} from "../services/freeIssueMaterialService";

/** True customer free-issue (no Blank PO). GRN-FREE-* alone is not enough — Blank PO replacements share that prefix. */
function isCustomerFreeIssueGrn(g: {
  poId?: number | null;
  grnNumber?: string | null;
  purchaseOrder?: any;
  items?: Array<{ ownershipSource?: string | null }>;
}): boolean {
  const ownerships = (g.items || []).map((it) => String(it.ownershipSource || "").toLowerCase());
  if (ownerships.some((o) => o === "blank_po_replacement")) return false;
  if (g.purchaseOrder && isBlankPurchaseOrder(g.purchaseOrder)) return false;
  if (ownerships.some((o) => o === "customer_free_issue")) return true;
  if (!g.poId) return true;
  // GRN-FREE with a real vendor PO should not happen; treat as free-issue only without PO.
  return false;
}
import { autoAllocateVendorMaterialPoToJob } from "../services/vendorMaterialGrnAutoAllocate";
import {
  appendAwaitingReserveNoteIfNeeded,
  isFinishedGoodsReservedForSalesOrder,
} from "../services/jobFinishedGoodsReservation";
import {
  allocateNextLotNumber,
  allocateNextGrnNumber,
  withCollisionRetry,
} from "../utils/sequenceGenerator";
import {
  getCumulativeAcceptedByPoItem,
  getCumulativeReceivedByPoItem,
  getCumulativeRejectedByPoItem,
  normalizePoItemId,
  poHasOpenAcceptance,
  sumCumulativeAcceptedByPoItem,
} from "../services/grnReceivingMetrics.service";

const AWAITING_RESERVE_NOTE =
  "Awaiting reservation for Sales Order — vendor goods received; reserve finished units when ready.";

function isPurchaseOrderFullyReceived(po: { status?: string | null; receivingStatus?: string | null }): boolean {
  const status = String(po.status || "").toLowerCase();
  const receiving = String(po.receivingStatus || "").toLowerCase();
  return status === "received" || receiving === "received";
}

const PO_FULLY_RECEIVED_LOCKED_MESSAGE =
  "This purchase order is fully received and locked. No further changes are allowed.";

async function notifyJobUsers(
  manager: { getRepository: (entity: any) => any },
  message: string,
  meta: Record<string, unknown>,
  icon = "📦"
) {
  try {
    const users = await manager.getRepository(User).find({ select: ["id"] });
    if (!users.length) return;
    const notificationRepo = manager.getRepository(Notification);
    const payloads = users.map((u: { id: number }) =>
      notificationRepo.create({
        userId: u.id,
        message,
        type: "job",
        icon,
        meta,
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.warn("[GRN] Job notification failed:", err);
  }
}

// Fallback only (should rarely be used). The normal flow uses getNextGrnNumber() -> LOT No. 00001, 00002, ...
const buildGrnNumber = (_poId: number) => {
  const n = Math.floor(Date.now() / 1000) % 100000;
  return `LOT No. ${String(n).padStart(5, "0")}`;
};

/** True when a string is an item/system code rather than a human item name. */
function looksLikeItemCode(value: string): boolean {
  const s = value.trim();
  return /^IT#?\d+$/i.test(s) || /^Item\s*#?\d+$/i.test(s) || /^\d+$/.test(s);
}

/**
 * Prefer the catalog/PO item name. Never surface bare `IT#0001` / `Item #12` as the primary label.
 */
function resolvePoItemDisplayName(
  poItem?: Pick<PurchaseOrderItem, "itemDescription" | "itemNumber"> | null,
  catalogName?: string | null
): string {
  const desc = (poItem?.itemDescription || "").trim();
  if (desc && !looksLikeItemCode(desc)) {
    const namePart = desc.split(/\s+[—–-]\s+/)[0]?.trim() || desc;
    return namePart;
  }
  const catalog = (catalogName || "").trim();
  if (catalog) return catalog;
  const num = (poItem?.itemNumber || "").trim();
  if (num && !looksLikeItemCode(num)) return num;
  if (desc) return desc;
  return "Item";
}

async function catalogNameByItemIds(itemIds: Array<number | null | undefined>): Promise<Map<number, string>> {
  const ids = [...new Set(itemIds.filter((id): id is number => id != null && Number.isFinite(id)))];
  const itemRepo = AppDataSource.getRepository(Item);
  return loadCatalogDisplayNamesByIds(itemRepo, ids);
}

async function markPurchaseOrderCalendarEventsCompleted(
  calendarRepo: { createQueryBuilder: (a: string) => any; update: (id: any, data: any) => Promise<any> },
  poNumber: string
): Promise<void> {
  const esc = (s: string) => s.replace(/%/g, "\\%").replace(/_/g, "\\_");
  const poPattern = `%${esc(poNumber)}%`;
  const events = await calendarRepo
    .createQueryBuilder("ev")
    .where("ev.type = :type", { type: "event" })
    .andWhere("(ev.title LIKE :po OR ev.description LIKE :po)", { po: poPattern })
    .andWhere("ev.isCompleted = 0")
    .getMany();
  if (events.length === 0) return;
  const completedAt = new Date();
  for (const ev of events) {
    await calendarRepo.update(ev.id, { isCompleted: 1, completedAt });
  }
}

async function processAfterGrnSave(
  poId: number,
  savedGrn: GoodsReceipt,
  userId?: number,
  previousAcceptedByPoItem?: Map<number, number>,
  grnInventoryMode: "create" | "update" = "update",
  forceReceived: boolean = false
): Promise<{ poStatus: string }> {
  const poRepo = AppDataSource.getRepository(PurchaseOrder);
  const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);

  const po = await poRepo.findOne({ where: { id: poId }, relations: ["items"] });
  if (!po) return { poStatus: "Ordered" };

  const poItems = await poItemRepo.find({ where: { poId } });
  const totalOrdered = poItems.reduce((s, pi) => s + Number(pi.orderQuantity || 0), 0);

  // Per-item cumulative (by po_item_id) - primary source
  const cumulativeReceived = await getCumulativeReceivedByPoItem(poId);
  let totalReceivedFromItems = 0;
  for (const [_, qty] of cumulativeReceived) totalReceivedFromItems += qty;

  const allGrns = await AppDataSource.getRepository(GoodsReceipt).find({ where: { poId } });
  const totalReceivedFromGrns = allGrns.reduce((s, g) => s + Number(g.totalReceivedQty ?? 0), 0);

  const totalReceived = Math.max(totalReceivedFromItems, totalReceivedFromGrns);

  const cumulativeAccepted = await getCumulativeAcceptedByPoItem(poId);
  const totalAcceptedFromItems = sumCumulativeAcceptedByPoItem(cumulativeAccepted);
  let allItemsFullyAccepted = poItems.length > 0;
  for (const pi of poItems) {
    const pid = normalizePoItemId(pi.id);
    const accepted = (pid != null ? cumulativeAccepted.get(pid) : undefined) ?? 0;
    const ordered = Number(pi.orderQuantity || 0);
    if (ordered > 0 && accepted < ordered) {
      allItemsFullyAccepted = false;
      break;
    }
  }
  const isFull = allItemsFullyAccepted && totalOrdered > 0;
  // PO "Received" only when every line is fully accepted. forceReceived must not close open acceptance.
  const newStatus = isFull ? "Received" : "Partially Received";
  po.receivedQuantityTotal = totalReceived;
  po.status = newStatus;
  po.receivingStatus = newStatus;

  // Keep the GRN status aligned with whether the purchase order is fully received.
  savedGrn.status = newStatus;

  await AppDataSource.transaction(async (tx) => {
    await tx.getRepository(PurchaseOrder).save(po);
    // Persist the GRN status update
    const grnStatusUpdate = tx.getRepository(GoodsReceipt);
    await grnStatusUpdate.update(savedGrn.id, { status: newStatus });

    // Subcontract GRN Auto-Unlocking: complete subcontract assignment & sync status to unlock downstream ops
    if (po.jobScheduleAssignmentId) {
      const assignmentRepo = tx.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: po.jobScheduleAssignmentId },
        relations: ["job"],
      });
      if (assignment && assignment.schedulingStatus !== "completed") {
        if (newStatus === "Received") {
          assignment.schedulingStatus = "completed";
          assignment.actualEndTime = new Date();
          assignment.completedAt = new Date();
          await assignmentRepo.save(assignment);
          if (assignment.job?.id) {
            await JobStatusSyncService.syncOperationStatus(assignment.job.id, "completed");
          }
        }
      }
    }

    const calRepo = tx.getRepository(CalendarEvent);
    if (newStatus === "Received") {
      await markPurchaseOrderCalendarEventsCompleted(calRepo, po.poNumber || `PO#${poId}`);
    }
    for (const grnItem of savedGrn.items || []) {
      const expectedDate = grnItem.expectedRemainingDate ?? (grnItem as any).expected_remaining_date;
      if (!expectedDate) continue;
      const pending = Math.max(
        0,
        Number(grnItem.orderedQty ?? (grnItem as any).ordered_qty ?? 0) -
          Number(grnItem.acceptedQty ?? (grnItem as any).accepted_qty ?? 0)
      );
      if (pending <= 0) continue;
      const poNumber = po.poNumber || `PO#${poId}`;
      const poItem = poItems.find((p) => p.id === (grnItem.poItemId ?? (grnItem as any).po_item_id));
      const itemLabel =
        (grnItem as any).itemLabel && !looksLikeItemCode(String((grnItem as any).itemLabel))
          ? String((grnItem as any).itemLabel)
          : resolvePoItemDisplayName(poItem);
      const title = `${itemLabel} – ${pending}u remaining (${poNumber}) expected ${expectedDate}`;
      const desc = `Remaining quantity of ${itemLabel} (${pending} units) from Purchase Order ${poNumber} is expected on ${expectedDate}.`;
      const esc = (s: string) => s.replace(/%/g, "\\%").replace(/_/g, "\\_");
      const itemPattern = `%${esc(itemLabel)}%`;
      const poPattern = `%${esc(poNumber)}%`;
      // Deduplicate: one event per (item + PO + date). Match title OR description (PO-created events have PO in description).
      const existingList = await calRepo
        .createQueryBuilder("ev")
        .where("ev.type = :type", { type: "event" })
        .andWhere("ev.date = :date", { date: expectedDate })
        .andWhere("(ev.title LIKE :item OR ev.description LIKE :item)", { item: itemPattern })
        .andWhere("(ev.title LIKE :po OR ev.description LIKE :po)", { po: poPattern })
        .getMany();
      if (existingList.length > 0) {
        const [keep, ...duplicates] = existingList;
        keep.title = title;
        keep.description = desc;
        await calRepo.save(keep);
        for (const dup of duplicates) {
          await calRepo.remove(dup);
        }
      } else {
        const evt = calRepo.create({
          type: "event",
          title,
          description: desc,
          date: expectedDate,
          isFullDay: 1,
          priority: "medium",
          createdBy: userId ?? null,
          assignedTo: userId ?? null,
        } as any);
        await calRepo.save(evt);
      }
    }
    await InventoryService.receivePurchaseOrderFromGrn(
      tx,
      poId,
      savedGrn,
      previousAcceptedByPoItem,
      grnInventoryMode
    );
    await InventoryService.repairMissedGrnInventoryForPo(tx, poId);

    const fullPo = await tx.getRepository(PurchaseOrder).findOne({ where: { id: poId } });
    const fullGrn = await tx.getRepository(GoodsReceipt).findOne({
      where: { id: savedGrn.id },
      relations: ["items"],
    });
    const { isBlankPurchaseOrder } = require("../services/freeIssueMaterialService");
    const isBlankReplacementPo = Boolean(fullPo && isBlankPurchaseOrder(fullPo));

    if (fullPo && fullGrn && isBlankReplacementPo && fullPo.salesOrderItemJobId) {
      try {
        const recorded = await recordBlankPoReplacementReceived(tx, fullPo, fullGrn);
        if (recorded.length > 0) {
          const allocatedQty = await autoAllocateBlankPoReplacementToJob(tx, fullPo, recorded);
          const sentBack = await sendBackUnallocatedBlankPo(tx, Number(fullPo.salesOrderItemJobId));
          console.log(
            `[GRN] Blank PO ${fullPo.poNumber} replacement for job ${fullPo.salesOrderItemJobId}: ` +
              `recorded ${recorded.length} line(s), auto-allocated ${allocatedQty} pcs onto the job, ` +
              `returned ${sentBack} leftover pcs to the customer`
          );
        }
      } catch (blankAllocErr: any) {
        console.warn("[GRN] Blank PO replacement auto-allocation failed:", blankAllocErr?.message || blankAllocErr);
      }
    }

    // Vendor material POs linked to a manufacturing job: auto-assign received qty to the job.
    // While a destroy/breakage is still open, leave the GRN in the pool so Allocate Resources
    // can choose this normal PO or a Blank PO.
    if (fullPo && fullPo.vendorId && !isBlankReplacementPo && fullPo.salesOrderItemJobId) {
      try {
        const { JobComponentConditionLog } = require("../entity/JobComponentConditionLog");
        const openDestroy = await tx.getRepository(JobComponentConditionLog).count({
          where: {
            jobId: Number(fullPo.salesOrderItemJobId),
            conditionType: "destroyed",
            replacementResolved: false,
          },
        });
        if (openDestroy > 0) {
          console.log(
            `[GRN] Vendor PO ${fullPo.poNumber} left unallocated — job ${fullPo.salesOrderItemJobId} still needs a replacement choice`
          );
        } else {
          await autoAllocateVendorMaterialPoToJob(tx, fullPo);
        }
      } catch (autoAllocErr: any) {
        console.warn(
          "[GRN] Vendor material auto-allocation to job failed:",
          autoAllocErr?.message || autoAllocErr
        );
      }
    }

    if (!isBlankReplacementPo && newStatus === "Received" && po.salesOrderItemJobId) {
      try {
        const { JobSubcontractService } = require("../services/jobSubcontractService");
        await JobSubcontractService.onSubcontractPoReceived(tx, po);
      } catch (subErr) {
        console.warn("[GRN] Subcontract PO cascade after receipt:", subErr);
      }
    } else if (!isBlankReplacementPo && newStatus === "Partially Received" && po.salesOrderItemJobId) {
      try {
        const { JobSubcontractService } = require("../services/jobSubcontractService");
        await JobSubcontractService.onSubcontractPoPartiallyReceived(tx, po);
      } catch (subErr) {
        console.warn("[GRN] Subcontract PO partial-receipt cascade:", subErr);
      }
    }

    if (!isBlankReplacementPo && po.salesOrderItemJobId) {
      const jobRepo = tx.getRepository(SalesOrderItemJob);
      const assignmentRepo = tx.getRepository(JobScheduleAssignment);
      const job = await jobRepo.findOne({
        where: { id: Number(po.salesOrderItemJobId) },
        relations: ["item", "item.salesOrder"],
      });

      const poIsSubcontractType =
        String(po.poType || (po as any).po_type || "").toLowerCase().includes("subcontract") ||
        String(po.notesToVendor || (po as any).notes_to_vendor || "").toLowerCase().includes("subcontract");
      // A material PO raised for the job (Purchase Planning / BOM shortage) buys components, not the
      // job's finished item. Receiving it must never mark the job produced, even on a hybrid /
      // subcontracted job — only a PO that buys the job's own product counts as the vendor return.
      const jobProductItemId = Number(job?.item?.itemId || (job as any)?.catalogItemId || 0);
      const poLines = await tx.getRepository(PurchaseOrderItem).find({ where: { poId: po.id } as any });
      const poBuysJobProduct =
        poLines.length === 0 ||
        poLines.some((line: any) => !line.itemId || (jobProductItemId > 0 && Number(line.itemId) === jobProductItemId));
      const jobLooksSubcontracted =
        !!job?.is_fully_subcontracted ||
        !!job?.item?.is_subcontracted ||
        String(job?.status || "").toLowerCase().includes("subcontract") ||
        String(job?.job_notes || "").toLowerCase().includes("subcontract");
      const isSubcontract = poIsSubcontractType || (jobLooksSubcontracted && poBuysJobProduct);

      if (job && isSubcontract) {
        const finalProducedQty = totalAcceptedFromItems;

        if (isFull && finalProducedQty > 0) {
          const customerFreeIssue = Boolean(job.item?.free_issue) || job.sourceType === "free_issue";
          const freeIssueReceived =
            Boolean(job.freeIssueReceivedDate) ||
            Number(job.item?.received_qty || 0) >= Math.max(1, Number(job.item?.quantity || 0));

          if (customerFreeIssue && !freeIssueReceived) {
            job.status = "Waiting for Free Issue Material";
          } else {
            job.status = isFinishedGoodsReservedForSalesOrder(job) ? "Completed" : "Waiting for reserve";
          }
          job.is_fully_subcontracted = true;
          const priorProduced = Number(job.produced_qty || 0);
          const ordered = Number(job.ordered_qty || job.item?.quantity || 0);
          const combinedProduced = (priorProduced > 0 && ordered > 0 && priorProduced < ordered)
            ? Math.min(ordered, priorProduced + finalProducedQty)
            : (finalProducedQty || ordered || 1);
          job.produced_qty = combinedProduced;

          if (job.item?.id) {
            const siblings = await jobRepo.find({
              where: { item: { id: job.item.id } },
            });
            for (const sib of siblings) {
              if (
                sib.id !== job.id &&
                (sib.is_fully_subcontracted || String(sib.status || "").toLowerCase().includes("subcontract"))
              ) {
                sib.status = isFinishedGoodsReservedForSalesOrder(sib) ? "Completed" : "Waiting for reserve";
                sib.produced_qty = Math.max(Number(sib.produced_qty || 0), finalProducedQty || Number(sib.ordered_qty || 0));
                await jobRepo.save(sib);
              }
            }
          }

          const grnLabel = savedGrn.grnNumber || `LOT No. ${String(savedGrn.id).padStart(5, "0")}`;
          const completionNote = job.status === "Completed"
            ? `Fully Subcontracted job completed from GRN (${grnLabel})`
            : job.status === "Waiting for reserve"
              ? `Subcontracted GRN (${grnLabel}) received — awaiting reservation for Sales Order.`
              : `Subcontracted GRN (${grnLabel}) received — awaiting customer free-issue material.`;
          if (!job.job_notes) {
            job.job_notes = completionNote;
          } else if (!job.job_notes.includes(completionNote)) {
            job.job_notes = `${job.job_notes}\n\n${completionNote}`;
          }
          // Do not auto-reserve — planner explicitly reserves for the sales order.
          appendAwaitingReserveNoteIfNeeded(job, AWAITING_RESERVE_NOTE);

          await jobRepo.save(job);

          await notifyJobUsers(
            tx,
            `📦 Subcontract job #${job.job_number || job.id} received via ${grnLabel}. Awaiting reservation for the sales order.`,
            {
              jobId: job.id,
              poId: po.id,
              grnId: savedGrn.id,
              grnNumber: savedGrn.grnNumber,
              action: "subcontract_received_awaiting_reserve",
            }
          );

          if (po.jobScheduleAssignmentId) {
            const assignment = await assignmentRepo.findOne({ where: { id: po.jobScheduleAssignmentId } });
            if (assignment) {
              assignment.schedulingStatus = "completed";
              assignment.actualEndTime = new Date();
              assignment.completedAt = new Date();
              assignment.assignedQuantity = Number(job.ordered_qty || assignment.assignedQuantity || 0);
              await assignmentRepo.save(assignment);
            }
          }
        } else {
          if (job.status !== "Completed") {
            job.status = "In Progress";
            job.is_fully_subcontracted = true;
            await jobRepo.save(job);
          }
          if (po.jobScheduleAssignmentId) {
            const assignment = await assignmentRepo.findOne({ where: { id: po.jobScheduleAssignmentId } });
            if (assignment && assignment.schedulingStatus !== "completed") {
              assignment.schedulingStatus = "running";
              assignment.actualStartTime = assignment.actualStartTime || new Date();
              assignment.actualOperationStartTime = assignment.actualOperationStartTime || new Date();
              await assignmentRepo.save(assignment);
            }
          }
        }
      }
    }

    // Auto-transition Free Issue jobs when Free Issue GRN is created
    if (po.notesToVendor?.includes("Free Issue") || (po as any).poType === "FREE_ISSUE" || (grnInventoryMode as any) === "FREE_ISSUE") {
      try {
        const jobRepo = tx.getRepository(SalesOrderItemJob);
        let freeIssueJob = po.salesOrderItemJobId ? await jobRepo.findOne({ where: { id: Number(po.salesOrderItemJobId) } }) : null;
        if (!freeIssueJob && po.salesOrderId) {
          const allJobs = await jobRepo.find({ relations: ["item", "item.salesOrder"] });
          freeIssueJob = allJobs.find(j => j.item?.salesOrder?.id === po.salesOrderId && j.item?.free_issue) || null;
        }
        if (freeIssueJob) {
          freeIssueJob.status = "Active";
          freeIssueJob.resourcesAllocated = true;
          freeIssueJob.allocationDate = new Date();
          freeIssueJob.freeIssueReceivedDate =
            freeIssueJob.freeIssueReceivedDate ||
            String(savedGrn.receivedDate || new Date().toISOString().slice(0, 10));
          const note = `Free Issue material received via GRN ${savedGrn.grnNumber || savedGrn.id}`;
          freeIssueJob.job_notes = updateJobNotesOnFreeIssueReceived({
            existingNotes: freeIssueJob.job_notes,
            newNote: note,
          });
          await jobRepo.save(freeIssueJob);
          console.log(`[GRN] Free Issue job ${freeIssueJob.id} auto-transitioned to Active with resourcesAllocated=true`);

          if (
            !(freeIssueJob.is_fully_subcontracted || freeIssueJob.sourceType === "subcontract_full") &&
            freeIssueJob.item?.id
          ) {
            try {
              const scheduleQty = Math.max(
                1,
                Number(freeIssueJob.ordered_qty || freeIssueJob.item?.quantity || 1)
              );
              await unlockFreeIssueJobForScheduling(tx, {
                salesOrderItemId: freeIssueJob.item.id,
                parentJob: freeIssueJob,
                catalogItemId: freeIssueJob.item.itemId,
                scheduleQty,
              });
            } catch (unlockErr: any) {
              console.warn(
                "[GRN] Free Issue PO-GRN scheduling unlock failed:",
                unlockErr?.message || unlockErr
              );
            }
          }
        }
      } catch (freeErr: any) {
        console.warn("[GRN] Free issue job auto-transition warning:", freeErr.message);
      }
    }
  });

  return { poStatus: newStatus };
}

async function appendGrnItemAttachmentsToItemCertifications(items: GoodsReceiptItem[]): Promise<void> {
  const itemRepo = AppDataSource.getRepository(Item);
  const normalize = (v: any): string[] => {
    if (!v) return [];
    if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
    if (typeof v === "string") {
      try {
        const parsed = JSON.parse(v);
        if (Array.isArray(parsed)) return parsed.map(String).map((s) => s.trim()).filter(Boolean);
      } catch {
        return v.split(",").map((s) => s.trim()).filter(Boolean);
      }
    }
    return [];
  };

  const byItemId = new Map<number, Set<string>>();
  for (const it of items || []) {
    const itemId = normalizePoItemId(it.itemId ?? (it as any).item_id);
    if (!itemId) continue;
    const atts = normalize((it as any).attachments ?? it.attachments);
    if (!atts.length) continue;
    if (!byItemId.has(itemId)) byItemId.set(itemId, new Set());
    const set = byItemId.get(itemId)!;
    atts.forEach((p) => {
      const s = String(p || "").trim();
      if (s) set.add(s);
    });
  }
  if (byItemId.size === 0) return;

  for (const [itemId, set] of byItemId.entries()) {
    const item = await itemRepo.findOne({ where: { id: itemId } });
    if (!item) continue;
    const current = normalize(item.certifications);
    const merged = [...new Set([...current, ...Array.from(set)])];
    item.certifications = merged;
    await itemRepo.save(item);
  }
}

const getNextLotNumber = async (manager?: any): Promise<string> => {
  return allocateNextLotNumber({ manager });
};

/** Same PO must not reuse a GRN number. */
async function ensureUniqueGrnNumber(poId: number, requested: unknown, manager?: any): Promise<string> {
  return allocateNextGrnNumber({ poId, requestedNumber: requested as any, manager });
}

function serverLocalCalendarYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const parseAttachmentList = (value: any): string[] => {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map(String).map((s) => s.trim()).filter(Boolean);
      } catch (_) { }
    }
    if (trimmed.includes(",")) {
      return trimmed.split(",").map((s) => s.trim()).filter(Boolean);
    }
    return [trimmed];
  }
  return [];
};

/** Store calendar dates as YYYY-MM-DD (matches HTML date inputs, avoids TZ drift). */
const normalizeBodyDate = (value: unknown): string | null => {
  if (value == null || value === "") return null;
  const m = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
};

const normalizeItems = (items: any[] = []) =>
  items.map((item) => ({
    id: normalizePoItemId(item.id ?? item.grnItemId ?? item.grn_item_id),
    poItemId: normalizePoItemId(item.po_item_id ?? item.poItemId),
    itemId: normalizePoItemId(item.item_id ?? item.itemId),
    orderedQty: Math.max(0, Number(item.ordered_qty ?? item.orderedQty ?? 0)),
    receivedQty: Math.max(0, Number(item.received_qty ?? item.receivedQty ?? 0)),
    acceptedQty: Math.max(0, Number(item.accepted_qty ?? item.acceptedQty ?? 0)),
    rejectedQty: Math.max(0, Number(item.rejected_qty ?? item.rejectedQty ?? 0)),
    qualityStatus: item.quality_status ?? item.qualityStatus ?? null,
    issueNotes: item.issue_notes ?? item.issueNotes ?? null,
    expectedRemainingDate: normalizeBodyDate(item.expected_remaining_date ?? item.expectedRemainingDate),
    attachments: parseAttachmentList(item.attachments),
  }));

const validateGrnItems = (items: ReturnType<typeof normalizeItems>): string | null => {
  for (const item of items) {
    if (item.receivedQty > item.orderedQty) {
      return "Received quantity cannot exceed ordered quantity.";
    }
    if (item.acceptedQty > item.receivedQty) {
      return "Accepted quantity cannot exceed received quantity.";
    }
    if (item.rejectedQty > item.receivedQty) {
      return "Rejected quantity cannot exceed received quantity.";
    }
    if (item.receivedQty > 0 && item.acceptedQty + item.rejectedQty !== item.receivedQty) {
      return `Accepted quantity (${item.acceptedQty}) plus rejected quantity (${item.rejectedQty}) must equal received quantity (${item.receivedQty}).`;
    }
  }
  return null;
};

/**
 * Server-side guard: across ALL GRNs on the PO, accepted-so-far plus this receipt per PO line must
 * not exceed the ordered qty. The GRN screen caps this too, but two users / tabs receiving at once could not.
 */
const validateCumulativeReceipt = async (
  poId: number,
  items: ReturnType<typeof normalizeItems>,
  excludeGrnId?: number | null
): Promise<string | null> => {
  const lineIds = items.map((i) => i.poItemId).filter((id): id is number => id != null);
  if (!lineIds.length) return null;
  const poLines = await AppDataSource.getRepository(PurchaseOrderItem).find({ where: { poId } as any });
  const orderedById = new Map(poLines.map((l: any) => [Number(l.id), Number(l.orderQuantity || 0)]));
  const qb = AppDataSource.getRepository(GoodsReceiptItem)
    .createQueryBuilder("gri")
    .innerJoin("gri.goodsReceipt", "gr")
    .select("gri.poItemId", "poItemId")
    // Accepted (not received): rejected pieces can be replaced by the vendor on a later GRN.
    .addSelect("COALESCE(SUM(gri.acceptedQty), 0)", "qty")
    .where("gr.poId = :poId", { poId })
    .andWhere("gri.poItemId IN (:...lineIds)", { lineIds });
  if (excludeGrnId) qb.andWhere("gr.id != :excludeGrnId", { excludeGrnId });
  const rows = await qb.groupBy("gri.poItemId").getRawMany();
  const priorById = new Map(rows.map((r: any) => [Number(r.poItemId), Number(r.qty || 0)]));
  for (const item of items) {
    if (item.poItemId == null) continue;
    const ordered = orderedById.get(item.poItemId);
    if (!ordered || ordered <= 0) continue;
    const prior = priorById.get(item.poItemId) || 0;
    if (prior + item.receivedQty > ordered + 1e-9) {
      const open = Math.max(0, ordered - prior);
      return `Received quantity (${item.receivedQty}) is more than the ${open} still open on this PO line (ordered ${ordered}, already accepted ${prior}).`;
    }
  }
  return null;
};

const computeTotals = (items: ReturnType<typeof normalizeItems>) => {
  return items.reduce(
    (acc, item) => {
      acc.totalReceivedQty += item.receivedQty || 0;
      acc.totalAcceptedQty += item.acceptedQty || 0;
      acc.totalRejectedQty += item.rejectedQty || 0;
      return acc;
    },
    { totalReceivedQty: 0, totalAcceptedQty: 0, totalRejectedQty: 0 }
  );
};

export const goodsReceiptController = {
  async getNextNumber(_req: Request, res: Response) {
    try {
      const poId = Number(_req.query.poId || _req.params.id);
      let nextNumber: string;
      if (poId) {
        nextNumber = await ensureUniqueGrnNumber(poId, null);
      } else {
        // Fallback or generic next sequence
        nextNumber = "GRN-NEW";
      }
      const nextLot = await getNextLotNumber();
      return res.json({ ok: true, nextNumber, nextLot });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message || "Error fetching next GRN number" });
    }
  },
  async list(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(GoodsReceipt);
      const list = await repo.find({
        relations: ["purchaseOrder", "purchaseOrder.vendor", "purchaseOrder.customer", "items"],
        order: { updatedAt: "DESC" },
      });

      const itemIds = Array.from(
        new Set(
          list.flatMap((g) => (g.items || []).map((it) => Number(it.itemId)).filter((id) => Number.isFinite(id) && id > 0))
        )
      );
      const nameById = new Map<number, string>();
      if (itemIds.length > 0) {
        const itemRepo = AppDataSource.getRepository(Item);
        const labels = await loadCatalogDisplayNamesByIds(itemRepo, itemIds);
        for (const [id, label] of labels) nameById.set(id, label);
      }

      const data = list.map((g) => {
        const isFreeIssue = isCustomerFreeIssueGrn(g);
        const isBlankPoReplacement =
          !isFreeIssue &&
          ((g.items || []).some(
            (it) => String(it.ownershipSource || "").toLowerCase() === "blank_po_replacement"
          ) ||
            isBlankPurchaseOrder(g.purchaseOrder));
        return {
          ...g,
          attachments: parseAttachmentList(g.attachments),
          isFreeIssue,
          isBlankPoReplacement,
          // Keep PO on Blank PO replacements (even when GRN number is GRN-FREE-*).
          purchaseOrder: isFreeIssue && !g.poId ? null : g.purchaseOrder,
          customerName:
            (g.purchaseOrder as any)?.customer?.customerName ||
            (g.purchaseOrder as any)?.customer_name ||
            null,
          items: (g.items || []).map((it) => ({
            ...it,
            attachments: parseAttachmentList(it.attachments),
            itemLabel:
              (it.itemId && nameById.get(Number(it.itemId))) ||
              (it as any).itemLabel ||
              null,
          })),
        };
      });

      return res.json({ ok: true, data });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async summary(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(GoodsReceipt);
      const total = await repo.count();
      const totals = await repo
        .createQueryBuilder("grn")
        .select("SUM(grn.totalReceivedQty)", "received")
        .addSelect("SUM(grn.totalAcceptedQty)", "accepted")
        .addSelect("SUM(grn.totalRejectedQty)", "rejected")
        .getRawOne();
      return res.json({
        ok: true,
        summary: {
          total,
          totalReceivedQty: Number(totals?.received || 0),
          totalAcceptedQty: Number(totals?.accepted || 0),
          totalRejectedQty: Number(totals?.rejected || 0),
        },
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getByPurchaseOrder(req: Request, res: Response) {
    try {
      const poId = Number(req.params.id);
      const repo = AppDataSource.getRepository(GoodsReceipt);
      const grn = await repo.findOne({
        where: { poId },
        relations: ["items"],
        order: { createdAt: "DESC" },
      });
      if (!grn) {
        return res.json({ ok: true, data: null });
      }
      return res.json({
        ok: true,
        data: {
          ...grn,
          attachments: parseAttachmentList(grn.attachments),
          items: (grn.items || []).map((it) => ({
            ...it,
            attachments: parseAttachmentList(it.attachments),
          })),
        },
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async listByPurchaseOrder(req: Request, res: Response) {
    try {
      const poId = Number(req.params.id);
      await AppDataSource.transaction(async (tx) => {
        await InventoryService.repairMissedGrnInventoryForPo(tx, poId);
      });
      const repo = AppDataSource.getRepository(GoodsReceipt);
      const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
      const list = await repo.find({
        where: { poId },
        relations: ["items"],
        order: { createdAt: "DESC" },
      });
      const poItems = await poItemRepo.find({ where: { poId } });
      const poItemMap = new Map(poItems.map((p) => [p.id, p]));
      const catalogNames = await catalogNameByItemIds(poItems.map((p) => p.itemId));
      const enriched = list.map((grn) => ({
        ...grn,
        attachments: parseAttachmentList(grn.attachments),
        items: (grn.items || []).map((it) => {
          const linePid = normalizePoItemId(it.poItemId ?? (it as any).po_item_id);
          const poItem = linePid != null ? poItemMap.get(linePid) : undefined;
          const catalogName =
            poItem?.itemId != null ? catalogNames.get(poItem.itemId) : undefined;
          return {
            ...it,
            receivedQty: Number(it.receivedQty ?? (it as any).received_qty ?? 0),
            acceptedQty: Number(it.acceptedQty ?? (it as any).accepted_qty ?? 0),
            rejectedQty: Number(it.rejectedQty ?? (it as any).rejected_qty ?? 0),
            orderedQty: Number(it.orderedQty ?? (it as any).ordered_qty ?? 0),
            attachments: parseAttachmentList(it.attachments),
            itemLabel: resolvePoItemDisplayName(poItem, catalogName),
          };
        }),
      }));
      return res.json({ ok: true, data: enriched });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getPendingItems(req: Request, res: Response) {
    try {
      const poId = Number(req.params.id);
      const poRepo = AppDataSource.getRepository(PurchaseOrder);
      const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
      const po = await poRepo.findOne({ where: { id: poId }, relations: ["items"] });
      if (!po) return res.status(404).json({ ok: false, message: "PO not found" });

      const poItems = await poItemRepo.find({ where: { poId } });
      const catalogNames = await catalogNameByItemIds(poItems.map((p) => p.itemId));
      const cumulativeReceived = await getCumulativeReceivedByPoItem(poId);
      const cumulativeAccepted = await getCumulativeAcceptedByPoItem(poId);
      const cumulativeRejected = await getCumulativeRejectedByPoItem(poId);
      const pendingItems: Array<{
        poItemId: number;
        itemId: number | null;
        itemLabel: string;
        orderedQty: number;
        receivedSoFar: number;
        pendingQty: number;
        rejectedSoFar: number;
        expectedReceiveDate?: string | null;
      }> = [];
      const receivingLines: Array<{
        poItemId: number;
        orderedQty: number;
        receivedSoFar: number;
        acceptedSoFar: number;
        rejectedSoFar: number;
        pendingQty: number;
      }> = [];

      for (const pi of poItems) {
        const ordered = Number(pi.orderQuantity || 0);
        const piKey = normalizePoItemId(pi.id);
        const receivedSoFar =
          (piKey != null ? cumulativeReceived.get(piKey) : undefined) ?? 0;
        const acceptedSoFar =
          (piKey != null ? cumulativeAccepted.get(piKey) : undefined) ?? 0;
        const rejectedSoFarRaw =
          (piKey != null ? cumulativeRejected.get(piKey) : undefined) ?? 0;
        const pending = Math.max(0, ordered - acceptedSoFar);
        const rejectedSoFar = Math.max(
          rejectedSoFarRaw,
          Math.max(0, receivedSoFar - acceptedSoFar)
        );
        receivingLines.push({
          poItemId: pi.id,
          orderedQty: ordered,
          receivedSoFar,
          acceptedSoFar,
          rejectedSoFar,
          pendingQty: pending,
        });
        if (pending <= 0) continue;
        pendingItems.push({
          poItemId: pi.id,
          itemId: pi.itemId ?? null,
          itemLabel: resolvePoItemDisplayName(
            pi,
            pi.itemId != null ? catalogNames.get(pi.itemId) : undefined
          ),
          orderedQty: ordered,
          receivedSoFar,
          pendingQty: pending,
          rejectedSoFar,
          expectedReceiveDate: pi.expectedReceiveDate ? String(pi.expectedReceiveDate) : null,
        });
      }

      let poStatus = po.status || "Ordered";
      const hasOrderedLines = poItems.some((pi) => Number(pi.orderQuantity || 0) > 0);
      const openAcceptance = await poHasOpenAcceptance(poId);
      if (
        pendingItems.length === 0 &&
        hasOrderedLines &&
        !openAcceptance &&
        String(po.status || "").toLowerCase() === "partially received"
      ) {
        po.status = "Received";
        po.receivingStatus = "Received";
        poStatus = "Received";
        await poRepo.save(po);
      }
      if (openAcceptance && String(po.status || "").toLowerCase() === "received") {
        po.status = "Partially Received";
        po.receivingStatus = "Partially Received";
        poStatus = "Partially Received";
        await poRepo.save(po);
      }

      return res.json({
        ok: true,
        data: {
          pendingItems,
          receivingLines,
          poNumber: po.poNumber || `PO#${poId}`,
          poStatus,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async listByItem(req: Request, res: Response) {
    try {
      const itemId = Number(req.params.itemId);
      if (!Number.isFinite(itemId) || itemId <= 0) {
        console.warn("[GRN listByItem] invalid itemId param:", req.params.itemId);
        return res.status(400).json({ ok: false, message: "Invalid item id" });
      }

      const itemRepo = AppDataSource.getRepository(Item);
      const catalogItem = await itemRepo.findOne({ where: { id: itemId } });
      const catalogItemIds = new Set<number>([itemId]);
      if (catalogItem && isInventoryGroupParent(catalogItem)) {
        const children = await itemRepo.find({
          where: { parentItemId: itemId },
          select: ["id", "sizeLabel", "itemName"],
        });
        for (const child of children) catalogItemIds.add(child.id);
        console.log(
          `[GRN listByItem] itemId=${itemId} is group parent; size rows: ${children.map((c) => c.id).join(", ") || "(none)"}`
        );
      } else if (!catalogItem) {
        console.warn(`[GRN listByItem] itemId=${itemId} not found in items table`);
      }

      const ids = Array.from(catalogItemIds);
      const grnRepo = AppDataSource.getRepository(GoodsReceipt);

      const grns = await grnRepo
        .createQueryBuilder("grn")
        .leftJoinAndSelect("grn.items", "item")
        .leftJoinAndSelect("grn.purchaseOrder", "po")
        .leftJoinAndSelect("po.vendor", "vendor")
        .where(
          new Brackets((qb) => {
            qb.where("item.itemId IN (:...ids)", { ids }).orWhere(
              `item.po_item_id IN (SELECT poi.id FROM purchase_order_items poi WHERE poi.item_id IN (:...ids))`,
              { ids }
            );
          })
        )
        .orderBy("grn.createdAt", "DESC")
        .getMany();

      const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
      const poItemIds = [
        ...new Set(
          grns
            .flatMap((g) => (g.items || []).map((it) => it.poItemId))
            .filter((id): id is number => id != null && Number.isFinite(id))
        ),
      ];
      const poItemCatalogByPoItemId = new Map<number, number | null>();
      if (poItemIds.length > 0) {
        const poLines = await poItemRepo.find({ where: { id: In(poItemIds) }, select: ["id", "itemId"] });
        for (const line of poLines) poItemCatalogByPoItemId.set(line.id, line.itemId ?? null);
      }

      const receivedQtyForRequest = (grn: GoodsReceipt): number => {
        let sum = 0;
        for (const line of grn.items || []) {
          const catalogId =
            line.itemId != null
              ? Number(line.itemId)
              : line.poItemId != null
                ? poItemCatalogByPoItemId.get(line.poItemId) ?? null
                : null;
          if (catalogId != null && catalogItemIds.has(catalogId)) {
            sum += Number(line.receivedQty || line.acceptedQty || 0);
          }
        }
        return sum;
      };

      console.log(
        `[GRN listByItem] itemId=${itemId} catalogIds=[${ids.join(", ")}] matchedGrns=${grns.length}`
      );
      for (const g of grns.slice(0, 20)) {
        const qty = receivedQtyForRequest(g);
        console.log(
          `[GRN listByItem]   grn=${g.grnNumber || g.id} lines=${(g.items || []).length} receivedQtyForLabel=${qty}`
        );
      }
      if (grns.length > 20) {
        console.log(`[GRN listByItem]   … and ${grns.length - 20} more GRNs`);
      }

      const labelQtyByGrnId: Record<number, number> = {};
      for (const g of grns) labelQtyByGrnId[g.id] = receivedQtyForRequest(g);

      return res.json({
        ok: true,
        data: grns,
        catalogItemIds: ids,
        labelQtyByGrnId,
      });
    } catch (err: any) {
      console.error("[GRN] Error in listByItem:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async create(req: Request, res: Response) {
    try {
      const poId = Number(req.params.id);
      const poRepo = AppDataSource.getRepository(PurchaseOrder);
      const existingPo = await poRepo.findOne({ where: { id: poId } });
      if (!existingPo) return res.status(404).json({ ok: false, message: "PO not found" });
      if (isPurchaseOrderFullyReceived(existingPo)) {
        // Allow the first GRN when status was set to Received without filling Goods Receive.
        const existingGrnCount = await AppDataSource.getRepository(GoodsReceipt).count({
          where: { poId },
        });
        if (existingGrnCount > 0) {
          return res.status(400).json({ ok: false, message: PO_FULLY_RECEIVED_LOCKED_MESSAGE });
        }
      }

      const body = req.body || {};
      const items = normalizeItems(body.items || []);
      const validationError = validateGrnItems(items);
      if (validationError) {
        return res.status(400).json({ ok: false, message: validationError });
      }
      const cumulativeError = await validateCumulativeReceipt(poId, items);
      if (cumulativeError) {
        return res.status(400).json({ ok: false, message: cumulativeError });
      }
      const totals = computeTotals(items);

      let grnNumber = "";
      let lotNumber = body.lotNumber || "";
      const repo = AppDataSource.getRepository(GoodsReceipt);
      let grn: GoodsReceipt;

      let savedId: number | null = null;
      await withCollisionRetry(async () => {
        return await AppDataSource.manager.transaction(async (manager) => {
          const grnRepo = manager.getRepository(GoodsReceipt);
          const itemRepo = manager.getRepository(GoodsReceiptItem);
          const isBlankPo = Boolean(
            existingPo.customerId ||
            existingPo.poType === "Blank" ||
            existingPo.poNumber?.startsWith("BPO") ||
            (existingPo.notesToVendor && existingPo.notesToVendor.includes("Blank PO"))
          );
          grnNumber = isBlankPo
            ? await generateCustomerFreeIssueGrnNumber(
              manager,
              Number(existingPo.customerId),
              existingPo.customer?.customerName
            )
            : await ensureUniqueGrnNumber(poId, body.grnNumber, manager);
          lotNumber = lotNumber || await getNextLotNumber(manager);
          grn = grnRepo.create({
          poId,
          jobId:
            isBlankPo && existingPo.salesOrderItemJobId
              ? Number(existingPo.salesOrderItemJobId)
              : null,
          grnNumber,
          lotNumber,
          receivedDate: normalizeBodyDate(body.receivedDate) ?? serverLocalCalendarYmd(),
          receivedBy: body.receivedBy || null,
          status: body.status || "Received",
          notes: body.notes || null,
          attachments: parseAttachmentList(body.attachments),
          ...totals,
        });
        const saved = await grnRepo.save(grn);
        savedId = saved.id;
        if (items.length) {
          const entities = items.map((item) =>
            itemRepo.create({
              goodsReceiptId: saved.id,
              ...item,
              ownershipSource: isBlankPo ? "blank_po_replacement" : "warehouse",
            } as any)
          ) as any;
          await itemRepo.save(entities);
        }
      });
    });

      const saved = savedId ? await repo.findOne({ where: { id: savedId }, relations: ["items"] }) : null;
      if (!saved) return res.status(500).json({ ok: false, message: "GRN save failed" });

      const previousAcceptedByPoItem = await getCumulativeAcceptedByPoItem(poId, saved.id);
      const actorUserId = (req as any).userId ? Number((req as any).userId) : undefined;
      await appendGrnItemAttachmentsToItemCertifications(saved.items || []);
      const { poStatus } = await processAfterGrnSave(
        poId,
        saved,
        actorUserId,
        previousAcceptedByPoItem,
        "create",
        Boolean((body as any).forceReceived)
      );
      return res.json({ ok: true, data: saved, poStatus });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async patchItemExpectedDate(req: Request, res: Response) {
    try {
      const poId = Number(req.params.id);
      const grnId = Number(req.params.grnId);
      const itemId = Number(req.params.itemId);
      if (!Number.isFinite(poId) || !Number.isFinite(grnId) || !Number.isFinite(itemId)) {
        return res.status(400).json({ ok: false, message: "Invalid purchase order, GRN, or line id" });
      }
      const expectedRemainingDate = normalizeBodyDate(
        (req.body || {}).expectedRemainingDate ?? (req.body || {}).expected_remaining_date
      );
      if (!expectedRemainingDate) {
        return res.status(400).json({ ok: false, message: "Expected By date is required" });
      }

      const itemRepo = AppDataSource.getRepository(GoodsReceiptItem);
      const line = await itemRepo.findOne({
        where: { id: itemId, goodsReceiptId: grnId },
        relations: ["goodsReceipt"],
      });
      if (!line || Number(line.goodsReceipt?.poId) !== poId) {
        return res.status(404).json({ ok: false, message: "GRN line not found" });
      }

      const ordered = Number(line.orderedQty ?? 0);
      const accepted = Number(line.acceptedQty ?? 0);
      const pending = Math.max(0, ordered - accepted);
      if (pending <= 0) {
        return res.status(400).json({
          ok: false,
          message: "Expected By date applies only while this line has pending quantity to accept.",
        });
      }

      line.expectedRemainingDate = expectedRemainingDate;
      await itemRepo.save(line);
      return res.json({
        ok: true,
        data: { id: line.id, expectedRemainingDate: line.expectedRemainingDate },
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async update(req: Request, res: Response) {
    try {
      const poId = Number(req.params.id);
      const body = req.body || {};
      const grnIdParam = body.grnId != null ? Number(body.grnId) : null;
      const repo = AppDataSource.getRepository(GoodsReceipt);
      const poRepo = AppDataSource.getRepository(PurchaseOrder);
      const existingPo = await poRepo.findOne({ where: { id: poId } });
      if (!existingPo) return res.status(404).json({ ok: false, message: "PO not found" });
      if (isPurchaseOrderFullyReceived(existingPo)) {
        const stillOpen = await poHasOpenAcceptance(poId);
        if (!stillOpen) {
          return res.status(400).json({ ok: false, message: PO_FULLY_RECEIVED_LOCKED_MESSAGE });
        }
      }

      let grn: GoodsReceipt | null;
      if (grnIdParam) {
        grn = await repo.findOne({
          where: { id: grnIdParam, poId },
          relations: ["items"],
        });
      } else {
        grn = await repo.findOne({
          where: { poId },
          relations: ["items"],
          order: { createdAt: "DESC" },
        });
      }
      if (!grn) return res.status(404).json({ ok: false, message: "GRN not found" });

      const previousAcceptedByPoItem = new Map<number, number>();
      for (const it of grn.items || []) {
        const pid = normalizePoItemId(it.poItemId ?? (it as any).po_item_id);
        if (pid != null) {
          previousAcceptedByPoItem.set(pid, Number(it.acceptedQty ?? (it as any).accepted_qty ?? 0));
        }
      }

      const items = normalizeItems(body.items || []);
      const validationError = validateGrnItems(items);
      if (validationError) {
        return res.status(400).json({ ok: false, message: validationError });
      }
      const cumulativeUpdateError = await validateCumulativeReceipt(poId, items, grn.id);
      if (cumulativeUpdateError) {
        return res.status(400).json({ ok: false, message: cumulativeUpdateError });
      }
      // We'll compute totals after we merge into existing GRN items (since we may keep
      // allocation-referenced rows that the UI didn't include).

      grn.receivedDate =
        body.receivedDate !== undefined ? normalizeBodyDate(body.receivedDate) : grn.receivedDate;
      grn.receivedBy = body.receivedBy ?? grn.receivedBy;
      grn.status = body.status ?? grn.status;
      grn.grnNumber = body.grnNumber ?? grn.grnNumber;
      grn.lotNumber = body.lotNumber ?? grn.lotNumber;

      grn.notes = body.notes ?? grn.notes;
      grn.attachments = parseAttachmentList(body.attachments) ?? grn.attachments;

      await AppDataSource.manager.transaction(async (manager) => {
        const grnRepo = manager.getRepository(GoodsReceipt);
        const itemRepo = manager.getRepository(GoodsReceiptItem);
        const allocRepo = manager.getRepository(JobMaterialAllocation);

        // Detach stale items so cascade:true on grnRepo.save(grn) won't
        // overwrite item changes we make below.
        (grn as any).items = undefined;

        // Persist header first (without cascading items)
        await grnRepo.save(grn);

        // Merge items in-place to preserve IDs (allocations reference goods_receipt_items.id).
        const existing = await itemRepo.find({ where: { goodsReceiptId: grn.id } });
        const existingById = new Map<number, GoodsReceiptItem>();
        for (const ex of existing as any[]) {
          if (ex?.id) existingById.set(Number(ex.id), ex);
        }
        const keyOf = (x: { poItemId: number | null; itemId: number | null }) =>
          `${x.poItemId ?? "null"}|${x.itemId ?? "null"}`;

        const existingByKey = new Map<string, GoodsReceiptItem>();
        for (const ex of existing) {
          const k = keyOf({
            poItemId: normalizePoItemId((ex as any).poItemId ?? (ex as any).po_item_id),
            itemId: normalizePoItemId((ex as any).itemId ?? (ex as any).item_id),
          });
          if (!existingByKey.has(k)) existingByKey.set(k, ex);
        }

        const touchedIds = new Set<number>();
        const toSave: GoodsReceiptItem[] = [];
        for (const it of items) {
          const byId = it.id != null ? existingById.get(Number(it.id)) : undefined;
          const k = keyOf(it);
          const ex = byId || existingByKey.get(k);
          if (ex) {
            (ex as any).poItemId = it.poItemId;
            (ex as any).itemId = it.itemId;
            (ex as any).orderedQty = it.orderedQty;
            (ex as any).receivedQty = it.receivedQty;
            (ex as any).acceptedQty = it.acceptedQty;
            (ex as any).rejectedQty = it.rejectedQty;
            (ex as any).qualityStatus = it.qualityStatus;
            (ex as any).issueNotes = it.issueNotes;
            (ex as any).expectedRemainingDate = it.expectedRemainingDate;
            (ex as any).attachments = it.attachments;
            touchedIds.add((ex as any).id);
            toSave.push(ex);
          } else {
            const created = itemRepo.create({
              goodsReceiptId: grn.id,
              ...it,
            } as any) as unknown as GoodsReceiptItem;
            toSave.push(created);
          }
        }
        if (toSave.length) {
          await itemRepo.save(toSave);
        }

        // Delete only items that are not referenced by allocations
        const after = await itemRepo.find({ where: { goodsReceiptId: grn.id } });
        const maybeDelete = after.filter((x: any) => x.id && !touchedIds.has(Number(x.id)));
        if (maybeDelete.length) {
          const ids = maybeDelete.map((x: any) => Number(x.id)).filter((n) => Number.isFinite(n));
          const referenced = ids.length
            ? await allocRepo
              .createQueryBuilder("a")
              .select("DISTINCT a.grnItemId", "grnItemId")
              .where("a.grn_item_id IN (:...ids)", { ids })
              .getRawMany()
            : [];
          const referencedIds = new Set<number>(referenced.map((r: any) => Number(r.grnItemId || r.grnItemId)));
          const deletable = ids.filter((id) => !referencedIds.has(id));
          if (deletable.length) {
            await itemRepo.delete(deletable);
          }
        }

        // Recompute header totals from the persisted set
        const finalItems = await itemRepo.find({ where: { goodsReceiptId: grn.id } });
        const finalNormalized = finalItems.map((it: any) => ({
          orderedQty: Number(it.orderedQty ?? it.ordered_qty ?? 0),
          receivedQty: Number(it.receivedQty ?? it.received_qty ?? 0),
          acceptedQty: Number(it.acceptedQty ?? it.accepted_qty ?? 0),
          rejectedQty: Number(it.rejectedQty ?? it.rejected_qty ?? 0),
        }));
        const totals = computeTotals(finalNormalized as any);
        grn.totalReceivedQty = totals.totalReceivedQty;
        grn.totalAcceptedQty = totals.totalAcceptedQty;
        grn.totalRejectedQty = totals.totalRejectedQty;
        // Save header only (items already saved above; cascade is disabled by detaching items)
        await grnRepo.save(grn);
      });

      const saved = await repo.findOne({ where: { id: grn.id }, relations: ["items"] });
      if (!saved) return res.status(500).json({ ok: false, message: "GRN save failed" });
      const actorUserId = (req as any).userId ? Number((req as any).userId) : undefined;
      await appendGrnItemAttachmentsToItemCertifications(saved.items || []);
      const { poStatus } = await processAfterGrnSave(
        poId,
        saved,
        actorUserId,
        previousAcceptedByPoItem,
        "update",
        Boolean((body as any).forceReceived)
      );
      return res.json({ ok: true, data: saved, poStatus });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async uploadAttachment(req: Request, res: Response) {
    try {
      const poIdRaw = req.params.id || req.body?.poId || req.query?.poId;
      const poId = poIdRaw ? Number(poIdRaw) : null;
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file) return res.status(400).json({ ok: false, message: "File is required" });

      const relativePath = path
        .relative(path.join(__dirname, "..", ".."), file.path)
        .replace(/\\/g, "/");
      const filePath = relativePath.startsWith("uploads")
        ? `/${relativePath}`
        : relativePath.startsWith("/")
          ? relativePath
          : `/uploads/${relativePath}`;

      return res.json({
        ok: true,
        filePath,
        poId,
        fileName: file.originalname,
        fileType: file.mimetype,
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Serve a GRN attachment by filename (for old links: .../grn/attachments/serve?file=...) */
  async serveAttachment(req: Request, res: Response) {
    try {
      const poId = req.params.id || req.query.poId || "general";
      const fileName = typeof req.query.file === "string" ? req.query.file.trim() : "";
      if (!fileName) return res.status(400).json({ ok: false, message: "Missing file parameter" });

      const base = path.basename(fileName);
      if (!base || base !== fileName) return res.status(400).json({ ok: false, message: "Invalid file name" });

      const filePath =
        resolveUploadOnDisk(`/uploads/goods-receipts/po-${poId}/${base}`) ||
        resolveUploadOnDisk(`goods-receipts/po-${poId}/${base}`) ||
        resolveUploadOnDisk(`/uploads/goods-receipts/po-general/${base}`) ||
        resolveUploadOnDisk(`goods-receipts/po-general/${base}`);

      if (!filePath) return res.status(404).json({ ok: false, message: "File not found" });

      const ext = path.extname(base).toLowerCase();
      if (ext === ".pdf") res.setHeader("Content-Type", "application/pdf");
      res.sendFile(filePath);
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async receiveFreeIssue(req: Request, res: Response) {
    try {
      const { salesOrderItemId, quantity, componentQuantities, receivedDate, receivedBy, notes } = req.body;
      if (!salesOrderItemId || (!quantity && !componentQuantities)) {
        return res.status(400).json({ ok: false, message: "salesOrderItemId and quantity or componentQuantities are required" });
      }

      const soiRepo = AppDataSource.getRepository(SalesOrderItem);
      const grnRepo = AppDataSource.getRepository(GoodsReceipt);

      const soi = await soiRepo.findOne({
        where: { id: Number(salesOrderItemId) },
        relations: ["salesOrder"]
      });

      if (!soi) {
        return res.status(404).json({ ok: false, message: "Sales Order Item not found" });
      }

      let grnNumber = "";
      let lotNumber = "";

      const totalQty = Number(quantity || 0);
      const dateStr = receivedDate ? String(receivedDate).split("T")[0] : new Date().toISOString().split("T")[0];

      let savedId: number | null = null;
      let freeIssueShortageLines: Array<{
        componentItemId: number;
        componentName: string;
        quantity: number;
        unitPrice?: number;
      }> = [];
      await AppDataSource.manager.transaction(async (manager) => {
        const txGrnRepo = manager.getRepository(GoodsReceipt);
        const txGrnItemRepo = manager.getRepository(GoodsReceiptItem);
        const txSoiRepo = manager.getRepository(SalesOrderItem);
        const txJobRepo = manager.getRepository(SalesOrderItemJob);

        const job = await txJobRepo
          .createQueryBuilder("j")
          .leftJoinAndSelect("j.item", "item")
          .where("j.sales_order_item_id = :soiId", { soiId: soi.id })
          .andWhere("j.parent_job_id IS NULL")
          .orderBy("j.id", "DESC")
          .getOne();

        const customerId = Number(soi.salesOrder?.customer_id || 0);
        if (!customerId) {
          throw new Error("A customer is required before receiving free-issue material.");
        }
        grnNumber = await generateCustomerFreeIssueGrnNumber(
          manager,
          customerId,
          soi.salesOrder?.customer_name
        );
        lotNumber = `LOT-${grnNumber.replace(/^GRN-/, "")}`;

        // Create GoodsReceipt inside transaction
        const grn = txGrnRepo.create({
          grnNumber,
          lotNumber,
          receivedDate: dateStr,
          receivedBy: receivedBy || null,
          status: "Received",
          notes:
            notes ||
            `Free issue material received from customer${soi.salesOrder?.customer_name ? ` (${soi.salesOrder.customer_name})` : ""}.`,
          totalReceivedQty: totalQty,
          totalAcceptedQty: totalQty,
          totalRejectedQty: 0,
          jobId: job?.id ?? null,
        });

        const savedGrn = await txGrnRepo.save(grn);
        savedId = savedGrn.id;

        let compEntries = componentQuantities && typeof componentQuantities === "object"
          ? Object.entries(componentQuantities).map(([k, v]) => ({ itemId: Number(k), qty: Number(v) })).filter(e => e.itemId && e.qty > 0)
          : [];

        // Prefer BOM components for free-issue material (customer supplies materials to build the FG).
        if (compEntries.length === 0 && soi.itemId) {
          try {
            const { BOMExplosionService } = require("../services/bomExplosionService");
            const jobForQty = job
              ? Number(job.ordered_qty || 0)
              : 0;
            const reserveQty = Number(soi.reserve_qty || 0);
            const soQty = Number(soi.quantity || 0);
            const nonReserved = Math.max(0, soQty - reserveQty);
            const qtyForBom =
              Number(quantity) > 0
                ? Number(quantity)
                : jobForQty > 0
                  ? jobForQty
                  : nonReserved || soQty || 1;
            const bom = await BOMExplosionService.explodeBOMForItem(Number(soi.itemId), qtyForBom);
            compEntries = bom
              .map((c: any) => ({
                itemId: Number(c.componentItemId),
                qty: Number(c.totalDemand || 0),
              }))
              .filter((e: any) => e.itemId && e.qty > 0);
          } catch (bomErr: any) {
            console.warn("[GRN] Free-issue BOM explosion failed:", bomErr?.message || bomErr);
          }
        }

        // Honor free_issue_components selection from the sales order line when present.
        if (compEntries.length === 0 && soi.free_issue_components) {
          try {
            const parsed = typeof soi.free_issue_components === "string"
              ? JSON.parse(soi.free_issue_components)
              : soi.free_issue_components;
            if (Array.isArray(parsed) && parsed.length > 0) {
              const reserveQtyFi = Number(soi.reserve_qty || 0);
              const soQtyFi = Number(soi.quantity || 0);
              const nonReservedFi = Math.max(0, soQtyFi - reserveQtyFi);
              const qtyForLine =
                Number(quantity) > 0
                  ? Number(quantity)
                  : nonReservedFi || soQtyFi || 1;
              compEntries = parsed
                .map((c: any) => ({
                  itemId: Number(c.itemId || c.componentItemId || c.id),
                  qty: Number(c.qty || c.quantity || c.requiredQuantity || qtyForLine),
                }))
                .filter((e: any) => e.itemId && e.qty > 0);
            }
          } catch {
            /* ignore bad JSON */
          }
        }

        if (compEntries.length > 0 && job) {
          const receiptRows = await getFreeIssueComponentReceiptRows(manager, soi.id, job.id);
          const { parseFreeIssueComponentIds } = require("../services/jobPurchasableMaterialService");
          const freeIssueIds = parseFreeIssueComponentIds(soi.free_issue_components);

          // Only customer-selected free-issue components (not subcontractor-covered BOM lines).
          if (freeIssueIds.size > 0) {
            compEntries = compEntries.filter((c) => freeIssueIds.has(c.itemId));
          }

          const requiredByItem = new Map<number, number>();
          for (const comp of compEntries) {
            const existing = requiredByItem.get(comp.itemId) || 0;
            requiredByItem.set(comp.itemId, Math.max(existing, comp.qty));
          }

          // Reconcile required qty from BOM for free-issue components only
          try {
            const { BOMExplosionService } = require("../services/bomExplosionService");
            const bomDemand = await BOMExplosionService.explodeBOMForJob(job.id);
            for (const d of bomDemand) {
              const id = Number(d.componentItemId);
              if (freeIssueIds.size > 0 && !freeIssueIds.has(id)) continue;
              if (requiredByItem.has(id) || freeIssueIds.size === 0) {
                requiredByItem.set(id, Number(d.totalDemand || 0));
              }
            }
          } catch {
            /* optional */
          }

          const cappedEntries = capFreeIssueReceiveQuantities(
            compEntries.map((c) => ({ itemId: c.itemId, qty: c.qty })),
            requiredByItem,
            receiptRows
          );

          if (cappedEntries.length === 0) {
            throw new Error(
              "Customer free-issue material is already fully received for this job. " +
              "Use the linked Blank PO receive flow for destroyed-piece replacements — do not receive customer GRN again."
            );
          }

          compEntries = cappedEntries.map((c) => ({ itemId: c.itemId, qty: c.qty }));
        }

        if (compEntries.length > 0) {
          for (const comp of compEntries) {
            const grnItem = txGrnItemRepo.create({
              goodsReceiptId: savedGrn.id,
              itemId: comp.itemId,
              receivedQty: comp.qty,
              acceptedQty: comp.qty,
              rejectedQty: 0,
              remainingQty: comp.qty,
              ownershipSource: "customer_free_issue",
              qualityStatus: "Passed",
            });
            await txGrnItemRepo.save(grnItem);

            // Update inventory for component safely in MySQL
            const invCount = await manager.count(ItemInventory, { where: { itemId: comp.itemId } });
            if (invCount === 0) {
              const newInv = manager.getRepository(ItemInventory).create({
                itemId: comp.itemId,
                item: { id: comp.itemId } as any,
                locationId: null,
                quantityOnHand: comp.qty,
                quantityAvailable: comp.qty,
                quantityReserved: 0,
                quantityIncoming: 0,
                quantityDemand: 0,
                lastTransactionDate: new Date()
              });
              await manager.save(newInv);
            } else {
              await manager.createQueryBuilder()
                .update(ItemInventory)
                .set({
                  quantityOnHand: () => `quantity_on_hand + ${comp.qty}`,
                  quantityAvailable: () => `quantity_available + ${comp.qty}`,
                  lastTransactionDate: new Date()
                })
                .where("item_id = :itemId", { itemId: comp.itemId })
                .execute();
            }

            // Automatically allocate to Job (deducts GRN remaining qty)
            if (job) {
              await InventoryService.allocateFromBatch(manager, job.id, comp.itemId, grnItem.id, comp.qty);
            }
          }
        } else {
          // Standard single item receipt fallback
          const grnItem = txGrnItemRepo.create({
            goodsReceiptId: savedGrn.id,
            itemId: soi.itemId,
            receivedQty: totalQty,
            acceptedQty: totalQty,
            rejectedQty: 0,
            remainingQty: totalQty,
            ownershipSource: "customer_free_issue",
            qualityStatus: "Passed",
          });
          await txGrnItemRepo.save(grnItem);

          if (soi.itemId) {
            const invCount = await manager.count(ItemInventory, { where: { itemId: soi.itemId } });
            if (invCount === 0) {
              const newInv = manager.getRepository(ItemInventory).create({
                itemId: soi.itemId,
                item: { id: soi.itemId } as any,
                locationId: null,
                quantityOnHand: totalQty,
                quantityAvailable: totalQty,
                quantityReserved: 0,
                quantityIncoming: 0,
                quantityDemand: 0,
                lastTransactionDate: new Date()
              });
              await manager.save(newInv);
            } else {
              await manager.createQueryBuilder()
                .update(ItemInventory)
                .set({
                  quantityOnHand: () => `quantity_on_hand + ${totalQty}`,
                  quantityAvailable: () => `quantity_available + ${totalQty}`,
                  lastTransactionDate: new Date()
                })
                .where("item_id = :itemId", { itemId: soi.itemId })
                .execute();
            }
          }

          if (job && soi.itemId) {
            await InventoryService.allocateFromBatch(manager, job.id, soi.itemId, grnItem.id, totalQty);
          }
        }

        // Header totals must match component lines (not parent FG quantity).
        const savedLines = await txGrnItemRepo.find({ where: { goodsReceiptId: savedGrn.id } });
        savedGrn.totalReceivedQty = savedLines.reduce((s, line) => s + Number(line.receivedQty || 0), 0);
        savedGrn.totalAcceptedQty = savedLines.reduce((s, line) => s + Number(line.acceptedQty || 0), 0);
        savedGrn.totalRejectedQty = savedLines.reduce((s, line) => s + Number(line.rejectedQty || 0), 0);
        await txGrnRepo.save(savedGrn);

        if (job) {
          const allocationRows = await manager.getRepository(JobMaterialAllocation).find({
            where: { jobId: job.id },
            relations: ["item"],
          });
          const allocatedByItem = new Map<number, number>();
          for (const allocation of allocationRows) {
            allocatedByItem.set(
              allocation.itemId,
              (allocatedByItem.get(allocation.itemId) || 0) + Number(allocation.quantityAllocated || 0)
            );
          }

          const { BOMExplosionService } = require("../services/bomExplosionService");
          const { parseFreeIssueComponentIds } = require("../services/jobPurchasableMaterialService");
          const freeIssueIds = parseFreeIssueComponentIds(soi.free_issue_components);
          const bomDemand = await BOMExplosionService.explodeBOMForJob(job.id);
          const requiredLines = (bomDemand.length > 0
            ? bomDemand.map((d: any) => ({
              componentItemId: Number(d.componentItemId),
              componentName: d.componentItem?.itemName || `Item #${d.componentItemId}`,
              quantity: Number(d.totalDemand || 0),
              unitPrice: Number(d.componentItem?.perUnitPrice || 0),
            }))
            : [{
              componentItemId: Number(soi.itemId),
              componentName: job.item?.itemTitle || `Item #${soi.itemId}`,
              quantity: Number(job.ordered_qty || soi.quantity || totalQty || 0),
              unitPrice: Number(job.item?.price || 0),
            }]
          ).filter((line: { componentItemId: number }) =>
            freeIssueIds.size === 0 || freeIssueIds.has(line.componentItemId)
          );

          const shortageByItem = new Map<number, (typeof freeIssueShortageLines)[number]>();
          for (const line of requiredLines) {
            const shortage = Math.max(0, line.quantity - (allocatedByItem.get(line.componentItemId) || 0));
            if (shortage <= 0) continue;
            const existing = shortageByItem.get(line.componentItemId);
            if (existing) existing.quantity += shortage;
            else shortageByItem.set(line.componentItemId, { ...line, quantity: shortage });
          }
          freeIssueShortageLines = Array.from(shortageByItem.values());
        }

        const freeIssueFullyCovered = freeIssueShortageLines.length === 0;

        // Update Sales Order Item received quantity and GRN number
        soi.received_qty = (soi.received_qty || 0) + (compEntries.length > 0 ? compEntries[0].qty : totalQty);
        soi.grn_number = grnNumber;
        await txSoiRepo.save(soi);

        // Transition Job status out of Waiting for Free Issue Material if material received
        if (job) {
          job.resourcesAllocated = freeIssueFullyCovered;
          job.allocationDate = job.allocationDate || new Date();
          if (freeIssueFullyCovered) {
            job.freeIssueReceivedDate = dateStr;
            const st = String(job.status || "").toLowerCase();
            if (st.includes("waiting for free issue") || st === "waiting for free issue material") {
              job.status =
                job.is_fully_subcontracted || job.sourceType === "subcontract_full"
                  ? "Subcontracted Work"
                  : "Active";
            }
          }
          if (soi.free_issue_eta) {
            job.freeIssueExpectedDate = soi.free_issue_eta;
          }
          if (!job.sourceType || job.sourceType === "standard_manufacture") {
            job.sourceType = "free_issue";
          }
          if (job.sourceType === "subcontract_full" || job.is_fully_subcontracted) {
            job.subcontractMaterialProvided = true;
          }

          let autoNote = "";
          if (soi.free_issue_eta || dateStr) {
            autoNote = buildFreeIssueReceivedNote({
              expectedDate: soi.free_issue_eta || job.freeIssueExpectedDate || null,
              receivedDate: dateStr,
              grnNumber,
            });
          }

          if (autoNote) {
            job.job_notes = updateJobNotesOnFreeIssueReceived({
              existingNotes: job.job_notes,
              newNote: autoNote,
            });
          } else {
            job.job_notes = cleanFreeIssuePendingFromJobNotes(job.job_notes);
          }

          await txJobRepo.save(job);

          try {
            const users = await manager.getRepository(User).find({ select: ["id"] });
            const notificationRepo = manager.getRepository(Notification);
            const payloads = users.map((u: { id: number }) =>
              notificationRepo.create({
                userId: u.id,
                message: freeIssueFullyCovered
                  ? `📦 Free Issue material received for Job #${job.job_number || job.id} (${grnNumber}). Resources allocated.`
                  : `📦 Free Issue material partially received for Job #${job.job_number || job.id} (${grnNumber}). ${freeIssueShortageLines.length} shortage line(s) remain.`,
                type: "job",
                icon: "📦",
                meta: { jobId: job.id, grnNumber, action: "free_issue_received" },
              })
            );
            if (payloads.length) await notificationRepo.save(payloads);
          } catch (notifyErr) {
            console.warn("[GRN] Free-issue notification failed:", notifyErr);
          }

          // Unlock scheduling: activate/create Active ops + auto-assign to machines
          // (Allocate Resources is hidden for free_issue — this is the unlock path.)
          if (freeIssueFullyCovered && !(job.is_fully_subcontracted || job.sourceType === "subcontract_full")) {
            try {
              const scheduleQty = Math.max(
                1,
                Number(job.ordered_qty || 0) ||
                Math.max(0, Number(soi.quantity || 0) - Number(soi.reserve_qty || 0)) ||
                Number(soi.quantity || 1)
              );
              const unlocked = await unlockFreeIssueJobForScheduling(manager, {
                salesOrderItemId: soi.id,
                parentJob: job,
                catalogItemId: soi.itemId,
                scheduleQty,
              });
              console.log(
                `[GRN] Free-issue unlock created/activated ${unlocked.length} operation job(s) for job ${job.id}`
              );
            } catch (childErr: any) {
              console.warn(
                "[GRN] Failed to unlock free-issue scheduling operations:",
                childErr?.message || childErr
              );
            }
          }
        }
      });

      const saved = savedId ? await grnRepo.findOne({ where: { id: savedId }, relations: ["items"] }) : null;
      return res.json({ ok: true, data: saved, shortageLines: freeIssueShortageLines });
    } catch (err: any) {
      console.error("[GRN] Error in receiveFreeIssue:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to receive free issue material" });
    }
  },
  async getByGrnNumber(req: Request, res: Response) {
    try {
      const rawParam = String(req.params.grnNumber || "").trim();
      const decodedParam = decodeURIComponent(rawParam);
      const repo = AppDataSource.getRepository(GoodsReceipt);

      let grn = await repo.findOne({
        where: [
          { grnNumber: decodedParam },
          { grnNumber: rawParam },
          { lotNumber: decodedParam },
          ...(Number.isFinite(Number(decodedParam)) && Number(decodedParam) > 0 ? [{ id: Number(decodedParam) }] : []),
        ],
        relations: ["items", "purchaseOrder", "purchaseOrder.vendor", "purchaseOrder.customer"],
      });

      if (!grn) {
        // Fallback to case-insensitive LIKE search
        grn = await repo
          .createQueryBuilder("grn")
          .leftJoinAndSelect("grn.items", "items")
          .leftJoinAndSelect("grn.purchaseOrder", "purchaseOrder")
          .leftJoinAndSelect("purchaseOrder.vendor", "vendor")
          .leftJoinAndSelect("purchaseOrder.customer", "customer")
          .where("LOWER(grn.grn_number) = LOWER(:p)", { p: decodedParam })
          .orWhere("LOWER(grn.lot_number) = LOWER(:p)", { p: decodedParam })
          .orWhere("grn.grn_number LIKE :likeP", { likeP: `%${decodedParam}%` })
          .getOne();
      }

      if (!grn) {
        return res.status(404).json({ ok: false, message: "GRN details not found." });
      }

      const isFreeIssue = isCustomerFreeIssueGrn(grn);
      const isBlankPoReplacement =
        !isFreeIssue &&
        ((grn.items || []).some(
          (it) => String(it.ownershipSource || "").toLowerCase() === "blank_po_replacement"
        ) ||
          isBlankPurchaseOrder(grn.purchaseOrder));

      let customerName: string | null =
        (grn.purchaseOrder as any)?.customer?.customerName ||
        (grn.purchaseOrder as any)?.customer_name ||
        null;

      if ((isFreeIssue || isBlankPoReplacement) && !customerName) {
        const noteMatch = String(grn.notes || "").match(/from customer\s*\(([^)]+)\)/i);
        if (noteMatch?.[1]) customerName = noteMatch[1].trim();
      }

      if ((isFreeIssue || isBlankPoReplacement) && !customerName && grn.jobId) {
        try {
          const job = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
            where: { id: Number(grn.jobId) },
            relations: ["item", "item.salesOrder"],
          });
          customerName =
            (job?.item?.salesOrder as any)?.customer_name ||
            (job as any)?.customer_name ||
            null;
        } catch {
          /* optional */
        }
      }

      // Enrich items with catalog item names
      const itemIds = (grn.items || []).map((i) => i.itemId).filter((id): id is number => id != null);
      const itemMap = new Map<number, string>();
      if (itemIds.length > 0) {
        const itemRepo = AppDataSource.getRepository(Item);
        const labels = await loadCatalogDisplayNamesByIds(itemRepo, itemIds);
        for (const [id, label] of labels) itemMap.set(id, label);
      }

      return res.json({
        ok: true,
        data: {
          ...grn,
          isFreeIssue,
          isBlankPoReplacement,
          customerName,
          attachments: parseAttachmentList(grn.attachments),
          items: (grn.items || []).map((it) => ({
            ...it,
            itemName: it.itemId ? itemMap.get(it.itemId) || null : null,
            attachments: parseAttachmentList(it.attachments),
          })),
        },
      });
    } catch (err: any) {
      console.error("[GRN] getByGrnNumber error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};
