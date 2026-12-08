import { Request, Response } from "express";
import { IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { ClockSession } from "../entity/ClockSession";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";
import { addDays } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import * as fs from "fs";
import * as path from "path";
import { getUploadsRoot } from "../utils/uploadsPath";
import { TeamOpsService } from "../services/teamOpsService";
import { logRecordHistory, resolveActorName } from "../services/recordHistoryService";
import { sessionMinutesWithBreak } from "../utils/clockSessionMinutes";

const UK_TZ = "Europe/London";

async function notifyAndLogSessionChange(
  actorId: number, 
  targetUserId: number, 
  action: "added" | "edited" | "deleted", 
  dateStr: string
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const targetUser = await userRepo.findOne({ where: { id: targetUserId }, select: ["id", "fullName", "role"] });
    if (!targetUser) return;
    const targetName = targetUser.fullName || "an employee";
    const actorName = await resolveActorName(actorId, "Someone");
    
    // Log history
    await logRecordHistory({
      recordType: "employee",
      recordId: targetUserId,
      action,
      userId: actorId,
      summary: `Attendance session ${action} for ${dateStr} by ${actorName}`,
    });

    // Notifications
    const allUsers = await userRepo.find({ select: ["id", "role"] });
    const notificationRepo = AppDataSource.getRepository(Notification);
    const payloads = allUsers
      .filter((u) => (u.role || "").toLowerCase() !== "machinist" || u.id === targetUserId)
      .map((u) => notificationRepo.create({
        userId: u.id,
        message: `Attendance session ${action} for ${targetName} (${dateStr}) by ${actorName}`,
        type: "employee_session",
        icon: "🕒",
        meta: { targetUserId, action, dateStr },
      }));
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("Failed to notify and log session change:", err);
  }
}


/** Directors/admins: anyone. Line managers: direct reports only. */
async function canManageClockForUser(
  actorId: number,
  actorRole: string,
  targetUserId: number
): Promise<boolean> {
  if (!actorId || !targetUserId) return false;
  if (actorRole === "director" || actorRole === "admin") return true;
  const reportIds = await TeamOpsService.getHierarchyReportIds(actorId);
  return reportIds.includes(targetUserId);
}

function saveBase64Image(base64Data: string | undefined | null, prefix: string): string | null {
  if (!base64Data) return null;
  try {
    const matches = base64Data.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      return null;
    }
    const extMap: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    const ext = extMap[matches[1]] || "png";
    const buffer = Buffer.from(matches[2], "base64");
    const filename = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}.${ext}`;
    const uploadDir = path.join(getUploadsRoot(), "clock-sessions");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    const filepath = path.join(uploadDir, filename);
    fs.writeFileSync(filepath, buffer);
    return `/uploads/clock-sessions/${filename}`;
  } catch (err) {
    console.error("Failed to save image", err);
    return null;
  }
}

async function reverseGeocode(location: { lat?: number; lng?: number } | undefined | null): Promise<string | null> {
  if (!location || location.lat === undefined || location.lng === undefined) return null;
  const { lat, lng } = location;
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return `${lat}, ${lng}`;
  try {
    const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}`);
    const data = await res.json();
    if (data.status === "OK" && data.results && data.results.length > 0) {
      return data.results[0].formatted_address;
    }
    return `${lat}, ${lng}`;
  } catch (err) {
    console.error("Geocoding error:", err);
    return `${lat}, ${lng}`;
  }
}

function getUKDateStr(date: Date = new Date()): string {
  return formatInTimeZone(date, UK_TZ, "yyyy-MM-dd");
}

function getTargetUserId(req: Request): { userId: number | null; error?: string } {
  const userId = (req as any).userId as number;
  const rawBodyUserId = req.body ? (req.body as any).userId : undefined;
  if (rawBodyUserId !== undefined && rawBodyUserId !== null) {
    const parsedBodyUserId =
      typeof rawBodyUserId === "number"
        ? rawBodyUserId
        : typeof rawBodyUserId === "string"
          ? Number(rawBodyUserId.trim())
          : NaN;

    if (!Number.isInteger(parsedBodyUserId) || parsedBodyUserId <= 0) {
      return { userId: null, error: "Invalid userId" };
    }
    return { userId: parsedBodyUserId };
  }
  if (!userId) return { userId: null, error: "Not authenticated" };
  return { userId };
}

/** Duration in minutes for a completed session after break deduction (if any). */
function sessionMinutes(s: ClockSession): number {
  return sessionMinutesWithBreak(s);
}

async function findOpenSession(repo: ReturnType<typeof AppDataSource.getRepository<ClockSession>>, userId: number) {
  return repo.findOne({
    where: { userId, clockOutAt: IsNull(), entryType: "attendance" },
    order: { clockInAt: "DESC" },
  });
}

function isMachineCheckSession(s: Pick<ClockSession, "entryType">): boolean {
  return String(s.entryType || "attendance") === "machine_check";
}

/** Attendance sessions only. Machine checks are point-in-time and must not block edits. */
async function findOverlappingAttendanceSession(
  repo: ReturnType<typeof AppDataSource.getRepository<ClockSession>>,
  userId: number,
  start: Date,
  end: Date,
  excludeSessionId?: number
) {
  const qb = repo
    .createQueryBuilder("s")
    .where("s.userId = :userId", { userId })
    .andWhere("(s.entryType IS NULL OR s.entryType != :machineCheck)", { machineCheck: "machine_check" })
    .andWhere("s.clockInAt < :end", { end })
    .andWhere("(s.clockOutAt > :start OR s.clockOutAt IS NULL)", { start });
  if (excludeSessionId != null) {
    qb.andWhere("s.id != :id", { id: excludeSessionId });
  }
  return qb.getOne();
}

function formatRecordClockOut(s: ClockSession): string | null {
  if (isMachineCheckSession(s)) return "Machine Check";
  return s.clockOutAt ? String(s.clockOutAt) : null;
}

async function assertNoOpenSession(
  repo: ReturnType<typeof AppDataSource.getRepository<ClockSession>>,
  userId: number,
  excludeSessionId?: number
) {
  const open = await findOpenSession(repo, userId);
  if (open && open.id !== excludeSessionId) {
    const err = new Error(
      "This employee is already clocked in. They must clock out before another clock-in can be recorded."
    ) as Error & { statusCode?: number };
    err.statusCode = 409;
    throw err;
  }
}

export async function clockIn(req: Request, res: Response) {
  try {
    const result = getTargetUserId(req);
    if (result.error) return res.status(400).json({ ok: false, message: result.error });
    const targetUserId = result.userId!;

    const { photoData, location } = req.body;

    const now = new Date();
    const repo = AppDataSource.getRepository(ClockSession);

    const openSession = await findOpenSession(repo, targetUserId);
    if (openSession) {
      return res.status(409).json({
        ok: false,
        alreadyClockedIn: true,
        clockInAt: openSession.clockInAt,
        message: "Already clocked in. Please clock out first.",
      });
    }

    const photoUrl = saveBase64Image(photoData, "in");
    const locAddress =
      location && location.lat !== undefined && location.lng !== undefined
        ? await reverseGeocode(location)
        : null;

    const session = repo.create({
      userId: targetUserId,
      clockInAt: now,
      clockOutAt: null,
      clockInLocation: locAddress,
      clockInPhotoUrl: photoUrl,
      entryType: "attendance",
    });
    await repo.save(session);
    return res.json({ ok: true, clockInAt: session.clockInAt, message: "Clocked in" });
  } catch (err: any) {
    console.error("Clock-in error:", err);
    res.status(500).json({ ok: false, message: err?.message || "Server error" });
  }
}

/** One-off machine check — timestamp only, no clock-out step, does not block normal attendance. */
export async function machineCheck(req: Request, res: Response) {
  try {
    const result = getTargetUserId(req);
    if (result.error) return res.status(400).json({ ok: false, message: result.error });
    const targetUserId = result.userId!;

    const { photoData, location } = req.body;
    const now = new Date();
    const repo = AppDataSource.getRepository(ClockSession);

    const photoUrl = saveBase64Image(photoData, "in");
    const locAddress =
      location && location.lat !== undefined && location.lng !== undefined
        ? await reverseGeocode(location)
        : null;

    const session = repo.create({
      userId: targetUserId,
      clockInAt: now,
      clockOutAt: now,
      clockInLocation: locAddress,
      clockInPhotoUrl: photoUrl,
      entryType: "machine_check",
    });
    await repo.save(session);

    return res.json({
      ok: true,
      clockInAt: session.clockInAt,
      entryType: "machine_check",
      message: "Machine check recorded",
    });
  } catch (err: any) {
    console.error("Machine-check error:", err);
    res.status(500).json({ ok: false, message: err?.message || "Server error" });
  }
}

export async function clockOut(req: Request, res: Response) {
  try {
    const result = getTargetUserId(req);
    if (result.error) return res.status(400).json({ ok: false, message: result.error });
    const targetUserId = result.userId!;

    const { photoData, location } = req.body;

    const now = new Date();
    const dateStr = getUKDateStr(now);
    const repo = AppDataSource.getRepository(ClockSession);

    const openSession = await findOpenSession(repo, targetUserId);
    if (!openSession) {
      const latestSession = await repo.findOne({
        where: { userId: targetUserId },
        order: { clockInAt: "DESC" },
      });
      if (latestSession && latestSession.clockOutAt) {
        return res.status(409).json({
          ok: false,
          alreadyClockedOut: true,
          clockOutAt: latestSession.clockOutAt,
          message: "Already clocked out. Please clock in first.",
        });
      }
      return res.status(400).json({ ok: false, message: "No clock-in found. Please clock in first." });
    }

    const photoUrl = saveBase64Image(photoData, "out");
    const locAddress =
      location && location.lat !== undefined && location.lng !== undefined
        ? await reverseGeocode(location)
        : null;

    openSession.clockOutAt = now;
    openSession.clockOutLocation = locAddress;
    openSession.clockOutPhotoUrl = photoUrl;

    // First clock-out of the UK day gets the employee's current break deduction
    const dayStr = getUKDateStr(now);
    const dayStart = fromZonedTime(dayStr + " 00:00:00", UK_TZ);
    const dayEnd = fromZonedTime(dayStr + " 23:59:59.999", UK_TZ);
    const priorWithBreak = await repo
      .createQueryBuilder("s")
      .where("s.user_id = :userId", { userId: targetUserId })
      .andWhere("s.clock_in_at >= :dayStart", { dayStart })
      .andWhere("s.clock_in_at <= :dayEnd", { dayEnd })
      .andWhere("s.clock_out_at IS NOT NULL")
      .andWhere("s.break_minutes_applied IS NOT NULL")
      .andWhere("s.id != :id", { id: openSession.id })
      .getCount();

    const ukDate = fromZonedTime(dayStr + " 12:00:00", UK_TZ);
    const isFriday = ukDate.getDay() === 5;

    if (priorWithBreak === 0 && !isFriday) {
      const user = await AppDataSource.getRepository(User).findOne({
        where: { id: targetUserId },
        select: ["id", "breakMinutes"],
      });
      const breakMins = Math.max(0, Number(user?.breakMinutes ?? 0) || 0);
      openSession.breakMinutesApplied = breakMins;
    } else {
      openSession.breakMinutesApplied = isFriday ? 0 : null;
    }

    await repo.save(openSession);

    const thisSessionMinutes = sessionMinutes(openSession);

    const allToday = await repo
      .createQueryBuilder("s")
      .where("s.user_id = :userId", { userId: targetUserId })
      .andWhere("s.clock_in_at >= :dayStart", { dayStart })
      .andWhere("s.clock_in_at <= :dayEnd", { dayEnd })
      .andWhere("s.clock_out_at IS NOT NULL")
      .getMany();
    const totalMinutesToday = allToday.reduce((sum, s) => sum + sessionMinutes(s), 0);

    return res.json({
      ok: true,
      clockOutAt: openSession.clockOutAt,
      totalMinutes: thisSessionMinutes,
      totalMinutesToday,
      breakMinutesApplied: openSession.breakMinutesApplied,
      message: "Clocked out",
    });
  } catch (err: any) {
    console.error("Clock-out error:", err);
    res.status(500).json({ ok: false, message: err?.message || "Server error" });
  }
}

export async function listRecords(req: Request, res: Response) {
  try {
    const callerRole = ((req as any).userRole as string) || "";
    const callerId = (req as any).userId as number;
    const from = typeof req.query.from === "string" ? req.query.from : null;
    const to = typeof req.query.to === "string" ? req.query.to : null;
    const userId = typeof req.query.userId === "string" ? parseInt(req.query.userId, 10) : null;

    const qb = AppDataSource.getRepository(ClockSession)
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.user", "user")
      .select(["s.id", "s.userId", "s.clockInAt", "s.clockOutAt", "s.clockInLocation", "s.clockInPhotoUrl", "s.clockOutLocation", "s.clockOutPhotoUrl", "s.entryType"])
      .addSelect(["user.id", "user.fullName", "user.role"]);

    if (callerRole === "director" || callerRole === "admin") {
      if (userId && !isNaN(userId)) qb.andWhere("s.userId = :userId", { userId });
    } else {
      // Non-admin: default to own records only, unless explicitly requesting someone in their hierarchy
      const reportIds = await TeamOpsService.getHierarchyReportIds(callerId);
      const visible = [...new Set([callerId, ...reportIds])];
      if (userId && !isNaN(userId)) {
        if (!visible.includes(userId)) {
          return res.status(403).json({ ok: false, message: "Forbidden" });
        }
        qb.andWhere("s.userId = :userId", { userId });
      } else {
        // Default to own records for non-admins (don't show hierarchy)
        qb.andWhere("s.userId = :userId", { userId: callerId });
      }
    }

    qb.orderBy("s.clockInAt", "DESC").take(2000);

    let sessions = await qb.getMany();
    if (from || to) {
      sessions = sessions.filter((s) => {
        const d = getUKDateStr(new Date(s.clockInAt));
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      });
    }
    const list = sessions.map((s) => {
      const dateStr = getUKDateStr(new Date(s.clockInAt));
      const mins = isMachineCheckSession(s) ? 0 : s.clockOutAt ? sessionMinutes(s) : null;
      const u = s.user as User;
      const clockOutDisplay = formatRecordClockOut(s);
      return {
        id: s.id,
        userId: s.userId,
        fullName: u?.fullName ?? "",
        role: u?.role ?? "",
        date: dateStr,
        clockInAt: s.clockInAt,
        clockOutAt: s.clockOutAt,
        clockOutDisplay,
        entryType: s.entryType || "attendance",
        clockInLocation: s.clockInLocation,
        clockInPhotoUrl: s.clockInPhotoUrl,
        clockOutLocation: s.clockOutLocation,
        clockOutPhotoUrl: s.clockOutPhotoUrl,
        durationMinutes: mins,
        totalMinutes: mins,
      };
    });
    res.json({ ok: true, records: list });
  } catch (err) {
    console.error("List clock records error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}

export async function getMyRecords(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as number;
    if (!userId)
      return res.status(401).json({ ok: false, message: "Not authenticated" });

    const repo = AppDataSource.getRepository(ClockSession);
    const sessions = await repo.find({
      where: { userId },
      order: { clockInAt: "DESC" },
      take: 200,
    });

    const records = sessions.map((s) => {
      const dateStr = getUKDateStr(new Date(s.clockInAt));
      const mins = isMachineCheckSession(s) ? 0 : s.clockOutAt ? sessionMinutes(s) : null;
      return {
        id: s.id,
        date: dateStr,
        clockInAt: s.clockInAt,
        clockOutAt: s.clockOutAt,
        clockOutDisplay: formatRecordClockOut(s),
        entryType: s.entryType || "attendance",
        clockInLocation: s.clockInLocation,
        clockInPhotoUrl: s.clockInPhotoUrl,
        clockOutLocation: s.clockOutLocation,
        clockOutPhotoUrl: s.clockOutPhotoUrl,
        durationMinutes: mins,
        totalMinutes: mins,
      };
    });
    res.json({ ok: true, records });
  } catch (err) {
    console.error("Get my-records error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}

function parseTimeToDate(dateStr: string, timeStr: string): Date {
  const t = String(timeStr || "00:00").trim();
  const parts = t.split(":");
  const h = parts[0] ? parseInt(parts[0], 10) : 0;
  const m = parts[1] ? parseInt(parts[1], 10) : 0;
  const s = parts[2] ? parseInt(parts[2], 10) : 0;
  const time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return fromZonedTime(dateStr + " " + time, UK_TZ);
}

/** Next calendar day in Europe/London (for night shifts that cross midnight). */
function ukNextCalendarDateStr(dateStr: string): string {
  const anchor = fromZonedTime(dateStr + " 12:00:00", UK_TZ);
  return formatInTimeZone(addDays(anchor, 1), UK_TZ, "yyyy-MM-dd");
}

/**
 * Manual sessions use one "date" for the shift. If clock-out time is not after clock-in
 * on that same calendar day, treat clock-out as the next morning (night shift).
 */
function resolveClockOutInstant(clockIn: Date, sessionDateStr: string, clockOutTimeStr: string): Date {
  let out = parseTimeToDate(sessionDateStr, clockOutTimeStr);
  if (out.getTime() > clockIn.getTime()) {
    return out;
  }
  const nextDay = ukNextCalendarDateStr(sessionDateStr);
  out = parseTimeToDate(nextDay, clockOutTimeStr);
  return out;
}

/** Directors/admins or the employee's line manager: create a manual clock session */
export async function createSession(req: Request, res: Response) {
  try {
    const actorId = (req as any).userId as number;
    const actorRole = ((req as any).userRole as string) || "";
    const { userId, date, clockInAt, clockOutAt } = req.body as {
      userId?: number;
      date?: string;
      clockInAt?: string;
      clockOutAt?: string | null;
    };
    if (!userId || !date || !clockInAt) {
      return res.status(400).json({ ok: false, message: "userId, date, and clockInAt are required" });
    }
    if (!(await canManageClockForUser(actorId, actorRole, Number(userId)))) {
      return res.status(403).json({
        ok: false,
        message: "Only the line manager (or admin/director) can add sessions for this employee",
      });
    }
    const repo = AppDataSource.getRepository(ClockSession);
    const clockIn = parseTimeToDate(date, clockInAt);
    const clockOut = clockOutAt ? resolveClockOutInstant(clockIn, date, clockOutAt) : null;

    const overlap = await findOverlappingAttendanceSession(repo, userId, clockIn, clockOut || new Date("2099-12-31"));

    if (overlap) {
      return res.status(409).json({ ok: false, message: "This session overlaps with an existing session for this employee. Please check their timesheet." });
    }

    if (!clockOut) {
      await assertNoOpenSession(repo, userId);
    }
    if (clockOut && clockOut.getTime() <= clockIn.getTime()) {
      return res.status(400).json({ ok: false, message: "Clock out must be after clock in" });
    }
    const session = repo.create({
      userId,
      clockInAt: clockIn,
      clockOutAt: clockOut,
    });
    await repo.save(session);
    try {
      await TeamOpsService.syncUserCurrentWeekOvertime(Number(userId));
    } catch (e) {
      console.error("[Clock] overtime sync after create:", e);
    }
    await notifyAndLogSessionChange(actorId, Number(userId), "added", date);
    return res.json({ ok: true, session: { id: session.id, userId, clockInAt: session.clockInAt, clockOutAt: session.clockOutAt } });
  } catch (err: any) {
    console.error("Create clock session error:", err);
    const status = err?.statusCode === 409 ? 409 : 500;
    res.status(status).json({ ok: false, message: err?.message || "Server error" });
  }
}

/** Directors/admins or the employee's line manager: update a clock session */
export async function updateSession(req: Request, res: Response) {
  try {
    const actorId = (req as any).userId as number;
    const actorRole = ((req as any).userRole as string) || "";
    const sessionId = Number(req.params.id);
    const { date, clockInAt, clockOutAt } = req.body as { date?: string; clockInAt?: string; clockOutAt?: string | null };
    const repo = AppDataSource.getRepository(ClockSession);
    const session = await repo.findOne({ where: { id: sessionId } });
    if (!session) {
      return res.status(404).json({ ok: false, message: "Session not found" });
    }
    if (!(await canManageClockForUser(actorId, actorRole, session.userId))) {
      return res.status(403).json({
        ok: false,
        message: "Only the line manager (or admin/director) can edit this session",
      });
    }
    const dateStr = date || getUKDateStr(new Date(session.clockInAt));
    if (clockInAt != null) {
      session.clockInAt = parseTimeToDate(dateStr, clockInAt);
    }
    if (clockOutAt !== undefined) {
      if (clockOutAt === null || clockOutAt === "") {
        await assertNoOpenSession(repo, session.userId, session.id);
        session.clockOutAt = null;
      } else {
        session.clockOutAt = resolveClockOutInstant(session.clockInAt, dateStr, clockOutAt);
      }
    }
    if (session.clockOutAt && session.clockOutAt.getTime() <= session.clockInAt.getTime()) {
      return res.status(400).json({ ok: false, message: "Clock out must be after clock in" });
    }

    const overlap = isMachineCheckSession(session)
      ? null
      : await findOverlappingAttendanceSession(
          repo,
          session.userId,
          session.clockInAt,
          session.clockOutAt || new Date("2099-12-31"),
          session.id
        );

    if (overlap) {
      return res.status(409).json({ ok: false, message: "This session overlaps with an existing session for this employee. Please check their timesheet." });
    }

    await repo.save(session);
    try {
      await TeamOpsService.syncUserCurrentWeekOvertime(session.userId);
    } catch (e) {
      console.error("[Clock] overtime sync after update:", e);
    }
    await notifyAndLogSessionChange(actorId, session.userId, "edited", dateStr);
    return res.json({ ok: true, session: { id: session.id, clockInAt: session.clockInAt, clockOutAt: session.clockOutAt } });
  } catch (err: any) {
    console.error("Update clock session error:", err);
    const status = err?.statusCode === 409 ? 409 : 500;
    res.status(status).json({ ok: false, message: err?.message || "Server error" });
  }
}

/** Directors/admins or the employee's line manager: delete a clock session */
export async function deleteSession(req: Request, res: Response) {
  try {
    const actorId = (req as any).userId as number;
    const actorRole = ((req as any).userRole as string) || "";
    const sessionId = Number(req.params.id);
    const repo = AppDataSource.getRepository(ClockSession);
    const session = await repo.findOne({ where: { id: sessionId } });
    if (!session) {
      return res.status(404).json({ ok: false, message: "Session not found" });
    }
    if (!(await canManageClockForUser(actorId, actorRole, session.userId))) {
      return res.status(403).json({
        ok: false,
        message: "Only the line manager (or admin/director) can delete this session",
      });
    }
    const userId = session.userId;
    await repo.remove(session);
    try {
      await TeamOpsService.syncUserCurrentWeekOvertime(userId);
    } catch (e) {
      console.error("[Clock] overtime sync after delete:", e);
    }
    await notifyAndLogSessionChange(actorId, userId, "deleted", getUKDateStr(session.clockInAt));
    return res.json({ ok: true, message: "Session deleted" });
  } catch (err: any) {
    console.error("Delete clock session error:", err);
    res.status(500).json({ ok: false, message: err?.message || "Server error" });
  }
}

export async function getClockStatus(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as number;
    if (!userId)
      return res.status(401).json({ ok: false, message: "Not authenticated" });

    const repo = AppDataSource.getRepository(ClockSession);
    const now = new Date();
    const dateStr = getUKDateStr(now);

    const openSession = await repo.findOne({
      where: { userId, clockOutAt: IsNull(), entryType: "attendance" },
      order: { clockInAt: "DESC" },
    });

    let activeMinutes = 0;
    let totalMinutesToday = 0;
    if (openSession) {
      activeMinutes = Math.floor((now.getTime() - new Date(openSession.clockInAt).getTime()) / 60000);
    }

    const dayStr = getUKDateStr(now);
    const dayStart = fromZonedTime(dayStr + " 00:00:00", UK_TZ);
    const dayEnd = fromZonedTime(dayStr + " 23:59:59.999", UK_TZ);
    const completedToday = await repo
      .createQueryBuilder("s")
      .where("s.user_id = :userId", { userId })
      .andWhere("s.clock_in_at >= :dayStart", { dayStart })
      .andWhere("s.clock_in_at <= :dayEnd", { dayEnd })
      .andWhere("s.clock_out_at IS NOT NULL")
      .andWhere("(s.entry_type IS NULL OR s.entry_type = 'attendance')")
      .getMany();
    totalMinutesToday = completedToday.reduce((sum, s) => sum + sessionMinutes(s), 0);
    if (openSession) {
      totalMinutesToday += activeMinutes;
    }

    res.json({
      ok: true,
      clockedIn: !!openSession,
      clockInAt: openSession?.clockInAt ?? null,
      date: dateStr,
      activeTimerMinutes: activeMinutes,
      totalMinutesToday,
    });
  } catch (err) {
    console.error("Get clock status error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}
