import { api } from "../../lib/api";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import type {
  DashboardReport,
  DashboardReportCard,
  DashboardReportGlance,
  DashboardReportRow,
  PurchaseOrderMiddleSection,
} from "./types";

const MONTHS_UPPER = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n: number) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function fmtCurrency(val: number): string {
  if (!val || val === 0) return "—";
  if (val >= 1000) {
    return `£${(val / 1000).toFixed(1)}k`;
  }
  return `£${val.toFixed(2)}`;
}

export async function buildPurchaseOrderAnalyticsReport(): Promise<DashboardReport> {
  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const endDay = new Date(currentYear, currentMonthIdx + 1, 0).getDate();

  // 1. Fetch live POs and notifications in parallel
  const [allOrders, notifications] = await Promise.all([
    purchaseOrderService.getAll().catch(() => []),
    api.get("/api/notifications").then((r) => r.data).catch(() => []),
  ]);

  // Helper to test if a date string is in the current month
  const isCurrentMonth = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonthIdx;
  };

  // Filter purchase orders strictly for current month
  const currentMonthOrders = allOrders.filter((o: any) =>
    isCurrentMonth(o.createdDate || o.createdAt || o.created_at)
  );

  const orders = currentMonthOrders;
  const total = orders.length;

  // Counts and values by status
  let draftCount = 0;
  let draftValue = 0;
  let pendingCount = 0;
  let pendingValue = 0;
  let receivedCount = 0;
  let receivedValue = 0;
  let cancelledCount = 0;
  let orderedCount = 0;
  let partiallyReceivedCount = 0;

  for (const o of orders) {
    const s = (o.status || "").toLowerCase();
    const val = Number(o.total ?? o.itemsTotal) || 0;

    if (s === "draft") {
      draftCount += 1;
      draftValue += val;
    } else if (s === "received" || (o.receivingStatus && o.receivingStatus.toLowerCase() === "received")) {
      receivedCount += 1;
      receivedValue += val;
    } else if (s === "partially received") {
      partiallyReceivedCount += 1;
      receivedValue += val;
    } else if (s === "cancelled") {
      cancelledCount += 1;
    } else if (s === "ordered") {
      orderedCount += 1;
      pendingValue += val;
    } else {
      pendingCount += 1;
      pendingValue += val;
    }
  }

  const allPoValue = draftValue + pendingValue + receivedValue;
  const receivingRate = total > 0 ? Math.round((receivedCount / total) * 100) : 0;
  const avgPoValue = total > 0 ? Math.round(allPoValue / total) : 0;

  // At A Glance
  const glance: DashboardReportGlance[] = [
    {
      value: total,
      label: "All POs",
      hint: fmtCurrency(allPoValue),
      accent: "#A00000",
      tint: "#FEF2F2",
    },
    {
      value: draftCount,
      label: "Draft",
      hint: fmtCurrency(draftValue),
      accent: "#F59E0B",
      tint: "#FFFBEB",
    },
    {
      value: pendingCount,
      label: "Pending",
      hint: fmtCurrency(pendingValue),
      accent: "#2563EB",
      tint: "#EFF6FF",
    },
    {
      value: cancelledCount,
      label: "Cancelled",
      hint: "—",
      accent: "#7C3AED",
      tint: "#FAF5FF",
    },
    {
      value: receivedCount,
      label: "Received",
      hint: fmtCurrency(receivedValue),
      accent: "#10B981",
      tint: "#F0FDF4",
    },
  ];

  // Middle Section: 3-month Trend (Month - 2, Month - 1, Current Month)
  const m2Date = new Date(currentYear, currentMonthIdx - 2, 1);
  const m1Date = new Date(currentYear, currentMonthIdx - 1, 1);
  const m0Date = new Date(currentYear, currentMonthIdx, 1);

  const getMonthStats = (d: Date) => {
    const match = allOrders.filter((o: any) => {
      const raw = o.createdAt || o.created_at || o.createdDate;
      if (!raw) return false;
      const dt = new Date(raw);
      return dt.getFullYear() === d.getFullYear() && dt.getMonth() === d.getMonth();
    });
    return {
      created: match.length,
      ordered: match.filter((o: any) => (o.status || "").toLowerCase() !== "draft").length,
      received: match.filter((o: any) => ["received", "partially received"].includes((o.status || "").toLowerCase())).length,
    };
  };

  const m2Stats = getMonthStats(m2Date);
  const m1Stats = getMonthStats(m1Date);
  const m0Stats = getMonthStats(m0Date);

  const trendPoints = [
    {
      month: MONTHS_SHORT[m2Date.getMonth()],
      created: m2Stats.created,
      received: m2Stats.received,
      ordered: m2Stats.ordered,
    },
    {
      month: MONTHS_SHORT[m1Date.getMonth()],
      created: m1Stats.created,
      received: m1Stats.received,
      ordered: m1Stats.ordered,
    },
    {
      month: MONTHS_SHORT[m0Date.getMonth()],
      created: m0Stats.created,
      received: m0Stats.received,
      ordered: m0Stats.ordered,
    },
  ];

  const maxValInPoints = Math.max(0, ...trendPoints.map((p) => Math.max(p.created, p.received, p.ordered)));
  const maxTrendVal = Math.max(10, Math.ceil((maxValInPoints + 2) / 5) * 5);

  // Funnel items
  const pctOfTotal = (cnt: number) => (total > 0 ? Math.round((cnt / total) * 100) : 0);

  const funnelItems = [
    { name: "PO created", pct: total > 0 ? "100%" : "0%", color: "#DC2626" },
    { name: "Draft", pct: `${pctOfTotal(draftCount)}%`, color: "#F59E0B" },
    { name: "Pending", pct: `${pctOfTotal(pendingCount)}%`, color: "#2563EB" },
    { name: "Received", pct: `${pctOfTotal(receivedCount)}%`, color: "#10B981" },
    { name: "Cancelled", pct: `${pctOfTotal(cancelledCount)}%`, color: "#7C3AED" },
  ];

  const purchaseOrderMiddleSection: PurchaseOrderMiddleSection = {
    trend: {
      title: "Purchase Order Trend",
      subtitle: "Monthly PO activity",
      points: trendPoints,
      maxVal: maxTrendVal,
    },
    funnel: {
      title: "Receiving Funnel",
      subtitle: "PO lifecycle breakdown",
      items: funnelItems,
    },
  };

  // Framed Section: 4 Cards
  // Card 1: Pipeline Status (span 2, progressBar with 2 columns)
  const pipelineRows: DashboardReportRow[] = [
    {
      label: "Draft",
      value: pad2(draftCount),
      extra: String(pctOfTotal(draftCount)),
      detail: "#F59E0B",
    },
    {
      label: "Ordered",
      value: pad2(orderedCount),
      extra: String(pctOfTotal(orderedCount)),
      detail: "#DC2626",
    },
    {
      label: "Received",
      value: String(receivedCount),
      extra: String(pctOfTotal(receivedCount)),
      detail: "#10B981",
    },
    {
      label: "Pending",
      value: String(pendingCount),
      extra: String(pctOfTotal(pendingCount)),
      detail: "#2563EB",
    },
    {
      label: "Cancelled",
      value: String(cancelledCount),
      extra: String(pctOfTotal(cancelledCount)),
      detail: "#7C3AED",
    },
    {
      label: "Partially Received",
      value: String(partiallyReceivedCount),
      extra: String(pctOfTotal(partiallyReceivedCount)),
      detail: "#6B7280",
    },
  ];

  const pipelineCard: DashboardReportCard = {
    title: "Pipeline Status",
    accent: "#10B981",
    kind: "progressBar",
    span: 2,
    rows: pipelineRows,
  };

  // Card 2: Value Summary (span 1)
  const valueSummaryCard: DashboardReportCard = {
    title: "Value Summary",
    accent: "#1E40AF",
    kind: "default",
    span: 1,
    rows: [
      { label: "All POs", value: fmtCurrency(allPoValue) },
      { label: "Draft", value: fmtCurrency(draftValue) },
      { label: "Pending", value: fmtCurrency(pendingValue) },
    ],
  };

  // Card 3: PO Summary (span 1)
  const poSummaryCard: DashboardReportCard = {
    title: "PO Summary",
    accent: "#F59E0B",
    kind: "default",
    span: 1,
    rows: [
      { label: "Receiving Rate", value: `${receivingRate}%` },
      { label: "Avg PO Value", value: `£${avgPoValue}` },
      { label: "Total", value: `${total} Purchase Orders` },
    ],
  };

  // Card 4: Recent Activity (span 1)
  // Activity from notifications or orders
  const notifList = Array.isArray(notifications) ? notifications : [];
  const poNotifs = notifList.filter((n: any) => {
    const raw = n.createdAt || n.created_at;
    if (raw && !isCurrentMonth(raw)) return false;
    return (n.type || "").toLowerCase().includes("purchase") || (n.message || "").toLowerCase().includes("purchase order");
  });
  
  const createdAct = poNotifs.filter((n: any) => String(n.meta?.action || n.message || "").toLowerCase().includes("create")).length || total;
  const updatedAct = poNotifs.filter((n: any) => String(n.meta?.action || n.message || "").toLowerCase().includes("update")).length;
  const approvedAct = poNotifs.filter((n: any) => String(n.meta?.action || n.message || "").toLowerCase().includes("approve")).length || receivedCount;

  const recentActivityCard: DashboardReportCard = {
    title: "Recent Activity",
    accent: "#7C3AED",
    kind: "default",
    span: 1,
    rows: [
      { label: "Created", value: String(createdAct) },
      { label: "Updated", value: String(updatedAct) },
      { label: "Approved", value: String(approvedAct) },
    ],
  };

  const periodLabel = `01 ${MONTHS_UPPER[currentMonthIdx]} – ${pad2(endDay)} ${MONTHS_UPPER[currentMonthIdx]} ${currentYear}`;
  const fileStamp = `${currentYear}-${pad2(currentMonthIdx + 1)}`;

  return {
    id: "purchase-order",
    title: "PURCHASE ORDER ANALYTICS",
    subtitle: "Purchase order volume, value, receiving & activity overview",
    periodLabel,
    fileName: `Purchase-Order-Analytics-${fileStamp}.pdf`,
    columns: 3,
    framedSection: true,
    breakRows: true,
    glance,
    purchaseOrderMiddleSection,
    sectionTitle: "Purchase Orders Breakdown",
    sectionSubtitle: "Vendor, receiving, activity and current records",
    cards: [
      pipelineCard,
      valueSummaryCard,
      poSummaryCard,
      recentActivityCard,
    ],
  };
}
