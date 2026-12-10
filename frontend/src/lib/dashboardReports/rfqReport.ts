import { rfqService } from "../../api/rfqService";
import { normalizeRfqStatus, parseRfqJson } from "../../types/rfq.types";
import type {
  DashboardReport,
  DashboardReportCard,
  DashboardReportRow,
  RfqTrendPoint,
  RfqPipelineItem,
} from "./types";

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    const day = pad2(d.getDate());
    const mon = MONTHS_SHORT[d.getMonth()];
    const yr = d.getFullYear();
    return `${day} ${mon} ${yr}`;
  } catch {
    return "—";
  }
}

export async function buildRfqAnalyticsReport(): Promise<DashboardReport> {
  const rfqs = await rfqService.getAll();

  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const endDay = new Date(currentYear, currentMonthIdx + 1, 0).getDate();
  const periodLabel = `01 ${MONTHS_SHORT[currentMonthIdx].toUpperCase()} – ${pad2(endDay)} ${MONTHS_SHORT[currentMonthIdx].toUpperCase()} ${currentYear}`;

  const isCurrentMonth = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonthIdx;
  };

  // Filter RFQs for the report's current month
  const monthRfqs = rfqs.filter((r) => isCurrentMonth(r.createdAt));

  const total = monthRfqs.length;
  let draftCount = 0;
  let sentCount = 0;
  let answeredCount = 0;
  let closedCount = 0;

  let itemCount = 0;
  let inventoryCount = 0;
  let totalItemsCount = 0;

  for (const r of monthRfqs) {
    const status = normalizeRfqStatus(r.status);
    if (status === "draft") draftCount += 1;
    else if (status === "sent") sentCount += 1;
    else if (status === "answered") answeredCount += 1;
    else if (status === "closed") closedCount += 1;

    const scope = (r.scope || "").toLowerCase().trim();
    if (scope === "item") itemCount += 1;
    else if (scope === "inventory") inventoryCount += 1;

    totalItemsCount += parseRfqJson(r.items).length;
  }

  const avgItems = total > 0 ? Math.round((totalItemsCount / total) * 10) / 10 : 0;
  const responseRate = total > 0 ? Math.round((answeredCount / total) * 100) : 0;

  // 1. AT A GLANCE (5 cards for Current Month)
  const glance = [
    {
      value: total,
      label: "All RFQs",
      hint: `${avgItems} avg item${avgItems === 1 ? "" : "s"}`,
      accent: "#2563EB",
      tint: "#EAF1FE",
    },
    {
      value: draftCount,
      label: "Draft",
      hint: "In progress",
      accent: "#DC2626",
      tint: "#FDECEC",
    },
    {
      value: sentCount,
      label: "Sent",
      hint: "Awaiting response",
      accent: "#16A34A",
      tint: "#E9F9EF",
    },
    {
      value: answeredCount,
      label: "Answered",
      hint: `${responseRate}% response rate`,
      accent: "#7C3AED",
      tint: "#F5F3FF",
    },
    {
      value: closedCount,
      label: "Closed",
      hint: "Completed",
      accent: "#06B6D4",
      tint: "#ECFEFF",
    },
  ];

  // 2. Middle Section: Trend (3 months trailing up to current month) + Pipeline (current month)
  const trendPoints: RfqTrendPoint[] = [];
  for (let i = 2; i >= 0; i--) {
    const d = new Date(currentYear, currentMonthIdx - i, 1);
    const mIdx = d.getMonth();
    const yVal = d.getFullYear();
    const mLabel = MONTHS_SHORT[mIdx];

    const inMonth = rfqs.filter((r) => {
      const rd = new Date(r.createdAt || 0);
      return !isNaN(rd.getTime()) && rd.getFullYear() === yVal && rd.getMonth() === mIdx;
    });

    const cCount = inMonth.length;
    const sCount = inMonth.filter((r) => normalizeRfqStatus(r.status) === "sent").length;
    const aCount = inMonth.filter((r) => normalizeRfqStatus(r.status) === "answered").length;

    trendPoints.push({
      month: mLabel,
      created: cCount,
      sent: sCount,
      answered: aCount,
    });
  }

  const allMax = Math.max(
    ...trendPoints.map((p) => Math.max(p.created, p.sent, p.answered)),
    0
  );
  const trendMax = Math.max(20, Math.ceil(allMax / 5) * 5);

  const calcPct = (cnt: number) => (total > 0 ? `${Math.round((cnt / total) * 100)}%` : "0%");

  const pipelineItems: RfqPipelineItem[] = [
    { name: "Draft", pct: calcPct(draftCount), color: "#F59E0B" },
    { name: "Sent", pct: calcPct(sentCount), color: "#2563EB" },
    { name: "Answered", pct: calcPct(answeredCount), color: "#16A34A" },
    { name: "Closed", pct: calcPct(closedCount), color: "#D8B4FE" },
  ];

  // 3. Breakdown Cards (5 cards in 3 columns)
  // Card 1: Status
  const statusMax = Math.max(draftCount, sentCount, answeredCount, closedCount, 1);
  const statusCard: DashboardReportCard = {
    title: "Status",
    accent: "#16A34A",
    kind: "progressBar",
    span: 1,
    rows: [
      {
        label: "Draft",
        value: pad2(draftCount),
        extra: String(Math.round((draftCount / statusMax) * 100)),
        detail: "#F59E0B",
      },
      {
        label: "Sent",
        value: pad2(sentCount),
        extra: String(Math.round((sentCount / statusMax) * 100)),
        detail: "#1E3A8A",
      },
      {
        label: "Answered",
        value: pad2(answeredCount),
        extra: String(Math.round((answeredCount / statusMax) * 100)),
        detail: "#16A34A",
      },
      {
        label: "Closed",
        value: pad2(closedCount),
        extra: String(Math.round((closedCount / statusMax) * 100)),
        detail: "#D8B4FE",
      },
    ],
  };

  // Card 2: Scope
  const scopeCard: DashboardReportCard = {
    title: "Scope",
    accent: "#D97706",
    kind: "default",
    span: 1,
    rows: [
      {
        label: "Item",
        value: `${pad2(itemCount)} RFQs`,
      },
      {
        label: "Inventory",
        value: `${pad2(inventoryCount)} RFQs`,
      },
    ],
  };

  // Card 3: Vendors Contacted
  const poolRfqs = monthRfqs.length > 0 ? monthRfqs : rfqs;
  const rfqsWithVendors = [...poolRfqs]
    .filter((r) => parseRfqJson(r.vendors).length > 0)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  const vendorRows: DashboardReportRow[] = rfqsWithVendors.slice(0, 3).map((r) => {
    const vCount = parseRfqJson(r.vendors).length;
    return {
      label: `${vCount} Vendor${vCount === 1 ? "" : "s"}`,
      value: formatDate(r.createdAt),
    };
  });

  if (vendorRows.length === 0) {
    vendorRows.push({
      label: "Vendors",
      value: "None contacted yet",
    });
  }

  const vendorsContactedCard: DashboardReportCard = {
    title: "Vendors Contacted",
    accent: "#1E3A8A",
    kind: "default",
    span: 1,
    rows: vendorRows,
  };

  // Card 4: Recent Activities
  const sentActivities = sentCount;
  const responseActivities = answeredCount;
  const actMax = Math.max(sentActivities, responseActivities, 1);
  const recentActivitiesCard: DashboardReportCard = {
    title: "Recent Activities",
    accent: "#7C3AED",
    kind: "progressBar",
    span: 1,
    rows: [
      {
        label: "Sent",
        value: pad2(sentActivities),
        extra: String(Math.round((sentActivities / actMax) * 100)),
        detail: "#1E3A8A",
      },
      {
        label: "Response",
        value: pad2(responseActivities),
        extra: String(Math.round((responseActivities / actMax) * 100)),
        detail: "#DC2626",
      },
    ],
  };

  // Card 5: Recent RFQs
  const sortedRecentRfqs = [...poolRfqs].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );

  const recentRfqRows: DashboardReportRow[] = sortedRecentRfqs.slice(0, 3).map((r) => {
    const vCount = parseRfqJson(r.vendors).length;
    return {
      label: r.rfqNumber || `RFQ-${r.id}`,
      value: `${pad2(vCount)} Vendor${vCount === 1 ? "" : "s"}`,
    };
  });

  if (recentRfqRows.length === 0) {
    recentRfqRows.push({
      label: "No RFQs",
      value: "—",
    });
  }

  const recentRfqsCard: DashboardReportCard = {
    title: "Recent RFQs",
    accent: "#DC2626",
    kind: "default",
    span: 1,
    rows: recentRfqRows,
  };

  const cards: DashboardReportCard[] = [
    statusCard,
    scopeCard,
    vendorsContactedCard,
    recentActivitiesCard,
    recentRfqsCard,
  ];

  return {
    id: "rfq",
    title: "RFQ ANALYTICS",
    subtitle: "Vendor RFQ activity, pipeline and response overview",
    periodLabel,
    fileName: `RFQ-Analytics-${currentYear}-${pad2(currentMonthIdx + 1)}.pdf`,
    columns: 3,
    framedSection: true,
    breakRows: true,
    glance,
    rfqMiddleSection: {
      trend: {
        title: "RFQ Trend",
        subtitle: "Monthly RFQ activity",
        points: trendPoints,
        maxVal: trendMax,
      },
      pipeline: {
        title: "RFQ Pipeline",
        subtitle: "Status distribution",
        items: pipelineItems,
      },
    },
    sectionTitle: "RFQ Data Breakdown",
    sectionSubtitle: "RFQ status, scope, vendor and activity overview",
    cards,
  };
}
