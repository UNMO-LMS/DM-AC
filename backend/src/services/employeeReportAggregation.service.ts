import { addDays } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { sessionMinutesWithBreak } from "../utils/clockSessionMinutes";
import {
  eachLondonDateInclusive,
  londonDateAnchor,
  londonDateKeyFromInstant,
  orderCreatedInLondonRange,
  periodDayCount,
  UK_TZ,
} from "./salesOrderReportDateRange";

export type ReportEmployeeRow = {
  id: number;
  fullName: string;
  role?: string | null;
  designation?: string | null;
  approvalStatus?: string | null;
  createdAt?: Date | string | null;
};

export type ReportClockSessionRow = {
  id: number;
  userId: number;
  fullName: string;
  clockInAt: Date;
  clockOutAt: Date | null;
  entryType: string;
};

export type TrendPoint = { label: string; value: number; count: number; dateKey: string };

export type EmployeeReportAggregation = {
  rosterCount: number;
  newHiresCount: number;
  sessionsCount: number;
  totalHours: number;
  avgHoursPerDay: number;
  pendingApprovalCount: number;
  activeNowCount: number;
  trend: TrendPoint[];
  trendMode: "table" | "daily" | "weekly";
  listRows: Array<{
    name: string;
    role: string;
    sessions: number;
    hours: number;
    status: string;
  }>;
  previous: {
    rosterCount: number;
    sessionsCount: number;
    totalHours: number;
    newHiresCount: number;
    avgHoursPerDay: number;
  };
};

function sessionMinutes(row: ReportClockSessionRow): number {
  if (row.entryType === "machine_check") return 0;
  return sessionMinutesWithBreak(row);
}

function sessionHours(row: ReportClockSessionRow): number {
  return sessionMinutes(row) / 60;
}

function statusLabel(s?: string | null): string {
  const v = (s || "approved").toLowerCase();
  if (v === "pending") return "Pending";
  if (v === "blocked") return "Blocked";
  if (v === "rejected") return "Rejected";
  return "Approved";
}

function roleLabel(e: ReportEmployeeRow): string {
  const d = e.designation?.trim();
  if (d) return d;
  const r = (e.role || "employee").replace(/_/g, " ");
  return r.charAt(0).toUpperCase() + r.slice(1);
}

export function filterEmployeesByLondonCreatedRange(
  all: ReportEmployeeRow[],
  startDate: string,
  endDate: string
): ReportEmployeeRow[] {
  return all.filter(
    (e) => e.createdAt && orderCreatedInLondonRange(e.createdAt, startDate, endDate)
  );
}

export function filterSessionsByLondonClockInRange(
  sessions: ReportClockSessionRow[],
  startDate: string,
  endDate: string
): ReportClockSessionRow[] {
  return sessions.filter((s) => orderCreatedInLondonRange(s.clockInAt, startDate, endDate));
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
  sessions: ReportClockSessionRow[],
  startDate: string,
  endDate: string,
  mode: "table" | "daily" | "weekly"
): TrendPoint[] {
  const hoursByKey = new Map<string, number>();
  const countByKey = new Map<string, number>();

  for (const s of sessions) {
    if (!s.clockOutAt) continue;
    const dayKey = londonDateKeyFromInstant(s.clockInAt);
    const hrs = sessionHours(s);
    if (hrs <= 0) continue;
    countByKey.set(dayKey, (countByKey.get(dayKey) || 0) + 1);
    const aggKey = mode === "weekly" ? weekStartKeyLondon(dayKey) : dayKey;
    hoursByKey.set(aggKey, (hoursByKey.get(aggKey) || 0) + hrs);
  }

  if (mode === "weekly") {
    const weekKeys = new Set<string>();
    for (const d of eachLondonDateInclusive(startDate, endDate)) {
      weekKeys.add(weekStartKeyLondon(d));
    }
    return [...weekKeys].sort().map((key) => ({
      dateKey: key,
      label: `W/C ${formatInTimeZone(londonDateAnchor(key), UK_TZ, "d MMM")}`,
      value: Math.round((hoursByKey.get(key) || 0) * 10) / 10,
      count: eachLondonDateInclusive(startDate, endDate)
        .filter((d) => weekStartKeyLondon(d) === key)
        .reduce((sum, d) => sum + (countByKey.get(d) || 0), 0),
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
      value: Math.round((hoursByKey.get(dateKey) || 0) * 10) / 10,
      count: countByKey.get(dateKey) || 0,
    };
  });
}

function buildListRows(
  employees: ReportEmployeeRow[],
  hoursByUser: Map<number, { sessions: number; hours: number }>
): EmployeeReportAggregation["listRows"] {
  return employees
    .map((e) => {
      const stat = hoursByUser.get(e.id) || { sessions: 0, hours: 0 };
      return {
        name: e.fullName?.trim() || `Employee ${e.id}`,
        role: roleLabel(e),
        sessions: stat.sessions,
        hours: Math.round(stat.hours * 10) / 10,
        status: statusLabel(e.approvalStatus),
        sortHours: stat.hours,
      };
    })
    .sort((a, b) => b.sortHours - a.sortHours || a.name.localeCompare(b.name))
    .map(({ sortHours: _, ...rest }) => rest);
}

function aggregateCore(
  employees: ReportEmployeeRow[],
  sessions: ReportClockSessionRow[],
  newHires: ReportEmployeeRow[]
): Omit<EmployeeReportAggregation, "trend" | "trendMode" | "listRows" | "previous"> & {
  listRows: EmployeeReportAggregation["listRows"];
} {
  const completed = sessions.filter((s) => s.clockOutAt && sessionHours(s) > 0);
  const totalHours = completed.reduce((sum, s) => sum + sessionHours(s), 0);
  const daysWithWork = new Set(
    completed.map((s) => londonDateKeyFromInstant(s.clockInAt))
  ).size;
  const avgHoursPerDay = daysWithWork > 0 ? totalHours / daysWithWork : 0;

  const pendingApprovalCount = employees.filter((e) => e.approvalStatus === "pending").length;
  const openSessions = sessions.filter((s) => !s.clockOutAt && s.entryType === "attendance");

  const hoursByUser = new Map<number, { sessions: number; hours: number }>();
  for (const s of completed) {
    const cur = hoursByUser.get(s.userId) || { sessions: 0, hours: 0 };
    cur.sessions += 1;
    cur.hours += sessionHours(s);
    hoursByUser.set(s.userId, cur);
  }

  const listRows = buildListRows(employees, hoursByUser);

  return {
    rosterCount: employees.length,
    newHiresCount: newHires.length,
    sessionsCount: completed.length,
    totalHours: Math.round(totalHours * 10) / 10,
    avgHoursPerDay: Math.round(avgHoursPerDay * 10) / 10,
    pendingApprovalCount,
    activeNowCount: openSessions.length,
    listRows,
  };
}

export function buildEmployeeReportAggregation(
  allEmployees: ReportEmployeeRow[],
  allSessions: ReportClockSessionRow[],
  startDate: string,
  endDate: string,
  prevStart: string,
  prevEnd: string,
  trendMode: "table" | "daily" | "weekly",
  trendPoints: TrendPoint[]
): EmployeeReportAggregation {
  const periodSessions = filterSessionsByLondonClockInRange(allSessions, startDate, endDate);
  const prevSessions = filterSessionsByLondonClockInRange(allSessions, prevStart, prevEnd);
  const newHires = filterEmployeesByLondonCreatedRange(allEmployees, startDate, endDate);
  const prevNewHires = filterEmployeesByLondonCreatedRange(allEmployees, prevStart, prevEnd);

  const core = aggregateCore(allEmployees, periodSessions, newHires);
  const prevCore = aggregateCore(allEmployees, prevSessions, prevNewHires);
  const { listRows, ...coreMetrics } = core;

  return {
    ...coreMetrics,
    listRows,
    trend: trendPoints,
    trendMode,
    previous: {
      rosterCount: allEmployees.length,
      sessionsCount: prevCore.sessionsCount,
      totalHours: prevCore.totalHours,
      newHiresCount: prevNewHires.length,
      avgHoursPerDay: prevCore.avgHoursPerDay,
    },
  };
}

export function pctChangeLabel(current: number, previous: number, comparisonLabel: string): string {
  if (previous === 0) return "n/a";
  const pct = Math.round(((current - previous) / previous) * 100);
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct}% ${comparisonLabel}`;
}
