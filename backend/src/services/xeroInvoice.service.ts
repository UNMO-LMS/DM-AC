/**
 * Xero ACCREC invoice ↔ AmpraCore Invoice entity sync.
 */
import { AppDataSource } from "../config/data-source";
import { Invoice } from "../entity/Invoice";
import { InvoiceItem } from "../entity/InvoiceItem";
import { SalesOrder } from "../entity/SalesOrder";
import { isXeroEnabled } from "../config/xeroFlags";
import {
  getPrimaryXeroTenantId,
  getXeroAccessTokenForTenant,
  resolveXeroCustomer,
} from "./xeroSync.service";
import { lookupMappedExternalId } from "./accountingMapping.service";
import { log } from "./xeroLogger";
import { connectInvoiceToSalesOrder } from "./invoice.service";
import { Customer } from "../entity/Customer";
import { buildXeroContactAddresses } from "../utils/xeroAddress";
import { addDaysToDateOnlyYmd, normalizeDateOnlyYmd, todayDateOnlyYmd } from "../utils/dateOnly";

const XERO_API = "https://api.xero.com/api.xro/2.0";

function formatXeroDateOnly(v: any): string | null {
  if (!v) return null;
  const m = String(v).match(/\/Date\((\d+)(?:[+-]\d+)?\)\//);
  if (m) return new Date(Number(m[1])).toISOString().slice(0, 10);
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Latest Xero "Record payment" row on an ACCREC invoice (Date paid, Account, Amount, Reference). */
function extractLatestXeroPayment(inv: any): {
  xeroPaymentDate: string | null;
  xeroPaymentAmount: number | null;
  xeroPaymentReference: string | null;
  xeroPaymentAccount: string | null;
} {
  const payments = Array.isArray(inv?.Payments) ? inv.Payments : [];
  if (!payments.length) {
    return {
      xeroPaymentDate: null,
      xeroPaymentAmount: null,
      xeroPaymentReference: null,
      xeroPaymentAccount: null,
    };
  }

  const withSortKey = payments.map((p: any) => {
    const dateStr = formatXeroDateOnly(p?.Date);
    const ms = dateStr ? new Date(dateStr).getTime() : 0;
    return { p, ms, dateStr };
  });
  withSortKey.sort((a, b) => b.ms - a.ms);
  const latest = withSortKey[0];
  const acct = latest.p?.Account || {};
  const code = String(acct.Code || "").trim();
  const name = String(acct.Name || "").trim();
  const accountLabel = [code, name].filter(Boolean).join(" - ") || null;
  const amount = Number(latest.p?.Amount);
  return {
    xeroPaymentDate: latest.dateStr,
    xeroPaymentAmount: Number.isFinite(amount) ? amount : null,
    xeroPaymentReference: String(latest.p?.Reference || "").trim() || null,
    xeroPaymentAccount: accountLabel,
  };
}

async function xeroGetJson(tenantId: string, path: string): Promise<any | null> {
  const token = await getXeroAccessTokenForTenant(tenantId);
  if (!token) return null;
  const res = await fetch(`${XERO_API}/${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Xero-tenant-id": tenantId,
      Accept: "application/json",
    },
  });
  if (!res.ok) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function xeroPostJson(
  tenantId: string,
  path: string,
  body: unknown
): Promise<{ ok: boolean; json?: any; text?: string; status: number }> {
  const token = await getXeroAccessTokenForTenant(tenantId);
  if (!token) return { ok: false, text: "token unavailable", status: 0 };
  const res = await fetch(`${XERO_API}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Xero-tenant-id": tenantId,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { ok: res.ok, json, text, status: res.status };
}

/** Pull readable ValidationErrors from a Xero ApiException body. */
function formatXeroInvoiceReject(json: any, text?: string): string {
  const msgs: string[] = [];
  const elements = Array.isArray(json?.Elements) ? json.Elements : [];
  for (const el of elements) {
    const errs = Array.isArray(el?.ValidationErrors) ? el.ValidationErrors : [];
    for (const e of errs) {
      const m = String(e?.Message || "").trim();
      if (m) msgs.push(m);
    }
    const lineErrs = Array.isArray(el?.LineItems)
      ? el.LineItems.flatMap((li: any) =>
          Array.isArray(li?.ValidationErrors) ? li.ValidationErrors.map((v: any) => String(v?.Message || "").trim()) : []
        )
      : [];
    for (const m of lineErrs) if (m) msgs.push(m);
  }
  if (msgs.length) return msgs.slice(0, 8).join("; ");
  const fallback = String(text || json?.Message || "validation failed").replace(/\s+/g, " ").trim();
  return fallback.slice(0, 400) || "Xero could not accept this invoice.";
}

const XERO_INVOICE_ADMIN_CONFIG_TIP =
  "Tip: XERO_DEFAULT_SO_ACCOUNT_CODE must be a Sales/Revenue account (not a purchase expense code). Optional: set XERO_DEFAULT_SALES_TAX_TYPE (e.g. OUTPUT2 or NONE).";

/** User-facing message for failed Xero invoice sync (no .env / admin tips). */
export function formatXeroInvoiceSyncErrorForUser(details: {
  text?: string;
  status?: number;
  json?: any;
  rawError?: string;
}): string {
  const text = String(details.text || "").trim();
  const raw = String(details.rawError || "").trim();

  if (text === "token unavailable" || (details.status === 0 && !details.json && !raw)) {
    return "Xero is not connected or your session has expired. Ask an admin to reconnect Xero in Settings. The invoice is saved in AmpraCore — you can sync to Xero after reconnecting.";
  }
  if (raw === "Xero integration disabled") {
    return "Xero integration is turned off. The invoice is saved in AmpraCore only.";
  }
  if (raw === "No Xero tenant configured") {
    return "No Xero organisation is linked. Ask an admin to connect Xero in Settings.";
  }
  if (
    raw.includes("XERO_DEFAULT_SO_ACCOUNT_CODE") ||
    raw.includes("XERO_DEFAULT_PO_ACCOUNT_CODE") ||
    raw.includes("not configured in backend .env")
  ) {
    return "Xero is not fully configured for invoicing. Ask an admin to complete Xero setup. The invoice is saved in AmpraCore.";
  }
  if (raw === "Customer is not linked to a Xero contact") {
    return "This customer is not linked to a Xero contact. Link the customer to Xero, then sync the invoice again.";
  }
  if (details.json || (text && text !== "token unavailable")) {
    const detail = formatXeroInvoiceReject(details.json, details.text);
    return `Xero could not accept this invoice: ${detail}`;
  }
  if (raw) return raw;
  return "Could not sync invoice to Xero. The invoice is saved in AmpraCore.";
}

async function resolveCustomerXeroContactId(customerId: number | null | undefined): Promise<string | null> {
  if (!customerId) return null;
  const mapped = await lookupMappedExternalId("xero", "customer", customerId);
  if (mapped) return mapped;
  const customer = await AppDataSource.getRepository(Customer).findOne({ where: { id: customerId } });
  const code = (customer?.customerCode || "").trim();
  const m = code.match(/^XERO-([a-f0-9-]+)(?:-\d+)?$/i);
  return m ? m[1] : null;
}

function mapXeroLines(inv: any): Array<{
  product: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  accountCode: string | null;
  taxRate: string | null;
  taxAmount: number;
  subtotal: number;
  xeroItemId: string | null;
}> {
  const lines = Array.isArray(inv.LineItems) ? inv.LineItems : [];
  return lines
    .filter((l: any) => l.Description || l.ItemCode || l.LineItemID)
    .map((l: any) => {
      const qty = Number(l.Quantity ?? 1) || 1;
      const unit = Number(l.UnitAmount ?? 0) || 0;
      const amount = Number(l.LineAmount ?? qty * unit) || 0;
      return {
        product: String(l.ItemCode || l.Description || "Item"),
        description: String(l.Description || l.ItemCode || "Item"),
        quantity: qty,
        unitPrice: unit,
        discount: Number(l.DiscountRate ?? l.DiscountAmount ?? 0) || 0,
        accountCode: l.AccountCode != null ? String(l.AccountCode) : null,
        taxRate: l.TaxType != null ? String(l.TaxType) : null,
        taxAmount: Number(l.TaxAmount ?? 0) || 0,
        subtotal: amount,
        xeroItemId: l.Item?.ItemID
          ? String(l.Item.ItemID)
          : l.ItemID
            ? String(l.ItemID)
            : null,
      };
    });
}

async function replaceInvoiceItems(
  invoiceId: number,
  lines: ReturnType<typeof mapXeroLines>
): Promise<void> {
  const itemRepo = AppDataSource.getRepository(InvoiceItem);
  await itemRepo.delete({ invoiceId });
  let lineNo = 1;
  for (const line of lines) {
    await itemRepo.save(
      itemRepo.create({
        invoiceId,
        lineNumber: lineNo++,
        product: line.product,
        description: line.description,
        quantity: line.quantity,
        unit: "ea",
        unitPrice: line.unitPrice,
        discount: line.discount,
        accountCode: line.accountCode,
        taxRate: line.taxRate,
        taxAmount: line.taxAmount,
        subtotal: line.subtotal,
        xeroItemId: line.xeroItemId,
      })
    );
  }
}

async function tryMatchSalesOrderId(reference: string | null, invNumber: string | null): Promise<number | null> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const candidates = [reference, invNumber].filter(Boolean).map((s) => String(s).trim());
  for (const c of candidates) {
    if (!c) continue;
    const byExact = await soRepo.findOne({ where: { sales_order_number: c } });
    if (byExact) return byExact.id;
    // Reference may be "SO-0042" embedded
    const m = c.match(/SO[#\-]?\s*(\d+)/i);
    if (m) {
      const padded = `SO-${m[1].padStart(4, "0")}`;
      const byPad = await soRepo.findOne({ where: { sales_order_number: padded } });
      if (byPad) return byPad.id;
      const byLoose = await soRepo
        .createQueryBuilder("so")
        .where("so.sales_order_number LIKE :q", { q: `%${m[1]}%` })
        .getOne();
      if (byLoose) return byLoose.id;
    }
    // INV-NNNNN → try matching as SO-NNNNN (Xero invoice number maps to AmpraCore SO number)
    const invMatch = c.match(/INV[#\-]?\s*(\d+)/i);
    if (invMatch) {
      const soNum = `SO-${invMatch[1].padStart(4, "0")}`;
      const bySoNum = await soRepo.findOne({ where: { sales_order_number: soNum } });
      if (bySoNum) return bySoNum.id;
    }
  }
  return null;
}

/**
 * Upsert AmpraCore Invoice from Xero ACCREC (does NOT create a Sales Order).
 */
export async function syncInvoiceEntityFromXero(
  tenantId: string,
  xeroInvoiceId: string,
  options: { autoLinkSalesOrder?: boolean } = {}
): Promise<{
  ok: boolean;
  skipped?: boolean;
  action?: "create" | "update";
  invoiceId?: number;
  suggestedSalesOrderId?: number | null;
  error?: string;
}> {
  if (!isXeroEnabled()) return { ok: true, skipped: true };
  // Inbound cron gate lives in syncInvoiceFromXero; Sync Now / Fetch call this directly.

  const normalizedTenant = String(tenantId).trim();
  const invId = String(xeroInvoiceId).trim();
  const t0 = Date.now();

  try {
    const json = await xeroGetJson(normalizedTenant, `Invoices/${invId}`);
    const inv = json?.Invoices?.[0];
    if (!inv) return { ok: false, error: "Failed to fetch Invoice from Xero" };
    if (String(inv.Type || "").toUpperCase() !== "ACCREC") {
      return { ok: true, skipped: true };
    }

    const contact = inv.Contact || {};
    const contactId = String(contact.ContactID || "").trim();
    const contactName = String(contact.Name || "").trim();
    if (!contactId) return { ok: false, error: "Xero Invoice has no customer" };

    const customerId = await resolveXeroCustomer(contactId, contactName);
    const invNumber = inv.InvoiceNumber != null ? String(inv.InvoiceNumber).trim() : null;
    const reference = inv.Reference != null ? String(inv.Reference).trim() : null;
    const lines = mapXeroLines(inv);
    if (!lines.length) return { ok: false, error: "Xero Invoice has no line items" };

    const contactAddresses = Array.isArray(contact.Addresses) ? contact.Addresses : [];
    const pobox = contactAddresses.find(
      (a: any) => String(a?.AddressType || "").toUpperCase() === "POBOX"
    );
    const street = contactAddresses.find(
      (a: any) => String(a?.AddressType || "").toUpperCase() === "STREET"
    );
    const formatContactAddr = (a: any): string | null => {
      if (!a) return null;
      const bits = [
        a.AddressLine1,
        a.AddressLine2,
        a.AddressLine3,
        a.AddressLine4,
        a.City,
        a.Region,
        a.PostalCode,
        a.Country,
      ]
        .map((x) => String(x || "").trim())
        .filter(Boolean);
      return bits.length ? bits.join(", ") : null;
    };
    const billingFromContact = formatContactAddr(pobox) || formatContactAddr(street);
    const shippingFromContact = formatContactAddr(street) || formatContactAddr(pobox);

    const invRepo = AppDataSource.getRepository(Invoice);
    let existing = await invRepo.findOne({
      where: { xeroTenantId: normalizedTenant, xeroInvoiceId: invId },
    });

    const amountDue = Number(inv.AmountDue ?? 0) || 0;
    const amountPaid = Number(inv.AmountPaid ?? 0) || 0;
    const total = Number(inv.Total ?? 0) || 0;
    const payment = extractLatestXeroPayment(inv);
    const suggestedSoId = await tryMatchSalesOrderId(reference, invNumber);

    const fields = {
      customerId: customerId || null,
      customerName: contactName || null,
      billingAddress: billingFromContact,
      shippingAddress: shippingFromContact,
      issueDate: formatXeroDateOnly(inv.Date),
      dueDate: formatXeroDateOnly(inv.DueDate),
      subtotal: Number(inv.SubTotal ?? 0) || 0,
      taxAmount: Number(inv.TotalTax ?? 0) || 0,
      totalAmount: total,
      amountDue,
      amountPaid,
      ...payment,
      currencyCode: inv.CurrencyCode || "GBP",
      status: String(inv.Status || "AUTHORISED"),
      includeTax: true,
      xeroTenantId: normalizedTenant,
      xeroInvoiceId: invId,
      xeroInvoiceNumber: invNumber,
      xeroReference: reference,
      invoiceNumber: existing?.invoiceNumber || invNumber || `XERO-${invId.slice(0, 8)}`,
    };

    if (existing) {
      Object.assign(existing, fields);
      await invRepo.save(existing);
      await replaceInvoiceItems(existing.id, lines);

      // Auto-link if not yet connected and a matching SO exists
      if (!existing.salesOrderId && suggestedSoId) {
        const alreadyLinked = await invRepo.findOne({ where: { salesOrderId: suggestedSoId } });
        if (!alreadyLinked) {
          const linkResult = await connectInvoiceToSalesOrder(existing.id, suggestedSoId);
          if (linkResult.ok) {
            console.log(`[XeroInvoice] Auto-linked existing invoice ${existing.id} to SO ${suggestedSoId}`);
            existing.salesOrderId = suggestedSoId;
          }
        }
      }

      if (existing.salesOrderId) {
        const { syncSalesOrderPaymentStatus } = await import("./salesOrderPaymentStatus.service");
        await syncSalesOrderPaymentStatus(existing.salesOrderId);
      }

      return {
        ok: true,
        action: "update",
        invoiceId: existing.id,
        suggestedSalesOrderId: existing.salesOrderId || suggestedSoId,
      };
    }

    const created = invRepo.create({
      ...fields,
      salesOrderId: null,
      salesOrderNumber: null,
      eoriNumber: "GB044729115000",
      countryOfOrigin: "UK",
    });
    await invRepo.save(created);
    await replaceInvoiceItems(created.id, lines);

    // Auto-link to existing Sales Order if a match is found (avoid duplicates)
    let autoLinkedSoId: number | null = null;
    if (suggestedSoId) {
      const alreadyLinked = await invRepo.findOne({ where: { salesOrderId: suggestedSoId } });
      if (!alreadyLinked) {
        const linkResult = await connectInvoiceToSalesOrder(created.id, suggestedSoId);
        if (linkResult.ok) {
          autoLinkedSoId = suggestedSoId;
          console.log(`[XeroInvoice] Auto-linked invoice ${created.id} to SO ${suggestedSoId}`);
        }
      }
    }

    log({
      level: "info",
      component: "xero-so-inbound",
      tenantId: normalizedTenant,
      xeroEntityId: invId,
      mrpEntityId: created.id,
      action: "create",
      durationMs: Date.now() - t0,
      ...(autoLinkedSoId ? { linkedSalesOrderId: autoLinkedSoId } : {}),
    });

    return {
      ok: true,
      action: "create",
      invoiceId: created.id,
      suggestedSalesOrderId: autoLinkedSoId || suggestedSoId,
    };
  } catch (err: any) {
    log({
      level: "error",
      component: "xero-so-inbound",
      tenantId: normalizedTenant,
      xeroEntityId: invId,
      action: "error",
      errorMessage: err.message,
      durationMs: Date.now() - t0,
    });
    return { ok: false, error: err.message };
  }
}

export async function sendInvoiceToXero(invoiceId: number): Promise<{
  ok: boolean;
  xeroInvoiceId?: string;
  xeroInvoiceNumber?: string;
  error?: string;
  code?: string;
  customerId?: number;
  customerName?: string;
}> {
  if (!isXeroEnabled()) {
    return {
      ok: false,
      error: formatXeroInvoiceSyncErrorForUser({ rawError: "Xero integration disabled" }),
    };
  }
  const tenant = await getPrimaryXeroTenantId();
  if (!tenant) {
    return {
      ok: false,
      error: formatXeroInvoiceSyncErrorForUser({ rawError: "No Xero tenant configured" }),
    };
  }

  const accountCode =
    (process.env.XERO_DEFAULT_SO_ACCOUNT_CODE || "").trim() ||
    (process.env.XERO_DEFAULT_PO_ACCOUNT_CODE || "").trim();
  if (!accountCode) {
    const rawError =
      "XERO_DEFAULT_SO_ACCOUNT_CODE (or XERO_DEFAULT_PO_ACCOUNT_CODE) is not configured in backend .env";
    console.warn("[Xero invoice]", rawError, XERO_INVOICE_ADMIN_CONFIG_TIP);
    return {
      ok: false,
      error: formatXeroInvoiceSyncErrorForUser({ rawError }),
    };
  }

  const invRepo = AppDataSource.getRepository(Invoice);
  const invoice = await invRepo.findOne({ where: { id: invoiceId }, relations: ["items", "customer"] });
  if (!invoice) return { ok: false, error: "Invoice not found" };
  if (!invoice.items?.length) return { ok: false, error: "Invoice has no line items" };

  const contactId = await resolveCustomerXeroContactId(invoice.customerId);
  if (!contactId) {
    return {
      ok: false,
      code: "CUSTOMER_NOT_LINKED",
      error: formatXeroInvoiceSyncErrorForUser({
        rawError: "Customer is not linked to a Xero contact",
      }),
      customerId: invoice.customerId ?? undefined,
      customerName: invoice.customerName || invoice.customer?.customerName || undefined,
    };
  }

  // Xero invoices take billing/delivery from the Contact (not per-invoice fields).
  // Push AmpraCore invoice (or customer) addresses onto the contact before create/update.
  const cust = invoice.customer;
  const addresses = buildXeroContactAddresses({
    billingAddress: invoice.billingAddress || cust?.billingAddress,
    shippingAddress: invoice.shippingAddress || cust?.shippingAddress,
    fallbackAddress: cust?.address,
  });
  if (addresses?.length) {
    await xeroPostJson(tenant, "Contacts", {
      Contacts: [{ ContactID: contactId, Addresses: addresses }],
    });
  }

  const taxType = (process.env.XERO_DEFAULT_SALES_TAX_TYPE || "").trim();
  const issueDate = normalizeDateOnlyYmd(invoice.issueDate) || todayDateOnlyYmd();
  const dueDate =
    normalizeDateOnlyYmd(invoice.dueDate) || addDaysToDateOnlyYmd(issueDate, 30, issueDate);

  const outboundStatusRaw = (process.env.XERO_OUTBOUND_INVOICE_STATUS || "DRAFT").trim().toUpperCase();
  const xeroInvoiceStatus =
    outboundStatusRaw === "AUTHORISED" || outboundStatusRaw === "SUBMITTED"
      ? outboundStatusRaw
      : "DRAFT";

  const LineItems = invoice.items.map((it) => {
    const qty = Math.max(0.0001, Number(it.quantity) || 1);
    const unit = Number(it.unitPrice) || 0;
    const disc = Number(it.discount) || 0;
    const line: Record<string, unknown> = {
      Description: (it.description || it.product || "Item").slice(0, 4000),
      Quantity: qty,
      UnitAmount: unit,
      AccountCode: it.accountCode || accountCode,
    };
    // DiscountRate is a percentage (0–100). Only send when it looks like a rate, not a £ amount.
    if (disc > 0 && disc <= 100) line.DiscountRate = disc;
    if (taxType) line.TaxType = taxType;
    return line;
  });

  const reference = (
    invoice.shipmentRef ||
    invoice.salesOrderNumber ||
    invoice.xeroReference ||
    invoice.invoiceNumber ||
    ""
  )
    .toString()
    .slice(0, 255);

  const payload: Record<string, unknown> = {
    Type: "ACCREC",
    Contact: { ContactID: contactId },
    Date: issueDate,
    DueDate: dueDate,
    LineItems,
    Reference: reference,
    Status: xeroInvoiceStatus,
    LineAmountTypes: invoice.includeTax === false ? "Exclusive" : "Exclusive",
  };
  if (invoice.currencyCode) payload.CurrencyCode = invoice.currencyCode;
  // Prefer AmpraCore invoice number; Xero rejects duplicates — strip prefix if already used by leaving to Xero? Keep ours.
  const invNo = (invoice.xeroInvoiceNumber || invoice.invoiceNumber || "").trim();
  if (invNo) payload.InvoiceNumber = invNo.slice(0, 255);
  if (invoice.xeroInvoiceId) payload.InvoiceID = invoice.xeroInvoiceId;

  // summarizeErrors=false surfaces per-element ValidationErrors
  const result = await xeroPostJson(tenant, "Invoices?summarizeErrors=false", { Invoices: [payload] });
  const saved = result.json?.Invoices?.[0];
  const savedId = saved?.InvoiceID ? String(saved.InvoiceID).trim() : "";
  if (!result.ok || !savedId || savedId === "00000000-0000-0000-0000-000000000000") {
    console.warn("[Xero invoice] API rejected invoice:", result.text?.slice(0, 500), XERO_INVOICE_ADMIN_CONFIG_TIP);
    return {
      ok: false,
      error: formatXeroInvoiceSyncErrorForUser({
        text: result.text,
        status: result.status,
        json: result.json,
      }),
    };
  }

  invoice.xeroTenantId = tenant;
  invoice.xeroInvoiceId = savedId;
  invoice.xeroInvoiceNumber =
    saved.InvoiceNumber != null ? String(saved.InvoiceNumber) : invoice.xeroInvoiceNumber;
  const savedStatus = String(saved?.Status || xeroInvoiceStatus).toUpperCase();
  invoice.status = savedStatus === "AUTHORISED" ? "AUTHORISED" : "DRAFT";
  if (!invoice.dueDate) invoice.dueDate = dueDate;
  if (!invoice.issueDate) invoice.issueDate = issueDate;
  await invRepo.save(invoice);

  return {
    ok: true,
    xeroInvoiceId: invoice.xeroInvoiceId,
    xeroInvoiceNumber: invoice.xeroInvoiceNumber || undefined,
  };
}

export type XeroInvoiceLinkSearchRow = {
  xero_invoice_id: string;
  invoice_number: string | null;
  customer_name: string | null;
  reference: string | null;
  total: number;
  amount_due: number;
  status: "already_synced" | "new";
  mrp_invoice_id?: number;
  sales_order_id?: number | null;
  suggested_sales_order_id?: number | null;
};

function escapeXeroWhereLiteral(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

async function loadSyncedXeroInvoicesById(): Promise<{
  tenantId: string | null;
  byXero: Map<string, Pick<Invoice, "id" | "xeroInvoiceId" | "salesOrderId">>;
}> {
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return { tenantId: null, byXero: new Map() };
  const invRepo = AppDataSource.getRepository(Invoice);
  const existing = await invRepo.find({
    where: { xeroTenantId: tenantId },
    select: ["id", "xeroInvoiceId", "salesOrderId"],
    take: 10000,
  });
  const byXero = new Map(
    existing.filter((i) => i.xeroInvoiceId).map((i) => [String(i.xeroInvoiceId), i])
  );
  return { tenantId, byXero };
}

async function xeroAccrecInvoiceToLinkRow(
  inv: any,
  byXero: Map<string, Pick<Invoice, "id" | "xeroInvoiceId" | "salesOrderId">>
): Promise<XeroInvoiceLinkSearchRow | null> {
  if (String(inv.Type || "").toUpperCase() !== "ACCREC") return null;
  const id = String(inv.InvoiceID || "").trim();
  if (!id) return null;
  const hit = byXero.get(id);
  const reference = inv.Reference != null ? String(inv.Reference) : null;
  const invNumber = inv.InvoiceNumber != null ? String(inv.InvoiceNumber) : null;
  if (hit) {
    return {
      xero_invoice_id: id,
      invoice_number: invNumber,
      customer_name: inv.Contact?.Name != null ? String(inv.Contact.Name) : null,
      reference,
      total: Number(inv.Total) || 0,
      amount_due: Number(inv.AmountDue) || 0,
      status: "already_synced",
      mrp_invoice_id: hit.id,
      sales_order_id: hit.salesOrderId,
    };
  }
  const suggested = await tryMatchSalesOrderId(reference, invNumber);
  return {
    xero_invoice_id: id,
    invoice_number: invNumber,
    customer_name: inv.Contact?.Name != null ? String(inv.Contact.Name) : null,
    reference,
    total: Number(inv.Total) || 0,
    amount_due: Number(inv.AmountDue) || 0,
    status: "new",
    suggested_sales_order_id: suggested,
  };
}

/** Search Xero ACCREC invoices by number or reference (for SO link modal). */
export async function searchXeroInvoicesForLink(search: string): Promise<{
  ok: boolean;
  invoices: XeroInvoiceLinkSearchRow[];
  error?: string;
}> {
  const q = search.trim();
  if (!q) return { ok: true, invoices: [] };
  if (!isXeroEnabled()) return { ok: false, invoices: [], error: "Xero integration disabled" };

  const { tenantId, byXero } = await loadSyncedXeroInvoicesById();
  if (!tenantId) return { ok: false, invoices: [], error: "No Xero tenant" };

  const esc = escapeXeroWhereLiteral(q);
  const whereClauses = [
    `Type=="ACCREC"&&InvoiceNumber=="${esc}"`,
    `Type=="ACCREC"&&InvoiceNumber.Contains("${esc}")`,
    `Type=="ACCREC"&&Reference.Contains("${esc}")`,
  ];

  const seen = new Set<string>();
  const rows: XeroInvoiceLinkSearchRow[] = [];

  for (const where of whereClauses) {
    if (rows.length >= 40) break;
    const pageJson = await xeroGetJson(tenantId, `Invoices?where=${encodeURIComponent(where)}`);
    const batch = pageJson?.Invoices || [];
    if (!Array.isArray(batch)) continue;
    for (const inv of batch) {
      const row = await xeroAccrecInvoiceToLinkRow(inv, byXero);
      if (!row || seen.has(row.xero_invoice_id)) continue;
      seen.add(row.xero_invoice_id);
      rows.push(row);
      if (rows.length >= 40) break;
    }
    if (rows.length > 0 && where === whereClauses[0]) break;
  }

  return { ok: true, invoices: rows };
}

export async function previewXeroInvoicesForFetch(): Promise<{
  ok: boolean;
  invoices: XeroInvoiceLinkSearchRow[];
  error?: string;
}> {
  if (!isXeroEnabled()) return { ok: false, invoices: [], error: "Xero integration disabled" };
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return { ok: false, invoices: [], error: "No Xero tenant" };

  const { byXero } = await loadSyncedXeroInvoicesById();
  const rows: XeroInvoiceLinkSearchRow[] = [];

  for (let page = 1; page <= 20; page++) {
    const pageJson = await xeroGetJson(
      tenantId,
      `Invoices?page=${page}&where=${encodeURIComponent('Type=="ACCREC"')}`
    );
    const batch = pageJson?.Invoices || [];
    if (!Array.isArray(batch) || batch.length === 0) break;

    for (const inv of batch) {
      const row = await xeroAccrecInvoiceToLinkRow(inv, byXero);
      if (row) rows.push(row);
    }
    if (batch.length < 100) break;
  }

  return { ok: true, invoices: rows };
}

export async function importOneXeroInvoice(input: {
  xero_invoice_id: string;
  sales_order_id?: number | null;
}): Promise<{ ok: boolean; invoiceId?: number; error?: string; suggestedSalesOrderId?: number | null }> {
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return { ok: false, error: "No Xero tenant" };
  const synced = await syncInvoiceEntityFromXero(tenantId, input.xero_invoice_id, {
    autoLinkSalesOrder: false,
  });
  if (!synced.ok || !synced.invoiceId) return { ok: false, error: synced.error || "Import failed" };

  if (input.sales_order_id) {
    const linked = await connectInvoiceToSalesOrder(synced.invoiceId, Number(input.sales_order_id));
    if (!linked.ok) return { ok: false, error: linked.error };
  }
  return {
    ok: true,
    invoiceId: synced.invoiceId,
    suggestedSalesOrderId: synced.suggestedSalesOrderId,
  };
}

/** Run full inbound poll into Invoice entities (used by Sync Now + cron bridge). */
export async function syncAllXeroInvoicesNow(options: { full?: boolean } = {}): Promise<{
  ok: boolean;
  listed: number;
  synced: number;
  errors: number;
  skipped: number;
  error?: string;
}> {
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return { ok: false, listed: 0, synced: 0, errors: 0, skipped: 0, error: "No Xero tenant" };

  let listed = 0;
  let synced = 0;
  let errors = 0;
  let skipped = 0;

  for (let page = 1; page <= 50; page++) {
    const pageJson = await xeroGetJson(
      tenantId,
      `Invoices?page=${page}&where=${encodeURIComponent('Type=="ACCREC"')}`
    );
    const batch = pageJson?.Invoices || [];
    if (!Array.isArray(batch) || batch.length === 0) break;
    listed += batch.length;
    for (const inv of batch) {
      const id = String(inv.InvoiceID || "").trim();
      if (!id) continue;
      const r = await syncInvoiceEntityFromXero(tenantId, id, { autoLinkSalesOrder: false });
      if (r.skipped) skipped += 1;
      else if (r.ok) synced += 1;
      else errors += 1;
    }
    if (batch.length < 100) break;
    if (!options.full && page >= 5) break;
  }

  return { ok: errors === 0, listed, synced, errors, skipped };
}
