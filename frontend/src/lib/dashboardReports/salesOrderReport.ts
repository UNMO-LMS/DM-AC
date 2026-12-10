import { salesOrderService } from "../../api/salesOrderService";
import { computeSalesOrderStats, bucketOf } from "../../hooks/useSalesOrders";
import type { DashboardReport, DashboardReportCard, SalesOrderTrendPoint } from "./types";
import type { SalesOrder } from "../../types/salesOrder.types";

function pad2(num: number) {
  return String(Math.max(0, num)).padStart(2, "0");
}

function formatCurrencyK(val: number): string {
  if (!val || val === 0) return "£0";
  if (val >= 1_000_000) {
    const m = (val / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return `£${m}M`;
  }
  if (val >= 1_000) {
    const k = (val / 1_000).toFixed(1).replace(/\.0$/, "");
    return `£${k}k`;
  }
  return `£${Math.round(val).toLocaleString("en-GB")}`;
}

export async function buildSalesOrderAnalyticsReport(): Promise<DashboardReport> {
  const orders: SalesOrder[] = await salesOrderService.getAll().catch(() => []);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();
  const endDay = new Date(currentYear, currentMonthIdx + 1, 0).getDate();
  const monthsUpper = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const monthsShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const periodLabel = `01 ${monthsUpper[currentMonthIdx]} – ${pad2(endDay)} ${monthsUpper[currentMonthIdx]} ${currentYear}`;

  const isCurrentMonth = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonthIdx;
  };

  // Filter Sales Orders strictly for current month
  const monthOrders = orders.filter((o) => isCurrentMonth(o.created_at));
  const stats = computeSalesOrderStats(monthOrders);

  // 1. AT A GLANCE (5 cards for Current Month)
  const totalOrders = stats.kpis.total;
  const draftOrders = stats.kpis.draft;
  const inProgressOrders = stats.kpis.inProgress;
  const pendingOrders = stats.kpis.pending;
  const completedOrders = stats.kpis.completed;
  const cancelledOrders = stats.kpis.cancelled;

  const totalValue = stats.kpis.totalValue;
  const draftValue = stats.kpis.draftValue;
  const inProgressValue = stats.kpis.inProgressValue;
  const pendingValue = stats.kpis.pendingValue;
  const completedValue = stats.kpis.completedValue;

  // 2. Middle Section: Sales Order Trend (3 trailing months) & Fulfillment Funnel (Current Month)
  const trendPoints: SalesOrderTrendPoint[] = [];
  for (let i = 0; i < 3; i++) {
    const mIdx = (currentMonthIdx - 2 + i + 12) % 12;
    const mYear = currentMonthIdx - 2 + i < 0 ? currentYear - 1 : currentYear;
    const mName = monthsShort[mIdx];
    const mOrders = orders.filter((o) => {
      if (!o.created_at) return false;
      const d = new Date(o.created_at);
      return !isNaN(d.getTime()) && d.getFullYear() === mYear && d.getMonth() === mIdx;
    });
    const mStats = computeSalesOrderStats(mOrders);
    trendPoints.push({
      month: mName,
      created: mStats.kpis.total,
      completed: mStats.kpis.completed,
      inProgress: mStats.kpis.inProgress,
    });
  }

  const maxValInPoints = Math.max(
    0,
    ...trendPoints.map((p) => Math.max(p.created, p.completed, p.inProgress))
  );
  const maxTrendVal = Math.max(10, Math.ceil((maxValInPoints + 5) / 5) * 5);

  const denom = totalOrders || 1;
  const funnelItems = [
    {
      name: "Draft",
      pct: `${totalOrders > 0 ? Math.round((draftOrders / denom) * 100) : 0}%`,
      color: "#F59E0B",
    },
    {
      name: "Pending",
      pct: `${totalOrders > 0 ? Math.round((pendingOrders / denom) * 100) : 0}%`,
      color: "#7C3AED",
    },
    {
      name: "In Progress",
      pct: `${totalOrders > 0 ? Math.round((inProgressOrders / denom) * 100) : 0}%`,
      color: "#2563EB",
    },
    {
      name: "Completed",
      pct: `${totalOrders > 0 ? Math.round((completedOrders / denom) * 100) : 0}%`,
      color: "#10B981",
    },
    {
      name: "Cancelled",
      pct: `${totalOrders > 0 ? Math.round((cancelledOrders / denom) * 100) : 0}%`,
      color: "#9CA3AF",
    },
  ];

  // 3. Status Card (split 2 columns: left 3 items, right 2 items)
  const statusRows = [
    // Left column: 3 items
    {
      label: "Draft",
      value: pad2(draftOrders),
      extra: String(Math.round((draftOrders / denom) * 100) || 10),
      detail: "#F59E0B",
    },
    {
      label: "Pending",
      value: pad2(pendingOrders),
      extra: String(Math.round((pendingOrders / denom) * 100) || 30),
      detail: "#7C3AED",
    },
    {
      label: "Cancelled",
      value: String(cancelledOrders),
      extra: String(Math.round((cancelledOrders / denom) * 100) || 5),
      detail: "#9CA3AF",
    },
    // Right column: 2 items
    {
      label: "In Progress",
      value: pad2(inProgressOrders),
      extra: String(Math.round((inProgressOrders / denom) * 100) || 45),
      detail: "#2563EB",
    },
    {
      label: "Completed",
      value: pad2(completedOrders),
      extra: String(Math.round((completedOrders / denom) * 100) || 55),
      detail: "#10B981",
    },
  ];

  const statusCard: DashboardReportCard = {
    title: "Status",
    accent: "#16A34A",
    kind: "progressBar",
    span: 2,
    rows: statusRows,
  };

  // 4. Shipping Card
  let shippedCount = 0;
  let notShippedCount = 0;
  let partialCount = 0;

  for (const o of monthOrders) {
    const s = (o.shipped_status || "").trim().toLowerCase();
    if (s === "shipped") shippedCount++;
    else if (s === "partial" || s === "partially_shipped") partialCount++;
    else notShippedCount++;
  }

  const shippingTotal = monthOrders.length || 1;
  const shippedPct = Math.round((shippedCount / shippingTotal) * 100);
  const notShippedPct = Math.round((notShippedCount / shippingTotal) * 100);
  const partialPct = Math.max(0, 100 - shippedPct - notShippedPct);

  const shippingCard: DashboardReportCard = {
    title: "Shipping",
    accent: "#2563EB",
    kind: "default",
    span: 1,
    rows: [
      { label: "Shipped", value: `${shippedPct}%` },
      { label: "Not Shipped", value: `${notShippedPct}%` },
      { label: "Partial", value: `${partialPct}%` },
    ],
  };

  // 5. Payment Card
  let paidCount = 0;
  let invoiceRaisedCount = 0;
  let unpaidCount = 0;

  for (const o of monthOrders) {
    const p = (o.payment_status || "").trim().toLowerCase();
    if (p === "paid") paidCount++;
    else if (p === "invoice_raised" || p === "invoice raised" || p === "partially_raised") invoiceRaisedCount++;
    else unpaidCount++;
  }

  const paymentTotal = monthOrders.length || 1;
  const paidRatePct = Math.round((paidCount / paymentTotal) * 100);
  const invoiceRaisedPct = Math.round((invoiceRaisedCount / paymentTotal) * 100);
  const unpaidPct = Math.max(0, 100 - paidRatePct - invoiceRaisedPct);

  const paymentCard: DashboardReportCard = {
    title: "Payment",
    accent: "#F59E0B",
    kind: "default",
    span: 1,
    rows: [
      { label: "Paid Rate", value: `${paidRatePct}%` },
      { label: "Invoice Raised", value: `${invoiceRaisedPct}%` },
      { label: "Unpaid", value: `${unpaidPct}%` },
    ],
  };

  // 6. Recent Activities Card (progress bars with multi-line labels)
  const createdActivityCount = orders.filter((o: any) => {
    const d = new Date(o.created_at || 0);
    return d.getMonth() === currentMonthIdx && d.getFullYear() === currentYear;
  }).length;
  const completedActivityCount = orders.filter((o: any) => {
    const isComp = bucketOf(o.status) === "completed";
    const d = new Date(o.updated_at || o.created_at || 0);
    return isComp && d.getMonth() === currentMonthIdx && d.getFullYear() === currentYear;
  }).length;
  const updatedActivityCount = orders.filter((o: any) => {
    const d = new Date(o.updated_at || 0);
    return d.getMonth() === currentMonthIdx && d.getFullYear() === currentYear;
  }).length;

  const maxActivity = Math.max(createdActivityCount, completedActivityCount, updatedActivityCount, 1);

  const recentActivitiesCard: DashboardReportCard = {
    title: "Recent Activities",
    accent: "#7C3AED",
    kind: "progressBar",
    span: 1,
    rows: [
      {
        label: "Sales Orders\nCreated",
        value: pad2(createdActivityCount),
        extra: String(Math.round((createdActivityCount / maxActivity) * 100) || 0),
        detail: "#DC2626",
      },
      {
        label: "Sales Orders\nCompleted",
        value: pad2(completedActivityCount),
        extra: String(Math.round((completedActivityCount / maxActivity) * 100) || 0),
        detail: "#10B981",
      },
      {
        label: "Sales Orders\nUpdated",
        value: pad2(updatedActivityCount),
        extra: String(Math.round((updatedActivityCount / maxActivity) * 100) || 0),
        detail: "#F59E0B",
      },
    ],
  };

  // 7. Recent Orders Card
  const sortedRecent = [...monthOrders]
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, 3);

  const recentOrdersCard: DashboardReportCard = {
    title: "Recent Orders",
    accent: "#DC2626",
    kind: "default",
    span: 1,
    rows: sortedRecent.length > 0
      ? sortedRecent.map((o) => ({
          label: (o as any).order_number || (o as any).order_id || `SO #${o.id}`,
          value: `£${Number(o.total_amount || 0).toFixed(2)}`,
        }))
      : [{ label: "No orders this month", value: "—" }],
  };

  const cards: DashboardReportCard[] = [
    statusCard,
    shippingCard,
    paymentCard,
    recentActivitiesCard,
    recentOrdersCard,
  ];

  return {
    id: "sales-order",
    title: "SALES ORDER ANALYTICS",
    subtitle: "Sales order volume, payment, shipping & activity overview",
    periodLabel,
    fileName: `Sales-Order-Analytics-${currentYear}-${pad2(currentMonthIdx + 1)}.pdf`,
    reportType: "SALES ORDER ANALYTICS",
    columns: 3,
    framedSection: true,
    breakRows: true,
    glance: [
      {
        value: totalOrders,
        label: "All Orders",
        hint: formatCurrencyK(totalValue),
        accent: "#991B1B",
        tint: "#FDF2F2",
      },
      {
        value: draftOrders,
        label: "Draft",
        hint: formatCurrencyK(draftValue),
        accent: "#EAB308",
        tint: "#FEFCE8",
      },
      {
        value: inProgressOrders,
        label: "Progress",
        hint: formatCurrencyK(inProgressValue),
        accent: "#2563EB",
        tint: "#EFF6FF",
      },
      {
        value: pendingOrders,
        label: "Pending",
        hint: formatCurrencyK(pendingValue),
        accent: "#7C3AED",
        tint: "#FAF5FF",
      },
      {
        value: completedOrders,
        label: "Completed",
        hint: formatCurrencyK(completedValue),
        accent: "#10B981",
        tint: "#F0FDF4",
      },
    ],
    salesOrderMiddleSection: {
      trend: {
        title: "Sales Order Trend",
        subtitle: "Monthly order activity",
        points: trendPoints,
        maxVal: maxTrendVal,
      },
      funnel: {
        title: "Fulfillment Funnel",
        subtitle: "Order lifecycle breakdown",
        items: funnelItems,
      },
    },
    sectionTitle: "Sales Order Breakdown",
    sectionSubtitle: "Payment, shipping, recent activity and current records",
    cards,
  };
}
