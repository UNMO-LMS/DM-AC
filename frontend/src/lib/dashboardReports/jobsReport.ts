import { api } from "../../lib/api";
import { jobService } from "../../api/jobService";
import { isOperationJob } from "../../lib/jobUtils";
import type {
  DashboardReport,
  DashboardReportCard,
  DashboardReportGlance,
} from "./types";

const MONTHS_UPPER = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function pad2(n: number) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function fmtCurrency(val: number): string {
  if (!val || val === 0) return "—";
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(val);
}

export async function buildJobsAnalyticsReport(): Promise<DashboardReport> {
  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const endDay = new Date(currentYear, currentMonthIdx + 1, 0).getDate();

  // Fetch jobs and notifications in parallel
  const [allJobs, notifications] = await Promise.all([
    jobService.getAll().catch(() => []),
    api.get("/api/notifications").then((r) => r.data).catch(() => []),
  ]);

  // Helper to check if a date string belongs to the current month
  const isCurrentMonth = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonthIdx;
  };

  // Strictly current month only — no fallback to all-time data
  const jobs = allJobs.filter((j) => isCurrentMonth(j.created_at || j.due_date));

  // Separate main production jobs and operations
  const mainJobs = jobs.filter((j) => !j.parent_job_id && !isOperationJob(j));
  const opJobs = jobs.filter((j) => !!j.parent_job_id || isOperationJob(j));
  const total = mainJobs.length;

  // Helper to get job value
  const jobValue = (j: any) => {
    const price = Number(j.item_price ?? j.item_cost ?? 0);
    const qty = Number(j.ordered_qty ?? j.item_quantity ?? 1);
    return price * (qty > 0 ? qty : 1);
  };

  // 1. AT A GLANCE (All Jobs, Pending, In Progress, Cancelled, Completed) - strictly Production Jobs
  let pendingCount = 0;
  let pendingValue = 0;
  let inProgressCount = 0;
  let inProgressValue = 0;
  let completedCount = 0;
  let completedValue = 0;
  let cancelledCount = 0;
  let cancelledValue = 0;
  let allValue = 0;

  for (const j of mainJobs) {
    const val = jobValue(j);
    allValue += val;
    const s = (j.status || "").toLowerCase().trim();

    if (s === "completed" || s === "done" || s === "fulfilled") {
      completedCount += 1;
      completedValue += val;
    } else if (s === "in progress" || s === "in-progress" || s === "active" || s === "processing") {
      inProgressCount += 1;
      inProgressValue += val;
    } else if (s === "cancelled" || s === "canceled" || s === "void") {
      cancelledCount += 1;
      cancelledValue += val;
    } else {
      // Pending, on hold, waiting for free issue, draft, etc.
      pendingCount += 1;
      pendingValue += val;
    }
  }

  const glance: DashboardReportGlance[] = [
    {
      value: total,
      label: "All Jobs",
      hint: allValue > 0 ? fmtCurrency(allValue) : "£0.00",
      accent: "#A00000",
      tint: "#FEF2F2",
    },
    {
      value: pendingCount,
      label: "Pending",
      hint: pendingValue > 0 ? fmtCurrency(pendingValue) : "£0.00",
      accent: "#F59E0B",
      tint: "#FFFBEB",
    },
    {
      value: inProgressCount,
      label: "In Progress",
      hint: inProgressValue > 0 ? fmtCurrency(inProgressValue) : "£0.00",
      accent: "#2563EB",
      tint: "#EFF6FF",
    },
    {
      value: cancelledCount,
      label: "Cancelled",
      hint: cancelledValue > 0 ? fmtCurrency(cancelledValue) : "—",
      accent: "#EA580C",
      tint: "#FFF7ED",
    },
    {
      value: completedCount,
      label: "Completed",
      hint: completedValue > 0 ? fmtCurrency(completedValue) : "£0.00",
      accent: "#10B981",
      tint: "#F0FDF4",
    },
  ];

  // 2. Framed Section: Jobs Status (span 2, progressBar) - Production Jobs
  const mainActive = mainJobs.filter((j) => ["active", "in progress", "in-progress"].includes((j.status || "").toLowerCase())).length;
  const mainOnHold = mainJobs.filter((j) => (j.status || "").toLowerCase() === "on hold" || (j.status || "").toLowerCase() === "on-hold").length;
  const mainCompleted = mainJobs.filter((j) => (j.status || "").toLowerCase() === "completed").length;
  const mainPending = mainJobs.filter((j) => ["pending", "draft", "waiting for free issue material"].includes((j.status || "").toLowerCase())).length;
  const mainCancelled = mainJobs.filter((j) => ["cancelled", "canceled"].includes((j.status || "").toLowerCase())).length;

  const totalMain = Math.max(1, mainJobs.length);
  const pctMain = (cnt: number) => Math.round((cnt / totalMain) * 100);

  const jobsStatusCard: DashboardReportCard = {
    title: "Jobs Status",
    accent: "#10B981",
    kind: "progressBar",
    span: 2,
    rows: [
      { label: "Active", value: pad2(mainActive), extra: String(pctMain(mainActive)), detail: "#2563EB" },
      { label: "On Hold", value: pad2(mainOnHold), extra: String(pctMain(mainOnHold)), detail: "#DC2626" },
      { label: "Completed", value: pad2(mainCompleted), extra: String(pctMain(mainCompleted)), detail: "#10B981" },
      { label: "Pending", value: pad2(mainPending), extra: String(pctMain(mainPending)), detail: "#F59E0B" },
      { label: "Cancelled", value: pad2(mainCancelled), extra: String(pctMain(mainCancelled)), detail: "#6B7280" },
    ],
  };

  // 3. Jobs Resources (span 1) - Production Jobs
  const allocatedMain = mainJobs.filter((j) => !!j.resources_allocated).length;
  const allocatedPct = totalMain > 0 ? Math.round((allocatedMain / totalMain) * 100) : 0;
  const notAllocatedPct = 100 - allocatedPct;

  const jobsResourcesCard: DashboardReportCard = {
    title: "Jobs Resources",
    accent: "#1E40AF",
    kind: "default",
    span: 1,
    rows: [
      { label: "Allocated", value: `${allocatedPct}%` },
      { label: "Not Allocated", value: `${notAllocatedPct}%` },
      { label: "Total", value: `${mainJobs.length} records` },
    ],
  };

  // 4. Quantity (span 1) - Production Jobs
  const qty1to10 = mainJobs.filter((j) => {
    const q = Number(j.ordered_qty ?? j.item_quantity ?? 0);
    return q >= 1 && q <= 10;
  }).length;
  const qty11to20 = mainJobs.filter((j) => {
    const q = Number(j.ordered_qty ?? j.item_quantity ?? 0);
    return q >= 11 && q <= 20;
  }).length;
  const qty21to30 = mainJobs.filter((j) => {
    const q = Number(j.ordered_qty ?? j.item_quantity ?? 0);
    return q >= 21 && q <= 30;
  }).length;

  const quantityCard: DashboardReportCard = {
    title: "Quantity",
    accent: "#F59E0B",
    kind: "default",
    span: 1,
    rows: [
      { label: "1-10 Qty", value: String(qty1to10) },
      { label: "11-20 Qty", value: String(qty11to20) },
      { label: "21-30 Qty", value: String(qty21to30) },
    ],
  };

  // 5. Jobs by Value (span 1) - Production Jobs
  const highVal = mainJobs.filter((j) => jobValue(j) >= 30000 && jobValue(j) <= 40000).length;
  const midVal = mainJobs.filter((j) => jobValue(j) >= 10000 && jobValue(j) < 30000).length;
  const lowVal = mainJobs.filter((j) => jobValue(j) >= 1000 && jobValue(j) < 10000).length;

  const jobsByValueCard: DashboardReportCard = {
    title: "Jobs by Value",
    accent: "#DC2626",
    kind: "default",
    span: 1,
    rows: [
      { label: "£30,000 - £40,000", value: `${highVal} Jobs` },
      { label: "£10,000 - £20,000", value: `${midVal} Jobs` },
      { label: "£1,000 - £9,000", value: `${lowVal} Jobs` },
    ],
  };

  // 6. Recent Activity (span 1)
  const notifList = Array.isArray(notifications) ? notifications : [];
  const currentMonthNotifs = notifList.filter((n: any) => {
    const raw = n.createdAt || n.created_at;
    if (raw && !isCurrentMonth(raw)) return false;
    return (n.type || "").toLowerCase().includes("job") || (n.message || "").toLowerCase().includes("job");
  });

  const actCreated = currentMonthNotifs.filter((n: any) => String(n.meta?.action || n.message || "").toLowerCase().includes("create")).length || total;
  const actUpdated = currentMonthNotifs.filter((n: any) => String(n.meta?.action || n.message || "").toLowerCase().includes("update")).length;
  const actApproved = currentMonthNotifs.filter((n: any) => String(n.meta?.action || n.message || "").toLowerCase().includes("approve") || String(n.message || "").toLowerCase().includes("complete")).length || completedCount;

  const recentActivityCard: DashboardReportCard = {
    title: "Recent Activity",
    accent: "#7C3AED",
    kind: "default",
    span: 1,
    rows: [
      { label: "Created", value: String(actCreated) },
      { label: "Updated", value: String(actUpdated) },
      { label: "Approved", value: String(actApproved) },
    ],
  };

  // 7. Operations Status (span 2, progressBar)
  const opActive = opJobs.filter((j) => ["active", "in progress", "in-progress"].includes((j.status || "").toLowerCase())).length;
  const opOnHold = opJobs.filter((j) => (j.status || "").toLowerCase() === "on hold" || (j.status || "").toLowerCase() === "on-hold").length;
  const opCompleted = opJobs.filter((j) => (j.status || "").toLowerCase() === "completed").length;
  const opPending = opJobs.filter((j) => ["pending", "draft"].includes((j.status || "").toLowerCase())).length;
  const opCancelled = opJobs.filter((j) => ["cancelled", "canceled"].includes((j.status || "").toLowerCase())).length;

  const totalOps = Math.max(1, opJobs.length);
  const pctOp = (cnt: number) => Math.round((cnt / totalOps) * 100);

  const operationsStatusCard: DashboardReportCard = {
    title: "Operations Status",
    accent: "#10B981",
    kind: "progressBar",
    span: 2,
    rows: [
      { label: "Active", value: pad2(opActive), extra: String(pctOp(opActive)), detail: "#2563EB" },
      { label: "On Hold", value: pad2(opOnHold), extra: String(pctOp(opOnHold)), detail: "#DC2626" },
      { label: "Completed", value: pad2(opCompleted), extra: String(pctOp(opCompleted)), detail: "#10B981" },
      { label: "Pending", value: pad2(opPending), extra: String(pctOp(opPending)), detail: "#F59E0B" },
      { label: "Cancelled", value: pad2(opCancelled), extra: String(pctOp(opCancelled)), detail: "#6B7280" },
    ],
  };

  // 8. Operations Resources (span 1)
  const allocatedOps = opJobs.filter((j) => !!j.resources_allocated).length;
  const opAllocatedPct = totalOps > 0 ? Math.round((allocatedOps / totalOps) * 100) : 0;
  const opNotAllocatedPct = 100 - opAllocatedPct;

  const operationsResourcesCard: DashboardReportCard = {
    title: "Operations Resources",
    accent: "#1E40AF",
    kind: "default",
    span: 1,
    rows: [
      { label: "Allocated", value: `${opAllocatedPct}%` },
      { label: "Not Allocated", value: `${opNotAllocatedPct}%` },
      { label: "Total", value: `${opJobs.length} records` },
    ],
  };

  // 9. Summary (span 1)
  const newJobsCount = mainJobs.filter((j) => isCurrentMonth(j.created_at)).length;
  const pendingApprovalsCount = mainJobs.filter((j) => (j.status || "").toLowerCase().includes("approval") || (j.status || "").toLowerCase().includes("waiting")).length;
  const inProgressTotal = inProgressCount;

  const summaryCard: DashboardReportCard = {
    title: "Summary",
    accent: "#F59E0B",
    kind: "default",
    span: 1,
    rows: [
      { label: "New Jobs", value: String(newJobsCount) },
      { label: "Pending Approvals", value: String(pendingApprovalsCount) },
      { label: "In Progress", value: String(inProgressTotal) },
    ],
  };

  const periodLabel = `01 ${MONTHS_UPPER[currentMonthIdx]} – ${pad2(endDay)} ${MONTHS_UPPER[currentMonthIdx]} ${currentYear}`;
  const fileStamp = `${currentYear}-${pad2(currentMonthIdx + 1)}`;

  return {
    id: "jobs",
    title: "JOBS ANALYTICS",
    subtitle: "Monitor production activities, resource allocation and operational progress.",
    periodLabel,
    fileName: `Jobs-Analytics-${fileStamp}.pdf`,
    columns: 3,
    framedSection: true,
    breakRows: true,
    glance,
    sectionTitle: "Jobs and Operations Breakdown",
    sectionSubtitle: "Jobs and Operations overview",
    cards: [
      jobsStatusCard,
      jobsResourcesCard,
      quantityCard,
      jobsByValueCard,
      recentActivityCard,
      operationsStatusCard,
      operationsResourcesCard,
      summaryCard,
    ],
  };
}
