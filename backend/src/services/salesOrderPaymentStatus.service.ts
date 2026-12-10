import { AppDataSource } from "../config/data-source";
import { SalesOrder } from "../entity/SalesOrder";
import { Invoice } from "../entity/Invoice";
import {
  getShippableLinesForOrder,
  listDespatchNotesForOrder,
} from "./salesOrderShipmentService";
import { listInvoicesForSalesOrder } from "./invoice.service";

export type SalesOrderPaymentStatusValue =
  | "unpaid"
  | "partially_raised"
  | "invoice_raised"
  | "partially_paid"
  | "paid";

function norm(status: string | null | undefined): string {
  return String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

/** Map legacy DB values to canonical payment status. */
export function normalizeSalesOrderPaymentStatus(
  status: string | null | undefined
): SalesOrderPaymentStatusValue {
  const n = norm(status);
  if (n === "paid" || n === "fully_paid") return "paid";
  if (n === "partially_paid" || n === "partial") return "partially_paid";
  if (n === "partially_raised") return "partially_raised";
  if (n === "invoice_raised") return "invoice_raised";
  return "unpaid";
}

export function paymentStatusFromLinkedInvoices(
  invoices: Invoice[]
): "invoice_raised" | "partially_paid" | "paid" {
  if (!invoices.length) return "invoice_raised";

  let totalAmount = 0;
  let totalDue = 0;
  let totalPaid = 0;

  for (const inv of invoices) {
    totalAmount += Number(inv.totalAmount) || 0;
    totalDue += Number(inv.amountDue) || 0;
    totalPaid += Number(inv.amountPaid) || 0;
    const st = String(inv.status || "").toUpperCase();
    if (st === "PAID" && totalDue <= 0) {
      totalDue = 0;
    }
  }

  if (totalAmount > 0 && totalDue <= 0.01) return "paid";
  if (totalPaid > 0.01 && totalDue > 0.01) return "partially_paid";
  return "invoice_raised";
}

async function computePreXeroPaymentStatus(salesOrderId: number): Promise<
  "unpaid" | "partially_raised" | "invoice_raised"
> {
  const despatchNotes = await listDespatchNotesForOrder(salesOrderId);
  if (despatchNotes.length === 0) return "unpaid";

  const lines = await getShippableLinesForOrder(salesOrderId);
  // Use order remaining (unshipped qty), not shippable-now remaining — partial ship
  // with unfinished production must stay partially_raised, not invoice_raised/paid.
  const hasOrderRemaining = lines.some((l) => l.orderRemainingQty > 0);
  const invoices = await listInvoicesForSalesOrder(salesOrderId);

  const allNotesInvoiced =
    despatchNotes.length > 0 &&
    despatchNotes.every((dn) => invoices.some((inv) => inv.despatchNoteId === dn.id));

  const fullyDispatched = !hasOrderRemaining && lines.some((l) => l.shippedQty > 0);

  if (fullyDispatched && allNotesInvoiced && invoices.length > 0) {
    return "invoice_raised";
  }

  return "partially_raised";
}

/**
 * Recompute SO payment_status from dispatch notes, local invoices, and Xero payment snapshots.
 * Does not create or modify invoices in Xero.
 */
export async function syncSalesOrderPaymentStatus(
  salesOrderId: number
): Promise<SalesOrderPaymentStatusValue> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const so = await soRepo.findOne({ where: { id: salesOrderId } });
  if (!so) return "unpaid";

  const preXero = await computePreXeroPaymentStatus(salesOrderId);
  let next: SalesOrderPaymentStatusValue = preXero;

  const invoices = await listInvoicesForSalesOrder(salesOrderId);
  if (preXero === "invoice_raised" && invoices.length > 0) {
    const fromXero = paymentStatusFromLinkedInvoices(invoices);
    if (fromXero === "paid") next = "paid";
    else if (fromXero === "partially_paid") next = "partially_paid";
    else next = "invoice_raised";
  }

  if (norm(so.payment_status) !== next) {
    so.payment_status = next;
    await soRepo.save(so);
  }

  return next;
}
