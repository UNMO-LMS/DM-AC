import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { defaultUseMaterialFormulaPricing } from "../config/defaultUseMaterialFormulaPricing";
import { In } from "typeorm";
import { Quotation } from "../entity/Quotation";
import { Customer } from "../entity/Customer";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { QuotationComment } from "../entity/QuotationComment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { SalesOrder } from "../entity/SalesOrder";
import { logRecordHistory, resolveActorName, broadcastDeletionNotification } from "../services/recordHistoryService";
import { ensureCustomerActive } from "./customerController";
import { runWorkflowAfterSave } from "../services/workflow/runWorkflowAfterSave";
import { changedSnapshotKeys, type EditFinding } from "../services/workflow/tagRuleResolver";
import { checkEdit, deleteRecordTasks, lockMessage } from "../services/workflow/workflowTaskEngine";
import {
  quotationCopiedFromCustomerKeys,
  quotationCreateEditedKeys,
  quotationWorkflowFieldSnapshot,
} from "../services/workflow/quotationWorkflowFields";
import { NewTaskNotificationService } from "../services/newTaskNotificationService";
import { generateQuotationPDF } from "../utils/pdfGenerator";
import {
  distributeMarkupInPdfItems,
  resolvePdfLineRawTotal,
  roundPdfMoney,
  sumPdfLineSubtotals,
} from "../utils/pdfMarkupDistribution";
import { alignCalculatorLineAmounts } from "../shared/calculatorLineCost";
import { parseLinePriceTiers } from "../utils/linePriceTiers";
import { transferQuotationItemsToSalesOrder } from "../services/transferQuotationItemsToSalesOrder";
import { quotationLineLivePricingFrozen } from "../shared/quotationLineWon";
import {
  computeQuotationItemCost,
  liveCalculatorLineAmounts,
  quotationLineFreeIssueCostOptions,
  shouldLiveRecalculateCalculatorQuotationLines,
} from "../services/quotationItemCostService";
import {
  resolveCustomerFacingCatalogDescription,
  sanitizeQuotationLineSubtitle,
} from "../shared/temporaryCatalogItemNotes";
import { normalizeShippingCostMode, resolveShippingTotal } from "../utils/shippingCostMode";
import {
  normalizeCertificationCostMode,
  resolveCertificationTotal,
} from "../utils/certificationCostMode";

const QUOTATION_VAT_RATE = 0.2;

/** Match frontend `computeQuotationFinancials` + save payload (subtotal − discount + tax + shipping + cert). */
function computeQuotationStoredTotals(input: {
  subtotal: number;
  includeTax: boolean;
  discount: number;
  shippingCost: number;
  certificationsCharge: number;
  lineCount?: number;
  shippingCostMode?: string | null;
  certificationsChargeMode?: string | null;
  taxAmountOverride?: number | null;
}) {
  const lineCount = input.lineCount != null && input.lineCount >= 0 ? input.lineCount : 1;
  const subtotal = roundPdfMoney(Number(input.subtotal) || 0);
  const discount = Math.max(0, Number(input.discount) || 0);
  const shippingCostRate = Math.max(0, Number(input.shippingCost) || 0);
  const certificationsChargeRate = Math.max(0, Number(input.certificationsCharge) || 0);
  const shipMode = normalizeShippingCostMode(input.shippingCostMode);
  const certMode = normalizeCertificationCostMode(input.certificationsChargeMode);
  const shippingCost = resolveShippingTotal(shippingCostRate, lineCount, shipMode);
  const certificationsCharge = resolveCertificationTotal(
    certificationsChargeRate,
    lineCount,
    certMode
  );
  const taxableBase = Math.max(0, subtotal - discount + shippingCost + certificationsCharge);
  const taxAmount = input.includeTax
    ? input.taxAmountOverride != null
      ? roundPdfMoney(Number(input.taxAmountOverride))
      : roundPdfMoney(taxableBase * QUOTATION_VAT_RATE)
    : 0;
  // Match Summary footer: total is floored taxable base + tax (never negative).
  const totalAmount = roundPdfMoney(taxableBase + taxAmount);
  return { subtotal, discount, shippingCost, certificationsCharge, taxableBase, taxAmount, totalAmount };
}
import { unlinkQuotationFromSalesOrder } from "../services/unlinkQuotationFromSalesOrder";
import { logQuotationManualSalesOrderLink } from "../services/quotationLinkageAudit";
import { syncContractsForQuotationRejection } from "../services/contractQuotationLockService";
import {
  applyQuotationWonSalesOrderSync,
  completeWonQuotationForSalesOrder,
  isQuotationStatusTransitionAllowed,
} from "../services/quotationWonSalesOrderSync";
import { assertQuotationReadyForWonStatus } from "../services/quotationWonReadinessService";
import { QuotationItem } from "../entity/QuotationItem";
import { createFollowUpQuotationFromRemainingItems } from "../services/createFollowUpQuotationFromRemaining";
import {
  allocateNextQuotationNumber,
  getNextQuotationNumberInternal,
  withCollisionRetry,
} from "../utils/sequenceGenerator";
import {
  diffQuotationHeaderFields,
  listQuotationEditHistory,
  logQuotationItemEditHistory,
  logQuotationRestoreApplied,
  restoreQuotationEditVersion,
  snapshotQuotationHeader,
} from "../services/quotationItemEditHistoryService";

const formatPdfDate = (date: any): string => {
  if (!date) return "-";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return String(date);
  return d.toLocaleDateString("en-GB");
};

function resolveQuotationRfqForPdf(quotation: Quotation): string {
  const manual = (quotation.customer_po || "").trim();
  if (manual) return manual;
  const linked = (quotation as any).rfq?.rfqNumber;
  if (linked && String(linked).trim()) return String(linked).trim();
  return "-";
}

/**
 * Builds the data object for the server-side quotation PDF (same Strategic
 * Innovations design as Sales Orders / Purchase Orders). The quotation must be
 * loaded with relations ["customer", "items", "items.item"].
 */
export async function buildQuotationPdfData(quotation: any) {
  const customer = quotation.customer || {};
  const markupPct = Number(quotation.markup_percent || 0);
  const sourceItems = quotation.items || [];

  let comments: any[] = quotation.comments || [];
  if (!comments.length && quotation.id) {
    try {
      const commentRepo = AppDataSource.getRepository(QuotationComment);
      comments = await commentRepo.find({ where: { quotation: { id: quotation.id } }, order: { created_at: "ASC" } });
    } catch (e) {
      console.warn("Could not fetch quotation comments for PDF", e);
    }
  }

  const rawItems = await Promise.all(
    sourceItems.map(async (item: any) => {
      const qty = Number(item.quantity || 0);
      const pricingMode = String(item.pricing_mode ?? item.pricingMode ?? "").toLowerCase();
      const catalogId = Number(item.itemId ?? item.item?.id ?? item.item_id ?? 0);

      let subtotal = resolvePdfLineRawTotal(item);
      let unitPrice =
        qty > 0 ? roundPdfMoney(subtotal / qty) : Number(item.price || 0);
      const useFormulaPricing = Boolean(quotation.use_material_formula_pricing);
      // Flag-true quotes: PDF must show stored price/total — never recompute.
      const isFrozen = quotationLineLivePricingFrozen(String(quotation.status || ""), item);
      if (!useFormulaPricing && !isFrozen && pricingMode === "calculator" && catalogId > 0 && qty > 0) {
        try {
          const stored = resolvePdfLineRawTotal(item);
          if (stored > 0) {
            subtotal = stored;
            unitPrice = qty > 0 ? roundPdfMoney(stored / qty) : Number(item.price || 0);
          } else {
            const cost = await computeQuotationItemCost(
              catalogId,
              qty,
              quotationLineFreeIssueCostOptions(item)
            );
            const aligned = alignCalculatorLineAmounts(cost.totalCost, qty);
            subtotal = aligned.total;
            unitPrice = aligned.unitPrice;
          }
        } catch (err) {
          console.warn("[QuotationPDF] calculator line recost failed; using stored total", catalogId, err);
        }
      }

      let priceTiers = parseLinePriceTiers(item.price_tiers ?? item.priceTiers);
      if (
        !useFormulaPricing &&
        pricingMode === "calculator" &&
        catalogId > 0 &&
        priceTiers.length > 0
      ) {
        const freeIssueOpts = quotationLineFreeIssueCostOptions(item);
        priceTiers = await Promise.all(
          priceTiers.map(async (tier) => {
            const tierQty = Math.max(1, Math.floor(Number(tier.minQty) || 1));
            try {
              const cost = await computeQuotationItemCost(catalogId, tierQty, freeIssueOpts);
              const { unitPrice } = alignCalculatorLineAmounts(cost.totalCost, tierQty);
              return { ...tier, unitPrice };
            } catch {
              return tier;
            }
          })
        );
      }

      return {
        name: (item.item_title || item.item?.itemName || "").trim(),
        leadTime: item.lead_time || item.leadTime || (item.lead_time_days ? `${item.lead_time_days} days` : ""),
        markup_pct: Number(item.markup_pct ?? item.markupPct ?? item.markup_percent ?? quotation.markup_percent ?? 0),
        description: (() => {
          const catalogStatus = item.item?.status;
          const subtitle = item.item_subtitle;
          if (subtitle && subtitle !== "__ADDITIONAL_COST__") {
            const clean = sanitizeQuotationLineSubtitle(String(subtitle).trim(), catalogStatus);
            if (clean) return clean;
          }
          const catalogSubtitle = sanitizeQuotationLineSubtitle(
            String(item.item?.itemSubtitle || "").trim(),
            catalogStatus
          );
          if (catalogSubtitle) return catalogSubtitle;
          const catalogTitle = String(item.item?.itemTitle || "").trim();
          const catalogName = String(item.item?.itemName || item.item_title || "").trim().toLowerCase();
          if (catalogTitle && catalogTitle.toLowerCase() !== catalogName) return catalogTitle;
          return resolveCustomerFacingCatalogDescription({
            description: item.subtitle || item.description || item.item?.description,
            catalogStatus,
          });
        })(),
        quantity: qty,
        unit: "pcs" as const,
        subtotal,
        price: unitPrice,
        notes: null,
        priceTiers,
      };
    })
  );

  const rawSubtotal = roundPdfMoney(
    rawItems.reduce((sum: number, item: { subtotal: number }) => sum + item.subtotal, 0)
  );

  /**
   * Expected subtotal with per-line markups (document markup_percent is the line fallback
   * when building rawItems — same as UI resolveLineMarkup). Do NOT multiply by global
   * markup again or PDF double-applies (e.g. £100 @ 20% → £144 instead of £120).
   */
  const expectedSubtotalWithMarkups = roundPdfMoney(
    rawItems.reduce((sum: number, item: any) => {
      const lineRaw = item.subtotal;
      const lineMarkupPct = Number(item.markup_pct ?? 0);
      const lineWithMarkup = lineRaw * (1 + lineMarkupPct / 100);
      return sum + lineWithMarkup;
    }, 0)
  );

  const storedSubtotalHeader = roundPdfMoney(Number(quotation.subtotal || 0));
  let targetSubtotal = expectedSubtotalWithMarkups;
  if (
    storedSubtotalHeader > 0 &&
    Math.abs(storedSubtotalHeader - expectedSubtotalWithMarkups) <= 0.02
  ) {
    targetSubtotal = storedSubtotalHeader;
  }

  const items = distributeMarkupInPdfItems(rawItems, targetSubtotal, {
    shouldSkipMarkup: (_item, index) => sourceItems[index]?.item_subtitle === "__ADDITIONAL_COST__",
  }) as typeof rawItems;

  const subtotal = sumPdfLineSubtotals(items);

  const shippingCost = Number(quotation.shipping_cost || (quotation as any).shippingCost || 0);
  const shippingCostMode = normalizeShippingCostMode(
    quotation.shipping_cost_mode || (quotation as any).shippingCostMode
  );
  const certificationsChargeMode = normalizeCertificationCostMode(
    quotation.certifications_charge_mode || (quotation as any).certificationsChargeMode
  );
  const certificationsCharge = Number(quotation.certifications_charge || (quotation as any).certificationsCharge || 0);
  const certificationsTitle = quotation.certifications_title || (quotation as any).certificationsTitle || "";
  const discountVal = Number(quotation.discount || 0);
  const discountType = quotation.discount_type || (quotation as any).discountType || "amount";
  const discountValue = Number(quotation.discount_value ?? (quotation as any).discountValue ?? 0);
  const storedSubtotal = roundPdfMoney(Number(quotation.subtotal || 0));
  /** Footer must match PDF line rows — ignore stale header subtotal after line recalc. */
  const footerSubtotal = subtotal;
  const includeTax = Boolean(quotation.include_tax);
  const totals = computeQuotationStoredTotals({
    subtotal: footerSubtotal,
    includeTax,
    discount: discountVal,
    shippingCost,
    certificationsCharge,
    lineCount: (items || []).length,
    shippingCostMode,
    certificationsChargeMode,
    taxAmountOverride: includeTax ? undefined : 0,
  });
  const taxAmount = totals.taxAmount;
  const calculatedTotal = totals.totalAmount;
  const subtotalForPdf = footerSubtotal;

  return {
    docCode: quotation.quotation_number ? (quotation.quotation_number.startsWith("SI-") ? quotation.quotation_number : `SI-${quotation.quotation_number}`) : "SI-QU-001",
    revisionNo: (quotation as any).revision_no || (quotation as any).revisionNo || (quotation as any).revision || "01",
    quotationNumber: quotation.quotation_number || String(quotation.id),
    customer: quotation.customer_name || customer.customerName || "-",
    contactName: quotation.customer_contact || (customer ? customer.pointsOfContact : null) || quotation.customer_name || "-",
    customerEmail: quotation.customer_email || customer.emailAddress || "-",
    customerPhone: quotation.customer_phone || customer.phoneNo || "-",
    customerPO: resolveQuotationRfqForPdf(quotation),
    salesPerson: quotation.sales_person || "-",
    issuedDate: formatPdfDate(quotation.quoted_date || quotation.createdAt),
    validUntil: formatPdfDate(quotation.expiration_date),
    shipTo: customer.shippingAddress || quotation.customer_address || customer.address || "-",
    billingAddress: quotation.customer_address || customer.address || "-",
    paymentTerms: quotation.payment_terms || customer.paymentTerms || "Net 30",
    shippingMethod: quotation.shipping_method || customer.shippingMethod || "-",
    leadTime: quotation.lead_time || quotation.leadTime || "Upon agreement",
    exclusions: quotation.exclusions || "None",
    items,
    subtotal: subtotalForPdf,
    discount: discountVal,
    discountType,
    discountValue,
    /** Must match subtotal/discount/shipping — do not use stale quotation.tax_amount when lines were recalculated. */
    tax: taxAmount,
    /** Resolved totals (per-item / per-shipment modes), not raw rate fields. */
    shippingCost: totals.shippingCost,
    certificationsCharge: totals.certificationsCharge,
    certificationsTitle,
    total: calculatedTotal,
    notes: (() => {
      const custNotes = quotation.customer_notes ? String(quotation.customer_notes).trim() : "";
      // Internal notes removed from PDF as requested; uncomment below if needed in the future:
      // const intNotes = comments.map((c: any) => `${c.created_by || c.userName || 'User'}: ${c.comment}`).join("\n\n").trim();
      // if (custNotes && intNotes) return `${custNotes}\n\n--- Internal Notes ---\n\n${intNotes}`;
      // return custNotes || intNotes || "";
      return custNotes;
    })(),
    status: quotation.status || "Draft",
    currencyCode: quotation.currency_code || (quotation as any).currencyCode || "GBP",
  };
}

export const getQuotationPdf = async (req: Request, res: Response) => {
  try {
    const quotationRepo = AppDataSource.getRepository(Quotation);
    const quotation = await quotationRepo.findOne({
      where: { id: Number(req.params.id) },
      relations: ["customer", "items", "items.item", "rfq"],
    });
    if (!quotation) {
      res.setHeader("Content-Type", "application/json");
      return res.status(404).json({ message: "Quotation not found" });
    }
    const pdfBuffer = await generateQuotationPDF(await buildQuotationPdfData(quotation));
    const filename = `Quotation-${quotation.quotation_number || quotation.id}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", String(pdfBuffer.length));
    return res.send(pdfBuffer);
  } catch (error: any) {
    console.error("Failed to generate quotation PDF:", error);
    res.setHeader("Content-Type", "application/json");
    const detail = error?.message ? String(error.message).slice(0, 300) : undefined;
    return res.status(500).json({
      message: detail
        ? `Failed to generate PDF: ${detail}`
        : "Failed to generate PDF. Ensure Puppeteer/Chrome is available on the server.",
    });
  }
};

type QuotationAction = "created" | "updated" | "deleted";
async function broadcastQuotationNotification(
  quotation: any,
  action: QuotationAction,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id", "fullName"] });
    if (!users.length) return;
    const actor = users.find((u) => u.id === actorId);
    const actorName = actor?.fullName || "Someone";
    const identifier = quotation.quotation_number || quotation.customer_name || "Quotation";
    let message = "";
    switch (action) {
      case "created":
        message = `🔔 New quotation created by ${actorName}: ${identifier}`;
        break;
      case "updated":
        message = `🔔 Quotation updated by ${actorName}: ${identifier}`;
        break;
      case "deleted":
        message = `🔔 Quotation deleted by ${actorName}: ${identifier}`;
        break;
    }
    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "quotation",
        icon: "🔔",
        meta: { quotationId: quotation.id, action },
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("Quotation notification error:", err);
  }
}

async function resolveQuotationLinkage(salesOrderId: number | null) {
  if (!salesOrderId) {
    return { linkedJobs: [], linkedPurchaseOrders: [] };
  }

  try {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const allJobs = await jobRepo
      .createQueryBuilder("job")
      .innerJoin("job.item", "item")
      .where("item.sales_order_id = :id", { id: salesOrderId })
      .select(["job.id", "job.job_type", "job.job_notes"])
      .getMany();
    const jobs = allJobs.filter(
      (j: any) => j.job_type !== "Scheduling" || !j.job_notes?.includes("Operation:")
    );
    const linkedJobs = jobs.map((j) => ({ id: j.id }));

    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const jobIds = jobs.map((j) => j.id);
    const whereClause = jobIds.length > 0
      ? [{ salesOrderId }, { salesOrderItemJobId: In(jobIds) }]
      : [{ salesOrderId }];
    const pos = await poRepo.find({
      where: whereClause,
      select: ["id", "poNumber", "status"],
      order: { id: "DESC" },
    });

    const linkedPurchaseOrders = pos.map((p) => ({
      id: p.id,
      po_number: p.poNumber || "",
      status: p.status || "",
    }));

    return { linkedJobs, linkedPurchaseOrders };
  } catch {
    return { linkedJobs: [], linkedPurchaseOrders: [] };
  }
}

async function resolveSalesOrderForQuotation(quotation: Quotation): Promise<SalesOrder | null> {
  if (quotation.salesOrder) return quotation.salesOrder;
  const soRepo = AppDataSource.getRepository(SalesOrder);

  if (quotation.sales_order_id) {
    const found = await soRepo.findOne({ where: { id: quotation.sales_order_id } });
    if (found) return found;
  }

  let found = await soRepo.findOne({
    where: { quotation_id: quotation.id },
    order: { id: "DESC" },
  });
  if (found) {
    try {
      await AppDataSource.getRepository(Quotation).update(quotation.id, { sales_order_id: found.id });
    } catch {
      /* ignore */
    }
    return found;
  }

  const qItemIds = (quotation.items || []).map((i) => i.id).filter(Boolean);
  if (qItemIds.length > 0) {
    try {
      const rows = await AppDataSource.query(
        `SELECT sales_order_id FROM sales_order_items WHERE quotation_item_id IN (?) ORDER BY id DESC LIMIT 1`,
        [qItemIds]
      );
      if (rows && rows[0]?.sales_order_id) {
        found = await soRepo.findOne({ where: { id: Number(rows[0].sales_order_id) } });
        if (found) {
          try {
            await AppDataSource.getRepository(Quotation).update(quotation.id, { sales_order_id: found.id });
          } catch {
            /* ignore */
          }
          return found;
        }
      }
    } catch {
      /* ignore */
    }
  }

  if (quotation.quotation_number) {
    found = await soRepo.findOne({
      where: [
        { customer_po: quotation.quotation_number },
      ],
      order: { id: "DESC" },
    });
    if (found) {
      try {
        await AppDataSource.getRepository(Quotation).update(quotation.id, { sales_order_id: found.id });
      } catch {
        /* ignore */
      }
      return found;
    }
  }

  return null;
}

/**
 * Get the next sequential quotation number based on existing quotation_number values.
 */
export async function getNextQuotationNumber(): Promise<string> {
  return await getNextQuotationNumberInternal();
}

export const getNextQuotationNumberHandler = async (_req: Request, res: Response) => {
  try {
    const nextNumber = await getNextQuotationNumber();
    res.json({ ok: true, nextNumber });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Error fetching next quotation number" });
  }
};

export const createQuotation = async (req: Request, res: Response) => {
  try {
    const quotationRepo = AppDataSource.getRepository(Quotation);
    const customerRepo = AppDataSource.getRepository(Customer);

    const {
      quotation_number,
      customer_id,
      customer_name,
      customer_phone,
      customer_email,
      customer_contact,
      customer_address,
      shipping_method,
      payment_terms,
      customer_notes,
      customer_po,
      status,
      priority,
      currency_code,
      customer_tier,
      sales_person,
      lead_time,
      expiration_date,
      quoted_date,
      low_priority_date,
      moderate_priority_date,
      high_priority_date,
      subtotal,
      tax_amount,
      total_amount,
      include_tax,
      markup_percent,
      attachments,
      quotation_type,
      shipping_cost,
      shipping_cost_mode,
      certifications_charge,
      certifications_charge_mode,
      certifications_title,
      discount,
      discount_type,
      discount_value,
      rfq_id,
      use_material_formula_pricing,
    } = req.body;

    const customerId = Number(customer_id);
    if (!customerId) {
      return res.status(400).json({ message: "Customer ID is required" });
    }

    const customer = await customerRepo.findOneBy({ id: customerId });
    if (!customer) {
      return res.status(404).json({ message: "Customer not found" });
    }


    if (typeof customer_notes === "string" && Buffer.byteLength(customer_notes, "utf8") > 65000) {
      return res.status(400).json({
        message: "Notes are too long. Please shorten your notes and try again.",
      });
    }

    if (discount_type === "percent" && Number(discount_value) > 100) {
      return res.status(400).json({ message: "Discount cannot exceed 100%" });
    }

    const createIssueDate = quoted_date ? String(quoted_date).slice(0, 10) : "";
    const createExpiryDate = expiration_date ? String(expiration_date).slice(0, 10) : "";
    if (createIssueDate && createExpiryDate && createExpiryDate < createIssueDate) {
      return res.status(400).json({
        message: "Expiry Date must be on or after the Issue Date.",
      });
    }

    const isCustomNumber = Boolean(req.body.is_custom_number);
    const customQuotationNumber = (quotation_number || "").trim();
    if (customQuotationNumber && customQuotationNumber.length > 50) {
      return res.status(400).json({ message: "Quotation number is too long" });
    }

    const userId = (req as any).userId || null;
    const userRole = (req as any).userRole as string | undefined;

    // Values copied from the customer record (or set by the form) are not this user's edits.
    const createEditedKeys = quotationCreateEditedKeys(req.body, customer);
    const createCopiedKeys = quotationCopiedFromCustomerKeys(
      quotationWorkflowFieldSnapshot({ ...req.body, customer } as unknown as Quotation),
      customer
    );
    const workflowFindings: EditFinding[] = await checkEdit({
      entityType: "quotation",
      entityId: 0,
      changedKeys: createEditedKeys,
      userId,
    });
    const createLock = lockMessage("quotation", workflowFindings);
    if (createLock) return res.status(403).json({ code: "TAG_LOCKED", message: createLock });

    const actorName = await resolveActorName(userId, sales_person);

    const includeTax = include_tax !== undefined ? Boolean(include_tax) : false;
    const subtotalNum = subtotal !== undefined && subtotal !== null ? Number(subtotal) : 0;
    const rawItemsCreate = Array.isArray(req.body.items) ? req.body.items : (Array.isArray(req.body.quotation_items) ? req.body.quotation_items : []);
    const lineCountCreate = rawItemsCreate.length || 1;
    const createTotals = computeQuotationStoredTotals({
      subtotal: subtotalNum,
      includeTax,
      discount: discount !== undefined ? Number(discount) : 0,
      shippingCost: shipping_cost !== undefined ? Number(shipping_cost) : 0,
      certificationsCharge: certifications_charge !== undefined ? Number(certifications_charge) : 0,
      lineCount: lineCountCreate,
      shippingCostMode: shipping_cost_mode,
      certificationsChargeMode: certifications_charge_mode,
      taxAmountOverride:
        includeTax && tax_amount !== undefined && tax_amount !== null ? Number(tax_amount) : undefined,
    });
    const taxNum = createTotals.taxAmount;
    const totalNum =
      total_amount !== undefined && total_amount !== null
        ? Number(total_amount)
        : createTotals.totalAmount;

    let quotation: Quotation;
    try {
      quotation = await withCollisionRetry(async (attempt) => {
        return await AppDataSource.manager.transaction(async (txManager) => {
          const qRepo = txManager.getRepository(Quotation);
          const allocatedNumber = await allocateNextQuotationNumber({
            manager: txManager,
            requestedNumber: attempt === 1 ? customQuotationNumber : null,
            isCustom: isCustomNumber,
          });

          const q = qRepo.create({
            quotation_number: allocatedNumber,
            customer,
            customer_name,
            customer_phone,
            customer_email,
            customer_contact,
            customer_address,
            shipping_method,
            payment_terms,
            customer_notes,
            customer_po,
            status,
            priority,
            currency_code,
            customer_tier,
            sales_person,
            lead_time: lead_time ?? null,
            last_modified_by: actorName || sales_person || null,
            expiration_date,
            quoted_date,
            low_priority_date,
            moderate_priority_date,
            high_priority_date,
            quotation_type,
            subtotal: subtotal !== undefined ? Number(subtotal) : null,
            include_tax: includeTax,
            markup_percent: markup_percent !== undefined ? Number(markup_percent) : 0,
            tax_amount: taxNum,
            total_amount: totalNum,
            shipping_cost: shipping_cost !== undefined ? Number(shipping_cost) : 0,
            shipping_cost_mode: normalizeShippingCostMode(shipping_cost_mode),
            certifications_charge: certifications_charge !== undefined ? Number(certifications_charge) : 0,
            certifications_charge_mode: normalizeCertificationCostMode(certifications_charge_mode),
            certifications_title: certifications_title || null,
            discount: discount !== undefined ? Number(discount) : 0,
            discount_type: discount_type === "percent" ? "percent" : "amount",
            discount_value: discount_value !== undefined ? Number(discount_value) : 0,
            attachments: attachments ?? null,
            rfq_id: rfq_id ? Number(rfq_id) : null,
            use_material_formula_pricing:
              use_material_formula_pricing === true ||
              use_material_formula_pricing === "true"
                ? true
                : use_material_formula_pricing === false ||
                    use_material_formula_pricing === "false"
                  ? false
                  : defaultUseMaterialFormulaPricing(),
          });

          return await qRepo.save(q);
        });
      });
    } catch (allocErr: any) {
      if (allocErr.isCustomDuplicate || allocErr.message === "Quotation number already exists") {
        return res.status(400).json({ message: "Quotation number already exists" });
      }
      throw allocErr;
    }

    await broadcastQuotationNotification(quotation, "created", userId);

    // ✅ New Task Created Email Notification — include linkages and rich description
    try {
      const creator = userId ? await AppDataSource.getRepository(User).findOne({ where: { id: userId } }) : null;

      const relatedReferences: Array<{ type: string; label: string }> = [
        { type: "Quotation", label: quotation.quotation_number },
      ];

      const itemsList = req.body?.items || [];
      const itemsSummary = Array.isArray(itemsList)
        ? itemsList.map((i: any) => `${i.description || i.part_number || i.item_name || "Item"} (Qty: ${i.quantity || 1})`).join("; ")
        : "";

      const descParts: string[] = [];
      if (quotation.customer_name) descParts.push(`Customer: ${quotation.customer_name}`);
      if (quotation.customer_contact) descParts.push(`Contact: ${quotation.customer_contact}`);
      if (itemsSummary) descParts.push(`Items: ${itemsSummary}`);
      if (quotation.total_amount) descParts.push(`Total Value: £${Number(quotation.total_amount).toLocaleString("en-GB")}`);
      if (quotation.customer_notes) descParts.push(`Notes: ${quotation.customer_notes}`);

      const richDescription = descParts.length > 0 ? descParts.join(" • ") : "Quotation Created.";

      NewTaskNotificationService.scheduleNewTaskNotification({
        taskTitle: `New Quotation (${quotation.quotation_number})`,
        headerTitleLine1: "NEW QUOTATION",
        headerTitleLine2: "CREATED",
        headerSubtitle: "Summary of new quotation logged in MRP system.",
        priority: quotation.priority || "Medium",
        department: "Sales",
        createdBy: creator?.fullName || "Someone",
        assignedTo: "All Employees",
        dueDate: quotation.expiration_date || "N/A",
        status: quotation.status || "Draft",
        description: richDescription,
        relatedReferences,
      });
    } catch (err) {
      console.error("[NewTaskNotification] Error in createQuotation:", err);
    }

    if (customer_id || quotation.customer?.id) {
      await ensureCustomerActive(customer_id || quotation.customer?.id);
    }

    await logRecordHistory({
      recordType: "quotation",
      recordId: quotation.id,
      action: "created",
      userId,
      fallbackName: actorName || sales_person,
    });

    let workflowViolations: string[] = [];
    let workflowTransitions: string[] = [];
    try {
      const wf = await runWorkflowAfterSave({
        entityType: "quotation",
        entityId: quotation.id,
        changedFields: [],
        findings: workflowFindings,
        recordLabel: `Quotation ${quotation.quotation_number}`,
        userId,
        userRole,
        copiedKeys: createCopiedKeys,
        editedKeys: createEditedKeys,
      });
      workflowViolations = wf.violations;
      workflowTransitions = wf.transitions || [];
    } catch (wfErr) {
      console.warn("[Workflow] post-create failed", wfErr);
    }

    const refreshed = await quotationRepo.findOne({ where: { id: quotation.id } });

    res.status(201).json({
      message: "Quotation created successfully",
      quotation: refreshed || quotation,
      workflowViolations,
      workflowTransitions,
    });
  } catch (error: any) {
    console.error("Error creating quotation:", error);
    const sqlMessage = String(error?.sqlMessage || error?.message || "");
    if (
      error?.code === "ER_DATA_TOO_LONG" ||
      /Data too long for column 'customer_notes'/i.test(sqlMessage)
    ) {
      return res.status(400).json({
        message:
          "Notes are too long for the current database schema. Ask an admin to run migrations (ExpandCustomerNotesToText), then try again.",
        error: sqlMessage,
      });
    }
    res.status(500).json({ message: error?.message || "Internal Server Error" });
  }
};

/**
 * Create a new Draft quotation from selected pending lines on a Partially Won quote
 * (typically after the linked SO is completed). Copies customer + line qty/prices.
 */
export const createFromRemainingItems = async (req: Request, res: Response) => {
  try {
    const quotationId = Number(req.params.id);
    if (!quotationId) return res.status(400).json({ ok: false, message: "Invalid quotation ID" });

    const rawIds = req.body?.quotation_item_ids ?? req.body?.quotationItemIds ?? [];
    const quotationItemIds = Array.isArray(rawIds) ? rawIds.map(Number) : [];
    const userId = (req as any).userId || (req as any).user?.id || null;

    const result = await createFollowUpQuotationFromRemainingItems({
      sourceQuotationId: quotationId,
      quotationItemIds,
      actorUserId: userId,
    });

    return res.status(201).json({
      ok: true,
      message: `Created quotation ${result.quotation.quotation_number} from remaining items.`,
      quotation: result.quotation,
      items: result.items,
      source_quotation_id: result.sourceQuotationId,
      source_quotation_number: result.sourceQuotationNumber,
      moved_item_titles: result.movedItemTitles,
    });
  } catch (err: any) {
    const status = Number(err?.status) || 500;
    if (status < 500) {
      return res.status(status).json({ ok: false, message: err.message || "Request failed" });
    }
    console.error("[createFromRemainingItems] Error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to create follow-up quotation" });
  }
};

export const convertToSalesOrder = async (req: Request, res: Response) => {
  try {
    const quotationId = Number(req.params.id);
    if (!quotationId) return res.status(400).json({ message: "Invalid quotation ID" });

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const salesOrderRepo = AppDataSource.getRepository(SalesOrder);

    const quotation = await quotationRepo.findOne({
      where: { id: quotationId },
      relations: ["customer", "items"]
    });

    if (!quotation) return res.status(404).json({ message: "Quotation not found" });

    if (quotation.salesOrder) {
      return res.status(400).json({ message: "Quotation is already converted to a Sales Order" });
    }

    // Generate SO Number
    const rows = await AppDataSource.query(`SELECT sales_order_number FROM sales_orders`);
    let maxN = 0;
    for (const r of rows) {
      const m = String(r.sales_order_number || "").match(/\d+/);
      if (m) maxN = Math.max(maxN, parseInt(m[0], 10));
    }
    const soNumber = `SO-${String(maxN + 1).padStart(5, "0")}`;

    const newSo = salesOrderRepo.create({
      sales_order_number: soNumber,
      customer: quotation.customer,
      customer_name: quotation.customer_name,
      customer_phone: quotation.customer_phone,
      customer_email: quotation.customer_email,
      customer_address: quotation.customer_address,
      shipping_method: quotation.shipping_method,
      payment_terms: quotation.payment_terms,
      customer_notes: "",
      customer_po: quotation.customer_po,
      status: "Draft", // Automatically created from Won quotation
      priority: quotation.priority,
      currency_code: quotation.currency_code,
      customer_tier: quotation.customer_tier,
      sales_person: quotation.sales_person,
      subtotal: quotation.subtotal,
      tax_amount: quotation.tax_amount,
      total_amount: quotation.total_amount,
      include_tax: quotation.include_tax,
      shipping_cost: quotation.shipping_cost,
      shipping_cost_mode: quotation.shipping_cost_mode,
      certifications_charge: quotation.certifications_charge,
      certifications_charge_mode: quotation.certifications_charge_mode,
      certifications_title: quotation.certifications_title,
      markup_percent: quotation.markup_percent,
      discount: quotation.discount,
      discount_type: quotation.discount_type,
      discount_value: quotation.discount_value,
      attachments: quotation.attachments,
      quotation_id: quotation.id,
      use_material_formula_pricing: quotation.use_material_formula_pricing,
      items: (quotation.items || [])
        .filter((qi: any) => qi.item_subtitle !== "__ADDITIONAL_COST__")
        .map((qi: any) => {
          const qty = Number(qi.quantity) || 1;
          const unitPrice = Number(qi.price) || 0;
          const lineTotal =
            qi.total != null && qi.total !== ""
              ? Number(qi.total)
              : roundPdfMoney(unitPrice * qty);
          return {
            itemTitle: qi.item_title,
            itemSubtitle: qi.item_subtitle,
            price: unitPrice,
            quantity: qty,
            total: lineTotal,
            itemId: qi.itemId,
            is_subcontracted: qi.is_subcontracted,
            pricing_mode: qi.pricing_mode || (qi.is_subcontracted ? "subcon" : null),
            vendor_id: qi.vendor_id,
            quotation_item_id: qi.id,
            markup_pct:
              qi.markup_pct != null
                ? Number(qi.markup_pct)
                : quotation.markup_percent
                  ? Number(quotation.markup_percent)
                  : null,
            free_issue: qi.free_issue,
            free_issue_eta: qi.free_issue_eta,
            free_issue_components: qi.free_issue_components ?? null,
            lead_time: qi.lead_time || qi.leadTime || null,
          };
        })
    } as any);

    const savedSo = (await salesOrderRepo.save(newSo)) as unknown as SalesOrder;

    // Link back to quotation
    quotation.salesOrder = savedSo;
    await quotationRepo.save(quotation);

    const userId = (req as any).userId || null;
    await logRecordHistory({
      recordType: "sales_order",
      recordId: savedSo.id,
      action: "created",
      userId,
      fallbackName: "Converted from Quotation",
    });

    res.status(201).json({ ok: true, salesOrderId: savedSo.id });
  } catch (error: any) {
    console.error("Error converting quotation:", error);
    res.status(500).json({ message: error?.message || "Failed to convert" });
  }
};

export const getQuotationById = async (req: Request, res: Response) => {
  try {
    const quotationRepo = AppDataSource.getRepository(Quotation);
    const userId = (req as any).userId ? Number((req as any).userId) : null;

    let quotation = await quotationRepo.findOne({
      where: { id: Number(req.params.id) },
      relations: ["customer", "salesOrder", "items", "items.item", "items.vendor", "comments", "rfq"],
    });

    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    if (String(quotation.status || "").toLowerCase().trim() === "won") {
      let soId = Number(quotation.sales_order_id || quotation.salesOrder?.id || 0);
      if (!soId) {
        const linkedSo = await AppDataSource.getRepository(SalesOrder).findOne({
          where: { quotation_id: quotation.id },
          order: { id: "DESC" },
        });
        soId = linkedSo?.id ?? 0;
      }
      if (soId && (await completeWonQuotationForSalesOrder(soId))) {
        quotation =
          (await quotationRepo.findOne({
            where: { id: Number(req.params.id) },
            relations: ["customer", "salesOrder", "items", "items.item", "items.vendor", "comments", "rfq"],
          })) || quotation;
      }
    }

    // Fetch reactions for all comments
    const commentIds = (quotation.comments || []).map(c => c.id);

    let reactionsByNote: Record<number, any[]> = {};
    let myReactionsByNote: Record<number, string[]> = {};

    if (commentIds.length > 0) {
      const reactionsRows = await AppDataSource.query(
        `SELECT note_id, emoji, COUNT(*) as count
         FROM internal_note_reactions
         WHERE note_id IN (?) AND note_type = 'quotation'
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
           WHERE note_id IN (?) AND note_type = 'quotation' AND user_id = ?`,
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
       WHERE inr.note_id IN (?) AND inr.note_type = 'quotation'`,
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

    const userRepo = AppDataSource.getRepository(User);
    let creator: User | null = null;
    if (quotation.sales_person) {
      creator = await userRepo
        .createQueryBuilder("u")
        .where("LOWER(u.fullName) = LOWER(:name)", { name: quotation.sales_person })
        .select(["u.fullName", "u.profileImage", "u.avatarPresetId"])
        .getOne();
    }

    const qiIds = (quotation.items || [])
      .map((item: any) => (item.id != null ? Number(item.id) : null))
      .filter((x: number | null): x is number => x != null);
    const alreadyOnSoIds = new Set<number>();
    if (qiIds.length > 0) {
      const linkedRows: Array<{ quotation_item_id: number }> = await AppDataSource.query(
        `SELECT DISTINCT quotation_item_id FROM sales_order_items WHERE quotation_item_id IN (?)`,
        [qiIds]
      );
      for (const row of linkedRows || []) {
        const n = Number(row.quotation_item_id);
        if (Number.isFinite(n)) alreadyOnSoIds.add(n);
      }
    }

    const plainQuotation: any = {
      ...quotation,
      salesPersonAvatarUrl: creator?.profileImage ?? undefined,
      salesPersonAvatarPresetId: creator?.avatarPresetId ?? undefined,
      comments: (quotation.comments || []).map((comment: any) => {
        const { quotation: _ignored, ...rest } = comment;
        return {
          ...rest,
          reactions: reactionsByNote[comment.id] || [],
          myReactions: myReactionsByNote[comment.id] || [],
          readBy: readsByComment[comment.id] || []
        };
      }),
      items: await (async () => {
        const livePricingAdjustments: Array<{
          lineId: number;
          itemId: number | null;
          storedTotal: number;
          liveTotal: number;
        }> = [];
        const useFormulaPricing = Boolean(quotation.use_material_formula_pricing);
        const applyLiveCalculatorPricing = shouldLiveRecalculateCalculatorQuotationLines(quotation);
        const rows = await Promise.all(
          (quotation.items || []).map(async (item: any) => {
            const { quotation: _ignored, ...rest } = item;
            const catalog = item.item;
            const storedPrice = Number(rest.price ?? 0);
            const storedTotal = Number(rest.total ?? 0);
            const base = {
              ...rest,
              alreadyOnSalesOrder: alreadyOnSoIds.has(Number(item.id)),
              temp_bom: rest.temp_bom ?? catalog?.temp_bom ?? null,
              item: catalog
                ? {
                    ...catalog,
                    itemImage: catalog.itemImage ?? null,
                    attachments: catalog.attachments ?? null,
                  }
                : catalog,
            };
            // Formula flag, frozen won lines, or terminal quote: keep stored totals.
            if (
              useFormulaPricing ||
              quotationLineLivePricingFrozen(String(quotation.status || ""), base) ||
              !applyLiveCalculatorPricing
            ) {
              return base;
            }
            try {
              const live = await liveCalculatorLineAmounts(base);
              if (!live) return base;
              if (Math.abs(storedTotal - live.total) >= 0.01) {
                livePricingAdjustments.push({
                  lineId: Number(item.id),
                  itemId: base.itemId != null ? Number(base.itemId) : null,
                  storedTotal,
                  liveTotal: live.total,
                });
              }
              const adjusted =
                Math.abs(storedTotal - live.total) >= 0.01
                  ? { stored_price: storedPrice, stored_total: storedTotal }
                  : {};
              return {
                ...base,
                price: live.price,
                total: live.total,
                setupCost: live.setupCost,
                firstOffCost: live.firstOffCost,
                unitRuntimeCost: live.unitRuntimeCost,
                unitBomCost: live.unitBomCost,
                ...adjusted,
              };
            } catch (err) {
              console.warn("[Quotation] live calculator pricing failed for line", item.id, err);
              return base;
            }
          })
        );
        if (livePricingAdjustments.length > 0) {
          console.log(
            `[QuotationLoad] GET id=${quotation.id} calculator lines adjusted (DB→live, save to persist):`,
            livePricingAdjustments
          );
        }
        return rows;
      })(),
    };

    const linkedSalesOrder = await resolveSalesOrderForQuotation(quotation);
    plainQuotation.salesOrder = linkedSalesOrder
      ? { id: linkedSalesOrder.id, sales_order_number: linkedSalesOrder.sales_order_number, status: linkedSalesOrder.status }
      : null;

    const linkSalesOrderId = linkedSalesOrder?.id ?? quotation.sales_order_id ?? null;
    const linkage = await resolveQuotationLinkage(linkSalesOrderId);
    plainQuotation.linked_jobs = linkage.linkedJobs;
    plainQuotation.linked_purchase_orders = linkage.linkedPurchaseOrders;

    return res.status(200).json({
      message: "Quotation fetched successfully",
      quotation: plainQuotation,
    });
  } catch (error: any) {
    try {
      const quotationRepo = AppDataSource.getRepository(Quotation);
      const fallback = await quotationRepo.findOne({
        where: { id: Number(req.params.id) },
        relations: ["customer", "items", "items.item", "items.item.vendor"],
      });

      if (!fallback) {
        return res.status(404).json({ message: "Quotation not found" });
      }

      const plainQuotation: any = {
        ...fallback,
        comments: [],
        items: (fallback.items || []).map((item: any) => {
          const { quotation: _ignored, ...rest } = item;
          return rest;
        }),
      };

      const linkSalesOrderId = fallback.salesOrder?.id ?? fallback.sales_order_id ?? null;
      const linkage = await resolveQuotationLinkage(linkSalesOrderId);
      plainQuotation.linked_jobs = linkage.linkedJobs;
      plainQuotation.linked_purchase_orders = linkage.linkedPurchaseOrders;

      return res.status(200).json({
        message: "Quotation fetched successfully",
        quotation: plainQuotation,
      });
    } catch (fallbackError: any) {
      console.error("Error fetching quotation:", error);
      console.error("Fallback fetch error:", fallbackError);
      const errMsg = String(fallbackError?.message || error?.message || "");
      const hint =
        errMsg.includes("subcontract_document") ||
          errMsg.includes("pricing_mode") ||
          errMsg.includes("free_issue_components") ||
          errMsg.includes("documents")
          ? "Database migration required — run: npm run db:migrate"
          : undefined;
      return res.status(500).json({
        message: hint || "Internal Server Error",
        error: errMsg,
      });
    }
  }
};


export const updateQuotation = async (req: Request, res: Response) => {
  try {
    const quotationRepo = AppDataSource.getRepository(Quotation);
    const customerRepo = AppDataSource.getRepository(Customer);
    const id = Number(req.params.id);

    const quotation = await quotationRepo.findOne({
      where: { id },
      relations: ["customer"],
    });

    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    const userId = (req as any).userId || null;
    const userRole = (req as any).userRole as string | undefined;
    const workflowBefore = quotationWorkflowFieldSnapshot(quotation);
    const headerBefore = snapshotQuotationHeader(quotation);

    const previousStatus = String(quotation.status || "").toLowerCase();

    const restrictedStatuses = ["completed", "lost", "rejected"];
    if (restrictedStatuses.includes(previousStatus)) {
      const requestedStatus =
        req.body?.status !== undefined
          ? String(req.body.status).toLowerCase().trim()
          : previousStatus;
      // Re-open only when intentionally leaving a terminal status (e.g. history restore → Pending).
      const reopening =
        requestedStatus !== previousStatus && !restrictedStatuses.includes(requestedStatus);
      if (!reopening) {
        return res.status(422).json({ message: `Cannot edit a quotation that is already ${previousStatus}.` });
      }
    }

    // Won quotations are locked for further edits (same as completed/lost/rejected for status safety).
    // Status itself is already won — disallow most field churn via frontend isCompletelyLocked;
    // still allow save if needed but block illegal status transitions below.

    if (req.body?.status !== undefined) {
      const { isQuotationStatusTransitionAllowed } = await import("../services/quotationWonSalesOrderSync");
      const transition = isQuotationStatusTransitionAllowed(previousStatus, String(req.body.status));
      if (!transition.ok) {
        return res.status(400).json({ message: transition.message || "Invalid status transition." });
      }
    }

    const {
      quotation_number,
      customer_id,
      customer_name,
      customer_phone,
      customer_email,
      customer_contact,
      customer_address,
      shipping_method,
      payment_terms,
      customer_notes,
      customer_po,
      status,
      sales_order_id,
      priority,
      currency_code,
      customer_tier,
      sales_person,
      lead_time,
      expiration_date,
      quoted_date,
      low_priority_date,
      moderate_priority_date,
      high_priority_date,
      subtotal,
      tax_amount,
      total_amount,
      include_tax,
      markup_percent,
      attachments,
      quotation_type,
      shipping_cost,
      shipping_cost_mode,
      certifications_charge,
      certifications_charge_mode,
      certifications_title,
      discount,
      discount_type,
      discount_value,
      rfq_id,
      use_material_formula_pricing,
    } = req.body;

    if (quotation_number !== undefined && quotation_number !== null) {
      const trimmed = String(quotation_number).trim();
      if (trimmed.length > 50) {
        return res.status(400).json({ message: "Quotation number is too long" });
      }
      if (trimmed !== quotation.quotation_number) {
        const taken = await quotationRepo.findOne({ where: { quotation_number: trimmed } });
        if (taken && Number(taken.id) !== Number(quotation.id)) {
          return res.status(400).json({ message: "Quotation number already in use" });
        }
        quotation.quotation_number = trimmed;
      }
    }

    if (customer_id) {
      const customer = await customerRepo.findOneBy({ id: customer_id });
      if (!customer) {
        return res.status(404).json({ message: "Customer not found" });
      }
      quotation.customer = customer;
    }

    if (rfq_id !== undefined) {
      quotation.rfq_id = rfq_id ? Number(rfq_id) : null;
    }

    const assign = (key: keyof Quotation, value: any) => {
      if (value !== undefined) (quotation as any)[key] = value;
    };

    assign("customer_name", customer_name);
    assign("customer_phone", customer_phone);
    assign("customer_email", customer_email);
    assign("customer_contact", customer_contact);
    assign("customer_address", customer_address);
    assign("shipping_method", shipping_method);
    assign("payment_terms", payment_terms);
    if (typeof customer_notes === "string" && Buffer.byteLength(customer_notes, "utf8") > 65000) {
      return res.status(400).json({
        message: "Notes are too long. Please shorten your notes and try again.",
      });
    }

    const nextDiscountType =
      discount_type !== undefined
        ? discount_type === "percent"
          ? "percent"
          : "amount"
        : quotation.discount_type || "amount";
    const nextDiscountValue =
      discount_value !== undefined ? Number(discount_value) : Number(quotation.discount_value || 0);
    if (nextDiscountType === "percent" && nextDiscountValue > 100) {
      return res.status(400).json({ message: "Discount cannot exceed 100%" });
    }

    assign("customer_notes", customer_notes);
    assign("customer_po", customer_po);
    if (status !== undefined) {
      const newStatus = String(status).toLowerCase().trim();
      const transition = isQuotationStatusTransitionAllowed(previousStatus, newStatus);
      if (!transition.ok) {
        return res.status(422).json({ message: transition.message || "Invalid status transition." });
      }
      if (
        newStatus !== previousStatus &&
        (newStatus === "won" || newStatus === "partially won")
      ) {
        const itemRepo = AppDataSource.getRepository(QuotationItem);
        const quoteItems = await itemRepo.find({
          where: { quotation: { id: quotation.id } },
        });
        const productItems = quoteItems.filter(
          (row) => String(row.item_subtitle || "") !== "__ADDITIONAL_COST__"
        );
        if (productItems.length === 0) {
          return res.status(422).json({
            message: "Add at least one item before marking this quotation as Won.",
          });
        }
        const readiness = assertQuotationReadyForWonStatus(quoteItems, newStatus, quotation);
        if (readiness.ok === false) {
          return res.status(422).json({ message: readiness.message });
        }
      }
      if (newStatus !== previousStatus) {
        quotation.auto_status_enabled = false;
      }
      assign("status", status);
    }
    if (sales_order_id !== undefined) quotation.sales_order_id = sales_order_id ? Number(sales_order_id) : null;
    assign("priority", priority);
    assign("currency_code", currency_code);
    assign("customer_tier", customer_tier);
    assign("sales_person", sales_person);
    assign("lead_time", lead_time);
    assign("expiration_date", expiration_date);
    assign("quoted_date", quoted_date);
    {
      const issueDate = String(quotation.quoted_date || "").slice(0, 10);
      const expiryDate = String(quotation.expiration_date || "").slice(0, 10);
      if (issueDate && expiryDate && expiryDate < issueDate) {
        return res.status(400).json({
          message: "Expiry Date must be on or after the Issue Date.",
        });
      }
    }
    assign("low_priority_date", low_priority_date);
    assign("moderate_priority_date", moderate_priority_date);
    assign("high_priority_date", high_priority_date);
    assign("quotation_type", quotation_type);
    if (subtotal !== undefined) quotation.subtotal = Number(subtotal);
    if (include_tax !== undefined) (quotation as any).include_tax = Boolean(include_tax);
    if (markup_percent !== undefined) (quotation as any).markup_percent = Number(markup_percent);
    if (attachments !== undefined) quotation.attachments = attachments ?? null;
    if (shipping_cost !== undefined) quotation.shipping_cost = Number(shipping_cost);
    if (shipping_cost_mode !== undefined) {
      quotation.shipping_cost_mode = normalizeShippingCostMode(shipping_cost_mode);
    }
    if (certifications_charge !== undefined) quotation.certifications_charge = Number(certifications_charge);
    if (certifications_charge_mode !== undefined) {
      quotation.certifications_charge_mode = normalizeCertificationCostMode(certifications_charge_mode);
    }
    if (certifications_title !== undefined) quotation.certifications_title = certifications_title || null;
    if (discount !== undefined) quotation.discount = Number(discount);
    if (discount_type !== undefined) quotation.discount_type = discount_type === "percent" ? "percent" : "amount";
    if (discount_value !== undefined) quotation.discount_value = Number(discount_value);
    // Explicit upgrade only — never silently flip legacy quotes to formula pricing.
    if (use_material_formula_pricing !== undefined) {
      quotation.use_material_formula_pricing = Boolean(
        use_material_formula_pricing === true || use_material_formula_pricing === "true"
      );
    }

    const includeTax =
      include_tax !== undefined ? Boolean(include_tax) : Boolean((quotation as any).include_tax);
    const lineCountUpdate = Array.isArray(req.body.items)
      ? req.body.items.length
      : Array.isArray(req.body.quotation_items)
        ? req.body.quotation_items.length
        : undefined;
    const totals = computeQuotationStoredTotals({
      subtotal: Number(quotation.subtotal || 0),
      includeTax,
      discount: Number(quotation.discount || 0),
      shippingCost: Number(quotation.shipping_cost || 0),
      certificationsCharge: Number(quotation.certifications_charge || 0),
      lineCount: lineCountUpdate,
      shippingCostMode: quotation.shipping_cost_mode,
      certificationsChargeMode: quotation.certifications_charge_mode,
      taxAmountOverride:
        includeTax && tax_amount !== undefined && tax_amount !== null ? Number(tax_amount) : undefined,
    });
    quotation.tax_amount = totals.taxAmount;
    quotation.total_amount =
      total_amount !== undefined && total_amount !== null
        ? Number(total_amount)
        : totals.totalAmount;

    if (req.body.auto_status_enabled === false) {
      quotation.auto_status_enabled = false;
    }

    const actorName = await resolveActorName(userId, sales_person || quotation.sales_person);
    if (actorName) quotation.last_modified_by = actorName;

    // Details that now match the chosen customer were filled in by picking it, not typed:
    // they pass a tag lock, and the owning tag is asked to check them.
    const workflowAfter = quotationWorkflowFieldSnapshot(quotation);
    const workflowChanged = changedSnapshotKeys(workflowBefore, workflowAfter);
    const copiedFromCustomer = new Set(quotationCopiedFromCustomerKeys(workflowAfter, quotation.customer));
    const updateCopiedKeys = workflowChanged.filter((k) => copiedFromCustomer.has(k));
    const updateEditedKeys = workflowChanged.filter((k) => !copiedFromCustomer.has(k));
    const workflowFindings = await checkEdit({
      entityType: "quotation",
      entityId: quotation.id,
      changedKeys: updateEditedKeys,
      userId,
    });
    const updateLock = lockMessage("quotation", workflowFindings);
    if (updateLock) return res.status(403).json({ code: "TAG_LOCKED", message: updateLock });

    await quotationRepo.save(quotation);

    const savedStatus = String(quotation.status || "").toLowerCase().trim();
    if (savedStatus === "won") {
      try {
        const { syncWonManualQuotationItemsToCatalog } = await import(
          "../services/manualLineCatalogService"
        );
        await syncWonManualQuotationItemsToCatalog(quotation.id);
      } catch (syncErr) {
        console.warn("[Quotation] Manual line catalog sync failed:", (syncErr as Error)?.message);
      }
    } else if (savedStatus === "partially won") {
      try {
        const { releaseDraftCatalogForPendingQuotationLines } = await import(
          "../services/manualLineCatalogService"
        );
        await releaseDraftCatalogForPendingQuotationLines(quotation.id);
      } catch (syncErr) {
        console.warn("[Quotation] Pending line catalog cleanup failed:", (syncErr as Error)?.message);
      }
    }

    let wonSalesOrderSync: Awaited<ReturnType<typeof applyQuotationWonSalesOrderSync>> | null = null;
    const shouldSyncWonLinesToSo =
      savedStatus === "partially won" ||
      (previousStatus === "partially won" && savedStatus === "won");
    if (shouldSyncWonLinesToSo) {
      try {
        console.log(
          `[QO→SO] ${new Date().toISOString()} quotation-update:trigger-sync`,
          JSON.stringify({
            quotationId: quotation.id,
            previousStatus,
            savedStatus,
          })
        );
        wonSalesOrderSync = await applyQuotationWonSalesOrderSync(quotation.id);
        console.log(
          `[QO→SO] ${new Date().toISOString()} quotation-update:sync-result`,
          JSON.stringify({ quotationId: quotation.id, wonSalesOrderSync })
        );
        // Completed SO with leftovers: keep Partially Won — do not leave status as Won.
        if (previousStatus === "partially won" && savedStatus === "won" && wonSalesOrderSync?.action === "keep_partial_prompt_new_so") {
          quotation.status = "partially won";
          await quotationRepo.save(quotation);
        }
      } catch (syncErr) {
        console.error("[Quotation] Won sales-order sync failed:", syncErr);
      }
    }

    if (String(quotation.status || "").toLowerCase().trim() === "won") {
      try {
        let soId = Number(quotation.sales_order_id || 0);
        if (!soId) {
          const linkedSo = await AppDataSource.getRepository(SalesOrder).findOne({
            where: { quotation_id: quotation.id },
            order: { id: "DESC" },
          });
          soId = linkedSo?.id ?? 0;
        }
        if (soId) await completeWonQuotationForSalesOrder(soId);
      } catch (completeErr) {
        console.error("[Quotation] Complete won quotation after sales order failed:", completeErr);
      }
    }

    if (status !== undefined) {
      await syncContractsForQuotationRejection(quotation.id, String(quotation.status || ""));
    }

    if (customer_id || quotation.customer?.id) {
      await ensureCustomerActive(customer_id || quotation.customer?.id);
    }

    await broadcastQuotationNotification(quotation, "updated", userId);
    await logRecordHistory({
      recordType: "quotation",
      recordId: quotation.id,
      action: "updated",
      userId,
      fallbackName: actorName || sales_person || quotation.sales_person,
    });

    let workflowViolations: string[] = [];
    let workflowTransitions: string[] = [];
    try {
      const wf = await runWorkflowAfterSave({
        entityType: "quotation",
        entityId: quotation.id,
        changedFields: [],
        findings: workflowFindings,
        recordLabel: `Quotation ${quotation.quotation_number}`,
        userId,
        userRole,
        copiedKeys: updateCopiedKeys,
        editedKeys: updateEditedKeys,
      });
      workflowViolations = wf.violations;
      workflowTransitions = wf.transitions || [];
    } catch (wfErr) {
      console.warn("[Workflow] post-update failed", wfErr);
    }

    const refreshed = await quotationRepo.findOne({ where: { id: quotation.id } });
    const headerDiffs = diffQuotationHeaderFields(headerBefore, refreshed || quotation);
    if (headerDiffs.length) {
      await logQuotationItemEditHistory({
        quotationId: quotation.id,
        diffs: headerDiffs,
        updatedBy: actorName || quotation.sales_person || null,
        updatedByUserId: userId,
      });
    }

    return res.status(200).json({
      message: "Quotation updated successfully",
      quotation: refreshed || quotation,
      workflowViolations,
      workflowTransitions,
      wonSalesOrderSync,
    });
  } catch (error: any) {
    console.error("Error updating quotation:", error);
    const sqlMessage = String(error?.sqlMessage || error?.message || "");
    if (
      error?.code === "ER_DATA_TOO_LONG" ||
      /Data too long for column 'customer_notes'/i.test(sqlMessage)
    ) {
      return res.status(400).json({
        message:
          "Notes are too long for the current database schema. Ask an admin to run migrations (ExpandCustomerNotesToText), then try again.",
        error: sqlMessage,
      });
    }
    return res.status(500).json({
      message: "Internal Server Error",
      error: error.message,
    });
  }
};

export const getQuotationItemEditHistory = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ ok: false, message: "Invalid quotation id" });
    const versions = await listQuotationEditHistory(id);
    return res.json({ ok: true, versions });
  } catch (err: any) {
    console.error("[QuotationController] getQuotationItemEditHistory error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load edit history" });
  }
};

export const restoreQuotationItemEditHistory = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const versionGroupId = String(req.body?.versionGroupId || "").trim();
    if (!id || !versionGroupId) {
      return res.status(400).json({ ok: false, message: "quotation id and versionGroupId are required" });
    }
    const userId = (req as any).userId || null;
    const actorName = await resolveActorName(userId, null);
    const result = await restoreQuotationEditVersion({
      quotationId: id,
      versionGroupId,
      updatedBy: actorName,
      updatedByUserId: userId,
    });
    if (result.ok === false) {
      return res.status(422).json({ ok: false, message: result.message });
    }
    const quotation = await AppDataSource.getRepository(Quotation).findOne({
      where: { id },
      relations: ["items"],
    });
    return res.json({ ok: true, restored: result.restored, quotation });
  } catch (err: any) {
    console.error("[QuotationController] restoreQuotationItemEditHistory error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to restore version" });
  }
};

/** Log that a history version was applied to the form (draft restore → Activity "Restored …"). */
export const markQuotationItemEditHistoryRestored = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const versionGroupId = String(req.body?.versionGroupId || "").trim();
    if (!id || !versionGroupId) {
      return res.status(400).json({ ok: false, message: "quotation id and versionGroupId are required" });
    }
    const userId = (req as any).userId || null;
    const actorName = await resolveActorName(userId, null);
    const result = await logQuotationRestoreApplied({
      quotationId: id,
      versionGroupId,
      updatedBy: actorName,
      updatedByUserId: userId,
    });
    if (result.ok === false) {
      return res.status(422).json({ ok: false, message: result.message });
    }
    const versions = await listQuotationEditHistory(id);
    return res.json({ ok: true, logged: result.logged, versions });
  } catch (err: any) {
    console.error("[QuotationController] markQuotationItemEditHistoryRestored error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to log restore" });
  }
};

export const getAllQuotations = async (req: Request, res: Response) => {
  try {
    const quotationRepo = AppDataSource.getRepository(Quotation);
    const userRepo = AppDataSource.getRepository(User);
    const quotations = await quotationRepo.find({
      relations: ["customer", "items", "items.item", "items.vendor", "salesOrder"],
      order: { id: "DESC" },
    });

    const salesPersonNames = [...new Set(quotations.map((q) => q.sales_person).filter((s): s is string => Boolean(s)))];
    const salesPeople = salesPersonNames.length > 0 ? await userRepo.find({
      where: { fullName: In(salesPersonNames) },
      select: ["id", "fullName", "profileImage", "avatarPresetId"],
    }) : [];
    const salesPersonMap = new Map(salesPeople.map((u) => [u.fullName, u]));

    const quotationIds = quotations.map((q) => q.id).filter((id) => typeof id === "number" && id > 0);
    const soRepo = AppDataSource.getRepository(SalesOrder);
    let allSosWithQid: SalesOrder[] = [];
    try {
      if (quotationIds.length > 0) {
        for (let i = 0; i < quotationIds.length; i += 400) {
          const idChunk = quotationIds.slice(i, i + 400);
          allSosWithQid.push(
            ...(await soRepo.find({
              where: { quotation_id: In(idChunk) },
              select: ["id", "sales_order_number", "quotation_id", "status"],
            }))
          );
        }
      }
    } catch (soErr) {
      console.warn("[Quotations] Linked sales-order lookup fell back to full scan:", soErr);
      allSosWithQid = await soRepo.find({
        select: ["id", "sales_order_number", "quotation_id", "status"],
      });
    }
    const soByQuotationIdMap = new Map<number, any>();
    for (const so of allSosWithQid) {
      if (so.quotation_id) {
        soByQuotationIdMap.set(so.quotation_id, { id: so.id, sales_order_number: so.sales_order_number, status: so.status });
      }
    }

    const enriched = quotations.map((q) => {
      const creator = q.sales_person ? salesPersonMap.get(q.sales_person) : undefined;
      const tokens = (q.items || []).map(i => `${i.item?.itemName || ''} ${i.item?.itemId || ''}`).join(" ");
      const resolvedSo = q.salesOrder || soByQuotationIdMap.get(q.id) || null;
      return {
        ...q,
        salesOrder: resolvedSo,
        sales_order_id: resolvedSo?.id ?? q.sales_order_id ?? null,
        _itemSearchText: tokens,
        salesPersonAvatarUrl: creator?.profileImage ?? undefined,
        salesPersonAvatarPresetId: creator?.avatarPresetId ?? undefined,
      };
    });

    return res.status(200).json({
      message: "All quotations fetched successfully",
      quotations: enriched,
    });
  } catch (error: any) {
    console.error("Error fetching quotations:", error);
    return res.status(500).json({
      message: "Internal Server Error",
      error: error.message,
    });
  }
};

export const linkQuotationToSalesOrder = async (req: Request, res: Response) => {
  try {
    const quotationRepo = AppDataSource.getRepository(Quotation);
    const quotationId = Number(req.params.id);
    const { sales_order_id } = req.body;
    const transferItems = req.body?.transfer_items !== false;
    const quotationItemIds: number[] | null = Array.isArray(req.body?.quotation_item_ids)
      ? req.body.quotation_item_ids.map((x: any) => Number(x)).filter((n: number) => !Number.isNaN(n))
      : null;

    const quotation = await quotationRepo.findOne({
      where: { id: quotationId },
      relations: ["items"],
    });
    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    const prevSalesOrderId = quotation.sales_order_id;
    const newSalesOrderId =
      sales_order_id === null || sales_order_id === undefined || sales_order_id === ""
        ? null
        : Number(sales_order_id);

    // Explicit unlink — quotation may only ever point at one SO
    if (newSalesOrderId === null) {
      const unlinkResult = await AppDataSource.manager.transaction((manager) =>
        unlinkQuotationFromSalesOrder(manager, quotationId)
      );
      const userId = (req as any).userId || null;
      try {
        await logQuotationManualSalesOrderLink({
          quotationId,
          userId,
          linked: false,
          salesOrderId: unlinkResult.salesOrderId ?? prevSalesOrderId ?? null,
        });
      } catch {
        /* ignore audit failure */
      }
      const updated = await quotationRepo.findOne({
        where: { id: quotationId },
        relations: ["customer", "salesOrder", "items"],
      });
      return res.status(200).json({
        message:
          unlinkResult.removedCount > 0
            ? `Quotation unlinked. Removed ${unlinkResult.removedCount} item(s) from the sales order.`
            : "Quotation unlinked from Sales Order successfully",
        quotation: updated,
        itemsRemoved: unlinkResult.removedCount,
        removedItemIds: unlinkResult.removedItemIds,
        salesOrderId: unlinkResult.salesOrderId,
      });
    }

    if (Number.isNaN(newSalesOrderId)) {
      return res.status(400).json({ message: "Valid sales_order_id is required" });
    }

    // A quotation can only be linked to one sales order at a time
    if (prevSalesOrderId && Number(prevSalesOrderId) !== Number(newSalesOrderId)) {
      return res.status(400).json({
        message: `This quotation is already linked to sales order #${prevSalesOrderId}. Unlink it first before linking to a different sales order.`,
      });
    }

    const soRepo = AppDataSource.getRepository(SalesOrder);

    let transferSummary: {
      addedCount: number;
      inventoryChecks: any[];
      salesOrder: SalesOrder | null;
    } | null = null;

    await AppDataSource.manager.transaction(async (manager) => {
      const qRepo = manager.getRepository(Quotation);
      const sRepo = manager.getRepository(SalesOrder);
      const managedQuote = await qRepo.findOne({
        where: { id: quotationId },
        relations: ["items"],
      });
      if (!managedQuote) throw new Error("Quotation not found");

      managedQuote.sales_order_id = newSalesOrderId;
      await qRepo.save(managedQuote);

      const so = await sRepo.findOne({
        where: { id: newSalesOrderId },
        relations: ["items"],
      });
      if (!so) throw Object.assign(new Error("Sales Order not found"), { status: 404 });

      if (!so.quotation_id) {
        so.quotation_id = quotationId;
        await sRepo.save(so);
      }

      if (transferItems) {
        const shipped = String(so.shipped_status || "").toLowerCase().replace(/\s+/g, "_");
        const status = String(so.status || "").toLowerCase().replace(/\s+/g, "_");
        if (shipped === "shipped" || status === "cancelled") {
          throw Object.assign(
            new Error("Cannot transfer quotation items onto a shipped or cancelled sales order."),
            { status: 400 }
          );
        }

        const result = await transferQuotationItemsToSalesOrder(
          manager,
          so,
          managedQuote,
          quotationItemIds
        );
        transferSummary = {
          addedCount: result.addedItems.length,
          inventoryChecks: result.inventoryChecks,
          salesOrder: so,
        };
      }
    });

    const updated = await quotationRepo.findOne({
      where: { id: quotationId },
      relations: ["customer", "salesOrder", "items"],
    });

    const linkSalesOrderId = updated?.salesOrder?.id ?? updated?.sales_order_id ?? null;
    const linkage = await resolveQuotationLinkage(linkSalesOrderId);

    const userId = (req as any).userId || null;
    if (linkSalesOrderId && transferSummary && (transferSummary as any).addedCount > 0) {
      try {
        await logRecordHistory({
          recordType: "sales-order",
          recordId: linkSalesOrderId,
          action: "updated",
          userId,
        });
      } catch {
        /* ignore */
      }
    }

    const refreshedSo =
      linkSalesOrderId
        ? await soRepo.findOne({ where: { id: linkSalesOrderId }, relations: ["items"] })
        : null;

    try {
      await logQuotationManualSalesOrderLink({
        quotationId,
        userId,
        linked: true,
        salesOrderId: linkSalesOrderId,
        salesOrderNumber: refreshedSo?.sales_order_number ?? null,
      });
    } catch {
      /* ignore audit failure */
    }

    return res.status(200).json({
      message:
        transferSummary && (transferSummary as any).addedCount > 0
          ? `Quotation linked and ${(transferSummary as any).addedCount} item(s) added to the sales order with quotation pricing.`
          : "Quotation linked to Sales Order successfully",
      quotation: {
        ...updated,
        linked_jobs: linkage.linkedJobs,
        linked_purchase_orders: linkage.linkedPurchaseOrders,
      },
      salesOrder: refreshedSo,
      itemsTransferred: (transferSummary as any)?.addedCount ?? 0,
      inventoryChecks: (transferSummary as any)?.inventoryChecks ?? [],
    });
  } catch (error: any) {
    console.error("Error linking quotation:", error);
    const status = Number(error?.status) === 400 || Number(error?.status) === 404 ? Number(error.status) : 500;
    return res.status(status).json({
      message: error.message || "Internal Server Error",
      error: error.message,
    });
  }
};

/** Unlink quotation from its sales order and remove transferred SO lines. */
export const unlinkQuotationSalesOrder = async (req: Request, res: Response) => {
  try {
    const quotationId = Number(req.params.id);
    if (Number.isNaN(quotationId)) {
      return res.status(400).json({ message: "Invalid quotation id" });
    }

    const result = await AppDataSource.manager.transaction((manager) =>
      unlinkQuotationFromSalesOrder(manager, quotationId)
    );

    const userId = (req as any).userId || null;
    try {
      await logQuotationManualSalesOrderLink({
        quotationId,
        userId,
        linked: false,
        salesOrderId: result.salesOrderId ?? null,
      });
    } catch {
      /* ignore audit failure */
    }

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const updated = await quotationRepo.findOne({
      where: { id: quotationId },
      relations: ["customer", "salesOrder", "items"],
    });

    return res.status(200).json({
      ok: true,
      message:
        result.removedCount > 0
          ? `Quotation unlinked. Removed ${result.removedCount} item(s) from the sales order.`
          : "Quotation unlinked from Sales Order successfully",
      quotation: updated,
      itemsRemoved: result.removedCount,
      removedItemIds: result.removedItemIds,
      salesOrderId: result.salesOrderId,
    });
  } catch (error: any) {
    console.error("Error unlinking quotation:", error);
    const status = Number(error?.status) === 400 || Number(error?.status) === 404 ? Number(error.status) : 500;
    return res.status(status).json({
      ok: false,
      message: error.message || "Failed to unlink quotation",
    });
  }
};

export const deleteQuotation = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid quotation id" });
    }

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const quotation = await quotationRepo.findOne({ where: { id } });
    if (!quotation) {
      return res.status(404).json({ ok: false, message: "Quotation not found" });
    }

    const linkedSalesOrder = await AppDataSource.getRepository(SalesOrder)
      .createQueryBuilder("so")
      .select(["so.id", "so.sales_order_number"])
      .where("so.quotation_id = :qid", { qid: id })
      .orWhere(
        quotation.sales_order_id != null ? "so.id = :soid" : "1 = 0",
        quotation.sales_order_id != null ? { soid: quotation.sales_order_id } : {}
      )
      .getOne();

    if (linkedSalesOrder) {
      const soLabel = linkedSalesOrder.sales_order_number || `#${linkedSalesOrder.id}`;
      return res.status(400).json({
        ok: false,
        message: `This quotation cannot be deleted because Sales Order ${soLabel} exists for this quotation. Delete that sales order first (only when it has no jobs).`,
      });
    }

    await quotationRepo.remove(quotation);
    await deleteRecordTasks("quotation", id).catch((err) => console.warn("[Workflow] task cleanup failed", err));

    const userId = (req as any).userId || null;
    await broadcastQuotationNotification(quotation, "deleted", userId);
    await logRecordHistory({
      recordType: "quotation",
      recordId: id,
      action: "deleted",
      userId,
      summary: `Deleted Quotation ${quotation.quotation_number || `#${quotation.id}`}`,
    });
    await broadcastDeletionNotification({
      entityName: "Quotation",
      identifier: quotation.quotation_number || `#${quotation.id}`,
      userId,
      meta: { quotationId: quotation.id },
    });

    return res.json({ ok: true, message: "Quotation deleted successfully" });
  } catch (error: any) {
    console.error("Error deleting quotation:", error);
    return res.status(500).json({
      ok: false,
      message: "Failed to delete quotation",
      error: error.message,
    });
  }
};

export const getQuotationTemporaryItemsHandler = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ ok: false, message: "Invalid quotation ID" });
    const { getQuotationTemporaryItems } = await import("../services/manualLineCatalogService");
    const result = await getQuotationTemporaryItems(id);
    return res.json(result);
  } catch (err: any) {
    console.error("Error fetching quotation temporary items:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to fetch temporary items" });
  }
};

export const materializeQuotationTemporaryItemsHandler = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ ok: false, message: "Invalid quotation ID" });
    const { materializeQuotationTemporaryItems } = await import("../services/manualLineCatalogService");
    const quotationItemIds: number[] | null = Array.isArray(req.body?.quotation_item_ids)
      ? req.body.quotation_item_ids.map((x: unknown) => Number(x)).filter((n: number) => Number.isFinite(n) && n > 0)
      : null;
    if (!quotationItemIds || quotationItemIds.length === 0) {
      return res.status(400).json({
        ok: false,
        message: "quotation_item_ids is required and must list at least one quotation line.",
      });
    }
    const result = await materializeQuotationTemporaryItems(id, quotationItemIds);
    return res.json(result);
  } catch (err: any) {
    console.error("Error materializing quotation temporary items:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to materialize temporary items" });
  }
};

export const getQuotationReportPdf = async (req: Request, res: Response) => {
  try {
    const start = String(req.query.start_date || "").trim();
    const end = String(req.query.end_date || "").trim();
    if (!start || !end) {
      return res.status(400).json({ ok: false, message: "start_date and end_date are required (YYYY-MM-DD)" });
    }
    const { validateReportDateRange } = await import("../services/salesOrderReportDateRange");
    const { generateQuotationReportPdfBuffer, reportPdfFilename } = await import("../services/quotationReport.service");
    const validated = validateReportDateRange(start, end);
    if ("error" in validated) {
      return res.status(400).json({ ok: false, message: validated.error });
    }
    const pdfBuffer = await generateQuotationReportPdfBuffer(validated.startDate, validated.endDate);
    const filename = reportPdfFilename(validated.startDate, validated.endDate);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (error: any) {
    console.error("Failed to generate quotation report PDF:", error);
    return res.status(500).json({ ok: false, message: "Failed to generate report PDF" });
  }
};

export const getQuotationAssociatedRecords = async (req: Request, res: Response) => {
  try {
    const quotationId = Number(req.params.id);
    if (!quotationId) {
      return res.json({ ok: true, records: [] });
    }

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const quotation = await quotationRepo.findOne({
      where: { id: quotationId },
      relations: ["salesOrder", "rfq", "customer"],
    });

    if (!quotation) {
      return res.status(404).json({ ok: false, message: "Quotation not found" });
    }

    const records: Array<{
      record: string;
      type: string;
      status: string;
      lastModified: string;
      createdAt?: string | null;
      link: string;
    }> = [];

    const formatDate = (val?: Date | string | null) => {
      if (!val) return new Date().toLocaleDateString("en-GB");
      const d = new Date(val);
      return isNaN(d.getTime()) ? new Date().toLocaleDateString("en-GB") : d.toLocaleDateString("en-GB");
    };

    const toIso = (val?: Date | string | null) => {
      if (!val) return null;
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    };

    // 1. Linked RFQ
    if (quotation.rfq) {
      records.push({
        record: quotation.rfq.rfqNumber || `RFQ-${quotation.rfq.id}`,
        type: "RFQ",
        status: quotation.rfq.status || "Quoted",
        lastModified: formatDate(quotation.rfq.updatedAt || quotation.rfq.createdAt),
        createdAt: toIso(quotation.rfq.createdAt || quotation.rfq.updatedAt),
        link: `/rfqs`,
      });
    }

    // 2. Linked Sales Orders
    const salesOrderRepo = AppDataSource.getRepository(SalesOrder);
    const whereConditions: any[] = [{ quotation_id: quotationId }];
    if (quotation.sales_order_id) {
      whereConditions.push({ id: quotation.sales_order_id });
    }
    const salesOrders = await salesOrderRepo.find({
      where: whereConditions,
      order: { id: "DESC" },
    });

    const soById = new Map<number, SalesOrder>();
    for (const so of salesOrders) soById.set(so.id, so);

    try {
      const linkedRows: Array<{ id: number }> = await AppDataSource.query(
        `SELECT DISTINCT so.id
         FROM sales_orders so
         INNER JOIN sales_order_items soi ON soi.sales_order_id = so.id
         INNER JOIN quotation_items qi ON qi.id = soi.quotation_item_id
         WHERE qi.quotation_id = ?`,
        [quotationId]
      );
      for (const row of linkedRows || []) {
        const soId = Number(row.id);
        if (!Number.isFinite(soId) || soId <= 0 || soById.has(soId)) continue;
        const found = await salesOrderRepo.findOne({ where: { id: soId } });
        if (found) soById.set(found.id, found);
      }
    } catch (linkErr) {
      console.warn("Could not resolve sales orders via quotation_item_id", linkErr);
    }

    const uniqueSos = Array.from(soById.values()).sort((a, b) => b.id - a.id);

    for (const so of uniqueSos) {
      records.push({
        record: so.sales_order_number || `SO-${so.id}`,
        type: "Sales Order",
        status: so.status || "Draft",
        lastModified: formatDate(so.updated_at || so.created_at),
        createdAt: toIso(so.created_at || so.updated_at),
        link: `/sales-orders/edit/${so.id}`,
      });

      // 3. Dispatch Notes linked to this SO
      try {
        const { DespatchNote } = await import("../entity/DespatchNote");
        const dnRepo = AppDataSource.getRepository(DespatchNote);
        const dns = await dnRepo.find({
          where: { salesOrderId: so.id },
          order: { id: "DESC" },
        });
        for (const dn of dns) {
          records.push({
            record: dn.despatchNumber || `DN-${dn.id}`,
            type: "Dispatch Note",
            status: dn.signedAt ? "Dispatched" : "Draft",
            lastModified: formatDate(dn.updatedAt || dn.createdAt),
            createdAt: toIso(dn.createdAt || dn.updatedAt),
            link: `/dispatch-notes`,
          });
        }
      } catch (err) {
        console.warn("Could not load dispatch notes for SO", err);
      }

      // 4. Invoices linked to this SO
      try {
        const { Invoice } = await import("../entity/Invoice");
        const invRepo = AppDataSource.getRepository(Invoice);
        const invoices = await invRepo.find({
          where: { salesOrderId: so.id },
          order: { id: "DESC" },
        });
        for (const inv of invoices) {
          records.push({
            record: inv.invoiceNumber || `INV-${inv.id}`,
            type: "Invoice No",
            status: inv.status || "Draft",
            lastModified: formatDate(inv.updatedAt || inv.createdAt),
            createdAt: toIso(inv.createdAt || inv.updatedAt),
            link: `/invoices`,
          });
        }
      } catch (err) {
        console.warn("Could not load invoices for SO", err);
      }
    }

    // 5. Purchase Orders — linked via salesOrderId only (PurchaseOrder has no quotation_id)
    try {
      const soIds = uniqueSos.map((so) => so.id).filter((id) => Number.isFinite(Number(id)));
      if (soIds.length > 0) {
        const poRepo = AppDataSource.getRepository(PurchaseOrder);
        const pos = await poRepo.find({
          where: { salesOrderId: In(soIds) },
          order: { id: "DESC" },
        });
        for (const po of pos) {
          records.push({
            record: po.poNumber || `PO-${po.id}`,
            type: "Purchase Order",
            status: po.status || "Draft",
            lastModified: formatDate(po.updatedAt || po.createdAt),
            createdAt: toIso(po.createdAt || po.updatedAt),
            link: `/purchase-orders/edit/${po.id}`,
          });
        }
      }
    } catch (err) {
      console.warn("Could not load purchase orders for quotation", err);
    }

    return res.json({ ok: true, records });
  } catch (err: any) {
    console.error("Failed to get quotation associated records:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Internal server error" });
  }
};