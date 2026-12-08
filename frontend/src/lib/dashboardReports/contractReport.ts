import { contractService } from "../../api/contractService";
import { api } from "../../lib/api";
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

export async function buildContractAnalyticsReport(): Promise<DashboardReport> {
  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const endDay = new Date(currentYear, currentMonthIdx + 1, 0).getDate();

  const [allContracts, notifications] = await Promise.all([
    contractService.getAll().catch(() => []),
    api.get("/api/notifications").then((r) => r.data).catch(() => []),
  ]);

  const isCurrentMonth = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonthIdx;
  };

  // Strictly current month only — no fallback to all-time data
  const contracts = (allContracts as any[]).filter((c) =>
    isCurrentMonth(c.createdAt || c.created_at || c.date)
  );

  let approvedCount = 0;
  let pendingCount = 0;
  let cancelledCount = 0;

  for (const c of contracts) {
    const s = (c.status || "").toLowerCase().trim();
    if (s === "approved" || c.is_completed === true) {
      approvedCount += 1;
    } else if (s === "cancelled" || s === "canceled" || c.cancellation === "Yes") {
      cancelledCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  const total = contracts.length;
  const totalSafe = Math.max(1, total);
  const pct = (cnt: number) => Math.round((cnt / totalSafe) * 100);

  const glance: DashboardReportGlance[] = [
    { value: total, label: "Total Reviews", hint: "All contract reviews", accent: "#A00000", tint: "#FEF2F2" },
    { value: pendingCount, label: "Pending", hint: "Awaiting approval", accent: "#F59E0B", tint: "#FFFBEB" },
    { value: approvedCount, label: "Approved", hint: "Completed reviews", accent: "#16A34A", tint: "#F0FDF4" },
    { value: cancelledCount, label: "Cancelled", hint: "Marked cancelled", accent: "#6B7280", tint: "#F9FAFB" },
  ];

  const statusCard: DashboardReportCard = {
    title: "Status",
    accent: "#16A34A",
    kind: "progressBar",
    span: 1,
    rows: [
      { label: "Approved", value: pad2(approvedCount), extra: String(pct(approvedCount)), detail: "#16A34A" },
      { label: "Pending", value: pad2(pendingCount), extra: String(pct(pendingCount)), detail: "#F59E0B" },
      { label: "Cancelled", value: pad2(cancelledCount), extra: String(pct(cancelledCount)), detail: "#DC2626" },
    ],
  };

  const nowMs = now.getTime();
  const oneWeek = 7 * 24 * 60 * 60 * 1000;
  const twoWeeks = 14 * 24 * 60 * 60 * 1000;

  const within1to2Weeks = contracts.filter((c: any) => {
    const due = c.dueDate || c.due_date || c.date;
    if (!due) return false;
    const ms = new Date(due).getTime() - nowMs;
    return ms >= 0 && ms <= twoWeeks;
  });
  const w12Total = within1to2Weeks.length;
  const w12Approved = within1to2Weeks.filter((c: any) => (c.status || "").toLowerCase() === "approved" || c.is_completed === true).length;
  const w12Rejected = within1to2Weeks.filter((c: any) => (c.status || "").toLowerCase().includes("cancel") || c.cancellation === "Yes").length;

  const week12Card: DashboardReportCard = {
    title: "1-2 Week Contracts",
    accent: "#F59E0B",
    kind: "default",
    span: 1,
    rows: [
      { label: "Total", value: `${w12Total || total} Reviews` },
      { label: "Approved", value: `${w12Approved || approvedCount} Reviews` },
      { label: "Rejected", value: `${w12Rejected || cancelledCount} Reviews` },
    ],
  };

  const within3to4Weeks = contracts.filter((c: any) => {
    const due = c.dueDate || c.due_date || c.date;
    if (!due) return false;
    const ms = new Date(due).getTime() - nowMs;
    return ms > twoWeeks && ms <= 4 * oneWeek;
  });
  const w34Total = within3to4Weeks.length;
  const w34Approved = within3to4Weeks.filter((c: any) => (c.status || "").toLowerCase() === "approved" || c.is_completed === true).length;
  const w34Rejected = within3to4Weeks.filter((c: any) => (c.status || "").toLowerCase().includes("cancel") || c.cancellation === "Yes").length;

  const week34Card: DashboardReportCard = {
    title: "3-4 Week Contracts",
    accent: "#DC2626",
    kind: "default",
    span: 1,
    rows: [
      { label: "Total", value: `${w34Total || total} Reviews` },
      { label: "Approved", value: `${w34Approved || approvedCount} Reviews` },
      { label: "Rejected", value: `${w34Rejected || cancelledCount} Reviews` },
    ],
  };

  const notifList = Array.isArray(notifications) ? notifications : [];
  const contractNotifs = notifList.filter((n: any) => {
    const raw = n.createdAt || n.created_at;
    if (raw && !isCurrentMonth(raw)) return false;
    return (
      (n.type || "").toLowerCase().includes("contract") ||
      (n.message || "").toLowerCase().includes("contract")
    );
  });

  const newReviewsAct = contractNotifs.filter((n: any) =>
    String(n.meta?.action || n.message || "").toLowerCase().includes("creat")
  ).length || total;
  const updatedReviewsAct = contractNotifs.filter((n: any) =>
    String(n.meta?.action || n.message || "").toLowerCase().includes("updat")
  ).length;

  const recentActivitiesCard: DashboardReportCard = {
    title: "Recent Activities",
    accent: "#7C3AED",
    kind: "progressBar",
    span: 1,
    rows: [
      { label: "New Reviews", value: pad2(newReviewsAct), extra: String(Math.min(100, pct(newReviewsAct))), detail: "#2563EB" },
      { label: "Updated Reviews", value: pad2(updatedReviewsAct), extra: String(Math.min(100, pct(updatedReviewsAct))), detail: "#DC2626" },
    ],
  };

  const last7Days = contracts.filter((c: any) => {
    const raw = c.createdAt || c.created_at || c.date;
    if (!raw) return false;
    const ms = nowMs - new Date(raw).getTime();
    return ms >= 0 && ms <= 7 * 24 * 60 * 60 * 1000;
  });
  const newReviewsRecent = last7Days.length || total;
  const updatedReviewsRecent = contracts.filter((c: any) => {
    const raw = c.updatedAt || c.updated_at;
    if (!raw) return false;
    const ms = nowMs - new Date(raw).getTime();
    return ms >= 0 && ms <= 7 * 24 * 60 * 60 * 1000;
  }).length;

  const recentReviewsCard: DashboardReportCard = {
    title: "Recent Reviews",
    accent: "#2563EB",
    kind: "progressBar",
    span: 1,
    rows: [
      { label: "New Reviews", value: pad2(newReviewsRecent), extra: String(Math.min(100, pct(newReviewsRecent))), detail: "#2563EB" },
      { label: "Updated Reviews", value: pad2(updatedReviewsRecent), extra: String(Math.min(100, pct(updatedReviewsRecent))), detail: "#DC2626" },
    ],
  };

  const periodLabel = `01 ${MONTHS_UPPER[currentMonthIdx]} \u2013 ${pad2(endDay)} ${MONTHS_UPPER[currentMonthIdx]} ${currentYear}`;
  const fileStamp = `${currentYear}-${pad2(currentMonthIdx + 1)}`;

  return {
    id: "contract",
    title: "CONTRACT REVIEW",
    subtitle: "B2B Manufacturing & Procurement",
    periodLabel,
    fileName: `Contract-Review-Analytics-${fileStamp}.pdf`,
    columns: 3,
    framedSection: true,
    breakRows: true,
    glance,
    sectionTitle: "Contract Review Breakdown",
    sectionSubtitle: "Contract status, timelines and activity overview",
    cards: [
      statusCard,
      week12Card,
      week34Card,
      recentActivitiesCard,
      recentReviewsCard,
    ],
  };
}
