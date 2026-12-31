import { afterRecordDelete, afterRecordSave, checkRecordSave } from "../services/workflow/recordTagCheck";
import { afterPurchaseOrderSave, checkPurchaseOrderSave } from "../services/workflow/purchaseOrderTagCheck";
import { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { PurchaseAttachment } from "../entity/PurchaseAttachment";
import { RFQ } from "../entity/RFQ";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { CalendarEvent } from "../entity/CalendarEvent";
import { In, Raw } from "typeorm";
import { logRecordHistory, resolveActorName, broadcastDeletionNotification } from "../services/recordHistoryService";
import {
  buildRfqDiffSummaries,
  listRfqEditHistory,
  logRfqEditHistory,
  markRfqEditHistoryRestored,
  snapshotFromRfq,
} from "../services/rfqEditHistoryService";
import {
  diffPurchaseOrderHeaderFields,
  diffPurchaseOrderItemFields,
  logPurchaseOrderItemEditHistory,
  logPurchaseOrderRestoreApplied,
  listPurchaseOrderEditHistory,
  purchaseOrderItemAddDiff,
  purchaseOrderItemRemoveDiff,
  restorePurchaseOrderEditVersion,
  snapshotPurchaseOrderHeader,
  type PurchaseOrderHistoryFieldDiff,
} from "../services/purchaseOrderItemEditHistoryService";
import { ensureVendorActive } from "./vendorController";
import {
  assertVendorEligibleForPurchase,
  VendorNdaNotApprovedError,
} from "../services/vendorNdaEligibility.service";
import { NewTaskNotificationService } from "../services/newTaskNotificationService";
import { JobStatusSyncService } from "../services/jobStatusSyncService";
import { ensureFullySubcontractAssignmentFromPo } from "../services/fullySubcontractSchedulingService";
import { catalogPreviewForItemId, loadCatalogPreviewMap } from "../utils/catalogCoverPreview";
import { INVALID_PHONE_MESSAGE, isValidPhoneNumber } from "../utils/phoneValidation";

/** Truncate string to max length to satisfy DB column constraints */
function truncate(str: string | null | undefined, maxLen: number): string {
  const s = str == null ? "" : String(str);
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen);
}

function normalizePurchaseOrderStatus(value: string | null | undefined): string {
  return String(value || "").toLowerCase().replace(/_/g, " ").trim();
}

function isPurchaseOrderFullyReceived(po: { status?: string | null; receivingStatus?: string | null }): boolean {
  const status = normalizePurchaseOrderStatus(po.status);
  const receiving = normalizePurchaseOrderStatus(po.receivingStatus);
  return status === "received" || receiving === "received";
}

function isPurchaseOrderReceiptStatus(po: { status?: string | null; receivingStatus?: string | null }): boolean {
  const status = normalizePurchaseOrderStatus(po.status);
  const receiving = normalizePurchaseOrderStatus(po.receivingStatus);
  return (
    status === "received" ||
    status === "partially received" ||
    receiving === "received" ||
    receiving === "partially received"
  );
}

const PO_FULLY_RECEIVED_LOCKED_MESSAGE =
  "This purchase order is fully received and locked. No further changes are allowed.";

const PO_ITEMS_LOCKED_AFTER_RECEIPT_MESSAGE =
  "Items cannot be added, removed, or have their quantity or unit price changed after this purchase order is partially received or received.";
import {
  allocateNextPurchaseOrderNumber,
  getNextPurchaseOrderNumberInternal,
  withCollisionRetry,
} from "../utils/sequenceGenerator";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrder } from "../entity/SalesOrder";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Machine } from "../entity/Machine";
import { Vendor } from "../entity/Vendor";
import { createOrUpdatePurchaseOrderInQuickBooks } from "../services/quickbooksSync.service";
import { createOrUpdatePurchaseOrderInXero, sendPurchaseOrderToXero, createXeroSupplierContactFromVendor } from "../services/xeroSync.service";
import { sendMailSafe } from "../config/mailer";
import { scheduleDirectorSummary } from "../services/directorSummary.service";
import { SubcontractSyncService } from "../services/subcontractSyncService";
import {
  loadCatalogDisplayNamesByIds,
  resolvePoLineCatalogDescription,
} from "../utils/catalogItemDisplayNames";
import { sanitizeUserFacingRef } from "../lib/externalAccountingRef";
import { linkBlankPoToPendingDestroyLogs } from "../services/jobComponentConditionService";
import { healSubcontractDraftPoQuantityForPurchaseOrder } from "../services/healSubcontractDraftPoQuantity";

function scheduleQuickBooksPurchaseOrderPush(mrpPoId: number): void {
  void createOrUpdatePurchaseOrderInQuickBooks(mrpPoId).then((r) => {
    if (!r.ok && r.error) {
      console.warn("[QuickBooks] PO outbound:", r.error, { mrpPoId });
    }
  });
}

function scheduleXeroPurchaseOrderPush(mrpPoId: number): void {
  void createOrUpdatePurchaseOrderInXero(mrpPoId).then((r) => {
    if (!r.ok && r.error) {
      console.warn("[Xero] PO outbound:", r.error, { mrpPoId });
    }
  });
}

function scheduleAccountingPurchaseOrderPush(mrpPoId: number): void {
  scheduleQuickBooksPurchaseOrderPush(mrpPoId);
  scheduleXeroPurchaseOrderPush(mrpPoId);
}

type PurchaseOrderAction = "created" | "updated" | "deleted";
async function broadcastPurchaseOrderNotification(
  po: any,
  action: PurchaseOrderAction,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id", "fullName"] });
    if (!users.length) return;
    const actor = users.find((u) => u.id === actorId);
    const actorName = actor?.fullName || "Someone";
    const identifier = po.poNumber || "PO";
    let message = "";
    switch (action) {
      case "created":
        message = `🔔 New purchase order created by ${actorName}: ${identifier}`;
        break;
      case "updated":
        message = `🔔 Purchase order updated by ${actorName}: ${identifier}`;
        break;
      case "deleted":
        message = `🔔 Purchase order deleted by ${actorName}: ${identifier}`;
        break;
    }
    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "purchase_order",
        icon: "🔔",
        meta: { purchaseOrderId: po.id, action, identifier, poNumber: identifier },
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("Purchase Order notification error:", err);
  }
}

export async function generatePurchaseOrderNumber(lastUsedHint?: string | null): Promise<string> {
  return await getNextPurchaseOrderNumberInternal(undefined, lastUsedHint);
}

function normalizePoNumber(value?: string | null) {
  if (!value) return value;
  const v = String(value).trim();
  if (v.startsWith("PO#")) return v;
  if (v.startsWith("PO-")) return v.replace("PO-", "PO#");
  if (v.startsWith("PO")) return v.replace(/^PO\s*/i, "PO#");
  // Plain number e.g. "2021" -> "PO#2021" for consistency
  if (/^\d+$/.test(v)) return `PO#${v}`;
  return v;
}

/** Escape LIKE special chars for SQL */
function escapeLike(s: string): string {
  return s.replace(/%/g, "\\%").replace(/_/g, "\\_");
}

async function markPurchaseOrderCalendarEventsCompleted(
  calendarRepo: { createQueryBuilder: (a: string) => any; update: (id: any, data: any) => Promise<any> },
  po: PurchaseOrder
): Promise<void> {
  const poNumber = po.poNumber || `PO#${po.id}`;
  const poPattern = `%${escapeLike(poNumber)}%`;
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

/** When an expected receive date is set, show it on the calendar unless explicitly opted out. */
function resolveAddToCalendar(flags: {
  expectedReceiveDate?: string | null;
  add_to_calendar?: unknown;
  addToCalendar?: unknown;
}): boolean {
  const hasDate = Boolean(flags.expectedReceiveDate && String(flags.expectedReceiveDate).trim());
  if (!hasDate) return false;
  const explicit = flags.add_to_calendar ?? flags.addToCalendar;
  if (explicit === undefined || explicit === null) return true;
  return Boolean(explicit);
}
async function findOrCreatePoCalendarEvent(
  calendarRepo: { createQueryBuilder: (a: string) => any; create: (a: any) => any; save: (a: any) => Promise<any>; remove: (a: any) => Promise<any> },
  date: string,
  itemLabel: string,
  poNumber: string,
  description: string,
  actorUserId: number | null
): Promise<number> {
  const itemPattern = `%${escapeLike(itemLabel)}%`;
  const poPattern = `%${escapeLike(poNumber)}%`;
  const existingList = await calendarRepo
    .createQueryBuilder("ev")
    .where("ev.type = :type", { type: "event" })
    .andWhere("ev.date = :date", { date })
    .andWhere("(ev.title LIKE :item OR ev.description LIKE :item)", { item: itemPattern })
    .andWhere("(ev.title LIKE :po OR ev.description LIKE :po)", { po: poPattern })
    .getMany();
  if (existingList.length > 0) {
    const [keep, ...duplicates] = existingList;
    for (const dup of duplicates) {
      await calendarRepo.remove(dup);
    }
    return keep.id;
  }
  const newEvent = calendarRepo.create({
    type: "event",
    title: itemLabel,
    description,
    date,
    isFullDay: 1,
    priority: "medium",
    createdBy: actorUserId ?? undefined,
    assignedTo: actorUserId ?? undefined,
    // PO receive items are included in the daily 6 AM digest — not per-item reminder emails.
    notificationSent: 1,
    isCompleted: 0,
  });
  const saved = await calendarRepo.save(newEvent);
  return saved.id;
}

/** Validate job and optional sales_order_id: job must exist and job.item.salesOrder.id must match sales_order_id when both provided. */
async function validateJobAndSalesOrderLink(
  salesOrderItemJobId: number | null | undefined,
  salesOrderId: number | null | undefined
): Promise<{ salesOrderId: number | null; salesOrderItemJobId: number | null }> {
  if (!salesOrderItemJobId && !salesOrderId) return { salesOrderId: null, salesOrderItemJobId: null };
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const soRepo = AppDataSource.getRepository(SalesOrder);

  let soId: number | null = null;
  let jobId: number | null = null;

  if (salesOrderItemJobId) {
    const job = await jobRepo.findOne({
      where: { id: Number(salesOrderItemJobId) },
      relations: ["item", "item.salesOrder"],
    });
    if (!job) throw new Error("Job not found");
    jobId = job.id;
    soId = job.item?.salesOrder?.id ?? null;

    if (salesOrderId != null && soId !== Number(salesOrderId)) {
      throw new Error("Sales order does not match the job");
    }
  } else if (salesOrderId) {
    const so = await soRepo.findOne({ where: { id: Number(salesOrderId) } });
    if (!so) throw new Error("Sales order not found");
    soId = so.id;
  }

  return {
    salesOrderId: soId,
    salesOrderItemJobId: jobId,
  };
}

/** When a subcontract PO is linked to a job, push the chosen vendor to the job, SO line, and quotation. */
async function propagateSubcontractVendorFromLinkedPo(po: PurchaseOrder): Promise<void> {
  if (!po.salesOrderItemJobId || !po.vendorId) return;
  try {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const job = await jobRepo.findOne({
      where: { id: Number(po.salesOrderItemJobId) },
      relations: ["item"],
    });
    if (!job?.is_fully_subcontracted) return;
    const vid = Number(po.vendorId);
    let touched = false;
    if (job.vendor_id !== vid) {
      job.vendor_id = vid;
      await jobRepo.save(job);
      touched = true;
    }
    if (job.item && job.item.vendor_id !== vid) {
      job.item.vendor_id = vid;
      await AppDataSource.getRepository(SalesOrderItem).save(job.item);
      touched = true;
    }
    if (touched) {
      await SubcontractSyncService.syncFromJob(job.id, true, vid);
    }
  } catch (e) {
    console.warn("[PurchaseOrder] propagateSubcontractVendorFromLinkedPo:", e);
  }
}

export const purchaseOrderController = {
  async getNextPurchaseOrderNumber(req: Request, res: Response) {
    try {
      const lastUsed = (req.query?.lastUsed as string) || null;
      const nextNumber = await generatePurchaseOrderNumber(lastUsed);
      return res.json({ ok: true, nextNumber });
    } catch (err: any) {
      console.error("[PO Debug] getNextPurchaseOrderNumber error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Error fetching next PO number" });
    }
  },
  async createPurchaseOrder(req: Request, res: Response) {
    try {
      const body = req.body;
      if (body.items != null && !Array.isArray(body.items)) {
        return res.status(400).json({ success: false, message: "Purchase order items must be an array." });
      }
      if (!Array.isArray(body.items)) {
        body.items = [];
      }
      let poId: number = 0;
      const actorUserId = (req as any).userId || body.created_by_user_id || null;
      const actorName = await resolveActorName(actorUserId, null);

      if (!body.vendor_id && !body.customer_id) {
        return res.status(400).json({ success: false, message: "Either vendor_id or customer_id is required." });
      }

      const rawVendorPhone = body.vendor_phone !== undefined ? body.vendor_phone : body.vendorPhone;
      if (rawVendorPhone != null && String(rawVendorPhone).trim() !== "" && !isValidPhoneNumber(rawVendorPhone)) {
        return res.status(400).json({ success: false, message: INVALID_PHONE_MESSAGE });
      }

      const isCustomerBlankPreCheck = Boolean(body.customer_id && Number(body.customer_id) > 0);
      if (!isCustomerBlankPreCheck && body.vendor_id) {
        try {
          await assertVendorEligibleForPurchase(body.vendor_id);
        } catch (ndaErr) {
          if (ndaErr instanceof VendorNdaNotApprovedError) {
            return res.status(ndaErr.httpStatus).json({
              success: false,
              code: ndaErr.code,
              message: ndaErr.message,
            });
          }
          throw ndaErr;
        }
      }
      const linkValidation = await validateJobAndSalesOrderLink(
        body.sales_order_item_job_id != null ? Number(body.sales_order_item_job_id) : null,
        body.sales_order_id != null ? Number(body.sales_order_id) : null
      );

      const isCustomNumber = Boolean(body.is_custom_number);
      const customPoNumber = normalizePoNumber((body.po_number || "").trim()) || null;
      let finalPoNumber: string = "";

      try {
        await withCollisionRetry(async (attempt) => {
          await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
            finalPoNumber = await allocateNextPurchaseOrderNumber({
              manager: transactionalEntityManager,
              requestedNumber: attempt === 1 ? customPoNumber : null,
              isCustom: isCustomNumber,
              lastUsedHint: body.last_used_po_hint || null,
            });

            const repo = transactionalEntityManager.getRepository(PurchaseOrder);
            const itemsRepo = transactionalEntityManager.getRepository(PurchaseOrderItem);
            const calendarRepo = transactionalEntityManager.getRepository(CalendarEvent);
            // Note: Item repo for read-only catalog lookup can be outside or inside. Inside is fine.
            const itemRepo = transactionalEntityManager.getRepository(Item);

            const isCustomerBlank = Boolean(body.customer_id && Number(body.customer_id) > 0);
            const po = repo.create({
              poNumber: finalPoNumber,
              vendorId: isCustomerBlank ? null : (body.vendor_id || null),
              customerId: body.customer_id || null,
              createdDate: body.created_date ? new Date(body.created_date) : new Date(),
              status: body.status || "Draft",
              poType: isCustomerBlank && body.po_type === "Subcontractor" ? "Standard" : (body.po_type || "Standard"),
          receivingStatus: body.receiving_status || null,
          notesToVendor: body.notes_to_vendor || null,
          additionalNote: body.additional_note || null,
          discount: String(body.discount || 0),
          discountType: body.discount_type === "percent" || body.discountType === "percent" ? "percent" : "amount",
          discountValue: Number(body.discount_value ?? body.discountValue ?? 0),
          tax: String(body.tax || 0),
          receivedQuantityTotal: body.received_quantity_total || 0,
          createdByUserId: actorUserId || body.created_by_user_id || 0,
          shipTo: body.ship_to || null,
          billTo: body.bill_to || null,
          leadTimeDays: body.lead_time_days != null ? Number(body.lead_time_days) : null,
          quoteRef: sanitizeUserFacingRef(body.quote_ref) || null,
          currencyCode: body.currency_code != null ? String(body.currency_code).trim() || null : null,
          priority: body.priority != null ? String(body.priority).trim() || null : null,
          shippingMethod: body.shipping_method != null ? String(body.shipping_method).trim() || null : null,
          paymentTerms: body.payment_terms != null ? String(body.payment_terms).trim() || null : null,
          vendorAddress: body.vendor_address != null ? String(body.vendor_address).trim() || null : null,
          vendorPhone: rawVendorPhone != null ? String(rawVendorPhone).trim() || null : null,
          vendorSpecialty: body.vendor_specialty != null ? String(body.vendor_specialty).trim() || null : null,
          pointOfContact: body.point_of_contact != null ? String(body.point_of_contact).trim() || null : null,
          shippingCost: Number(body.shipping_cost ?? body.shippingCost ?? 0),
          certificationsCharge: Number(body.certifications_charge ?? body.certificationsCharge ?? 0),
          certificationsTitle: body.certifications_title !== undefined ? (body.certifications_title || null) : body.certificationsTitle !== undefined ? (body.certificationsTitle || null) : null,
          requiredDocumentation: Array.isArray(body.required_documentation)
            ? JSON.stringify(body.required_documentation)
            : null,
          salesOrderId: linkValidation.salesOrderId,
          salesOrderItemJobId: linkValidation.salesOrderItemJobId,
          includeTax: body.include_tax !== undefined ? Boolean(body.include_tax) : true,
        });

        await repo.save(po);
        poId = po.id;

        let savedItems: PurchaseOrderItem[] = [];
        if (Array.isArray(body.items)) {
          const items = await Promise.all(
            body.items.map(async (i: any) => {
              const addToCalendar = resolveAddToCalendar({
                expectedReceiveDate: i.expected_receive_date,
                add_to_calendar: i.add_to_calendar,
                addToCalendar: i.addToCalendar,
              });
              let calendarEventId = i.calendar_event_id ?? i.calendarEventId ?? null;
              const poIsReceived = ((po.status || "").toString().toLowerCase() === "received") || ((po.receivingStatus || "").toString().toLowerCase() === "received");
              if (addToCalendar && i.expected_receive_date && !calendarEventId && !poIsReceived) {
                const eventTitle = i.item_description || i.item_number || "PO Item";
                const desc = `PO: ${po.poNumber} — Item: ${i.item_number || "N/A"}\nQty: ${i.order_quantity || 0}`;
                calendarEventId = await findOrCreatePoCalendarEvent(
                  calendarRepo,
                  i.expected_receive_date,
                  eventTitle,
                  po.poNumber || `PO#${po.id}`,
                  desc,
                  actorUserId ? Number(actorUserId) : null
                );
              }

              let itemData = {
                itemNumber: truncate(i.item_number, 100) || "",
                itemDescription: truncate(i.item_description, 255) || "",
                unitPrice: Number(i.unit_price || 0),
                orderQuantity: Number(i.order_quantity || 0),
                pieces: Number(i.pieces || 0),
                subtotal: Number(i.subtotal || (Number(i.order_quantity || 0) * Number(i.unit_price || 0)) || 0),
                accountingCode: truncate(i.accounting_code, 100) || null,
                itemNotes: i.item_notes || null,
                expectedReceiveDate: i.expected_receive_date || null,
                parentItemId: i.parent_item_id || null,
                itemId: i.item_id || null,
                standardOrderQuantity: Number(i.standard_order_quantity || 0) || null,
                minOrderQuantity: Number(i.min_order_quantity || 0) || null,
                addToCalendar: addToCalendar ? 1 : 0,
                calendarEventId: calendarEventId ? Number(calendarEventId) : null,
              };

              // If itemId provided, fetch from catalog and auto-populate
              if (i.item_id) {
                try {
                  const catalogItem = await itemRepo.findOne({
                    where: { id: i.item_id },
                    relations: ["vendor"],
                  });
                  if (catalogItem) {
                    itemData.itemNumber = truncate(catalogItem.itemId, 100) || itemData.itemNumber || "";
                    const fromCatalog = await resolvePoLineCatalogDescription(
                      itemRepo,
                      catalogItem.id,
                      i.item_description
                    );
                    itemData.itemDescription = truncate(fromCatalog, 255) || "";
                    // Keep an explicit client unit_price (e.g. Sales Order base price for
                    // subcontract POs). Do not replace with catalog price or re-apply markup.
                    const rawClientPrice = i.unit_price;
                    const hasExplicitUnitPrice =
                      rawClientPrice !== undefined &&
                      rawClientPrice !== null &&
                      rawClientPrice !== "";
                    if (!hasExplicitUnitPrice) {
                      itemData.unitPrice =
                        catalogItem.default_unit_price ||
                        catalogItem.perUnitPrice ||
                        itemData.unitPrice;
                    }
                    itemData.itemId = catalogItem.id;
                  }
                } catch (err) {
                  console.error("Error fetching catalog item:", err);
                  // Continue with provided data if catalog fetch fails
                }
              }

              return itemsRepo.create({
                poId: po.id,
                ...itemData,
              });
            })
          );
          await itemsRepo.save(items);
          savedItems = items;
        }

        if (po.customerId && !po.vendorId && linkValidation.salesOrderItemJobId && savedItems.length > 0) {
          await linkBlankPoToPendingDestroyLogs(transactionalEntityManager, {
            jobId: linkValidation.salesOrderItemJobId,
            poNumber: po.poNumber,
            items: savedItems.map((line) => ({
              itemId: Number(line.itemId || 0),
              quantity: Number(line.orderQuantity || 0),
              itemName: line.itemDescription || line.itemNumber || undefined,
            })),
          });
        }

        await ensureFullySubcontractAssignmentFromPo(transactionalEntityManager, po);

        // Handle attachments
        if (Array.isArray(body.attachments)) {
          const attachmentsRepo = transactionalEntityManager.getRepository(PurchaseAttachment);
          const newAttachments = body.attachments.map((a: any) =>
            attachmentsRepo.create({
              poId: po.id,
              fileName: a.name || a.fileName || "attachment",
              filePath: a.path || a.filePath || "",
              uploadedByUserId: actorUserId || 0,
            })
          );
          await attachmentsRepo.save(newAttachments);
        }

        // Vendor replacement POs can land on the sales order as an extra cost line.
        // Blank POs are customer material (no vendor) and must not create a sales order line or job.
        const isBlankCustomerPo = Boolean(po.customerId && !po.vendorId);
        if (
          body.is_replacement &&
          !isBlankCustomerPo &&
          linkValidation.salesOrderId &&
          savedItems.length > 0
        ) {
          const soItemsRepo = transactionalEntityManager.getRepository(SalesOrderItem);
          const newSoItems = savedItems.map((poItem) =>
            soItemsRepo.create({
              salesOrder: { id: linkValidation.salesOrderId } as any,
              itemSubtitle: "__ADDITIONAL_COST__",
              itemTitle: `Replacement Material (PO ${po.poNumber}) - ${poItem.itemDescription || poItem.itemNumber || "Item"}`,
              price: Number(poItem.unitPrice || 0),
              quantity: Number(poItem.orderQuantity || 1),
              total: Number(poItem.subtotal || 0),
            })
          );
          await soItemsRepo.save(newSoItems);
        }
        poId = po.id;
      });
    });
    } catch (allocErr: any) {
      if (allocErr.isCustomDuplicate || allocErr.message === "Purchase order number already exists") {
        return res.status(400).json({ success: false, message: "Purchase order number already exists" });
      }
      throw allocErr;
    }

      // Fetch fresh PO after transaction commits successfully
      const po = await AppDataSource.getRepository(PurchaseOrder).findOne({
        where: { id: poId },
        relations: ["items"],
      });

      // ✅ Safe Side Effects (run ONLY AFTER database transaction is fully committed)
      if (po) {
        // 1. In-app notifications & Emails
        try {
          const userId = (req as any).userId || null;
          await broadcastPurchaseOrderNotification(po, "created", userId);

          const creator = userId
            ? await AppDataSource.getRepository(User).findOne({ where: { id: userId } })
            : null;
          const itemDueDates = (po.items || [])
            .map((it) => it.expectedReceiveDate)
            .filter((d): d is string => !!d && typeof d === "string");
          const dueDateFromItems = itemDueDates.length > 0 ? itemDueDates.sort()[0] : "";

          const relatedReferences: Array<{ type: string; label: string }> = [
            { type: "Purchase Order", label: po.poNumber },
          ];

          if (linkValidation.salesOrderId) {
            const soObj = await AppDataSource.getRepository(SalesOrder).findOne({ where: { id: linkValidation.salesOrderId } });
            if (soObj?.sales_order_number) {
              relatedReferences.push({ type: "Sales Order", label: soObj.sales_order_number });
            }
          }

          if (linkValidation.salesOrderItemJobId) {
            const jobObj = await AppDataSource.getRepository(SalesOrderItemJob).findOne({ where: { id: linkValidation.salesOrderItemJobId } });
            if (jobObj) {
              relatedReferences.push({ type: "Job", label: jobObj.job_number || `#${jobObj.id}` });
            }
          }

          const cleanedQuoteRef = sanitizeUserFacingRef(po.quoteRef);
          if (cleanedQuoteRef) {
            if (/^QT-/i.test(cleanedQuoteRef)) {
              relatedReferences.push({ type: "Quotation", label: cleanedQuoteRef });
            } else {
              relatedReferences.push({ type: "Vendor Quote Ref", label: cleanedQuoteRef });
            }
          }

          let vendorName = "";
          if (po.vendorId) {
            const vendorObj = await AppDataSource.getRepository(Vendor).findOne({ where: { id: po.vendorId } });
            if (vendorObj) vendorName = vendorObj.vendorName;
          }

          const itemsDescList = (po.items || [])
            .map((i) => `${i.itemDescription || i.itemNumber || "Item"} (Qty: ${i.orderQuantity})`)
            .filter(Boolean)
            .join("; ");

          const descParts: string[] = [];
          if (vendorName) descParts.push(`Vendor: ${vendorName}`);
          if (itemsDescList) descParts.push(`Items: ${itemsDescList}`);
          if (po.additionalNote || po.notesToVendor) descParts.push(`Notes: ${po.additionalNote || po.notesToVendor}`);

          const richDescription = descParts.length > 0 ? descParts.join(" • ") : "Purchase Order Created.";

          NewTaskNotificationService.scheduleNewTaskNotification({
            taskTitle: `New Purchase Order (${po.poNumber})`,
            headerTitleLine1: "NEW PURCHASE ORDER",
            headerTitleLine2: "CREATED",
            headerSubtitle: "Summary of new purchase order generated in MRP system.",
            priority: po.priority || "Medium",
            department: "Purchasing",
            createdBy: creator?.fullName || actorName || "Someone",
            assignedTo: "All Employees",
            dueDate: dueDateFromItems,
            status: po.status || "Draft",
            description: richDescription,
            relatedReferences,
          });
        } catch (notifyErr) {
          console.error("[NewTaskNotification] Error in createPurchaseOrder notifications:", notifyErr);
        }

        if (po.vendorId) {
          await ensureVendorActive(po.vendorId);
        }

        // 2. Subcontract propagation, History Logging, Accounting & MRP
        try {
          await propagateSubcontractVendorFromLinkedPo(po);
        } catch (subErr) {
          console.warn("[PurchaseOrder] Subcontract propagation warning:", subErr);
        }

        try {
          await logRecordHistory({
            recordType: "purchase-order",
            recordId: po.id,
            action: "created",
            userId: actorUserId,
            fallbackName: actorName || null,
          });
        } catch (histErr) {
          console.warn("[PurchaseOrder] History log warning:", histErr);
        }

        try {
          const { MRPRecalculationService } = require("../services/mrpRecalculationService");
          await MRPRecalculationService.recalculateForPurchaseOrder(poId);
        } catch (mrpErr) {
          console.warn("[PurchaseOrder] MRP recalculation warning:", mrpErr);
        }

        try {
          scheduleAccountingPurchaseOrderPush(poId);
        } catch (accErr) {
          console.warn("[PurchaseOrder] Accounting push warning:", accErr);
        }
      }

      if (po?.id || poId) {
        await afterPurchaseOrderSave({
          id: Number(po?.id || poId),
          label: `Purchase Order ${po?.poNumber || finalPoNumber}`,
          userId: actorUserId,
        });
      }
      return res.json({
        success: true,
        message: "Purchase order created",
        data: {
          id: po?.id || poId,
          poNumber: po?.poNumber || finalPoNumber,
          createdByUserId: po?.createdByUserId || actorUserId || null,
          createdByUserName: actorName || undefined,
          created_by_user_name: actorName || undefined,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async createSubcontractorPO(req: Request, res: Response) {
    try {
      const { assignment_id, vendor_id, unit_price, expected_date, notes } = req.body;
      const actorUserId = (req as any).userId || null;
      const actorName = await resolveActorName(actorUserId, null);

      if (!assignment_id || !vendor_id) {
        return res.status(400).json({ ok: false, message: "Missing required fields (assignment_id, vendor_id)" });
      }

      try {
        await assertVendorEligibleForPurchase(vendor_id);
      } catch (ndaErr) {
        if (ndaErr instanceof VendorNdaNotApprovedError) {
          return res.status(ndaErr.httpStatus).json({
            ok: false,
            code: ndaErr.code,
            message: ndaErr.message,
          });
        }
        throw ndaErr;
      }

      const finalPoNumber = await generatePurchaseOrderNumber();
      let newPoId: number | null = null;
      let assignmentJobId: number | null = null;
      let assignmentSalesOrderId: number | null = null;

      await AppDataSource.manager.transaction(async (manager) => {
        const assignmentRepo = manager.getRepository(JobScheduleAssignment);
        const poRepo = manager.getRepository(PurchaseOrder);
        const poItemRepo = manager.getRepository(PurchaseOrderItem);
        const calendarRepo = manager.getRepository(CalendarEvent);
        const jobRepo = manager.getRepository(SalesOrderItemJob);

        // 1. Fetch the assignment
        const assignment = await assignmentRepo.findOne({
          where: { id: assignment_id },
          relations: ["job", "job.item", "job.item.salesOrder", "machine"]
        });

        if (!assignment) {
          throw new Error("Job Schedule Assignment not found");
        }

        assignmentJobId = assignment.job.id;
        assignmentSalesOrderId = assignment.job?.item?.salesOrder?.id || null;

        // 2. Create the Purchase Order
        const po = poRepo.create({
          poNumber: finalPoNumber,
          vendorId: vendor_id,
          createdDate: new Date(),
          status: "Draft",
          poType: "Subcontractor",
          notesToVendor: notes || null,
          createdByUserId: actorUserId || 0,
          salesOrderId: assignmentSalesOrderId,
          salesOrderItemJobId: assignmentJobId,
          jobScheduleAssignmentId: assignment.id,
          includeTax: true,
        });

        const savedPo = await poRepo.save(po);
        newPoId = savedPo.id;

        // 3. Create the single PO Item representing the operation
        const itemDesc = `Subcontractor Operation for Job #${assignment.job?.job_number || assignment.job.id} - ${assignment.job?.item?.itemTitle || 'Unknown Item'}`;

        let expectedReceiveDate = expected_date ? new Date(expected_date) : null;

        const poItem = poItemRepo.create({
          poId: savedPo.id,
          itemNumber: `JOB-${assignment.job.id}-OP`,
          itemDescription: truncate(itemDesc, 255),
          unitPrice: unit_price || 0,
          orderQuantity: assignment.assignedQuantity || assignment.job?.ordered_qty || 1,
          subtotal: (unit_price || 0) * (assignment.assignedQuantity || assignment.job?.ordered_qty || 1),
          expectedReceiveDate: expectedReceiveDate ? expectedReceiveDate.toISOString().split('T')[0] : null,
          addToCalendar: 1, // Let's add it to the calendar
        });

        // 4. Create Calendar Event since addToCalendar is 1
        if (expectedReceiveDate) {
          const newEvent = calendarRepo.create({
            type: "event",
            title: `Subcontractor Return: ${poItem.itemNumber}`,
            description: `PO: ${savedPo.poNumber} — Operation: ${itemDesc}`,
            date: expectedReceiveDate.toISOString().split('T')[0],
            isFullDay: 1,
            priority: "medium",
            createdBy: actorUserId ? Number(actorUserId) : undefined,
            assignedTo: actorUserId ? Number(actorUserId) : undefined,
            notificationSent: 0,
            isCompleted: 0,
          });
          const savedEvent = await calendarRepo.save(newEvent);
          poItem.calendarEventId = savedEvent.id;
        }

        await poItemRepo.save(poItem);

        // 5. Update the Assignment Status to "running" directly
        assignment.schedulingStatus = "running";
        assignment.actualStartTime = assignment.actualStartTime || new Date(); // Only set if not already set by prior setup
        assignment.actualOperationStartTime = new Date();
        await assignmentRepo.save(assignment);

        // In-app broadcast + New Task email run ONLY after this transaction commits.
      });

      if (newPoId) {
        const savedPo = await AppDataSource.getRepository(PurchaseOrder).findOne({
          where: { id: newPoId },
          relations: ["items"],
        });

        // In-app notify — isolated so email failure cannot skip it (and vice versa).
        if (savedPo) {
          try {
            await broadcastPurchaseOrderNotification(savedPo, "created", actorUserId);
          } catch (broadcastErr) {
            console.error(
              "[PurchaseOrder] createSubcontractorPO in-app broadcast failed (PO exists):",
              broadcastErr
            );
          }
        }

        try {
          const creator = actorUserId
            ? await AppDataSource.getRepository(User).findOne({ where: { id: actorUserId } })
            : null;
          const poItem = savedPo?.items?.[0];

          let linkedSoNo = "";
          let linkedJobNo = "";
          if (assignmentJobId) {
            const jobObj = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
              where: { id: assignmentJobId },
              relations: ["item", "item.salesOrder"],
            });
            if (jobObj) {
              linkedJobNo = jobObj.job_number || `#${jobObj.id}`;
              if (jobObj.item?.salesOrder?.sales_order_number) {
                linkedSoNo = jobObj.item.salesOrder.sales_order_number;
              }
            }
          }

          const relatedReferences: Array<{ type: string; label: string }> = [
            { type: "Purchase Order", label: savedPo?.poNumber || finalPoNumber },
          ];
          if (linkedSoNo) relatedReferences.push({ type: "Sales Order", label: linkedSoNo });
          if (linkedJobNo) relatedReferences.push({ type: "Job", label: linkedJobNo });

          let vendorName = "";
          if (savedPo?.vendorId) {
            const vendorObj = await AppDataSource.getRepository(Vendor).findOne({
              where: { id: savedPo.vendorId },
            });
            if (vendorObj) vendorName = vendorObj.vendorName;
          }
        } catch (err) {
          console.error("[NewTaskNotification] Error in createSubcontractorPO:", err);
        }

        await logRecordHistory({
          recordType: "purchase-order",
          recordId: newPoId,
          action: "created",
          userId: actorUserId,
          fallbackName: actorName || null,
        });
      }

      if (newPoId) {
        scheduleAccountingPurchaseOrderPush(newPoId);
        await afterPurchaseOrderSave({ id: Number(newPoId), label: `Purchase Order ${finalPoNumber}`, userId: actorUserId });
      }

      return res.json({
        ok: true,
        message: "Subcontractor PO created and Operation started successfully",
        data: { poId: newPoId, poNumber: finalPoNumber }
      });

    } catch (err: any) {
      console.error("[PurchaseOrder] createSubcontractorPO error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to create Subcontractor PO" });
    }
  },

  async updatePurchaseOrder(req: Request, res: Response) {
    try {
      const poId = Number(req.params.id);
      let updatedPo: any = null;
      const actorUserId = (req as any).userId || null;
      const actorName = await resolveActorName(actorUserId, null);

      const body = req.body;

      if (body.vendor_id !== undefined) {
        const poForVendorCheck = await AppDataSource.getRepository(PurchaseOrder).findOne({
          where: { id: poId },
        });
        if (!poForVendorCheck) {
          return res.status(404).json({ ok: false, message: "PO not found" });
        }
        const finalCustomerId =
          body.customer_id !== undefined ? body.customer_id : poForVendorCheck.customerId;
        const isCustomerBlank = Boolean(finalCustomerId && Number(finalCustomerId) > 0);
        const newVendorId = isCustomerBlank
          ? null
          : body.vendor_id !== undefined
            ? body.vendor_id || null
            : poForVendorCheck.vendorId;
        const oldVendorId = poForVendorCheck.vendorId;
        if (newVendorId && Number(newVendorId) !== Number(oldVendorId ?? 0)) {
          try {
            await assertVendorEligibleForPurchase(newVendorId);
          } catch (ndaErr) {
            if (ndaErr instanceof VendorNdaNotApprovedError) {
              return res.status(ndaErr.httpStatus).json({
                ok: false,
                code: ndaErr.code,
                message: ndaErr.message,
              });
            }
            throw ndaErr;
          }
        }
      }
      if (body.items != null && !Array.isArray(body.items)) {
        return res.status(400).json({ ok: false, message: "Purchase order items must be an array." });
      }
      const hasVendorPhone = body.vendor_phone !== undefined || body.vendorPhone !== undefined;
      const rawVendorPhone = body.vendor_phone !== undefined ? body.vendor_phone : body.vendorPhone;
      if (hasVendorPhone && rawVendorPhone != null && String(rawVendorPhone).trim() !== "" && !isValidPhoneNumber(rawVendorPhone)) {
        return res.status(400).json({ ok: false, message: INVALID_PHONE_MESSAGE });
      }
      let linkUpdate: { salesOrderId: number | null; salesOrderItemJobId: number | null } | null = null;
      if (body.sales_order_item_job_id !== undefined || body.sales_order_id !== undefined) {
        linkUpdate = await validateJobAndSalesOrderLink(
          body.sales_order_item_job_id !== undefined && body.sales_order_item_job_id !== null ? Number(body.sales_order_item_job_id) : null,
          body.sales_order_id !== undefined && body.sales_order_id !== null ? Number(body.sales_order_id) : null
        );
      }

      const historyDiffs: PurchaseOrderHistoryFieldDiff[] = [];

      const tagCheck = await checkPurchaseOrderSave(poId, body, actorUserId);
      if (tagCheck.lock) {
        return res.status(403).json({ success: false, ok: false, code: "TAG_LOCKED", message: tagCheck.lock });
      }

      await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
        const repo = transactionalEntityManager.getRepository(PurchaseOrder);
        const calendarRepo = transactionalEntityManager.getRepository(CalendarEvent);
        const po = await repo.findOne({ where: { id: poId } });
        if (!po) throw new Error("PO not found");

        if (isPurchaseOrderFullyReceived(po)) {
          throw new Error(PO_FULLY_RECEIVED_LOCKED_MESSAGE);
        }

        const headerBefore = snapshotPurchaseOrderHeader(po);

        const oldStatus = po.status;
        const oldReceivingStatus = po.receivingStatus;
        const newStatus = body.status ?? po.status;

        const cancelCheckNewStatus = String(newStatus || "").toLowerCase().replace(/_/g, " ");
        const cancelCheckOldStatus = String(oldStatus || "").toLowerCase().replace(/_/g, " ");
        const cancelCheckOldReceiving = String(oldReceivingStatus || "").toLowerCase().replace(/_/g, " ");
        const wasReceivedOrPartial =
          cancelCheckOldStatus === "received" ||
          cancelCheckOldStatus === "partially received" ||
          cancelCheckOldReceiving === "received" ||
          cancelCheckOldReceiving === "partially received";
        if (cancelCheckNewStatus === "cancelled" && wasReceivedOrPartial) {
          throw new Error("Cannot cancel a purchase order that has already been received or partially received.");
        }
        const newReceivingStatus =
          body.receiving_status !== undefined
            ? body.receiving_status
            : body.status !== undefined
              ? body.status
              : po.receivingStatus;

        // Subcontract PO linked to a job waiting on customer free-issue material must stay Draft.
        const leavingDraft =
          String(oldStatus || "").toLowerCase() === "draft" &&
          String(newStatus || "").toLowerCase() !== "draft";
        if (leavingDraft && po.salesOrderItemJobId) {
          const linkedJob = await transactionalEntityManager.getRepository(SalesOrderItemJob).findOne({
            where: { id: Number(po.salesOrderItemJobId) },
            relations: ["item"],
          });
          const customerFreeIssue =
            !!linkedJob?.item?.free_issue ||
            (!!linkedJob?.freeIssueExpectedDate && linkedJob.subcontractMaterialProvided !== false);
          const freeIssuePending =
            customerFreeIssue &&
            !linkedJob?.freeIssueReceivedDate &&
            Number(linkedJob?.item?.received_qty || 0) <= 0 &&
            !linkedJob?.resourcesAllocated;
          if (freeIssuePending) {
            throw new Error(
              "Customer free-issue material for this subcontracted job has not arrived yet. Keep the purchase order in Draft until a Free Issue GRN is created."
            );
          }
        }

        const finalCustomerId = body.customer_id !== undefined ? (body.customer_id || null) : po.customerId;
        const isCustomerBlank = Boolean(finalCustomerId && Number(finalCustomerId) > 0);
        const resolvedVendorId = isCustomerBlank
          ? null
          : (body.vendor_id !== undefined ? (body.vendor_id || null) : po.vendorId);
        const resolvedPoType = isCustomerBlank && (body.po_type === "Subcontractor" || po.poType === "Subcontractor")
          ? "Standard"
          : (body.po_type ?? po.poType);

        const mergePayload: Record<string, unknown> = {
          poNumber: normalizePoNumber(body.po_number) ?? po.poNumber,
          vendorId: resolvedVendorId,
          customerId: finalCustomerId,
          createdDate: body.created_date ? new Date(body.created_date) : po.createdDate,
          status: newStatus,
          poType: resolvedPoType,
          receivingStatus: newReceivingStatus,
          notesToVendor: body.notes_to_vendor ?? po.notesToVendor,
          additionalNote: body.additional_note !== undefined ? body.additional_note : po.additionalNote,
          discount: String(body.discount ?? po.discount),
          discountType: body.discount_type !== undefined
            ? (body.discount_type === "percent" ? "percent" : "amount")
            : body.discountType !== undefined
              ? (body.discountType === "percent" ? "percent" : "amount")
              : po.discountType,
          discountValue: body.discount_value !== undefined
            ? Number(body.discount_value)
            : body.discountValue !== undefined
              ? Number(body.discountValue)
              : po.discountValue,
          tax: String(body.tax ?? po.tax),
          receivedQuantityTotal: body.received_quantity_total ?? po.receivedQuantityTotal,
          shipTo: body.ship_to !== undefined ? body.ship_to : po.shipTo,
          billTo: body.bill_to !== undefined ? body.bill_to : po.billTo,
          leadTimeDays: body.lead_time_days !== undefined ? (body.lead_time_days != null ? Number(body.lead_time_days) : null) : po.leadTimeDays,
          quoteRef: body.quote_ref !== undefined
            ? (sanitizeUserFacingRef(body.quote_ref) || null)
            : (sanitizeUserFacingRef(po.quoteRef) || null),
          currencyCode: body.currency_code !== undefined ? (body.currency_code != null ? String(body.currency_code).trim() || null : null) : po.currencyCode,
          priority: body.priority !== undefined ? (body.priority != null ? String(body.priority).trim() || null : null) : po.priority,
          shippingMethod: body.shipping_method !== undefined ? (body.shipping_method != null ? String(body.shipping_method).trim() || null : null) : po.shippingMethod,
          paymentTerms: body.payment_terms !== undefined ? (body.payment_terms != null ? String(body.payment_terms).trim() || null : null) : po.paymentTerms,
          vendorAddress: body.vendor_address !== undefined ? (body.vendor_address != null ? String(body.vendor_address).trim() || null : null) : po.vendorAddress,
          vendorPhone: hasVendorPhone ? (rawVendorPhone != null ? String(rawVendorPhone).trim() || null : null) : po.vendorPhone,
          vendorSpecialty: body.vendor_specialty !== undefined ? (body.vendor_specialty != null ? String(body.vendor_specialty).trim() || null : null) : po.vendorSpecialty,
          pointOfContact: body.point_of_contact !== undefined ? (body.point_of_contact != null ? String(body.point_of_contact).trim() || null : null) : po.pointOfContact,
          shippingCost: body.shipping_cost !== undefined ? Number(body.shipping_cost) : body.shippingCost !== undefined ? Number(body.shippingCost) : po.shippingCost,
          certificationsCharge: body.certifications_charge !== undefined ? Number(body.certifications_charge) : body.certificationsCharge !== undefined ? Number(body.certificationsCharge) : po.certificationsCharge,
          certificationsTitle: body.certifications_title !== undefined ? (body.certifications_title || null) : body.certificationsTitle !== undefined ? (body.certificationsTitle || null) : po.certificationsTitle,
          requiredDocumentation: body.required_documentation !== undefined
            ? (Array.isArray(body.required_documentation) ? JSON.stringify(body.required_documentation) : null)
            : po.requiredDocumentation,
          includeTax: body.include_tax !== undefined ? Boolean(body.include_tax) : po.includeTax,
        };
        if (linkUpdate) {
          mergePayload.salesOrderId = linkUpdate.salesOrderId;
          mergePayload.salesOrderItemJobId = linkUpdate.salesOrderItemJobId;
        }
        repo.merge(po, mergePayload);
        await repo.save(po);
        historyDiffs.push(...diffPurchaseOrderHeaderFields(headerBefore, po));

        // Handle items update
        const itemsRepo = transactionalEntityManager.getRepository(PurchaseOrderItem);
        if (Array.isArray(body.items)) {
          try {
            // Get existing items for this PO
            const existingItems = await itemsRepo.find({
              where: { poId: po.id },
            });

            const grnCount = await transactionalEntityManager.getRepository(GoodsReceipt).count({
              where: { poId: po.id },
            });
            const itemsLockedAfterReceipt = isPurchaseOrderReceiptStatus(po) || grnCount > 0;
            if (itemsLockedAfterReceipt) {
              const incomingItems = body.items as Array<{
                id?: number;
                order_quantity?: number;
                orderQuantity?: number;
                unit_price?: number;
                unitPrice?: number;
              }>;
              const existingById = new Map(existingItems.map((item) => [item.id, item]));
              const incomingIds = new Set<number>();
              let structureChanged = incomingItems.length !== existingItems.length;
              for (const item of incomingItems) {
                const itemId = Number(item.id);
                if (!itemId || itemId <= 0 || !existingById.has(itemId) || incomingIds.has(itemId)) {
                  structureChanged = true;
                  break;
                }
                incomingIds.add(itemId);
                const existing = existingById.get(itemId)!;
                const incomingQty = item.order_quantity ?? item.orderQuantity;
                if (incomingQty !== undefined && Number(incomingQty) !== Number(existing.orderQuantity)) {
                  structureChanged = true;
                  break;
                }
                const incomingPrice = item.unit_price ?? item.unitPrice;
                if (incomingPrice !== undefined && Number(incomingPrice) !== Number(existing.unitPrice)) {
                  structureChanged = true;
                  break;
                }
              }
              if (!structureChanged) {
                for (const existing of existingItems) {
                  if (!incomingIds.has(existing.id)) {
                    structureChanged = true;
                    break;
                  }
                }
              }
              if (structureChanged) {
                throw new Error(PO_ITEMS_LOCKED_AFTER_RECEIPT_MESSAGE);
              }
            }

            const incomingItems = body.items;
            const itemsToSave: PurchaseOrderItem[] = [];
            const retainedIds = new Set<number>();
            const newlyCreated: PurchaseOrderItem[] = [];

            // Process incoming items
            for (const item of incomingItems) {
              if (item.id && Number(item.id) > 0) {
                // Update existing item
                const existing = existingItems.find((ex) => ex.id === Number(item.id));
                if (existing) {
                  historyDiffs.push(...diffPurchaseOrderItemFields(existing, item));
                  existing.itemNumber = truncate(item.item_number ?? existing.itemNumber, 100);
                  existing.itemDescription = truncate(item.item_description ?? existing.itemDescription, 255);
                  existing.unitPrice = Number(item.unit_price ?? existing.unitPrice);
                  existing.orderQuantity = Number(item.order_quantity ?? existing.orderQuantity);
                  existing.pieces = Number(item.pieces ?? existing.pieces);
                  existing.subtotal = Number(item.subtotal ?? (existing.orderQuantity * existing.unitPrice));
                  existing.accountingCode = truncate(item.accounting_code ?? existing.accountingCode, 100) || null;
                  existing.itemNotes = item.item_notes ?? existing.itemNotes;
                  if (item.expected_receive_date !== undefined) {
                    existing.expectedReceiveDate = item.expected_receive_date;
                  }
                  existing.parentItemId = item.parent_item_id ?? existing.parentItemId;
                  existing.itemId = item.item_id ?? existing.itemId;
                  existing.standardOrderQuantity = item.standard_order_quantity !== undefined ? Number(item.standard_order_quantity || 0) : existing.standardOrderQuantity;
                  existing.minOrderQuantity = item.min_order_quantity !== undefined ? Number(item.min_order_quantity || 0) : existing.minOrderQuantity;
                  const hasDate = Boolean(existing.expectedReceiveDate && String(existing.expectedReceiveDate).trim());
                  existing.addToCalendar = resolveAddToCalendar({
                    expectedReceiveDate: existing.expectedReceiveDate,
                    add_to_calendar: item.add_to_calendar,
                    addToCalendar: item.addToCalendar ?? (hasDate ? existing.addToCalendar : 0),
                  })
                    ? 1
                    : 0;
                  const incomingCalendarEventId = item.calendar_event_id ?? item.calendarEventId;
                  if (incomingCalendarEventId !== undefined) {
                    existing.calendarEventId = incomingCalendarEventId ? Number(incomingCalendarEventId) : null;
                  }
                  const poIsReceived = ((String(newStatus || po.status).toLowerCase() === "received") || (String(newReceivingStatus || po.receivingStatus).toLowerCase() === "received"));
                  if (!existing.addToCalendar || !hasDate || poIsReceived) {
                    if (existing.calendarEventId) {
                      await calendarRepo.update(existing.calendarEventId, { isCompleted: 1, completedAt: new Date() });
                    }
                  } else {
                    const eventPayload: any = {
                      title: existing.itemDescription || existing.itemNumber || "PO Item",
                      description: `PO: ${po.poNumber} — Item: ${existing.itemNumber || "N/A"}\nQty: ${existing.orderQuantity || 0}`,
                      date: existing.expectedReceiveDate || undefined,
                    };
                    if (existing.calendarEventId) {
                      await calendarRepo.update(existing.calendarEventId, {
                        ...eventPayload,
                        isCompleted: 0,
                        completedAt: null,
                      });
                    } else {
                      existing.calendarEventId = await findOrCreatePoCalendarEvent(
                        calendarRepo,
                        String(eventPayload.date || existing.expectedReceiveDate || ""),
                        eventPayload.title,
                        po.poNumber || `PO#${po.id}`,
                        eventPayload.description,
                        actorUserId ? Number(actorUserId) : null
                      );
                    }
                  }
                  itemsToSave.push(existing);
                  retainedIds.add(existing.id);
                } else {
                  // Item ID provided not found...
                  // For safety, treat as new.
                  const addToCalendar = resolveAddToCalendar({
                    expectedReceiveDate: item.expected_receive_date,
                    add_to_calendar: item.add_to_calendar,
                    addToCalendar: item.addToCalendar,
                  });
                  let calendarEventId = item.calendar_event_id ?? item.calendarEventId ?? null;
                  if (addToCalendar && item.expected_receive_date && !calendarEventId) {
                    const eventTitle = item.item_description || item.item_number || "PO Item";
                    const desc = `PO: ${po.poNumber} — Item: ${item.item_number || "N/A"}\nQty: ${item.order_quantity || 0}`;
                    calendarEventId = await findOrCreatePoCalendarEvent(
                      calendarRepo,
                      item.expected_receive_date,
                      eventTitle,
                      po.poNumber || `PO#${po.id}`,
                      desc,
                      actorUserId ? Number(actorUserId) : null
                    );
                  }
                  const newItem = itemsRepo.create({
                    poId: po.id,
                    itemNumber: truncate(item.item_number, 100) || "",
                    itemDescription: truncate(item.item_description, 255) || "",
                    unitPrice: Number(item.unit_price || 0),
                    orderQuantity: Number(item.order_quantity || 0),
                    pieces: Number(item.pieces || 0),
                    subtotal: Number(item.subtotal || (Number(item.order_quantity || 0) * Number(item.unit_price || 0))),
                    accountingCode: truncate(item.accounting_code, 100) || null,
                    itemNotes: item.item_notes || null,
                    expectedReceiveDate: item.expected_receive_date || null,
                    parentItemId: item.parent_item_id || null,
                    itemId: item.item_id || null,
                    standardOrderQuantity: Number(item.standard_order_quantity || 0) || null,
                    minOrderQuantity: Number(item.min_order_quantity || 0) || null,
                    addToCalendar: addToCalendar ? 1 : 0,
                    calendarEventId: calendarEventId ? Number(calendarEventId) : null,
                  });
                  itemsToSave.push(newItem);
                  newlyCreated.push(newItem);
                }
              } else {
                // Create new item
                const addToCalendar = resolveAddToCalendar({
                  expectedReceiveDate: item.expected_receive_date,
                  add_to_calendar: item.add_to_calendar,
                  addToCalendar: item.addToCalendar,
                });
                let calendarEventId = item.calendar_event_id ?? item.calendarEventId ?? null;
                const poIsReceived = ((po.status || "").toString().toLowerCase() === "received") || ((po.receivingStatus || "").toString().toLowerCase() === "received");
                if (addToCalendar && item.expected_receive_date && !calendarEventId && !poIsReceived) {
                  const eventTitle = item.item_description || item.item_number || "PO Item";
                  const desc = `PO: ${po.poNumber} — Item: ${item.item_number || "N/A"}\nQty: ${item.order_quantity || 0}`;
                  calendarEventId = await findOrCreatePoCalendarEvent(
                    calendarRepo,
                    item.expected_receive_date,
                    eventTitle,
                    po.poNumber || `PO#${po.id}`,
                    desc,
                    actorUserId ? Number(actorUserId) : null
                  );
                }
                const newItem = itemsRepo.create({
                  poId: po.id,
                  itemNumber: truncate(item.item_number, 100) || "",
                  itemDescription: truncate(item.item_description, 255) || "",
                  unitPrice: Number(item.unit_price || 0),
                  orderQuantity: Number(item.order_quantity || 0),
                  pieces: Number(item.pieces || 0),
                  subtotal: Number(item.subtotal || (Number(item.order_quantity || 0) * Number(item.unit_price || 0))),
                  accountingCode: truncate(item.accounting_code, 100) || null,
                  itemNotes: item.item_notes || null,
                  expectedReceiveDate: item.expected_receive_date || null,
                  parentItemId: item.parent_item_id || null,
                  itemId: item.item_id || null,
                  standardOrderQuantity: Number(item.standard_order_quantity || 0) || null,
                  minOrderQuantity: Number(item.min_order_quantity || 0) || null,
                  addToCalendar: addToCalendar ? 1 : 0,
                  calendarEventId: calendarEventId ? Number(calendarEventId) : null,
                });
                itemsToSave.push(newItem);
                newlyCreated.push(newItem);
              }
            }

            // Save all items (updates and new)
            if (itemsToSave.length > 0) {
              await itemsRepo.save(itemsToSave);
            }
            for (const created of newlyCreated) {
              if (created.id) historyDiffs.push(purchaseOrderItemAddDiff(created));
            }

            // Delete items that are no longer in the request
            const itemsToDelete = existingItems.filter((ex) => !retainedIds.has(ex.id));
            if (itemsToDelete.length > 0) {
              for (const item of itemsToDelete) {
                historyDiffs.push(purchaseOrderItemRemoveDiff(item));
                if (item.calendarEventId) {
                  await calendarRepo.delete(item.calendarEventId);
                }
              }
              await itemsRepo.remove(itemsToDelete);
            }
          } catch (itemsError: any) {
            if (itemsError?.message === PO_ITEMS_LOCKED_AFTER_RECEIPT_MESSAGE) {
              throw itemsError;
            }
            console.error("[PurchaseOrder] Error updating items:", itemsError);
            throw new Error(`Failed to update items: ${itemsError.message}`);
          }
        }

        // Handle attachments
        if (Array.isArray(body.attachments)) {
          const attachmentsRepo = transactionalEntityManager.getRepository(PurchaseAttachment);
          const existingAtt = await attachmentsRepo.find({ where: { poId: po.id } });
          const newPaths = body.attachments.map((a: any) => a.path || a.filePath);

          for (const ext of existingAtt) {
            if (!newPaths.includes(ext.filePath)) {
              await attachmentsRepo.remove(ext);
            }
          }

          const existingPaths = existingAtt.map(a => a.filePath);
          const newAttachments = body.attachments.filter((a: any) => !existingPaths.includes(a.path || a.filePath)).map((a: any) =>
            attachmentsRepo.create({
              poId: po.id,
              fileName: a.name || a.fileName || "attachment",
              filePath: a.path || a.filePath || "",
              uploadedByUserId: actorUserId || 0,
            })
          );
          if (newAttachments.length > 0) {
            await attachmentsRepo.save(newAttachments);
          }
        }

        const statusLower = (value: unknown) => String(value || "").toLowerCase();
        const newStatusLower = statusLower(newStatus);
        const newReceivingLower = statusLower(newReceivingStatus);
        const oldStatusLower = statusLower(oldStatus);
        const oldReceivingLower = statusLower(oldReceivingStatus);

        if (po.salesOrderItemJobId) {
          await ensureFullySubcontractAssignmentFromPo(transactionalEntityManager, po);
        }

        // In-app broadcast runs AFTER commit (see below) so a later rollback
        // cannot leave a phantom "PO updated" notification.

        // Inventory Logic - Receiving
        // When a GRN exists, inventory is updated by the GRN controller on save. Skip here to avoid double-posting.
        const grnRepo = transactionalEntityManager.getRepository(GoodsReceipt);
        const existingGrn = await grnRepo.findOne({ where: { poId: po.id } });
        const nowReceived = newStatusLower === "received" || newReceivingLower === "received";
        const wasReceived = oldStatusLower === "received" || oldReceivingLower === "received";
        const wasUnposted = (po.receivedQuantityTotal || 0) === 0;

        if (nowReceived && !wasReceived) {
          await markPurchaseOrderCalendarEventsCompleted(calendarRepo, po);
        }

        if (nowReceived && (!wasReceived || wasUnposted)) {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const { InventoryService } = require("../services/InventoryService");
          if (existingGrn) {
            const grnFull = await grnRepo.findOne({
              where: { poId: po.id },
              relations: ["items"],
              order: { id: "DESC" },
            });
            const grnItems = grnFull?.items || [];
            const grnHasReceivedQty = grnItems.some(
              (it: { receivedQty?: number; received_qty?: number }) =>
                Number(it.receivedQty ?? it.received_qty ?? 0) > 0
            );
            if (grnHasReceivedQty && wasUnposted) {
              console.log(`[PurchaseOrder] PO ${po.id} marked Received — posting inventory from GRN...`);
              await InventoryService.receivePurchaseOrderFromGrn(
                transactionalEntityManager,
                po.id,
                grnFull,
                undefined,
                "create"
              );
              await InventoryService.repairMissedGrnInventoryForPo(transactionalEntityManager, po.id);
            } else if (wasUnposted) {
              // Status Received but GRN has no qty — wait for Goods Receive form (avoid double-post later)
              console.log(
                `[PurchaseOrder] PO ${po.id} marked Received with empty GRN — deferring inventory until Goods Receive is filled`
              );
            }
          } else {
            // No GRN yet — do not post from PO lines; Goods Receive will post inventory
            console.log(
              `[PurchaseOrder] PO ${po.id} marked Received with no GRN — deferring inventory until Goods Receive is filled`
            );
          }
        }

        // Auto-assign job-linked vendor material once PO is received (or already was, unposted heal)
        if (nowReceived && po.vendorId && po.salesOrderItemJobId) {
          try {
            const { autoAllocateVendorMaterialPoToJob } = require("../services/vendorMaterialGrnAutoAllocate");
            await autoAllocateVendorMaterialPoToJob(transactionalEntityManager, po);
          } catch (autoAllocErr: any) {
            console.warn(
              "[PurchaseOrder] Vendor material auto-allocation failed:",
              autoAllocErr?.message || autoAllocErr
            );
          }
        }

        // Subcontractor PO Auto-Completion Hook
        if (nowReceived && !wasReceived && po.jobScheduleAssignmentId) {
          const assignmentRepo = transactionalEntityManager.getRepository(JobScheduleAssignment);
          const assignment = await assignmentRepo.findOne({
            where: { id: po.jobScheduleAssignmentId },
            relations: ["job"]
          });
          if (assignment && assignment.schedulingStatus !== "completed") {
            assignment.schedulingStatus = "completed";
            assignment.actualEndTime = new Date();
            assignment.completedAt = new Date();
            await assignmentRepo.save(assignment);
            if (assignment.job?.id) {
              await JobStatusSyncService.syncOperationStatus(assignment.job.id, "completed");
            }

            // Notify users about operation completion
            try {
              const notificationRepo = transactionalEntityManager.getRepository(Notification);
              const opDesc = assignment.job?.job_number || `Job #${assignment.job?.id}`;
              const notifyMsg = `✅ Subcontractor PO (${po.poNumber}) Received: Operation completed for ${opDesc}`;

              const users = await transactionalEntityManager.getRepository(User).find({ select: ["id"] });
              const payloads = users.map((u) => notificationRepo.create({
                userId: u.id,
                message: notifyMsg,
                type: "scheduling",
                icon: "✅",
                meta: { assignmentId: assignment.id, action: "completed" },
              }));
              await notificationRepo.save(payloads);
            } catch (notifyErr) {
              console.error("[PurchaseOrder] Error sending Subcontractor PO completion notification:", notifyErr);
            }
          }
        }

        if (nowReceived && po.salesOrderItemJobId) {
          const jobRepo = transactionalEntityManager.getRepository(SalesOrderItemJob);
          try {
            const { JobSubcontractService } = require("../services/jobSubcontractService");
            const cascade = await JobSubcontractService.onSubcontractPoReceived(transactionalEntityManager, po);
            if (cascade?.completedParent) {
              // Planner reserves finished goods explicitly on the job — do not auto-reserve.
              const completedId = cascade.parentJobId || cascade.completedJobId;
              const fullySubcontractJob = await jobRepo.findOne({
                where: { id: Number(completedId) },
                relations: ["item", "item.salesOrder"],
              });
              if (fullySubcontractJob && fullySubcontractJob.inventory_reserved_at == null) {
                const awaitNote =
                  "Awaiting reservation for Sales Order — vendor goods received; reserve finished units when ready.";
                if (!String(fullySubcontractJob.job_notes || "").includes(awaitNote)) {
                  fullySubcontractJob.job_notes = fullySubcontractJob.job_notes
                    ? `${fullySubcontractJob.job_notes}\n\n${awaitNote}`
                    : awaitNote;
                  await jobRepo.save(fullySubcontractJob);
                }
              } else if (fullySubcontractJob) {
                const {
                  appendAwaitingReserveNoteIfNeeded,
                } = require("../services/jobFinishedGoodsReservation");
                if (appendAwaitingReserveNoteIfNeeded(fullySubcontractJob)) {
                  await jobRepo.save(fullySubcontractJob);
                }
              }
            } else if (!cascade) {
              // Legacy path for fully subcontracted parent jobs not caught above
              const fullySubcontractJob = await jobRepo.findOne({
                where: { id: Number(po.salesOrderItemJobId) },
                relations: ["item", "item.salesOrder"],
              });
              if (
                (String(po.poType || (po as any).po_type || "").toLowerCase().includes("subcontract") || String(po.notesToVendor || (po as any).notes_to_vendor || "").toLowerCase().includes("subcontract")) &&
                (fullySubcontractJob?.is_fully_subcontracted ||
                fullySubcontractJob?.item?.is_subcontracted ||
                String(po.poType || (po as any).po_type || "").toLowerCase().includes("subcontract") || String(po.notesToVendor || (po as any).notes_to_vendor || "").toLowerCase().includes("subcontract"))
              ) {
                const poItems = await itemsRepo.find({ where: { poId: po.id } });
                const totalOrderedQty = poItems.reduce((sum, i) => sum + Number(i.orderQuantity || 0), 0);
                const {
                  getCumulativeAcceptedTotalForPo,
                } = require("../services/grnReceivingMetrics.service");
                const acceptedTotal = await getCumulativeAcceptedTotalForPo(Number(po.id));
                const receivedQty = acceptedTotal > 0 ? acceptedTotal : 0;
                if (receivedQty > 0 && fullySubcontractJob) {
                  const lineQty = Number(fullySubcontractJob.item?.quantity ?? 0);
                  if (lineQty > 0) fullySubcontractJob.ordered_qty = lineQty;
                  const priorProduced = Number(fullySubcontractJob.produced_qty || 0);
                  const ordered = Number(fullySubcontractJob.ordered_qty || lineQty || 0);
                  const combined =
                    priorProduced > 0 && ordered > 0 && priorProduced < ordered
                      ? Math.min(ordered, priorProduced + receivedQty)
                      : receivedQty || ordered;
                  const {
                    appendAwaitingReserveNoteIfNeeded,
                    isFinishedGoodsReservedForSalesOrder,
                  } = require("../services/jobFinishedGoodsReservation");
                  const isReserved = isFinishedGoodsReservedForSalesOrder(fullySubcontractJob);
                  fullySubcontractJob.status = isReserved ? "Completed" : "Waiting for reserve";
                  fullySubcontractJob.produced_qty = combined;
                  const awaitNote =
                    "Awaiting reservation for Sales Order — vendor goods received; reserve finished units when ready.";
                  if (
                    fullySubcontractJob.inventory_reserved_at == null &&
                    !String(fullySubcontractJob.job_notes || "").includes(awaitNote)
                  ) {
                    fullySubcontractJob.job_notes = fullySubcontractJob.job_notes
                      ? `${fullySubcontractJob.job_notes}\n\n${awaitNote}`
                      : awaitNote;
                  } else {
                    appendAwaitingReserveNoteIfNeeded(fullySubcontractJob, awaitNote);
                  }
                  await jobRepo.save(fullySubcontractJob);
                }
              }
            }
          } catch (subErr) {
            console.error("[PurchaseOrder] Subcontract PO completion cascade failed:", subErr);
          }
        } else if (
          po.salesOrderItemJobId &&
          (newStatusLower.includes("partial") || newReceivingLower.includes("partial"))
        ) {
          try {
            const { JobSubcontractService } = require("../services/jobSubcontractService");
            await JobSubcontractService.onSubcontractPoPartiallyReceived(transactionalEntityManager, po);
          } catch (subErr) {
            console.warn("[PurchaseOrder] Subcontract PO partial-receipt cascade failed:", subErr);
          }
        }

        // Optional: Update inventory records (without qty change) when Approved/Ordered
        // This ensures the inventory row exists for "Incoming' calc?
        // Actually "Incoming" calc is usually based on PO items query, not inventory row 'incoming' field.
        // The 'quantityIncoming' field in ItemInventory is often redundant/complex to sync.
        // But if used, we should update it.
        // For now, let's stick to the critical path: Receiving adds to onHand.
        // If we want to support 'quantityIncoming', we'd need a separate service method called on 'Ordered'.

        updatedPo = po;
      });

      // Trigger MRP recalculation
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { MRPRecalculationService } = require("../services/mrpRecalculationService");
        await MRPRecalculationService.recalculateForPurchaseOrder(poId);
      } catch (err) {
        console.warn("[PurchaseOrder] MRP recalculation service not available:", err);
      }

      scheduleAccountingPurchaseOrderPush(poId);

      // Reload with items so the client can remap new line ids after save.
      const freshPo = await AppDataSource.getRepository(PurchaseOrder).findOne({
        where: { id: poId },
        relations: ["items"],
      });
      if (freshPo) {
        try {
          await broadcastPurchaseOrderNotification(freshPo, "updated", actorUserId);
        } catch (broadcastErr) {
          console.error(
            "[PurchaseOrder] update in-app broadcast failed (PO update committed):",
            broadcastErr
          );
        }
        await propagateSubcontractVendorFromLinkedPo(freshPo);
        updatedPo = freshPo;
      }

      if (updatedPo?.id) {
        await logRecordHistory({
          recordType: "purchase-order",
          recordId: updatedPo.id,
          action: "updated",
          userId: actorUserId,
          fallbackName: actorName || null,
        });
        if (historyDiffs.length) {
          await logPurchaseOrderItemEditHistory({
            poId: updatedPo.id,
            diffs: historyDiffs,
            updatedBy: actorName || null,
            updatedByUserId: actorUserId,
          });
        }
      }
      const tagNotices = updatedPo?.id
        ? await afterPurchaseOrderSave({
            id: updatedPo.id,
            label: `Purchase Order ${updatedPo.poNumber || updatedPo.id}`,
            userId: actorUserId,
            userRole: (req as any).userRole,
            check: tagCheck,
          })
        : [];
      return res.json({ success: true, message: "Purchase order updated", data: updatedPo, tagNotices });
    } catch (err: any) {
      const status =
        err.message === "PO not found"
          ? 404
          : err.message === PO_FULLY_RECEIVED_LOCKED_MESSAGE ||
              err.message === PO_ITEMS_LOCKED_AFTER_RECEIPT_MESSAGE
            ? 400
            : 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  },

  async getItemEditHistory(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id) return res.status(400).json({ ok: false, message: "Invalid purchase order id" });
      const versions = await listPurchaseOrderEditHistory(id);
      return res.json({ ok: true, versions });
    } catch (err: any) {
      console.error("[PurchaseOrder] getItemEditHistory error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to load edit history" });
    }
  },

  async restoreItemEditHistory(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const versionGroupId = String(req.body?.versionGroupId || "").trim();
      if (!id || !versionGroupId) {
        return res.status(400).json({ ok: false, message: "purchase order id and versionGroupId are required" });
      }
      const po = await AppDataSource.getRepository(PurchaseOrder).findOne({ where: { id } });
      if (!po) return res.status(404).json({ ok: false, message: "PO not found" });
      if (isPurchaseOrderFullyReceived(po)) {
        return res.status(400).json({ ok: false, message: PO_FULLY_RECEIVED_LOCKED_MESSAGE });
      }
      const restoreGrnCount = await AppDataSource.getRepository(GoodsReceipt).count({ where: { poId: id } });
      if (isPurchaseOrderReceiptStatus(po) || restoreGrnCount > 0) {
        return res.status(400).json({ ok: false, message: PO_ITEMS_LOCKED_AFTER_RECEIPT_MESSAGE });
      }
      const userId = (req as any).userId || null;
      const actorName = await resolveActorName(userId, null);
      const result = await restorePurchaseOrderEditVersion({
        poId: id,
        versionGroupId,
        updatedBy: actorName,
        updatedByUserId: userId,
      });
      if (result.ok === false) {
        return res.status(422).json({ ok: false, message: result.message });
      }
      const refreshed = await AppDataSource.getRepository(PurchaseOrder).findOne({
        where: { id },
        relations: ["items", "vendor"],
      });
      return res.json({ ok: true, restored: result.restored, data: refreshed });
    } catch (err: any) {
      console.error("[PurchaseOrder] restoreItemEditHistory error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to restore version" });
    }
  },

  async markItemEditHistoryRestored(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const versionGroupId = String(req.body?.versionGroupId || "").trim();
      if (!id || !versionGroupId) {
        return res.status(400).json({ ok: false, message: "purchase order id and versionGroupId are required" });
      }
      const userId = (req as any).userId || null;
      const actorName = await resolveActorName(userId, null);
      const result = await logPurchaseOrderRestoreApplied({
        poId: id,
        versionGroupId,
        updatedBy: actorName,
        updatedByUserId: userId,
      });
      if (result.ok === false) {
        return res.status(422).json({ ok: false, message: result.message });
      }
      const versions = await listPurchaseOrderEditHistory(id);
      return res.json({ ok: true, logged: result.logged, versions });
    } catch (err: any) {
      console.error("[PurchaseOrder] markItemEditHistoryRestored error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to log restore" });
    }
  },

  async deletePurchaseOrder(req: Request, res: Response) {
    try {
      const poId = Number(req.params.id);

      await AppDataSource.manager.transaction(async (transactionalEntityManager) => {
        const repo = transactionalEntityManager.getRepository(PurchaseOrder);
        const po = await repo.findOne({ where: { id: poId } });
        if (!po) throw new Error("PO not found");
        if (isPurchaseOrderFullyReceived(po)) {
          throw new Error(PO_FULLY_RECEIVED_LOCKED_MESSAGE);
        }

        // Block delete when GRNs exist — cascade would drop receipts without reversing stock.
        const { GoodsReceipt } = require("../entity/GoodsReceipt");
        const grnCount = await transactionalEntityManager.getRepository(GoodsReceipt).count({
          where: { poId },
        });
        if (grnCount > 0) {
          const err: any = new Error(
            grnCount === 1
              ? "This purchase order cannot be deleted because it has a goods receipt. Cancel or reverse the GRN first."
              : `This purchase order cannot be deleted because it has ${grnCount} goods receipts. Cancel or reverse the GRNs first.`
          );
          err.status = 400;
          throw err;
        }

        const userId = (req as any).userId ? Number((req as any).userId) : null;
        await broadcastPurchaseOrderNotification(po, "deleted", userId || undefined);
        await broadcastDeletionNotification({
          entityName: "Purchase Order",
          identifier: po.poNumber || `PO#${po.id}`,
          userId,
          meta: { purchaseOrderId: po.id },
        });
        await logRecordHistory({
          recordType: "purchase-order",
          recordId: poId,
          action: "deleted",
          userId,
          summary: `Deleted Purchase Order ${po.poNumber || `PO#${po.id}`}`,
        });
        await repo.delete(poId);
      });
      try {
        const { deleteRecordTasks } = await import("../services/workflow/workflowTaskEngine");
        await deleteRecordTasks("purchase_order", poId);
      } catch (wfErr) {
        console.warn("[PurchaseOrder] workflow task cleanup failed", wfErr);
      }

      // Trigger MRP recalculation
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { MRPRecalculationService } = require("../services/mrpRecalculationService");
        // For delete, we pass ID but it's gone? MRP service logic usually needs to just recalculate for items.
        // If PO is gone, we might need itemIds.
        // But the service method `recalculateForPurchaseOrder` probably looks up items. 
        // If PO is deleted, lookup fails.
        // Ideally we should pass itemIds *before* delete.
        // But for now, let's leave it. If it fails, MRP eventually corrects on other triggers.
        await MRPRecalculationService.recalculateForPurchaseOrder(poId);
      } catch (err) {
        console.warn("[PurchaseOrder] MRP recalculation service warning:", err);
      }

      return res.json({ success: true, message: "Purchase order deleted" });
    } catch (err: any) {
      const status =
        err.message === "PO not found"
          ? 404
          : err.message === PO_FULLY_RECEIVED_LOCKED_MESSAGE || Number(err.status) === 400
            ? 400
            : 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  },

  async getSinglePurchaseOrder(req: Request, res: Response) {
    const id = Number(req.params.id);
    try {
      console.log("[PurchaseOrder] getSinglePurchaseOrder -> id:", id);
      const repo = AppDataSource.getRepository(PurchaseOrder);
      const grnRepo = AppDataSource.getRepository(GoodsReceipt);
      const attachmentRepo = AppDataSource.getRepository(PurchaseAttachment);

      // We use a safe fetch approach to identify if specific relations are causing the crash
      let po: any;
      try {
        po = await repo.findOne({
          where: { id },
          relations: ["vendor", "customer", "items", "salesOrder", "salesOrder.quotation", "salesOrderItemJob"],
        });
      } catch (relErr: any) {
        console.error("[PurchaseOrder] Relation fetch failed, trying minimal fetch:", relErr.message);
        po = await repo.findOne({
          where: { id },
          relations: ["vendor", "items"]
        });
      }

      if (!po) {
        console.warn("[PurchaseOrder] getSinglePurchaseOrder -> not found:", id);
        return res.status(404).json({ success: false, message: "PO not found" });
      }

      try {
        const healed = await healSubcontractDraftPoQuantityForPurchaseOrder(po);
        if (healed) {
          po = await repo.findOne({
            where: { id },
            relations: ["vendor", "customer", "items", "salesOrder", "salesOrder.quotation", "salesOrderItemJob"],
          });
          if (!po) {
            return res.status(404).json({ success: false, message: "PO not found" });
          }
        }
      } catch (healErr: any) {
        console.warn("[PurchaseOrder] subcontract draft PO qty heal:", healErr?.message || healErr);
      }

      let grn: GoodsReceipt | null = null;
      try {
        grn = await grnRepo.findOne({
          where: { poId: id },
          order: { createdAt: "DESC" },
        });
      } catch (err) {
        console.warn("[PurchaseOrder] GRN lookup failed:", err);
      }

      let attachments: PurchaseAttachment[] = [];
      try {
        attachments = await attachmentRepo.find({ where: { poId: id } });
      } catch (err) {
        console.warn("[PurchaseOrder] Attachment lookup failed:", err);
      }

      // Calculate totals
      const itemsTotal = po.items?.reduce((sum: number, item: any) => {
        return sum + parseFloat(String(item.subtotal || 0));
      }, 0) || 0;

      const discount = parseFloat(String(po.discount || 0));
      const tax = parseFloat(String(po.tax || 0));
      const shippingCost = parseFloat(String(po.shippingCost || 0));
      const total = itemsTotal - discount + tax + shippingCost;

      // Resolve creator name for "Raised By"
      let createdByUserName: string | null = null;
      let createdByUserAvatarUrl: string | null = null;
      let createdByUserAvatarPresetId: string | null = null;
      if (po.createdByUserId) {
        try {
          const userRepo = AppDataSource.getRepository(User);
          const creator = await userRepo.findOne({
            where: { id: po.createdByUserId },
            select: ["fullName", "profileImage", "avatarPresetId"],
          });
          createdByUserName = creator?.fullName ?? null;
          createdByUserAvatarUrl = creator?.profileImage ?? null;
          createdByUserAvatarPresetId = creator?.avatarPresetId ?? null;
        } catch (e) {
          console.warn("[PurchaseOrder] Creator lookup failed:", e);
        }
      }

      const so = (po as any).salesOrder;
      let job = (po as any).salesOrderItemJob;
      const quotation = so?.quotation || null;

      let freeIssueBlocksPoProgress = false;
      try {
        if (po.salesOrderItemJobId) {
          const jobFull = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
            where: { id: Number(po.salesOrderItemJobId) },
            relations: ["item"],
          });
          if (jobFull) {
            job = jobFull;
            const customerFreeIssue =
              !!jobFull.item?.free_issue ||
              (!!jobFull.freeIssueExpectedDate && jobFull.subcontractMaterialProvided !== false);
            freeIssueBlocksPoProgress =
              customerFreeIssue &&
              !jobFull.freeIssueReceivedDate &&
              Number(jobFull.item?.received_qty || 0) <= 0 &&
              !jobFull.resourcesAllocated;
          }
        }
      } catch {
        /* optional */
      }

      const poItemCatalogIds = (po.items || [])
        .map((row: { itemId?: number | null }) => row.itemId)
        .filter((id: number | null | undefined): id is number => id != null && Number(id) > 0);
      const poCatalogPreviewMap = await loadCatalogPreviewMap(poItemCatalogIds);
      const itemRepo = AppDataSource.getRepository(Item);
      const poLineDisplayNames =
        poItemCatalogIds.length > 0
          ? await loadCatalogDisplayNamesByIds(itemRepo, poItemCatalogIds)
          : new Map<number, string>();
      const catalogItemNameRows =
        poItemCatalogIds.length > 0
          ? await itemRepo.find({
              where: { id: In(poItemCatalogIds) },
              select: ["id", "itemName"],
            })
          : [];
      const catalogItemNameById = new Map(
        catalogItemNameRows.map((r) => [r.id, String(r.itemName || "").trim()])
      );
      const enrichedPoItems = (po.items || []).map((row: any) => {
        const preview = catalogPreviewForItemId(row.itemId, poCatalogPreviewMap);
        const catalogItemId = row.itemId != null ? Number(row.itemId) : 0;
        const v2LineLabel = catalogItemId > 0 ? poLineDisplayNames.get(catalogItemId) : undefined;
        const storedDesc = String(row.itemDescription || "").trim();
        const parentName =
          catalogItemId > 0 ? catalogItemNameById.get(catalogItemId) || "" : "";
        const itemDescription =
          v2LineLabel &&
          (!storedDesc || storedDesc === parentName || storedDesc === String(row.itemNumber || "").trim())
            ? v2LineLabel
            : row.itemDescription;
        return {
          ...row,
          itemDescription,
          itemImage: preview.itemImage,
          item: preview.item,
        };
      });

      return res.json({
        success: true,
        data: {
          ...po,
          items: enrichedPoItems,
          attachments,
          grnId: grn?.id || null,
          grnStatus: grn?.status || null,
          itemsTotal,
          total,
          is_blank_po: !!po.customerId && !po.vendorId,
          customer_name:
            (po as any).customer?.customerName ??
            so?.customer_name ??
            null,
          createdByUserName: createdByUserName ?? undefined,
          created_by_user_name: createdByUserName ?? undefined,
          createdByUserAvatarUrl: createdByUserAvatarUrl ?? undefined,
          createdByUserAvatarPresetId: createdByUserAvatarPresetId ?? undefined,
          linked_sales_order_id: po.salesOrderId ?? so?.id ?? null,
          linked_sales_order_number: so?.sales_order_number ?? null,
          linked_job_id: po.salesOrderItemJobId ?? job?.id ?? null,
          linked_quotation_id: quotation?.id ?? so?.quotation_id ?? null,
          linked_quotation_number: quotation?.quotation_number ?? null,
          free_issue_blocks_po_progress: freeIssueBlocksPoProgress,
          free_issue_expected_date: job?.freeIssueExpectedDate || job?.item?.free_issue_eta || null,
        }
      });
    } catch (err: any) {
      console.error(`[PurchaseOrder] getSinglePurchaseOrder ERROR (ID: ${id}):`, err);
      return res.status(500).json({
        success: false,
        message: "Server Error loading Purchase Order",
        error: err.message,
        stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
      });
    }
  },

  async getAllPurchaseOrders(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(PurchaseOrder);
      const userRepo = AppDataSource.getRepository(User);
      const grnRepo = AppDataSource.getRepository(GoodsReceipt);
      const { salesOrderId, search } = req.query;

      let list: any[];
      try {
        const queryBuilder = repo.createQueryBuilder("po")
          .leftJoinAndSelect("po.vendor", "vendor")
          .leftJoinAndSelect("po.customer", "customer")
          .leftJoinAndSelect("po.items", "items")
          .leftJoinAndSelect("po.salesOrder", "so")
          .leftJoinAndSelect("so.quotation", "quotation")
          .leftJoinAndSelect("po.salesOrderItemJob", "job");

        if (salesOrderId) {
          queryBuilder.andWhere("po.sales_order_id = :salesOrderId", { salesOrderId: Number(salesOrderId) });
        } else if (search) {
          const s = `%${search}%`;
          queryBuilder.andWhere(
            "(po.poNumber LIKE :s OR vendor.vendorName LIKE :s OR customer.customerName LIKE :s)",
            { s }
          );
        }

        queryBuilder.orderBy("po.createdDate", "DESC");
        list = await queryBuilder.getMany();
      } catch (relErr: any) {
        console.error("[PurchaseOrder] Search error:", relErr?.message, relErr?.stack);
        try {
          // Fallback for missing columns/relations
          list = await repo.find({
            relations: ["vendor", "items"],
            order: { createdDate: "DESC" },
          });
        } catch (fallbackErr: any) {
          console.error("[PurchaseOrder] Fallback error:", fallbackErr?.message);
          try {
            list = await repo.find({ order: { id: "DESC" } });
          } catch (minimalErr: any) {
            console.error("[PurchaseOrder] Minimal query error:", minimalErr?.message);
            throw minimalErr;
          }
        }
      }
      const grnsByPoId = new Map<number, any[]>();
      const latestGrnByPoId = new Map<number, GoodsReceipt>();
      if (list.length) {
        try {
          const grnList = await grnRepo.find({
            where: { poId: In(list.map((po) => po.id)) },
            relations: ["items"],
            order: { createdAt: "ASC" },
          });
          grnList.forEach((g) => {
            let grnNumber = g.grnNumber || `GRN-${g.id}`;
            let lotNumber = g.lotNumber || "";
            if (String(grnNumber).startsWith("LOT No.") && !lotNumber) {
              lotNumber = grnNumber;
              grnNumber = `GRN-${g.id}`;
            }
            const normalized = {
              id: g.id,
              grn_number: grnNumber,
              lot_number: lotNumber,
              received_date: g.receivedDate,
              received_by: g.receivedBy,
              status: g.status,
              total_received_qty: g.totalReceivedQty,
              total_accepted_qty: g.totalAcceptedQty,
              total_rejected_qty: g.totalRejectedQty,
              items: (g.items || []).map((it) => ({
                po_item_id: it.poItemId,
                ordered_qty: it.orderedQty,
                received_qty: it.receivedQty,
                accepted_qty: it.acceptedQty,
                rejected_qty: it.rejectedQty,
                remaining_qty: it.remainingQty,
                expected_remaining_date: it.expectedRemainingDate,
                quality_status: it.qualityStatus,
              })),
            };
            if (g.poId == null) {
              return;
            }
            const existing = grnsByPoId.get(g.poId) || [];
            existing.push(normalized);
            grnsByPoId.set(g.poId, existing);
            latestGrnByPoId.set(g.poId, g);
          });
        } catch (err) {
          console.warn("[PurchaseOrder] GRN list lookup failed:", err);
        }
      }

      const userIds = [...new Set(list.map(po => po.createdByUserId).filter(id => id > 0))];
      const users = userIds.length > 0 ? await userRepo.find({
        where: { id: In(userIds) },
        select: ["id", "fullName", "profileImage", "avatarPresetId"]
      }) : [];
      const userMap = new Map(users.map(u => [u.id, {
        fullName: u.fullName,
        profileImage: u.profileImage ?? null,
        avatarPresetId: u.avatarPresetId ?? null,
      }]));

      const listWithTotals = list.map(po => {
        const itemsTotal = po.items?.reduce((sum: number, item: any) => {
          return sum + parseFloat(String(item.subtotal || 0));
        }, 0) || 0;

        const discount = parseFloat(String(po.discount || 0));
        const tax = parseFloat(String(po.tax || 0));
        const shippingCost = parseFloat(String(po.shippingCost || 0));
        const total = itemsTotal - discount + tax + shippingCost;

        const so = (po as any).salesOrder;
        const quotation = so?.quotation || null;
        const itemSearchText = (po.items || []).map((i: any) => `${i.itemDescription || ''} ${i.itemNumber || ''}`).join(" ");
        const poGrns = grnsByPoId.get(po.id) || [];
        const creator = po.createdByUserId ? userMap.get(po.createdByUserId) : undefined;
        return {
          ...po,
          itemsTotal,
          total,
          _itemSearchText: itemSearchText,
          is_blank_po: !!po.customerId && !po.vendorId,
          customer_name:
            (po as any).customer?.customerName ??
            so?.customer_name ??
            null,
          created_by_user_name: creator ? creator.fullName : (po.createdByUserId ? "—" : "—"),
          createdByUserName: creator ? creator.fullName : undefined,
          createdByUserAvatarUrl: creator?.profileImage ?? undefined,
          createdByUserAvatarPresetId: creator?.avatarPresetId ?? undefined,
          grnId: latestGrnByPoId.get(po.id)?.id || null,
          grnStatus: latestGrnByPoId.get(po.id)?.status || null,
          grns: poGrns,
          grn_count: poGrns.length,
          linked_sales_order_id: po.salesOrderId ?? so?.id ?? null,
          linked_sales_order_number: so?.sales_order_number ?? null,
          linked_job_id: po.salesOrderItemJobId ?? (po as any).salesOrderItemJob?.id ?? null,
          linked_quotation_id: quotation?.id ?? so?.quotation_id ?? null,
          linked_quotation_number: quotation?.quotation_number ?? null,
        };
      });

      return res.json({ success: true, data: listWithTotals });
    } catch (err: any) {
      console.error("[PurchaseOrder] getAllPurchaseOrders error:", err?.message, err?.stack);
      return res.status(500).json({ success: false, message: err?.message || "Failed to load purchase orders" });
    }
  },

  async getPurchaseOrderSummary(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(PurchaseOrder);
      const grnRepo = AppDataSource.getRepository(GoodsReceipt);

      const [total, draft, pending, received, cancelled] = await Promise.all([
        repo.count(),
        repo.count({ where: { status: "Draft" } }),
        repo.count({ where: { status: In(["Pending", "Ordered"]) } }),
        repo.count({ where: { receivingStatus: "Received" } }),
        repo.count({ where: { status: "Cancelled" } }),
      ]);
      let grnTotal = 0;
      let receivedPos = 0;
      let grnMissing = 0;
      try {
        grnTotal = await grnRepo.count();
        receivedPos = await repo.count({ where: { status: "Received" } });
        grnMissing = Math.max(0, receivedPos - grnTotal);
      } catch (err) {
        console.warn("[PurchaseOrder] GRN summary lookup failed:", err);
      }

      return res.json({
        ok: true,
        summary: {
          total,
          draft,
          pending,
          received,
          cancelled,
          grnTotal,
          grnMissing,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async getAllRfqs(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(RFQ);
      const rfqs = await repo.find({
        order: { id: "DESC" }
      });
      return res.json({ ok: true, rfqs });
    } catch (err: any) {
      console.error("[RFQ] getAllRfqs error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to load RFQs" });
    }
  },

  async getSingleRfq(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(RFQ);
      const id = Number(req.params.id);
      const rfq = await repo.findOne({ where: { id } });
      if (!rfq) {
        return res.status(404).json({ ok: false, message: "RFQ not found" });
      }
      return res.json({ ok: true, rfq });
    } catch (err: any) {
      console.error("[RFQ] getSingleRfq error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to load RFQ" });
    }
  },

  async saveRfq(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(RFQ);
      const body = req.body;
      const { id, rfqNumber, scope, status, dueDate, items, vendors, internalNotes, attachments, emailAttachments, subject, message } = body;

      if (!rfqNumber || !scope) {
        return res.status(400).json({ ok: false, message: "Missing required fields (rfqNumber, scope)" });
      }

      let rfq: RFQ | null = null;
      if (id) {
        rfq = await repo.findOne({ where: { id: Number(id) } });
      } else {
        const existing = await repo.findOne({ where: { rfqNumber } });
        if (existing) {
          rfq = existing;
        }
      }

      const prevSnapshot = rfq ? snapshotFromRfq(rfq) : null;
      const prevStatusNorm = String(rfq?.status || "draft").toLowerCase().trim();
      const historicStatuses = new Set(["sent", "answered", "closed"]);
      const nextStatusNorm = String(status || rfq?.status || "draft").toLowerCase().trim();
      const shouldDispatchEmail =
        body.sendEmail === true ||
        (!historicStatuses.has(prevStatusNorm) &&
          nextStatusNorm === "sent" &&
          body.sendEmail !== false);

      const rfqBeforeEdit: Record<string, any> | null = rfq ? { ...rfq } : null;
      if (rfq) {
        rfq.scope = scope;
        const preventRevertToDraft = historicStatuses.has(prevStatusNorm) && nextStatusNorm === "draft";
        rfq.status = preventRevertToDraft ? rfq.status : (status || rfq.status || "Draft");
        rfq.dueDate = dueDate !== undefined ? dueDate : rfq.dueDate;
        rfq.items = items !== undefined ? (typeof items === "string" ? items : JSON.stringify(items)) : rfq.items;
        rfq.vendors = vendors !== undefined ? (typeof vendors === "string" ? vendors : JSON.stringify(vendors)) : rfq.vendors;
        rfq.internalNotes = internalNotes !== undefined ? internalNotes : rfq.internalNotes;
        rfq.attachments = attachments !== undefined ? (typeof attachments === "string" ? attachments : JSON.stringify(attachments)) : rfq.attachments;
        rfq.subject = subject !== undefined ? subject : rfq.subject;
        rfq.message = message !== undefined ? message : rfq.message;
      } else {
        rfq = repo.create({
          rfqNumber,
          scope,
          status: status || "Draft",
          dueDate: dueDate || null,
          items: typeof items === "string" ? items : JSON.stringify(items || []),
          vendors: typeof vendors === "string" ? vendors : JSON.stringify(vendors || []),
          internalNotes: internalNotes || null,
          attachments: typeof attachments === "string" ? attachments : JSON.stringify(attachments || []),
          subject: subject || null,
          message: message || null
        });
      }

      const actorId = (req as any).userId ? Number((req as any).userId) : null;
      const rfqTagCheck = await checkRecordSave({
        entityType: "rfq",
        entityId: rfqBeforeEdit?.id,
        before: rfqBeforeEdit,
        after: rfq,
        userId: actorId,
        touchedSections: shouldDispatchEmail ? ["rfq_email"] : [],
      });
      if (rfqTagCheck.lock) {
        return res.status(403).json({ ok: false, code: "TAG_LOCKED", message: rfqTagCheck.lock });
      }

      await repo.save(rfq);

      const userId = actorId;
      const nextSnapshot = snapshotFromRfq(rfq);
      if (rfq.id) {
        if (prevSnapshot) {
          const diffs = buildRfqDiffSummaries(prevSnapshot, nextSnapshot);
          if (diffs.length > 0) {
            await logRfqEditHistory({
              rfqId: rfq.id,
              summaries: diffs,
              snapshot: prevSnapshot,
              action: "update",
              updatedByUserId: userId,
            });
          }
        } else {
          await logRfqEditHistory({
            rfqId: rfq.id,
            summaries: [`Created RFQ ${rfq.rfqNumber}`],
            snapshot: nextSnapshot,
            action: "create",
            updatedByUserId: userId,
          });
        }
      }
      if (rfq.id && userId && !shouldDispatchEmail) {
        await logRecordHistory({
          recordType: "rfq",
          recordId: rfq.id,
          action: "updated",
          userId,
          summary: `Updated RFQ ${rfq.rfqNumber} (no email sent).`,
        });
      }

      // Attempt to send email to vendors
      try {
        let parsedVendors = [];
        try {
          parsedVendors = typeof rfq.vendors === "string" ? JSON.parse(rfq.vendors) : rfq.vendors;
        } catch (e) { }

        let bccList: string[] = [];
        if (Array.isArray(parsedVendors) && parsedVendors.length > 0) {
          if (typeof parsedVendors[0] === "number" || (typeof parsedVendors[0] === "string" && !isNaN(Number(parsedVendors[0])))) {
            const vendorIds = parsedVendors.map(v => Number(v));
            const vendorRepo = AppDataSource.getRepository(Vendor);
            const vendorsInDb = await vendorRepo.find({ where: { id: In(vendorIds) } });
            bccList = vendorsInDb.map(v => v.emailAddress).filter(Boolean) as string[];
          } else {
            bccList = parsedVendors.map((v: any) => v.emailAddress).filter(Boolean);
          }
        }

        if (shouldDispatchEmail && bccList.length > 0 && rfq.subject && rfq.message) {
          let parsedEmailAttachments = [];
          if (emailAttachments !== undefined) {
            parsedEmailAttachments = typeof emailAttachments === "string" ? JSON.parse(emailAttachments) : emailAttachments;
          } else {
            parsedEmailAttachments = typeof rfq.attachments === "string" ? JSON.parse(rfq.attachments) : rfq.attachments;
          }

          const mailAttachments: any[] = [];
          if (Array.isArray(parsedEmailAttachments)) {
            for (const att of parsedEmailAttachments) {
              const relativePath = typeof att === "string" ? att : att?.path;
              const filename = typeof att === "string" ? att.split("/").pop() : att?.name;
              if (relativePath && filename) {
                const cleanPath = relativePath.startsWith("/") ? relativePath.slice(1) : relativePath;
                const absPath = path.join(process.cwd(), cleanPath);
                if (fs.existsSync(absPath)) {
                  mailAttachments.push({
                    filename: filename,
                    path: absPath
                  });
                }
              }
            }
          }

          await sendMailSafe(
            {
              from: "enquiries@strategic-innovations.co.uk",
              to: "Strategic Innovations Team <confidential-rfq@strategic.ampracore.com>",
              bcc: bccList.join(","),
              subject: rfq.subject,
              text: rfq.message,
              attachments: mailAttachments,
            },
            "other_rfq"
          );
          // Update status to Sent since email was successfully dispatched
          rfq.status = "Sent";
          await repo.save(rfq);

          const userId = (req as any).userId ? Number((req as any).userId) : null;
          const isResend = body.sendEmail === true && historicStatuses.has(prevStatusNorm);
          const vendorPreview = bccList.slice(0, 4).join(", ");
          const moreVendors = bccList.length > 4 ? ` (+${bccList.length - 4} more)` : "";
          const attachmentCount = mailAttachments.length;
          await logRecordHistory({
            recordType: "rfq",
            recordId: rfq.id,
            action: isResend ? "email_resent" : "email_sent",
            userId,
            summary:
              `${isResend ? "Resent" : "Sent"} RFQ ${rfq.rfqNumber} by BCC to ${bccList.length} vendor(s)` +
              ` (${vendorPreview}${moreVendors}). Subject: "${rfq.subject}".` +
              (attachmentCount > 0 ? ` Attachments: ${attachmentCount}.` : ""),
          });
        }
      } catch (err: any) {
        console.error("[RFQ] Error dispatching email:", err);
      }

      const tagNotices = rfq.id
        ? await afterRecordSave({
            entityType: "rfq",
            entityId: rfq.id,
            label: `RFQ ${rfq.rfqNumber || rfq.id}`,
            userId: actorId,
            userRole: (req as any).userRole,
            check: rfqTagCheck,
          })
        : [];
      return res.json({ ok: true, rfq, tagNotices });
    } catch (err: any) {
      console.error("[RFQ] saveRfq error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to save RFQ" });
    }
  },

  async getRfqEditHistory(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id) return res.status(400).json({ ok: false, message: "Invalid RFQ id" });
      const versions = await listRfqEditHistory(id);
      return res.json({ ok: true, versions });
    } catch (err: any) {
      console.error("[RFQ] getRfqEditHistory error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to load RFQ edit history" });
    }
  },

  async markRfqEditHistoryRestored(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const versionGroupId = String(req.body?.versionGroupId || "").trim();
      if (!id || !versionGroupId) {
        return res.status(400).json({ ok: false, message: "Invalid RFQ id or versionGroupId" });
      }
      const userId = (req as any).userId ? Number((req as any).userId) : null;
      const result = await markRfqEditHistoryRestored({
        rfqId: id,
        versionGroupId,
        updatedByUserId: userId,
      });
      return res.json({ ok: true, logged: result.logged, versions: result.versions });
    } catch (err: any) {
      console.error("[RFQ] markRfqEditHistoryRestored error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to log RFQ restore" });
    }
  },

  async updateRfqStatus(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(RFQ);
      const id = Number(req.params.id);
      const { status } = req.body;

      if (!status) {
        return res.status(400).json({ ok: false, message: "Status is required" });
      }

      const rfq = await repo.findOne({ where: { id } });
      if (!rfq) {
        return res.status(404).json({ ok: false, message: "RFQ not found" });
      }

      const prevNorm = String(rfq.status || "").toLowerCase().trim();
      const nextNorm = String(status).toLowerCase().trim();
      if (new Set(["sent", "answered", "closed"]).has(prevNorm) && nextNorm === "draft") {
        return res.status(400).json({ ok: false, message: "Cannot revert a sent RFQ back to Draft" });
      }

      const statusActor = (req as any).userId ? Number((req as any).userId) : null;
      const statusCheck = await checkRecordSave({
        entityType: "rfq",
        entityId: rfq.id,
        before: { ...rfq },
        after: { ...rfq, status },
        userId: statusActor,
      });
      if (statusCheck.lock) {
        return res.status(403).json({ ok: false, code: "TAG_LOCKED", message: statusCheck.lock });
      }
      rfq.status = status;
      await repo.save(rfq);
      const tagNotices = await afterRecordSave({
        entityType: "rfq",
        entityId: rfq.id,
        label: `RFQ ${rfq.rfqNumber || rfq.id}`,
        userId: statusActor,
        check: statusCheck,
      });
      return res.json({ ok: true, message: "Status updated", rfq, tagNotices });
    } catch (err: any) {
      console.error("[RFQ] updateRfqStatus error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to update RFQ status" });
    }
  },

  async deleteRfq(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(RFQ);
      const id = Number(req.params.id);

      const rfq = await repo.findOne({ where: { id } });
      if (!rfq) {
        return res.status(404).json({ ok: false, message: "RFQ not found" });
      }

      const userId = (req as any).userId ? Number((req as any).userId) : null;
      await logRecordHistory({
        recordType: "rfq",
        recordId: id,
        action: "deleted",
        userId,
        summary: `Deleted RFQ ${rfq.rfqNumber || `#${rfq.id}`}`,
      });
      await broadcastDeletionNotification({
        entityName: "RFQ",
        identifier: rfq.rfqNumber || `#${rfq.id}`,
        userId,
        meta: { rfqId: rfq.id },
      });

      await repo.remove(rfq);
      await afterRecordDelete("rfq", id);
      return res.json({ ok: true, message: "RFQ deleted successfully" });
    } catch (err: any) {
      console.error("[RFQ] deleteRfq error:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to delete RFQ" });
    }
  },

  /**
   * Explicit "Send to Xero" — creates a new Xero PO for AmpraCore-native POs.
   * Does not run on save. Returns VENDOR_NOT_LINKED when the vendor must be linked/created first.
   */
  async sendToXero(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id) || id <= 0) {
        return res.status(400).json({ ok: false, error: "Invalid purchase order id" });
      }
      const result = await sendPurchaseOrderToXero(id);
      if (result.code === "ALREADY_LINKED") {
        return res.status(400).json({
          ok: false,
          code: result.code,
          error: result.error,
          xeroPoId: result.xeroPoId,
        });
      }
      if (result.code === "VENDOR_NOT_LINKED") {
        return res.status(400).json({
          ok: false,
          code: result.code,
          error: result.error,
          vendorId: result.vendorId,
          vendorName: result.vendorName,
        });
      }
      if (!result.ok) {
        return res.status(502).json({ ok: false, error: result.error || "Failed to send PO to Xero" });
      }
      return res.json({ ok: true, xeroPoId: result.xeroPoId });
    } catch (err: any) {
      console.error("[PurchaseOrder] sendToXero error:", err);
      return res.status(500).json({ ok: false, error: err?.message || "Failed to send PO to Xero" });
    }
  },

  /** Explicitly create a Xero supplier contact from a vendor, then map it. */
  async createXeroVendorContact(req: Request, res: Response) {
    try {
      const vendorId = Number(req.body?.vendor_id ?? req.params.vendorId);
      if (!Number.isFinite(vendorId) || vendorId <= 0) {
        return res.status(400).json({ ok: false, error: "vendor_id is required" });
      }
      const result = await createXeroSupplierContactFromVendor(vendorId);
      if (!result.ok) {
        return res.status(502).json({ ok: false, error: result.error || "Failed to create Xero contact" });
      }
      return res.json({
        ok: true,
        contactId: result.contactId,
        contactName: result.contactName,
        code: result.code,
      });
    } catch (err: any) {
      console.error("[PurchaseOrder] createXeroVendorContact error:", err);
      return res.status(500).json({ ok: false, error: err?.message || "Failed to create Xero contact" });
    }
  },

  /** Notes-only update for a Purchase Order line item (allowed even when the PO is locked/received). */
  async updatePurchaseOrderItemNotes(req: Request, res: Response) {
    try {
      const poId = Number(req.params.id);
      const itemId = Number(req.params.itemId);
      if (!poId || !itemId) {
        return res.status(400).json({ ok: false, message: "Invalid purchase order or item ID" });
      }
      const itemRepo = AppDataSource.getRepository(PurchaseOrderItem);
      const line = await itemRepo.findOne({ where: { id: itemId, poId } });
      if (!line) {
        return res.status(404).json({ ok: false, message: "Purchase order item not found" });
      }
      const raw = req.body?.itemNotes ?? req.body?.item_notes ?? req.body?.notes ?? null;
      const trimmed = raw != null ? String(raw).trim() : "";
      line.itemNotes = trimmed || null;
      await itemRepo.save(line);
      return res.json({ ok: true, id: line.id, itemNotes: line.itemNotes });
    } catch (err: any) {
      console.error("[PurchaseOrder] updatePurchaseOrderItemNotes error:", err);
      return res.status(500).json({ ok: false, message: err?.message || "Failed to save item notes" });
    }
  },
};

export const getPurchaseOrderReportPdf = async (req: Request, res: Response) => {
  try {
    const start = String(req.query.start_date || "").trim();
    const end = String(req.query.end_date || "").trim();
    if (!start || !end) {
      return res.status(400).json({ ok: false, message: "start_date and end_date are required (YYYY-MM-DD)" });
    }
    const { validateReportDateRange } = await import("../services/salesOrderReportDateRange");
    const { generatePurchaseOrderReportPdfBuffer, reportPdfFilename } = await import(
      "../services/purchaseOrderReport.service"
    );
    const validated = validateReportDateRange(start, end);
    if ("error" in validated) {
      return res.status(400).json({ ok: false, message: validated.error });
    }
    const pdfBuffer = await generatePurchaseOrderReportPdfBuffer(validated.startDate, validated.endDate);
    const filename = reportPdfFilename(validated.startDate, validated.endDate);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (error: any) {
    console.error("Failed to generate purchase order report PDF:", error);
    return res.status(500).json({ ok: false, message: "Failed to generate report PDF" });
  }
};
