import { goodsReceiptService } from "../../api/goodsReceiptService";
import {
  computeVendorPerformance,
  grnDisplayNumber,
  type GoodsReceipt,
} from "../../types/goodsReceipt.types";
import type {
  DashboardReport,
  DashboardReportCard,
  DashboardReportGlance,
  DashboardReportRow,
} from "./types";

const MONTHS_UPPER = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

function pad2(n: number) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function num(val: unknown): number {
  return Number(val) || 0;
}

export async function buildGoodsReceiptAnalyticsReport(): Promise<DashboardReport> {
  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const endDay = new Date(currentYear, currentMonthIdx + 1, 0).getDate();

  // Fetch all goods receipts
  const allGrns = await goodsReceiptService.getAll().catch(() => [] as GoodsReceipt[]);

  // Strictly current month only — no fallback to all-time data
  const isCurrentMonth = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonthIdx;
  };

  const grns = allGrns.filter((g) =>
    isCurrentMonth(g.receivedDate || (g as any).received_date || g.createdAt || (g as any).created_at)
  );

  // Totals & KPIs
  const totalReceipts = grns.length;
  const receivedQty = grns.reduce(
    (s, g) => s + num(g.totalReceivedQty ?? (g as any).total_received_qty),
    0
  );
  const acceptedQty = grns.reduce(
    (s, g) => s + num(g.totalAcceptedQty ?? (g as any).total_accepted_qty),
    0
  );
  const rejectedQty = grns.reduce(
    (s, g) => s + num(g.totalRejectedQty ?? (g as any).total_rejected_qty),
    0
  );
  const pendingQty = Math.max(0, receivedQty - (acceptedQty + rejectedQty));
  const qualityScore = receivedQty > 0 ? Math.round((acceptedQty / receivedQty) * 100) : 100;

  const issuesCount = grns.filter(
    (g) =>
      num(g.totalRejectedQty ?? (g as any).total_rejected_qty) > 0 ||
      (g.status || "").toLowerCase().includes("pending")
  ).length;

  // 1. AT A GLANCE (4 cards matching mockup)
  const glance: DashboardReportGlance[] = [
    {
      value: totalReceipts,
      label: "Total Receipts",
      hint: "All GRNs logged",
      accent: "#A00000",
      tint: "#FEF2F2",
    },
    {
      value: `${qualityScore}%`,
      label: "Quality Score",
      hint: "Acceptance rate",
      accent: "#F59E0B",
      tint: "#FFFBEB",
    },
    {
      value: issuesCount,
      label: "Issues/Pending",
      hint: "Needs attention",
      accent: "#16A34A",
      tint: "#F0FDF4",
    },
    {
      value: receivedQty.toLocaleString("en-GB"),
      label: "Items Received",
      hint: `${acceptedQty.toLocaleString("en-GB")} accepted`,
      accent: "#6B7280",
      tint: "#F8FAFC",
    },
  ];

  // 2. MIDDLE SECTION: Quality Breakdown & Vendor Volume (top 5)
  const qualityBreakdownRows: DashboardReportRow[] = [
    {
      label: "Accepted",
      value: acceptedQty.toLocaleString("en-GB"),
      extra: String(receivedQty > 0 ? Math.round((acceptedQty / receivedQty) * 100) : 100),
      detail: "#10B981",
    },
    {
      label: "Rejected",
      value: pad2(rejectedQty),
      extra: String(receivedQty > 0 ? Math.round((rejectedQty / receivedQty) * 100) : 0),
      detail: "#F59E0B",
    },
    {
      label: "Pending",
      value: pad2(pendingQty),
      extra: String(receivedQty > 0 ? Math.round((pendingQty / receivedQty) * 100) : 0),
      detail: "#DC2626",
    },
  ];

  const vendorPerf = computeVendorPerformance(grns);
  const top5Vendors = vendorPerf.slice(0, 5);
  const maxVendorQty = Math.max(1, ...top5Vendors.map((v) => v.receivedQty));
  const VENDOR_COLORS = ["#10B981", "#2563EB", "#7C3AED", "#DC2626", "#F59E0B"];

  const vendorVolumeRows: DashboardReportRow[] =
    top5Vendors.length > 0
      ? top5Vendors.map((v, i) => ({
          label: v.vendorName,
          value: v.receivedQty.toLocaleString("en-GB"),
          extra: String(Math.round((v.receivedQty / maxVendorQty) * 100)),
          detail: VENDOR_COLORS[i % VENDOR_COLORS.length],
        }))
      : [
          {
            label: "No vendor receipts this month",
            value: "0",
            extra: "0",
            detail: "#10B981",
          },
        ];

  const goodsReceiptMiddleSection = {
    qualityBreakdown: {
      title: "Quality Breakdown",
      subtitle: "Accepted vs Rejected vs Pending",
      rows: qualityBreakdownRows,
    },
    vendorVolume: {
      title: "Vendor Volume (top 5)",
      subtitle: "Quantity received by top vendors",
      rows: vendorVolumeRows,
    },
  };

  // 3. FRAMED SECTION: "Good Receipt Data Breakdown"
  // Row 1 - Card 1: Quality Status (span 1, progressBar)
  const receivedCount = grns.filter((g) => (g.status || "").toLowerCase() === "received").length;
  const partialCount = grns.filter((g) => (g.status || "").toLowerCase().includes("partial")).length;
  const pendingStatusCount = grns.filter(
    (g) =>
      (g.status || "").toLowerCase().includes("pending") ||
      (g.status || "").toLowerCase() === "draft"
  ).length;
  const safeTotalGrns = Math.max(1, totalReceipts);

  const qualityStatusCard: DashboardReportCard = {
    title: "Quality Status",
    accent: "#10B981",
    kind: "progressBar",
    span: 1,
    rows: [
      {
        label: "Received",
        value: pad2(receivedCount),
        extra: String(Math.round((receivedCount / safeTotalGrns) * 100)),
        detail: "#10B981",
      },
      {
        label: "Partially Received",
        value: pad2(partialCount),
        extra: String(Math.round((partialCount / safeTotalGrns) * 100)),
        detail: "#F59E0B",
      },
      {
        label: "Pending",
        value: pad2(pendingStatusCount),
        extra: String(Math.round((pendingStatusCount / safeTotalGrns) * 100)),
        detail: "#DC2626",
      },
    ],
  };

  // Row 1 - Card 2: Recent Receipts (span 1, default)
  const recentGrns = [...grns]
    .sort(
      (a, b) =>
        new Date(b.receivedDate || (b as any).received_date || b.createdAt || 0).getTime() -
        new Date(a.receivedDate || (a as any).received_date || a.createdAt || 0).getTime()
    )
    .slice(0, 3);

  const recentReceiptsRows =
    recentGrns.length > 0
      ? recentGrns.map((g) => {
          const qty = num(g.totalReceivedQty ?? (g as any).total_received_qty);
          return {
            label: grnDisplayNumber(g).grn,
            value: `${qty} Received`,
          };
        })
      : [{ label: "No receipts this month", value: "" }];

  const recentReceiptsCard: DashboardReportCard = {
    title: "Recent Receipts",
    accent: "#F59E0B",
    kind: "default",
    span: 1,
    rows: recentReceiptsRows,
  };

  // Row 1 - Card 3: Recent Activities (span 1, progressBar)
  const recentActivitiesCard: DashboardReportCard = {
    title: "Recent Activities",
    accent: "#7C3AED",
    kind: "progressBar",
    span: 1,
    rows: [
      {
        label: "Received",
        value: acceptedQty.toLocaleString("en-GB"),
        extra: "85",
        detail: "#1E3A8A",
      },
      {
        label: "Pending",
        value: pad2(pendingQty),
        extra: "0",
        detail: "#DC2626",
      },
    ],
  };

  // Row 2 - Card 4: Receipt Summary (span 2, progressBar)
  const receiptSummaryCard: DashboardReportCard = {
    title: "Receipt Summary",
    accent: "#F59E0B",
    kind: "progressBar",
    span: 2,
    rows: [
      {
        label: "visible Receipts",
        value: pad2(totalReceipts),
        extra: "30",
        detail: "#7C3AED",
      },
      {
        label: "Items Received",
        value: String(receivedQty),
        extra: "75",
        detail: "#10B981",
      },
      {
        label: "Accepted",
        value: String(acceptedQty),
        extra: "60",
        detail: "#2563EB",
      },
      {
        label: "Pending",
        value: String(pendingQty),
        extra: "0",
        detail: "#F59E0B",
      },
      {
        label: "Rejected",
        value: String(rejectedQty),
        extra: "0",
        detail: "#DC2626",
      },
    ],
  };

  // Row 2 - Card 5: PO Summary (span 1, default)
  const poRefsCount = new Set(grns.map((g) => g.poId).filter(Boolean)).size;
  const freeIssueGrns = grns.filter(
    (g) => g.isFreeIssue || !g.poId || String(g.grnNumber).includes("FREE")
  );
  const freeIssueRecordsCount = freeIssueGrns.length;

  const poSummaryCard: DashboardReportCard = {
    title: "PO Summary",
    accent: "#10B981",
    kind: "default",
    span: 1,
    rows: [
      { label: "PO References", value: pad2(poRefsCount) },
      { label: "Free Issue Records", value: pad2(freeIssueRecordsCount) },
      { label: "Total Records", value: pad2(totalReceipts) },
    ],
  };

  // Row 3 - Card 6: Vendor PO (span 2, grid2)
  const vendorPoMap = new Map<string, Set<number>>();
  for (const g of grns) {
    const vName = (g.purchaseOrder?.vendor?.vendorName || "Unknown Vendor").trim();
    if (g.poId) {
      const set = vendorPoMap.get(vName) || new Set<number>();
      set.add(g.poId);
      vendorPoMap.set(vName, set);
    }
  }

  const vendorPoEntries = Array.from(vendorPoMap.entries()).slice(0, 6);
  const vendorPoRows =
    vendorPoEntries.length > 0
      ? vendorPoEntries.map(([name, poSet]) => ({
          label: name.length > 22 ? name.slice(0, 21) + "…" : name,
          value: `${pad2(poSet.size)} PO`,
        }))
      : [{ label: "No vendor POs this month", value: "" }];

  const vendorPoCard: DashboardReportCard = {
    title: "Vendor PO",
    accent: "#DC2626",
    kind: "grid2",
    span: 2,
    rows: vendorPoRows,
  };

  // Row 3 - Card 7: Customer / Free Issue (span 1, default)
  const freeIssueReceived = freeIssueGrns.reduce(
    (s, g) => s + num(g.totalReceivedQty ?? (g as any).total_received_qty),
    0
  );

  const customerFreeIssueCard: DashboardReportCard = {
    title: "Customer / Free Issue",
    accent: "#2563EB",
    kind: "default",
    span: 1,
    rows: [
      { label: "Customer Free Issue", value: `${freeIssueReceived} Received` },
      { label: "Free Issue", value: `${freeIssueRecordsCount} Records` },
    ],
  };

  const periodLabel = `01 ${MONTHS_UPPER[currentMonthIdx]} \u2013 ${pad2(endDay)} ${MONTHS_UPPER[currentMonthIdx]} ${currentYear}`;
  const fileStamp = `${currentYear}-${pad2(currentMonthIdx + 1)}`;

  return {
    id: "goods-receipt",
    title: "GOOD RECEIPT ANALYTICS",
    subtitle: "Goods receipt, quality, vendor activity & receipt overview",
    periodLabel,
    fileName: `Good-Receipt-Analytics-${fileStamp}.pdf`,
    columns: 3,
    framedSection: true,
    breakRows: true,
    glance,
    goodsReceiptMiddleSection,
    sectionTitle: "Good Receipt Data Breakdown",
    sectionSubtitle: "Stats, Quality and Activity",
    cards: [
      qualityStatusCard,
      recentReceiptsCard,
      recentActivitiesCard,
      receiptSummaryCard,
      poSummaryCard,
      vendorPoCard,
      customerFreeIssueCard,
    ],
  };
}
