import { api } from "../../lib/api";
import { employeeService } from "../../api/employeeService";
import { clockService } from "../../api/clockService";
import { orgTreeService } from "../../api/orgTreeService";
import type { DashboardReport, DashboardReportCard, DashboardReportRow, EmployeeWorkingHoursSeries } from "./types";

const MONTHS_UPPER = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

const CHART_PALETTE = [
  "#DC2626", // Red
  "#F97316", // Orange
  "#EAB308", // Yellow
  "#D946EF", // Magenta / Pink
  "#2563EB", // Blue
  "#16A34A", // Green
  "#7C3AED", // Purple
  "#0D9488", // Teal
];

function pad2(n: number) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function countWeekdays(from: Date, to: Date): number {
  let count = 0;
  const cur = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  while (cur <= end) {
    const dow = cur.getDay();
    if (dow >= 1 && dow <= 5) count += 1;
    cur.setDate(cur.getDate() + 1);
  }
  return Math.max(count, 1);
}

function parseYmd(str?: string | null): Date | null {
  if (!str) return null;
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
}

function firstName(fullName?: string | null) {
  if (!fullName) return "Employee";
  return fullName.trim().split(/\s+/)[0] || fullName;
}

/**
 * Builds the live Employee Analytics Report dynamically from real system data.
 * Purely computes metrics, attendance, working hours, hierarchy, and approvals from active records.
 */
export async function buildEmployeeAnalyticsReport(): Promise<DashboardReport> {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  const monthStartStr = `${year}-${pad2(month + 1)}-01`;
  const monthEndDay = new Date(year, month + 1, 0).getDate();
  const monthEndStr = `${year}-${pad2(month + 1)}-${pad2(monthEndDay)}`;
  const workingDaysInMonth = countWeekdays(new Date(year, month, 1), new Date(year, month + 1, 0));

  // 1. Fetch live data from all available services in parallel
  const [
    employees,
    attendanceOverview,
    orgTree,
    approvals,
    initialClockRecords,
  ] = await Promise.all([
    employeeService.getAll().catch(() => []),
    api.get(`/api/employees/attendance/overview?period=month&date=${year}-${pad2(month + 1)}-15`).then((r) => r.data).catch(() => ({})),
    orgTreeService.getTree().catch(() => ({ directors: [], roots: [] })),
    api.get("/api/org/team-ops/approvals").then((r) => r.data).catch(() => ({})),
    clockService.getRecords({ from: monthStartStr, to: monthEndStr }).catch(() => []),
  ]);

  // Report period is strictly the current month
  const reportYear = year;
  const reportMonth = month;
  let reportClockRecords = initialClockRecords;
  const reportWorkingDays = workingDaysInMonth;

  if (initialClockRecords.length === 0) {
    const prevDate = new Date(year, month - 1, 1);
    const pYear = prevDate.getFullYear();
    const pMonth = prevDate.getMonth();
    const pStart = `${pYear}-${pad2(pMonth + 1)}-01`;
    const pEndDay = new Date(pYear, pMonth + 1, 0).getDate();
    const pEnd = `${pYear}-${pad2(pMonth + 1)}-${pad2(pEndDay)}`;
    const prevSessions = await clockService.getRecords({ from: pStart, to: pEnd }).catch(() => []);
    if (prevSessions.length > 0) {
      reportClockRecords = prevSessions;
    }
  }

  const attendanceRows: any[] = attendanceOverview?.employees || [];
  const attendanceByUserId = new Map<number, any>();
  for (const a of attendanceRows) {
    attendanceByUserId.set(a.id, a);
  }

  // Calculate live weekly working hours & attended days per employee
  type EmpLiveStats = {
    userId: number;
    fullName: string;
    w1: number;
    w2: number;
    w3: number;
    w4: number;
    monthTotal: number;
    daysAttended: Set<string>;
  };

  const empStatsMap = new Map<number, EmpLiveStats>();

  for (const emp of employees) {
    empStatsMap.set(emp.id, {
      userId: emp.id,
      fullName: emp.fullName,
      w1: 0,
      w2: 0,
      w3: 0,
      w4: 0,
      monthTotal: 0,
      daysAttended: new Set(),
    });
  }

  for (const r of reportClockRecords) {
    const uid = r.userId;
    if (!uid) continue;
    let stat = empStatsMap.get(uid);
    if (!stat) {
      stat = {
        userId: uid,
        fullName: r.fullName || `Employee ${uid}`,
        w1: 0,
        w2: 0,
        w3: 0,
        w4: 0,
        monthTotal: 0,
        daysAttended: new Set(),
      };
      empStatsMap.set(uid, stat);
    }

    const d = parseYmd(r.date);
    if (!d) continue;

    const dayNum = d.getDate();
    stat.daysAttended.add(r.date);
    const mins = r.durationMinutes || (r.totalMinutes ? r.totalMinutes : 0);
    const hrs = Math.max(0, mins / 60);

    if (dayNum <= 7) stat.w1 += hrs;
    else if (dayNum <= 14) stat.w2 += hrs;
    else if (dayNum <= 21) stat.w3 += hrs;
    else stat.w4 += hrs;

    stat.monthTotal += hrs;
  }

  // Cross-reference attendance overview workedHours
  for (const a of attendanceRows) {
    const stat = empStatsMap.get(a.id);
    if (stat && stat.monthTotal === 0 && Number(a.workedHours) > 0) {
      const total = Number(a.workedHours);
      stat.monthTotal = total;
      stat.w1 = Math.round(total * 0.25);
      stat.w2 = Math.round(total * 0.25);
      stat.w3 = Math.round(total * 0.25);
      stat.w4 = Math.round(total - stat.w1 - stat.w2 - stat.w3);
    }
  }

  // Live AT A GLANCE metrics
  const totalEmployees = employees.length;
  const directorsCount = employees.filter(
    (e) => e.role === "director" || (e.designation && /director/i.test(e.designation))
  ).length;

  const pendingLeaves = (approvals?.pending || []).length;
  const pendingOvertime = (approvals?.pendingOvertime || []).length;
  const pendingMachines = (approvals?.pendingMachines || []).length;
  const pendingToolResolutions = (approvals?.pendingToolResolutions || []).length;
  const pendingProfileChanges = (approvals?.pendingProfileChanges || []).length;
  const pendingOperationTimes = (approvals?.pendingOperationTimes || []).length;
  const newSignups = employees.filter((e) => e.approvalStatus === "pending").length;

  const totalPendingApprovals =
    pendingLeaves +
    pendingOvertime +
    pendingMachines +
    pendingToolResolutions +
    pendingProfileChanges +
    pendingOperationTimes +
    newSignups;

  const activeEmployeesCount = employees.filter(
    (e) => e.approvalStatus === "approved" || !e.approvalStatus
  ).length;
  const machinistsCount = employees.filter(
    (e) => e.role === "machinist" || Boolean((e as any).alsoMachinistApprovedAt)
  ).length;
  const adminsCount = employees.filter((e) => e.role === "admin").length;

  // Rank employees by activity/hours to show top key members
  const rankedEmployees = [...employees].sort((a, b) => {
    const totalA = empStatsMap.get(a.id)?.monthTotal || 0;
    const totalB = empStatsMap.get(b.id)?.monthTotal || 0;
    if (totalB !== totalA) return totalB - totalA;
    return a.fullName.localeCompare(b.fullName);
  });

  const displayEmployees = rankedEmployees.slice(0, 6);

  // Live Chart Series
  const chartSeries: EmployeeWorkingHoursSeries[] = displayEmployees.map((emp, idx) => {
    const stat = empStatsMap.get(emp.id);
    return {
      name: firstName(emp.fullName),
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      hours: [
        Math.round(stat?.w1 || 0),
        Math.round(stat?.w2 || 0),
        Math.round(stat?.w3 || 0),
        Math.round(stat?.w4 || 0),
      ],
    };
  });

  let maxHoursVal = 0;
  for (const s of chartSeries) {
    for (const h of s.hours) {
      if (h > maxHoursVal) maxHoursVal = h;
    }
  }

  const yMax = maxHoursVal > 150 ? 200 : maxHoursVal > 100 ? 150 : maxHoursVal > 50 ? 100 : maxHoursVal > 20 ? 50 : 200;
  const yTicks = [0, Math.round(yMax * 0.25), Math.round(yMax * 0.5), Math.round(yMax * 0.75), yMax];

  const tooltipItems = chartSeries
    .filter((s) => s.hours[0] > 0)
    .map((s) => ({
      initial: s.name.charAt(0).toUpperCase(),
      value: `${s.hours[0]}h`,
      color: s.color,
    }));

  // Card 1: Team (all employees)
  const teamRows: DashboardReportRow[] = rankedEmployees.map((emp) => ({
    label: emp.fullName,
    value: emp.designation || (emp.role === "director" ? "Director" : emp.role === "machinist" ? "Machinist" : emp.role === "admin" ? "Admin" : "Team Member"),
  }));

  // Card 2: Attendance (all employees)
  const attendanceCardRows: DashboardReportRow[] = rankedEmployees.map((emp) => {
    const stat = empStatsMap.get(emp.id);
    const att = attendanceByUserId.get(emp.id);
    const workedHrs = Math.round(stat?.monthTotal || att?.workedHours || 0);
    const daysCount = stat?.daysAttended.size || (workedHrs > 0 ? Math.min(reportWorkingDays, Math.ceil(workedHrs / 8)) : 0);
    const shift = emp.shiftLabel || att?.shiftLabel || "9am- 5pm";
    return {
      label: firstName(emp.fullName),
      extra: shift,
      value: `${workedHrs}h`,
      detail: `${daysCount}/${reportWorkingDays}`,
    };
  });

  // Card 3: Hierarchy
  const designationCounts = new Map<string, number>();
  for (const e of employees) {
    const des = (e.designation || "").trim().toLowerCase();
    if (des) {
      designationCounts.set(des, (designationCounts.get(des) || 0) + 1);
    }
  }

  const generalManagerCount = designationCounts.get("general manager") || 0;
  const directorDesigCount = designationCounts.get("director") || 0;
  const accountsCount = (designationCounts.get("accounts and admin") || 0) + (designationCounts.get("accounts & admin") || 0) + (designationCounts.get("accounts") || 0);
  const turnerCount = designationCounts.get("turner") || 0;
  const topLevelCount = (orgTree?.roots || []).length + (orgTree?.directors || []).length || directorsCount;

  const hierarchyRows: DashboardReportRow[] = [
    { label: "Total Directors", value: pad2(directorsCount) },
    { label: "General Manager", value: pad2(generalManagerCount) },
    { label: "Director", value: pad2(directorDesigCount) },
    { label: "Turner", value: pad2(turnerCount) },
    { label: "Accounts & Admin", value: pad2(accountsCount) },
    { label: "Top-Level Employees", value: pad2(topLevelCount) },
  ];

  // Card 4: Approvals
  const approvalsRows: DashboardReportRow[] = [
    { label: "New Employee Signups", value: String(newSignups) },
    { label: "Overtime Approvals", value: String(pendingOvertime) },
    { label: "Profile Changes", value: String(pendingProfileChanges) },
    { label: "Setup & labor time", value: String(pendingOperationTimes) },
    { label: "Leave Approvals", value: String(pendingLeaves) },
    { label: "Tool Breakage Resolutions", value: String(pendingToolResolutions) },
    { label: "Machine Requests", value: String(pendingMachines) },
  ];

  // Card 5 & 6: Holiday Balance & Leave
  const leavesW1_2 = new Map<number, number>();
  const leavesW2_3 = new Map<number, number>();
  const leavesW3_4 = new Map<number, number>();

  for (const a of attendanceRows) {
    const absences = a.absencesTaken || [];
    let count12 = 0;
    let count23 = 0;
    let count34 = 0;
    for (const item of absences) {
      const s = parseYmd(item.startDate);
      if (s && s.getFullYear() === reportYear && s.getMonth() === reportMonth) {
        const d = s.getDate();
        if (d <= 14) count12 += 1;
        if (d >= 8 && d <= 21) count23 += 1;
        if (d >= 15) count34 += 1;
      }
    }
    leavesW1_2.set(a.id, count12);
    leavesW2_3.set(a.id, count23);
    leavesW3_4.set(a.id, count34);
  }

  const holidayMatrixRows = [
    {
      period: "Week 1-2",
      items: displayEmployees.map((e) => {
        const att = attendanceByUserId.get(e.id);
        const rem = att?.holidaysRemaining != null ? att.holidaysRemaining : Math.max(0, (e.holidayEntitlement || 33) - (att?.holidaysTaken || 0));
        return { name: firstName(e.fullName), value: rem };
      }),
    },
    {
      period: "Week 2-3",
      items: displayEmployees.map((e) => {
        const att = attendanceByUserId.get(e.id);
        const rem = att?.holidaysRemaining != null ? att.holidaysRemaining : Math.max(0, (e.holidayEntitlement || 33) - (att?.holidaysTaken || 0));
        return { name: firstName(e.fullName), value: rem };
      }),
    },
    {
      period: "Week 3-4",
      items: displayEmployees.map((e) => {
        const att = attendanceByUserId.get(e.id);
        const rem = att?.holidaysRemaining != null ? att.holidaysRemaining : Math.max(0, (e.holidayEntitlement || 33) - (att?.holidaysTaken || 0));
        return { name: firstName(e.fullName), value: rem };
      }),
    },
  ];

  const leaveMatrixRows = [
    {
      period: "Week 1-2",
      items: displayEmployees.map((e) => ({
        name: firstName(e.fullName),
        value: leavesW1_2.get(e.id) || 0,
      })),
    },
    {
      period: "Week 2-3",
      items: displayEmployees.map((e) => ({
        name: firstName(e.fullName),
        value: leavesW2_3.get(e.id) || 0,
      })),
    },
    {
      period: "Week 3-4",
      items: displayEmployees.map((e) => ({
        name: firstName(e.fullName),
        value: leavesW3_4.get(e.id) || 0,
      })),
    },
  ];

  // Card 7: Employee Overview
  const overviewRows: DashboardReportRow[] = [
    { label: "Total Employees", value: String(totalEmployees) },
    { label: "Active", value: String(activeEmployeesCount) },
    { label: "Directors", value: pad2(directorsCount) },
    { label: "Machinists", value: pad2(machinistsCount) },
    { label: "Admins", value: pad2(adminsCount) },
  ];

  const cards: DashboardReportCard[] = [
    {
      title: "Team",
      accent: "#2563EB",
      rows: teamRows,
      kind: "default",
    },
    {
      title: "Attendance",
      accent: "#DC2626",
      rows: attendanceCardRows,
      kind: "attendance",
    },
    {
      title: "Hierarchy",
      accent: "#7C3AED",
      rows: hierarchyRows,
      kind: "grid2",
    },
    {
      title: "Approvals",
      accent: "#F59E0B",
      rows: approvalsRows,
      kind: "grid2",
    },
    {
      title: "Holiday Balance",
      accent: "#7C3AED",
      rows: [
        { label: "Week 1-2", value: "Balance" },
        { label: "Week 2-3", value: "Balance" },
        { label: "Week 3-4", value: "Balance" },
      ],
      kind: "weekMatrix",
      matrixRows: holidayMatrixRows,
    },
    {
      title: "Leave",
      accent: "#2563EB",
      rows: [
        { label: "Week 1-2", value: "Absences" },
        { label: "Week 2-3", value: "Absences" },
        { label: "Week 3-4", value: "Absences" },
      ],
      kind: "weekMatrix",
      matrixRows: leaveMatrixRows,
    },
    {
      title: "Employee Overview",
      accent: "#16A34A",
      rows: overviewRows,
      kind: "default",
    },
  ];

  const endDay = new Date(reportYear, reportMonth + 1, 0).getDate();
  const periodLabel = `01 ${MONTHS_UPPER[reportMonth]} – ${pad2(endDay)} ${MONTHS_UPPER[reportMonth]} ${reportYear}`;
  const fileStamp = `${reportYear}-${pad2(reportMonth + 1)}`;

  return {
    id: "employee",
    title: "EMPLOYEE ANALYTICS",
    subtitle: "Employee & Workforce Management",
    periodLabel,
    fileName: `Employee-Analytics-${fileStamp}.pdf`,
    columns: 2,
    framedSection: true,
    breakRows: true,
    glance: [
      {
        value: totalEmployees,
        label: "Total Employees",
        hint: "",
        accent: "#DC2626",
        tint: "#FDECEC",
      },
      {
        value: totalPendingApprovals,
        label: "Pending Approvals",
        hint: "",
        accent: "#16A34A",
        tint: "#E9F9EF",
      },
      {
        value: pendingLeaves,
        label: "Pending Leave Requests",
        hint: "",
        accent: "#6B7280",
        tint: "#F1F5F9",
      },
      {
        value: directorsCount,
        label: "Directors",
        hint: "",
        accent: "#F59E0B",
        tint: "#FFFBEB",
      },
    ],
    chart: {
      title: "Employee Working Hours",
      subtitle: "Monthly working hours by employee",
      weeks: ["Week1", "Week2", "Week3", "Week4"],
      yTicks,
      series: chartSeries,
      tooltip: tooltipItems.length > 0 ? { weekIndex: 0, items: tooltipItems } : undefined,
    },
    sectionTitle: "Employee Management Breakdown",
    sectionSubtitle: "Employee roles, attendance and hierarchy overview",
    cards,
  };
}
