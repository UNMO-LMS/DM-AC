import { isInProgressSoStatus, salesOrderHasLiveJob } from "../services/salesOrderInProgressRule";
import { Request, Response } from "express";
import { afterSalesOrderSave, checkSalesOrderSave } from "../services/workflow/salesOrderTagCheck";
import { EntityManager, In, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import {
  formulaPricingFlagFromQuotation,
  resolveSalesOrderFormulaPricingFlag,
} from "../services/salesOrderFormulaPricingFlag";
import { isQuotationLineWonForSalesOrderTransfer } from "../shared/quotationLineWon";
import { resolvePermanentCatalogItemIdForSalesOrder } from "../services/manualLineCatalogService";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Quotation } from "../entity/Quotation";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import {
  buildSchedulingStatusByOpJobId,
  isSchedulingOperationJob,
  shopFloorToneForParentJob,
} from "../shared/resolveProductionJobShopFloorTone";
import {
  buildAssignmentsByOpJobId,
  jobStatusIconKeyForParentJob,
} from "../shared/resolveJobStatusIconKey";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { Notification } from "../entity/Notification";
import { ItemInventory } from "../entity/ItemInventory";
import { SubcontractSyncService } from "../services/subcontractSyncService";
import { User } from "../entity/User";
import { InventoryService } from "../services/InventoryService";
import { logRecordHistory, resolveActorName, broadcastDeletionNotification } from "../services/recordHistoryService";
import { logQuotationManualSalesOrderLink } from "../services/quotationLinkageAudit";
import { ensureCustomerActive } from "./customerController";
import { NewTaskNotificationService } from "../services/newTaskNotificationService";
import { createOrUpdateSalesOrderInQuickBooks } from "../services/quickbooksSync.service";
import { createOrUpdateSalesOrderInXero } from "../services/xeroSync.service";
import { generateSalesOrderPDF } from "../utils/pdfGenerator";
import { SalesOrderComment } from "../entity/SalesOrderComment";
import {
  distributeMarkupInPdfItems,
  resolvePdfLineRawTotal,
  roundPdfMoney,
  sumPdfLineSubtotals,
} from "../utils/pdfMarkupDistribution";
import { normalizeShippingCostMode, resolveShippingTotal } from "../utils/shippingCostMode";
import {
  normalizeCertificationCostMode,
  resolveCertificationTotal,
} from "../utils/certificationCostMode";
import { formatExplicitSalesOrderCustomerPo } from "../services/salesOrderPoResolver";
import { assertSalesOrderEditableByContractReview } from "../services/contractSalesOrderGateService";
import { Item } from "../entity/Item";
import { isAssembliesComponent } from "../constants/inventoryCategories";
import { parseLineDocuments } from "../utils/lineDocuments";
import { parseLinePriceTiers } from "../utils/linePriceTiers";
import { catalogPreviewForItemId, loadCatalogPreviewMap } from "../utils/catalogCoverPreview";
import { dispatchSalesOrderInProgressEmail, dispatchSalesOrderFeedbackEmail } from "./salesOrderEmailController";
import { isStrictManufacturingJobComplete } from "../services/jobStatusSyncService";
import { validateTimelineDates } from "./salesOrderItemTimeline.controller";
import {
  buildReservedJobNote,
  buildReservedPartialJobNote,
  deriveJobSourceType,
} from "../types/jobSourceType";
import { evaluateSalesOrderShipReadiness, evaluateShipmentLinesReadiness } from "../services/salesOrderShipReadiness";
import { transferQuotationItemsToSalesOrder } from "../services/transferQuotationItemsToSalesOrder";
import { subconJobAudit } from "../services/subconJobAuditLog";
import {
  qoSoTrace,
  summarizeQuoteLines,
  summarizeSoLines,
} from "../utils/quotationSalesOrderTrace";
import { SalesOrderStatusSyncService } from "../services/salesOrderStatusSyncService";
import { isLineSubcontracted, resolveSubcontractPersistence } from "../utils/subcontractFlags";
import {
  countJobsBySalesOrderItemIds,
  getSalesOrderItemIdsWithCompletedJobs,
  getSalesOrderItemIdsWithJobs,
  qtyOrPriceChanged,
} from "../services/salesOrderItemLockService";
import {
  diffSalesOrderHeaderFields,
  diffSalesOrderItemFields,
  listSalesOrderEditHistory,
  logSalesOrderItemEditHistory,
  logSalesOrderRestoreApplied,
  restoreSalesOrderEditVersion,
  salesOrderItemAddDiff,
  salesOrderItemRemoveDiff,
  snapshotSalesOrderHeader,
} from "../services/salesOrderItemEditHistoryService";
import {
  allocateNextSalesOrderNumber,
  getNextSalesOrderNumberInternal,
  withCollisionRetry,
} from "../utils/sequenceGenerator";

function serializeAttachments(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) {
    return value.length > 0 ? JSON.stringify(value) : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  return null;
}

function isMainShipJob(j: any): boolean {
  return (
    j.parentJobId == null &&
    (j.job_type !== "Scheduling" || !j.job_notes?.includes("Operation:"))
  );
}

function mapJobsForShipReadiness(jobs: any[]) {
  return jobs.filter(isMainShipJob).map((j: any) => ({
    id: j.id,
    job_number: j.job_number,
    status: j.status,
    item_title: j.item?.itemTitle || null,
    sales_order_item_id: j.item?.id ?? j.itemId ?? null,
    sourceType: j.sourceType || (j.is_fully_subcontracted ? "subcontract_full" : null),
    is_fully_subcontracted: !!j.is_fully_subcontracted,
    produced_qty: j.produced_qty,
    inventory_reserved_at: j.inventory_reserved_at,
    job_notes: j.job_notes,
  }));
}

function mapItemsForShipReadiness(items: any[] | undefined | null) {
  return (items || []).map((it: any) => ({
    id: Number(it.id),
    itemTitle: it.itemTitle || it.item_title || null,
    quantity: it.quantity,
    fulfillment_mode: it.fulfillment_mode || it.fulfillmentMode || null,
    reserve_qty: it.reserve_qty,
  }));
}

function resolveSalesOrderItemTitle(item: any, fallback = "Item"): string {
  const fromPayload = String(item?.itemTitle ?? item?.item_title ?? "").trim();
  if (fromPayload) return fromPayload;
  const fb = String(fallback ?? "").trim();
  return fb || "Item";
}

async function assertSalesOrderCanShip(
  managerOrNull: { getRepository: typeof AppDataSource.getRepository } | null,
  orderId: number,
  items: any[] | undefined | null
) {
  const jobRepo = (managerOrNull || AppDataSource).getRepository(SalesOrderItemJob);
  const allJobsForShip = await jobRepo
    .createQueryBuilder("job")
    .innerJoinAndSelect("job.item", "item")
    .where("item.sales_order_id = :id", { id: orderId })
    .getMany();
  const readiness = evaluateSalesOrderShipReadiness(
    mapJobsForShipReadiness(allJobsForShip),
    mapItemsForShipReadiness(items)
  );
  if (!readiness.canShip) {
    throw Object.assign(new Error(readiness.blockers[0] || "Cannot mark sales order as shipped yet."), {
      status: 400,
    });
  }
  return readiness;
}

const formatPdfDate = (date: any): string => {
  if (!date) return "-";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return String(date);
  return d.toLocaleDateString("en-GB");
};

export async function buildSalesOrderPdfData(order: SalesOrder) {
  const customer = order.customer || ({} as any);
  const sourceItems = order.items || [];
  const quotation = order.quotation || ({} as any);
  const markupPct = Number((order as any).markup_percent || (order as any).markupPercent || quotation.markup_percent || 0);

  let comments: any[] = order.comments || [];
  if (!comments.length && order.id) {
    try {
      const commentRepo = AppDataSource.getRepository(SalesOrderComment);
      comments = await commentRepo.find({ where: { salesOrder: { id: order.id } }, order: { createdAt: "ASC" } });
    } catch (e) {
      console.warn("Could not fetch SO comments for PDF", e);
    }
  }

  const catalogIds = [
    ...new Set(
      sourceItems
        .map((it: any) => Number(it.itemId))
        .filter((id: number) => Number.isFinite(id) && id > 0)
    ),
  ];
  const catalogById = new Map<number, any>();
  if (catalogIds.length) {
    const rows = await AppDataSource.getRepository(Item).find({ where: { id: In(catalogIds) } });
    for (const row of rows) catalogById.set(row.id, row);
  }

  const rawItems = await Promise.all(
    sourceItems.map(async (item: any) => {
      const catalog = item.itemId ? catalogById.get(Number(item.itemId)) : item.item;
      const qty = Number(item.quantity || 0);
      const lineRaw = resolvePdfLineRawTotal(item);
      const unitPrice =
        qty > 0 ? roundPdfMoney(lineRaw / qty) : Number(item.price || 0);
      return {
        name: String(item.itemTitle || catalog?.itemName || "").trim(),
        leadTime: item.lead_time || item.leadTime || (item.lead_time_days ? `${item.lead_time_days} days` : ""),
        deliveryDue: formatPdfDate(item.delivery_due_date || item.deliveryDueDate),
        markup_pct: Number(item.markup_pct ?? item.markupPct ?? item.markup_percent ?? markupPct ?? 0),
        description: (() => {
          const subtitle = item.itemSubtitle;
          if (subtitle && subtitle !== "__ADDITIONAL_COST__") return String(subtitle).trim();
          const catalogSubtitle = String(catalog?.itemSubtitle || "").trim();
          if (catalogSubtitle) return catalogSubtitle;
          const catalogTitle = String(catalog?.itemTitle || "").trim();
          const catalogName = String(catalog?.itemName || item.itemTitle || "").trim().toLowerCase();
          if (catalogTitle && catalogTitle.toLowerCase() !== catalogName) return catalogTitle;
          return String(item.subtitle || "").trim();
        })(),
        notes: null,
        price: unitPrice,
        quantity: qty,
        unit: item.unit || item.uom || item.unitOfMeasure || "pcs",
        subtotal: lineRaw,
      };
    })
  );

  const rawSubtotal = roundPdfMoney(
    rawItems.reduce((sum, item) => sum + item.subtotal, 0)
  );

  /**
   * Expected subtotal with per-line markups. Document markup_percent is a line
   * fallback when building rawItems — do NOT multiply by global markup again
   * or PDF double-applies (e.g. £100 @ 20% → £144 instead of £120).
   */
  const expectedSubtotalWithMarkups = roundPdfMoney(
    rawItems.reduce((sum: number, item: any) => {
      const lineRaw = item.subtotal;
      const lineMarkupPct = Number(item.markup_pct ?? 0);
      const lineWithMarkup = lineRaw * (1 + lineMarkupPct / 100);
      return sum + lineWithMarkup;
    }, 0)
  );

  const storedSubtotalHeader = roundPdfMoney(Number(order.subtotal || 0));
  let targetSubtotal = expectedSubtotalWithMarkups;
  if (
    storedSubtotalHeader > 0 &&
    Math.abs(storedSubtotalHeader - expectedSubtotalWithMarkups) <= 0.02
  ) {
    targetSubtotal = storedSubtotalHeader;
  }

  const items = distributeMarkupInPdfItems(rawItems, targetSubtotal, {
    shouldSkipMarkup: (_item, index) =>
      sourceItems[index]?.itemSubtitle === "__ADDITIONAL_COST__" ||
      (sourceItems[index] as any)?.item_subtitle === "__ADDITIONAL_COST__",
  }) as typeof rawItems;

  const subtotal = sumPdfLineSubtotals(items);

  const lineCountPdf = (items || []).length;
  const shippingRatePdf = Number(
    order.shipping_cost || (order as any).shippingCost || quotation.shipping_cost || quotation.shippingCost || 0
  );
  const certificationsChargeRatePdf = Number(
    order.certifications_charge || (order as any).certificationsCharge || quotation.certifications_charge || quotation.certificationsCharge || 0
  );
  const shippingCostMode = normalizeShippingCostMode(
    (order as any).shipping_cost_mode ?? (order as any).shippingCostMode ?? quotation.shipping_cost_mode ?? quotation.shippingCostMode
  );
  const certificationsChargeMode = normalizeCertificationCostMode(
    (order as any).certifications_charge_mode ?? (order as any).certificationsChargeMode ?? quotation.certifications_charge_mode ?? quotation.certificationsChargeMode
  );
  const shippingCost = resolveShippingTotal(shippingRatePdf, lineCountPdf, shippingCostMode);
  const certificationsCharge = resolveCertificationTotal(
    certificationsChargeRatePdf,
    lineCountPdf,
    certificationsChargeMode
  );
  const certificationsTitle =
    order.certifications_title || (order as any).certificationsTitle || quotation.certifications_title || quotation.certificationsTitle || "";
  const discountVal = Number(order.discount ?? quotation.discount ?? 0);
  const discountType = order.discount_type || (order as any).discountType || quotation.discount_type || quotation.discountType || "amount";
  const discountValue = Number(order.discount_value ?? (order as any).discountValue ?? quotation.discount_value ?? quotation.discountValue ?? 0);
  const includeTax = order.include_tax !== false && (order.include_tax !== undefined ? Boolean(order.include_tax) : (quotation ? quotation.include_tax !== false : true));
  const taxableBase = Math.max(0, subtotal - discountVal + shippingCost + certificationsCharge);
  const taxAmount = includeTax ? roundPdfMoney(taxableBase * 0.20) : 0;
  const calculatedTotal = roundPdfMoney(subtotal - discountVal + taxAmount + shippingCost + certificationsCharge);

  return {
    docCode: order.sales_order_number ? (order.sales_order_number.startsWith("SI-") ? order.sales_order_number : `SI-${order.sales_order_number}`) : "SI-SO-001",
    revisionNo: (order as any).revision_no || (order as any).revisionNo || (order as any).revision || "01",
    salesOrderNumber: order.sales_order_number || String(order.id),
    customer: order.customer_name || customer.customerName || "-",
    contactName: (order.quotation ? order.quotation.customer_contact : null) || (customer ? customer.pointsOfContact : null) || order.customer_name || "-",
    customerEmail: order.customer_email || customer.emailAddress || "-",
    customerPhone: order.customer_phone || customer.phoneNo || "-",
    customerPO: formatExplicitSalesOrderCustomerPo(order.customer_po),
    salesPerson: order.sales_person || "-",
    issuedDate: formatPdfDate(order.created_at),
    dueDate: formatPdfDate(order.created_at),
    shipTo: customer.shippingAddress || order.customer_address || customer.address || "-",
    billingAddress: order.customer_address || customer.address || "-",
    paymentTerms: order.payment_terms || customer.paymentTerms || "Net 30",
    shippingMethod: order.shipping_method || customer.shippingMethod || "-",
    items,
    subtotal,
    discount: discountVal,
    discountType,
    discountValue,
    tax: taxAmount,
    shippingCost,
    certificationsCharge,
    certificationsTitle,
    total: calculatedTotal,
    leadTime: order.quotation?.lead_time || (order as any).leadTime || "-",
    exclusions: (order.quotation as any)?.exclusions || "None",
    details: "-",
    notes: (() => {
      const custNotes = order.customer_notes ? String(order.customer_notes).trim() : "";
      // Internal notes removed from PDF as requested; uncomment below if needed in the future:
      // const intNotes = comments.map((c: any) => `${c.created_by || c.userName || 'User'}: ${c.comment}`).join("\n\n").trim();
      // if (custNotes && intNotes) return `${custNotes}\n\n--- Internal Notes ---\n\n${intNotes}`;
      // return custNotes || intNotes || "";
      return custNotes;
    })(),
    status: order.status || "Draft",
  };
}

export const getSalesOrderPdf = async (req: Request, res: Response) => {
  try {
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({
      where: { id: Number(req.params.id) },
      relations: ["customer", "items", "quotation"],
    });
    if (!order) {
      return res.status(404).json({ message: "Sales order not found" });
    }
    const pdfData = await buildSalesOrderPdfData(order);
    const pdfBuffer = await generateSalesOrderPDF(pdfData);
    const filename = `SalesOrder-${order.sales_order_number || order.id}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (error: any) {
    console.error("Failed to generate sales order PDF:", error);
    return res.status(500).json({ message: "Failed to generate PDF" });
  }
};

function scheduleQuickBooksSalesOrderPush(mrpSoId: number, userId: number | null): void {
  void createOrUpdateSalesOrderInQuickBooks(mrpSoId).then(async (r) => {
    if (!r.ok && r.error) {
      console.warn("[QuickBooks] Sales order outbound:", r.error, { mrpSoId });
      if (userId) {
        try {
          const notificationRepo = AppDataSource.getRepository(Notification);
          await notificationRepo.save(
            notificationRepo.create({
              userId,
              message: `Failed to sync Sales Order to QuickBooks: ${r.error}`,
              type: "accounting_sync_error",
              icon: "⚠️",
              meta: { mrpSoId, integration: "quickbooks" },
            })
          );
        } catch (err) {
          console.error("Failed to save QuickBooks sync error notification:", err);
        }
      }
    }
  });
}

function scheduleXeroSalesOrderPush(mrpSoId: number, userId: number | null): void {
  void createOrUpdateSalesOrderInXero(mrpSoId).then(async (r) => {
    if (!r.ok && r.error) {
      console.warn("[Xero] Sales order outbound:", r.error, { mrpSoId });
      if (userId) {
        try {
          const notificationRepo = AppDataSource.getRepository(Notification);
          await notificationRepo.save(
            notificationRepo.create({
              userId,
              message: `Failed to sync Sales Order to Xero: ${r.error}`,
              type: "accounting_sync_error",
              icon: "⚠️",
              meta: { mrpSoId, integration: "xero" },
            })
          );
        } catch (err) {
          console.error("Failed to save Xero sync error notification:", err);
        }
      }
    }
  });
}

function scheduleAccountingSalesOrderPush(mrpSoId: number, userId: number | null): void {
  scheduleQuickBooksSalesOrderPush(mrpSoId, userId);
  // Xero ACCREC invoices are created via the Invoice entity (Paid SO → Create Invoice), not SO save.
}

type SalesOrderAction = "created" | "updated" | "deleted" | "completed" | "cancelled";
async function broadcastSalesOrderNotification(
  salesOrder: any,
  action: SalesOrderAction,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id", "fullName"] });
    if (!users.length) return;
    const actor = users.find((u) => u.id === actorId);
    const actorName = actor?.fullName || "Someone";
    const orderIdentifier = salesOrder.sales_order_number || salesOrder.customer_name || "Order";
    let message = "";
    switch (action) {
      case "created":
        message = `🔔 New sales order created by ${actorName}: ${orderIdentifier}`;
        break;
      case "updated":
        message = `🔔 Sales order updated by ${actorName}: ${orderIdentifier}`;
        break;
      case "completed":
        message = `🔔 Sales order completed by ${actorName}: ${orderIdentifier}`;
        break;
      case "cancelled":
        message = `🔔 Sales order cancelled by ${actorName}: ${orderIdentifier}`;
        break;
      case "deleted":
        message = `🔔 Sales order deleted by ${actorName}: ${orderIdentifier}`;
        break;
    }
    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "sales_order",
        icon: "🔔",
        meta: { salesOrderId: salesOrder.id, action },
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("Sales Order notification error:", err);
  }
}


/**
 * Generate Sales Order number from actual DB id (avoids race conditions).
 * Use only AFTER the order is saved and id is assigned.
 */
const formatSalesOrderNo = (id: number) =>
  `SO-${String(id).padStart(4, "0")}`;

/**
 * Get the next sequential Sales Order number based on the highest existing number.
 * Extracts numeric parts from sales_order_number (e.g. SO-1209, SO222220, SO#1) and returns next.
 */
export async function getNextSalesOrderNumber(): Promise<string> {
  return await getNextSalesOrderNumberInternal();
}

const normalizeItemTimeline = (item: any) => {
  const sanitize = (value: any) => {
    if (typeof value === "undefined") return undefined;
    if (value === "" || value === null) return null;
    return value;
  };

  return {
    ordered_date: sanitize(item?.ordered_date ?? item?.orderedDate),
    production_due_date: sanitize(item?.production_due_date ?? item?.productionDueDate),
    ship_by_date: sanitize(item?.ship_by_date ?? item?.shipByDate),
    delivery_due_date: sanitize(item?.delivery_due_date ?? item?.deliveryDueDate),
    estimated_low_priority_date: sanitize(
      item?.estimated_low ?? item?.estimated_low_priority_date ?? item?.estimatedLowPriorityDate
    ),
    estimated_moderate_priority_date: sanitize(
      item?.estimated_moderate ?? item?.estimated_moderate_priority_date ?? item?.estimatedModeratePriorityDate
    ),
  };
};

const applyTimelineToItem = (target: SalesOrderItem, timeline: ReturnType<typeof normalizeItemTimeline>) => {
  Object.entries(timeline).forEach(([key, value]) => {
    if (typeof value !== "undefined") {
      (target as any)[key] = value;
    }
  });
};

/** reserve_qty is only meaningful after warehouse modal / reserve-stock (fulfillment_mode set). */
function normalizeSalesOrderLineWarehouseFields(line: SalesOrderItem): boolean {
  const lineQty = Math.max(0, Number(line.quantity || 0));
  const mode = String(line.fulfillment_mode || "").toUpperCase();
  const beforeReserve = Number(line.reserve_qty || 0);
  const beforeMode = line.fulfillment_mode;
  if (mode === "STOCK_RESERVED" || mode === "PARTIAL_STOCK") {
    if (lineQty > 0) {
      line.reserve_qty = Math.min(Math.max(0, beforeReserve), lineQty);
    }
  } else {
    line.reserve_qty = 0;
    if (mode !== "PRODUCE_NEW") {
      line.fulfillment_mode = null;
    }
  }
  return beforeReserve !== Number(line.reserve_qty) || beforeMode !== line.fulfillment_mode;
}

export const createSalesOrder = async (req: Request, res: Response) => {
  try {
    console.log("Received Create Sales Order Body:", req.body);

    const {
      sales_order_number,
      customer_name,
      customer_id,
      status,
      priority,
      payment_status,
      shipped_status,
      currency_code,
      customer_tier,
      payment_terms,
      customer_po,
      sales_person,
      customer_phone,
      customer_email,
      customer_address,
      customer_notes,
      subtotal,
      tax_amount,
      total_amount,
      include_tax,
      attachments,
      items: itemsRaw,
      quotation_id,
      use_material_formula_pricing,
      shipping_cost,
      shipping_cost_mode,
      certifications_charge,
      certifications_charge_mode,
      certifications_title,
      discount,
      discount_type,
      discount_value,
      is_blank_so,
    } = req.body;

    const isBlankSo = Boolean(is_blank_so);
    if (isBlankSo) {
      return res.status(410).json({
        ok: false,
        message:
          "Blank sales orders are retired. Create a stock job from Jobs instead.",
      });
    }
    const resolvedCustomerName = customer_name?.trim() || "";

    if (!resolvedCustomerName) {
      return res.status(400).json({ ok: false, message: "Customer Name is required" });
    }

    const subtotalNum = subtotal !== undefined && subtotal !== null ? Number(subtotal) : 0;
    const taxNum = tax_amount !== undefined && tax_amount !== null ? Number(tax_amount) : 0;
    const shippingCostNum = shipping_cost !== undefined && shipping_cost !== null ? Number(shipping_cost) : 0;
    const certificationsChargeNum = certifications_charge !== undefined && certifications_charge !== null ? Number(certifications_charge) : 0;
    const discountNum = discount !== undefined && discount !== null ? Number(discount) : 0;
    const totalNum = total_amount !== undefined && total_amount !== null ? Number(total_amount) : 0;

    const items = Array.isArray(itemsRaw) ? itemsRaw : [];
    const lineCountCreate = items.length;
    const shipModeCreate = shipping_cost_mode === "overall" ? "overall" : "per_shipment";
    const certModeCreate = certifications_charge_mode === "per_item" ? "per_item" : "overall";
    const totalShippingCreate = shipModeCreate === "overall" ? shippingCostNum : shippingCostNum * lineCountCreate;
    const totalCertCreate = certModeCreate === "per_item" ? certificationsChargeNum * lineCountCreate : certificationsChargeNum;
    if (Math.abs((subtotalNum + taxNum + totalShippingCreate + totalCertCreate - discountNum) - totalNum) > 0.05) {
      return res.status(400).json({ ok: false, message: "Math validation failed: subtotal + tax + shipping + certifications - discount does not equal total_amount" });
    }

    if (itemsRaw != null && !Array.isArray(itemsRaw)) {
      return res.status(400).json({ ok: false, message: "Sales order items must be an array." });
    }

    for (const item of items) {
      const timelineErrors = validateTimelineDates(normalizeItemTimeline(item));
      if (timelineErrors.length > 0) {
        return res.status(400).json({ ok: false, message: timelineErrors[0], errors: timelineErrors });
      }
    }

    const userId = (req as any).userId || null;
    const actorName = await resolveActorName(userId, sales_person);

    const isCustomNumber = Boolean(req.body.is_custom_number);
    const customSalesOrderNo = (sales_order_number || "").trim();

    let result: SalesOrder;
    try {
      result = await withCollisionRetry(async (attempt) => {
        return await AppDataSource.manager.transaction(async (manager) => {
          const soRepo = manager.getRepository(SalesOrder);
          const defaultNo = await allocateNextSalesOrderNumber({
            manager,
            requestedNumber: attempt === 1 ? customSalesOrderNo : null,
            isCustom: isCustomNumber,
          });

          const newOrder = soRepo.create({
            sales_order_number: defaultNo,
            customer_name: resolvedCustomerName,
            is_blank_so: isBlankSo,
            customer: customer_id ? { id: Number(customer_id) } : undefined,
            status: (status === "In Progress" ? "Draft" : status) || "Pending",
            priority: priority,
            payment_status: payment_status || (isBlankSo ? "internal" : undefined),
            shipped_status: shipped_status || (isBlankSo ? "internal" : undefined),
            currency_code: currency_code,
            customer_tier: customer_tier,
            payment_terms: payment_terms,
            customer_po: customer_po,
            sales_person: sales_person,
            customer_phone: customer_phone || "",
            customer_email: customer_email || "",
            customer_address: customer_address || "",
            customer_contact: req.body.customer_contact || req.body.selectedPoc || "",
            customer_notes: customer_notes,
            subtotal: subtotal || 0,
            tax_amount: tax_amount || 0,
            total_amount: total_amount || 0,
            include_tax: include_tax !== undefined ? Boolean(include_tax) : true,
            attachments: serializeAttachments(attachments),
            shipping_cost: shippingCostNum,
            shipping_cost_mode: shipModeCreate,
            certifications_charge: certificationsChargeNum,
            certifications_charge_mode: certModeCreate,
            certifications_title: certifications_title || null,
            discount: discountNum,
            discount_type: discount_type === "percent" ? "percent" : "amount",
            discount_value: discount_value !== undefined ? Number(discount_value) : 0,
            quotation_id: quotation_id ? Number(quotation_id) : undefined,
            use_material_formula_pricing: await resolveSalesOrderFormulaPricingFlag(
              manager,
              use_material_formula_pricing,
              quotation_id ? Number(quotation_id) : null
            ),
          });

          await soRepo.save(newOrder);

      if (quotation_id) {
        try {
          const qRepo = manager.getRepository(Quotation);
          await qRepo.update({ id: Number(quotation_id) }, { sales_order_id: newOrder.id });
        } catch (e) {
          console.warn("Could not update quotation.sales_order_id during SO creation:", e);
        }
      }

      // In-app + email notifications run AFTER this transaction commits
      // (fire-and-forget email must not run while the txn can still roll back).

      if (items && Array.isArray(items) && items.length > 0) {
        const itemRepo = manager.getRepository(SalesOrderItem);
        const orderItems = await Promise.all(
          items.map(async (item: any) => {
            const timeline = normalizeItemTimeline(item);
            let catItemId = item.itemId ? Number(item.itemId) : null;
            if (!catItemId && item.itemTitle) {
              const matchedItem = await manager.getRepository(Item).findOne({
                where: [
                  { itemName: item.itemTitle },
                  { itemId: item.itemTitle },
                  { itemSubtitle: item.itemTitle },
                ],
                select: ["id"],
              });
              if (matchedItem) catItemId = matchedItem.id;
            }
            const createdLine = itemRepo.create({
              salesOrder: newOrder,
              itemId: catItemId,
              itemTitle: resolveSalesOrderItemTitle(item),
              itemSubtitle: item.itemSubtitle ?? item.item_subtitle ?? "",
              notes: item.notes || item.item_notes || null,
              price: parseFloat(item.price),
              quantity: Math.max(1, parseInt(item.quantity) || 1),
              total: parseFloat(item.total),
              markup_pct: item.markup_pct != null ? Number(item.markup_pct) : (item.markupPct != null ? Number(item.markupPct) : (item.markup_percent != null ? Number(item.markup_percent) : null)),
              free_issue: item.free_issue ?? false,
              free_issue_eta: item.free_issue_eta ?? null,
              received_qty: item.received_qty ? Number(item.received_qty) : 0,
              grn_number: item.grn_number ?? null,
              fulfillment_mode: item.fulfillmentMode || item.fulfillment_mode || null,
              reserve_qty: item.reserve_qty !== undefined ? Number(item.reserve_qty) : 0,
              free_issue_components: item.free_issue_components ?? null,
              subcontract_document: item.subcontract_document ?? item.subcontractDocument ?? null,
              documents: parseLineDocuments(item.documents),
              price_tiers: null,
              ...(() => {
                const flags = resolveSubcontractPersistence({
                  is_subcontracted: item.is_subcontracted === true,
                  pricing_mode: item.pricing_mode ?? item.pricingMode,
                });
                return {
                  is_subcontracted: flags.is_subcontracted,
                  pricing_mode: flags.pricing_mode,
                  vendor_id: item.vendor_id ? Number(item.vendor_id) : null,
                };
              })(),
              lead_time: item.lead_time || item.leadTime || null,
              quotation_item_id:
                item.quotation_item_id != null
                  ? Number(item.quotation_item_id)
                  : item.quotationItemId != null
                    ? Number(item.quotationItemId)
                    : null,
            });
            // Same guard as update: reserve_qty without a warehouse fulfillment_mode is not a
            // reservation (it made new orders look stock-fulfilled → auto In Progress, no job).
            normalizeSalesOrderLineWarehouseFields(createdLine);
            return createdLine;
          })
        );
        await itemRepo.save(orderItems);
      }

      const savedOrder = await soRepo.findOne({
        where: { id: newOrder.id },
        relations: ["items"],
      });

      // Auto-generate Production Jobs for Make items with shortages
      // ProductionJobService might use AppDataSource internally. 
      // Ideally we pass manager to it, but for now we leave it as is (it runs separate queries).
      // Since it's "calculate and create", it's complex to refactor fully to use same manager without changing service signature.
      // We'll run it AFTER transaction commits or inside? 
      // If we run inside, it won't see newOrder if newOrder is not committed yet? No, it's same transaction if we pass manager.
      // But we aren't passing manager. So it will use a different connection.
      // It won't see the new order items if transaction isolation is high.
      // However, usually READ COMMITTED.
      // Let's run it AFTER transaction to be safe since we didn't refactor service to accept manager.

      return savedOrder || newOrder;
      });
    });
  } catch (allocErr: any) {
    if (allocErr.isCustomDuplicate || allocErr.message === "Sales order number already exists") {
      return res.status(400).json({ ok: false, message: "Sales order number already exists" });
    }
    throw allocErr;
  }

    // Auto job creation disabled; jobs are created via explicit user actions.

    if (result?.id) {
      // Only notify after the create transaction has committed successfully.
      try {
        await broadcastSalesOrderNotification(result, "created", userId);
      } catch (e) {
        console.error(
          "[SalesOrder] create in-app broadcast failed (SO exists):",
          e
        );
      }

      try {
        const creator = userId
          ? await AppDataSource.getRepository(User).findOne({ where: { id: userId } })
          : null;

        const relatedReferences: Array<{ type: string; label: string }> = [
          { type: "Sales Order", label: result.sales_order_number },
        ];

        if (result.quotation_id) {
          const q = await AppDataSource.getRepository(Quotation).findOne({
            where: { id: result.quotation_id },
          });
          if (q?.quotation_number) {
            relatedReferences.push({ type: "Quotation", label: q.quotation_number });
          }
        }

        // Fetch all jobs created for this sales order to list in notification email
        const allCreatedJobs = await AppDataSource.getRepository(SalesOrderItemJob).find({
          where: { item: { salesOrder: { id: result.id } } },
          relations: ["item"],
        });

        const jobLabels = allCreatedJobs.map((j) => j.job_number || `#${j.id}`).filter(Boolean);
        const titleLabel = jobLabels.length > 0
          ? `New Job Created (${jobLabels.map((l) => `#${l.replace(/^#/, "")}`).join(", ")})`
          : `New Sales Order (${result.sales_order_number})`;

        const itemsSummary = allCreatedJobs.length > 0
          ? allCreatedJobs.map((j) => `Part: ${j.item?.itemTitle || "Item"} • Qty Required: ${j.ordered_qty || 1} • Job: ${j.job_number || `#${j.id}`}`).join("; ")
          : (result.items && Array.isArray(result.items)
              ? result.items.map((i: any) => `${i.itemTitle || "Item"} (Qty: ${i.quantity || 1})`).join("; ")
              : "");

        const descParts: string[] = [];
        if (result.customer_name) descParts.push(`Customer: ${result.customer_name}`);
        if (itemsSummary) descParts.push(itemsSummary);
        if (result.customer_notes) descParts.push(`Notes: ${result.customer_notes}`);

        const richDescription =
          descParts.length > 0 ? descParts.join(" • ") : "Sales Order Created.";

        NewTaskNotificationService.scheduleNewTaskNotification({
          taskTitle: titleLabel,
          headerTitleLine1: "NEW SALES ORDER",
          headerTitleLine2: "CREATED",
          headerSubtitle: "Summary of new sales order logged in MRP system.",
          priority: result.priority || "Medium",
          department: "Production",
          createdBy: creator?.fullName || "Someone",
          assignedTo: "All Employees",
          dueDate: (result as any).delivery_date || (result as any).expected_delivery_date || "TBD",
          status: result.status || "In Progress",
          description: richDescription,
          relatedReferences,
        });
      } catch (err) {
        console.error("[NewTaskNotification] Error in createSalesOrder:", err);
      }

      if (customer_id) {
        await ensureCustomerActive(customer_id);
      }

      await logRecordHistory({
        recordType: "sales-order",
        recordId: result.id,
        action: "created",
        userId,
        fallbackName: actorName || sales_person,
      });
      scheduleAccountingSalesOrderPush(result.id, userId);
    }

    if (result?.id) {
      await afterSalesOrderSave({ id: result.id, label: `Sales Order ${result.sales_order_number}`, userId });
    }
    return res.status(201).json({
      ok: true,
      message: "Sales Order created successfully",
      salesOrder: result
    });

  } catch (error) {
    console.error("Error creating sales order:", error);
    return res.status(500).json({ ok: false, message: "Server error: " + (error as Error).message });
  }
};

export const createSalesOrderFromQuotation = async (req: Request, res: Response) => {
  try {
    const { quotation_id } = req.body;
    if (!quotation_id) {
      return res.status(400).json({ ok: false, message: "quotation_id is required" });
    }

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const quotation = await quotationRepo.findOne({
      where: { id: Number(quotation_id) },
      relations: ["customer", "items"],
    });
    if (!quotation) {
      return res.status(404).json({ ok: false, message: "Quotation not found" });
    }

    const normalizedStatus = String(quotation.status || "").toLowerCase().trim();
    qoSoTrace("create-from-quote:request", {
      quotationId: quotation.id,
      quotationNumber: quotation.quotation_number,
      status: normalizedStatus,
      sales_order_id: quotation.sales_order_id ?? null,
      lines: summarizeQuoteLines(quotation.items as any),
      userId: (req as any).userId || null,
    });

    if (normalizedStatus !== "won" && normalizedStatus !== "partially won") {
      return res.status(400).json({
        ok: false,
        message: "Only quotations with 'Won' or 'Partially Won' status can be converted to a Sales Order."
      });
    }

    const { assertQuotationExpiryForSalesOrder } = await import(
      "../services/quotationWonReadinessService"
    );
    const expiryGate = assertQuotationExpiryForSalesOrder(quotation);
    if (!expiryGate.ok) {
      return res.status(400).json({
        ok: false,
        message: "message" in expiryGate ? expiryGate.message : "Quotation expiry date is required.",
      });
    }

    const userId = (req as any).userId || null;
    const actorName = await resolveActorName(userId, quotation.sales_person);

    // Prefer appending onto an existing active SO — never mint a duplicate for the same quotation.
    const soRepoEarly = AppDataSource.getRepository(SalesOrder);
    const isReusableActiveSo = (existing: SalesOrder) => {
      const soStatus = String(existing.status || "").toLowerCase().replace(/[\s-]+/g, "_");
      const shipped = String(existing.shipped_status || "").toLowerCase().replace(/[\s-]+/g, "_");
      return soStatus !== "completed" && soStatus !== "cancelled" && soStatus !== "canceled" && shipped !== "shipped";
    };

    try {
      // Hard stop: any SO already pointing at this quotation (or quote.sales_order_id).
      const linkedIds = new Set<number>();
      if (quotation.sales_order_id) linkedIds.add(Number(quotation.sales_order_id));
      const byQuote = await soRepoEarly.find({
        where: { quotation_id: quotation.id },
        select: ["id"],
        order: { id: "DESC" },
      });
      for (const row of byQuote) linkedIds.add(Number(row.id));

      qoSoTrace("create-from-quote:linked-candidates", {
        quotationId: quotation.id,
        linkedIds: [...linkedIds],
      });

      for (const soId of linkedIds) {
        const existing = await soRepoEarly.findOne({
          where: { id: soId },
          relations: ["items", "customer", "quotation"],
        });
        if (!existing || !isReusableActiveSo(existing)) {
          qoSoTrace("create-from-quote:skip-candidate", {
            quotationId: quotation.id,
            soId,
            reason: !existing ? "missing" : "not_active",
            status: existing?.status,
          });
          continue;
        }

        qoSoTrace("create-from-quote:reuse-existing", {
          quotationId: quotation.id,
          salesOrderId: existing.id,
          salesOrderNumber: existing.sales_order_number,
          existingLines: summarizeSoLines(existing.items as any),
        });

        const { applyQuotationWonSalesOrderSync } = await import(
          "../services/quotationWonSalesOrderSync"
        );
        const sync = await applyQuotationWonSalesOrderSync(quotation.id);
        const refreshed = await soRepoEarly.findOne({
          where: { id: existing.id },
          relations: ["items", "customer", "quotation"],
        });
        qoSoTrace("create-from-quote:reuse-result", {
          quotationId: quotation.id,
          salesOrderId: existing.id,
          syncAction: sync.action,
          finalLines: summarizeSoLines((refreshed || existing).items as any),
        });
        return res.status(200).json({
          ok: true,
          message:
            sync.action === "appended"
              ? sync.message || "Remaining items added to the existing Sales Order"
              : "Sales Order already linked to this quotation",
          salesOrder: refreshed || existing,
          appended: sync.action === "appended",
        });
      }

      const { applyQuotationWonSalesOrderSync } = await import(
        "../services/quotationWonSalesOrderSync"
      );
      const sync = await applyQuotationWonSalesOrderSync(quotation.id);
      qoSoTrace("create-from-quote:pre-create-sync", {
        quotationId: quotation.id,
        syncAction: sync.action,
        sync,
      });
      if (sync.action === "appended" && sync.salesOrderId) {
        const existing = await soRepoEarly.findOne({
          where: { id: sync.salesOrderId },
          relations: ["items", "customer", "quotation"],
        });
        if (existing) {
          return res.status(200).json({
            ok: true,
            message: sync.message || "Remaining items added to the existing Sales Order",
            salesOrder: existing,
            appended: true,
          });
        }
      }
    } catch (reuseErr) {
      console.warn("[SalesOrder] reuse/append before create failed:", reuseErr);
      qoSoTrace("create-from-quote:reuse-error", {
        quotationId: quotation.id,
        error: reuseErr instanceof Error ? reuseErr.message : String(reuseErr),
      });
    }

    let result: any;
    try {
      result = await withCollisionRetry(async () => {
        return await AppDataSource.manager.transaction(async (manager) => {
          const soRepo = manager.getRepository(SalesOrder);
          const itemRepo = manager.getRepository(SalesOrderItem);

          // Race guard: another request may have created the SO between the reuse check and here.
          const raceExisting =
            (quotation.sales_order_id
              ? await soRepo.findOne({
                  where: { id: Number(quotation.sales_order_id) },
                  relations: ["items", "customer", "quotation"],
                })
              : null) ||
            (await soRepo.findOne({
              where: { quotation_id: quotation.id },
              relations: ["items", "customer", "quotation"],
              order: { id: "DESC" },
            }));
          if (raceExisting) {
            const status = String(raceExisting.status || "").toLowerCase().replace(/[\s-]+/g, "_");
            const shipped = String(raceExisting.shipped_status || "")
              .toLowerCase()
              .replace(/[\s-]+/g, "_");
            if (
              status !== "completed" &&
              status !== "cancelled" &&
              status !== "canceled" &&
              shipped !== "shipped"
            ) {
              qoSoTrace("create-from-quote:race-reuse", {
                quotationId: quotation.id,
                salesOrderId: raceExisting.id,
                salesOrderNumber: raceExisting.sales_order_number,
                lines: summarizeSoLines(raceExisting.items as any),
              });
              return raceExisting;
            }
          }

          qoSoTrace("create-from-quote:creating-new", {
            quotationId: quotation.id,
            wonLines: summarizeQuoteLines(
              (quotation.items || []).filter((qi: any) =>
                isQuotationLineWonForSalesOrderTransfer(qi, normalizedStatus)
              ) as any
            ),
          });

          const defaultNo = await allocateNextSalesOrderNumber({ manager });
          const customer = quotation.customer;
      const customerId = customer?.id ?? quotation.customer_id;

      const newOrder = soRepo.create({
        sales_order_number: defaultNo,
        customer_name: quotation.customer_name || (customer as any)?.customerName || "",
        customer: customerId ? { id: Number(customerId) } : undefined,
        status: "draft",
        priority: quotation.priority || "low",
        payment_status: "unpaid",
        shipped_status: "not_shipped",
        currency_code: quotation.currency_code || "GBP",
        customer_tier: quotation.customer_tier || "gold",
        payment_terms: quotation.payment_terms || "",
        sales_person: quotation.sales_person || actorName || "",
        customer_phone: quotation.customer_phone || "",
        customer_email: quotation.customer_email || (customer as any)?.emailAddress || "",
        customer_address: quotation.customer_address || (customer as any)?.address || "",
        customer_contact: quotation.customer_contact || "",
        customer_notes: "",
        customer_po: "",
        subtotal: Number(quotation.subtotal) || 0,
        tax_amount: Number(quotation.tax_amount) || 0,
        total_amount: Number(quotation.total_amount) || 0,
        include_tax: quotation.include_tax !== false,
        shipping_cost: Number(quotation.shipping_cost) || 0,
        shipping_cost_mode: quotation.shipping_cost_mode || "per_shipment",
        certifications_charge: Number(quotation.certifications_charge) || 0,
        certifications_charge_mode: quotation.certifications_charge_mode || "overall",
        certifications_title: quotation.certifications_title || null,
        discount: Number(quotation.discount) || 0,
        discount_type: quotation.discount_type || "amount",
        discount_value: Number(quotation.discount_value) || 0,
        // Order-level quotation files stay on the quotation; line documents copy per item below.
        attachments: null,
        quotation_id: quotation.id,
        use_material_formula_pricing: formulaPricingFlagFromQuotation(quotation),
      });

      await soRepo.save(newOrder);

      let soSubtotal = 0;
      if (quotation.items && quotation.items.length > 0) {
        // Filter items: only keep won items that are not already on any sales order
        const wonItems = quotation.items.filter((qi: any) =>
          isQuotationLineWonForSalesOrderTransfer(qi, normalizedStatus)
        );
        const qiIds = wonItems
          .map((qi: any) => (qi.id != null ? Number(qi.id) : null))
          .filter((x): x is number => x != null);
        const alreadyLinkedIds = new Set<number>();
        if (qiIds.length > 0) {
          const linkedRows: Array<{ quotation_item_id: number }> = await manager.query(
            `SELECT DISTINCT quotation_item_id FROM sales_order_items WHERE quotation_item_id IN (?)`,
            [qiIds]
          );
          for (const row of linkedRows || []) {
            const qiId = Number(row.quotation_item_id);
            if (Number.isFinite(qiId)) alreadyLinkedIds.add(qiId);
          }
        }
        const transferable = wonItems.filter(
          (qi: any) => qi.id == null || !alreadyLinkedIds.has(Number(qi.id))
        );
        qoSoTrace("create-from-quote:copy-lines", {
          quotationId: quotation.id,
          salesOrderId: newOrder.id,
          salesOrderNumber: newOrder.sales_order_number,
          wonCount: wonItems.length,
          alreadyLinkedQiIds: [...alreadyLinkedIds],
          transferring: summarizeQuoteLines(transferable as any),
        });
        const quoteDefaultMarkup =
          quotation.markup_percent != null && Number(quotation.markup_percent) > 0
            ? Number(quotation.markup_percent)
            : null;
        const orderItems: SalesOrderItem[] = [];
        for (const qi of transferable as any[]) {
          const itemPrice = parseFloat(qi.price) || 0;
          const itemQty = Math.max(1, parseInt(qi.quantity) || 1);
          const itemTotal = parseFloat(qi.total) || itemPrice * itemQty;
          const rawLineMarkup =
            qi.markup_pct != null
              ? Number(qi.markup_pct)
              : qi.markup_percent != null
                ? Number(qi.markup_percent)
                : null;
          const resolvedMarkupPct =
            rawLineMarkup != null && Number.isFinite(rawLineMarkup) && rawLineMarkup >= 0
              ? rawLineMarkup
              : quoteDefaultMarkup;
          soSubtotal +=
            resolvedMarkupPct != null && resolvedMarkupPct > 0
              ? itemTotal * (1 + resolvedMarkupPct / 100)
              : itemTotal;
          const flags = resolveSubcontractPersistence({
            is_subcontracted: qi.is_subcontracted === true,
            pricing_mode: qi.pricing_mode ?? qi.pricingMode,
          });
          const soCatalogId = await resolvePermanentCatalogItemIdForSalesOrder(
            qi.itemId ?? qi.item_id ?? null,
            manager
          );
          orderItems.push(
            itemRepo.create({
              salesOrder: newOrder,
              itemTitle: qi.item_title || qi.itemTitle || "",
              itemSubtitle: qi.item_subtitle || qi.itemSubtitle || "",
              notes: null,
              temp_bom: qi.temp_bom || null,
              price: itemPrice,
              quantity: itemQty,
              total: itemTotal,
              markup_pct: resolvedMarkupPct,
              itemId: soCatalogId,
              is_subcontracted: flags.is_subcontracted,
              vendor_id: qi.vendor_id ?? null,
              quotation_item_id: qi.id != null ? Number(qi.id) : null,
              free_issue: qi.free_issue ?? false,
              free_issue_eta: qi.free_issue_eta ?? null,
              received_qty: 0,
              grn_number: null,
              fulfillment_mode: qi.fulfillmentMode || qi.fulfillment_mode || null,
              reserve_qty: 0,
              free_issue_components: qi.free_issue_components ?? null,
              subcontract_document: qi.subcontract_document ?? qi.subcontractDocument ?? null,
              documents: parseLineDocuments(qi.documents),
              price_tiers: null,
              pricing_mode: flags.pricing_mode,
            })
          );
        }
        if (orderItems.length) {
          await itemRepo.save(orderItems);
        }
      }

      // Recalculate totals for won lines including shipping / cert / discount.
      const lineCount = Math.max(
        1,
        (await itemRepo.count({ where: { salesOrder: { id: newOrder.id } } })) || 0
      );
      const shippingTotal = resolveShippingTotal(
        Number(newOrder.shipping_cost || 0),
        lineCount,
        normalizeShippingCostMode(newOrder.shipping_cost_mode)
      );
      const certificationsTotal = resolveCertificationTotal(
        Number(newOrder.certifications_charge || 0),
        lineCount,
        normalizeCertificationCostMode(newOrder.certifications_charge_mode)
      );
      const discountTotal = Math.max(0, Number(newOrder.discount || 0));
      const taxableBase = Math.max(
        0,
        soSubtotal - discountTotal + shippingTotal + certificationsTotal
      );
      newOrder.subtotal = roundPdfMoney(soSubtotal);
      newOrder.tax_amount =
        newOrder.include_tax === false ? 0 : roundPdfMoney(taxableBase * 0.2);
      newOrder.total_amount = roundPdfMoney(
        soSubtotal - discountTotal + Number(newOrder.tax_amount || 0) + shippingTotal + certificationsTotal
      );
      await soRepo.save(newOrder);

      quotation.sales_order_id = newOrder.id;
      await manager.getRepository(Quotation).save(quotation);

      // In-app broadcast + New Task email run ONLY after this transaction commits.
      return await soRepo.findOne({
        where: { id: newOrder.id },
        relations: ["items", "customer", "quotation"],
      });
      });
    });
  } catch (allocErr: any) {
    console.error("Error creating sales order from quotation:", allocErr);
    return res.status(500).json({ ok: false, message: "Error creating sales order from quotation: " + (allocErr?.message || "") });
  }

    if (result?.id) {
      qoSoTrace("create-from-quote:created", {
        quotationId: quotation.id,
        salesOrderId: result.id,
        salesOrderNumber: result.sales_order_number,
        lines: summarizeSoLines(result.items as any),
      });
      try {
        await broadcastSalesOrderNotification(result, "created", userId);
      } catch (e) {
        console.error(
          "[SalesOrder] createFromQuotation in-app broadcast failed (SO exists):",
          e
        );
      }

      try {
        // Auto-dispatched creation emails removed per system requirement; emails are sent strictly via Email modal.
      } catch (err) {
        console.error(
          "[NewTaskNotification] Error in createSalesOrderFromQuotation (SO exists, email missed):",
          err
        );
      }

      if (result.customer?.id) {
        await ensureCustomerActive(result.customer.id);
      }

      await logRecordHistory({
        recordType: "sales-order",
        recordId: result.id,
        action: "created",
        userId,
        fallbackName: actorName,
      });
      scheduleAccountingSalesOrderPush(result.id, userId);
    }

    if (result?.id) {
      await afterSalesOrderSave({ id: result.id, label: `Sales Order ${result.sales_order_number}`, userId });
    }
    return res.status(201).json({
      ok: true,
      message: "Sales Order created from Quotation successfully",
      salesOrder: result,
    });
  } catch (error) {
    console.error("Error creating sales order from quotation:", error);
    return res.status(500).json({
      ok: false,
      message: "Server error: " + (error as Error).message,
    });
  }
};

export const getNextSalesOrderNumberHandler = async (_req: Request, res: Response) => {
  try {
    const nextNumber = await getNextSalesOrderNumber();
    res.json({ ok: true, nextNumber });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Error fetching next sales order number" });
  }
};

export const getSalesOrderReportPdf = async (req: Request, res: Response) => {
  try {
    const start = String(req.query.start_date || "").trim();
    const end = String(req.query.end_date || "").trim();
    if (!start || !end) {
      return res.status(400).json({ ok: false, message: "start_date and end_date are required (YYYY-MM-DD)" });
    }
    const { validateReportDateRange } = await import("../services/salesOrderReportDateRange");
    const { generateSalesOrderReportPdfBuffer, reportPdfFilename } = await import(
      "../services/salesOrderReport.service"
    );
    const validated = validateReportDateRange(start, end);
    if ("error" in validated) {
      return res.status(400).json({ ok: false, message: validated.error });
    }
    const pdfBuffer = await generateSalesOrderReportPdfBuffer(validated.startDate, validated.endDate);
    const filename = reportPdfFilename(validated.startDate, validated.endDate);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (error: any) {
    console.error("Failed to generate sales order report PDF:", error);
    return res.status(500).json({ ok: false, message: "Failed to generate report PDF" });
  }
};

export const getAllSalesOrders = async (req: Request, res: Response) => {
  try {
    try {
      await SalesOrderStatusSyncService.syncAllSalesOrders();
    } catch {
      /* ignore background sync errors */
    }
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const orders = await soRepo.find({
      relations: ["items", "customer"],
      order: { id: "DESC" }
    });

    const orderIds = orders.map(o => o.id);
    let poMap: Record<number, string[]> = {};
    if (orderIds.length > 0) {
      const poRepo = AppDataSource.getRepository(PurchaseOrder);
      const pos = await poRepo.find({
        where: { salesOrderId: In(orderIds) },
        select: ["salesOrderId", "poNumber"]
      });
      pos.forEach(p => {
        if (p.salesOrderId) {
          if (!poMap[p.salesOrderId]) poMap[p.salesOrderId] = [];
          if (p.poNumber) poMap[p.salesOrderId].push(p.poNumber);
        }
      });
    }

    const itemIds = orders.flatMap((o) => (o.items || []).map((i) => i.id)).filter(Boolean);
    const jobsByItemId: Record<number, Array<{ id: number; job_number: string | null }>> = {};
    if (itemIds.length > 0) {
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const allJobs = await jobRepo
        .createQueryBuilder("job")
        .innerJoin("job.item", "item")
        .where("item.id IN (:...itemIds)", { itemIds })
        .select(["job.id", "job.job_number", "job.job_type", "job.job_notes", "item.id"])
        .getMany();

      allJobs
        .filter(
          (j) => j.job_type !== "Scheduling" || !j.job_notes?.includes("Operation:")
        )
        .forEach((j) => {
          const itemId = (j.item as SalesOrderItem)?.id;
          if (!itemId) return;
          if (!jobsByItemId[itemId]) jobsByItemId[itemId] = [];
          jobsByItemId[itemId].push({ id: j.id, job_number: j.job_number });
        });
    }

    const userRepo = AppDataSource.getRepository(User);
    const salesPersonNames = [...new Set(orders.map((o) => o.sales_person).filter((s): s is string => Boolean(s)))];
    const salesPeople: Array<Pick<User, "id" | "fullName" | "profileImage" | "avatarPresetId">> = salesPersonNames.length > 0
      ? await userRepo.find({
        where: { fullName: In(salesPersonNames) },
        select: ["id", "fullName", "profileImage", "avatarPresetId"],
      })
      : [];
    const salesPersonMap = new Map(salesPeople.map((u) => [u.fullName, u]));

    const enriched = orders.map((o) => {
      const creator = o.sales_person ? salesPersonMap.get(o.sales_person) : undefined;
      const items = (o.items || []).map((item) => ({
        ...item,
        jobs: jobsByItemId[item.id] || [],
      }));
      const itemTokens = items.map((i) => `${i.itemTitle || ""} ${i.itemId || ""}`).join(" ");
      const linkedPos = poMap[o.id] || [];
      const tokens = [
        itemTokens,
        o.customer_po || "",
        ...linkedPos,
      ]
        .filter(Boolean)
        .join(" ");

      return {
        ...o,
        items,
        _searchText: tokens,
        _itemSearchText: tokens, // Legacy support
        linked_po_numbers: linkedPos,
        salesPersonAvatarUrl: creator?.profileImage ?? undefined,
        salesPersonAvatarPresetId: creator?.avatarPresetId ?? undefined,
      };
    });
    res.json({ ok: true, orders: enriched });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Error fetching sales orders" });
  }
};

export const getSalesOrderById = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const userId = (req as any).userId ? Number((req as any).userId) : null;
    const soRepo = AppDataSource.getRepository(SalesOrder);

    try {
      await SalesOrderStatusSyncService.syncOnAllJobsComplete(id);
    } catch {
      /* ignore background sync error */
    }

    try {
      const { syncSalesOrderStatusFromShipping } = await import("../services/salesOrderShipmentService");
      await AppDataSource.manager.transaction(async (manager) => {
        const row = await manager.getRepository(SalesOrder).findOne({
          where: { id },
          relations: ["items"],
        });
        if (row) {
          await syncSalesOrderStatusFromShipping(manager, row);
        }
      });
    } catch {
      /* ignore reconcile error */
    }

    try {
      const { healSubcontractJobsForSalesOrder } = require("../services/healSubcontractJobService");
      await healSubcontractJobsForSalesOrder(id);
    } catch (healErr) {
      console.warn(`[SalesOrder] Subcontract job heal skipped for SO ${id}:`, healErr);
    }

    try {
      const { syncSalesOrderPaymentStatus } = await import("../services/salesOrderPaymentStatus.service");
      await syncSalesOrderPaymentStatus(id);
    } catch {
      /* ignore payment status sync error */
    }

    const order = await soRepo.findOne({
      where: { id },
      relations: ["items", "customer", "quotation", "comments"]
    });
    if (!order) return res.status(404).json({ ok: false, message: "Not found" });

    // Fetch reactions for all comments
    const commentIds = (order.comments || []).map((c: any) => c.id);

    let reactionsByNote: Record<number, any[]> = {};
    let myReactionsByNote: Record<number, string[]> = {};

    if (commentIds.length > 0) {
      const reactionsRows = await AppDataSource.query(
        `SELECT note_id, emoji, COUNT(*) as count
         FROM internal_note_reactions
         WHERE note_id IN (?) AND note_type = 'sales_order'
         GROUP BY note_id, emoji`,
        [commentIds]
      );

      reactionsByNote = reactionsRows.reduce((acc: any, row: any) => {
        if (!acc[row.note_id]) acc[row.note_id] = [];
        acc[row.note_id].push({ emoji: row.emoji, count: Number(row.count) });
        return acc;
      }, {});

      if (userId) {
        const myRows = await AppDataSource.query(
          `SELECT note_id, emoji
           FROM internal_note_reactions
           WHERE note_id IN (?) AND note_type = 'sales_order' AND user_id = ?`,
          [commentIds, userId]
        );
        myRows.forEach((row: any) => {
          if (!myReactionsByNote[row.note_id]) myReactionsByNote[row.note_id] = [];
          myReactionsByNote[row.note_id].push(row.emoji);
        });
      }
    }

    // Fetch read receipts for all comments
    const readReceipts = commentIds.length > 0 ? await AppDataSource.query(
      `SELECT inr.note_id, inr.user_id, inr.read_at, u.fullName as user_name, u.email
       FROM internal_note_reads inr
       LEFT JOIN users u ON inr.user_id = u.id
       WHERE inr.note_id IN (?) AND inr.note_type = 'sales_order'`,
      [commentIds]
    ) : [];

    const readsByComment = readReceipts.reduce((acc: any, read: any) => {
      if (!acc[read.note_id]) acc[read.note_id] = [];
      acc[read.note_id].push({
        userId: read.user_id,
        userName: read.user_name || read.email || 'Unknown',
        readAt: read.read_at
      });
      return acc;
    }, {});

    let linkedJobs: Array<Record<string, unknown>> = [];
    let linkedPurchaseOrders: Array<{ id: number; po_number: string; status: string; salesOrderItemJobId?: number | null; po_type?: string | null; is_subcontract_po?: boolean }> = [];
    try {
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const allJobs = await jobRepo
        .createQueryBuilder("job")
        .innerJoinAndSelect("job.item", "item")
        .where("item.sales_order_id = :id", { id })
        .getMany();
      // Exclude operation jobs - only link to Production/main jobs
      const jobs = allJobs.filter(
        (j: any) =>
          j.parentJobId == null &&
          (j.job_type !== "Scheduling" || !j.job_notes?.includes("Operation:"))
      );
      const jobIds = jobs.map((j) => j.id);
      const poRepo = AppDataSource.getRepository(PurchaseOrder);
      const whereClause = jobIds.length > 0
        ? [{ salesOrderId: id }, { salesOrderItemJobId: In(jobIds) }]
        : [{ salesOrderId: id }];
      const pos = await poRepo.find({
        where: whereClause,
        select: [
          "id",
          "poNumber",
          "status",
          "salesOrderItemJobId",
          "poType",
          "notesToVendor",
          "receivingStatus",
          "receivedQuantityTotal",
          "createdAt",
          "updatedAt",
          "createdDate",
        ],
        order: { id: "DESC" },
      });
      const seen = new Set<number>();
      linkedPurchaseOrders = pos
        .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
        .map((p) => ({
          id: p.id,
          po_number: p.poNumber || "",
          status: p.status || "",
          salesOrderItemJobId: p.salesOrderItemJobId ?? null,
          po_type: p.poType ?? null,
          is_subcontract_po:
            String(p.poType || "").toLowerCase().includes("subcontract") ||
            String(p.notesToVendor || "").toLowerCase().includes("subcontract"),
          created_at: p.createdAt
            ? (p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt))
            : (p.createdDate ? (p.createdDate instanceof Date ? p.createdDate.toISOString() : String(p.createdDate)) : null),
          updated_at: p.updatedAt
            ? (p.updatedAt instanceof Date ? p.updatedAt.toISOString() : String(p.updatedAt))
            : (p.createdAt ? (p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt)) : null),
        }));
      const jobIdsWithPo = new Set(
        linkedPurchaseOrders
          .filter((p) => Boolean(p.is_subcontract_po))
          .map((p) => Number(p.salesOrderItemJobId || 0))
          .filter((jid) => jid > 0)
      );
      // Heal: if exactly one incomplete subcontract job and SO has POs without a job link,
      // treat those POs as covering that job (common when job_id wasn't persisted on older POs).
      const subcontractJobs = jobs.filter((j: any) => {
        const st = j.sourceType || (j.is_fully_subcontracted ? "subcontract_full" : "");
        return (
          (st === "subcontract_full" || !!j.is_fully_subcontracted) &&
          !isStrictManufacturingJobComplete(j.status, j)
        );
      });
      const orphanPos = linkedPurchaseOrders.filter((p) => !p.salesOrderItemJobId && p.is_subcontract_po);
      if (subcontractJobs.length === 1 && orphanPos.length > 0) {
        jobIdsWithPo.add(subcontractJobs[0].id);
      }
      const { healSubcontractJobProducedAfterVendorReceipt } = require("../services/healSubcontractDraftPoQuantity");
      for (const j of jobs) {
        try {
          const opsForJob = allJobs.filter((c: any) => c.id !== j.id && c.item?.id === j.item?.id && c.job_type === "Scheduling" && c.job_notes?.includes("Operation:"));
          await healSubcontractJobProducedAfterVendorReceipt(j, pos, opsForJob);
        } catch {
          /* non-critical */
        }
      }
      const opIdsForTone = allJobs.filter(isSchedulingOperationJob).map((j: SalesOrderItemJob) => j.id);
      let schedByOpId = new Map<number, string>();
      let assignmentsByOpId = new Map<number, JobScheduleAssignment[]>();
      if (opIdsForTone.length > 0) {
        const assignments = await AppDataSource.getRepository(JobScheduleAssignment)
          .createQueryBuilder("a")
          .where("a.job_id IN (:...opIds)", { opIds: opIdsForTone })
          .getMany();
        schedByOpId = buildSchedulingStatusByOpJobId(assignments);
        assignmentsByOpId = buildAssignmentsByOpJobId(assignments);
      }

      linkedJobs = jobs.map((j: any) => {
        const item = j.item;
        const totalOrder = Number(item?.quantity ?? j.ordered_qty ?? 0);
        const reserveQty = Number(item?.reserve_qty || 0);
        const lineSubcontracted = item
          ? isLineSubcontracted({
              is_subcontracted: !!item.is_subcontracted,
              pricing_mode: (item as any).pricing_mode,
            })
          : false;
        // Match listJobs / formatJobResponse so warehouse-reserved jobs show Completed on SO.
        const sourceType =
          j.sourceType ||
          deriveJobSourceType({
            freeIssue: !!item?.free_issue,
            fulfillmentMode: item?.fulfillment_mode,
            reserveQty,
            soQuantity: totalOrder,
            isFullySubcontracted: !!j.is_fully_subcontracted || lineSubcontracted,
            isLineSubcontracted: lineSubcontracted,
          });
        const effectiveStatus = sourceType === "reserved" ? "Completed" : j.status;
        const subcontracted = sourceType === "subcontract_full" || !!j.is_fully_subcontracted;
        const incomplete = !isStrictManufacturingJobComplete(effectiveStatus, j);

        const childOps = allJobs.filter((c: any) => Number(c.parentJobId) === Number(j.id));
        const totalOps = childOps.length;
        const completedOps = childOps.filter((c: any) =>
          isStrictManufacturingJobComplete(c.status, c)
        ).length;
        const remainingOps = Math.max(0, totalOps - completedOps);
        const shop_floor_tone = shopFloorToneForParentJob(j, allJobs, schedByOpId);
        const job_status_icon = jobStatusIconKeyForParentJob(j, allJobs, assignmentsByOpId);

        return {
          id: j.id,
          job_number: j.job_number,
          status: effectiveStatus,
          created_at: j.created_at ?? null,
          updated_at: j.updated_at ?? null,
          shop_floor_tone,
          job_status_icon,
          sales_order_item_id: j.item?.id ?? null,
          item_id: j.item?.itemId ?? null,
          item_title: j.item?.itemTitle || null,
          sourceType,
          is_fully_subcontracted: !!j.is_fully_subcontracted,
          needsSubcontractPo: subcontracted && incomplete && !jobIdsWithPo.has(j.id),
          produced_qty: Number(j.produced_qty || 0),
          shipped_qty: Number(j.shipped_qty || 0),
          inventory_reserved_at: j.inventory_reserved_at || null,
          job_notes: j.job_notes || null,
          operations_completed: completedOps,
          operations_remaining: remainingOps,
          total_operations: totalOps,
        };
      });
    } catch {
      // ignore
    }

    // Attach reactions and read receipts to comments
    const qbSoBase = "https://app.qbo.intuit.com/app";
    const qbBal = order.quickbooksBalance != null ? Number(order.quickbooksBalance) : null;
    const qbTot = order.quickbooksTotalAmt != null ? Number(order.quickbooksTotalAmt) : null;
    const quickbooks = {
      realmId: order.quickbooksRealmId,
      salesOrderTxnId: order.quickbooksSalesOrderId,
      invoiceTxnId: order.quickbooksInvoiceId,
      invoiceDocNumber: order.quickbooksInvoiceDocNumber,
      balance: order.quickbooksBalance,
      totalAmt: order.quickbooksTotalAmt,
      remoteUpdatedAt: order.quickbooksRemoteUpdatedAt,
      salesOrderUrl: order.quickbooksSalesOrderId
        ? `${qbSoBase}/salesorder?txnId=${encodeURIComponent(order.quickbooksSalesOrderId)}`
        : null,
      invoiceUrl: order.quickbooksInvoiceId
        ? `${qbSoBase}/invoice?txnId=${encodeURIComponent(order.quickbooksInvoiceId)}`
        : null,
      fullyInvoicedHint:
        qbBal === 0 && !Number.isNaN(qbBal) && qbTot !== null && qbTot > 0 && !Number.isNaN(qbTot),
    };

    // Look up catalog cover + attachments for SO line previews
    const catalogItemIds = (order.items || [])
      .map((it: any) => it.itemId)
      .filter((id: any) => id != null);
    const catalogPreviewMap = await loadCatalogPreviewMap(
      catalogItemIds.map((id: any) => Number(id))
    );

    let salesPersonAvatarUrl: string | undefined = undefined;
    let salesPersonAvatarPresetId: string | undefined = undefined;
    if (order.sales_person) {
      const creator = await AppDataSource.getRepository(User)
        .createQueryBuilder("u")
        .where("LOWER(u.fullName) = LOWER(:name)", { name: order.sales_person })
        .select(["u.profileImage", "u.avatarPresetId"])
        .getOne();
      salesPersonAvatarUrl = creator?.profileImage ?? undefined;
      salesPersonAvatarPresetId = creator?.avatarPresetId ?? undefined;
    }

    // All quotations linked to this SO (multi-quote). Primary quotation_id alone is not enough.
    const quotationRepo = AppDataSource.getRepository(Quotation);
    const linkedQuoteRows = await quotationRepo.find({
      where: { sales_order_id: id },
      relations: ["items"],
      order: { id: "ASC" },
    });
    // Include primary quotation if linked only via SO.quotation_id (legacy)
    if (
      order.quotation_id &&
      !linkedQuoteRows.some((q) => Number(q.id) === Number(order.quotation_id))
    ) {
      const primary = await quotationRepo.findOne({
        where: { id: Number(order.quotation_id) },
        relations: ["items"],
      });
      if (primary) linkedQuoteRows.unshift(primary);
    }

    const soQiIds = new Set(
      (order.items || [])
        .map((it: any) => (it.quotation_item_id != null ? Number(it.quotation_item_id) : null))
        .filter((x: number | null): x is number => x != null)
    );

    const linked_quotations = linkedQuoteRows.map((q) => {
      const items = (q.items || []).map((qi: any) => {
        const qty = Number(qi.quantity) || 1;
        const price = Number(qi.price) || 0;
        const total = qi.total != null ? Number(qi.total) : price * qty;
        const alreadyOnSo = soQiIds.has(Number(qi.id));
        return {
          id: Number(qi.id),
          item_title: qi.item_title || qi.itemTitle || "",
          item_subtitle: qi.item_subtitle || qi.itemSubtitle || null,
          quantity: qty,
          price,
          total,
          isWon: qi.isWon !== false,
          markup_pct:
            qi.markup_pct != null
              ? Number(qi.markup_pct)
              : qi.markup_percent != null
                ? Number(qi.markup_percent)
                : null,
          alreadyOnSo,
        };
      });
      const pendingCount = items.filter((i) => !i.alreadyOnSo && i.isWon !== false).length;
      return {
        id: q.id,
        quotation_number: q.quotation_number,
        status: q.status,
        markup_percent: Number((q as any).markup_percent ?? 0) || 0,
        shipping_cost: Number(q.shipping_cost) || 0,
        shipping_cost_mode: q.shipping_cost_mode || "per_shipment",
        certifications_charge: Number(q.certifications_charge) || 0,
        certifications_charge_mode: q.certifications_charge_mode || "overall",
        certifications_title: q.certifications_title || null,
        discount: Number(q.discount) || 0,
        discount_type: q.discount_type || "amount",
        discount_value: Number(q.discount_value) || 0,
        include_tax: q.include_tax,
        customer_notes: q.customer_notes,
        customer_address: q.customer_address,
        customer_contact: q.customer_contact,
        payment_terms: q.payment_terms,
        isPrimary: Number(order.quotation_id) === Number(q.id),
        itemCount: items.length,
        pendingItemCount: pendingCount,
        created_at: q.createdAt
          ? (q.createdAt instanceof Date ? q.createdAt.toISOString() : String(q.createdAt))
          : null,
        updated_at: q.updatedAt
          ? (q.updatedAt instanceof Date ? q.updatedAt.toISOString() : String(q.updatedAt))
          : null,
        createdAt: q.createdAt
          ? (q.createdAt instanceof Date ? q.createdAt.toISOString() : String(q.createdAt))
          : null,
        updatedAt: q.updatedAt
          ? (q.updatedAt instanceof Date ? q.updatedAt.toISOString() : String(q.updatedAt))
          : null,
        items,
      };
    });

    const soItemIds = (order.items || [])
      .map((it: any) => (it.id != null ? Number(it.id) : null))
      .filter((n: number | null): n is number => n != null);
    const jobCountByItemId = await countJobsBySalesOrderItemIds(soItemIds);

    const stickyTempHeals: Array<{ id: number; pricing_mode: string }> = [];
    const reserveHeals: Array<{ id: number; reserve_qty: number; fulfillment_mode: string | null }> = [];
    const enrichedOrder = {
      ...order,
      items: (order.items || []).map((item: any) => {
        const preview = catalogPreviewForItemId(
          item.itemId != null ? Number(item.itemId) : null,
          catalogPreviewMap
        );
        const jobCount = jobCountByItemId.get(Number(item.id)) || 0;
        let pricingMode = item.pricing_mode ?? item.pricingMode ?? null;
        if (
          String(pricingMode || "").toLowerCase() === "temporary" &&
          String(preview.item?.status || "").trim() === "Active"
        ) {
          pricingMode = "calculator";
          if (item.id) stickyTempHeals.push({ id: Number(item.id), pricing_mode: "calculator" });
        }
        const orderedQty = Math.max(0, Number(item.quantity || 0));
        const rawReserve = Math.max(0, Number(item.reserve_qty || 0));
        const reserveQty = Math.min(rawReserve, orderedQty || rawReserve);
        let fulfillmentMode = item.fulfillment_mode ?? item.fulfillmentMode ?? null;
        if (reserveQty !== rawReserve) {
          fulfillmentMode =
            orderedQty > 0 && reserveQty >= orderedQty
              ? "STOCK_RESERVED"
              : reserveQty > 0
                ? "PARTIAL_STOCK"
                : null;
          if (item.id) {
            reserveHeals.push({
              id: Number(item.id),
              reserve_qty: reserveQty,
              fulfillment_mode: fulfillmentMode,
            });
          }
        }
        return {
          ...item,
          pricing_mode: pricingMode,
          reserve_qty: reserveQty,
          fulfillment_mode: fulfillmentMode,
          itemImage: preview.itemImage,
          item: preview.item,
          hasJobs: jobCount > 0,
          jobCount,
        };
      }),
      comments: (order.comments || []).map((comment: any) => ({
        ...comment,
        reactions: reactionsByNote[comment.id] || [],
        myReactions: myReactionsByNote[comment.id] || [],
        readBy: readsByComment[comment.id] || []
      })),
      linked_jobs: linkedJobs,
      linked_purchase_orders: linkedPurchaseOrders,
      linked_quotations,
      // Keep singular `quotation` as primary (or first linked) for backward compatibility, preserving full fields
      quotation:
        order.quotation
          ? {
              ...linked_quotations.find((q) => q.isPrimary) || linked_quotations[0] || {},
              ...order.quotation,
            }
          : linked_quotations.find((q) => q.isPrimary) ||
            linked_quotations[0] ||
            null,
      quickbooks,
      salesPersonAvatarUrl,
      salesPersonAvatarPresetId,
    };

    if (stickyTempHeals.length || reserveHeals.length) {
      void (async () => {
        try {
          const repo = AppDataSource.getRepository(SalesOrderItem);
          for (const row of stickyTempHeals) {
            await repo.update({ id: row.id }, { pricing_mode: row.pricing_mode } as any);
          }
          for (const row of reserveHeals) {
            await repo.update(
              { id: row.id },
              { reserve_qty: row.reserve_qty, fulfillment_mode: row.fulfillment_mode } as any
            );
            subconJobAudit("read_path_heal", {
              caller: "getSalesOrderById.reserve_clamp",
              salesOrderItemId: row.id,
              reserve_qty: row.reserve_qty,
              fulfillment_mode: row.fulfillment_mode,
              reason: "clamp_reserve_qty_on_so_get",
            });
          }
        } catch (healErr) {
          console.warn("[SalesOrder] sticky temporary / reserve clamp heal skipped:", healErr);
        }
      })();
    }

    // Normalize response for frontend edit mode
    res.json({ ok: true, order: enrichedOrder });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Error fetching sales order" });
  }
};

export const updateSalesOrder = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const updateData = req.body;

    const userId = (req as any).userId || null;
    const actorName = await resolveActorName(userId, updateData?.sales_person);

    const sub = updateData.subtotal !== undefined && updateData.subtotal !== null ? Number(updateData.subtotal) : 0;
    const tax = updateData.tax_amount !== undefined && updateData.tax_amount !== null ? Number(updateData.tax_amount) : 0;
    const shippingCostNum = updateData.shipping_cost !== undefined && updateData.shipping_cost !== null ? Number(updateData.shipping_cost) : 0;
    const certificationsChargeNum = updateData.certifications_charge !== undefined && updateData.certifications_charge !== null ? Number(updateData.certifications_charge) : 0;
    const discountNum = updateData.discount !== undefined && updateData.discount !== null ? Number(updateData.discount) : 0;
    const total = updateData.total_amount !== undefined && updateData.total_amount !== null ? Number(updateData.total_amount) : 0;

    const lineCountUpdate = Array.isArray(updateData.items) ? updateData.items.length : 1;
    const shipModeUpdate = (updateData.shipping_cost_mode || "per_shipment") === "overall" ? "overall" : "per_shipment";
    const certModeUpdate = (updateData.certifications_charge_mode || "overall") === "per_item" ? "per_item" : "overall";
    const totalShippingUpdate = shipModeUpdate === "overall" ? shippingCostNum : shippingCostNum * lineCountUpdate;
    const totalCertUpdate = certModeUpdate === "per_item" ? certificationsChargeNum * lineCountUpdate : certificationsChargeNum;
    if (Math.abs((sub + tax + totalShippingUpdate + totalCertUpdate - discountNum) - total) > 0.05) {
      return res.status(400).json({ ok: false, message: "Math validation failed: subtotal + tax + shipping + certifications - discount does not equal total_amount" });
    }

    if (updateData.items != null && !Array.isArray(updateData.items)) {
      return res.status(400).json({ ok: false, message: "Sales order items must be an array." });
    }

    // Workflow tags: what this save changes, checked before anything is written.
    const tagCheck = await checkSalesOrderSave(id, updateData, userId);
    if (tagCheck.lock) return res.status(403).json({ ok: false, code: "TAG_LOCKED", message: tagCheck.lock });

    const txResult = await AppDataSource.manager.transaction(async (manager) => {
      const soRepo = manager.getRepository(SalesOrder);
      const order = await soRepo.findOne({ where: { id }, relations: ["items"] });

      if (!order) throw new Error("Order not found");

      try {
        await assertSalesOrderEditableByContractReview(id);
      } catch (crLockErr: any) {
        throw Object.assign(
          new Error(crLockErr?.message || "Contract Review is not approved yet."),
          { status: crLockErr?.status || 422 }
        );
      }

      const newlyAddedItemIds: number[] = [];
      (order as any).__newlyAddedItemIds = newlyAddedItemIds;
      const prevShipped = String(order.shipped_status || "")
        .toLowerCase()
        .replace(/\s+/g, "_");
      const nextShipped = String(updateData.shipped_status || "")
        .toLowerCase()
        .replace(/\s+/g, "_");
      if (prevShipped === "shipped" && nextShipped !== "shipped") {
        throw Object.assign(
          new Error("Shipping status is locked — this sales order is fully shipped."),
          { status: 400 }
        );
      }
      if (nextShipped === "shipped" && prevShipped !== "shipped") {
        // Deferred until after item upsert so newly added lines are included in the gate.
        (order as any).__pendingShipCheck = true;
      }

      const previousStatus = order.status;
      (updateData as any).__previousStatus = previousStatus;

      const headerBefore = snapshotSalesOrderHeader(order);
      const historyDiffs: Parameters<typeof logSalesOrderItemEditHistory>[0]["diffs"] = [];

      // Update scalar fields
      if (updateData.sales_order_number !== undefined) {
        const nextNo = String(updateData.sales_order_number || "").trim();
        if (!nextNo) {
          throw Object.assign(new Error("Sales order number is required."), { status: 400 });
        }
        if (nextNo !== order.sales_order_number) {
          const clash = await soRepo.findOne({ where: { sales_order_number: nextNo } });
          if (clash && clash.id !== order.id) {
            throw Object.assign(
              new Error(`Sales order number "${nextNo}" is already in use.`),
              { status: 409 }
            );
          }
          order.sales_order_number = nextNo;
        }
      }

      if (updateData.is_blank_so !== undefined && Boolean(updateData.is_blank_so) && !order.is_blank_so) {
        throw Object.assign(
          new Error("Blank sales orders are retired. Use stock jobs from the Jobs screen."),
          { status: 410 }
        );
      }

      soRepo.merge(order, {
        customer_name: updateData.customer_name,
        is_blank_so:
          updateData.is_blank_so !== undefined ? Boolean(order.is_blank_so) : Boolean(order.is_blank_so),
        customer_phone: updateData.customer_phone,
        customer_email: updateData.customer_email,
        customer_address: updateData.customer_address,
        status: updateData.status,
        priority: updateData.priority,
        currency_code: updateData.currency_code,
        customer_tier: updateData.customer_tier,
        payment_terms: updateData.payment_terms,
        customer_po: updateData.customer_po,
        sales_person: updateData.sales_person,
        customer_notes: updateData.customer_notes,
        subtotal: updateData.subtotal || 0,
        tax_amount: updateData.tax_amount || 0,
        total_amount: updateData.total_amount || 0,
        include_tax: updateData.include_tax !== undefined ? Boolean(updateData.include_tax) : order.include_tax,
        attachments: serializeAttachments(updateData.attachments),
        shipping_cost: updateData.shipping_cost !== undefined ? Number(updateData.shipping_cost) : order.shipping_cost,
        shipping_cost_mode: updateData.shipping_cost_mode !== undefined ? shipModeUpdate : (order.shipping_cost_mode || "per_shipment"),
        certifications_charge: updateData.certifications_charge !== undefined ? Number(updateData.certifications_charge) : order.certifications_charge,
        certifications_charge_mode: updateData.certifications_charge_mode !== undefined ? certModeUpdate : (order.certifications_charge_mode || "overall"),
        certifications_title: updateData.certifications_title !== undefined ? (updateData.certifications_title || null) : order.certifications_title,
        discount: updateData.discount !== undefined ? Number(updateData.discount) : order.discount,
        discount_type: updateData.discount_type !== undefined
          ? (updateData.discount_type === "percent" ? "percent" : "amount")
          : order.discount_type,
        discount_value: updateData.discount_value !== undefined ? Number(updateData.discount_value) : order.discount_value,
        use_material_formula_pricing:
          updateData.use_material_formula_pricing !== undefined
            ? updateData.use_material_formula_pricing === true ||
              updateData.use_material_formula_pricing === "true"
            : order.use_material_formula_pricing,
      });

      // Handle relation update if customer changed
      if (updateData.customer_id) {
        order.customer = { id: Number(updateData.customer_id) } as any;
      }

      const newStatus = updateData.status;
      const normStatus = (s: string | null | undefined) =>
        String(s || "").toLowerCase().replace(/[\s_]+/g, "");
      const isInProgressStatus = (s: string | null | undefined) => {
        const statusKey = normStatus(s);
        return statusKey === "inprogress" || statusKey === "active" || statusKey === "processing";
      };
      const isCompletedLikeStatus = (s: string | null | undefined) => {
        const statusKey = normStatus(s);
        return statusKey === "completed" || statusKey === "deliver" || statusKey === "delivered";
      };
      const isCancelledStatus = (s: string | null | undefined) =>
        normStatus(s) === "cancelled" || normStatus(s) === "canceled";
      const isPendingStatus = (s: string | null | undefined) => {
        const statusKey = normStatus(s);
        return statusKey === "pending" || statusKey === "new";
      };

      if (isInProgressStatus(previousStatus) && isPendingStatus(newStatus)) {
        const userRole = (req as any).userRole;
        if (userRole !== "admin" && userRole !== "supervisor") {
          throw Object.assign(new Error("Only Admin or Supervisor can revert an In Progress sales order back to Pending"), {
            status: 403,
          });
        }
      }

      if (isInProgressStatus(previousStatus) && isCancelledStatus(newStatus)) {
        throw Object.assign(new Error("An In Progress sales order cannot be changed to Cancelled"), {
          status: 400,
        });
      }
      if (isCompletedLikeStatus(previousStatus) && isCancelledStatus(newStatus)) {
        throw Object.assign(new Error("A Completed sales order cannot be changed to Cancelled"), {
          status: 400,
        });
      }
      if (isCancelledStatus(previousStatus) && (isCompletedLikeStatus(newStatus) || isInProgressStatus(newStatus))) {
        throw Object.assign(new Error("A Cancelled sales order cannot be changed to In Progress or Completed"), {
          status: 400,
        });
      }

      if (!isCompletedLikeStatus(previousStatus) && isCompletedLikeStatus(newStatus)) {
        const effectiveIsBlankSo = updateData.is_blank_so !== undefined ? Boolean(updateData.is_blank_so) : Boolean(order.is_blank_so);
        if (effectiveIsBlankSo) {
          const allReleased = await SalesOrderStatusSyncService.areAllBlankSoJobsReleased(order.id);
          if (!allReleased) {
            throw Object.assign(
              new Error(
                "Cannot mark Blank SO as Completed until all jobs are completed and released into the warehouse stock pool."
              ),
              { status: 400 }
            );
          }
        } else {
          const allDone = await SalesOrderStatusSyncService.areAllJobsComplete(order.id);
          if (!allDone) {
            throw Object.assign(
              new Error(
                "Cannot mark sales order as Completed until all required jobs are created and completed."
              ),
              { status: 400 }
            );
          }
          const { isSalesOrderFullyShipped } = await import("../services/salesOrderShipmentService");
          const fullyShipped = await isSalesOrderFullyShipped(manager, order);
          if (!fullyShipped) {
            throw Object.assign(
              new Error(
                "Cannot mark sales order as Completed until every line has been dispatched (shipping status Fully Shipped). Use Create dispatch note for remaining quantities."
              ),
              { status: 400, code: "DISPATCH_INCOMPLETE" }
            );
          }
        }
      }

      historyDiffs.push(...diffSalesOrderHeaderFields(headerBefore, order));

      await soRepo.save(order);

      // Trigger feedback email only when sales order status becomes completed-like (non-blank customer SO only)
      if (!isCompletedLikeStatus(previousStatus) && isCompletedLikeStatus(newStatus)) {
        const isBlank = updateData.is_blank_so !== undefined ? Boolean(updateData.is_blank_so) : Boolean(order.is_blank_so);
        if (!isBlank) {
          dispatchSalesOrderFeedbackEmail(order.id, req).catch(err => console.error("Auto email error:", err));
        }
      }

      // In-app broadcast runs AFTER this transaction commits (see post-commit block).

      // Replace Items logic
      if (updateData.items && Array.isArray(updateData.items)) {
        const itemRepo = manager.getRepository(SalesOrderItem);
        const jobRepo = manager.getRepository(SalesOrderItemJob);
        const existingItems = await itemRepo.find({
          where: { salesOrder: { id: order.id } },
        });

        const incomingItems = updateData.items;
        const itemsToSave: SalesOrderItem[] = [];
        const retainedIds = new Set<number>();
        const existingIds = existingItems.map((ex) => Number(ex.id));
        const lockedItemIds = await getSalesOrderItemIdsWithJobs(existingIds, manager);
        const completedJobItemIds = await getSalesOrderItemIdsWithCompletedJobs(existingIds, manager);

        const effectiveIsBlankSo = updateData.is_blank_so !== undefined ? Boolean(updateData.is_blank_so) : Boolean(order.is_blank_so);
        if (effectiveIsBlankSo) {
          const itemCatRepo = manager.getRepository(Item);
          for (const item of incomingItems) {
            let catItemId = item.itemId ? Number(item.itemId) : null;
            let matchedItem: Item | null = null;
            if (catItemId) {
              matchedItem = await itemCatRepo.findOne({ where: { id: catItemId } });
            } else if (item.itemTitle) {
              matchedItem = await itemCatRepo.findOne({
                where: [
                  { itemName: item.itemTitle },
                  { itemId: item.itemTitle },
                  { itemSubtitle: item.itemTitle },
                ],
              });
            }
            if (!matchedItem || !isAssembliesComponent(matchedItem.inventory_category)) {
              throw Object.assign(
                new Error(
                  `Only Assembly Components can be added to a Blank Sales Order. "${item.itemTitle || item.itemId || "Item"}" is not an Assembly Component.`
                ),
                { status: 400 }
              );
            }
          }
        }

        for (const item of incomingItems) {
          const incomingId = item.id != null && item.id !== "" ? Number(item.id) : null;
          const existing =
            incomingId &&
            Number.isFinite(incomingId) &&
            incomingId > 0 &&
            !retainedIds.has(incomingId)
              ? existingItems.find((ex) => Number(ex.id) === incomingId)
              : undefined;

          if (existing) {
              const previousFulfillmentMode = existing.fulfillment_mode;
              const newFulfillmentMode = item.fulfillmentMode;

              const lockCheck = qtyOrPriceChanged(existing, item);
              if (
                lockedItemIds.has(Number(existing.id)) &&
                (lockCheck.qty || lockCheck.price || lockCheck.markup)
              ) {
                const parts: string[] = [];
                if (lockCheck.qty) parts.push("quantity");
                if (lockCheck.price) parts.push("price");
                if (lockCheck.markup) parts.push("markup");
                throw Object.assign(
                  new Error(
                    `Cannot change ${parts.join("/")} on "${existing.itemTitle || "Item"}": a job has already been created for this line.`
                  ),
                  { status: 422, code: "SO_ITEM_JOB_LOCKED" }
                );
              }

              historyDiffs.push(...diffSalesOrderItemFields(existing, item));

              existing.itemTitle = resolveSalesOrderItemTitle(item, existing.itemTitle);
              existing.itemSubtitle = item.itemSubtitle ?? item.item_subtitle ?? existing.itemSubtitle ?? "";
              if (item.notes !== undefined || item.item_notes !== undefined) {
                existing.notes = item.notes ?? item.item_notes ?? null;
              }
              if (!lockedItemIds.has(Number(existing.id))) {
                existing.price = parseFloat(item.price);
                existing.quantity = parseInt(item.quantity) || 1;
                if (item.markup_pct !== undefined || item.markupPct !== undefined) {
                  const incomingMarkup = item.markup_pct !== undefined ? item.markup_pct : item.markupPct;
                  existing.markup_pct = incomingMarkup != null && incomingMarkup !== "" ? Number(incomingMarkup) : null;
                }
              }
              existing.total =
                parseFloat(item.total) || Number(existing.price) * Number(existing.quantity);
              existing.itemId = item.itemId ? Number(item.itemId) : null;
              if (item.quotation_item_id !== undefined) {
                existing.quotation_item_id = item.quotation_item_id != null ? Number(item.quotation_item_id) : null;
              }
              {
                const flags = resolveSubcontractPersistence({
                  is_subcontracted:
                    item.is_subcontracted !== undefined
                      ? item.is_subcontracted === true
                      : existing.is_subcontracted === true,
                  pricing_mode:
                    item.pricing_mode !== undefined || item.pricingMode !== undefined
                      ? item.pricing_mode ?? item.pricingMode
                      : existing.pricing_mode,
                });
                existing.is_subcontracted = flags.is_subcontracted;
                existing.pricing_mode = flags.pricing_mode;
              }
              existing.vendor_id = item.vendor_id ? Number(item.vendor_id) : existing.vendor_id;
              existing.free_issue = item.free_issue !== undefined ? Boolean(item.free_issue) : existing.free_issue;
              existing.free_issue_eta = item.free_issue_eta !== undefined ? item.free_issue_eta : existing.free_issue_eta;
              existing.received_qty = item.received_qty !== undefined ? Number(item.received_qty) : existing.received_qty;
              existing.grn_number = item.grn_number !== undefined ? item.grn_number : existing.grn_number;
              const prevReserveQty = Number(existing.reserve_qty || 0);
              const prevSubcon = !!existing.is_subcontracted;
              const prevPricingMode = existing.pricing_mode;
              const prevFulfillment = existing.fulfillment_mode;
              existing.fulfillment_mode = newFulfillmentMode !== undefined ? newFulfillmentMode : existing.fulfillment_mode;
              if (item.reserve_qty !== undefined) existing.reserve_qty = Number(item.reserve_qty);
              const warehouseNormalized = normalizeSalesOrderLineWarehouseFields(existing);
              if (warehouseNormalized) {
                subconJobAudit("so_line_normalize_warehouse", {
                  salesOrderId: order.id,
                  salesOrderItemId: existing.id,
                  reserve_qty: existing.reserve_qty,
                  fulfillment_mode: existing.fulfillment_mode,
                  quantity: existing.quantity,
                });
              }
              if (item.free_issue_components !== undefined) existing.free_issue_components = item.free_issue_components ?? null;
              if (
                prevReserveQty !== Number(existing.reserve_qty || 0) ||
                prevFulfillment !== existing.fulfillment_mode ||
                prevSubcon !== existing.is_subcontracted ||
                prevPricingMode !== existing.pricing_mode ||
                warehouseNormalized
              ) {
                subconJobAudit("so_line_save_fields", {
                  salesOrderId: order.id,
                  salesOrderItemId: existing.id,
                  is_subcontracted: existing.is_subcontracted,
                  pricing_mode: existing.pricing_mode,
                  fulfillment_mode: existing.fulfillment_mode,
                  reserve_qty: existing.reserve_qty,
                  quantity: existing.quantity,
                  production_due_date: existing.production_due_date,
                  delivery_due_date: existing.delivery_due_date,
                  fulfillment_mode_in_payload: newFulfillmentMode,
                });
              }
              if (item.subcontract_document !== undefined || item.subcontractDocument !== undefined) {
                existing.subcontract_document = item.subcontract_document ?? item.subcontractDocument ?? null;
              }
              if (item.documents !== undefined) {
                existing.documents = parseLineDocuments(item.documents);
              }
              if (item.price_tiers !== undefined || item.priceTiers !== undefined) {
                existing.price_tiers = null;
              }
              if (item.lead_time !== undefined || item.leadTime !== undefined) {
                existing.lead_time = item.lead_time || item.leadTime || null;
              }
              if (!completedJobItemIds.has(Number(existing.id))) {
                const incomingTimeline = normalizeItemTimeline(item);
                if (Object.values(incomingTimeline).some((v) => v !== undefined)) {
                  const mergedTimeline = {
                    ordered_date: incomingTimeline.ordered_date !== undefined ? incomingTimeline.ordered_date : existing.ordered_date,
                    production_due_date: incomingTimeline.production_due_date !== undefined ? incomingTimeline.production_due_date : existing.production_due_date,
                    ship_by_date: incomingTimeline.ship_by_date !== undefined ? incomingTimeline.ship_by_date : existing.ship_by_date,
                    delivery_due_date: incomingTimeline.delivery_due_date !== undefined ? incomingTimeline.delivery_due_date : existing.delivery_due_date,
                    estimated_low_priority_date: incomingTimeline.estimated_low_priority_date !== undefined ? incomingTimeline.estimated_low_priority_date : existing.estimated_low_priority_date,
                    estimated_moderate_priority_date: incomingTimeline.estimated_moderate_priority_date !== undefined ? incomingTimeline.estimated_moderate_priority_date : existing.estimated_moderate_priority_date,
                  };
                  const timelineErrors = validateTimelineDates(mergedTimeline);
                  if (timelineErrors.length > 0) {
                    throw Object.assign(new Error(timelineErrors[0]), { status: 400 });
                  }
                  applyTimelineToItem(existing, incomingTimeline);
                }
              }

              // If transitioning to STOCK_RESERVED, deduct/reserve stock in inventory and generate Completed Job
              const lineSubcontractedOnUpdate = isLineSubcontracted({
                is_subcontracted: existing.is_subcontracted,
                pricing_mode: existing.pricing_mode,
              });
              if (
                !lineSubcontractedOnUpdate &&
                previousFulfillmentMode !== "STOCK_RESERVED" &&
                newFulfillmentMode === "STOCK_RESERVED" &&
                existing.itemId
              ) {
                let inventory = await manager.getRepository(ItemInventory).findOne({
                  where: { itemId: existing.itemId, locationId: IsNull() },
                  lock: { mode: "pessimistic_write" }
                });
                if (!inventory) {
                  inventory = manager.getRepository(ItemInventory).create({
                    itemId: existing.itemId,
                    locationId: null,
                    quantityOnHand: 0,
                    quantityAvailable: 0,
                    quantityReserved: 0,
                    quantityIncoming: 0,
                    quantityDemand: 0,
                    lastTransactionDate: new Date()
                  } as any) as unknown as ItemInventory;
                }
                const qty = existing.quantity;
                const availBefore = (Number(inventory.quantityOnHand || 0)) + qty;
                inventory.quantityAvailable = (Number(inventory.quantityAvailable) || 0) - qty;
                inventory.quantityReserved = (Number(inventory.quantityReserved) || 0) + qty;
                inventory.lastTransactionDate = new Date();
                await manager.save(inventory);

                const noteText = buildReservedJobNote({
                  priorAvailable: availBefore,
                  reservedQty: qty,
                });

                const existingJob = await jobRepo.findOne({
                  where: { item: { id: existing.id } as any }
                });
                if (!existingJob) {
                  subconJobAudit("so_auto_job_stock_reserved", {
                    salesOrderId: order.id,
                    salesOrderItemId: existing.id,
                    branch: "stock_reserved_complete",
                    trigger: "updateSalesOrder.STOCK_RESERVED_transition",
                    is_subcontracted: existing.is_subcontracted,
                    pricing_mode: existing.pricing_mode,
                    fulfillment_mode: existing.fulfillment_mode,
                  });
                  const completedJob = jobRepo.create({
                    item: { id: existing.id } as any,
                    status: "Completed",
                    priority: "Medium",
                    due_date: existing.production_due_date || new Date().toISOString().split("T")[0],
                    ordered_qty: 0,
                    produced_qty: 0,
                    shipped_qty: 0,
                    job_notes: noteText,
                    job_type: "Production",
                    is_fully_subcontracted: false,
                    sourceType: "reserved",
                    subcontractMaterialProvided: null,
                    freeIssueExpectedDate: null,
                    freeIssueReceivedDate: null,
                  });
                  await jobRepo.save(completedJob);
                  subconJobAudit("so_auto_job_exit", {
                    salesOrderId: order.id,
                    salesOrderItemId: existing.id,
                    jobId: completedJob.id,
                    status: completedJob.status,
                    sourceType: completedJob.sourceType,
                    branch: "stock_reserved_complete",
                  });
                } else {
                  subconJobAudit("so_auto_job_stock_reserved", {
                    salesOrderId: order.id,
                    salesOrderItemId: existing.id,
                    branch: "stock_reserved_complete",
                    trigger: "updateSalesOrder.STOCK_RESERVED_transition_existing_job",
                    existingJobId: existingJob.id,
                    is_subcontracted: existing.is_subcontracted,
                  });
                  existingJob.status = "Completed";
                  existingJob.ordered_qty = 0;
                  existingJob.job_notes = noteText;
                  existingJob.sourceType = "reserved";
                  await jobRepo.save(existingJob);
                }
              }

              itemsToSave.push(existing);
              retainedIds.add(existing.id);
          } else {
            const timeline = normalizeItemTimeline(item);
            const timelineErrors = validateTimelineDates(timeline);
            if (timelineErrors.length > 0) {
              throw Object.assign(new Error(timelineErrors[0]), { status: 400 });
            }
            const flags = resolveSubcontractPersistence({
              is_subcontracted: item.is_subcontracted === true,
              pricing_mode: item.pricing_mode ?? item.pricingMode,
            });
            const newItem = itemRepo.create({
              salesOrder: order,
              itemTitle: resolveSalesOrderItemTitle(item),
              itemSubtitle: item.itemSubtitle ?? item.item_subtitle ?? "",
              notes: item.notes || item.item_notes || null,
              price: parseFloat(item.price),
              quantity: parseInt(item.quantity) || 1,
              total: parseFloat(item.total),
              markup_pct: item.markup_pct != null ? Number(item.markup_pct) : null,
              itemId: item.itemId ? Number(item.itemId) : null,
              quotation_item_id: item.quotation_item_id != null ? Number(item.quotation_item_id) : null,
              ordered_date: timeline.ordered_date ?? null,
              production_due_date: timeline.production_due_date ?? null,
              ship_by_date: timeline.ship_by_date ?? null,
              delivery_due_date: timeline.delivery_due_date ?? null,
              estimated_low_priority_date: timeline.estimated_low_priority_date ?? null,
              estimated_moderate_priority_date: timeline.estimated_moderate_priority_date ?? null,
              is_subcontracted: flags.is_subcontracted,
              vendor_id: item.vendor_id ? Number(item.vendor_id) : null,
              free_issue: Boolean(item.free_issue),
              free_issue_eta: item.free_issue_eta ?? null,
              received_qty: item.received_qty ? Number(item.received_qty) : 0,
              grn_number: item.grn_number ?? null,
              fulfillment_mode: item.fulfillmentMode || item.fulfillment_mode || null,
              reserve_qty: item.reserve_qty !== undefined ? Number(item.reserve_qty) : 0,
              free_issue_components: item.free_issue_components ?? null,
              subcontract_document: item.subcontract_document ?? item.subcontractDocument ?? null,
              documents: parseLineDocuments(item.documents),
              price_tiers: null,
              pricing_mode: flags.pricing_mode,
              lead_time: item.lead_time || item.leadTime || null,
            });

            normalizeSalesOrderLineWarehouseFields(newItem);
            await itemRepo.save(newItem);
            newlyAddedItemIds.push(newItem.id);
            historyDiffs.push(salesOrderItemAddDiff(newItem));

            // Linked quotation: new lines that did not come from the quote get an audit note.
            if (
              order.quotation_id &&
              (newItem.quotation_item_id == null || !Number(newItem.quotation_item_id))
            ) {
              const noteLine = `Added "${newItem.itemTitle || "Item"}" directly on the Sales Order (not part of the linked quotation).`;
              const existingNotes = String(order.customer_notes || "").trim();
              if (!existingNotes.includes(noteLine)) {
                order.customer_notes = existingNotes
                  ? `${existingNotes}\n${noteLine}`
                  : noteLine;
                await manager.getRepository(SalesOrder).save(order);
              }
              try {
                const commentRepo = manager.getRepository(SalesOrderComment);
                await commentRepo.save(
                  commentRepo.create({
                    salesOrder: order,
                    comment: noteLine,
                    created_by: actorName || "System",
                  })
                );
              } catch {
                /* comments optional */
              }
            }

            const newLineSubcontracted = isLineSubcontracted({
              is_subcontracted: newItem.is_subcontracted,
              pricing_mode: newItem.pricing_mode,
            });
            if (newItem.fulfillment_mode === "STOCK_RESERVED" && newItem.itemId && !newLineSubcontracted) {
              let inventory = await manager.getRepository(ItemInventory).findOne({
                where: { itemId: newItem.itemId, locationId: IsNull() },
                lock: { mode: "pessimistic_write" }
              });
              if (!inventory) {
                inventory = manager.getRepository(ItemInventory).create({
                  itemId: newItem.itemId,
                  locationId: null,
                  quantityOnHand: 0,
                  quantityAvailable: 0,
                  quantityReserved: 0,
                  quantityIncoming: 0,
                  quantityDemand: 0,
                  lastTransactionDate: new Date()
                } as any) as unknown as ItemInventory;
              }
              const qty = newItem.quantity;
              const availBefore = (Number(inventory.quantityOnHand || 0)) + qty;
              inventory.quantityAvailable = (Number(inventory.quantityAvailable) || 0) - qty;
              inventory.quantityReserved = (Number(inventory.quantityReserved) || 0) + qty;
              inventory.lastTransactionDate = new Date();
              await manager.save(inventory);

              const noteText = buildReservedJobNote({
                priorAvailable: availBefore,
                reservedQty: qty,
              });
              subconJobAudit("so_auto_job_stock_reserved", {
                salesOrderId: order.id,
                salesOrderItemId: newItem.id,
                branch: "stock_reserved_complete",
                trigger: "updateSalesOrder.new_line_STOCK_RESERVED",
                is_subcontracted: newItem.is_subcontracted,
                pricing_mode: newItem.pricing_mode,
              });
              const completedJob = jobRepo.create({
                item: { id: newItem.id } as any,
                status: "Completed",
                priority: "Medium",
                due_date: newItem.production_due_date || new Date().toISOString().split("T")[0],
                ordered_qty: 0,
                produced_qty: newItem.quantity,
                shipped_qty: 0,
                job_notes: noteText,
                job_type: "Production",
                is_fully_subcontracted: false,
                sourceType: "reserved",
                subcontractMaterialProvided: null,
                freeIssueExpectedDate: null,
                freeIssueReceivedDate: null,
              });
              await jobRepo.save(completedJob);
              subconJobAudit("so_auto_job_exit", {
                salesOrderId: order.id,
                salesOrderItemId: newItem.id,
                jobId: completedJob.id,
                status: completedJob.status,
                sourceType: completedJob.sourceType,
                branch: "stock_reserved_complete",
              });
            }

            itemsToSave.push(newItem);
          }
        }

        const itemsToRemove = existingItems.filter((ex) => !retainedIds.has(ex.id));
        if (itemsToRemove.length) {
          const quoteLinked = itemsToRemove.filter((ex) => ex.quotation_item_id != null);
          if (quoteLinked.length > 0) {
            const titles = quoteLinked
              .map((ex) => `"${ex.itemTitle || "Item"}"`)
              .slice(0, 3)
              .join(", ");
            throw Object.assign(
              new Error(
                `${titles}${quoteLinked.length > 3 ? "…" : ""} ${quoteLinked.length === 1 ? "is" : "are"
                } connected to a quotation. Unlink that quotation from this sales order to remove ${quoteLinked.length === 1 ? "it" : "them"
                }.`
              ),
              { status: 400, code: "QUOTATION_LINKED_ITEM" }
            );
          }

          const itemIds = itemsToRemove.map((ex) => ex.id);
          const blockingJobs = await jobRepo.count({
            where: { item: { id: In(itemIds) } as any },
          });
          if (blockingJobs > 0) {
            const lockedLines = itemsToRemove.filter((ex) => lockedItemIds.has(Number(ex.id)));
            const sampleTitle =
              lockedLines[0]?.itemTitle?.trim() || itemsToRemove[0]?.itemTitle?.trim() || "Item";
            throw Object.assign(
              new Error(
                blockingJobs === 1
                  ? `"${sampleTitle}" cannot be removed because a job has already been created for this line.`
                  : `${blockingJobs} line(s) cannot be removed because jobs exist on those lines.`
              ),
              { status: 422, code: "SO_ITEM_JOB_LOCKED" }
            );
          }
          // Release reserved stock for removed line items
          for (const remItem of itemsToRemove) {
            if (remItem.itemId && (remItem.reserve_qty || 0) > 0) {
              const inv = await manager.getRepository(ItemInventory).findOne({
                where: { itemId: remItem.itemId, locationId: IsNull() },
                lock: { mode: "pessimistic_write" }
              });
              if (inv) {
                const resQty = Number(remItem.reserve_qty || 0);
                inv.quantityReserved = Math.max(0, (Number(inv.quantityReserved) || 0) - resQty);
                inv.quantityAvailable = (Number(inv.quantityOnHand) || 0) - inv.quantityReserved;
                inv.lastTransactionDate = new Date();
                await manager.save(inv);
              }
            }
          }
          await itemRepo.remove(itemsToRemove);
          for (const rem of itemsToRemove) {
            historyDiffs.push(salesOrderItemRemoveDiff(rem));
          }
        }
        if (itemsToSave.length) {
          await itemRepo.save(itemsToSave);

          // Trigger subcontracting state synchronization
          for (const savedItem of itemsToSave) {
            await SubcontractSyncService.syncFromSalesOrderItem(
              savedItem.id,
              savedItem.is_subcontracted,
              savedItem.vendor_id
            );
          }
        }

        // Refresh order.items for ship gate + response
        order.items = await itemRepo.find({ where: { salesOrder: { id: order.id } } });
      }

      const { syncSalesOrderStatusFromShipping } = await import("../services/salesOrderShipmentService");
      const shippingHistoryDiffs = await syncSalesOrderStatusFromShipping(manager, order, {
        updatedBy: actorName || order.sales_person || null,
        updatedByUserId: userId,
        deferHistoryLog: true,
      });
      if (shippingHistoryDiffs?.length) {
        historyDiffs.push(...shippingHistoryDiffs);
      }

      try {
        const { syncSalesOrderPaymentStatus } = await import("../services/salesOrderPaymentStatus.service");
        order.payment_status = await syncSalesOrderPaymentStatus(order.id);
      } catch {
        /* ignore */
      }

      if (historyDiffs.length) {
        await logSalesOrderItemEditHistory(
          {
            salesOrderId: order.id,
            diffs: historyDiffs,
            updatedBy: actorName || order.sales_person || null,
            updatedByUserId: userId,
          },
          manager
        );
      }

      let shipmentDespatchNoteId: number | null = null;
      if ((order as any).__pendingShipCheck) {
        delete (order as any).__pendingShipCheck;
        throw Object.assign(
          new Error(
            "To ship this order, use Create dispatch note on the sales order, enter an invoice number, and confirm quantities. Shipped status updates automatically when the dispatch note is saved."
          ),
          { status: 400, code: "USE_DISPATCH_FLOW" }
        );
      }

      const newlyAddedItemIdsFinal: number[] = (order as any).__newlyAddedItemIds || [];
      delete (order as any).__newlyAddedItemIds;

      // Issue 126: In Progress only while the order has a live job (jobs made in this save count).
      if (isInProgressSoStatus(order.status) && !(await salesOrderHasLiveJob(order.id, manager))) {
        await manager.getRepository(SalesOrder).update({ id: order.id }, { status: "pending" } as any);
        console.log(`[SalesOrderInProgressRule] SO ${order.id}: In Progress without a job → Pending`);
      }

      const saved = await soRepo.findOne({
        where: { id: order.id },
        relations: ["items"],
      });
      return { salesOrder: saved, newlyAddedItemIds: newlyAddedItemIdsFinal, shipmentDespatchNoteId };
    });
    // Auto job creation disabled; jobs are created via explicit user actions.

    const result = txResult.salesOrder;
    const newlyAddedItemIds = txResult.newlyAddedItemIds || [];
    const shipmentDespatchNoteId = (txResult as any).shipmentDespatchNoteId as number | null;

    if (shipmentDespatchNoteId) {
      void (async () => {
        try {
          const { ensureInvoiceAndXeroForDespatchNote } = await import("../services/invoice.service");
          await ensureInvoiceAndXeroForDespatchNote(shipmentDespatchNoteId);
        } catch (e: any) {
          console.warn("[SalesOrder] Post-ship invoice/Xero failed:", e?.message || e);
        }
      })();
    }

    if (result?.id) {
      const prevKey = String((updateData as any).__previousStatus || "").toLowerCase().replace(/\s+/g, "_");
      const nextKey = String(result.status || "").toLowerCase().replace(/\s+/g, "_");
      const becameCompleted =
        prevKey !== "completed" &&
        prevKey !== "deliver" &&
        prevKey !== "delivered" &&
        (nextKey === "completed" || nextKey === "deliver" || nextKey === "delivered");
      const becameCancelled =
        prevKey !== "cancelled" &&
        prevKey !== "canceled" &&
        (nextKey === "cancelled" || nextKey === "canceled");

      let action: SalesOrderAction = "updated";
      if (becameCancelled) action = "cancelled";
      else if (becameCompleted) action = "completed";

      await logRecordHistory({
        recordType: "sales-order",
        recordId: result.id,
        action,
        userId,
        fallbackName: actorName || updateData?.sales_person,
      });

      try {
        await broadcastSalesOrderNotification(result, action, userId);
      } catch (e) {
        console.error(
          "[SalesOrder] update in-app broadcast failed (SO update committed):",
          e
        );
      }
      scheduleAccountingSalesOrderPush(result.id, userId);
    }

    const soStatus = String(result?.status || "").toLowerCase().replace(/[\s-]+/g, "_");
    const inProduction =
      soStatus === "in_progress" ||
      soStatus === "pending" ||
      soStatus === "draft" ||
      soStatus === "completed";
    const workflow = {
      newlyAddedItemIds,
      needsInventoryCheck: newlyAddedItemIds.length > 0,
      needsJobCreation: newlyAddedItemIds.length > 0 && inProduction && soStatus !== "draft",
    };

    // Enrich items with job lock flags so the client keeps qty/price locks after save.
    if (result?.items?.length) {
      const ids = result.items.map((it: any) => Number(it.id)).filter((n: number) => Number.isFinite(n));
      const jobCountByItemId = await countJobsBySalesOrderItemIds(ids);
      result.items = result.items.map((item: any) => {
        const jobCount = jobCountByItemId.get(Number(item.id)) || 0;
        return { ...item, hasJobs: jobCount > 0, jobCount };
      });
    }

    const tagNotices = result?.id
      ? await afterSalesOrderSave({
          id: result.id,
          label: `Sales Order ${result.sales_order_number || result.id}`,
          userId,
          userRole: (req as any).userRole,
          check: tagCheck,
        })
      : [];

    res.json({
      ok: true,
      message: "Sales Order updated",
      salesOrder: result,
      workflow,
      tagNotices,
    });

  } catch (err: any) {
    console.error("Update error:", err);
    if (err.message === "Order not found") {
      return res.status(404).json({ ok: false, message: "Order not found" });
    }
    if (Number(err.status) === 422 || err.code === "SO_ITEM_JOB_LOCKED") {
      return res.status(422).json({ ok: false, message: err.message, code: err.code || "SO_ITEM_JOB_LOCKED" });
    }
    if (Number(err.status) === 400 || err.message?.includes("associated job")) {
      return res.status(400).json({ ok: false, message: err.message });
    }
    res.status(500).json({ ok: false, message: "Update failed: " + err.message });
  }
};

/** Update only sales_order_number — allowed for any status (including Completed). */
export const patchSalesOrderNumber = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ ok: false, message: "Invalid sales order id" });
    }
    const nextNo = String(req.body?.sales_order_number ?? "").trim();
    if (!nextNo) {
      return res.status(400).json({ ok: false, message: "Sales order number is required." });
    }

    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id } });
    if (!order) {
      return res.status(404).json({ ok: false, message: "Order not found" });
    }

    const statusKey = String(order.status || "")
      .toLowerCase()
      .replace(/[\s_]+/g, "");
    const completedLike =
      statusKey === "completed" || statusKey === "deliver" || statusKey === "delivered";

    if (!completedLike) {
      try {
        await assertSalesOrderEditableByContractReview(id);
      } catch (crLockErr: any) {
        return res.status(crLockErr?.status || 422).json({
          ok: false,
          message: crLockErr?.message || "Contract Review is not approved yet.",
        });
      }
    }

    if (nextNo === order.sales_order_number) {
      return res.json({ ok: true, salesOrder: order });
    }

    const clash = await soRepo.findOne({ where: { sales_order_number: nextNo } });
    if (clash && clash.id !== order.id) {
      return res.status(409).json({
        ok: false,
        message: `Sales order number "${nextNo}" is already in use.`,
      });
    }

    order.sales_order_number = nextNo;
    await soRepo.save(order);

    return res.json({ ok: true, salesOrder: order });
  } catch (err: any) {
    console.error("patchSalesOrderNumber error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to update sales order number" });
  }
};

export const deleteSalesOrder = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    await AppDataSource.manager.transaction(async (manager) => {
      const repo = manager.getRepository(SalesOrder);
      const order = await repo.findOne({
        where: { id },
        relations: ["items"]
      });
      if (!order) throw new Error("Not found");

      const jobCount = await manager
        .getRepository(SalesOrderItemJob)
        .createQueryBuilder("job")
        .innerJoin("job.item", "item")
        .where("item.sales_order_id = :soId", { soId: id })
        .getCount();

      if (jobCount > 0) {
        const err: any = new Error(
          jobCount === 1
            ? "This sales order cannot be deleted because a job has already been created for it."
            : `This sales order cannot be deleted because ${jobCount} jobs have already been created for it.`
        );
        err.status = 400;
        throw err;
      }

      const quotationCount = await manager.getRepository(Quotation).count({
        where: { sales_order_id: id },
      });
      if (quotationCount > 0) {
        const err: any = new Error(
          quotationCount === 1
            ? "This sales order cannot be deleted because it is linked to a quotation. Unlink the quotation first."
            : `This sales order cannot be deleted because it is linked to ${quotationCount} quotations. Unlink them first.`
        );
        err.status = 400;
        throw err;
      }

      const purchaseOrderCount = await manager.getRepository(PurchaseOrder).count({
        where: { salesOrderId: id },
      });
      if (purchaseOrderCount > 0) {
        const err: any = new Error(
          purchaseOrderCount === 1
            ? "This sales order cannot be deleted because it is linked to a purchase order."
            : `This sales order cannot be deleted because it is linked to ${purchaseOrderCount} purchase orders.`
        );
        err.status = 400;
        throw err;
      }

      let qualityInspectionCount = 0;
      try {
        const { QualityInspection } = require("../entity/QualityInspection");
        qualityInspectionCount = await manager.getRepository(QualityInspection).count({
          where: { relatedSalesOrderId: id },
        });
      } catch {
        qualityInspectionCount = 0;
      }
      if (qualityInspectionCount > 0) {
        const err: any = new Error(
          qualityInspectionCount === 1
            ? "This sales order cannot be deleted because it is linked to a quality inspection."
            : `This sales order cannot be deleted because it is linked to ${qualityInspectionCount} quality inspections.`
        );
        err.status = 400;
        throw err;
      }

      // Release reserved stock for all items in the deleted Sales Order
      for (const item of order.items || []) {
        if (item.itemId && (item.reserve_qty || 0) > 0) {
          const inv = await manager.getRepository(ItemInventory).findOne({
            where: { itemId: item.itemId, locationId: IsNull() },
            lock: { mode: "pessimistic_write" }
          });
          if (inv) {
            const resQty = Number(item.reserve_qty || 0);
            inv.quantityReserved = Math.max(0, (Number(inv.quantityReserved) || 0) - resQty);
            inv.quantityAvailable = (Number(inv.quantityOnHand) || 0) - inv.quantityReserved;
            inv.lastTransactionDate = new Date();
            await manager.save(inv);
          }
        }
      }

      await repo.remove(order);

      const userId = (req as any).userId || null;
      try {
        await logRecordHistory({
          recordType: "sales-order",
          recordId: id,
          action: "deleted",
          userId,
          summary: `Deleted Sales Order ${order.sales_order_number || `#${order.id}`}`,
        });
        await broadcastDeletionNotification({
          entityName: "Sales Order",
          identifier: order.sales_order_number || `#${order.id}`,
          userId,
          meta: { salesOrderId: order.id },
        });
      } catch (e) {
        console.error("Sales Order deletion logging/notification failed", e);
      }
    });

    try {
      const { deleteRecordTasks } = await import("../services/workflow/workflowTaskEngine");
      await deleteRecordTasks("sales_order", Number(req.params.id));
    } catch (e) {
      console.warn("[Workflow] task cleanup after delete failed", e);
    }
    res.json({ ok: true, message: "Sales Order deleted" });
  } catch (err: any) {
    console.error(err);
    if (err.message === "Not found") {
      return res.status(404).json({ ok: false, message: "Not found" });
    }
    if (Number(err.status) === 400) {
      return res.status(400).json({ ok: false, message: err.message });
    }
    const raw = String(err?.message || err?.sqlMessage || "");
    if (/ER_ROW_IS_REFERENCED|foreign key|Cannot delete/i.test(raw)) {
      return res.status(400).json({
        ok: false,
        message:
          "This sales order cannot be deleted because it is linked to other records (quotation, purchase order, quality inspection, or job).",
      });
    }
    res.status(500).json({ ok: false, message: raw || "Delete failed" });
  }
};

export const linkPurchaseOrder = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const poId = Number(req.body.po_id);
    if (!poId) return res.status(400).json({ ok: false, message: "Missing po_id" });

    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id } });
    if (!order) return res.status(404).json({ ok: false, message: "Sales order not found" });

    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const po = await poRepo.findOne({ where: { id: poId } });
    if (!po) return res.status(404).json({ ok: false, message: "Purchase order not found" });

    po.salesOrderId = order.id;
    await poRepo.save(po);

    res.json({ ok: true, message: "PO linked successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Error linking PO" });
  }
};

export const reserveStock = async (req: Request, res: Response) => {
  try {
    const {
      salesOrderItemId,
      quantity,
      reserveQty,
      lotAllocations,
      keepSubcontractRemainder,
      vendorId,
    } = req.body;
    const itemId = Number(salesOrderItemId);
    // quantity = total ordered (N), reserveQty = units to pull from stock (K)
    const n = Math.max(0, Number(quantity));
    // Never allow reserve_qty > ordered qty (corrupt values skip warehouse UI and invent stock jobs).
    const k = Math.min(n, Math.max(0, Number(reserveQty ?? quantity))); // allow 0 for unreserving stock
    const wantKeepSubcontractRemainder =
      Boolean(keepSubcontractRemainder) && k > 0 && k < n;
    const keepVendorId = Number(vendorId);
    const hasKeepVendor = Number.isFinite(keepVendorId) && keepVendorId > 0;

    if (!itemId || isNaN(itemId) || isNaN(n) || isNaN(k)) {
      return res.status(400).json({ ok: false, message: "Valid salesOrderItemId and quantity are required" });
    }

    const itemRepo = AppDataSource.getRepository(SalesOrderItem);
    const soi = await itemRepo.findOne({
      where: { id: itemId },
      relations: ["salesOrder"]
    });

    if (!soi) {
      return res.status(404).json({ ok: false, message: "Sales order item not found" });
    }

    if (!soi.itemId) {
      return res.status(400).json({ ok: false, message: "Item is not linked to catalog" });
    }

    const priorReserved = Number(soi.reserve_qty || 0);
    const delta = k - priorReserved;
    const isFullReserve = k >= n;
    const soLineSubcontracted = isLineSubcontracted({
      is_subcontracted: soi.is_subcontracted,
      pricing_mode: soi.pricing_mode,
    });
    if (soLineSubcontracted && k === 0) {
      subconJobAudit("reserve_stock_subcon_skip_or_clear", {
        salesOrderItemId: soi.id,
        reserve_qty: k,
        quantity: n,
        note: "subcontract line kept; warehouse not reserved",
      });
    }

    await AppDataSource.transaction(async (manager) => {
      const itemRepo = manager.getRepository(SalesOrderItem);
      const lockedSoi = await itemRepo.findOne({
        where: { id: soi.id },
        lock: { mode: "pessimistic_write" },
      });
      if (!lockedSoi) {
        throw Object.assign(new Error("Sales order item not found"), { status: 404 });
      }

      const lockedWasSubcon = isLineSubcontracted({
        is_subcontracted: lockedSoi.is_subcontracted,
        pricing_mode: lockedSoi.pricing_mode,
      });
      // Full warehouse reserve on a subcontract line → convert off subcontract.
      // Partial reserve MUST keep subcontract remainder (K from stock, N−K still subcon).
      if (lockedWasSubcon && isFullReserve && !wantKeepSubcontractRemainder) {
        subconJobAudit("reserve_stock_convert_subcon_to_warehouse", {
          salesOrderItemId: lockedSoi.id,
          salesOrderId: Number(soi.salesOrder?.id ?? 0) || null,
          prior_is_subcontracted: lockedSoi.is_subcontracted,
          prior_pricing_mode: lockedSoi.pricing_mode,
          reserve_qty: k,
          quantity: n,
          branch: "full_reserve_convert",
        });
        lockedSoi.is_subcontracted = false;
        if (String(lockedSoi.pricing_mode || "").toLowerCase() === "subcon") {
          lockedSoi.pricing_mode = "manual";
        }
        lockedSoi.vendor_id = null as any;
      } else if ((lockedWasSubcon || wantKeepSubcontractRemainder) && k > 0 && !isFullReserve) {
        lockedSoi.is_subcontracted = true;
        lockedSoi.pricing_mode = "subcon";
        if (hasKeepVendor) {
          lockedSoi.vendor_id = keepVendorId as any;
        }
        subconJobAudit("reserve_stock_partial_keep_subcon", {
          salesOrderItemId: lockedSoi.id,
          salesOrderId: Number(soi.salesOrder?.id ?? 0) || null,
          reserve_qty: k,
          quantity: n,
          remainder: Math.max(0, n - k),
          vendor_id: lockedSoi.vendor_id ?? null,
          clientAskedKeep: wantKeepSubcontractRemainder,
          note: "partial warehouse reserve; remainder stays subcontracted",
        });
      }

      const lotRows = Array.isArray(lotAllocations)
        ? lotAllocations
            .map((row: any) => ({
              lotId: Number(row.lotId ?? row.finished_goods_lot_id),
              quantity: Number(row.quantity),
            }))
            .filter((row) => row.lotId > 0 && row.quantity > 0)
        : [];

      if (lotRows.length > 0) {
        const { reserveSalesOrderFromLots } = await import("../services/finishedGoodsLotService");
        const reservedFromLots = await reserveSalesOrderFromLots(
          manager,
          lockedSoi.id,
          Number(lockedSoi.itemId),
          lotRows
        );
        if (reservedFromLots !== k) {
          throw Object.assign(
            new Error(
              `Job lot reservations (${reservedFromLots}) must match reserve quantity (${k}).`
            ),
            { status: 400 }
          );
        }
      } else {
        let inventory = await manager.getRepository(ItemInventory).findOne({
          where: { itemId: Number(lockedSoi.itemId), locationId: IsNull() },
          lock: { mode: "pessimistic_write" },
        });

        if (!inventory) {
          inventory = manager.getRepository(ItemInventory).create({
            itemId: Number(lockedSoi.itemId),
            locationId: null,
            quantityOnHand: 0,
            quantityAvailable: 0,
            quantityReserved: 0,
            quantityIncoming: 0,
            quantityDemand: 0,
            lastTransactionDate: new Date(),
          } as any) as unknown as ItemInventory;
        }

        const availableNow = Number(inventory.quantityAvailable) || 0;
        if (delta > 0 && availableNow < delta) {
          throw Object.assign(
            new Error(
              `Insufficient available stock for additional reservation. Requested ${delta} more, available ${availableNow}.`
            ),
            { status: 400 }
          );
        }

        inventory.quantityAvailable = availableNow - delta;
        inventory.quantityReserved = Math.max(0, (Number(inventory.quantityReserved) || 0) + delta);
        inventory.lastTransactionDate = new Date();
        await manager.save(inventory);
      }

      // Update reservation on the SO item (and persist subcontract→warehouse conversion).
      lockedSoi.reserve_qty = k;
      lockedSoi.fulfillment_mode = isFullReserve ? "STOCK_RESERVED" : k > 0 ? "PARTIAL_STOCK" : null;
      await itemRepo.save(lockedSoi);
      // Keep outer reference in sync for job creation below.
      soi.is_subcontracted = lockedSoi.is_subcontracted;
      soi.pricing_mode = lockedSoi.pricing_mode;
      soi.vendor_id = lockedSoi.vendor_id;
      soi.reserve_qty = lockedSoi.reserve_qty;
      soi.fulfillment_mode = lockedSoi.fulfillment_mode;

      const SalesOrderItemJob = require("../entity/SalesOrderItemJob").SalesOrderItemJob;
      const jobRepo = manager.getRepository(SalesOrderItemJob);
      const remaining = Math.max(0, n - k);
      const invRow = await manager.getRepository(ItemInventory).findOne({
        where: { itemId: Number(soi.itemId), locationId: IsNull() },
      });
      const priorAvailable = Number(invRow?.quantityOnHand || 0) + k;

      const existingJob = await jobRepo.findOne({
        where: { item: { id: soi.id } as any },
      });

      if (isFullReserve) {
        const noteText = buildReservedJobNote({
          priorAvailable,
          reservedQty: k,
        });
        subconJobAudit("reserve_stock_entry", {
          salesOrderId: Number(soi.salesOrder?.id ?? req.params.id),
          salesOrderItemId: soi.id,
          is_subcontracted: soi.is_subcontracted,
          pricing_mode: soi.pricing_mode,
          fulfillment_mode: soi.fulfillment_mode,
          reserve_qty: k,
          quantity: n,
          branch: "stock_reserved_complete",
        });
        if (!existingJob) {
          const completedJob = jobRepo.create({
            item: { id: soi.id } as any,
            status: "Completed",
            priority: "Medium",
            due_date: soi.production_due_date || new Date().toISOString().split("T")[0],
            ordered_qty: 0,
            produced_qty: k,
            shipped_qty: 0,
            resourcesAllocated: true,
            job_notes: noteText,
            job_type: "Production",
            is_fully_subcontracted: false,
            sourceType: "reserved",
            subcontractMaterialProvided: null,
            freeIssueExpectedDate: null,
            freeIssueReceivedDate: null,
            inventory_reserved_at: new Date(),
          });
          await jobRepo.save(completedJob);
          subconJobAudit("reserve_stock_job_exit", {
            salesOrderItemId: soi.id,
            jobId: completedJob.id,
            status: completedJob.status,
            sourceType: completedJob.sourceType,
            branch: "stock_reserved_complete",
          });
        } else {
          existingJob.status = "Completed";
          existingJob.ordered_qty = 0;
          existingJob.produced_qty = k;
          existingJob.resourcesAllocated = true;
          existingJob.job_notes = noteText;
          existingJob.sourceType = "reserved";
          existingJob.inventory_reserved_at = existingJob.inventory_reserved_at || new Date();
          await jobRepo.save(existingJob);
          subconJobAudit("reserve_stock_job_exit", {
            salesOrderItemId: soi.id,
            jobId: existingJob.id,
            status: existingJob.status,
            sourceType: existingJob.sourceType,
            branch: "stock_reserved_complete",
          });
        }
      } else if (existingJob) {
        if (k === 0) {
          // Reset job back to standard manufacture if reservation removed completely
          existingJob.status = existingJob.status === "Completed" ? "Pending" : existingJob.status;
          existingJob.sourceType = existingJob.is_fully_subcontracted ? "subcontract_full" : "standard_manufacture";
          existingJob.ordered_qty = n;
          existingJob.produced_qty = 0;
          existingJob.inventory_reserved_at = null;
          await jobRepo.save(existingJob);
        } else {
          // Partial reserve: stamp produce/subcontract qty for remainder; keep subcontract if line still is.
          const keepSubcontract =
            !!existingJob.is_fully_subcontracted || !!soi.is_subcontracted;
          existingJob.sourceType = "reserved_partial";
          existingJob.ordered_qty = remaining;
          existingJob.is_fully_subcontracted = false;
          existingJob.inventory_reserved_at = existingJob.inventory_reserved_at || new Date();
          const partialNote = buildReservedPartialJobNote({
            reservedQty: k,
            produceQty: remaining,
            remainderMode: keepSubcontract ? "subcontract" : "produce",
          });
          existingJob.job_notes = existingJob.job_notes
            ? `${partialNote}\n\n${existingJob.job_notes}`
            : partialNote;
          await jobRepo.save(existingJob);
          subconJobAudit("reserve_stock_job_exit", {
            salesOrderItemId: soi.id,
            jobId: existingJob.id,
            status: existingJob.status,
            sourceType: existingJob.sourceType,
            branch: "partial_reserve_update",
            reserve_qty: k,
            remainder: remaining,
            keepSubcontract,
          });
        }
      } else if (k > 0 && remaining > 0) {
        // No job yet — fulfillment_mode PARTIAL_STOCK is saved; Create Jobs will schedule remainder.
        subconJobAudit("reserve_stock_partial_pending_job", {
          salesOrderItemId: soi.id,
          reserve_qty: k,
          quantity: n,
          remainder: remaining,
          is_subcontracted: !!soi.is_subcontracted,
          fulfillment_mode: soi.fulfillment_mode,
        });
      }
    });

    try {
      const soId = Number(soi.salesOrder?.id || (soi as any).sales_order_id);
      if (soId) await SalesOrderStatusSyncService.syncOnAllJobsComplete(soId);
    } catch (syncErr) {
      console.warn("[SalesOrderController] SO status sync after reserveStock skipped:", syncErr);
    }

    return res.json({ ok: true, message: k > 0 ? `Successfully reserved ${k} units from warehouse stock` : `Successfully unreserved stock` });
  } catch (err: any) {
    console.error("[SalesOrderController] Stock reservation error:", err);
    const status = Number(err?.status) === 400 ? 400 : 500;
    return res.status(status).json({ ok: false, message: err.message || "Failed to reserve stock" });
  }
};

export const reserveStockForSalesOrderItem = reserveStock;

export const getFinishedGoodsReservationsForSalesOrderItem = async (req: Request, res: Response) => {
  try {
    const salesOrderItemId = Number(req.params.salesOrderItemId);
    if (!Number.isFinite(salesOrderItemId) || salesOrderItemId <= 0) {
      return res.status(400).json({ ok: false, message: "Invalid sales order line id" });
    }
    const itemRepo = AppDataSource.getRepository(SalesOrderItem);
    const soi = await itemRepo.findOne({
      where: { id: salesOrderItemId },
      relations: ["salesOrder"],
    });
    if (!soi) {
      return res.status(404).json({ ok: false, message: "Sales order line not found" });
    }
    const { listFgReservationsForSalesOrderItem } = await import("../services/finishedGoodsLotService");
    const reservations = await listFgReservationsForSalesOrderItem(salesOrderItemId);
    const ordered = Number(soi.quantity || 0);
    const reserved = Number(soi.reserve_qty || 0);
    return res.json({
      ok: true,
      salesOrderItemId,
      salesOrderNumber: soi.salesOrder?.sales_order_number ?? null,
      orderedQty: ordered,
      reserveQty: reserved,
      qtyStillToReserve: Math.max(0, ordered - reserved),
      reservations,
    });
  } catch (err: any) {
    console.error("[SalesOrder] fg-reservations error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to load reservations" });
  }
};

export const dispatchSalesOrder = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id || isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Valid Sales Order ID is required" });
    }

    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({
      where: { id },
      relations: ["items"]
    });

    if (!order) {
      return res.status(404).json({ ok: false, message: "Sales Order not found" });
    }

    try {
      await assertSalesOrderCanShip(null, id, order.items);
    } catch (shipErr: any) {
      return res.status(400).json({
        ok: false,
        message: shipErr.message || "Cannot dispatch sales order until all jobs are ready to ship.",
      });
    }

    await AppDataSource.transaction(async (manager) => {
      for (const item of order.items || []) {
        if (!item.itemId) continue;

        const inventory = await manager.getRepository(ItemInventory).findOne({
          where: { itemId: item.itemId, locationId: IsNull() },
          lock: { mode: "pessimistic_write" }
        });

        if (inventory) {
          const qtyToDeduct = Number(item.quantity || 0);
          const currentOnHand = Number(inventory.quantityOnHand || 0);
          const currentReserved = Number(inventory.quantityReserved || 0);

          inventory.quantityOnHand = Math.max(0, currentOnHand - qtyToDeduct);
          inventory.quantityReserved = Math.max(0, currentReserved - qtyToDeduct);
          inventory.lastTransactionDate = new Date();

          await manager.save(inventory);
        }
      }

      order.shipped_status = "shipped";
      order.status = "completed";
      await manager.save(SalesOrder, order);
      const { completeWonQuotationForSalesOrder } = await import("../services/quotationWonSalesOrderSync");
      await completeWonQuotationForSalesOrder(order.id, manager);
    });

    const userId = (req as any).userId || null;
    try {
      await logRecordHistory({
        recordType: "SalesOrder",
        recordId: order.id,
        action: "updated",
        userId,
      });
    } catch {
      // ignore
    }

    return res.json({ ok: true, message: `Sales Order #${order.sales_order_number} dispatched and shipped successfully.` });
  } catch (err: any) {
    console.error("[SalesOrderController] Dispatch error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to dispatch Sales Order" });
  }
};

/**
 * Transfer quotation line items onto an existing Sales Order (multi-quotation support).
 * Preserves quotation_item_id traceability, runs inventory availability checks, and
 * returns workflow hints so the UI can reserve stock / create jobs immediately —
 * including when the SO is already In Progress.
 */
export const addItemsFromQuotation = async (req: Request, res: Response) => {
  try {
    const orderId = Number(req.params.id);
    const quotationId = Number(req.body?.quotation_id);
    const quotationItemIds: number[] | null = Array.isArray(req.body?.quotation_item_ids)
      ? req.body.quotation_item_ids.map((x: any) => Number(x)).filter((n: number) => !Number.isNaN(n))
      : null;

    if (!orderId || Number.isNaN(orderId)) {
      return res.status(400).json({ ok: false, message: "Valid Sales Order ID is required" });
    }
    if (!quotationId || Number.isNaN(quotationId)) {
      return res.status(400).json({ ok: false, message: "quotation_id is required" });
    }

    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id: orderId }, relations: ["items"] });
    if (!order) {
      return res.status(404).json({ ok: false, message: "Sales Order not found" });
    }

    const shipped = String(order.shipped_status || "").toLowerCase().replace(/\s+/g, "_");
    const status = String(order.status || "").toLowerCase().replace(/[\s-]+/g, "_");
    if (status === "completed" || shipped === "shipped" || status === "cancelled" || status === "canceled") {
      return res.status(400).json({
        ok: false,
        message:
          status === "completed" || shipped === "shipped"
            ? "This Sales Order is completed/shipped and locked. Create a new Sales Order for any remaining quotation items."
            : "Cannot add items to a cancelled sales order.",
      });
    }

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const quotation = await quotationRepo.findOne({
      where: { id: quotationId },
      relations: ["items", "customer"],
    });
    if (!quotation) {
      return res.status(404).json({ ok: false, message: "Quotation not found" });
    }

    const normalizedStatus = String(quotation.status || "").toLowerCase().trim();
    if (normalizedStatus !== "won" && normalizedStatus !== "partially won") {
      return res.status(400).json({
        ok: false,
        message: "Only quotations with 'Won' or 'Partially Won' status can be linked to a Sales Order."
      });
    }

    const { assertQuotationExpiryForSalesOrder } = await import(
      "../services/quotationWonReadinessService"
    );
    const expiryGate = assertQuotationExpiryForSalesOrder(quotation);
    if (!expiryGate.ok) {
      return res.status(400).json({
        ok: false,
        message: "message" in expiryGate ? expiryGate.message : "Quotation expiry date is required.",
      });
    }

    const userId = (req as any).userId || null;
    const actorName = await resolveActorName(userId, order.sales_person);

    const merge = req.body?.merge !== false; // Default to true if not explicitly false

    const transferResult = await AppDataSource.manager.transaction(async (manager) => {
      const managedOrder = await manager.getRepository(SalesOrder).findOne({
        where: { id: orderId },
        relations: ["items"],
      });
      const managedQuote = await manager.getRepository(Quotation).findOne({
        where: { id: quotationId },
        relations: ["items"],
      });
      if (!managedOrder || !managedQuote) {
        throw Object.assign(new Error("Sales order or quotation not found"), { status: 404 });
      }
      return transferQuotationItemsToSalesOrder(
        manager,
        managedOrder,
        managedQuote,
        quotationItemIds,
        merge
      );
    });

    if (transferResult.addedItems.length === 0) {
      return res.status(400).json({
        ok: false,
        message:
          transferResult.skippedAlreadyLinked > 0
            ? "No new quotation items to add (they may already be on this sales order)."
            : "No quotation items selected to add.",
      });
    }

    await logRecordHistory({
      recordType: "sales-order",
      recordId: order.id,
      action: "updated",
      userId,
      fallbackName: actorName || order.sales_person,
    });

    try {
      const linkedSo = await soRepo.findOne({ where: { id: order.id }, select: ["id", "sales_order_number"] });
      await logQuotationManualSalesOrderLink({
        quotationId: quotation.id,
        userId,
        linked: true,
        salesOrderId: order.id,
        salesOrderNumber: linkedSo?.sales_order_number ?? order.sales_order_number ?? null,
      });
    } catch {
      /* ignore audit failure */
    }

    const refreshed = await soRepo.findOne({
      where: { id: order.id },
      relations: ["items"],
    });

    const newlyAddedItemIds = transferResult.addedItems.map((i) => i.id);
    const soStatus = String(refreshed?.status || order.status || "")
      .toLowerCase()
      .replace(/[\s-]+/g, "_");
    const inProduction =
      soStatus === "in_progress" ||
      soStatus === "pending" ||
      soStatus === "draft" ||
      soStatus === "completed";

    return res.status(200).json({
      ok: true,
      message: `Added ${transferResult.addedItems.length} item(s) from quotation ${quotation.quotation_number}`,
      salesOrder: refreshed,
      addedItems: transferResult.addedItems,
      inventoryChecks: transferResult.inventoryChecks,
      workflow: {
        newlyAddedItemIds,
        needsInventoryCheck: newlyAddedItemIds.length > 0 && inProduction,
        needsJobCreation: newlyAddedItemIds.length > 0 && inProduction,
        sourceQuotationId: quotation.id,
        sourceQuotationNumber: quotation.quotation_number,
      },
    });
  } catch (err: any) {
    console.error("[SalesOrderController] addItemsFromQuotation error:", err);
    const status = Number(err?.status) === 404 ? 404 : 500;
    return res.status(status).json({
      ok: false,
      message: err.message || "Failed to add quotation items to sales order",
    });
  }
};

/** Roll up actual labour from shop-floor run times and return per-job cost vs revenue. */
export const getSalesOrderShipmentContext = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id || isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Valid sales order ID is required" });
    }
    const {
      getShippableLinesForOrder,
      listDespatchNotesForOrder,
      listDespatchNoteLineItemIdsByNote,
    } = await import("../services/salesOrderShipmentService");
    const { listInvoicesForSalesOrder, serializeInvoiceWithCharges } = await import("../services/invoice.service");
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id } });
    const [lines, despatchNotes, invoices, despatchNoteLineItems] = await Promise.all([
      getShippableLinesForOrder(id),
      listDespatchNotesForOrder(id),
      listInvoicesForSalesOrder(id),
      listDespatchNoteLineItemIdsByNote(id),
    ]);
    if (order) {
      const { syncShipmentInvoiceBaseFromOrderInvoices } = await import(
        "../services/salesOrderShipmentService"
      );
      await syncShipmentInvoiceBaseFromOrderInvoices(order, invoices);
      const refreshedOrder = await soRepo.findOne({ where: { id } });
      if (refreshedOrder) {
        Object.assign(order, refreshedOrder);
      }
    }
    // Lock shipping only when the order itself is fully shipped — not when nothing
    // is shippable yet because remaining qty is still in production.
    const hasRemaining = lines.some((l) => l.orderRemainingQty > 0);
    const shippedLocked = !hasRemaining && lines.some((l) => l.shippedQty > 0);
    const {
      resolveStoredShipmentInvoiceBase,
      salesOrderNeedsInvoiceNumberBase,
      isLegacyAutoShipmentInvoiceBase,
      isAutoInvoiceNumberForOrder,
      countUserDefinedInvoicesForOrder,
    } = await import("../services/salesOrderShipmentService");
    if (order && isLegacyAutoShipmentInvoiceBase(order.shipmentInvoiceNumberBase)) {
      order.shipmentInvoiceNumberBase = null;
      await soRepo.save(order);
    }
    if (
      order?.shipmentInvoiceNumberBase &&
      isAutoInvoiceNumberForOrder(
        order.shipmentInvoiceNumberBase,
        order.sales_order_number || `SO-${order.id}`,
        order.id
      )
    ) {
      order.shipmentInvoiceNumberBase = null;
      await soRepo.save(order);
    }
    const storedBase = resolveStoredShipmentInvoiceBase(order?.shipmentInvoiceNumberBase);
    const invoiceNumberBase = storedBase || null;
    const soNumber = order?.sales_order_number || (order ? `SO-${order.id}` : "");
    const orderId = order?.id ?? id;
    const userDefinedInvoiceCount = countUserDefinedInvoicesForOrder(
      invoices,
      soNumber,
      orderId
    );
    const { listOrphanInvoicesOnSalesOrder } = await import("../services/salesOrderShipmentService");
    const orphanInvoices = listOrphanInvoicesOnSalesOrder(invoices);
    const needsInvoiceNumberBase = salesOrderNeedsInvoiceNumberBase(
      order?.shipmentInvoiceNumberBase,
      userDefinedInvoiceCount,
      despatchNotes.length,
      orphanInvoices.length
    );
    const { SHIPMENT_INVOICE_FLOW_VERSION, logShipmentContextLoaded } = await import(
      "../utils/shipmentFlowDebug"
    );
    logShipmentContextLoaded({
      salesOrderId: id,
      salesOrderNumber: order?.sales_order_number,
      despatchNoteCount: despatchNotes.length,
      invoiceCountTotal: invoices.length,
      userDefinedInvoiceCount,
      needsInvoiceNumberBase,
      storedInvoiceBasePresent: Boolean(invoiceNumberBase),
      rawShipmentInvoiceNumberBase: order?.shipmentInvoiceNumberBase,
      shippableLines: lines.map((l) => ({
        salesOrderItemId: l.salesOrderItemId,
        jobId: l.jobId,
        remainingQty: l.remainingQty,
        canShipLine: l.canShipLine,
        reserved: l.reserved,
        shipBlockReason: l.shipBlockReason,
      })),
    });
    const { getLegacyDespatchBackfillEligibility } = await import(
      "../services/salesOrderShipmentService"
    );
    const backfillEligibility = await getLegacyDespatchBackfillEligibility(id);

    return res.json({
      ok: true,
      shipmentFlowVersion: SHIPMENT_INVOICE_FLOW_VERSION,
      lines,
      despatchNotes,
      despatchNoteLineItems,
      invoices: await Promise.all(invoices.map((inv) => serializeInvoiceWithCharges(inv))),
      hasRemaining,
      shippedLocked,
      invoiceNumberBase,
      needsInvoiceNumberBase,
      unlinkedInvoiceCount: orphanInvoices.length,
      unlinkedInvoices: orphanInvoices.map((inv) => ({
        id: inv.id,
        invoice_number: inv.invoiceNumber,
      })),
      canBackfillLegacyDespatch: backfillEligibility.eligible,
      orderStatus: order?.status || null,
      shipped_status: order?.shipped_status || null,
      userDefinedInvoiceCount,
      despatchNoteCount: despatchNotes.length,
    });
  } catch (err: any) {
    console.error("[SalesOrderController] getSalesOrderShipmentContext error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to load shipment context" });
  }
};

export const createSalesOrderShipmentHandler = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id || isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Valid sales order ID is required" });
    }

    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id }, relations: ["items"] });
    if (!order) {
      return res.status(404).json({ ok: false, message: "Sales order not found" });
    }

    const userId = (req as any).userId ? Number((req as any).userId) : null;
    const userName = (req as any).userName || null;
    const { lines, ...rest } = req.body || {};
    const lineInputs = Array.isArray(lines) ? lines : [];
    const itemIds = lineInputs
      .map((l: any) => Number(l.salesOrderItemId))
      .filter((n: number) => Number.isFinite(n) && n > 0);

    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const allJobsForShip = await jobRepo
      .createQueryBuilder("job")
      .innerJoinAndSelect("job.item", "item")
      .where("item.sales_order_id = :id", { id })
      .getMany();
    const lineReadiness = evaluateShipmentLinesReadiness(
      mapJobsForShipReadiness(allJobsForShip),
      mapItemsForShipReadiness(order.items),
      itemIds
    );
    if (!lineReadiness.canShip) {
      return res.status(400).json({
        ok: false,
        message: lineReadiness.blockers[0] || "Selected lines are not ready to ship.",
      });
    }

    const {
      salesOrderNeedsInvoiceNumberBase,
      resolveStoredShipmentInvoiceBase,
      isAutoInvoiceNumberForOrder,
      countUserDefinedInvoicesForOrder,
      listDespatchNotesForOrder,
      listOrphanInvoicesOnSalesOrder,
    } = await import("../services/salesOrderShipmentService");

    if (
      order?.shipmentInvoiceNumberBase &&
      isAutoInvoiceNumberForOrder(
        order.shipmentInvoiceNumberBase,
        order.sales_order_number || `SO-${order.id}`,
        order.id
      )
    ) {
      order.shipmentInvoiceNumberBase = null;
      await soRepo.save(order);
    }

    const { listInvoicesForSalesOrder } = await import("../services/invoice.service");
    const existingInvoices = await listInvoicesForSalesOrder(id);
    const despatchNotes = await listDespatchNotesForOrder(id);
    const soNumber = order.sales_order_number || `SO-${order.id}`;
    const userDefinedInvoiceCount = countUserDefinedInvoicesForOrder(
      existingInvoices,
      soNumber,
      order.id
    );
    const explicitInvoiceBase = String(rest.invoiceNumberBase || "").trim();
    const isFirstDespatchNote = despatchNotes.length === 0;
    const orphanInvoicesOnOrder = listOrphanInvoicesOnSalesOrder(existingInvoices);
    const needExplicit =
      (isFirstDespatchNote && orphanInvoicesOnOrder.length === 0) ||
      salesOrderNeedsInvoiceNumberBase(
        order.shipmentInvoiceNumberBase,
        userDefinedInvoiceCount,
        despatchNotes.length,
        orphanInvoicesOnOrder.length
      );
    const { logCreateShipment } = await import("../utils/shipmentFlowDebug");
    const createInvoice = rest.createInvoice === true;
    const baseLogCommon = {
      salesOrderId: id,
      salesOrderNumber: order.sales_order_number,
      userId,
      isFirstDespatchNote,
      needExplicitInvoiceBase: needExplicit,
      explicitInvoiceBaseProvided: Boolean(explicitInvoiceBase),
      createInvoice,
      lineCount: lineInputs.length,
    };

    const hasStoredOrExplicitInvoiceBase =
      Boolean(resolveStoredShipmentInvoiceBase(explicitInvoiceBase)) ||
      Boolean(resolveStoredShipmentInvoiceBase(order.shipmentInvoiceNumberBase));
    if (
      needExplicit &&
      !hasStoredOrExplicitInvoiceBase &&
      orphanInvoicesOnOrder.length === 0
    ) {
      logCreateShipment({
        ...baseLogCommon,
        outcome: "rejected",
        code: "INVOICE_NUMBER_REQUIRED",
        message: "Missing invoice number on create shipment",
      });
      return res.status(400).json({
        ok: false,
        code: "INVOICE_NUMBER_REQUIRED",
        message:
          "Enter an invoice number before creating this dispatch note (at least 9 characters, e.g. INV-79911).",
      });
    }
    if (explicitInvoiceBase) {
      const { validateUserInvoiceNumberBase } = await import("../utils/invoiceNumberBaseValidation");
      const baseError = validateUserInvoiceNumberBase(explicitInvoiceBase, {
        soNumber: order.sales_order_number || `SO-${order.id}`,
        orderId: order.id,
      });
      if (baseError) {
        logCreateShipment({
          ...baseLogCommon,
          outcome: "rejected",
          code: "INVOICE_NUMBER_INVALID",
          message: "Invoice base validation rejected",
        });
        return res.status(400).json({
          ok: false,
          code: "INVOICE_NUMBER_INVALID",
          message: baseError,
        });
      }
    }

    const { resolveShipmentSignatureFromRequest } = await import(
      "../services/resolveShipmentSignature"
    );
    const sigResolved = await resolveShipmentSignatureFromRequest(rest, userId);
    if (!sigResolved.ok) {
      return res.status(400).json({
        ok: false,
        code: "SIGNATURE_REQUIRED",
        message: sigResolved.ok === false ? sigResolved.message : "Signature required.",
      });
    }

    const { createSalesOrderShipment } = await import("../services/salesOrderShipmentService");
    const result = await createSalesOrderShipment({
      salesOrderId: id,
      lines: lineInputs,
      userId,
      userName,
      packageLength: rest.packageLength,
      packageWidth: rest.packageWidth,
      packageHeight: rest.packageHeight,
      packageWeight: rest.packageWeight,
      boxDimensionsText: rest.boxDimensionsText,
      notes: rest.notes,
      shippingAddress: rest.shippingAddress,
      invoiceNumberBase: rest.invoiceNumberBase,
      createInvoice,
      signature: sigResolved.signature,
    });

    const refreshed = await soRepo.findOne({ where: { id } });
    const { findInvoiceForDespatchNote, serializeInvoiceWithCharges } = await import("../services/invoice.service");
    const invoice = await findInvoiceForDespatchNote(result.despatchNote.id);
    logCreateShipment({
      ...baseLogCommon,
      outcome: "accepted",
      despatchNoteId: result.despatchNote.id,
      invoiceNumber: invoice?.invoiceNumber ?? null,
    });
    const { SHIPMENT_INVOICE_FLOW_VERSION } = await import("../utils/shipmentFlowDebug");
    const responseBody = {
      ok: true,
      shipmentFlowVersion: SHIPMENT_INVOICE_FLOW_VERSION,
      message: result.invoiceXeroWarning
        ? `Shipment recorded. Invoice saved locally but Xero sync failed: ${result.invoiceXeroWarning}`
        : "Shipment recorded and warehouse stock updated.",
      despatchNote: result.despatchNote,
      items: result.itemsSnapshot,
      shipped_status: refreshed?.shipped_status || order.shipped_status,
      status: refreshed?.status || order.status,
      invoice: invoice ? await serializeInvoiceWithCharges(invoice) : undefined,
      xeroWarning: result.invoiceXeroWarning,
    };
    res.json(responseBody);

    const { queueDespatchNoteRaisedEmail } = await import("../services/despatchNoteRaisedEmail.service");
    queueDespatchNoteRaisedEmail({
      salesOrderId: id,
      salesOrderNumber: order.sales_order_number || `SO-${id}`,
      despatchNoteId: result.despatchNote.id,
      despatchNumber: result.despatchNote.despatchNumber,
      invoiceNumber: invoice?.invoiceNumber ?? null,
    });
    return;
  } catch (err: any) {
    const status = err.status || 500;
    if (status >= 500) console.error("[SalesOrderController] createSalesOrderShipment error:", err);
    try {
      const { logCreateShipment } = await import("../utils/shipmentFlowDebug");
      logCreateShipment({
        salesOrderId: Number(req.params.id) || 0,
        userId: (req as any).userId ? Number((req as any).userId) : null,
        isFirstDespatchNote: false,
        needExplicitInvoiceBase: false,
        explicitInvoiceBaseProvided: Boolean(String(req.body?.invoiceNumberBase || "").trim()),
        createInvoice: req.body?.createInvoice === true,
        lineCount: Array.isArray(req.body?.lines) ? req.body.lines.length : 0,
        outcome: "error",
        code: err.code,
        message: err?.message,
      });
    } catch {
      // ignore secondary log failure
    }
    return res.status(status).json({ ok: false, message: err?.message || "Failed to create shipment" });
  }
};

/** Issue 2: preview shipping / cert / discount before creating shipment invoice. */
export const previewDespatchNoteInvoiceChargesHandler = async (req: Request, res: Response) => {
  try {
    const salesOrderId = Number(req.params.id);
    const despatchNoteId = Number(req.params.dnId);
    if (!salesOrderId || !despatchNoteId) {
      return res.status(400).json({ ok: false, message: "Valid sales order and dispatch note IDs are required" });
    }
    const { previewDespatchNoteInvoiceCharges } = await import(
      "../services/despatchNoteInvoiceCharges.service"
    );
    const preview = await previewDespatchNoteInvoiceCharges(salesOrderId, despatchNoteId);
    const c = preview.charges;
    return res.json({
      ok: true,
      despatch_note_id: preview.despatchNoteId,
      despatch_number: preview.despatchNumber,
      invoice_already_exists: preview.invoiceAlreadyExists,
      line_subtotal: preview.lineSubtotal,
      charges: {
        subtotal: c.subtotal,
        discount_amount: c.discountAmount,
        shipping_amount: c.shippingAmount,
        certifications_amount: c.certificationsAmount,
        tax_amount: c.taxAmount,
        total_amount: c.totalAmount,
        certifications_title: c.certificationsTitle,
      },
      so_context: {
        shipping_cost_per_line: preview.soContext.shippingCostPerLine,
        certifications_charge_per_line: preview.soContext.certificationsChargePerLine,
        order_discount: preview.soContext.orderDiscount,
        certifications_title: preview.soContext.certificationsTitle,
        include_tax: preview.soContext.includeTax,
        shipping_enabled: preview.soContext.shippingEnabled,
        certification_enabled: preview.soContext.certificationEnabled,
      },
      suggested_shipping_amount: c.shippingAmount,
      suggested_certifications_amount: c.certificationsAmount,
      needs_invoice_number_base: preview.needsInvoiceNumberBase,
      stored_invoice_number_base: preview.storedInvoiceNumberBase,
      stored_charges: preview.storedCharges
        ? {
            shipping_amount: preview.storedCharges.shippingAmount,
            certifications_amount: preview.storedCharges.certificationsAmount,
          }
        : null,
    });
  } catch (err: any) {
    const status = err.status || 500;
    if (status >= 500) console.error("[SalesOrderController] previewDespatchNoteInvoiceCharges error:", err);
    return res.status(status).json({ ok: false, message: err?.message || "Failed to preview invoice charges" });
  }
};

export const confirmDespatchNoteInvoiceChargesHandler = async (req: Request, res: Response) => {
  try {
    const salesOrderId = Number(req.params.id);
    const despatchNoteId = Number(req.params.dnId);
    if (!salesOrderId || !despatchNoteId) {
      return res.status(400).json({ ok: false, message: "Valid sales order and dispatch note IDs are required" });
    }
    const userId = (req as any).userId ? Number((req as any).userId) : null;
    const body = req.body || {};
    const { confirmDespatchNoteInvoiceCharges } = await import(
      "../services/despatchNoteInvoiceCharges.service"
    );
    const result = await confirmDespatchNoteInvoiceCharges({
      salesOrderId,
      despatchNoteId,
      userId,
      includeShipping: body.include_shipping === true,
      shippingAmount: body.shipping_amount != null ? Number(body.shipping_amount) : undefined,
      includeCertification: body.include_certification === true,
      certificationsAmount:
        body.certifications_amount != null ? Number(body.certifications_amount) : undefined,
      invoiceNumberBase: body.invoice_number_base != null ? String(body.invoice_number_base) : undefined,
    });
    if (!result.ok) {
      return res.status(400).json({
        ok: false,
        code: result.code,
        message: result.error || "Failed to create invoice",
      });
    }
    return res.json({
      ok: true,
      created: result.created ?? false,
      invoice: result.invoice,
      xero_warning: result.xeroWarning,
    });
  } catch (err: any) {
    const status = err.status || 500;
    if (status >= 500) console.error("[SalesOrderController] confirmDespatchNoteInvoiceCharges error:", err);
    return res.status(status).json({ ok: false, message: err?.message || "Failed to confirm invoice charges" });
  }
};

/** Save invoice series base (if provided) and create any missing invoices for confirmed dispatch notes. */
export const repairSalesOrderShipmentInvoicesHandler = async (req: Request, res: Response) => {
  try {
    const salesOrderId = Number(req.params.id);
    if (!salesOrderId) {
      return res.status(400).json({ ok: false, message: "Valid sales order ID is required" });
    }
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id: salesOrderId } });
    if (!order) {
      return res.status(404).json({ ok: false, message: "Sales order not found" });
    }
    const bodyBase = String(req.body?.invoice_number_base || "").trim();
    const {
      resolveStoredShipmentInvoiceBase,
      syncShipmentInvoiceBaseFromOrderInvoices,
      createMissingInvoicesForConfirmedDespatchNotes,
    } = await import("../services/salesOrderShipmentService");
    const { listInvoicesForSalesOrder } = await import("../services/invoice.service");

    if (bodyBase) {
      const { validateUserInvoiceNumberBase } = await import("../utils/invoiceNumberBaseValidation");
      const baseError = validateUserInvoiceNumberBase(bodyBase, {
        soNumber: order.sales_order_number || `SO-${order.id}`,
        orderId: order.id,
      });
      if (baseError) {
        return res.status(400).json({ ok: false, message: baseError, code: "INVOICE_NUMBER_INVALID" });
      }
      const stored = resolveStoredShipmentInvoiceBase(bodyBase);
      if (!stored) {
        return res.status(400).json({
          ok: false,
          message: "Enter a valid invoice ID (at least 9 characters).",
          code: "INVOICE_NUMBER_REQUIRED",
        });
      }
      order.shipmentInvoiceNumberBase = stored;
      await soRepo.save(order);
    }

    const invoices = await listInvoicesForSalesOrder(salesOrderId);
    await syncShipmentInvoiceBaseFromOrderInvoices(order, invoices);
    const refreshed = await soRepo.findOne({ where: { id: salesOrderId } });
    const basePresent = Boolean(resolveStoredShipmentInvoiceBase(refreshed?.shipmentInvoiceNumberBase));
    let created = 0;
    let errors: string[] = [];
    if (basePresent) {
      const backfill = await createMissingInvoicesForConfirmedDespatchNotes(salesOrderId);
      created = backfill.created;
      errors = backfill.errors;
    }

    return res.json({
      ok: true,
      message:
        created > 0
          ? `Repaired: ${created} invoice(s) created.`
          : basePresent
            ? "Invoice series is set; no missing invoices to create."
            : "Enter invoice_number_base to store your Xero invoice ID, then retry.",
      shipment_invoice_number_base: refreshed?.shipmentInvoiceNumberBase ?? null,
      invoices_created: created,
      errors,
    });
  } catch (err: any) {
    console.error("[SalesOrderController] repairSalesOrderShipmentInvoices error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Repair failed" });
  }
};

/** Record a dispatch note from shipped history when an invoice exists but no DN was ever saved (legacy data). */
export const backfillLegacyDespatchNoteHandler = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id || isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Valid sales order ID is required" });
    }
    const userId = (req as any).userId ? Number((req as any).userId) : null;
    const userName = (req as any).userName || null;
    const { backfillLegacyDespatchNoteForSalesOrder } = await import(
      "../services/salesOrderShipmentService"
    );
    const { findInvoiceForDespatchNote, serializeInvoiceWithCharges } = await import("../services/invoice.service");
    const result = await backfillLegacyDespatchNoteForSalesOrder({
      salesOrderId: id,
      userId,
      userName,
    });
    const invoice = await findInvoiceForDespatchNote(result.despatchNote.id);
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id } });
    try {
      const { notifySalesOrderShipmentInvoiced } = await import(
        "../services/salesOrderShipmentNotificationService"
      );
      await notifySalesOrderShipmentInvoiced({
        salesOrderId: id,
        salesOrderNumber: order?.sales_order_number || `SO-${id}`,
        despatchNoteId: result.despatchNote.id,
        despatchNumber: result.despatchNote.despatchNumber,
        invoiceId: invoice?.id ?? null,
        invoiceNumber: invoice?.invoiceNumber ?? null,
        actorId: userId,
      });
    } catch {
      /* ignore notification failure */
    }
    return res.json({
      ok: true,
      message:
        "Dispatch note created from shipped history and linked to the existing invoice. Warehouse stock was not changed.",
      despatchNote: result.despatchNote,
      linkedInvoiceIds: result.linkedInvoiceIds,
      invoice: invoice ? serializeInvoiceWithCharges(invoice) : undefined,
    });
  } catch (err: any) {
    const status = err.status || 500;
    if (status >= 500) console.error("[SalesOrderController] backfillLegacyDespatchNote error:", err);
    return res.status(status).json({
      ok: false,
      code: err.code,
      message: err?.message || "Failed to backfill dispatch note",
    });
  }
};

export const getSalesOrderJobEconomics = async (req: Request, res: Response) => {
  try {
    const orderId = Number(req.params.id);
    if (!orderId || Number.isNaN(orderId)) {
      return res.status(400).json({ ok: false, message: "Invalid sales order id" });
    }

    const { rollupProductionJobLaborCost } = await import("../services/jobLaborCostService");
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

    const allJobs = await jobRepo
      .createQueryBuilder("job")
      .leftJoinAndSelect("job.item", "item")
      .leftJoin("item.salesOrder", "order")
      .where("order.id = :orderId", { orderId })
      .orderBy("job.created_at", "DESC")
      .getMany();

    const parents = allJobs.filter((j) => j.parentJobId === null);
    const newestBySoItem = new Map<number, SalesOrderItemJob>();
    for (const j of parents) {
      const soiId = j.item?.id;
      if (!soiId || newestBySoItem.has(soiId)) continue;
      newestBySoItem.set(soiId, j);
    }
    const uniqueParents = [...newestBySoItem.values()];

    for (const j of uniqueParents) {
      if (j.item?.id) await rollupProductionJobLaborCost(j.item.id);
    }

    const lines = [];
    for (const j of uniqueParents) {
      const refreshed = await jobRepo.findOne({
        where: { id: j.id },
        relations: ["item"],
      });
      if (!refreshed?.item) continue;
      const soi = refreshed.item;
      const revenue =
        Math.round(Number(soi.price || 0) * Number(soi.quantity || 0) * 100) / 100;
      const material = Number(refreshed.material_cost_actual || 0);
      const labor = Number(refreshed.labor_cost_actual || 0);
      const actualTotal = Number(refreshed.total_cost_actual ?? material + labor);
      const marginActual = Number(refreshed.margin_actual ?? revenue - actualTotal);

      lines.push({
        job_id: refreshed.id,
        job_number: refreshed.job_number,
        sales_order_item_id: soi.id,
        item_title: soi.itemTitle,
        catalog_item_id: soi.itemId,
        quantity: soi.quantity,
        revenue,
        material_cost_actual: material,
        labor_cost_actual: labor,
        total_cost_actual: actualTotal,
        margin_actual: marginActual,
      });
    }

    return res.json({ ok: true, lines });
  } catch (err: any) {
    console.error("[SalesOrderController] getSalesOrderJobEconomics error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load job economics" });
  }
};

export const getSalesOrderItemEditHistory = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ ok: false, message: "Invalid sales order id" });
    const versions = await listSalesOrderEditHistory(id);
    return res.json({ ok: true, versions });
  } catch (err: any) {
    console.error("[SalesOrderController] getSalesOrderItemEditHistory error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load edit history" });
  }
};

/** Admin/director: re-pull line items from linked won quotation(s) after accidental removal. */
/** Admin/director: restore £0 calculator lines from quotation link or edit history (dry-run by default). */
export const repairCorruptedSalesOrderPricingHandler = async (req: Request, res: Response) => {
  try {
    const role = String((req as any).userRole || "").toLowerCase();
    if (role !== "admin" && role !== "director") {
      return res.status(403).json({
        ok: false,
        message: "Only Admin or Director can run pricing repair.",
      });
    }
    const salesOrderId =
      req.body?.salesOrderId != null ? Number(req.body.salesOrderId) : undefined;
    const dryRun = req.body?.dryRun !== false;

    const { repairCorruptedSalesOrderPricing } = await import(
      "../services/repairSalesOrderPricingService"
    );
    const result = await repairCorruptedSalesOrderPricing({ salesOrderId, dryRun });

    return res.json({
      ok: true,
      message: dryRun
        ? `Dry run: ${result.repaired} of ${result.scanned} suspect line(s) can be restored. POST with dryRun:false to apply.`
        : `Restored pricing on ${result.repaired} line(s) across ${result.salesOrdersUpdated.length} sales order(s).`,
      ...result,
    });
  } catch (err: any) {
    const status = Number(err?.status) || 500;
    console.error("[SalesOrderController] repairCorruptedSalesOrderPricing error:", err);
    return res.status(status).json({ ok: false, message: err.message || "Pricing repair failed" });
  }
};

export const recoverSalesOrderLinesFromQuotations = async (req: Request, res: Response) => {
  try {
    const role = String((req as any).userRole || "").toLowerCase();
    if (role !== "admin" && role !== "director") {
      return res.status(403).json({
        ok: false,
        message: "Only Admin or Director can run line recovery on a sales order.",
      });
    }
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ ok: false, message: "Invalid sales order id" });

    const { recoverSalesOrderLinesFromLinkedQuotations } = await import(
      "../services/recoverSalesOrderLinesService"
    );
    const result = await recoverSalesOrderLinesFromLinkedQuotations(id);

    const userId = (req as any).userId || null;
    const actorName = await resolveActorName(userId, null);
    await logRecordHistory({
      recordType: "sales-order",
      recordId: id,
      action: "updated",
      userId,
      fallbackName: actorName,
      summary: `Recovered ${result.addedCount} line(s) from linked quotation(s)`,
    });

    const order = await AppDataSource.getRepository(SalesOrder).findOne({
      where: { id },
      relations: ["items", "customer"],
    });

    return res.json({
      message:
        result.addedCount > 0
          ? `Recovered ${result.addedCount} line item(s) on ${result.salesOrderNumber}.`
          : `No missing lines found to recover on ${result.salesOrderNumber} (quotation lines may already be present or not linkable).`,
      ...result,
      salesOrder: order,
    });
  } catch (err: any) {
    const status = Number(err?.status) || 500;
    console.error("[SalesOrderController] recoverSalesOrderLinesFromQuotations error:", err);
    return res.status(status).json({ ok: false, message: err.message || "Recovery failed" });
  }
};

export const restoreSalesOrderItemEditHistory = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const versionGroupId = String(req.body?.versionGroupId || req.params.versionGroupId || "").trim();
    if (!id || !versionGroupId) {
      return res.status(400).json({ ok: false, message: "sales order id and versionGroupId are required" });
    }
    const userId = (req as any).userId || null;
    const actorName = await resolveActorName(userId, null);
    const result = await restoreSalesOrderEditVersion({
      salesOrderId: id,
      versionGroupId,
      updatedBy: actorName,
      updatedByUserId: userId,
    });
    if (result.ok === false) {
      return res.status(422).json({ ok: false, message: result.message });
    }
    const order = await AppDataSource.getRepository(SalesOrder).findOne({
      where: { id },
      relations: ["items"],
    });
    return res.json({ ok: true, restored: result.restored, salesOrder: order });
  } catch (err: any) {
    console.error("[SalesOrderController] restoreSalesOrderItemEditHistory error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to restore version" });
  }
};

export const markSalesOrderItemEditHistoryRestored = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const versionGroupId = String(req.body?.versionGroupId || "").trim();
    if (!id || !versionGroupId) {
      return res.status(400).json({ ok: false, message: "sales order id and versionGroupId are required" });
    }
    const userId = (req as any).userId || null;
    const actorName = await resolveActorName(userId, null);
    const result = await logSalesOrderRestoreApplied({
      salesOrderId: id,
      versionGroupId,
      updatedBy: actorName,
      updatedByUserId: userId,
    });
    if (result.ok === false) {
      return res.status(422).json({ ok: false, message: result.message });
    }
    const versions = await listSalesOrderEditHistory(id);
    return res.json({ ok: true, logged: result.logged, versions });
  } catch (err: any) {
    console.error("[SalesOrderController] markSalesOrderItemEditHistoryRestored error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to log restore" });
  }
};

/** Notes-only update for a Sales Order line item (allowed even when the Sales Order is locked/completed). */
export const updateSalesOrderItemNotes = async (req: Request, res: Response) => {
  try {
    const orderId = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    if (!orderId || !itemId) {
      return res.status(400).json({ ok: false, message: "Invalid sales order or item ID" });
    }
    const itemRepo = AppDataSource.getRepository(SalesOrderItem);
    const line = await itemRepo.findOne({
      where: { id: itemId, salesOrder: { id: orderId } },
    });
    if (!line) {
      return res.status(404).json({ ok: false, message: "Sales order item not found" });
    }
    const raw = req.body?.notes ?? req.body?.item_notes ?? null;
    const trimmed = raw != null ? String(raw).trim() : "";
    line.notes = trimmed || null;
    await itemRepo.save(line);
    return res.json({ ok: true, id: line.id, notes: line.notes });
  } catch (err: any) {
    console.error("[SalesOrderController] updateSalesOrderItemNotes error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to save item notes" });
  }
};
