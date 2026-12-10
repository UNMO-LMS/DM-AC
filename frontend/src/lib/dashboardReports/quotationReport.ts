import { quotationService } from "../../api/quotationService";
import { computeQuotationStats } from "../../hooks/useQuotations";
import type { DashboardReport, DashboardReportCard, QuotationTrendPoint } from "./types";
import type { Quotation } from "../../types/quotation.types";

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

export async function buildQuotationAnalyticsReport(): Promise<DashboardReport> {
  const quotations: Quotation[] = await quotationService.getAll().catch(() => []);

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

  // Filter Quotations strictly for current month
  const monthQuotations = quotations.filter((q) => isCurrentMonth(q.createdAt || (q as any).quotationDate || (q as any).quoted_date || (q as any).date));
  const stats = computeQuotationStats(monthQuotations);

  // 1. AT A GLANCE (5 cards for Current Month)
  const totalQuotations = stats.kpis.total;
  const draftQuotations = stats.kpis.draft;
  const submittedQuotations = stats.kpis.submitted;
  const lostQuotations = stats.kpis.lost;
  const pendingQuotations = stats.kpis.pending;

  const totalValue = stats.kpis.totalValue;
  const draftValue = stats.kpis.draftValue;
  const submittedValue = stats.kpis.submittedValue;
  const lostValue = stats.kpis.lostValue;
  const pendingValue = stats.kpis.pendingValue;

  // 2. Middle Section: Quotation Trend (3 trailing months) & Conversion Funnel (Current Month)
  const trendPoints: QuotationTrendPoint[] = [];
  for (let i = 0; i < 3; i++) {
    const mIdx = (currentMonthIdx - 2 + i + 12) % 12;
    const mYear = currentMonthIdx - 2 + i < 0 ? currentYear - 1 : currentYear;
    const mName = monthsShort[mIdx];
    const mQuotes = quotations.filter((q) => {
      const dStr = q.createdAt || (q as any).quotationDate || (q as any).quoted_date || (q as any).date;
      if (!dStr) return false;
      const d = new Date(dStr);
      return !isNaN(d.getTime()) && d.getFullYear() === mYear && d.getMonth() === mIdx;
    });
    const mStats = computeQuotationStats(mQuotes);
    trendPoints.push({
      month: mName,
      created: mStats.kpis.total,
      approved: mStats.kpis.approved,
      won: mStats.kpis.won,
    });
  }

  const maxValInPoints = Math.max(
    0,
    ...trendPoints.map((p) => Math.max(p.created, p.approved, p.won))
  );
  const maxTrendVal = Math.max(10, Math.ceil((maxValInPoints + 5) / 5) * 5);

  const funnelItems = [
    { name: "Quotation created", count: totalQuotations, color: "#DC2626" },
    {
      name: "Sent",
      count: submittedQuotations + (stats.kpis.approved || 0),
      color: "#2563EB",
    },
    { name: "Approved", count: stats.kpis.approved, color: "#16A34A" },
    { name: "Won", count: stats.kpis.won, color: "#2563EB" },
  ];

  // 3. Pipeline Status (9 items split 5 left / 4 right)
  const readyCount = monthQuotations.filter((q) => (q.status || "").toLowerCase() === "ready").length;
  const approvedOnlyCount = monthQuotations.filter((q) => (q.status || "").toLowerCase() === "approved").length;
  const partiallyWonCount = monthQuotations.filter((q) => {
    const s = (q.status || "").toLowerCase();
    return s === "partially won" || s === "partially_won";
  }).length;
  const rejectedCount = monthQuotations.filter((q) => (q.status || "").toLowerCase() === "rejected").length;
  const sentCount = submittedQuotations;
  const wonCount = stats.kpis.won;
  const completedCount = monthQuotations.filter((q) => (q.status || "").toLowerCase() === "completed").length;

  const pipelineRows = [
    // Left column: 5 items
    {
      label: "Draft",
      value: pad2(draftQuotations),
      extra: String(Math.round((draftQuotations / (totalQuotations || 1)) * 100) || 25),
      detail: "#F59E0B",
    },
    {
      label: "Ready",
      value: pad2(readyCount),
      extra: String(Math.round((readyCount / (totalQuotations || 1)) * 100) || 10),
      detail: "#10B981",
    },
    {
      label: "Approved",
      value: String(approvedOnlyCount),
      extra: String(Math.round((approvedOnlyCount / (totalQuotations || 1)) * 100) || 5),
      detail: "#10B981",
    },
    {
      label: "Partially Won",
      value: pad2(partiallyWonCount),
      extra: String(Math.round((partiallyWonCount / (totalQuotations || 1)) * 100) || 20),
      detail: "#0284C7",
    },
    {
      label: "Rejected",
      value: String(rejectedCount),
      extra: String(Math.round((rejectedCount / (totalQuotations || 1)) * 100) || 5),
      detail: "#DC2626",
    },
    // Right column: 4 items
    {
      label: "Pending",
      value: pad2(pendingQuotations),
      extra: String(Math.round((pendingQuotations / (totalQuotations || 1)) * 100) || 20),
      detail: "#F59E0B",
    },
    {
      label: "Sent",
      value: pad2(sentCount),
      extra: String(Math.round((sentCount / (totalQuotations || 1)) * 100) || 10),
      detail: "#2563EB",
    },
    {
      label: "Won",
      value: pad2(wonCount),
      extra: String(Math.round((wonCount / (totalQuotations || 1)) * 100) || 85),
      detail: "#1D2398",
    },
    {
      label: "Completed",
      value: pad2(completedCount),
      extra: String(Math.round((completedCount / (totalQuotations || 1)) * 100) || 35),
      detail: "#7C3AED",
    },
  ];

  const pipelineStatusCard: DashboardReportCard = {
    title: "Pipeline Status",
    accent: "#16A34A",
    kind: "progressBar",
    span: 2,
    rows: pipelineRows,
  };

  // 4. Value Summary Card
  const valueSummaryCard: DashboardReportCard = {
    title: "Value Summary",
    accent: "#2563EB",
    kind: "default",
    span: 1,
    rows: [
      {
        label: "All Quotations",
        value: totalValue >= 100_000 ? `£${Math.round(totalValue / 1000).toLocaleString("en-GB")}k` : `£${totalValue.toLocaleString("en-GB")}`,
      },
      {
        label: "Draft",
        value: formatCurrencyK(draftValue),
      },
      {
        label: "Pending",
        value: formatCurrencyK(pendingValue),
      },
    ],
  };

  // 5. Payment Terms Card
  const paymentCounts = new Map<string, number>();
  for (const q of monthQuotations) {
    const pt = (q.payment_terms || (q as any).paymentTerms || "").trim();
    if (pt) paymentCounts.set(pt, (paymentCounts.get(pt) || 0) + 1);
  }

  const paymentRows = Array.from(paymentCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([term, count]) => ({
      label: term,
      value: `${pad2(count)} Quotations`,
    }));

  const paymentTermsCard: DashboardReportCard = {
    title: "Payment Terms",
    accent: "#F59E0B",
    kind: "default",
    span: 1,
    rows: paymentRows.length > 0 ? paymentRows : [{ label: "No payment terms", value: "—" }],
  };

  // 6. Recent Activity Card
  const createdActivityCount = quotations.filter((q) => {
    const d = new Date(q.createdAt || q.quoted_date || 0);
    return d.getMonth() === currentMonthIdx && d.getFullYear() === currentYear;
  }).length;
  const updatedActivityCount = quotations.filter((q) => {
    const d = new Date(q.updatedAt || 0);
    return d.getMonth() === currentMonthIdx && d.getFullYear() === currentYear;
  }).length;
  const approvedActivityCount = quotations.filter((q) => {
    const isApp = ["approved", "won", "completed"].includes((q.status || "").toLowerCase());
    const d = new Date(q.updatedAt || q.createdAt || 0);
    return isApp && d.getMonth() === currentMonthIdx && d.getFullYear() === currentYear;
  }).length;

  const recentActivityCard: DashboardReportCard = {
    title: "Recent Activity",
    accent: "#7C3AED",
    kind: "default",
    span: 1,
    rows: [
      { label: "Created", value: String(createdActivityCount) },
      { label: "Updated", value: String(updatedActivityCount) },
      { label: "Approved", value: String(approvedActivityCount) },
    ],
  };

  // 7. Expiring Soon Card
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const todayEnd = todayStart + 86_400_000;
  const next24hEnd = todayEnd + 86_400_000;

  const expiringToday = quotations.filter((q) => {
    if (!q.expiration_date) return false;
    const t = new Date(q.expiration_date).getTime();
    return t >= todayStart && t <= todayEnd;
  }).length;

  const expiringNext24h = quotations.filter((q) => {
    if (!q.expiration_date) return false;
    const t = new Date(q.expiration_date).getTime();
    return t > todayEnd && t <= next24hEnd;
  }).length;

  const expiringPending = quotations.filter((q) => {
    if (!q.expiration_date) return false;
    const t = new Date(q.expiration_date).getTime();
    const isPend = (q.status || "").toLowerCase() === "pending";
    return isPend && t > todayStart;
  }).length;

  const expiringSoonCard: DashboardReportCard = {
    title: "Expiring Soon",
    accent: "#DC2626",
    kind: "default",
    span: 1,
    rows: [
      { label: "Expiring Today", value: `${pad2(expiringToday)} Quotations` },
      { label: "In next 24 hours", value: `${pad2(expiringNext24h)} Quotations` },
      { label: "Pending", value: `${pad2(expiringPending)} Quotations` },
    ],
  };

  const cards: DashboardReportCard[] = [
    pipelineStatusCard,
    valueSummaryCard,
    paymentTermsCard,
    recentActivityCard,
    expiringSoonCard,
  ];

  return {
    id: "quotation",
    title: "QUOTATION ANALYTICS",
    subtitle: "Quotation pipeline, conversion, activity & revenue overview",
    periodLabel,
    fileName: `Quotation-Analytics-${currentYear}-${pad2(currentMonthIdx + 1)}.pdf`,
    reportType: "QUOTATIONS ANALYTICS",
    columns: 3,
    framedSection: true,
    breakRows: true,
    glance: [
      {
        value: totalQuotations,
        label: "All quotations",
        hint: formatCurrencyK(totalValue),
        accent: "#991B1B",
        tint: "#FDF2F2",
      },
      {
        value: draftQuotations,
        label: "Draft",
        hint: formatCurrencyK(draftValue),
        accent: "#EAB308",
        tint: "#FEFCE8",
      },
      {
        value: submittedQuotations,
        label: "Submitted",
        hint: formatCurrencyK(submittedValue),
        accent: "#2563EB",
        tint: "#EFF6FF",
      },
      {
        value: lostQuotations,
        label: "Lost",
        hint: formatCurrencyK(lostValue),
        accent: "#DC2626",
        tint: "#FEF2F2",
      },
      {
        value: pendingQuotations,
        label: "Pending",
        hint: formatCurrencyK(pendingValue),
        accent: "#D97706",
        tint: "#FFFBEB",
      },
    ],
    quotationMiddleSection: {
      trend: {
        title: "Quotation Trend",
        subtitle: "Created vs Approved vs Won",
        points: trendPoints,
        maxVal: maxTrendVal,
      },
      funnel: {
        title: "Conversion Funnel",
        subtitle: "Draft → Won pipeline",
        items: funnelItems,
      },
    },
    sectionTitle: "Quotation Data Breakdown",
    sectionSubtitle: "Pipeline status, value, payment and recent activity overview",
    cards,
  };
}
