import { addDays } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import {
  eachLondonDateInclusive,
  londonDateAnchor,
  londonDateKeyFromInstant,
  orderCreatedInLondonRange,
  periodDayCount,
  UK_TZ,
} from "./salesOrderReportDateRange";

const STATUS_EQUIVALENTS: Record<string, string[]> = {
  pending: ["pending", "draft", "saved", ""],
  "in-progress": ["in-progress", "in progress", "active", "processing"],
  "on-hold": ["on-hold", "on hold", "hold", "paused"],
  completed: ["completed", "done", "closed", "fulfilled"],
  cancelled: ["cancelled", "canceled", "declined", "void"],
};

/** Mirror frontend getJobStatusKey / computeJobStats (production jobs). */
export function getJobStatusKey(status?: string | null): string {
  const normalized = (status || "").toLowerCase().trim();
  for (const [key, values] of Object.entries(STATUS_EQUIVALENTS)) {
    if (values.includes(normalized)) return key;
  }
  return "pending";
}

export function getExportStatusFromRow(row: ReportJobRow): "Pending" | "In Progress" | "Completed" {
  const s = row.export_job_status;
  if (s === "In Progress" || s === "Completed" || s === "Pending") return s;
  const key = getJobStatusKey(row.status);
  if (key === "completed") return "Completed";
  if (key === "in-progress" || key === "on-hold") return "In Progress";
  return "Pending";
}

export function isProductionJobRow(row: ReportJobRow): boolean {
  if (row.job_type !== "Production") return false;
  if (row.is_operation) return false;
  if (row.job_notes?.includes("Operation:")) return false;
  return true;
}

export type ReportJobRow = {
  id: number;
  job_number?: string | null;
  status?: string | null;
  created_at?: Date | string | null;
  job_type?: string | null;
  job_notes?: string | null;
  is_operation?: boolean;
  export_job_status?: "Pending" | "In Progress" | "Completed" | null;
  item_cost?: number | null;
  item_title?: string | null;
  customer_name?: string | null;
  sales_order_number?: string | null;
};

export function jobAmount(o: ReportJobRow): number {
  return Number(o.item_cost) || 0;
}

export function formatJobLabel(o: ReportJobRow): string {
  const raw = String(o.job_number || "").trim();
  if (raw) {
    const dotted = raw.match(/^#?(\d+(?:\.\d+)*)/);
    if (dotted) return `Job ${dotted[1].split(".")[0]}`;
    return raw.startsWith("Job ") ? raw : `Job ${raw}`;
  }
  return `Job ${o.id}`;
}

export function customerDisplayName(o: ReportJobRow): string {
  return o.customer_name?.trim() || "—";
}

export function statusDisplayLabel(status?: string | null): string {
  const key = getJobStatusKey(status);
  if (key === "in-progress") return "In Progress";
  if (key === "on-hold") return "On Hold";
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export type TrendPoint = { label: string; value: number; count: number; dateKey: string };

export type JobReportAggregation = {
  jobCount: number;
  totalValue: number;
  avgJobValue: number;
  completedCount: number;
  pendingCount: number;
  pendingValue: number;
  inProgressCount: number;
  cancelledCount: number;
  topCustomers: Array<{ name: string; jobs: number; value: number; pct: number }>;
  topCustomerCallout: string | null;
  trend: TrendPoint[];
  trendMode: "table" | "daily" | "weekly";
  listRows: Array<{
    jobLabel: string;
    customer: string;
    item: string;
    created: string;
    amount: number;
    status: string;
    salesOrder: string;
  }>;
  previous: {
    jobCount: number;
    totalValue: number;
    avgJobValue: number;
    completedCount: number;
    pendingCount: number;
    pendingValue: number;
  };
};

function isCancelled(row: ReportJobRow): boolean {
  return getJobStatusKey(row.status) === "cancelled";
}

function valueExcludingCancelled(jobs: ReportJobRow[]): number {
  return jobs.reduce((sum, j) => (isCancelled(j) ? sum : sum + jobAmount(j)), 0);
}

function aggregateCore(jobs: ReportJobRow[]): Omit<
  JobReportAggregation,
  "trend" | "trendMode" | "listRows" | "previous"
> {
  const jobCount = jobs.length;
  const totalValue = valueExcludingCancelled(jobs);
  const active = jobs.filter((j) => !isCancelled(j));
  const avgJobValue = active.length > 0 ? totalValue / active.length : 0;

  const pending = jobs.filter(
    (j) => getExportStatusFromRow(j) === "Pending" && !isCancelled(j)
  );
  const inProgress = jobs.filter(
    (j) => getExportStatusFromRow(j) === "In Progress" && !isCancelled(j)
  );
  const completed = jobs.filter((j) => getExportStatusFromRow(j) === "Completed");
  const cancelled = jobs.filter((j) => isCancelled(j));

  const customerMap = new Map<string, { jobs: number; value: number }>();
  for (const j of jobs) {
    if (isCancelled(j)) continue;
    const name = customerDisplayName(j);
    const cur = customerMap.get(name) || { jobs: 0, value: 0 };
    cur.jobs += 1;
    cur.value += jobAmount(j);
    customerMap.set(name, cur);
  }

  const topCustomers = [...customerMap.entries()]
    .map(([name, v]) => ({
      name,
      jobs: v.jobs,
      value: v.value,
      pct: totalValue > 0 ? Math.round((v.value / totalValue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const top = topCustomers[0];
  const topCustomerCallout = top
    ? `Highest customer: ${top.name} - £${top.value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${top.jobs} jobs)`
    : null;

  return {
    jobCount,
    totalValue,
    avgJobValue,
    completedCount: completed.length,
    pendingCount: pending.length,
    pendingValue: pending.reduce((s, j) => s + jobAmount(j), 0),
    inProgressCount: inProgress.length,
    cancelledCount: cancelled.length,
    topCustomers,
    topCustomerCallout,
  };
}

export function resolveTrendMode(startDate: string, endDate: string): "table" | "daily" | "weekly" {
  const days = periodDayCount(startDate, endDate);
  if (days <= 3) return "table";
  if (days <= 31) return "daily";
  return "weekly";
}

function weekStartKeyLondon(dateKey: string): string {
  const anchor = londonDateAnchor(dateKey);
  const day = Number(formatInTimeZone(anchor, UK_TZ, "i"));
  const offset = day - 1;
  return formatInTimeZone(addDays(anchor, -offset), UK_TZ, "yyyy-MM-dd");
}

export function buildTrendPoints(
  jobs: ReportJobRow[],
  startDate: string,
  endDate: string,
  mode: "table" | "daily" | "weekly"
): TrendPoint[] {
  const valueByKey = new Map<string, number>();
  const countByKey = new Map<string, number>();

  for (const j of jobs) {
    if (!j.created_at) continue;
    const dayKey = londonDateKeyFromInstant(j.created_at);
    countByKey.set(dayKey, (countByKey.get(dayKey) || 0) + 1);
    if (isCancelled(j)) continue;
    const aggKey = mode === "weekly" ? weekStartKeyLondon(dayKey) : dayKey;
    valueByKey.set(aggKey, (valueByKey.get(aggKey) || 0) + jobAmount(j));
  }

  if (mode === "weekly") {
    const weekKeys = new Set<string>();
    for (const d of eachLondonDateInclusive(startDate, endDate)) {
      weekKeys.add(weekStartKeyLondon(d));
    }
    const sorted = [...weekKeys].sort();
    return sorted.map((key) => ({
      dateKey: key,
      label: `W/C ${formatInTimeZone(londonDateAnchor(key), UK_TZ, "d MMM")}`,
      value: valueByKey.get(key) || 0,
      count: eachLondonDateInclusive(startDate, endDate)
        .filter((d) => weekStartKeyLondon(d) === key)
        .reduce((s, d) => s + (countByKey.get(d) || 0), 0),
    }));
  }

  return eachLondonDateInclusive(startDate, endDate).map((dateKey) => {
    const anchor = londonDateAnchor(dateKey);
    const label =
      mode === "table"
        ? formatInTimeZone(anchor, UK_TZ, "d MMM yyyy")
        : formatInTimeZone(anchor, UK_TZ, "EEE d");
    return {
      dateKey,
      label,
      value: valueByKey.get(dateKey) || 0,
      count: countByKey.get(dateKey) || 0,
    };
  });
}

export function filterJobsByLondonCreatedRange(
  all: ReportJobRow[],
  startDate: string,
  endDate: string
): ReportJobRow[] {
  return all.filter((j) => j.created_at && orderCreatedInLondonRange(j.created_at, startDate, endDate));
}

export function buildJobReportAggregation(
  allJobs: ReportJobRow[],
  startDate: string,
  endDate: string,
  prevStart: string,
  prevEnd: string,
  trendMode: "table" | "daily" | "weekly",
  trendPoints: TrendPoint[]
): JobReportAggregation {
  const jobs = filterJobsByLondonCreatedRange(allJobs, startDate, endDate);
  const prevJobs = filterJobsByLondonCreatedRange(allJobs, prevStart, prevEnd);

  const core = aggregateCore(jobs);
  const prevCore = aggregateCore(prevJobs);

  const listRows = [...jobs]
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .map((j) => ({
      jobLabel: formatJobLabel(j),
      customer: customerDisplayName(j),
      item: (j.item_title || "—").trim() || "—",
      created: j.created_at ? new Date(j.created_at).toLocaleDateString("en-GB") : "—",
      amount: jobAmount(j),
      status: statusDisplayLabel(j.status),
      salesOrder: j.sales_order_number?.trim() || "—",
    }));

  return {
    ...core,
    trend: trendPoints,
    trendMode,
    listRows,
    previous: {
      jobCount: prevCore.jobCount,
      totalValue: prevCore.totalValue,
      avgJobValue: prevCore.avgJobValue,
      completedCount: prevCore.completedCount,
      pendingCount: prevCore.pendingCount,
      pendingValue: prevCore.pendingValue,
    },
  };
}

export function pctChangeLabel(current: number, previous: number, comparisonLabel: string): string {
  if (previous === 0) return "n/a";
  const pct = Math.round(((current - previous) / previous) * 100);
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct}% ${comparisonLabel}`;
}
