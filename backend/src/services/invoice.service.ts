import { AppDataSource } from "../config/data-source";
import { Invoice } from "../entity/Invoice";
import { InvoiceItem } from "../entity/InvoiceItem";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { DespatchNote } from "../entity/DespatchNote";
import { DespatchNoteLine } from "../entity/DespatchNoteLine";
import {
  addDaysToDateOnlyYmd,
  normalizeDateOnlyYmd,
  parseNetDaysFromPaymentTerms,
  todayDateOnlyYmd,
} from "../utils/dateOnly";

function todayDateOnly(): string {
  return todayDateOnlyYmd();
}

const INVOICE_VAT_RATE = 0.2;

export function roundInvoiceMoney(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/** Use frozen DN charge snapshots (Issue 2) instead of recomputing from SO. */
export function buildInvoiceChargeTotalsFromDespatchSnapshots(
  so: SalesOrderChargeSource,
  invoiceItemSubtotal: number,
  dn: Pick<
    DespatchNote,
    "resolvedShippingAmount" | "resolvedCertificationsAmount" | "resolvedDiscountAmount"
  >
) {
  const subtotal = roundInvoiceMoney(invoiceItemSubtotal);
  const shippingAmount = roundInvoiceMoney(Number(dn.resolvedShippingAmount) || 0);
  const certificationsAmount = roundInvoiceMoney(Number(dn.resolvedCertificationsAmount) || 0);
  const discountAmount = roundInvoiceMoney(Number(dn.resolvedDiscountAmount) || 0);
  const certificationsTitle = so.certifications_title?.trim() || null;
  let taxAmount = 0;
  if (so.include_tax !== false) {
    const taxableBase = Math.max(0, subtotal + shippingAmount + certificationsAmount - discountAmount);
    taxAmount = roundInvoiceMoney(taxableBase * INVOICE_VAT_RATE);
  }
  const totalAmount = roundInvoiceMoney(
    subtotal - discountAmount + shippingAmount + certificationsAmount + taxAmount
  );
  return {
    subtotal,
    discountAmount,
    shippingAmount,
    certificationsAmount,
    taxAmount,
    totalAmount,
    certificationsTitle,
  };
}

type SalesOrderChargeSource = Pick<
  SalesOrder,
  | "subtotal"
  | "include_tax"
  | "discount"
  | "shipping_cost"
  | "certifications_charge"
  | "certifications_title"
>;

/**
 * Order-level discount, shipping, certification, and VAT for an invoice — prorated by
 * shipped line subtotal vs SO subtotal (matches quotation/SO financial rules).
 */
export function resolveInvoiceTotalsFromSalesOrder(
  so: SalesOrderChargeSource,
  invoiceItemSubtotal: number,
  overrides?: {
    shippingAmount?: number;
    certificationsAmount?: number;
  }
): {
  subtotal: number;
  discountAmount: number;
  shippingAmount: number;
  certificationsAmount: number;
  taxAmount: number;
  totalAmount: number;
  certificationsTitle: string | null;
} {
  const subtotal = roundInvoiceMoney(invoiceItemSubtotal);
  const soSub = Number(so.subtotal) || 0;
  const ratio = soSub > 0 ? subtotal / soSub : 1;
  const discountAmount = roundInvoiceMoney((Number(so.discount) || 0) * ratio);
  const shippingAmount = overrides?.shippingAmount !== undefined
    ? roundInvoiceMoney(overrides.shippingAmount)
    : roundInvoiceMoney((Number(so.shipping_cost) || 0) * ratio);
  const certificationsAmount = overrides?.certificationsAmount !== undefined
    ? roundInvoiceMoney(overrides.certificationsAmount)
    : roundInvoiceMoney((Number(so.certifications_charge) || 0) * ratio);
  const certificationsTitle = so.certifications_title?.trim() || null;
  let taxAmount = 0;
  if (so.include_tax !== false) {
    const taxableBase = Math.max(0, subtotal + shippingAmount + certificationsAmount - discountAmount);
    taxAmount = roundInvoiceMoney(taxableBase * INVOICE_VAT_RATE);
  }
  const totalAmount = roundInvoiceMoney(
    subtotal - discountAmount + shippingAmount + certificationsAmount + taxAmount
  );
  return {
    subtotal,
    discountAmount,
    shippingAmount,
    certificationsAmount,
    taxAmount,
    totalAmount,
    certificationsTitle,
  };
}

/**
 * Calculates shipping, certification, discount, tax and totals for an invoice
 * associated with a specific dispatch note (or fallback if unlinked).
 * 
 * Rules:
 * 1. Shipping cost is charged per line item present in this dispatch note (shipped qty > 0).
 *    shippingAmount = distinctLinesShippedInThisDn * shippingRate
 * 2. Certification cost is per line item:
 *    On each partial dispatch for that line item, halve the remaining certificate charge.
 *    On the final completion dispatch for that line item, charge 100% of the remaining charge.
 * 3. Discount is prorated by shipped subtotal vs SO subtotal.
 * 4. VAT applies to max(0, subtotal + shipping + cert - discount) when tax is included.
 */
export async function resolveInvoiceTotalsForDespatchNote(
  so: SalesOrderChargeSource & { id?: number; items?: any[] },
  despatchNoteId: number,
  invoiceItemSubtotal: number
): Promise<{
  subtotal: number;
  discountAmount: number;
  shippingAmount: number;
  certificationsAmount: number;
  taxAmount: number;
  totalAmount: number;
  certificationsTitle: string | null;
}> {
  const subtotal = roundInvoiceMoney(invoiceItemSubtotal);
  const soSub = Number(so.subtotal) || 0;
  const ratio = soSub > 0 ? subtotal / soSub : 1;
  const discountAmount = roundInvoiceMoney((Number(so.discount) || 0) * ratio);
  const certificationsTitle = so.certifications_title?.trim() || null;

  try {
    const dnLineRepo = AppDataSource.getRepository(DespatchNoteLine);
    const thisDnLines = await dnLineRepo.find({
      where: { despatchNoteId },
    });

    const shippedLines = thisDnLines.filter((l) => Number(l.quantityShipped || 0) > 0);
    const shippedItemIds = [...new Set(shippedLines.map((l) => Number(l.salesOrderItemId)).filter(Boolean))];

    if (!shippedItemIds.length) {
      return resolveInvoiceTotalsFromSalesOrder(so, invoiceItemSubtotal);
    }

    // Shipping cost: charged per line item present in this dispatch
    const shippingRate = Number(so.shipping_cost) || 0;
    const shippingAmount = roundInvoiceMoney(shippingRate * shippedItemIds.length);

    // Certification cost: per line item, halving on partial, remaining 100% on complete
    const certRate = Number(so.certifications_charge) || 0;
    let totalCertCharge = 0;

    if (certRate > 0 && so.id) {
      // Find all lines across all dispatch notes for this sales order
      const allSoLines = await dnLineRepo
        .createQueryBuilder("dnl")
        .innerJoin("dnl.despatchNote", "dn")
        .where("dn.sales_order_id = :soId", { soId: so.id })
        .orderBy("dn.id", "ASC")
        .addOrderBy("dnl.id", "ASC")
        .getMany();

      const soItems =
        so.items ||
        (await AppDataSource.getRepository(SalesOrderItem).find({ where: { salesOrder: { id: so.id } } }));
      const orderedQtyByItem = new Map<number, number>();
      for (const item of soItems || []) {
        orderedQtyByItem.set(item.id, Math.max(1, Number(item.quantity || 1)));
      }

      for (const itemId of shippedItemIds) {
        const orderedQty = orderedQtyByItem.get(itemId) || 1;
        const itemShipments = allSoLines.filter(
          (l) => Number(l.salesOrderItemId) === itemId && Number(l.quantityShipped || 0) > 0
        );

        let remainingCert = certRate;
        let accumulatedQty = 0;
        let lineCertForThisDn = 0;

        for (const shipment of itemShipments) {
          const qty = Number(shipment.quantityShipped || 0);
          accumulatedQty += qty;
          const isComplete = accumulatedQty >= orderedQty;
          const charge = isComplete
            ? Math.max(0, remainingCert)
            : roundInvoiceMoney(remainingCert / 2);

          remainingCert = roundInvoiceMoney(remainingCert - charge);

          if (Number(shipment.despatchNoteId) === Number(despatchNoteId)) {
            lineCertForThisDn = charge;
            break;
          }
        }

        totalCertCharge += lineCertForThisDn;
      }
    }

    const certificationsAmount = roundInvoiceMoney(totalCertCharge);

    let taxAmount = 0;
    if (so.include_tax !== false) {
      const taxableBase = Math.max(0, subtotal + shippingAmount + certificationsAmount - discountAmount);
      taxAmount = roundInvoiceMoney(taxableBase * INVOICE_VAT_RATE);
    }
    const totalAmount = roundInvoiceMoney(
      subtotal - discountAmount + shippingAmount + certificationsAmount + taxAmount
    );

    return {
      subtotal,
      discountAmount,
      shippingAmount,
      certificationsAmount,
      taxAmount,
      totalAmount,
      certificationsTitle,
    };
  } catch (err) {
    console.warn("[resolveInvoiceTotalsForDespatchNote] Error calculating totals:", err);
    return resolveInvoiceTotalsFromSalesOrder(so, invoiceItemSubtotal);
  }
}

/** Prefer frozen DN charge snapshots when the user confirmed invoice charges on the dispatch note. */
export async function resolveInvoiceChargeTotalsForInvoice(
  inv: Pick<Invoice, "despatchNoteId"> & { salesOrder?: SalesOrderChargeSource | null },
  invoiceItemSubtotal: number
): Promise<{
  subtotal: number;
  discountAmount: number;
  shippingAmount: number;
  certificationsAmount: number;
  taxAmount: number;
  totalAmount: number;
  certificationsTitle: string | null;
} | null> {
  const so = inv.salesOrder;
  if (!so) return null;
  const subtotal = roundInvoiceMoney(invoiceItemSubtotal);
  if (inv.despatchNoteId) {
    const dn = await AppDataSource.getRepository(DespatchNote).findOne({
      where: { id: inv.despatchNoteId },
    });
    if (dn?.invoiceChargesConfirmedAt != null) {
      return buildInvoiceChargeTotalsFromDespatchSnapshots(so, subtotal, dn);
    }
    return resolveInvoiceTotalsForDespatchNote(so, inv.despatchNoteId, subtotal);
  }
  return resolveInvoiceTotalsFromSalesOrder(so, subtotal);
}

export function normalizeInvoiceRevisionNo(raw?: string | number | null): string {
  if (raw == null || raw === "") return "01";
  const str = String(raw).trim();
  if (!str) return "01";
  if (/^\d+$/.test(str)) {
    const n = Math.max(1, parseInt(str, 10));
    return String(n).padStart(2, "0");
  }
  return str;
}

/** Revision printed on the invoice follows the linked dispatch note when one exists. */
export async function resolveInvoiceRevisionFromDespatch(
  inv: Pick<Invoice, "despatchNoteId" | "revisionNo">
): Promise<string> {
  const ctx = await resolveInvoicePdfDespatchContext(inv);
  return ctx.revisionNo;
}

/** Revision + shipment signature for invoice PDF (signature stored on linked dispatch note). */
export async function resolveInvoicePdfDespatchContext(
  inv: Pick<Invoice, "despatchNoteId" | "revisionNo">
): Promise<{
  revisionNo: string;
  signatureKind: "drawn" | "typed" | null;
  signaturePayload: string | null;
}> {
  if (inv.despatchNoteId) {
    const dn = await AppDataSource.getRepository(DespatchNote).findOne({
      where: { id: inv.despatchNoteId },
    });
    if (dn) {
      return {
        revisionNo: normalizeInvoiceRevisionNo(dn.revisionNo || dn.version || "01"),
        signatureKind: dn.signatureKind ?? null,
        signaturePayload: dn.signaturePayload ?? null,
      };
    }
  }
  return {
    revisionNo: normalizeInvoiceRevisionNo(inv.revisionNo),
    signatureKind: null,
    signaturePayload: null,
  };
}

export async function getDefaultInvoiceRevisionNo(): Promise<string> {
  try {
    const { PdfTemplateService } = await import("./pdfTemplate.service");
    const template = await PdfTemplateService.getTemplate("invoice");
    const configured = template?.infoFieldsConfig?.defaultRevisionNo;
    if (configured != null && String(configured).trim()) {
      return normalizeInvoiceRevisionNo(String(configured));
    }
  } catch {
    /* use fallback */
  }
  return "01";
}

/** Due date from issue date + payment terms (never throws). */
function dueDateFromPaymentTerms(issueDate: string, terms: string | null | undefined): string {
  const days = parseNetDaysFromPaymentTerms(terms);
  return addDaysToDateOnlyYmd(issueDate, days, issueDate);
}

export function isInvoiceEligiblePaymentStatus(status: string | null | undefined): boolean {
  const n = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return n === "invoice_raised";
}

function isPaidStatus(status: string | null | undefined): boolean {
  const n = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return n === "paid" || n === "fully_paid";
}

export function isShippedStatus(status: string | null | undefined): boolean {
  const n = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return n === "shipped" || n === "fully_shipped";
}

/** SO-1209 → INV-1209; keeps the same numeric/suffix identity as the sales order. */
export function invoiceNumberFromSalesOrderNumber(soNumber: string): string {
  const raw = String(soNumber || "").trim();
  if (!raw) return `INV-${Date.now()}`;
  const soPrefixed = raw.match(/^SO[-#\s]*(.+)$/i);
  if (soPrefixed) return `INV-${soPrefixed[1].trim()}`;
  if (/^INV[-#\s]*/i.test(raw)) return raw.replace(/^INV[-#\s]*/i, "INV-");
  return `INV-${raw}`;
}

/** User-provided stem: INV-79911 or INV-79911-1, INV-79911-2 when partial / multi-shipment. */
export function formatInvoiceNumberFromSeriesBase(
  base: string,
  shipmentSeq: number,
  useShipmentSuffix = true
): string {
  const token = String(base || "").trim();
  if (!token) return `INV-${Date.now()}`;
  const seq = Number.isFinite(shipmentSeq) && shipmentSeq > 0 ? Math.trunc(shipmentSeq) : 1;
  const suffix = useShipmentSuffix ? `-${seq}` : "";
  return `${token}${suffix}`;
}

async function getNextSalesOrderNumberLocal(): Promise<string> {
  const rows = await AppDataSource.query(`SELECT sales_order_number FROM sales_orders`);
  let maxN = 0;
  for (const r of rows) {
    const m = String(r.sales_order_number || "").match(/\d+/);
    if (m) maxN = Math.max(maxN, parseInt(m[0], 10));
  }
  return `SO-${String(maxN + 1).padStart(4, "0")}`;
}

export async function findInvoiceForSalesOrder(salesOrderId: number): Promise<Invoice | null> {
  return AppDataSource.getRepository(Invoice).findOne({
    where: { salesOrderId },
    relations: ["items"],
  });
}

export async function findInvoiceForDespatchNote(despatchNoteId: number): Promise<Invoice | null> {
  return AppDataSource.getRepository(Invoice).findOne({
    where: { despatchNoteId },
    relations: ["items"],
  });
}

/** Attach a legacy SO invoice (created before dispatch notes) to a new despatch note. */
export async function linkOrphanInvoiceToDespatchNote(
  invoiceId: number,
  despatchNoteId: number
): Promise<Invoice> {
  const invRepo = AppDataSource.getRepository(Invoice);
  const dnRepo = AppDataSource.getRepository(DespatchNote);
  const inv = await invRepo.findOne({ where: { id: invoiceId } });
  const dn = await dnRepo.findOne({ where: { id: despatchNoteId } });
  if (!inv || !dn) {
    throw Object.assign(new Error("Invoice or dispatch note not found"), { status: 404 });
  }
  if (inv.despatchNoteId != null) {
    throw Object.assign(new Error("Invoice is already linked to a dispatch note"), { status: 409 });
  }
  if (Number(inv.salesOrderId) !== Number(dn.salesOrderId)) {
    throw Object.assign(new Error("Invoice does not belong to this sales order"), { status: 400 });
  }

  inv.despatchNoteId = dn.id;
  inv.shipmentSeq = dn.shipmentSeq ?? inv.shipmentSeq ?? 1;
  inv.shipmentRef = dn.despatchNumber || inv.shipmentRef;
  await invRepo.save(inv);

  if (dn.salesOrderId) {
    const { resolveStoredShipmentInvoiceBase } = await import("./salesOrderShipmentService");
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const so = await soRepo.findOne({ where: { id: dn.salesOrderId } });
    if (so && !resolveStoredShipmentInvoiceBase(so.shipmentInvoiceNumberBase) && inv.invoiceNumber) {
      so.shipmentInvoiceNumberBase = inv.invoiceNumber.trim();
      await soRepo.save(so);
    }
  }

  const full = await getInvoiceById(inv.id);
  return full || inv;
}

export async function listInvoicesForSalesOrder(salesOrderId: number): Promise<Invoice[]> {
  return AppDataSource.getRepository(Invoice).find({
    where: { salesOrderId },
    relations: ["items"],
    order: { shipmentSeq: "ASC", id: "ASC" },
  });
}

async function renumberInvoicesForSalesOrder(so: SalesOrder): Promise<void> {
  const invRepo = AppDataSource.getRepository(Invoice);
  const rows = await invRepo.find({
    where: { salesOrderId: so.id },
    order: { shipmentSeq: "ASC", id: "ASC" },
  });
  const { resolveStoredShipmentInvoiceBase, resolveOrderUsesShipmentDocumentSuffix } = await import(
    "./salesOrderShipmentService"
  );
  const storedBase = resolveStoredShipmentInvoiceBase(so.shipmentInvoiceNumberBase);
  const useShipmentSuffix = await resolveOrderUsesShipmentDocumentSuffix(
    AppDataSource.manager,
    so.id,
    so
  );
  for (const inv of rows) {
    if (inv.xeroInvoiceId || inv.xeroInvoiceNumber) continue;
    const seq = inv.shipmentSeq || 1;
    if (!storedBase) continue;
    const nextNumber = formatInvoiceNumberFromSeriesBase(storedBase, seq, useShipmentSuffix);
    if (inv.invoiceNumber !== nextNumber) {
      const clash = await invRepo.findOne({ where: { invoiceNumber: nextNumber } });
      if (!clash || clash.id === inv.id) {
        inv.invoiceNumber = nextNumber;
        await invRepo.save(inv);
      }
    }
  }
}

export async function createInvoiceFromDespatchNote(despatchNoteId: number): Promise<{
  ok: boolean;
  invoice?: Invoice;
  error?: string;
  code?: string;
  created?: boolean;
}> {
  try {
  const existing = await findInvoiceForDespatchNote(despatchNoteId);
  if (existing) {
    return { ok: true, invoice: existing, created: false };
  }

  const dn = await AppDataSource.getRepository(DespatchNote).findOne({ where: { id: despatchNoteId } });
  if (!dn?.salesOrderId) return { ok: false, error: "Dispatch note not found" };

  const soRepo = AppDataSource.getRepository(SalesOrder);
  const so = await soRepo.findOne({
    where: { id: dn.salesOrderId },
    relations: ["items", "customer"],
  });
  if (!so?.items?.length) return { ok: false, error: "Sales order not found" };

  const dnLines = await AppDataSource.getRepository(DespatchNoteLine).find({
    where: { despatchNoteId },
    relations: ["salesOrderItem"],
  });
  if (!dnLines.length) return { ok: false, error: "Dispatch note has no shipment lines" };

  const {
    resolveStoredShipmentInvoiceBase,
    isAutoInvoiceNumberForOrder,
    resolveOrderUsesShipmentDocumentSuffix,
  } = await import("./salesOrderShipmentService");
  const shipmentSeq = dn.shipmentSeq || 1;
  const storedBase = resolveStoredShipmentInvoiceBase(so.shipmentInvoiceNumberBase);
  if (!storedBase) {
    return {
      ok: false,
      code: "INVOICE_NUMBER_REQUIRED",
      error:
        "Invoice number is required before creating an invoice. Enter a unique invoice ID when creating the dispatch note.",
    };
  }
  const useShipmentSuffix = await resolveOrderUsesShipmentDocumentSuffix(
    AppDataSource.manager,
    so.id,
    so
  );
  const invoiceNumber = formatInvoiceNumberFromSeriesBase(
    storedBase,
    shipmentSeq,
    useShipmentSuffix
  );
  if (
    isAutoInvoiceNumberForOrder(
      invoiceNumber,
      so.sales_order_number || `SO-${so.id}`,
      so.id
    )
  ) {
    return {
      ok: false,
      code: "INVOICE_NUMBER_INVALID",
      error:
        "This dispatch note cannot use an auto-generated invoice number. Enter your own invoice ID when creating the dispatch note.",
    };
  }

  const invRepo = AppDataSource.getRepository(Invoice);
  const clash = await invRepo.findOne({ where: { invoiceNumber } });
  if (clash) {
    if (Number(clash.salesOrderId) === Number(so.id) && clash.despatchNoteId == null) {
      const linked = await linkOrphanInvoiceToDespatchNote(clash.id, despatchNoteId);
      return { ok: true, invoice: linked, created: false };
    }
    return {
      ok: false,
      code: "INVOICE_NUMBER_TAKEN",
      error: `Invoice number ${invoiceNumber} is already in use`,
    };
  }

  let subtotal = 0;
  const builtLines: Array<{ soItem: SalesOrderItem; qty: number; lineSub: number }> = [];
  for (const dl of dnLines) {
    const soItem =
      so.items.find((i) => i.id === dl.salesOrderItemId) || (dl.salesOrderItem as SalesOrderItem);
    if (!soItem) continue;
    const ordered = Math.max(1, Number(soItem.quantity) || 1);
    const shipped = Number(dl.quantityShipped) || 0;
    const fullLineTotal = Number(soItem.total) || Number(soItem.price) * ordered;
    const lineSub = (shipped / ordered) * fullLineTotal;
    subtotal += lineSub;
    builtLines.push({ soItem, qty: shipped, lineSub });
  }

  const chargeTotals =
    dn.invoiceChargesConfirmedAt != null
      ? buildInvoiceChargeTotalsFromDespatchSnapshots(so, subtotal, dn)
      : await resolveInvoiceTotalsForDespatchNote(so, dn.id, subtotal);
  const taxAmount = chargeTotals.taxAmount;
  const totalAmount = chargeTotals.totalAmount;

  const issueDate = todayDateOnly();
  const billingAddress =
    so.customer?.billingAddress || so.customer_address || so.customer?.address || null;
  const shippingAddress =
    so.customer?.shippingAddress || so.customer_address || so.customer?.address || billingAddress;

  const invoice = invRepo.create({
    invoiceNumber,
    salesOrderId: so.id,
    salesOrderNumber: so.sales_order_number,
    despatchNoteId: dn.id,
    shipmentSeq,
    customerId: so.customer?.id ?? null,
    customerName: so.customer_name || so.customer?.customerName || null,
    customerEmail: so.customer_email || so.customer?.emailAddress || null,
    customerPhone: so.customer_phone || so.customer?.phoneNo || null,
    customerPo: so.customer_po || null,
    billingAddress,
    shippingAddress,
    paymentTerms: so.payment_terms || so.customer?.paymentTerms || null,
    carrierName: so.shipping_method || so.customer?.shippingMethod || null,
    shipmentRef: dn.despatchNumber,
    issueDate,
    dueDate: dueDateFromPaymentTerms(
      issueDate,
      so.payment_terms || so.customer?.paymentTerms || null
    ),
    subtotal,
    taxAmount,
    totalAmount,
    amountDue: totalAmount,
    amountPaid: 0,
    currencyCode: so.currency_code || "GBP",
    status: "DRAFT",
    includeTax: so.include_tax !== false,
    eoriNumber: "GB044729115000",
    countryOfOrigin: "UK",
    revisionNo: await getDefaultInvoiceRevisionNo(),
  });
  await invRepo.save(invoice);

  const itemRepo = AppDataSource.getRepository(InvoiceItem);
  let lineNo = 1;
  for (const row of builtLines) {
    await itemRepo.save(
      itemRepo.create({
        invoiceId: invoice.id,
        lineNumber: lineNo++,
        product: row.soItem.itemTitle || "Item",
        description: row.soItem.itemSubtitle || row.soItem.itemTitle || "Item",
        quantity: row.qty,
        unit: "ea",
        unitPrice: row.qty > 0 ? row.lineSub / row.qty : Number(row.soItem.price) || 0,
        discount: 0,
        subtotal: row.lineSub,
        itemId: row.soItem.itemId ?? null,
        taxAmount: 0,
      })
    );
  }

  await renumberInvoicesForSalesOrder(so);

  const { syncSalesOrderPaymentStatus } = await import("./salesOrderPaymentStatus.service");
  await syncSalesOrderPaymentStatus(so.id);

  const full = await getInvoiceById(invoice.id);
  return { ok: true, invoice: full || invoice, created: true };
  } catch (err: any) {
    console.error("[Invoice] createInvoiceFromDespatchNote failed:", err);
    return {
      ok: false,
      error: err?.message || "Failed to create invoice from dispatch note",
    };
  }
}

export async function ensureInvoiceAndXeroForDespatchNote(despatchNoteId: number): Promise<{
  ok: boolean;
  invoice?: Invoice;
  error?: string;
  code?: string;
  created?: boolean;
  xero?: { ok: boolean; error?: string; code?: string; xeroInvoiceId?: string };
}> {
  const result = await createInvoiceFromDespatchNote(despatchNoteId);
  if (!result.ok || !result.invoice) return result;

  const refreshed = await getInvoiceById(result.invoice.id);

  if (!result.invoice.xeroInvoiceId) {
    void (async () => {
      try {
        const { sendInvoiceToXero } = await import("./xeroInvoice.service");
        const xeroResult = await sendInvoiceToXero(result.invoice!.id);
        if (!xeroResult.ok) {
          console.warn("[Invoice] Xero push after despatch failed (background):", xeroResult.error);
        }
      } catch (xeroErr: any) {
        console.warn("[Invoice] Xero push exception (background):", xeroErr?.message || xeroErr);
      }
    })();
  }

  return {
    ok: true,
    invoice: refreshed || result.invoice,
    created: result.created,
    xero: { ok: true },
  };
}

export async function listInvoices(opts: {
  linked?: "all" | "linked" | "unlinked";
  search?: string;
  salesOrderId?: number;
}): Promise<Invoice[]> {
  const repo = AppDataSource.getRepository(Invoice);
  const qb = repo
    .createQueryBuilder("i")
    .leftJoinAndSelect("i.items", "items")
    .leftJoinAndSelect("i.salesOrder", "so")
    .orderBy("i.id", "DESC");

  if (opts.salesOrderId) {
    qb.andWhere("i.sales_order_id = :soId", { soId: opts.salesOrderId });
  }
  if (opts.linked === "linked") {
    qb.andWhere("i.sales_order_id IS NOT NULL");
  } else if (opts.linked === "unlinked") {
    qb.andWhere("i.sales_order_id IS NULL");
  }
  const q = (opts.search || "").trim();
  if (q) {
    qb.andWhere(
      "(i.invoice_number LIKE :q OR i.customer_name LIKE :q OR i.xero_invoice_number LIKE :q OR i.sales_order_number LIKE :q)",
      { q: `%${q}%` }
    );
  }
  return qb.getMany();
}

export async function getInvoiceById(id: number): Promise<Invoice | null> {
  return AppDataSource.getRepository(Invoice).findOne({
    where: { id },
    relations: ["items", "salesOrder", "salesOrder.items", "customer", "salesOrder.quotation"],
  });
}

export async function createInvoiceFromSalesOrder(salesOrderId: number): Promise<{
  ok: boolean;
  invoice?: Invoice;
  error?: string;
  code?: string;
}> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const so = await soRepo.findOne({
    where: { id: salesOrderId },
    relations: ["items", "customer"],
  });
  if (!so) return { ok: false, error: "Sales order not found" };
  if (!so.items?.length) return { ok: false, error: "Sales order has no line items" };

  const existing = await findInvoiceForSalesOrder(so.id);
  if (existing) {
    return {
      ok: false,
      code: "INVOICE_EXISTS",
      error: `This sales order already has invoice ${existing.invoiceNumber}`,
      invoice: existing,
    };
  }

  const invoiceNumber = invoiceNumberFromSalesOrderNumber(so.sales_order_number);
  const invRepo = AppDataSource.getRepository(Invoice);
  const clash = await invRepo.findOne({ where: { invoiceNumber } });
  if (clash) {
    return {
      ok: false,
      code: "INVOICE_NUMBER_TAKEN",
      error: `Invoice number ${invoiceNumber} is already used. Connect that invoice or choose another sales order number.`,
    };
  }
  const itemRepo = AppDataSource.getRepository(InvoiceItem);

  const issueDate = todayDateOnly();
  const billingAddress =
    so.customer?.billingAddress ||
    so.customer_address ||
    so.customer?.address ||
    null;
  const shippingAddress =
    so.customer?.shippingAddress ||
    so.customer_address ||
    so.customer?.address ||
    billingAddress;
  const invoice = invRepo.create({
    invoiceNumber,
    salesOrderId: so.id,
    salesOrderNumber: so.sales_order_number,
    customerId: so.customer?.id ?? null,
    customerName: so.customer_name || so.customer?.customerName || null,
    customerEmail: so.customer_email || so.customer?.emailAddress || null,
    customerPhone: so.customer_phone || so.customer?.phoneNo || null,
    customerPo: so.customer_po || null,
    billingAddress,
    shippingAddress,
    paymentTerms: so.payment_terms || so.customer?.paymentTerms || null,
    carrierName: so.shipping_method || so.customer?.shippingMethod || null,
    shipmentRef: null,
    issueDate,
    dueDate: dueDateFromPaymentTerms(
      issueDate,
      so.payment_terms || so.customer?.paymentTerms || null
    ),
    subtotal: Number(so.subtotal) || 0,
    taxAmount: Number(so.tax_amount) || 0,
    totalAmount: Number(so.total_amount) || 0,
    amountDue: Number(so.total_amount) || 0,
    amountPaid: 0,
    currencyCode: so.currency_code || "GBP",
    status: "DRAFT",
    includeTax: so.include_tax !== false,
    eoriNumber: "GB044729115000",
    countryOfOrigin: "UK",
  });
  await invRepo.save(invoice);

  let lineNo = 1;
  for (const line of so.items) {
    await itemRepo.save(
      itemRepo.create({
        invoiceId: invoice.id,
        lineNumber: lineNo++,
        product: line.itemTitle || "Item",
        description: line.itemSubtitle || line.itemTitle || "Item",
        quantity: Number(line.quantity) || 1,
        unit: "ea",
        unitPrice: Number(line.price) || 0,
        discount: 0,
        subtotal: Number(line.total) || 0,
        itemId: line.itemId ?? null,
        taxAmount: 0,
      })
    );
  }

  const { syncSalesOrderPaymentStatus } = await import("./salesOrderPaymentStatus.service");
  await syncSalesOrderPaymentStatus(salesOrderId);

  const full = await getInvoiceById(invoice.id);
  return { ok: true, invoice: full || invoice };
}

export async function updateInvoice(
  id: number,
  body: Partial<{
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    customerPo: string;
    billingAddress: string;
    shippingAddress: string;
    paymentTerms: string;
    carrierName: string;
    shipmentRef: string;
    issueDate: string;
    dueDate: string;
    notes: string;
    hsHtsCode: string;
    status: string;
    revisionNo: string;
    items: Array<{
      id?: number;
      product?: string;
      description?: string;
      quantity?: number;
      unit?: string;
      unitPrice?: number;
      discount?: number;
      subtotal?: number;
      accountCode?: string;
      taxRate?: string;
      taxAmount?: number;
    }>;
  }>
): Promise<{ ok: boolean; invoice?: Invoice; error?: string }> {
  const invRepo = AppDataSource.getRepository(Invoice);
  const invoice = await invRepo.findOne({ where: { id }, relations: ["items"] });
  if (!invoice) return { ok: false, error: "Invoice not found" };

  const rawBody = body as Record<string, unknown>;
  if (rawBody.revision_no !== undefined && rawBody.revisionNo === undefined) {
    (body as { revisionNo?: string }).revisionNo = String(rawBody.revision_no);
  }

  const scalarKeys = [
    "customerName",
    "customerEmail",
    "customerPhone",
    "customerPo",
    "billingAddress",
    "shippingAddress",
    "paymentTerms",
    "carrierName",
    "shipmentRef",
    "issueDate",
    "dueDate",
    "notes",
    "hsHtsCode",
    "status",
  ] as const;
  for (const k of scalarKeys) {
    if (body[k] !== undefined) (invoice as any)[k] = body[k];
  }
  if (body.revisionNo !== undefined) {
    invoice.revisionNo = normalizeInvoiceRevisionNo(body.revisionNo);
  }

  if (Array.isArray(body.items)) {
    const itemRepo = AppDataSource.getRepository(InvoiceItem);
    await itemRepo.delete({ invoiceId: id });
    let lineNo = 1;
    let subtotal = 0;
    for (const line of body.items) {
      const qty = Number(line.quantity) || 1;
      const price = Number(line.unitPrice) || 0;
      const disc = Number(line.discount) || 0;
      const lineSub = line.subtotal != null ? Number(line.subtotal) : Math.max(0, qty * price - disc);
      subtotal += lineSub;
      await itemRepo.save(
        itemRepo.create({
          invoiceId: id,
          lineNumber: lineNo++,
          product: line.product || "Item",
          description: line.description || line.product || "Item",
          quantity: qty,
          unit: line.unit || "ea",
          unitPrice: price,
          discount: disc,
          accountCode: line.accountCode || null,
          taxRate: line.taxRate || null,
          taxAmount: Number(line.taxAmount) || 0,
          subtotal: lineSub,
        })
      );
    }
    invoice.subtotal = subtotal;
    invoice.totalAmount = subtotal + Number(invoice.taxAmount || 0);
    invoice.amountDue = Math.max(0, Number(invoice.totalAmount) - Number(invoice.amountPaid || 0));
  }

  await invRepo.save(invoice);
  const full = await getInvoiceById(id);
  return { ok: true, invoice: full || invoice };
}

export async function connectInvoiceToSalesOrder(
  invoiceId: number,
  salesOrderId: number
): Promise<{ ok: boolean; invoice?: Invoice; error?: string }> {
  const invRepo = AppDataSource.getRepository(Invoice);
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const invoice = await invRepo.findOne({ where: { id: invoiceId } });
  if (!invoice) return { ok: false, error: "Invoice not found" };
  if (invoice.salesOrderId && invoice.salesOrderId !== salesOrderId) {
    return {
      ok: false,
      error: `Invoice is already linked to ${invoice.salesOrderNumber || `SO #${invoice.salesOrderId}`}. Unlink it first.`,
    };
  }
  const so = await soRepo.findOne({ where: { id: salesOrderId }, relations: ["customer"] });
  if (!so) return { ok: false, error: "Sales order not found" };

  invoice.salesOrderId = so.id;
  invoice.salesOrderNumber = so.sales_order_number;

  const hasXero = Boolean(invoice.xeroInvoiceId && String(invoice.xeroInvoiceId).trim());
  if (!hasXero && !invoice.despatchNoteId) {
    const desiredNumber = invoiceNumberFromSalesOrderNumber(so.sales_order_number);
    const numberClash = await invRepo.findOne({ where: { invoiceNumber: desiredNumber } });
    if (numberClash && numberClash.id !== invoice.id) {
      return {
        ok: false,
        error: `Invoice number ${desiredNumber} is already used by another invoice`,
      };
    }
    invoice.invoiceNumber = desiredNumber;
  }

  if (!invoice.customerName) invoice.customerName = so.customer_name;
  if (!invoice.customerPo) invoice.customerPo = so.customer_po;
  if (!invoice.customerId && so.customer) invoice.customerId = so.customer.id ?? null;
  await invRepo.save(invoice);

  const { syncSalesOrderPaymentStatus } = await import("./salesOrderPaymentStatus.service");
  await syncSalesOrderPaymentStatus(so.id);

  const full = await getInvoiceById(invoiceId);
  return { ok: true, invoice: full || invoice };
}

export async function unlinkInvoiceFromSalesOrder(
  invoiceId: number
): Promise<{ ok: boolean; invoice?: Invoice; error?: string }> {
  const invRepo = AppDataSource.getRepository(Invoice);
  const invoice = await invRepo.findOne({ where: { id: invoiceId } });
  if (!invoice) return { ok: false, error: "Invoice not found" };
  const previousSoId = invoice.salesOrderId;
  if (!previousSoId) {
    return { ok: false, error: "Invoice is not linked to a sales order" };
  }

  invoice.salesOrderId = null;
  invoice.salesOrderNumber = null;
  await invRepo.save(invoice);

  const { syncSalesOrderPaymentStatus } = await import("./salesOrderPaymentStatus.service");
  await syncSalesOrderPaymentStatus(previousSoId);

  const full = await getInvoiceById(invoiceId);
  return { ok: true, invoice: full || invoice };
}

/** Create a Paid sales order from an unlinked invoice, then link (1:1). */
export async function createSalesOrderFromInvoice(invoiceId: number): Promise<{
  ok: boolean;
  invoice?: Invoice;
  sales_order_id?: number;
  sales_order_number?: string;
  error?: string;
}> {
  const invRepo = AppDataSource.getRepository(Invoice);
  const invoice = await invRepo.findOne({ where: { id: invoiceId }, relations: ["items"] });
  if (!invoice) return { ok: false, error: "Invoice not found" };
  if (invoice.salesOrderId) {
    return {
      ok: false,
      error: `Invoice is already linked to ${invoice.salesOrderNumber || `SO-${invoice.salesOrderId}`}`,
    };
  }
  if (!invoice.items?.length) return { ok: false, error: "Invoice has no line items" };

  const soNumber = await getNextSalesOrderNumberLocal();
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const itemRepo = AppDataSource.getRepository(SalesOrderItem);

  const so = soRepo.create();
  so.sales_order_number = soNumber;
  so.customer_name = invoice.customerName || "Customer";
  if (invoice.customerId) {
    so.customer = { id: invoice.customerId } as any;
  }
  const invStatusNorm = String(invoice.status || "").toUpperCase();
  so.status = "Pending";
  so.payment_status = invStatusNorm === "PAID" ? "paid" : "invoice_raised";
  so.shipped_status = "not_shipped";
  so.currency_code = invoice.currencyCode || "GBP";
  so.payment_terms = invoice.paymentTerms || "";
  so.customer_po = invoice.customerPo || "";
  so.customer_phone = invoice.customerPhone || "";
  so.customer_email = invoice.customerEmail || "";
  so.customer_address = invoice.billingAddress || "";
  so.subtotal = Number(invoice.subtotal) || 0;
  so.tax_amount = Number(invoice.taxAmount) || 0;
  so.total_amount = Number(invoice.totalAmount) || 0;
  so.include_tax = invoice.includeTax !== false;
  await soRepo.save(so);

  for (const line of invoice.items) {
    const item = itemRepo.create();
    item.salesOrder = so;
    item.itemTitle = line.product || line.description || "Item";
    item.itemSubtitle = line.description || "";
    item.price = Number(line.unitPrice) || 0;
    item.quantity = Math.max(1, Math.round(Number(line.quantity) || 1));
    item.total = Number(line.subtotal) || 0;
    item.itemId = line.itemId ?? null;
    await itemRepo.save(item);
  }

  const linked = await connectInvoiceToSalesOrder(invoice.id, so.id);
  if (!linked.ok) {
    return { ok: false, error: linked.error || "Failed to link new sales order" };
  }

  return {
    ok: true,
    invoice: linked.invoice,
    sales_order_id: so.id,
    sales_order_number: so.sales_order_number,
  };
}

export async function listSalesOrdersForInvoiceConnect(search?: string): Promise<
  Array<{ id: number; sales_order_number: string; customer_name: string | null; payment_status: string | null; total_amount: number }>
> {
  const repo = AppDataSource.getRepository(SalesOrder);
  const qb = repo
    .createQueryBuilder("so")
    .select(["so.id", "so.sales_order_number", "so.customer_name", "so.payment_status", "so.total_amount"])
    .orderBy("so.id", "DESC")
    .take(100);
  const q = (search || "").trim();
  if (q) {
    qb.andWhere("(so.sales_order_number LIKE :q OR so.customer_name LIKE :q)", { q: `%${q}%` });
  }
  const rows = await qb.getMany();
  return rows.map((so) => ({
    id: so.id,
    sales_order_number: so.sales_order_number,
    customer_name: so.customer_name,
    payment_status: so.payment_status,
    total_amount: Number(so.total_amount) || 0,
  }));
}

/** Serialize invoice for API responses */
export function serializeInvoice(
  inv: Invoice,
  revisionOverride?: string | null,
  chargeTotalsOverride?: {
    subtotal: number;
    discountAmount: number;
    shippingAmount: number;
    certificationsAmount: number;
    taxAmount: number;
    totalAmount: number;
    certificationsTitle: string | null;
  } | null
) {
  const itemSubtotal = Number(inv.subtotal) || 0;
  const chargeTotals =
    chargeTotalsOverride !== undefined
      ? chargeTotalsOverride
      : inv.salesOrder && itemSubtotal > 0
      ? resolveInvoiceTotalsFromSalesOrder(inv.salesOrder, itemSubtotal)
      : null;
  const taxAmount = chargeTotals?.taxAmount ?? (Number(inv.taxAmount) || 0);
  const totalAmount = chargeTotals?.totalAmount ?? (Number(inv.totalAmount) || 0);
  const amountDue = Math.max(0, totalAmount - (Number(inv.amountPaid) || 0));

  return {
    id: inv.id,
    invoice_number: inv.invoiceNumber,
    sales_order_id: inv.salesOrderId,
    sales_order_number: inv.salesOrderNumber,
    despatch_note_id: inv.despatchNoteId,
    shipment_seq: inv.shipmentSeq,
    customer_id: inv.customerId,
    customer_name: inv.customerName,
    customer_email: inv.customerEmail,
    customer_phone: inv.customerPhone,
    customer_po: inv.customerPo,
    billing_address: inv.billingAddress,
    shipping_address: inv.shippingAddress,
    payment_terms: inv.paymentTerms,
    carrier_name: inv.carrierName,
    shipment_ref: inv.shipmentRef,
    issue_date: normalizeDateOnlyYmd(inv.issueDate) ?? inv.issueDate,
    due_date: normalizeDateOnlyYmd(inv.dueDate) ?? inv.dueDate,
    subtotal: chargeTotals?.subtotal ?? (Number(inv.subtotal) || 0),
    discount_amount: chargeTotals?.discountAmount ?? 0,
    shipping_amount: chargeTotals?.shippingAmount ?? 0,
    certifications_amount: chargeTotals?.certificationsAmount ?? 0,
    certifications_title: chargeTotals?.certificationsTitle ?? null,
    tax_amount: taxAmount,
    total_amount: totalAmount,
    amount_due: amountDue,
    amount_paid: Number(inv.amountPaid) || 0,
    xero_payment_date: normalizeDateOnlyYmd(inv.xeroPaymentDate) ?? inv.xeroPaymentDate,
    xero_payment_amount:
      inv.xeroPaymentAmount != null ? Number(inv.xeroPaymentAmount) : null,
    xero_payment_reference: inv.xeroPaymentReference,
    xero_payment_account: inv.xeroPaymentAccount,
    currency_code: inv.currencyCode,
    status: inv.status,
    include_tax: inv.includeTax,
    xero_tenant_id: inv.xeroTenantId,
    xero_invoice_id: inv.xeroInvoiceId,
    xero_invoice_number: inv.xeroInvoiceNumber,
    xero_reference: inv.xeroReference,
    xero_linked: Boolean(inv.xeroInvoiceId),
    hs_hts_code: inv.hsHtsCode,
    eori_number: inv.eoriNumber,
    country_of_origin: inv.countryOfOrigin,
    revision_no: normalizeInvoiceRevisionNo(
      revisionOverride != null && String(revisionOverride).trim()
        ? revisionOverride
        : inv.revisionNo
    ),
    notes: inv.notes,
    items: (inv.items || [])
      .slice()
      .sort((a, b) => a.lineNumber - b.lineNumber)
      .map((it) => ({
        id: it.id,
        line_number: it.lineNumber,
        product: it.product,
        description: it.description,
        quantity: Number(it.quantity) || 0,
        unit: it.unit,
        unit_price: Number(it.unitPrice) || 0,
        discount: Number(it.discount) || 0,
        account_code: it.accountCode,
        tax_rate: it.taxRate,
        tax_amount: Number(it.taxAmount) || 0,
        region: it.region,
        project: it.project,
        subtotal: Number(it.subtotal) || 0,
        item_id: it.itemId,
        xero_item_id: it.xeroItemId,
      })),
    created_at: inv.createdAt,
    updated_at: inv.updatedAt,
  };
}
export async function serializeInvoiceWithCharges(inv: Invoice, revisionOverride?: string | null) {
  const itemSubtotal = Number(inv.subtotal) || 0;
  const chargeTotals =
    inv.salesOrder && itemSubtotal > 0
      ? await resolveInvoiceChargeTotalsForInvoice(inv, itemSubtotal)
      : null;
  return serializeInvoice(inv, revisionOverride, chargeTotals);
}
