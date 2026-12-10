import { Request, Response } from "express";
import {
  listInvoices,
  getInvoiceById,
  createInvoiceFromSalesOrder,
  updateInvoice,
  connectInvoiceToSalesOrder,
  unlinkInvoiceFromSalesOrder,
  createSalesOrderFromInvoice,
  listSalesOrdersForInvoiceConnect,
  serializeInvoice,
  resolveInvoiceTotalsFromSalesOrder,
  resolveInvoiceChargeTotalsForInvoice,
  serializeInvoiceWithCharges,
  resolveInvoiceRevisionFromDespatch,
  resolveInvoicePdfDespatchContext,
} from "../services/invoice.service";
import {
  sendInvoiceToXero,
  previewXeroInvoicesForFetch,
  searchXeroInvoicesForLink,
  importOneXeroInvoice,
  syncAllXeroInvoicesNow,
} from "../services/xeroInvoice.service";
import { generateInvoicePDF } from "../utils/pdfGenerator";
import { distributeMarkupInPdfItems } from "../utils/pdfMarkupDistribution";

export async function handleListInvoices(req: Request, res: Response): Promise<void> {
  try {
    const linked = String(req.query.linked || "all") as "all" | "linked" | "unlinked";
    const search = String(req.query.search || "").trim();
    const salesOrderId = req.query.sales_order_id ? Number(req.query.sales_order_id) : undefined;
    const rows = await listInvoices({
      linked: ["all", "linked", "unlinked"].includes(linked) ? linked : "all",
      search: search || undefined,
      salesOrderId: salesOrderId && Number.isFinite(salesOrderId) ? salesOrderId : undefined,
    });
    const serialized = await Promise.all(rows.map((inv) => serializeInvoiceWithCharges(inv)));
    res.json({ ok: true, invoices: serialized });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to list invoices" });
  }
}

export async function handleGetInvoice(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ ok: false, error: "Invalid id" });
      return;
    }
    const inv = await getInvoiceById(id);
    if (!inv) {
      res.status(404).json({ ok: false, error: "Invoice not found" });
      return;
    }
    const revisionNo = await resolveInvoiceRevisionFromDespatch(inv);
    res.json({ ok: true, invoice: await serializeInvoiceWithCharges(inv, revisionNo) });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to get invoice" });
  }
}

export async function handleCreateInvoiceFromSalesOrder(req: Request, res: Response): Promise<void> {
  try {
    const soId = Number(req.params.soId);
    if (!Number.isFinite(soId)) {
      res.status(400).json({ ok: false, error: "Invalid sales order id" });
      return;
    }
    const result = await createInvoiceFromSalesOrder(soId);
    if (!result.ok) {
      const status =
        result.code === "SO_NOT_PAID" || result.code === "SO_NOT_SHIPPED" || result.code === "INVOICE_EXISTS" || result.code === "INVOICE_NUMBER_TAKEN"
          ? 400
          : 502;
      res.status(status).json({
        ...result,
        invoice: result.invoice ? serializeInvoice(result.invoice) : undefined,
      });
      return;
    }
    res.json({ ok: true, invoice: await serializeInvoiceWithCharges(result.invoice!) });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to create invoice" });
  }
}

export async function handleCreateInvoiceFromDespatchNote(req: Request, res: Response): Promise<void> {
  try {
    const despatchNoteId = Number(req.params.despatchNoteId);
    if (!Number.isFinite(despatchNoteId)) {
      res.status(400).json({ ok: false, error: "Invalid dispatch note id" });
      return;
    }
    const invoiceNumberBase = String(req.body?.invoiceNumberBase || "").trim() || null;
    const { AppDataSource } = await import("../config/data-source");
    const { DespatchNote } = await import("../entity/DespatchNote");
    const { SalesOrder } = await import("../entity/SalesOrder");
    const {
      resolveStoredShipmentInvoiceBase,
      salesOrderNeedsInvoiceNumberBase,
      countUserDefinedInvoicesForOrder,
      listDespatchNotesForOrder,
    } = await import("../services/salesOrderShipmentService");
    const { Invoice } = await import("../entity/Invoice");
    const dn = await AppDataSource.getRepository(DespatchNote).findOne({ where: { id: despatchNoteId } });
    let invoiceCount = 0;
    let despatchNoteCount = 0;
    let so: InstanceType<typeof SalesOrder> | null = null;
    if (dn?.salesOrderId) {
      const soRepo = AppDataSource.getRepository(SalesOrder);
      so = await soRepo.findOne({ where: { id: dn.salesOrderId } });
      const invoices = await AppDataSource.getRepository(Invoice).find({
        where: { salesOrderId: dn.salesOrderId },
      });
      const dns = await listDespatchNotesForOrder(dn.salesOrderId);
      despatchNoteCount = dns.length;
      if (so) {
        invoiceCount = countUserDefinedInvoicesForOrder(
          invoices,
          so.sales_order_number || `SO-${so.id}`,
          so.id
        );
      }
    }
    if (dn?.salesOrderId) {
      const soRepo = AppDataSource.getRepository(SalesOrder);
      if (!so) so = await soRepo.findOne({ where: { id: dn.salesOrderId } });
      if (so && salesOrderNeedsInvoiceNumberBase(so.shipmentInvoiceNumberBase, invoiceCount, despatchNoteCount)) {
        const base =
          resolveStoredShipmentInvoiceBase(invoiceNumberBase) ||
          resolveStoredShipmentInvoiceBase(so.shipmentInvoiceNumberBase);
        if (!base) {
          res.status(400).json({
            ok: false,
            code: "INVOICE_NUMBER_REQUIRED",
            error:
              "Enter an invoice number before creating an invoice for this dispatch note (at least 9 characters, e.g. INV-79911).",
          });
          return;
        }
        so.shipmentInvoiceNumberBase = base;
        await soRepo.save(so);
      } else if (invoiceNumberBase && so) {
        const { validateUserInvoiceNumberBase } = await import("../utils/invoiceNumberBaseValidation");
        const baseError = validateUserInvoiceNumberBase(invoiceNumberBase, {
          soNumber: so.sales_order_number || `SO-${so.id}`,
          orderId: so.id,
        });
        if (baseError) {
          res.status(400).json({ ok: false, code: "INVOICE_NUMBER_INVALID", error: baseError });
          return;
        }
        const base = resolveStoredShipmentInvoiceBase(invoiceNumberBase);
        if (base && !so.shipmentInvoiceNumberBase) {
          so.shipmentInvoiceNumberBase = base;
          await soRepo.save(so);
        }
      }
    }
    const { ensureInvoiceAndXeroForDespatchNote } = await import("../services/invoice.service");
    const result = await ensureInvoiceAndXeroForDespatchNote(despatchNoteId);
    if (!result.ok) {
      res.status(400).json({
        ok: false,
        error: result.error,
        code: result.code,
      });
      return;
    }
    if (result.invoice && dn?.salesOrderId) {
      try {
        const { notifyInvoiceRaised } = await import("../services/salesOrderShipmentNotificationService");
        await notifyInvoiceRaised({
          salesOrderId: dn.salesOrderId,
          salesOrderNumber: so?.sales_order_number || `SO-${dn.salesOrderId}`,
          invoiceId: result.invoice.id,
          invoiceNumber: result.invoice.invoiceNumber,
          actorId: (req as any).userId ? Number((req as any).userId) : null,
        });
      } catch (notifyErr) {
        console.warn("[InvoiceController] In-app notification failed:", notifyErr);
      }
    }
    res.json({
      ok: true,
      invoice: result.invoice ? serializeInvoice(result.invoice) : undefined,
      created: result.created,
      xero: result.xero,
      xeroWarning: result.xero && !result.xero.ok ? result.xero.error : undefined,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to create invoice" });
  }
}

export async function handleUpdateInvoice(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ ok: false, error: "Invalid id" });
      return;
    }
    const result = await updateInvoice(id, req.body || {});
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json({ ok: true, invoice: serializeInvoice(result.invoice!) });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to update invoice" });
  }
}

export async function handleSendInvoiceToXero(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ ok: false, error: "Invalid id" });
      return;
    }
    const result = await sendInvoiceToXero(id);
    if (!result.ok) {
      res.status(result.code === "CUSTOMER_NOT_LINKED" ? 400 : 502).json(result);
      return;
    }
    const inv = await getInvoiceById(id);
    res.json({ ...result, invoice: inv ? await serializeInvoiceWithCharges(inv) : undefined });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to send invoice to Xero" });
  }
}

export async function handleConnectInvoiceToSalesOrder(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    const salesOrderId = Number(req.body?.sales_order_id);
    if (!Number.isFinite(id) || !Number.isFinite(salesOrderId)) {
      res.status(400).json({ ok: false, error: "invoice id and sales_order_id are required" });
      return;
    }
    const result = await connectInvoiceToSalesOrder(id, salesOrderId);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({ ok: true, invoice: serializeInvoice(result.invoice!) });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to connect invoice" });
  }
}

export async function handleUnlinkInvoiceFromSalesOrder(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ ok: false, error: "Invalid invoice id" });
      return;
    }
    const result = await unlinkInvoiceFromSalesOrder(id);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({ ok: true, invoice: serializeInvoice(result.invoice!) });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to unlink invoice" });
  }
}

export async function handleCreateSalesOrderFromInvoice(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ ok: false, error: "Invalid id" });
      return;
    }
    const result = await createSalesOrderFromInvoice(id);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({
      ok: true,
      sales_order_id: result.sales_order_id,
      sales_order_number: result.sales_order_number,
      invoice: result.invoice ? serializeInvoice(result.invoice) : undefined,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to create sales order from invoice" });
  }
}

export async function handleListSalesOrdersForConnect(req: Request, res: Response): Promise<void> {
  try {
    const search = String(req.query.search || "").trim();
    const orders = await listSalesOrdersForInvoiceConnect(search || undefined);
    res.json({ ok: true, sales_orders: orders });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to list sales orders" });
  }
}

export async function handleInvoicePdf(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ ok: false, error: "Invalid id" });
      return;
    }
    const inv = await getInvoiceById(id);
    if (!inv) {
      res.status(404).json({ ok: false, error: "Invoice not found" });
      return;
    }
    const rawItems = (inv.items || []).map((it) => ({
      product: it.product,
      description: it.description,
      lineNumber: it.lineNumber,
      unitPrice: Number(it.unitPrice) || 0,
      price: Number(it.unitPrice) || 0,
      quantity: Number(it.quantity) || 0,
      unit: it.unit,
      subtotal: Number(it.subtotal) || (Number(it.unitPrice) || 0) * (Number(it.quantity) || 0),
    }));

    const targetSubtotal = Number(inv.subtotal) || 0;
    const distributedItems = distributeMarkupInPdfItems(rawItems, targetSubtotal).map((it) => ({
      product: it.product,
      description: it.description,
      lineNumber: it.lineNumber,
      unitPrice: it.price,
      quantity: it.quantity,
      unit: it.unit,
      subtotal: it.subtotal,
    }));

    const customerPo =
      String(inv.customerPo || inv.salesOrder?.customer_po || "").trim() || "-";

    const contactName =
      (inv.salesOrder?.quotation as any)?.customer_contact ||
      (inv.customer as any)?.pointsOfContact ||
      inv.customerName ||
      "-";
    const customerEmail =
      inv.customerEmail ||
      inv.customer?.emailAddress ||
      inv.salesOrder?.customer_email ||
      "-";
    const customerPhone =
      inv.customerPhone ||
      inv.customer?.phoneNo ||
      inv.salesOrder?.customer_phone ||
      "-";
    const salesPerson = inv.salesOrder?.sales_person || "-";
    const billingAddress =
      inv.billingAddress ||
      inv.customer?.address ||
      inv.salesOrder?.customer_address ||
      "-";
    const shippingAddress =
      inv.shippingAddress ||
      inv.customer?.shippingAddress ||
      inv.customer?.address ||
      inv.salesOrder?.customer_address ||
      "-";
    const paymentTerms =
      inv.paymentTerms ||
      inv.customer?.paymentTerms ||
      inv.salesOrder?.payment_terms ||
      "Net 30";
    const shippingMethod =
      inv.carrierName ||
      inv.salesOrder?.shipping_method ||
      inv.customer?.shippingMethod ||
      "-";

    const chargeTotals = inv.salesOrder
      ? (await resolveInvoiceChargeTotalsForInvoice(inv, targetSubtotal)) ?? {
          subtotal: targetSubtotal,
          discountAmount: 0,
          shippingAmount: 0,
          certificationsAmount: 0,
          taxAmount: Number(inv.taxAmount) || 0,
          totalAmount: Number(inv.totalAmount) || 0,
          certificationsTitle: null,
        }
      : {
          subtotal: targetSubtotal,
          discountAmount: 0,
          shippingAmount: 0,
          certificationsAmount: 0,
          taxAmount: Number(inv.taxAmount) || 0,
          totalAmount: Number(inv.totalAmount) || 0,
          certificationsTitle: null,
        };

    const { revisionNo, signatureKind, signaturePayload } = await resolveInvoicePdfDespatchContext(inv);
    const pdf = await generateInvoicePDF({
      invoiceNumber: inv.invoiceNumber,
      revisionNo,
      salesOrderNumber: inv.salesOrderNumber || inv.salesOrder?.sales_order_number || (inv.salesOrderId ? `SO-${inv.salesOrderId}` : null),
      customerName: inv.customerName || inv.customer?.customerName || "-",
      contactName,
      customerEmail,
      customerPhone,
      salesPerson,
      customerPo,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      billingAddress,
      shippingAddress,
      carrierName: inv.carrierName,
      shipmentRef: inv.shipmentRef,
      shippingMethod,
      paymentTerms,
      currencyCode: inv.currencyCode,
      subtotal: chargeTotals.subtotal,
      discountAmount: chargeTotals.discountAmount,
      shippingAmount: chargeTotals.shippingAmount,
      certificationsAmount: chargeTotals.certificationsAmount,
      certificationsTitle: chargeTotals.certificationsTitle,
      taxAmount: chargeTotals.taxAmount,
      totalAmount: chargeTotals.totalAmount,
      amountPaid: Number(inv.amountPaid) || 0,
      xeroPaymentDate: inv.xeroPaymentDate,
      xeroPaymentAmount:
        inv.xeroPaymentAmount != null ? Number(inv.xeroPaymentAmount) : null,
      xeroPaymentReference: inv.xeroPaymentReference,
      xeroPaymentAccount: inv.xeroPaymentAccount,
      hsHtsCode: inv.hsHtsCode,
      eoriNumber: inv.eoriNumber,
      countryOfOrigin: inv.countryOfOrigin,
      signatureKind,
      signaturePayload,
      items: distributedItems,
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${(inv.invoiceNumber || `invoice-${id}`).replace(/[^\w.-]+/g, "_")}.pdf"`
    );
    res.send(pdf);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to generate invoice PDF" });
  }
}

export async function handlePreviewXeroInvoices(req: Request, res: Response): Promise<void> {
  try {
    const result = await previewXeroInvoicesForFetch();
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to preview Xero invoices" });
  }
}

export async function handleSearchXeroInvoicesForLink(req: Request, res: Response): Promise<void> {
  try {
    const q = String(req.query.q || "").trim();
    const result = await searchXeroInvoicesForLink(q);
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to search Xero invoices" });
  }
}

export async function handleImportOneXeroInvoice(req: Request, res: Response): Promise<void> {
  try {
    const result = await importOneXeroInvoice({
      xero_invoice_id: String(req.body?.xero_invoice_id || ""),
      sales_order_id: req.body?.sales_order_id != null ? Number(req.body.sales_order_id) : null,
    });
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    const inv = result.invoiceId ? await getInvoiceById(result.invoiceId) : null;
    res.json({ ok: true, invoiceId: result.invoiceId, invoice: inv ? await serializeInvoiceWithCharges(inv) : undefined });
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to import Xero invoice" });
  }
}

export async function handleSyncXeroInvoicesNow(req: Request, res: Response): Promise<void> {
  try {
    const full = req.body?.full === true || req.query.full === "1";
    const result = await syncAllXeroInvoicesNow({ full });
    res.json({ ...result });
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to sync invoices from Xero" });
  }
}

export async function handleCheckInvoiceNumberExists(req: Request, res: Response): Promise<void> {
  try {
    const number = String(req.query.number || "").trim();
    if (!number) {
      res.json({ ok: true, exists: false });
      return;
    }
    const { AppDataSource } = await import("../config/data-source");
    const { Invoice } = await import("../entity/Invoice");
    const salesOrderId = Number(req.query.sales_order_id);
    const inv = await AppDataSource.getRepository(Invoice).findOne({
      where: { invoiceNumber: number },
      select: ["id", "invoiceNumber", "salesOrderId", "despatchNoteId"],
    });
    if (
      inv &&
      Number.isFinite(salesOrderId) &&
      salesOrderId > 0 &&
      Number(inv.salesOrderId) === salesOrderId &&
      inv.despatchNoteId == null
    ) {
      res.json({ ok: true, exists: false, linkableOrphanOnSalesOrder: true });
      return;
    }
    res.json({ ok: true, exists: Boolean(inv) });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to check invoice number" });
  }
}

