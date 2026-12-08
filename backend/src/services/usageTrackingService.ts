import { IsNull, LessThan, Between } from "typeorm";
import { differenceInMinutes, startOfDay, endOfDay, format, subDays, parseISO } from "date-fns";
import { toZonedTime, fromZonedTime } from "date-fns-tz";
import { AppDataSource } from "../config/data-source";
import { UserSessionLog } from "../entity/UserSessionLog";
import { UserDailyUsage } from "../entity/UserDailyUsage";
import { ClockSession } from "../entity/ClockSession";
import { randomUUID } from "crypto";

const UK_TZ = "Europe/London";

function clientMeta(req?: { ip?: string; headers?: any; socket?: any }) {
  if (!req) return { ipAddress: null as string | null, userAgent: null as string | null };
  const forwarded = req.headers?.["x-forwarded-for"];
  const ip =
    (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : null) ||
    req.ip ||
    req.socket?.remoteAddress ||
    null;
  const ua = typeof req.headers?.["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 512) : null;
  return { ipAddress: ip, userAgent: ua };
}

/** London calendar date YYYY-MM-DD for a given instant. */
export function londonDateString(d: Date = new Date()): string {
  return format(toZonedTime(d, UK_TZ), "yyyy-MM-dd");
}

function londonDayBounds(dateStr: string): { start: Date; end: Date } {
  const localStart = startOfDay(parseISO(dateStr));
  const localEnd = endOfDay(parseISO(dateStr));
  return {
    start: fromZonedTime(localStart, UK_TZ),
    end: fromZonedTime(localEnd, UK_TZ),
  };
}

export const UsageTrackingService = {
  async startSession(userId: number, req?: any): Promise<UserSessionLog> {
    const repo = AppDataSource.getRepository(UserSessionLog);
    const now = new Date();
    const { ipAddress, userAgent } = clientMeta(req);

    // Close any leftover open sessions for this user (e.g. crashed tab).
    const open = await repo.find({ where: { userId, logoutAt: IsNull() } });
    for (const row of open) {
      row.logoutAt = row.lastHeartbeatAt || now;
      await repo.save(row);
    }

    const row = repo.create({
      id: randomUUID(),
      userId,
      loginAt: now,
      logoutAt: null,
      lastHeartbeatAt: now,
      ipAddress,
      userAgent,
    });
    return repo.save(row);
  },

  async endOpenSessions(userId: number): Promise<void> {
    const repo = AppDataSource.getRepository(UserSessionLog);
    const now = new Date();
    const open = await repo.find({ where: { userId, logoutAt: IsNull() } });
    for (const row of open) {
      row.logoutAt = now;
      if (!row.lastHeartbeatAt) row.lastHeartbeatAt = now;
      await repo.save(row);
    }
  },

  async heartbeat(userId: number, req?: any): Promise<UserSessionLog> {
    const repo = AppDataSource.getRepository(UserSessionLog);
    const now = new Date();
    let open = await repo.findOne({
      where: { userId, logoutAt: IsNull() },
      order: { loginAt: "DESC" },
    });

    if (!open) {
      // Cookie still valid but no open session (e.g. after deploy) — start one.
      return this.startSession(userId, req);
    }

    open.lastHeartbeatAt = now;
    return repo.save(open);
  },

  sessionActiveMinutes(s: UserSessionLog): number {
    const end = s.logoutAt ?? s.lastHeartbeatAt ?? s.loginAt;
    return Math.max(0, differenceInMinutes(new Date(end), new Date(s.loginAt)));
  },

  /**
   * Roll raw sessions that touched `dateStr` (YYYY-MM-DD London) into UserDailyUsage.
   */
  async aggregateDailyUsage(dateStr: string): Promise<number> {
    const sessionRepo = AppDataSource.getRepository(UserSessionLog);
    const dailyRepo = AppDataSource.getRepository(UserDailyUsage);
    const { start, end } = londonDayBounds(dateStr);

    // Sessions that started that day OR were still open / active that day.
    const sessions = await sessionRepo
      .createQueryBuilder("s")
      .where("s.loginAt BETWEEN :start AND :end", { start, end })
      .orWhere("(s.loginAt < :start AND (s.logoutAt IS NULL OR s.logoutAt >= :start))", { start })
      .getMany();

    const byUser = new Map<number, UserSessionLog[]>();
    for (const s of sessions) {
      const list = byUser.get(s.userId) || [];
      list.push(s);
      byUser.set(s.userId, list);
    }

    let upserted = 0;
    for (const [userId, userSessions] of byUser.entries()) {
      // Clip each session to the London day window for accurate daily minutes.
      let totalActiveMinutes = 0;
      let loginCount = 0;
      let firstLoginAt: Date | null = null;
      let lastActivityAt: Date | null = null;

      const sorted = [...userSessions].sort(
        (a, b) => new Date(a.loginAt).getTime() - new Date(b.loginAt).getTime()
      );

      for (const s of sorted) {
        const login = new Date(s.loginAt);
        const endAct = new Date(s.logoutAt ?? s.lastHeartbeatAt ?? s.loginAt);
        const clippedStart = login < start ? start : login;
        const clippedEnd = endAct > end ? end : endAct;
        if (clippedEnd > clippedStart) {
          totalActiveMinutes += differenceInMinutes(clippedEnd, clippedStart);
        }
        if (login >= start && login <= end) {
          loginCount += 1;
          if (!firstLoginAt || login < firstLoginAt) firstLoginAt = login;
        }
        if (endAct >= start && endAct <= end) {
          if (!lastActivityAt || endAct > lastActivityAt) lastActivityAt = endAct;
        }
      }

      if (loginCount === 0 && totalActiveMinutes === 0) continue;

      // If they didn't log in that day but had carry-over activity, count as 0 logins.
      let existing = await dailyRepo.findOne({ where: { userId, usageDate: dateStr } });
      if (!existing) {
        existing = dailyRepo.create({
          id: randomUUID(),
          userId,
          usageDate: dateStr,
        });
      }
      existing.totalActiveMinutes = totalActiveMinutes;
      existing.loginCount = loginCount;
      existing.firstLoginAt = firstLoginAt;
      existing.lastActivityAt = lastActivityAt;
      await dailyRepo.save(existing);
      upserted += 1;
    }

    return upserted;
  },

  async getUsageSummary(userId: number, days = 30) {
    // Keep today fresh so the UI isn't empty until the midnight job runs.
    try {
      await this.aggregateDailyUsage(londonDateString());
    } catch (err) {
      console.warn("[Usage] live today aggregate failed:", err);
    }

    const dailyRepo = AppDataSource.getRepository(UserDailyUsage);
    const today = londonDateString();
    const from = format(subDays(parseISO(today), days - 1), "yyyy-MM-dd");

    const rows = await dailyRepo.find({
      where: {
        userId,
        usageDate: Between(from, today) as any,
      },
      order: { usageDate: "ASC" },
    });

    const byDate = new Map(rows.map((r) => [String(r.usageDate).slice(0, 10), r]));
    const dailyUsage: { date: string; activeMinutes: number }[] = [];
    let loginCount30d = 0;
    let daysWithActivity = 0;
    let sumMinutes = 0;

    for (let i = days - 1; i >= 0; i--) {
      const d = format(subDays(parseISO(today), i), "yyyy-MM-dd");
      const row = byDate.get(d);
      const mins = row ? Number(row.totalActiveMinutes) || 0 : 0;
      dailyUsage.push({ date: d.slice(5), activeMinutes: mins }); // MM-DD for chart
      if (row) {
        loginCount30d += Number(row.loginCount) || 0;
        if (mins > 0) {
          daysWithActivity += 1;
          sumMinutes += mins;
        }
      }
    }

    const avgDailyMinutes = daysWithActivity > 0 ? sumMinutes / daysWithActivity : 0;
    const lastRow = [...rows].reverse().find((r) => r.lastActivityAt);
    return {
      dailyUsage,
      loginCount30d,
      avgDailyMinutes,
      lastActivityAt: lastRow?.lastActivityAt ?? null,
    };
  },

  async getLastActivityMap(userIds: number[]): Promise<Map<number, Date | null>> {
    const map = new Map<number, Date | null>();
    if (userIds.length === 0) return map;
    const dailyRepo = AppDataSource.getRepository(UserDailyUsage);
    const sessionRepo = AppDataSource.getRepository(UserSessionLog);

    const asDate = (v: unknown): Date | null => {
      if (!v) return null;
      if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
      const d = new Date(v as string);
      return Number.isNaN(d.getTime()) ? null : d;
    };
    const takeLater = (userId: number, candidate: unknown) => {
      const next = asDate(candidate);
      if (!next) return;
      const cur = map.get(userId) ?? null;
      if (!cur || next.getTime() > cur.getTime()) map.set(userId, next);
    };

    for (const id of userIds) map.set(id, null);

    // Latest daily rollup activity
    const dailies = await dailyRepo
      .createQueryBuilder("d")
      .where("d.userId IN (:...ids)", { ids: userIds })
      .andWhere("d.lastActivityAt IS NOT NULL")
      .orderBy("d.lastActivityAt", "DESC")
      .getMany();

    for (const d of dailies) takeLater(d.userId, d.lastActivityAt);

    // Live app login / heartbeat sessions
    const sessions = await sessionRepo
      .createQueryBuilder("s")
      .where("s.userId IN (:...ids)", { ids: userIds })
      .orderBy("s.loginAt", "DESC")
      .getMany();

    for (const s of sessions) {
      takeLater(s.userId, s.lastHeartbeatAt || s.logoutAt || s.loginAt);
    }

    // Clock-in / clock-out presence (shop-floor activity counts as last active)
    try {
      const clockRepo = AppDataSource.getRepository(ClockSession);
      const clockAgg = await clockRepo
        .createQueryBuilder("c")
        .select("c.userId", "userId")
        .addSelect("MAX(COALESCE(c.clockOutAt, c.clockInAt))", "lastAct")
        .where("c.userId IN (:...ids)", { ids: userIds })
        .groupBy("c.userId")
        .getRawMany();
      for (const row of clockAgg) {
        takeLater(Number(row.userId), row.lastAct);
      }
    } catch (err) {
      console.warn("[UsageTracking] clock session lookup skipped:", err);
    }

    return map;
  },

  /** Delete session log rows older than retentionMonths. Daily rollups are kept. */
  async purgeOldSessionLogs(retentionMonths = 12): Promise<number> {
    const repo = AppDataSource.getRepository(UserSessionLog);
    const cutoff = subDays(new Date(), retentionMonths * 30);
    const result = await repo.delete({ loginAt: LessThan(cutoff) });
    return result.affected || 0;
  },
};
