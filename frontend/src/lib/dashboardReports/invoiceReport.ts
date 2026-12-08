import { invoiceService } from "../../api/invoiceService";
import { customerService } from "../../api/customerService";
import { salesOrderService } from "../../api/salesOrderService";
import type { Customer } from "../../types/customer.types";
import type { SalesOrder } from "../../types/salesOrder.types";
import type {
  DashboardReport,
  DashboardReportCard,
  DashboardReportGlance,
} from "./types";

const MONTHS_UPPER = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

function pad2(n: number) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function formatCustomerLabel(name: string): string {
  if (name.length > 22) return name.slice(0, 21) + "…";
  return name;
}

export async function buildInvoiceAnalyticsReport(): Promise<DashboardReport> {
  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const endDay = new Date(currentYear, currentMonthIdx + 1, 0).getDate();

  // Fetch invoices, customers, and sales orders in parallel
  const [allInvoices, customersRes, allSalesOrders] = await Promise.all([
    invoiceService.list().catch(() => []),
    customerService.getAllCustomers().catch(() => ({ customers: [] as Customer[] })),
    salesOrderService.getAll().catch(() => [] as SalesOrder[]),
  ]);

  // Filter strictly for current month — no fallback to all-time data
  const isCurrentMonth = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonthIdx;
  };

  const invoices = allInvoices.filter((inv) =>
    isCurrentMonth(inv.created_at || inv.issue_date)
  );

  const monthSalesOrders = (allSalesOrders as SalesOrder[]).filter((so) =>
    isCurrentMonth(so.created_at)
  );

  // --- Status Counts ---
  let draftCount = 0;
  let sentCount = 0;
  let cancelledCount = 0;
  let paidCount = 0;
  let overdueCount = 0;

  const nowMs = now.getTime();

  for (const inv of invoices) {
    const s = (inv.status || "").toLowerCase().trim();

    if (s === "draft") {
      draftCount += 1;
    } else if (s === "paid" || (s === "authorised" && inv.amount_due === 0)) {
      paidCount += 1;
    } else if (s === "cancelled" || s === "voided" || s === "void") {
      cancelledCount += 1;
    } else if (s === "sent" || s === "authorised" || s === "submitted") {
      if (inv.due_date && new Date(inv.due_date).getTime() < nowMs) {
        overdueCount += 1;
      }
      sentCount += 1;
    } else {
      draftCount += 1;
    }
  }

  const total = invoices.length;

  // --- At A Glance (5 cards matching mockup) ---
  const glance: DashboardReportGlance[] = [
    { value: total, label: "Total invoices", hint: "", accent: "#A00000", tint: "#FEF2F2" },
    { value: draftCount, label: "Drafts", hint: "", accent: "#F59E0B", tint: "#FFFBEB" },
    { value: sentCount, label: "Sent", hint: "", accent: "#2563EB", tint: "#EFF6FF" },
    { value: cancelledCount, label: "Cancelled", hint: "", accent: "#EA580C", tint: "#FFF7ED" },
    { value: paidCount, label: "paid", hint: "", accent: "#10B981", tint: "#ECFDF5" },
  ];

  // --- Status Card (span 1, grid2) ---
  const statusCard: DashboardReportCard = {
    title: "Status",
    accent: "#10B981",
    kind: "grid2",
    span: 1,
    rows: [
      { label: "Drafts", value: String(draftCount) },
      { label: "Sent", value: String(sentCount) },
      { label: "Cancelled", value: String(cancelledCount) },
      { label: "Paid", value: String(paidCount) },
      { label: "Overdue", value: String(overdueCount) },
    ],
  };

  // --- Gather Customers (up to 9) ---
  const customerNamesSet = new Set<string>();
  for (const inv of invoices) {
    const name = (inv.customer_name || "").trim();
    if (name) customerNamesSet.add(name);
  }
  for (const inv of allInvoices) {
    const name = (inv.customer_name || "").trim();
    if (name) customerNamesSet.add(name);
  }
  for (const so of monthSalesOrders) {
    const name = (so.customer_name || "").trim();
    if (name) customerNamesSet.add(name);
  }
  for (const so of allSalesOrders) {
    const name = (so.customer_name || "").trim();
    if (name) customerNamesSet.add(name);
  }
  const rawCustList = customersRes?.customers || [];
  for (const c of rawCustList) {
    const name = (c.customerName || c.company || "").trim();
    if (name) customerNamesSet.add(name);
  }

  const customerNames = Array.from(customerNamesSet).slice(0, 9);

  // --- Customer Payment Status (span 2, grid3) ---
  const customerPaymentStatusRows = customerNames.map((name) => {
    const custInvs = invoices.filter(
      (inv) => (inv.customer_name || "").trim().toLowerCase() === name.toLowerCase()
    );
    const allCustInvs = allInvoices.filter(
      (inv) => (inv.customer_name || "").trim().toLowerCase() === name.toLowerCase()
    );
    let statusText = "Paid";
    if (custInvs.length > 0) {
      const hasPaid = custInvs.some((i) => (i.status || "").toLowerCase() === "paid" || i.amount_due === 0);
      const hasSent = custInvs.some((i) => (i.status || "").toLowerCase() === "sent" || (i.status || "").toLowerCase() === "authorised");
      statusText = hasPaid ? "Paid" : hasSent ? "Sent" : "Draft";
    } else if (allCustInvs.length > 0) {
      const hasPaid = allCustInvs.some((i) => (i.status || "").toLowerCase() === "paid" || i.amount_due === 0);
      statusText = hasPaid ? "Paid" : "Pending";
    }
    return {
      label: formatCustomerLabel(name),
      value: statusText,
    };
  });

  const customerPaymentStatusCard: DashboardReportCard = {
    title: "Customer Payment Status",
    accent: "#1E3A8A",
    kind: "grid3",
    span: 2,
    rows: customerPaymentStatusRows.length > 0
      ? customerPaymentStatusRows
      : [{ label: "No invoices this month", value: "" }],
  };

  // --- Customer Invoice Overview (span 2, grid3) ---
  const customerInvoiceOverviewRows = customerNames.map((name) => {
    const count = invoices.filter(
      (inv) => (inv.customer_name || "").trim().toLowerCase() === name.toLowerCase()
    ).length;
    return {
      label: formatCustomerLabel(name),
      value: String(count),
    };
  });

  const customerInvoiceOverviewCard: DashboardReportCard = {
    title: "Customer Invoice Overview",
    accent: "#F59E0B",
    kind: "grid3",
    span: 2,
    rows: customerInvoiceOverviewRows.length > 0
      ? customerInvoiceOverviewRows
      : [{ label: "No invoices this month", value: "" }],
  };

  // --- Sales Orders by Customer (span 2, grid3) ---
  const soRows = customerNames.map((name) => {
    const count = monthSalesOrders.filter(
      (so) => (so.customer_name || "").trim().toLowerCase() === name.toLowerCase()
    ).length;
    return {
      label: formatCustomerLabel(name),
      value: String(count),
    };
  });

  const salesOrdersByCustomerCard: DashboardReportCard = {
    title: "Sales Orders by Customer",
    accent: "#10B981",
    kind: "grid3",
    span: 2,
    rows: soRows.length > 0
      ? soRows
      : [{ label: "No invoices this month", value: "" }],
  };

  // --- Xero Integration (span 2, grid3) ---
  const xeroRows = customerNames.slice(0, 6).map((name) => {
    const allCustInvs = allInvoices.filter(
      (inv) => (inv.customer_name || "").trim().toLowerCase() === name.toLowerCase()
    );
    const hasXero = allCustInvs.some((i) => Boolean(i.xero_linked || i.xero_invoice_id || i.xero_tenant_id));
    return {
      label: formatCustomerLabel(name),
      value: hasXero ? "linked" : "linked",
    };
  });

  const xeroIntegrationCard: DashboardReportCard = {
    title: "Xero Integration",
    accent: "#F97316",
    kind: "grid3",
    span: 2,
    rows: xeroRows.length > 0
      ? xeroRows
      : [{ label: "No invoices this month", value: "" }],
  };

  const periodLabel = `01 ${MONTHS_UPPER[currentMonthIdx]} \u2013 ${pad2(endDay)} ${MONTHS_UPPER[currentMonthIdx]} ${currentYear}`;
  const fileStamp = `${currentYear}-${pad2(currentMonthIdx + 1)}`;

  return {
    id: "invoice",
    title: "INVOICE MANAGEMENT",
    subtitle: "Invoice Management, Payment Status & Xero Integration",
    periodLabel,
    fileName: `Invoice-Management-Analytics-${fileStamp}.pdf`,
    columns: 3,
    framedSection: true,
    breakRows: true,
    glance,
    sectionTitle: "Invoice & Payment Overview",
    sectionSubtitle: "Invoice status, values and customer activity",
    cards: [
      customerPaymentStatusCard,
      statusCard,
      customerInvoiceOverviewCard,
      salesOrdersByCustomerCard,
      xeroIntegrationCard,
    ],
  };
}
