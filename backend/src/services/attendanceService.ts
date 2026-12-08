import { In, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { ClockSession } from "../entity/ClockSession";
import { MachinistAbsence } from "../entity/MachinistAbsence";

export type AttendancePeriod = "day" | "week" | "month";

/** Local YYYY-MM-DD (not UTC) so ranges stay on calendar days. */
function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateStr(s: string | undefined | null): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s.trim())) return null;
  const [y, m, d] = s.trim().split("-").map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function startOfWeek(d: Date): Date {
  const x = startOfDay(d);
  const day = x.getDay(); // 0 Sun
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  x.setDate(x.getDate() + diff);
  return x;
}

function endOfWeek(d: Date): Date {
  const s = startOfWeek(d);
  return endOfDay(new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6));
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
}

function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
}

/** Mon–Fri inclusive in [from, to]. */
function countWeekdays(from: Date, to: Date): number {
  let count = 0;
  const cur = startOfDay(from);
  const end = startOfDay(to);
  while (cur <= end) {
    const dow = cur.getDay();
    if (dow >= 1 && dow <= 5) count += 1;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function asYmd(value: string | Date | null | undefined): string | null {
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

function daysInclusive(start: string, end: string): number {
  const a = new Date(start + "T00:00:00Z");
  const b = new Date(end + "T00:00:00Z");
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  const ms = Math.max(0, b.getTime() - a.getTime());
  return Math.floor(ms / 86400000) + 1;
}

function overlapDays(start: string, end: string, rangeStart: string, rangeEnd: string): number {
  const s = start > rangeStart ? start : rangeStart;
  const e = end < rangeEnd ? end : rangeEnd;
  if (s > e) return 0;
  return daysInclusive(s, e);
}

function parseSafeInstant(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const str = String(value).trim().replace(" ", "T");
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Worked minutes from Clock In / Out only — never lastSeen or screen time.
 * - Completed sessions: minutes overlapping [rangeStart, rangeEnd]
 * - Open (no clock-out): only if clock-in is inside the range; stale overnight
 *   open sessions must not bleed hours into the next day
 */
function sessionMinutes(session: ClockSession, rangeStart: Date, rangeEnd: Date): number {
  if (String((session as any).entryType || "attendance") === "machine_check") return 0;
  const inAt = parseSafeInstant(session.clockInAt);
  if (!inAt) return 0;

  let outAt: Date | null = null;
  if (session.clockOutAt) {
    outAt = parseSafeInstant(session.clockOutAt);
  } else {
    if (inAt < rangeStart || inAt > rangeEnd) return 0;
    const now = new Date();
    outAt = now > rangeEnd ? rangeEnd : now;
  }

  if (!outAt) return 0;
  const start = inAt < rangeStart ? rangeStart : inAt;
  const end = outAt > rangeEnd ? rangeEnd : outAt;
  if (end <= start) return 0;
  let mins = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
  const applied = Number((session as any).breakMinutesApplied ?? 0) || 0;
  if (session.clockOutAt && applied > 0) {
    mins = Math.max(0, mins - applied);
  }
  return mins;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export class AttendanceService {
  /**
   * Holiday entitlement year is always calendar year (Jan 1 → Dec 31)
   * of the selected anchor date — never a mid-year rolling window.
   */
  static resolveRange(period: AttendancePeriod, anchor = new Date()) {
    if (period === "day") {
      const from = startOfDay(anchor);
      const to = endOfDay(anchor);
      return { from, to, fromStr: toDateStr(from), toStr: toDateStr(to) };
    }
    if (period === "week") {
      const from = startOfWeek(anchor);
      const to = endOfWeek(anchor);
      return { from, to, fromStr: toDateStr(from), toStr: toDateStr(to) };
    }
    const from = startOfMonth(anchor);
    const to = endOfMonth(anchor);
    return { from, to, fromStr: toDateStr(from), toStr: toDateStr(to) };
  }

  /** Contracted hours for the period: week = full weekly; day = weekly/5; month = daily × Mon–Fri days. */
  static contractedForPeriod(weeklyHours: number, period: AttendancePeriod, from: Date, to: Date): number {
    const daily = weeklyHours / 5;
    if (period === "day") return round1(daily);
    if (period === "week") return round1(weeklyHours);
    return round1(daily * countWeekdays(from, to));
  }

  static async getOverview(opts: {
    period?: AttendancePeriod | string;
    /** Anchor date YYYY-MM-DD — pick any past/future day to browse history. */
    date?: string;
    search?: string;
    department?: string;
    role?: string;
  }) {
    const raw = String(opts.period || "month").toLowerCase();
    const period: AttendancePeriod =
      raw === "day" || raw === "week" || raw === "month" ? raw : "month";
    const anchor = parseDateStr(opts.date) || new Date();
    const { from, to, fromStr, toStr } = this.resolveRange(period, anchor);

    // Calendar year of the selected date (Jan 1 – Dec 31)
    const calendarYear = anchor.getFullYear();
    const yearStart = `${calendarYear}-01-01`;
    const yearEnd = `${calendarYear}-12-31`;

    const userRepo = AppDataSource.getRepository(User);
    let employees = await userRepo.find({
      where: { approvalStatus: In(["approved", "pending"] as any) },
      order: { fullName: "ASC" },
      select: [
        "id",
        "fullName",
        "email",
        "role",
        "department",
        "location",
        "designation",
        "profileImage",
        "avatarPresetId",
        "approvalStatus",
        "lastSeenAt",
        "weeklyContractedHours",
        "holidayEntitlement",
        "shiftLabel",
        "alsoMachinistApprovedAt",
      ] as any,
    });

    const search = (opts.search || "").trim().toLowerCase();
    if (search) {
      employees = employees.filter(
        (e) =>
          e.fullName?.toLowerCase().includes(search) ||
          e.email?.toLowerCase().includes(search) ||
          e.designation?.toLowerCase().includes(search) ||
          e.department?.toLowerCase().includes(search)
      );
    }
    if (opts.department) {
      employees = employees.filter(
        (e) => (e.department || "").toLowerCase() === opts.department!.toLowerCase()
      );
    }
    if (opts.role) {
      employees = employees.filter((e) => e.role === opts.role);
    }

    const ids = employees.map((e) => e.id);
    if (ids.length === 0) {
      return {
        period,
        date: toDateStr(anchor),
        from: fromStr,
        to: toStr,
        calendarYear,
        yearStart,
        yearEnd,
        employees: [],
        filters: { departments: [], roles: [] },
      };
    }

    const sessionRepo = AppDataSource.getRepository(ClockSession);
    // Completed sessions overlapping the period, OR open sessions that clocked in during the period.
    // Stale open sessions from earlier days are excluded (no screen-time bleed).
    const sessions = await sessionRepo
      .createQueryBuilder("s")
      .where("s.userId IN (:...ids)", { ids })
      .andWhere("s.clockInAt <= :to", { to })
      .andWhere(
        "(s.clockOutAt IS NOT NULL AND s.clockOutAt >= :from) OR (s.clockOutAt IS NULL AND s.clockInAt >= :from)",
        { from }
      )
      .getMany();

    const absenceRepo = AppDataSource.getRepository(MachinistAbsence);
    const absences = await absenceRepo.find({
      where: {
        machinistId: In(ids),
        approvalStatus: "approved",
        startDate: LessThanOrEqual(yearEnd),
        endDate: MoreThanOrEqual(yearStart),
      },
    });

    const minutesByUser = new Map<number, number>();
    for (const s of sessions) {
      const mins = sessionMinutes(s, from, to);
      if (mins <= 0) continue;
      minutesByUser.set(s.userId, (minutesByUser.get(s.userId) || 0) + mins);
    }

    const holidayDaysByUser = new Map<number, number>();
    const holidayDatesByUser = new Map<number, { startDate: string; endDate: string; type: string }[]>();
    for (const a of absences) {
      if (a.absenceType !== "holiday" && a.absenceType !== "personal") continue;
      const start = asYmd(a.startDate);
      const end = asYmd(a.endDate);
      if (!start || !end) continue;
      const days = overlapDays(start, end, yearStart, yearEnd);
      holidayDaysByUser.set(a.machinistId, (holidayDaysByUser.get(a.machinistId) || 0) + days);
      
      const dates = holidayDatesByUser.get(a.machinistId) || [];
      dates.push({ startDate: start, endDate: end, type: a.absenceType });
      holidayDatesByUser.set(a.machinistId, dates);
    }

    // "Clocked in" = open session that started today (ignore stale overnight open sessions)
    const todayStart = startOfDay(new Date());
    const openSessions = await sessionRepo
      .createQueryBuilder("s")
      .where("s.userId IN (:...ids)", { ids })
      .andWhere("s.clockOutAt IS NULL")
      .andWhere("s.clockInAt >= :todayStart", { todayStart })
      .getMany();
    const clockedIn = new Set(openSessions.map((s) => s.userId));

    const rows = employees.map((e) => {
      const weeklyHours = Number(e.weeklyContractedHours ?? 38) || 38;
      const dailyContracted = round1(weeklyHours / 5);
      const entitlement = Number(e.holidayEntitlement ?? 33) || 33;
      const workedMinutes = minutesByUser.get(e.id) || 0;
      const workedHours = round1(workedMinutes / 60);
      const contractedHours = this.contractedForPeriod(weeklyHours, period, from, to);
      const holidaysTaken = holidayDaysByUser.get(e.id) || 0;
      const holidaysRemaining = Math.max(0, entitlement - holidaysTaken);
      const pct =
        contractedHours > 0
          ? Math.min(100, Math.round((workedHours / contractedHours) * 100))
          : 0;
      const pendingHours = Math.max(0, round1(contractedHours - workedHours));

      let presence: "clocked_in" | "online" | "offline" = "offline";
      if (clockedIn.has(e.id)) presence = "clocked_in";
      else if (e.lastSeenAt) {
        const age = Date.now() - new Date(e.lastSeenAt).getTime();
        if (age < 15 * 60_000) presence = "online";
      }

      return {
        id: e.id,
        fullName: e.fullName,
        email: e.email,
        role: e.role,
        designation: e.designation || null,
        department: e.department || null,
        location: e.location || null,
        profileImage: e.profileImage || null,
        avatarPresetId: e.avatarPresetId || null,
        approvalStatus: e.approvalStatus,
        alsoMachinistApprovedAt: (e as any).alsoMachinistApprovedAt || null,
        presence,
        lastSeenAt: e.lastSeenAt || null,
        weeklyContractedHours: weeklyHours,
        dailyContractedHours: dailyContracted,
        contractedHours,
        workedHours,
        pendingHours,
        progressPercent: pct,
        holidayEntitlement: entitlement,
        holidaysTaken,
        holidaysRemaining,
        holidayYear: calendarYear,
        shiftLabel: e.shiftLabel || null,
        absencesTaken: holidayDatesByUser.get(e.id) || [],
      };
    });

    const rank = { clocked_in: 0, online: 1, offline: 2 } as const;
    rows.sort((a, b) => {
      const d = rank[a.presence] - rank[b.presence];
      if (d !== 0) return d;
      return a.fullName.localeCompare(b.fullName);
    });

    const allUsers = await userRepo.find({ select: ["department", "role"] as any });
    const departments = [
      ...new Set(allUsers.map((u) => u.department).filter(Boolean) as string[]),
    ].sort();
    const roles = [...new Set(allUsers.map((u) => u.role).filter(Boolean) as string[])].sort();

    return {
      period,
      date: toDateStr(anchor),
      from: fromStr,
      to: toStr,
      calendarYear,
      yearStart,
      yearEnd,
      employees: rows,
      filters: { departments, roles },
    };
  }

  /** Per-employee clock-in breakdown for the selected period. */
  static async getEmployeeDetail(opts: {
    userId: number;
    period?: AttendancePeriod | string;
    date?: string;
  }) {
    const userId = Number(opts.userId);
    if (!userId || Number.isNaN(userId)) {
      throw new Error("Invalid employee id");
    }

    const raw = String(opts.period || "month").toLowerCase();
    const period: AttendancePeriod =
      raw === "day" || raw === "week" || raw === "month" ? raw : "month";
    const anchor = parseDateStr(opts.date) || new Date();
    const { from, to, fromStr, toStr } = this.resolveRange(period, anchor);

    const userRepo = AppDataSource.getRepository(User);
    const employee = await userRepo.findOne({
      where: { id: userId },
      select: [
        "id",
        "fullName",
        "email",
        "role",
        "department",
        "profileImage",
        "avatarPresetId",
        "weeklyContractedHours",
        "shiftLabel",
      ] as any,
    });
    if (!employee) {
      throw new Error("Employee not found");
    }

    const weeklyHours = Number(employee.weeklyContractedHours ?? 38) || 38;
    const contractedHours = this.contractedForPeriod(weeklyHours, period, from, to);

    const sessionRepo = AppDataSource.getRepository(ClockSession);
    const sessions = await sessionRepo
      .createQueryBuilder("s")
      .where("s.userId = :userId", { userId })
      .andWhere("s.clockInAt <= :to", { to })
      .andWhere(
        "(s.clockOutAt IS NOT NULL AND s.clockOutAt >= :from) OR (s.clockOutAt IS NULL AND s.clockInAt >= :from)",
        { from }
      )
      .orderBy("s.clockInAt", "ASC")
      .getMany();

    let workedMinutes = 0;
    const clockIns = sessions.map((s) => {
      const mins = sessionMinutes(s, from, to);
      workedMinutes += mins;
      const inAt = s.clockInAt ? new Date(s.clockInAt) : null;
      const outAt = s.clockOutAt ? new Date(s.clockOutAt) : null;
      return {
        id: s.id,
        date: inAt ? toDateStr(inAt) : "",
        clockInAt: s.clockInAt,
        clockOutAt: s.clockOutAt,
        clockOutDisplay:
          String((s as any).entryType || "attendance") === "machine_check" ? "Machine Check" : s.clockOutAt,
        entryType: (s as any).entryType || "attendance",
        durationMinutes: mins,
        durationHours: round1(mins / 60),
        open: !outAt && String((s as any).entryType || "attendance") !== "machine_check",
        clockInLocation: s.clockInLocation || null,
        clockOutLocation: s.clockOutLocation || null,
      };
    });

    const workedHours = round1(workedMinutes / 60);
    const pendingHours = Math.max(0, round1(contractedHours - workedHours));
    const progressPercent =
      contractedHours > 0
        ? Math.min(100, Math.round((workedHours / contractedHours) * 100))
        : 0;

    return {
      period,
      date: toDateStr(anchor),
      from: fromStr,
      to: toStr,
      employee: {
        id: employee.id,
        fullName: employee.fullName,
        email: employee.email,
        role: employee.role,
        department: employee.department || null,
        profileImage: employee.profileImage || null,
        avatarPresetId: employee.avatarPresetId || null,
        weeklyContractedHours: weeklyHours,
        dailyContractedHours: round1(weeklyHours / 5),
        shiftLabel: employee.shiftLabel || null,
      },
      summary: {
        contractedHours,
        workedHours,
        pendingHours,
        progressPercent,
        sessionCount: clockIns.length,
        totalMinutes: workedMinutes,
      },
      sessions: clockIns,
    };
  }
}
