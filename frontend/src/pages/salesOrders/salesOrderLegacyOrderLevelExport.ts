import { exportToCsv } from "../../lib/exportCsv";
import type { SalesOrder } from "../../types/salesOrder.types";

const fmtDate = (d?: string | null) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

/**
 * Previous All Sales Orders export (one row per order, included Email column).
 * Not used by the Export button while job-monitoring line export is active.
 */
export function exportSalesOrdersOrderLevelCsv(rows: SalesOrder[]): void {
  exportToCsv(`sales-orders-${new Date().toISOString().slice(0, 10)}`, rows, [
    { header: "SO Number", value: (o) => o.sales_order_number || `SO-${o.id}` },
    {
      header: "Customer",
      value: (o) => o.customer?.customerName || o.customer_name || "",
    },
    { header: "Email", value: (o) => o.customer_email || "" },
    { header: "Owner", value: (o) => o.sales_person || "" },
    { header: "Payment", value: (o) => o.payment_status || "" },
    { header: "Shipped", value: (o) => o.shipped_status || "" },
    { header: "Status", value: (o) => o.status || "" },
    { header: "Created", value: (o) => fmtDate(o.created_at) },
    { header: "Total", value: (o) => String(o.total_amount ?? "") },
  ]);
}