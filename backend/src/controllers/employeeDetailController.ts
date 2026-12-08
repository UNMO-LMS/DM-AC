import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { ClockSession } from "../entity/ClockSession";
import { User } from "../entity/User";
import { QualityInspection } from "../entity/QualityInspection";
import { RecordEditHistory } from "../entity/RecordEditHistory";
import { UserDailyUsage } from "../entity/UserDailyUsage";
import { MachinistAbsence } from "../entity/MachinistAbsence";
import { UserSessionLog } from "../entity/UserSessionLog";
import { UserMachine } from "../entity/UserMachine";
import { UserRoleHistory } from "../entity/UserRoleHistory";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { UserProfileChangeRequest } from "../entity/UserProfileChangeRequest";
import { Between, In, IsNull } from "typeorm";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import {
  getEmployeeWorkflowTags,
  canAssignWithinTag,
} from "../services/workflow/employeeTagService";
import { AttendanceService } from "../services/attendanceService";

const UK_TZ = "Europe/London";

function isPrivileged(role: string) {
  return role === "director" || role === "admin";
}

function mustAllowEmployeeAccess(req: Request, targetUserId: number) {
  const viewerId = (req as any).userId as number | undefined;
  const viewerRole = (req as any).userRole as string | undefined;
  if (!viewerId || !viewerRole) return false;
  if (isPrivileged(viewerRole)) return true;
  return viewerId === targetUserId;
}

async function buildSystemActivities(user: User) {
  const closedDoc = ["cancelled", "canceled", "rejected", "expired", "completed"];
  const items: {
    id: string;
    title: string;
    category: string;
    timestamp: string;
    priority?: string;
    progress?: number;
    dueDate?: string;
    machine?: string;
    entityType?: string;
    entityId?: number;
  }[] = [];

  try {
    const qRows = await AppDataSource.query(
      `SELECT id, quotation_number AS num, status, expiration_date AS dueDate
         FROM quotations
        WHERE sales_person = ?
          AND LOWER(COALESCE(status, '')) NOT IN (?, ?, ?, ?, ?)
        ORDER BY id DESC
        LIMIT 5`,
      [user.fullName, ...closedDoc]
    );
    for (const row of qRows || []) {
      items.push({
        id: `q-${row.id}`,
        title: `Quotation ${row.num || `#${row.id}`}`,
        category: "Quotation",
        timestamp: row.dueDate ? formatInTimeZone(new Date(row.dueDate), UK_TZ, "d MMM yyyy") : "—",
        dueDate: row.dueDate ? formatInTimeZone(new Date(row.dueDate), UK_TZ, "d MMM yyyy") : undefined,
        priority: "Medium",
        progress: 76,
        entityType: "quotation",
        entityId: row.id,
      });
    }
  } catch {
    /* ignore */
  }

  try {
    const soRows = await AppDataSource.query(
      `SELECT id, sales_order_number AS num, status
         FROM sales_orders
        WHERE sales_person = ?
          AND LOWER(COALESCE(status, '')) NOT IN (?, ?, ?, ?, ?)
        ORDER BY id DESC
        LIMIT 5`,
      [user.fullName, ...closedDoc]
    );
    for (const row of soRows || []) {
      items.push({
        id: `so-${row.id}`,
        title: `Order #${row.num || row.id}`,
        category: "Sales Order",
        timestamp: "Active",
        priority: "High",
        progress: 50,
        entityType: "sales_order",
        entityId: row.id,
      });
    }
  } catch {
    /* ignore */
  }

  return items.slice(0, 5);
}

async function machinesForUser(userId: number) {
  const rows = await AppDataSource.getRepository(UserMachine).find({
    where: { user: { id: userId } },
    relations: ["machine"],
    order: { id: "ASC" },
  });
  return rows
    .map((row) => row.machine)
    .filter((m): m is NonNullable<typeof m> => !!m)
    .map((m) => ({
      id: m.id,
      name: m.name,
      code: m.code ?? null,
      machineType: m.machineType ?? null,
    }));
}

/** Batch lookup for employee directory lists. */
export async function machinesByUserIds(userIds: number[]) {
  const map = new Map<number, { id: number; name: string; code?: string | null; machineType?: string | null }[]>();
  if (userIds.length === 0) return map;
  const rows = await AppDataSource.getRepository(UserMachine).find({
    where: { user: { id: In(userIds) } },
    relations: ["user", "machine"],
  });
  for (const row of rows) {
    const uid = row.user?.id;
    const machine = row.machine;
    if (!uid || !machine) continue;
    const list = map.get(uid) || [];
    list.push({
      id: machine.id,
      name: machine.name,
      code: machine.code ?? null,
      machineType: machine.machineType ?? null,
    });
    map.set(uid, list);
  }
  return map;
}

/** Walk `managerId` links upward (immediate line manager first). */
async function resolveManagementChain(user: User) {
  const repo = AppDataSource.getRepository(User);
  const chain: { id: number; name: string; jobTitle: string }[] = [];
  const seen = new Set<number>([user.id]);
  let nextId = user.managerId ? Number(user.managerId) : null;
  let guard = 0;
  while (nextId && !seen.has(nextId) && guard < 20) {
    seen.add(nextId);
    const mgr = await repo.findOne({ where: { id: nextId } });
    if (!mgr) break;
    chain.push({
      id: mgr.id,
      name: mgr.fullName,
      jobTitle: mgr.designation || mgr.role || "",
    });
    nextId = mgr.managerId ? Number(mgr.managerId) : null;
    guard += 1;
  }
  return chain;
}

export async function getEmployeeDetail(req: Request, res: Response) {
  try {
    const userId = Number(req.params.id);
    if (!mustAllowEmployeeAccess(req, userId)) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }

    const repo = AppDataSource.getRepository(User);
    const user = await repo.findOne({ where: { id: userId } });
    if (!user) return res.status(404).json({ ok: false, message: "Employee not found" });

    const assignedMachines = await machinesForUser(userId);

    const roleHistoryRows = await AppDataSource.getRepository(UserRoleHistory).find({
      where: { userId },
      order: { changedAt: "DESC" },
    });
    const changedByIds = Array.from(new Set(
      roleHistoryRows
        .map((entry) => entry.changedByUserId)
        .filter((id): id is number => !!id)
    ));
    const changedByMap = new Map<number, string>();
    if (changedByIds.length > 0) {
      const actorRows = await AppDataSource.getRepository(User).find({
        where: { id: In(changedByIds) },
        select: ["id", "fullName"],
      });
      for (const actor of actorRows) {
        changedByMap.set(actor.id, actor.fullName);
      }
    }
    const roleHistory = roleHistoryRows.map((entry) => ({
      id: entry.id,
      oldRole: entry.oldRole,
      newRole: entry.newRole,
      changedByUserId: entry.changedByUserId ?? null,
      changedByName: entry.changedByUserId ? changedByMap.get(entry.changedByUserId) ?? null : null,
      changedAt: entry.changedAt
        ? formatInTimeZone(new Date(entry.changedAt), UK_TZ, "d MMM yyyy 'at' h:mm a")
        : null,
    }));

    const editHistoryRows = await AppDataSource.getRepository(RecordEditHistory).find({
      where: [
        { recordType: "employee_profile", recordId: userId },
        { recordType: "user", recordId: userId },
      ],
      order: { updatedAt: "DESC" },
      take: 20,
    });

    const editHistory = editHistoryRows.map((entry) => ({
      id: entry.id,
      action: entry.action,
      updatedBy: entry.updatedBy || "System",
      updatedByUserId: entry.updatedByUserId ?? null,
      summary: entry.summary,
      updatedAt: entry.updatedAt
        ? formatInTimeZone(new Date(entry.updatedAt), UK_TZ, "d MMM yyyy 'at' h:mm:ss a")
        : "Unknown time",
    }));

    const sessionLog = await AppDataSource.getRepository(UserSessionLog).findOne({
      where: { userId },
      order: { loginAt: "DESC" },
    });

    const activeSession = await AppDataSource.getRepository(ClockSession).findOne({
      where: { userId, clockOutAt: IsNull() },
      order: { clockInAt: "DESC" },
    });

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todaySession = activeSession || (await AppDataSource.getRepository(ClockSession).findOne({
      where: { userId, clockInAt: Between(todayStart, new Date()) },
      order: { clockInAt: "DESC" },
    }));

    const managementChain = await resolveManagementChain(user);
    const lineManager = managementChain[0] || null;
    const resolvedManagerName = lineManager?.name || user.managerName || "";

    const reportCount = await repo.count({ where: { managerId: user.id as any } });
    const jobTitle = user.designation || "";
    let teamLabel = "";
    if (lineManager) {
      teamLabel = `${lineManager.name}'s team`;
    } else if (reportCount > 0) {
      teamLabel = `${user.fullName}'s team`;
    }

    const derivedShiftLabel = user.shiftLabel || "Standard Shift (08:00 - 17:00)";
    const currentShiftText = activeSession
      ? `${derivedShiftLabel} · Clocked in`
      : todaySession
        ? `${derivedShiftLabel} · Clocked out`
        : derivedShiftLabel;

    const pendingChangeReq = await AppDataSource.getRepository(UserProfileChangeRequest).findOne({
      where: { userId, status: "pending" },
      order: { createdAt: "DESC" },
    });

    const pendingProfileChangeRequest = pendingChangeReq
      ? {
        id: pendingChangeReq.id,
        proposedChanges: JSON.parse(pendingChangeReq.proposedChanges || "{}"),
        createdAt: pendingChangeReq.createdAt
          ? formatInTimeZone(new Date(pendingChangeReq.createdAt), UK_TZ, "d MMM yyyy 'at' h:mm a")
          : "Recently",
        rawCreatedAt: pendingChangeReq.createdAt,
      }
      : null;

    const viewerId = (req as any).userId as number;
    const viewerRole = String((req as any).userRole || "").toLowerCase();
    const canSeeLocation = viewerId === userId || viewerRole === "director";

    const detail = {
      id: String(user.id),
      employeeCode: `EMP-${String(user.id).padStart(4, "0")}`,
      name: user.fullName,
      status: user.approvalStatus === "blocked" ? "inactive" : "active",
      jobTitle,
      department: jobTitle || user.department || "",
      team: teamLabel,
      teamRole: lineManager ? "member" : reportCount > 0 ? "lead" : "none",
      directReportCount: reportCount,
      managerId: lineManager ? String(lineManager.id) : user.managerId ? String(user.managerId) : "",
      managerName: resolvedManagerName,
      managementChain,
      joinedDate: user.createdAt ? formatInTimeZone(new Date(user.createdAt), UK_TZ, "d MMM yyyy") : "",
      location: canSeeLocation ? user.location || "" : "",
      shiftLabel: derivedShiftLabel,
      breakMinutes: Number(user.breakMinutes ?? 0) || 0,
      avatarUrl: (() => {
        let url = user.profileImage || undefined;
        if (url && typeof url === "string" && url.startsWith("/") && user.updatedAt) {
          const v = new Date(user.updatedAt).getTime();
          if (Number.isFinite(v)) {
            url = `${url}${url.includes("?") ? "&" : "?"}v=${v}`;
          }
        }
        return url;
      })(),
      avatarPresetId: user.avatarPresetId || undefined,
      role: user.role,
      alsoMachinistApproved: !!user.alsoMachinistApprovedAt,
      roleHistory,
      editHistory,
      assignedMachines,
      pendingProfileChangeRequest,
      lastLogin: sessionLog
        ? formatInTimeZone(new Date(sessionLog.loginAt), UK_TZ, "d MMM yyyy 'at' h:mm a")
        : null,
      liveStatus: {
        currentShift: currentShiftText,
        currentMachine: assignedMachines[0]?.name || "—",
        currentJob: "—",
        attendanceToday: activeSession
          ? `Clocked in at ${formatInTimeZone(new Date(activeSession.clockInAt), UK_TZ, "h:mm a")}`
          : todaySession
            ? `Clocked out at ${formatInTimeZone(new Date(todaySession.clockOutAt || new Date()), UK_TZ, "h:mm a")}`
            : "Not clocked in today",
      },
    };

    res.json({ ok: true, detail });
  } catch (err) {
    console.error("Employee detail error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}

export async function getEmployeeAnalytics(req: Request, res: Response) {
  try {
    const userId = Number(req.params.id);
    if (!mustAllowEmployeeAccess(req, userId)) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }

    const repo = AppDataSource.getRepository(ClockSession);
    const now = new Date();
    // Use UK timezone for date calculations - first day of current month
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfMonthStr = formatInTimeZone(firstDayOfMonth, UK_TZ, "yyyy-MM-dd");
    const startOfMonth = new Date(startOfMonthStr + "T00:00:00Z");

    // Helper: Count business days (Mon-Fri) elapsed in current month up to today
    const getBusinessDaysElapsed = (d: Date): number => {
      const year = d.getFullYear();
      const month = d.getMonth();
      const currentDay = d.getDate();
      let count = 0;
      for (let day = 1; day <= currentDay; day++) {
        const dayOfWeek = new Date(year, month, day).getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) count++;
      }
      return Math.max(1, count);
    };

    // 1. Clock Hours & Overtime for Current Month
    const allUserClockSessions = await repo.find({
      where: { userId },
      order: { clockInAt: "DESC" },
    });

    const sessions = allUserClockSessions.filter((s) => {
      const dayStr = formatInTimeZone(new Date(s.clockInAt), UK_TZ, "yyyy-MM-dd");
      return dayStr >= startOfMonthStr;
    });

    // Process clock sessions with full actual duration — no daily capacity restriction
    const sessionsByDay = new Map<string, number>();
    let minutes = 0;

    for (const s of sessions) {
      const inAt = new Date(s.clockInAt);
      if (Number.isNaN(inAt.getTime())) continue;
      const dayStr = formatInTimeZone(inAt, UK_TZ, "yyyy-MM-dd");

      let end: Date;
      if (s.clockOutAt) {
        end = new Date(s.clockOutAt);
        if (Number.isNaN(end.getTime())) continue;
      } else {
        end = now;
      }

      if (end <= inAt) continue;
      const sMins = Math.max(0, Math.floor((end.getTime() - inAt.getTime()) / 60000));
      minutes += sMins;
      sessionsByDay.set(dayStr, (sessionsByDay.get(dayStr) || 0) + sMins / 60);
    }

    const totalHours = minutes / 60;
    const uniqueDays = sessionsByDay.size;

    // Average daily hours: total hours divided by elapsed business days in the current month
    const elapsedBusinessDays = getBusinessDaysElapsed(now);
    const averageDaily = totalHours / elapsedBusinessDays;

    // 2. Approved holiday / personal leave — this month + full calendar year
    const absenceRepo = AppDataSource.getRepository(MachinistAbsence);
    const absences = await absenceRepo.find({
      where: { machinistId: userId, approvalStatus: "approved" },
    });
    const asYmd = (value: string | Date | null | undefined): string | null => {
      if (value == null) return null;
      if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null;
        const y = value.getUTCFullYear();
        const m = String(value.getUTCMonth() + 1).padStart(2, "0");
        const day = String(value.getUTCDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
      }
      const m = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})/);
      return m ? m[1] : null;
    };
    const daysInclusive = (start: string, end: string) => {
      const a = new Date(start + "T00:00:00Z");
      const b = new Date(end + "T00:00:00Z");
      if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
      return Math.floor(Math.max(0, b.getTime() - a.getTime()) / 86400000) + 1;
    };
    const overlapDays = (start: string, end: string, rangeStart: string, rangeEnd: string) => {
      const s = start > rangeStart ? start : rangeStart;
      const e = end < rangeEnd ? end : rangeEnd;
      if (s > e) return 0;
      return daysInclusive(s, e);
    };

    const year = now.getFullYear();
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    const monthStart = startOfMonthStr;  // Already formatted in UK timezone
    const monthEnd = formatInTimeZone(now, UK_TZ, "yyyy-MM-dd");

    let leavesTaken = 0;
    let holidayTakenThisYear = 0;
    for (const abs of absences) {
      if (abs.absenceType !== "holiday" && abs.absenceType !== "personal") continue;
      const start = asYmd(abs.startDate);
      const end = asYmd(abs.endDate);
      if (!start || !end) continue;
      leavesTaken += overlapDays(start, end, monthStart, monthEnd);
      holidayTakenThisYear += overlapDays(start, end, yearStart, yearEnd);
    }

    // Fetch authoritative summary from AttendanceService for month to ensure 100% sync
    let workedHoursFromService: number | null = null;
    let holidayRemainingFromService: number | null = null;
    let holidayEntitlementFromService: number | null = null;
    let holidayTakenFromService: number | null = null;

    try {
      const summary = await AttendanceService.getOverview({ period: "month" });
      const empRow = (summary.employees || []).find((e) => Number(e.id) === Number(userId));
      if (empRow) {
        workedHoursFromService = Number(empRow.workedHours || 0);
        holidayRemainingFromService = Number(empRow.holidaysRemaining ?? 0);
        holidayEntitlementFromService = Number(empRow.holidayEntitlement ?? 33);
        holidayTakenFromService = Number(empRow.holidaysTaken ?? 0);
      }
    } catch (attErr) {
      console.error("[EmployeeAnalytics] Error from AttendanceService:", attErr);
    }

    const employeeUser = await AppDataSource.getRepository(User).findOne({ where: { id: userId } });
    const holidayEntitlement = holidayEntitlementFromService != null ? holidayEntitlementFromService : (Number(employeeUser?.holidayEntitlement ?? 33) || 33);
    const holidayRemaining = holidayRemainingFromService != null ? holidayRemainingFromService : Math.max(0, holidayEntitlement - holidayTakenThisYear);
    const holidayTakenThisYearFinal = holidayTakenFromService != null ? holidayTakenFromService : holidayTakenThisYear;

    // 3. Attendance, Quality, & Jobs completed percent
    const elapsedDays = getBusinessDaysElapsed(now);
    const attendancePercent = elapsedDays > 0 ? Math.min(100, Math.round((uniqueDays / elapsedDays) * 100)) : 0;

    const qualityRepo = AppDataSource.getRepository(QualityInspection);
    const passedCount = await qualityRepo.count({ where: { inspectedByUserId: userId, status: "Passed" } });
    const totalInspections = await qualityRepo.count({ where: { inspectedByUserId: userId } });
    const qualityScorePercent = totalInspections > 0 ? Math.round((passedCount / totalInspections) * 100) : 0;

    // Jobs completed: query real JobScheduleAssignment records assigned to this user (current month first, fallback to all-time)
    const jobAssignRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const allUserJobAssignments = await jobAssignRepo.find({ where: { responsibleUserId: userId } });
    const currentMonthJobs = allUserJobAssignments.filter(a => new Date(a.updatedAt || a.createdAt) >= startOfMonth);

    const targetJobs = currentMonthJobs.length > 0 ? currentMonthJobs : allUserJobAssignments;
    const totalJobAssignments = targetJobs.length;
    const completedJobAssignments = targetJobs.filter(a => a.schedulingStatus === "completed").length;

    let jobsCompletedPercent = 0;
    if (totalJobAssignments > 0) {
      jobsCompletedPercent = Math.round((completedJobAssignments / totalJobAssignments) * 100);
    } else if (totalInspections > 0) {
      jobsCompletedPercent = Math.round((passedCount / totalInspections) * 100);
    }

    // 4. Time Distribution (Working, Break, Idle) from UserDailyUsage relative to Clock duration
    const usageRepo = AppDataSource.getRepository(UserDailyUsage);
    const nowStr = formatInTimeZone(now, UK_TZ, "yyyy-MM-dd");
    const usages = await usageRepo.find({
      where: { userId, usageDate: Between(startOfMonthStr, nowStr) }
    });
    const totalActiveMinutes = usages.reduce((sum, u) => sum + u.totalActiveMinutes, 0);

    let workingPercent = 0;
    let breakPercent = 0;
    let idlePercent = 0;

    if (minutes > 0) {
      const active = Math.min(minutes, totalActiveMinutes);
      const maxBreak = Math.floor(minutes * 0.1); // ~10% standard break assumption
      const remaining = minutes - active;
      const actualBreak = Math.min(maxBreak, remaining);

      workingPercent = Math.round((active / minutes) * 100);
      breakPercent = Math.round((actualBreak / minutes) * 100);
      idlePercent = Math.max(0, 100 - workingPercent - breakPercent);
    }

    // 5. Inspection Trends (grouped by month in JS for MySQL 8 ONLY_FULL_GROUP_BY compliance)
    const monthNamesShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const allQualityInspections = await qualityRepo.find({ where: { inspectedByUserId: userId } });
    const monthsMap = new Map<number, { month: string; passed: number; failed: number; pending: number }>();

    for (const qi of allQualityInspections) {
      if (!qi.createdAt) continue;
      const d = typeof qi.createdAt === "string" ? new Date(String(qi.createdAt).replace(" ", "T")) : new Date(qi.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const mIdx = d.getMonth();
      const existing = monthsMap.get(mIdx) || { month: monthNamesShort[mIdx], passed: 0, failed: 0, pending: 0 };
      if (qi.status === "Passed") existing.passed++;
      else if (qi.status === "Failed") existing.failed++;
      else existing.pending++;
      monthsMap.set(mIdx, existing);
    }

    const inspectionTrend = Array.from(monthsMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([, val]) => val);

    // 6. Productivity by Month (Active ratio over last 6 months)
    const sixMonthsAgoDate = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const sixMonthsAgoStr = formatInTimeZone(sixMonthsAgoDate, UK_TZ, "yyyy-MM-dd");
    const sixMonthsAgo = new Date(sixMonthsAgoStr + "T00:00:00Z");

    const clockSessionsSixMonths = allUserClockSessions.filter((s) => {
      if (!s.clockOutAt) return false;
      const dayStr = formatInTimeZone(new Date(s.clockInAt), UK_TZ, "yyyy-MM-dd");
      return dayStr >= sixMonthsAgoStr;
    });

    const dailyUsagesSixMonths = await usageRepo
      .createQueryBuilder("u")
      .where("u.userId = :userId", { userId })
      .andWhere("u.usageDate >= :start", { start: sixMonthsAgoStr })
      .getMany();

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const productivityByMonth: { month: string; value: number }[] = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mName = months[d.getMonth()];
      const mIndex = d.getMonth();
      const y = d.getFullYear();

      const mSessions = clockSessionsSixMonths.filter(s => {
        const date = new Date(s.clockInAt);
        return date.getMonth() === mIndex && date.getFullYear() === y;
      });

      const mUsages = dailyUsagesSixMonths.filter(u => {
        const date = new Date(u.usageDate);
        return date.getMonth() === mIndex && date.getFullYear() === y;
      });

      const mClocked = mSessions.reduce((sum, s) => {
        if (!s.clockOutAt) return sum;
        return sum + Math.max(0, Math.floor((new Date(s.clockOutAt).getTime() - new Date(s.clockInAt).getTime()) / 60000));
      }, 0);

      const mActive = mUsages.reduce((sum, u) => sum + u.totalActiveMinutes, 0);

      const val = mClocked > 0 ? Math.round((Math.min(mClocked, mActive) / mClocked) * 100) : 0;
      productivityByMonth.push({ month: mName, value: val });
    }

    // 7. Quality Trend By Day
    const monthInspections = await qualityRepo
      .createQueryBuilder("qi")
      .where("qi.inspectedByUserId = :userId", { userId })
      .andWhere("qi.createdAt >= :start", { start: startOfMonth })
      .getMany();

    const qualityTrendByDay: { day: number; value: number }[] = [];
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

    for (let day = 1; day <= daysInMonth; day++) {
      const dayInspections = monthInspections.filter(qi => {
        const date = new Date(qi.createdAt);
        return date.getDate() === day;
      });

      if (dayInspections.length > 0) {
        const passed = dayInspections.filter(qi => qi.status === "Passed").length;
        qualityTrendByDay.push({ day, value: Math.round((passed / dayInspections.length) * 100) });
      }
    }

    // Real dynamic productivity metric (avoid Infinity when minutes is 0)
    let productivityPercent = 0;
    if (uniqueDays > 0 && minutes > 0) {
      productivityPercent = Math.min(100, Math.round((totalActiveMinutes / minutes) * 100) || 0);
    } else if (totalJobAssignments > 0) {
      productivityPercent = Math.round((completedJobAssignments / totalJobAssignments) * 100);
    }

    const finalTotalHours = workedHoursFromService != null ? workedHoursFromService : totalHours;
    const displayTotalHours = Math.max(0, Number(finalTotalHours.toFixed(2)));
    const displayAvgHours = elapsedBusinessDays > 0 ? Math.max(0, Number((finalTotalHours / elapsedBusinessDays).toFixed(2))) : 0;

    const weeklyContracted = Number(employeeUser?.weeklyContractedHours ?? 38) || 38;
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const contractedForMonth = AttendanceService.contractedForPeriod(weeklyContracted, "month", firstDayOfMonth, lastDayOfMonth);
    const finalOvertimeHours = Math.max(0, Number((displayTotalHours - contractedForMonth).toFixed(1)));

    const analytics = {
      kpis: {
        totalWorkingHoursThisMonth: displayTotalHours,
        overtimeHoursThisMonth: finalOvertimeHours,
        averageDailyHours: displayAvgHours,
        leavesTakenThisMonth: leavesTaken,
        holidayRemaining,
        holidayEntitlement,
        holidayTakenThisYear: holidayTakenThisYearFinal,
      },
      attendancePercent,
      productivityPercent: Number.isFinite(productivityPercent) ? productivityPercent : 0,
      qualityScorePercent,
      jobsCompletedPercent,
      timeDistribution: {
        workingPercent,
        breakPercent,
        idlePercent,
        totalHours: Number(totalHours.toFixed(1))
      },
      inspectionTrend,
      productivityByMonth,
      qualityTrendByDay,
    };

    res.json({ ok: true, analytics });
  } catch (err) {
    console.error("Employee analytics error:", err);
    // Still return usable KPI zeros so the profile UI is not blank dashes
    try {
      const userId = Number(req.params.id);
      const employeeUser = await AppDataSource.getRepository(User).findOne({ where: { id: userId } });
      const holidayEntitlement = Number(employeeUser?.holidayEntitlement ?? 33) || 33;
      return res.json({
        ok: true,
        analytics: {
          kpis: {
            totalWorkingHoursThisMonth: 0,
            overtimeHoursThisMonth: 0,
            averageDailyHours: 0,
            leavesTakenThisMonth: 0,
            holidayRemaining: holidayEntitlement,
            holidayEntitlement,
            holidayTakenThisYear: 0,
          },
          attendancePercent: 0,
          productivityPercent: 0,
          qualityScorePercent: 0,
          jobsCompletedPercent: 0,
          timeDistribution: { workingPercent: 0, breakPercent: 0, idlePercent: 0, totalHours: 0 },
          inspectionTrend: [],
          productivityByMonth: [],
          qualityTrendByDay: [],
          _degraded: true,
        },
      });
    } catch {
      res.status(500).json({ ok: false, message: "Server error" });
    }
  }
}

export async function exportClockHistoryCsv(req: Request, res: Response) {
  try {
    const rawId = req.params.id;
    const userId = rawId === "me" ? Number((req as any).userId) : Number(rawId);
    if (!userId || isNaN(userId)) {
      return res.status(400).json({ ok: false, message: "Invalid user ID" });
    }
    if (!mustAllowEmployeeAccess(req, userId)) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }

    const ymdRe = /^\d{4}-\d{2}-\d{2}$/;
    const fromRaw = typeof req.query.from === "string" ? req.query.from.trim() : "";
    const toRaw = typeof req.query.to === "string" ? req.query.to.trim() : "";
    if ((fromRaw && !ymdRe.test(fromRaw)) || (toRaw && !ymdRe.test(toRaw))) {
      return res.status(400).json({ ok: false, message: "from/to must be YYYY-MM-DD" });
    }
    let fromYmd = fromRaw;
    let toYmd = toRaw;
    if (fromYmd && toYmd && fromYmd > toYmd) {
      const tmp = fromYmd;
      fromYmd = toYmd;
      toYmd = tmp;
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ ok: false, message: "User not found" });
    }

    const repo = AppDataSource.getRepository(ClockSession);
    const qb = repo
      .createQueryBuilder("s")
      .where("s.userId = :userId", { userId });
    if (fromYmd) {
      qb.andWhere("s.clockInAt >= :fromUtc", {
        fromUtc: fromZonedTime(`${fromYmd}T00:00:00`, UK_TZ),
      });
    }
    if (toYmd) {
      qb.andWhere("s.clockInAt <= :toUtc", {
        toUtc: fromZonedTime(`${toYmd}T23:59:59.999`, UK_TZ),
      });
    }
    const sessions = await qb.orderBy("s.clockInAt", "DESC").getMany();

    const headers = [
      "Employee Code",
      "Employee Name",
      "Date",
      "Clock In",
      "Clock Out",
      "Duration (Minutes)",
      "Duration (Formatted)",
      "Break Deducted (Minutes)",
      "Entry Type",
      "Clock In Location",
      "Clock Out Location",
    ];
    const lines = [headers.map((h) => `"${h}"`).join(",")];

    const empCode = `EMP-${String(user.id).padStart(4, "0")}`;

    for (const s of sessions) {
      const date = formatInTimeZone(new Date(s.clockInAt), UK_TZ, "yyyy-MM-dd");
      const clockIn = formatInTimeZone(new Date(s.clockInAt), UK_TZ, "HH:mm:ss");
      const clockOut = s.clockOutAt
        ? formatInTimeZone(new Date(s.clockOutAt), UK_TZ, "HH:mm:ss")
        : "Active";

      let durationMinutes = "";
      let durationFormatted = "";
      if (s.clockOutAt) {
        const rawMins = Math.max(
          0,
          Math.floor((new Date(s.clockOutAt).getTime() - new Date(s.clockInAt).getTime()) / 60000)
        );
        durationMinutes = rawMins.toString();
        const hrs = Math.floor(rawMins / 60);
        const mins = rawMins % 60;
        durationFormatted = `${hrs}h ${mins}m`;
      }

      const breakMins = s.breakMinutesApplied != null ? String(s.breakMinutesApplied) : "0";
      const entryType = s.entryType === "machine_check" ? "Machine Check" : "Attendance";
      const inLocation = s.clockInLocation || "";
      const outLocation = s.clockOutLocation || "";

      lines.push(
        [
          empCode,
          user.fullName || "",
          date,
          clockIn,
          clockOut,
          durationMinutes,
          durationFormatted,
          breakMins,
          entryType,
          inLocation,
          outLocation,
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",")
      );
    }

    const csv = lines.join("\n");
    const safeName = (user.fullName || empCode).replace(/[^a-zA-Z0-9_-]/g, "_");
    const dateStr = formatInTimeZone(new Date(), UK_TZ, "yyyy-MM-dd");
    const rangePart =
      fromYmd || toYmd
        ? `-${fromYmd || "start"}_to_${toYmd || "end"}`
        : `-${dateStr}`;
    const filename = `clock-history-${safeName}${rangePart}.csv`;

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
    );
    return res.send("\uFEFF" + csv);
  } catch (err: any) {
    console.error("[EmployeeDetail] export CSV error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to export CSV" });
  }
}

function absenceDateYmd(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  const m = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function isWeekendYmd(ymd: string): boolean {
  const [y, mo, d] = ymd.split("-").map(Number);
  const dt = new Date(y, mo - 1, d, 12, 0, 0, 0);
  const dow = dt.getDay();
  return dow === 0 || dow === 6;
}

function datesInMonth(month: string): string[] {
  const m = month.match(/^(\d{4})-(\d{2})$/);
  if (!m) return [];
  const year = Number(m[1]);
  const monthIndex = Number(m[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return [];
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const out: string[] = [];
  for (let day = 1; day <= lastDay; day++) {
    out.push(`${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }
  return out;
}

function expandAbsenceToYmdSet(
  absences: MachinistAbsence[],
  monthDays: string[]
): Set<string> {
  const set = new Set<string>();
  const monthStart = monthDays[0];
  const monthEnd = monthDays[monthDays.length - 1];
  if (!monthStart || !monthEnd) return set;

  for (const abs of absences) {
    if (abs.approvalStatus !== "approved") continue;
    const start = absenceDateYmd(abs.startDate);
    const end = absenceDateYmd(abs.endDate);
    if (!start || !end) continue;
    const rangeStart = start > monthStart ? start : monthStart;
    const rangeEnd = end < monthEnd ? end : monthEnd;
    if (rangeStart > rangeEnd) continue;

    let cur = rangeStart;
    while (cur <= rangeEnd) {
      if (monthDays.includes(cur)) set.add(cur);
      const [y, mo, d] = cur.split("-").map(Number);
      const next = new Date(y, mo - 1, d + 1, 12, 0, 0, 0);
      cur = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
    }
  }
  return set;
}

/** Personal calendar: present / leave / absent per weekday (weekends excluded from absent). */
export async function getEmployeeAttendanceCalendar(req: Request, res: Response) {
  try {
    const userId = Number(req.params.id);
    if (!mustAllowEmployeeAccess(req, userId)) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }

    const month = String(req.query.month || "").trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ ok: false, message: "month query must be YYYY-MM" });
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    if (!user) return res.status(404).json({ ok: false, message: "Employee not found" });

    const monthDays = datesInMonth(month);
    if (monthDays.length === 0) {
      return res.status(400).json({ ok: false, message: "Invalid month" });
    }

    const monthStart = monthDays[0];
    const monthEnd = monthDays[monthDays.length - 1];
    const todayYmd = formatInTimeZone(new Date(), UK_TZ, "yyyy-MM-dd");

    const sessionRepo = AppDataSource.getRepository(ClockSession);
    const rangeStart = new Date(`${monthStart}T00:00:00`);
    const rangeEnd = new Date(`${monthEnd}T23:59:59.999`);
    const sessions = await sessionRepo
      .createQueryBuilder("s")
      .where("s.userId = :userId", { userId })
      .andWhere("s.clockInAt >= :rangeStart", { rangeStart })
      .andWhere("s.clockInAt <= :rangeEnd", { rangeEnd })
      .getMany();

    const presentDates = new Set<string>();
    for (const s of sessions) {
      if (String((s as any).entryType || "attendance") === "machine_check") continue;
      const dayStr = formatInTimeZone(new Date(s.clockInAt), UK_TZ, "yyyy-MM-dd");
      if (monthDays.includes(dayStr)) presentDates.add(dayStr);
    }

    const absenceRepo = AppDataSource.getRepository(MachinistAbsence);
    const absences = await absenceRepo.find({
      where: { machinistId: userId, approvalStatus: "approved" },
    });
    const leaveDates = expandAbsenceToYmdSet(absences, monthDays);

    const days: Record<string, "present" | "leave" | "absent" | "weekend" | "none"> = {};
    let presentCount = 0;
    let leaveCount = 0;
    let absentCount = 0;

    for (const ymd of monthDays) {
      if (isWeekendYmd(ymd)) {
        days[ymd] = "weekend";
        continue;
      }

      const isPast = ymd < todayYmd;
      const isToday = ymd === todayYmd;

      if (leaveDates.has(ymd)) {
        days[ymd] = "leave";
        if (isPast || isToday) leaveCount += 1;
        continue;
      }

      if (presentDates.has(ymd)) {
        days[ymd] = "present";
        if (isPast || isToday) presentCount += 1;
        continue;
      }

      if (isPast) {
        days[ymd] = "absent";
        absentCount += 1;
      } else {
        days[ymd] = "none";
      }
    }

    return res.json({
      ok: true,
      calendar: {
        month,
        presentCount,
        leaveCount,
        absentCount,
        days,
      },
    });
  } catch (err: any) {
    console.error("[EmployeeDetail] attendance-calendar error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Server error" });
  }
}

export async function getEmployeeActivityFeed(req: Request, res: Response) {
  try {
    const userId = Number(req.params.id);
    if (!mustAllowEmployeeAccess(req, userId)) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    if (!user) return res.status(404).json({ ok: false, message: "Employee not found" });

    const repo = AppDataSource.getRepository(ClockSession);
    const sessions = await repo
      .createQueryBuilder("s")
      .where("s.userId = :userId", { userId })
      .orderBy("s.clockInAt", "DESC")
      .limit(5)
      .getMany();

    const clockRecords = sessions.map((s) => ({
      date: formatInTimeZone(new Date(s.clockInAt), UK_TZ, "d MMM yyyy"),
      clockIn: formatInTimeZone(new Date(s.clockInAt), UK_TZ, "HH:mm"),
      clockOut: s.clockOutAt ? formatInTimeZone(new Date(s.clockOutAt), UK_TZ, "HH:mm") : "—",
      status: "present" as const,
    }));

    // Query UserSessionLog for real login feed
    const sessionRepo = AppDataSource.getRepository(UserSessionLog);
    const logins = await sessionRepo.find({
      where: { userId },
      order: { loginAt: "DESC" },
      take: 5
    });

    const recentActivity: any[] = [];

    for (const log of logins) {
      recentActivity.push({
        id: `login-${log.id}`,
        label: "User Logged In",
        detail: `IP: ${log.ipAddress || "Unknown"}, Agent: ${log.userAgent ? log.userAgent.substring(0, 55) : "N/A"}`,
        timestamp: formatInTimeZone(new Date(log.loginAt), UK_TZ, "d MMM yyyy HH:mm"),
        rawDate: log.loginAt
      });
    }

    // Query RecordEditHistory for real document edits (SO, PO, RFQs, etc.)
    const edits = await AppDataSource.getRepository(RecordEditHistory).find({
      where: { updatedByUserId: userId },
      order: { updatedAt: "DESC" },
      take: 10
    });

    for (const edit of edits) {
      recentActivity.push({
        id: `edit-${edit.id}`,
        label: `${edit.action.toUpperCase()} ${edit.recordType}`,
        detail: `Record ID: ${edit.recordId}`,
        timestamp: formatInTimeZone(new Date(edit.updatedAt), UK_TZ, "d MMM yyyy HH:mm"),
        rawDate: edit.updatedAt
      });
    }

    recentActivity.sort((a, b) => {
      const bt = new Date(b.rawDate).getTime();
      const at = new Date(a.rawDate).getTime();
      return (Number.isFinite(bt) ? bt : 0) - (Number.isFinite(at) ? at : 0);
    });

    const activity = {
      recentActivity: recentActivity.slice(0, 5).map(({ rawDate: _raw, ...rest }) => rest),
      clockRecords,
      systemActivities: await buildSystemActivities(user),
      trainingSchedule: [],
    };

    res.json({ ok: true, activity });
  } catch (err) {
    console.error("Employee activity-feed error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}

export async function getEmployeeSideInfo(req: Request, res: Response) {
  try {
    const userId = Number(req.params.id);
    if (!mustAllowEmployeeAccess(req, userId)) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }

    const repo = AppDataSource.getRepository(User);
    const user = await repo.findOne({ where: { id: userId } });
    if (!user) return res.status(404).json({ ok: false, message: "Employee not found" });

    let parsedSkills: any[] = [];
    if (user.skills) {
      try {
        parsedSkills = JSON.parse(user.skills);
      } catch (e) {
        console.error("Failed to parse skills for user", user.id);
      }
    }

    const sideInfo = {
      managerNotes: user.managerNotes || "",
      contactEmergency: {
        personalPhone: user.phone || "",
        emergencyContactName: user.emergencyContactName || "",
        emergencyContactPhone: user.emergencyContactPhone || "",
        reportingManagerName: user.reportingManagerName || "",
        reportingManagerPhone: user.reportingManagerPhone || "",
      },
      skills: parsedSkills,
    };

    res.json({ ok: true, sideInfo });
  } catch (err) {
    console.error("Employee side-info error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}

export async function getEmployeeWorkflowTagsHandler(req: Request, res: Response) {
  try {
    const userId = Number(req.params.id);
    if (!mustAllowEmployeeAccess(req, userId)) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }
    const viewerId = (req as any).userId as number;
    const viewerRole = (req as any).userRole as string;
    const tags = await getEmployeeWorkflowTags(userId);

    const isAdmin = viewerRole === "admin" || viewerRole === "director";
    const assignableTagIds: number[] = [];
    if (viewerId !== userId) {
      for (const t of tags) {
        if (isAdmin || (await canAssignWithinTag(viewerId, userId, t.tagId))) {
          assignableTagIds.push(t.tagId);
        }
      }
    }

    res.json({
      ok: true,
      tags,
      canAssignToEmployee: assignableTagIds.length > 0,
      assignableTagIds,
    });
  } catch (err) {
    console.error("Employee workflow tags error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}

/** Lightweight hover payload: identity + open document/task preview. */
export async function getEmployeeHover(req: Request, res: Response) {
  try {
    const byId = req.params.id ? Number(req.params.id) : NaN;
    const byName = String((req.query.name as string) || "").trim();

    const userRepo = AppDataSource.getRepository(User);
    let user: User | null = null;
    if (!Number.isNaN(byId) && byId > 0) {
      user = await userRepo.findOne({ where: { id: byId } });
    } else if (byName) {
      user = await userRepo
        .createQueryBuilder("u")
        .where("LOWER(u.fullName) = LOWER(:name)", { name: byName })
        .getOne();
    }

    const name = user?.fullName || byName;
    if (!name) {
      return res.status(404).json({ ok: false, message: "Employee not found" });
    }

    const closedDoc = ["cancelled", "canceled", "rejected", "expired"];
    const tasks: { id: string; label: string; entityType: string }[] = [];

    try {
      const qRows = await AppDataSource.query(
        `SELECT id, quotation_number AS num, status
           FROM quotations
          WHERE sales_person = ?
            AND LOWER(COALESCE(status, '')) NOT IN (?, ?, ?, ?)
          ORDER BY id DESC
          LIMIT 8`,
        [name, ...closedDoc]
      );
      for (const row of qRows || []) {
        tasks.push({
          id: `q-${row.id}`,
          label: `Quotation ${row.num || `#${row.id}`}`,
          entityType: "quotation",
        });
      }
    } catch (err) {
      console.warn("[EmployeeHover] quotations lookup failed", err);
    }

    try {
      const soRows = await AppDataSource.query(
        `SELECT id, sales_order_number AS num, status
           FROM sales_orders
          WHERE sales_person = ?
            AND LOWER(COALESCE(status, '')) NOT IN (?, ?, ?, ?)
          ORDER BY id DESC
          LIMIT 8`,
        [name, ...closedDoc]
      );
      for (const row of soRows || []) {
        tasks.push({
          id: `so-${row.id}`,
          label: `Sales Order ${row.num || `#${row.id}`}`,
          entityType: "sales_order",
        });
      }
    } catch (err) {
      console.warn("[EmployeeHover] sales orders lookup failed", err);
    }

    if (user?.id) {
      try {
        const poRows = await AppDataSource.query(
          `SELECT id, po_number AS num, status
             FROM purchase_orders
            WHERE created_by_user_id = ?
              AND LOWER(COALESCE(status, '')) NOT IN (?, ?, ?, ?)
            ORDER BY id DESC
            LIMIT 8`,
          [user.id, ...closedDoc]
        );
        for (const row of poRows || []) {
          tasks.push({
            id: `po-${row.id}`,
            label: `Purchase Order ${row.num || `#${row.id}`}`,
            entityType: "purchase_order",
          });
        }
      } catch (err) {
        console.warn("[EmployeeHover] purchase orders lookup failed", err);
      }
    }

    const preview = tasks.slice(0, 3);
    res.json({
      ok: true,
      employee: {
        id: user?.id ?? null,
        name,
        jobTitle: user?.designation || null,
        department: user?.department || null,
        status: user?.approvalStatus === "blocked" ? "inactive" : "active",
        avatarUrl: (() => {
          let url = user?.profileImage || null;
          if (url && typeof url === "string" && url.startsWith("/") && user?.updatedAt) {
            const v = new Date(user.updatedAt).getTime();
            if (Number.isFinite(v)) {
              url = `${url}${url.includes("?") ? "&" : "?"}v=${v}`;
            }
          }
          return url;
        })(),
        avatarPresetId: user?.avatarPresetId || null,
        assignedTaskCount: tasks.length,
        assignedTasksPreview: preview,
      },
    });
  } catch (err) {
    console.error("Employee hover error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}
