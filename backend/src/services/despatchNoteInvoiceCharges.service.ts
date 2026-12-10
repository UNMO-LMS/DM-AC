import { AppDataSource } from "../config/data-source";
import { DespatchNote } from "../entity/DespatchNote";
import { DespatchNoteLine } from "../entity/DespatchNoteLine";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import {
  createInvoiceFromDespatchNote,
  findInvoiceForDespatchNote,
  resolveInvoiceTotalsForDespatchNote,
  roundInvoiceMoney,
  serializeInvoiceWithCharges,
  buildInvoiceChargeTotalsFromDespatchSnapshots,
  getInvoiceById,
} from "./invoice.service";
import { Invoice } from "../entity/Invoice";

export async function computeDespatchNoteLineSubtotal(despatchNoteId: number): Promise<{
  subtotal: number;
  so: SalesOrder;
  dn: DespatchNote;
}> {
  const dn = await AppDataSource.getRepository(DespatchNote).findOne({ where: { id: despatchNoteId } });
  if (!dn?.salesOrderId) {
    throw Object.assign(new Error("Dispatch note not found"), { status: 404 });
  }
  const so = await AppDataSource.getRepository(SalesOrder).findOne({
    where: { id: dn.salesOrderId },
    relations: ["items", "customer"],
  });
  if (!so?.items?.length) {
    throw Object.assign(new Error("Sales order not found"), { status: 404 });
  }
  const dnLines = await AppDataSource.getRepository(DespatchNoteLine).find({
    where: { despatchNoteId },
    relations: ["salesOrderItem"],
  });
  if (!dnLines.length) {
    throw Object.assign(new Error("Dispatch note has no shipment lines"), { status: 400 });
  }

  let subtotal = 0;
  for (const dl of dnLines) {
    const soItem =
      so.items.find((i) => i.id === dl.salesOrderItemId) || (dl.salesOrderItem as SalesOrderItem);
    if (!soItem) continue;
    const ordered = Math.max(1, Number(soItem.quantity) || 1);
    const shipped = Number(dl.quantityShipped) || 0;
    const fullLineTotal = Number(soItem.total) || Number(soItem.price) * ordered;
    subtotal += (shipped / ordered) * fullLineTotal;
  }
  return { subtotal, so, dn };
}

export async function previewDespatchNoteInvoiceCharges(
  salesOrderId: number,
  despatchNoteId: number
) {
  const { subtotal, so, dn } = await computeDespatchNoteLineSubtotal(despatchNoteId);
  if (Number(dn.salesOrderId) !== Number(salesOrderId)) {
    throw Object.assign(new Error("Dispatch note does not belong to this sales order"), { status: 404 });
  }

  const existing = await findInvoiceForDespatchNote(despatchNoteId);
  const charges = await resolveInvoiceTotalsForDespatchNote(so, dn.id, subtotal);
  const storedInvoiceBase = String(so.shipmentInvoiceNumberBase || "").trim();
  const storedShipping = dn.resolvedShippingAmount != null ? Number(dn.resolvedShippingAmount) : null;
  const storedCert =
    dn.resolvedCertificationsAmount != null ? Number(dn.resolvedCertificationsAmount) : null;

  const shippingCostPerLine = Number(so.shipping_cost) || 0;
  const certificationsChargePerLine = Number(so.certifications_charge) || 0;
  const certificationsTitleTrimmed = String(so.certifications_title || "").trim();

  return {
    ok: true,
    despatchNoteId: dn.id,
    despatchNumber: dn.despatchNumber,
    invoiceAlreadyExists: Boolean(existing),
    lineSubtotal: charges.subtotal,
    charges,
    needsInvoiceNumberBase: !storedInvoiceBase,
    storedInvoiceNumberBase: storedInvoiceBase || null,
    storedCharges:
      storedShipping != null || storedCert != null || dn.invoiceChargesConfirmedAt
        ? {
            shippingAmount: storedShipping ?? 0,
            certificationsAmount: storedCert ?? 0,
          }
        : null,
    soContext: {
      shippingCostPerLine,
      certificationsChargePerLine,
      orderDiscount: Number(so.discount) || 0,
      certificationsTitle: so.certifications_title || null,
      includeTax: so.include_tax !== false,
      shippingEnabled: shippingCostPerLine > 0,
      certificationEnabled:
        certificationsChargePerLine > 0 || certificationsTitleTrimmed.length > 0,
    },
  };
}

export async function confirmDespatchNoteInvoiceCharges(params: {
  salesOrderId: number;
  despatchNoteId: number;
  userId?: number | null;
  includeShipping?: boolean;
  shippingAmount?: number;
  includeCertification?: boolean;
  certificationsAmount?: number;
  invoiceNumberBase?: string | null;
}): Promise<{
  ok: boolean;
  invoice?: Awaited<ReturnType<typeof serializeInvoiceWithCharges>>;
  created?: boolean;
  error?: string;
  code?: string;
  xeroWarning?: string;
}> {
  const { salesOrderId, despatchNoteId, userId } = params;
  let existing = await findInvoiceForDespatchNote(despatchNoteId);

  const { subtotal, so, dn } = await computeDespatchNoteLineSubtotal(despatchNoteId);
  if (Number(dn.salesOrderId) !== Number(salesOrderId)) {
    throw Object.assign(new Error("Dispatch note does not belong to this sales order"), { status: 404 });
  }

  const explicitBase = String(params.invoiceNumberBase || "").trim();
  if (explicitBase) {
    const {
      resolveStoredShipmentInvoiceBase,
      isAutoInvoiceNumberForOrder,
    } = await import("./salesOrderShipmentService");
    const { validateUserInvoiceNumberBase } = await import("../utils/invoiceNumberBaseValidation");
    const soNumber = so.sales_order_number || `SO-${so.id}`;
    const baseError = validateUserInvoiceNumberBase(explicitBase, {
      soNumber,
      orderId: so.id,
    });
    if (baseError) {
      return { ok: false, error: baseError, code: "INVOICE_NUMBER_INVALID" };
    }
    const storedBase = resolveStoredShipmentInvoiceBase(explicitBase);
    if (!storedBase) {
      return {
        ok: false,
        error: "Enter a valid invoice ID (at least 9 characters, e.g. INV-79911).",
        code: "INVOICE_NUMBER_REQUIRED",
      };
    }
    const { formatInvoiceNumberFromSeriesBase } = await import("./invoice.service");
    const seq = dn.shipmentSeq || 1;
    const useShipmentSuffix = await (
      await import("./salesOrderShipmentService")
    ).resolveOrderUsesShipmentDocumentSuffix(AppDataSource.manager, so.id, so);
    const probeNumber = formatInvoiceNumberFromSeriesBase(storedBase, seq, useShipmentSuffix);
    if (isAutoInvoiceNumberForOrder(probeNumber, soNumber, so.id)) {
      return {
        ok: false,
        error: "That invoice number is reserved for system use. Enter your own invoice ID.",
        code: "INVOICE_NUMBER_INVALID",
      };
    }
    so.shipmentInvoiceNumberBase = storedBase;
    await AppDataSource.getRepository(SalesOrder).save(so);
  } else if (!String(so.shipmentInvoiceNumberBase || "").trim()) {
    return {
      ok: false,
      error:
        "Invoice number is required before creating an invoice. Enter your invoice ID (same as step 1 when creating the dispatch note).",
      code: "INVOICE_NUMBER_REQUIRED",
    };
  }

  const auto = await resolveInvoiceTotalsForDespatchNote(so, dn.id, subtotal);
  const shippingAmount = params.includeShipping
    ? roundInvoiceMoney(Number(params.shippingAmount) || 0)
    : 0;
  const certificationsAmount = params.includeCertification
    ? roundInvoiceMoney(Number(params.certificationsAmount) || 0)
    : 0;

  const dnRepo = AppDataSource.getRepository(DespatchNote);
  dn.resolvedShippingAmount = shippingAmount;
  dn.resolvedCertificationsAmount = certificationsAmount;
  dn.resolvedDiscountAmount = auto.discountAmount;
  dn.invoiceChargesConfirmedAt = new Date();
  dn.invoiceChargesConfirmedByUserId = userId ?? null;
  await dnRepo.save(dn);

  const chargeTotals = buildInvoiceChargeTotalsFromDespatchSnapshots(so, subtotal, dn);

  if (existing) {
    existing.subtotal = subtotal;
    existing.taxAmount = chargeTotals.taxAmount;
    existing.totalAmount = chargeTotals.totalAmount;
    existing.amountDue = Math.max(
      0,
      chargeTotals.totalAmount - (Number(existing.amountPaid) || 0)
    );
    await AppDataSource.getRepository(Invoice).save(existing);
    const full = await getInvoiceById(existing.id);
    return {
      ok: true,
      invoice: full ? await serializeInvoiceWithCharges(full) : await serializeInvoiceWithCharges(existing),
      created: false,
    };
  }

  const result = await createInvoiceFromDespatchNote(despatchNoteId);
  if (!result.ok || !result.invoice) {
    return { ok: false, error: result.error, code: (result as any).code };
  }

  if (!result.invoice.xeroInvoiceId) {
    void (async () => {
      try {
        const { sendInvoiceToXero } = await import("./xeroInvoice.service");
        const xeroResult = await sendInvoiceToXero(result.invoice!.id);
        if (!xeroResult.ok) {
          console.warn("[DespatchCharges] Xero push failed:", xeroResult.error);
        }
      } catch (e: any) {
        console.warn("[DespatchCharges] Xero exception:", e?.message);
      }
    })();
  }

  try {
    const { syncSalesOrderPaymentStatus } = await import("./salesOrderPaymentStatus.service");
    await syncSalesOrderPaymentStatus(salesOrderId);
  } catch {
    /* ignore */
  }

  return {
    ok: true,
    invoice: await serializeInvoiceWithCharges(result.invoice),
    created: result.created,
  };
}
