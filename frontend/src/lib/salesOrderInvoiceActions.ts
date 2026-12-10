import toast from "react-hot-toast";
import { askConfirm } from "./askConfirm";
import { invoiceService } from "../api/invoiceService";
import { integrationService } from "../api/integrationService";
import type { Invoice } from "../types/invoice.types";

export function isSalesOrderPaid(paymentStatus?: string | null): boolean {
  return String(paymentStatus || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_") === "paid";
}

export function isSalesOrderInvoiceEligible(paymentStatus?: string | null): boolean {
  const norm = String(paymentStatus || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return norm === "invoice_raised" || norm === "paid" || norm === "fully_paid" || norm === "partial";
}

/** Ensure AmpraCore customer is linked to a Xero contact (match → link, or create). */
export async function ensureCustomerLinkedToXero(opts: {
  customerId: number;
  customerName: string;
}): Promise<boolean> {
  const name = opts.customerName.trim() || "Customer";
  try {
    const match = await integrationService.matchXeroCustomer(name);
    if (match?.hasMatch && match.matches?.[0]) {
      const m = match.matches[0];
      const useExisting = await askConfirm({
        title: "Customer already exists in Xero",
        message: `“${name}” matches Xero contact “${m.external_name}”. Link them?`,
        confirmText: "Yes, link",
        cancelText: "Create new in Xero",
        type: "warning",
      });
      if (useExisting) {
        const linked = await integrationService.useExistingXeroCustomer({
          external_id: m.external_id,
          external_name: m.external_name,
          mrp_customer_id: opts.customerId,
          ampra_name: name,
        });
        if (!linked?.ok) {
          toast.error(linked?.error || "Failed to link customer");
          return false;
        }
        toast.success("Customer linked to Xero");
        return true;
      }
    }

    const create = await askConfirm({
      title: "Create this customer in Xero?",
      message: `“${name}” is not linked to Xero. Create a customer contact and link it?`,
      confirmText: "Create in Xero",
      cancelText: "Cancel",
      type: "info",
    });
    if (!create) return false;

    const created = await integrationService.createCustomerInXero(opts.customerId);
    if (!created?.ok) {
      toast.error(created?.error || "Failed to create customer in Xero");
      return false;
    }
    toast.success("Customer created in Xero");
    return true;
  } catch (err: any) {
    toast.error(err?.response?.data?.error || err?.message || "Customer Xero link failed");
    return false;
  }
}

/** Send invoice to Xero; if customer is unlinked, prompt to link/create then retry. */
export async function sendInvoiceToXeroWithCustomerPrompt(invoiceId: number): Promise<{
  ok: boolean;
  invoice?: Invoice;
  error?: string;
}> {
  const attempt = async () => invoiceService.sendToXero(invoiceId);

  let result = await attempt();
  if (result?.ok) return { ok: true, invoice: result.invoice };

  const data = result as {
    ok?: boolean;
    code?: string;
    customerId?: number;
    customerName?: string;
    error?: string;
  };

  if (data?.code === "CUSTOMER_NOT_LINKED" && data.customerId) {
    const linked = await ensureCustomerLinkedToXero({
      customerId: data.customerId,
      customerName: data.customerName || "Customer",
    });
    if (!linked) return { ok: false, error: data.error || "Customer not linked" };
    result = await attempt();
    if (result?.ok) return { ok: true, invoice: result.invoice };
    return { ok: false, error: result?.error || "Failed to send invoice to Xero" };
  }

  return { ok: false, error: result?.error || "Failed to send invoice to Xero" };
}

/** Create invoice from Paid SO, optionally push to Xero. Returns the invoice or null. */
export async function createInvoiceFromPaidSalesOrder(
  salesOrderId: number
): Promise<Invoice | null> {
  try {
    const created = await invoiceService.createFromSalesOrder(salesOrderId);
    if (!created?.ok || !created.invoice) {
      if (created?.code === "INVOICE_EXISTS" && created.invoice) {
        toast(`Invoice ${created.invoice.invoice_number} already exists`, { icon: "ℹ️" });
        return created.invoice;
      }
      toast.error(created?.error || "Failed to create invoice");
      return null;
    }
    toast.success(`Invoice ${created.invoice.invoice_number} created`);

    const send = await askConfirm({
      title: "Create this invoice in Xero as well?",
      message: `Push ${created.invoice.invoice_number} to Xero as an ACCREC invoice?`,
      confirmText: "Yes, create in Xero",
      cancelText: "Not now",
      type: "info",
    });

    if (send) {
      const toastId = toast.loading("Sending invoice to Xero…");
      try {
        const result = await sendInvoiceToXeroWithCustomerPrompt(created.invoice.id);
        if (!result.ok) {
          toast.error(result.error || "Failed to send to Xero", { id: toastId });
        } else {
          toast.success("Invoice created in Xero", { id: toastId });
          return result.invoice || created.invoice;
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.error || err?.message || "Failed to send to Xero", {
          id: toastId,
        });
      }
    }

    return created.invoice;
  } catch (err: any) {
    const data = err?.response?.data;
    if (data?.code === "INVOICE_EXISTS" && data?.invoice) {
      toast(`Invoice ${data.invoice.invoice_number} already exists`, { icon: "ℹ️" });
      return data.invoice as Invoice;
    }
    toast.error(data?.error || err?.message || "Failed to create invoice");
    return null;
  }
}

/** Resolve invoices for an SO: open first, or list page if many. */
export async function resolveSalesOrderInvoices(
  salesOrderId: number
): Promise<{ invoices: Invoice[]; none: boolean }> {
  const invoices = await invoiceService.list({ sales_order_id: salesOrderId });
  return { invoices, none: invoices.length === 0 };
}
