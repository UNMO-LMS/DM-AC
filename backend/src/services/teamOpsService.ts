import { Between, In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { MachinistAbsence } from "../entity/MachinistAbsence";
import { ClockSession } from "../entity/ClockSession";
import { EmployeePayslip } from "../entity/EmployeePayslip";
import { WeeklyOvertimeApproval } from "../entity/WeeklyOvertimeApproval";
import { Notification } from "../entity/Notification";
import { UserProfileChangeRequest } from "../entity/UserProfileChangeRequest";

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Monday 00:00 UK-ish local (server); good enough for weekly block-out. */
export function currentWeekRange(now = new Date()): { start: Date; end: Date; label: string } {
  const d = new Date(now);
  const day = d.getDay(); // 0 Sun
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + diffToMon);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const label = `${start.toISOString().slice(0, 10)} → ${new Date(end.getTime() - 1).toISOString().slice(0, 10)}`;
  return { start, end, label };
}

function sessionMinutes(session: ClockSession, rangeStart: Date, rangeEnd: Date): number {
  const inAt = new Date(session.clockInAt);
  const outAt = session.clockOutAt ? new Date(session.clockOutAt) : new Date();
  const s = inAt < rangeStart ? rangeStart : inAt;
  const e = outAt > rangeEnd ? rangeEnd : outAt;
  if (e <= s) return 0;
  let mins = (e.getTime() - s.getTime()) / 60000;
  const applied = Number(session.breakMinutesApplied ?? 0) || 0;
  if (session.clockOutAt && applied > 0) {
    mins = Math.max(0, mins - applied);
  }
  return mins;
}

export async function notifyUser(
  userId: number,
  message: string,
  type: string,
  meta?: Record<string, unknown>
) {
  try {
    const repo = AppDataSource.getRepository(Notification);
    await repo.save(
      repo.create({
        userId,
        message,
        type,
        icon:
          type === "leave" || type === "overtime"
            ? "calendar"
            : type === "machine_assignment"
              ? "cpu"
              : type === "role_change" || type === "member_added"
                ? "users"
                : type === "break_time"
                  ? "clock"
                  : "bell",
        meta: meta || null,
        isRead: 0,
      })
    );
  } catch (err) {
    console.error("[TeamOps] notify error:", err);
  }
}

/** In-app notify every approved staff member (optionally excluding some ids). */
export async function notifyAllStaff(
  message: string,
  type: string,
  meta?: Record<string, unknown>,
  options?: { excludeUserIds?: number[] }
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const users = await userRepo
      .createQueryBuilder("u")
      .select(["u.id"])
      .where("u.approvalStatus = :approved OR u.approvalStatus IS NULL", {
        approved: "approved",
      })
      .getMany();
    const exclude = new Set(options?.excludeUserIds || []);
    await Promise.all(
      users
        .filter((u) => !exclude.has(u.id))
        .map((u) => notifyUser(u.id, message, type, meta))
    );
  } catch (err) {
    console.error("[TeamOps] notifyAllStaff error:", err);
  }
}

export class TeamOpsService {
  static async getDirectReportIds(managerId: number): Promise<number[]> {
    const reports = await AppDataSource.getRepository(User).find({
      where: { managerId: managerId as any },
      select: ["id"],
    });
    return reports.map((r) => r.id);
  }

  /** Recursively gets all direct AND indirect report IDs in the organizational tree under managerId. */
  static async getHierarchyReportIds(managerId: number): Promise<number[]> {
    const userRepo = AppDataSource.getRepository(User);
    const allUsers = await userRepo.find({ select: ["id", "managerId"] });
    const reportIds: number[] = [];
    const queue = [managerId];
    const visited = new Set<number>([managerId]);

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const children = allUsers.filter((u) => u.managerId === currentId);
      for (const child of children) {
        if (!visited.has(child.id)) {
          visited.add(child.id);
          reportIds.push(child.id);
          queue.push(child.id);
        }
      }
    }
    return reportIds;
  }

  /** Resolves all manager user IDs in the reporting chain upwards from subjectUserId to the top of the hierarchy. */
  static async getManagementChainUserIds(subjectUserId: number): Promise<number[]> {
    const userRepo = AppDataSource.getRepository(User);
    const allUsers = await userRepo.find({ select: ["id", "managerId"] });
    const byId = new Map(allUsers.map((u) => [u.id, u]));

    const chainManagerIds: number[] = [];
    const seen = new Set<number>([subjectUserId]);
    let current = byId.get(subjectUserId);
    let guard = 0;

    while (current && current.managerId && !seen.has(Number(current.managerId)) && guard < 20) {
      const mgrId = Number(current.managerId);
      seen.add(mgrId);
      chainManagerIds.push(mgrId);
      current = byId.get(mgrId);
      guard++;
    }
    return chainManagerIds;
  }

  static async canManageEmployee(actorId: number, actorRole: string, targetUserId: number) {
    if (actorRole === "admin") return true;
    if (actorId === targetUserId) return true;
    const chain = await this.getManagementChainUserIds(targetUserId);
    return chain.includes(actorId);
  }

  static async listPendingApprovals(actorId: number, _actorRole: string) {
    const repo = AppDataSource.getRepository(MachinistAbsence);
    const ids = await this.getHierarchyReportIds(actorId);
    if (ids.length === 0) return [];
    const qb = repo
      .createQueryBuilder("a")
      .where("a.approval_status = :st", { st: "pending" })
      .andWhere("a.machinist_id != :actorId", { actorId })
      .andWhere("a.machinist_id IN (:...ids)", { ids })
      .orderBy("a.created_at", "ASC");
    const rows = await qb.getMany();
    return rows.map((a) => ({
      id: a.id,
      employeeId: a.machinistId,
      employeeName: a.machinistName,
      startDate: a.startDate,
      endDate: a.endDate,
      absenceType: a.absenceType,
      notes: a.notes,
      createdAt: a.createdAt,
      approvalStatus: a.approvalStatus,
    }));
  }

  static async listPendingProfileChanges(actorId: number, actorRole: string) {
    const changeReqRepo = AppDataSource.getRepository(UserProfileChangeRequest);
    const userRepo = AppDataSource.getRepository(User);
    
    let requests: UserProfileChangeRequest[] = [];
    if (actorRole === "director" || actorRole === "admin") {
      requests = await changeReqRepo.find({
        where: { status: "pending" },
        order: { createdAt: "DESC" },
      });
    } else {
      requests = await changeReqRepo.find({
        where: { managerId: actorId, status: "pending" },
        order: { createdAt: "DESC" },
      });
    }

    const employeeIds = Array.from(new Set(requests.map((r) => r.userId)));
    const employees = employeeIds.length > 0 ? await userRepo.find({ where: { id: In(employeeIds) } }) : [];
    const empMap = new Map<number, User>();
    for (const emp of employees) empMap.set(emp.id, emp);

    return requests.map((r) => {
      const emp = empMap.get(r.userId);
      return {
        id: r.id,
        employeeId: r.userId,
        employeeName: emp?.fullName || "Unknown",
        profileImage: emp?.profileImage || null,
        avatarPresetId: (emp as any)?.avatarPresetId || null,
        currentValues: {
          fullName: emp?.fullName ?? null,
          phone: emp?.phone ?? null,
          email: emp?.email ?? null,
          gender: emp?.gender ?? null,
          country: emp?.country ?? null,
          designation: emp?.designation ?? null,
          department: emp?.department ?? null,
          team: emp?.team ?? null,
          managerName: emp?.managerName ?? null,
          location: emp?.location ?? null,
          shiftLabel: emp?.shiftLabel ?? null,
          skills: emp?.skills ?? null,
          profileImage: emp?.profileImage ?? null,
          avatarPresetId: (emp as any)?.avatarPresetId ?? null,
        },
        proposedChanges: JSON.parse(r.proposedChanges || "{}"),
        status: r.status,
        createdAt: r.createdAt,
      };
    });
  }


  static async listLeaveRecords(actorId: number, actorRole: string) {
    const repo = AppDataSource.getRepository(MachinistAbsence);
    let ids: number[] | null = null;
    if (actorRole !== "director" && actorRole !== "admin") {
      const reports = await this.getHierarchyReportIds(actorId);
      ids = [...new Set([...reports, actorId])];
    }
    const qb = repo.createQueryBuilder("a").orderBy("a.start_date", "DESC").take(100);
    if (ids) qb.where("a.machinist_id IN (:...ids)", { ids });
    const rows = await qb.getMany();
    const reviewerIds = [
      ...new Set(rows.map((a) => a.reviewedBy).filter((id): id is number => !!id)),
    ];
    const reviewersById: Record<number, string> = {};
    if (reviewerIds.length) {
      const reviewers = await AppDataSource.getRepository(User).find({
        where: { id: In(reviewerIds) },
        select: ["id", "fullName"],
      });
      reviewers.forEach((u) => {
        reviewersById[u.id] = u.fullName || "Manager";
      });
    }
    return rows.map((a) => ({
      id: a.id,
      employeeId: a.machinistId,
      employeeName: a.machinistName,
      startDate: a.startDate,
      endDate: a.endDate,
      absenceType: a.absenceType,
      notes: a.notes,
      approvalStatus: a.approvalStatus || "pending",
      reviewedBy: a.reviewedBy,
      reviewedByName: a.reviewedBy ? reviewersById[a.reviewedBy] || null : null,
      reviewedAt: a.reviewedAt,
      createdAt: a.createdAt,
    }));
  }

  static async weeklyHoursReport(actorId: number, actorRole: string) {
    const { start, end, label } = currentWeekRange();
    const userRepo = AppDataSource.getRepository(User);
    let people: User[];
    if (actorRole === "director" || actorRole === "admin") {
      people = await userRepo.find({
        where: { approvalStatus: In(["approved", "pending"] as any) },
        select: ["id", "fullName", "weeklyContractedHours", "managerId", "role"],
        order: { fullName: "ASC" },
      });
      people = people.filter((p) => p.role !== "director");
    } else {
      const reportIds = await this.getHierarchyReportIds(actorId);
      const ids = [...new Set([actorId, ...reportIds])];
      people = await userRepo.find({
        where: { id: In(ids) },
        select: ["id", "fullName", "weeklyContractedHours", "managerId", "role"],
      });
    }

    const sessionRepo = AppDataSource.getRepository(ClockSession);
    const userIds = people.map((p) => p.id);
    const sessions =
      userIds.length === 0
        ? []
        : await sessionRepo.find({
            where: {
              userId: In(userIds),
              clockInAt: Between(start, end) as any,
            },
          });

    const minutesByUser = new Map<number, number>();
    for (const s of sessions) {
      minutesByUser.set(s.userId, (minutesByUser.get(s.userId) || 0) + sessionMinutes(s, start, end));
    }

    const rows = people.map((p) => {
      const contracted = Number(p.weeklyContractedHours ?? 38) || 38;
      const worked = round1((minutesByUser.get(p.id) || 0) / 60);
      const overtime = round1(Math.max(0, worked - contracted));
      const pending = round1(Math.max(0, contracted - worked));
      return {
        userId: p.id,
        fullName: p.fullName,
        contractedHours: contracted,
        workedHours: worked,
        overtimeHours: overtime,
        pendingHours: pending,
        isOverContract: overtime > 0,
      };
    });

    // Create/update pending overtime approvals for anyone over contract this week
    try {
      await this.syncWeeklyOvertime(rows);
    } catch (err) {
      console.error("[TeamOps] overtime sync error:", err);
    }

    // Attach approval status for this week when a record exists
    const weekStart = toDateStr(start);
    const otRepo = AppDataSource.getRepository(WeeklyOvertimeApproval);
    const otRows =
      userIds.length === 0
        ? []
        : await otRepo.find({
            where: { userId: In(userIds), weekStart },
          });
    const otByUser = new Map(otRows.map((o) => [o.userId, o]));

    return {
      weekLabel: label,
      weekStart: start.toISOString(),
      weekEnd: end.toISOString(),
      rows: rows.map((r) => {
        const ot = otByUser.get(r.userId);
        return {
          ...r,
          overtimeApprovalStatus: ot?.approvalStatus || (r.overtimeHours > 0 ? "pending" : null),
          overtimeApprovalId: ot?.id || null,
        };
      }),
    };
  }

  /**
   * Upsert pending overtime rows for the current week when worked > contracted.
   * Does not change already approved/rejected weeks (except refreshing hours while pending).
   */
  static async syncWeeklyOvertime(rows: {
    userId: number;
    fullName: string;
    contractedHours: number;
    workedHours: number;
    overtimeHours: number;
  }[]) {
    const { start, end, label } = currentWeekRange();
    const weekStart = toDateStr(start);
    const weekEnd = toDateStr(new Date(end.getTime() - 1));
    const repo = AppDataSource.getRepository(WeeklyOvertimeApproval);
    const userRepo = AppDataSource.getRepository(User);

    for (const row of rows) {
      const existing = await repo.findOne({
        where: { userId: row.userId, weekStart },
      });

      if (row.overtimeHours <= 0) {
        if (existing && existing.approvalStatus === "pending") {
          await repo.remove(existing);
        }
        continue;
      }

      if (existing) {
        if (existing.approvalStatus === "pending") {
          existing.employeeName = row.fullName;
          existing.contractedHours = String(row.contractedHours);
          existing.workedHours = String(row.workedHours);
          existing.overtimeHours = String(row.overtimeHours);
          existing.weekLabel = label;
          existing.weekEnd = weekEnd;
          await repo.save(existing);
        }
        continue;
      }

      const employee = await userRepo.findOne({
        where: { id: row.userId },
        select: ["id", "managerId", "fullName", "role"],
      });

      // Senior staff who report directly to a director, or top of working hierarchy
      // (no line manager): OT auto-approved (no director inbox / nowhere to send it)
      let autoApproved = false;
      let reviewedBy: number | null = null;
      if (!employee?.managerId) {
        autoApproved = true;
        reviewedBy = employee?.id ?? row.userId;
      } else {
        const { isDirectorLevelUser } = await import("./leaveRequestService.js");
        if (await isDirectorLevelUser(employee.managerId)) {
          autoApproved = true;
          reviewedBy = employee.managerId;
        }
      }

      const saved = await repo.save(
        repo.create({
          userId: row.userId,
          employeeName: row.fullName,
          weekStart,
          weekEnd,
          weekLabel: label,
          contractedHours: String(row.contractedHours),
          workedHours: String(row.workedHours),
          overtimeHours: String(row.overtimeHours),
          approvalStatus: autoApproved ? "approved" : "pending",
          reviewedBy: autoApproved ? reviewedBy : null,
          reviewedAt: autoApproved ? new Date() : null,
        })
      );

      if (!autoApproved && employee?.managerId) {
        const mgrIds = await this.getManagementChainUserIds(row.userId);
        for (const mgrId of mgrIds) {
          await notifyUser(
            mgrId,
            `${row.fullName} worked ${row.overtimeHours}h overtime this week (${label}) — approval needed`,
            "overtime",
            { overtimeId: saved.id, employeeId: row.userId, weekStart }
          );
        }
      }
    }
  }

  /** Recompute + sync overtime for one user in the current week (e.g. after manual clock session). */
  static async syncUserCurrentWeekOvertime(userId: number) {
    const user = await AppDataSource.getRepository(User).findOne({
      where: { id: userId },
      select: ["id", "fullName", "weeklyContractedHours"],
    });
    if (!user) return;
    const { start, end, label } = currentWeekRange();
    const sessions = await AppDataSource.getRepository(ClockSession).find({
      where: {
        userId,
        clockInAt: Between(start, end) as any,
      },
    });
    let mins = 0;
    for (const s of sessions) mins += sessionMinutes(s, start, end);
    const contracted = Number(user.weeklyContractedHours ?? 38) || 38;
    const worked = round1(mins / 60);
    const overtime = round1(Math.max(0, worked - contracted));
    await this.syncWeeklyOvertime([
      {
        userId: user.id,
        fullName: user.fullName || "Employee",
        contractedHours: contracted,
        workedHours: worked,
        overtimeHours: overtime,
      },
    ]);
    return { weekLabel: label, worked, overtime, contracted };
  }

  static async listPendingOvertime(actorId: number, actorRole: string) {
    await this.weeklyHoursReport(actorId, actorRole); // ensures sync for visible people
    const repo = AppDataSource.getRepository(WeeklyOvertimeApproval);
    const ids = await this.getHierarchyReportIds(actorId);
    if (ids.length === 0) return [];
    const qb = repo
      .createQueryBuilder("o")
      .where("o.approval_status = :st", { st: "pending" })
      .andWhere("o.user_id != :actorId", { actorId })
      .andWhere("o.user_id IN (:...ids)", { ids })
      .orderBy("o.created_at", "ASC");
    const rows = await qb.getMany();
    return rows.map((o) => ({
      id: o.id,
      kind: "overtime" as const,
      employeeId: o.userId,
      employeeName: o.employeeName,
      weekStart: o.weekStart,
      weekEnd: o.weekEnd,
      weekLabel: o.weekLabel,
      contractedHours: Number(o.contractedHours),
      workedHours: Number(o.workedHours),
      overtimeHours: Number(o.overtimeHours),
      approvalStatus: o.approvalStatus,
      createdAt: o.createdAt,
    }));
  }

  static async listOvertimeHistory(actorId: number, actorRole: string) {
    const repo = AppDataSource.getRepository(WeeklyOvertimeApproval);
    let ids: number[] | null = null;
    if (actorRole !== "director" && actorRole !== "admin") {
      const reports = await this.getHierarchyReportIds(actorId);
      ids = reports.length ? reports : [];
      if (ids.length === 0) return [];
    }
    const qb = repo.createQueryBuilder("o").orderBy("o.week_start", "DESC").take(200);
    if (ids) qb.where("o.user_id IN (:...ids)", { ids });
    const rows = await qb.getMany();
    const reviewerIds = [
      ...new Set(rows.map((r) => r.reviewedBy).filter((id): id is number => !!id)),
    ];
    const reviewersById: Record<number, string> = {};
    if (reviewerIds.length) {
      const reviewers = await AppDataSource.getRepository(User).find({
        where: { id: In(reviewerIds) },
        select: ["id", "fullName"],
      });
      reviewers.forEach((u) => {
        reviewersById[u.id] = u.fullName || "Manager";
      });
    }
    return rows.map((o) => ({
      id: o.id,
      employeeId: o.userId,
      employeeName: o.employeeName,
      weekStart: o.weekStart,
      weekEnd: o.weekEnd,
      weekLabel: o.weekLabel,
      contractedHours: Number(o.contractedHours),
      workedHours: Number(o.workedHours),
      overtimeHours: Number(o.overtimeHours),
      approvalStatus: o.approvalStatus,
      reviewedBy: o.reviewedBy,
      reviewedByName: o.reviewedBy ? reviewersById[o.reviewedBy] || null : null,
      reviewedAt: o.reviewedAt,
      createdAt: o.createdAt,
    }));
  }

  static async reviewOvertime(
    actorId: number,
    actorRole: string,
    overtimeId: number,
    status: "approved" | "rejected"
  ) {
    const repo = AppDataSource.getRepository(WeeklyOvertimeApproval);
    const row = await repo.findOne({ where: { id: overtimeId } });
    if (!row) {
      throw Object.assign(new Error("Overtime record not found"), { status: 404 });
    }
    if (row.userId === actorId) {
      throw Object.assign(new Error("You cannot approve your own overtime"), { status: 403 });
    }
    const allowed = await this.canManageEmployee(actorId, actorRole, row.userId);
    if (!allowed) {
      throw Object.assign(new Error("Only a line manager in the reporting hierarchy (or admin) can review overtime"), {
        status: 403,
      });
    }

    const actor = await AppDataSource.getRepository(User).findOne({
      where: { id: actorId },
      select: ["fullName"],
    });
    row.approvalStatus = status;
    row.reviewedBy = actorId;
    row.reviewedAt = new Date();
    const saved = await repo.save(row);

    await notifyUser(
      row.userId,
      status === "approved"
        ? `Your ${row.overtimeHours}h overtime for ${row.weekLabel} was approved by ${actor?.fullName || "your manager"}`
        : `Your ${row.overtimeHours}h overtime for ${row.weekLabel} was rejected by ${actor?.fullName || "your manager"}`,
      "overtime",
      { overtimeId: saved.id, status }
    );

    return saved;
  }

  static async listPayslips(actorId: number, actorRole: string) {
    const repo = AppDataSource.getRepository(EmployeePayslip);
    let userIds: number[] | null = null;
    if (actorRole !== "director" && actorRole !== "admin") {
      const reports = await this.getDirectReportIds(actorId);
      userIds = [...reports, actorId];
    }
    const qb = repo.createQueryBuilder("p").orderBy("p.created_at", "DESC").take(80);
    if (userIds) qb.where("p.user_id IN (:...userIds)", { userIds });
    const rows = await qb.getMany();
    const names = await AppDataSource.getRepository(User).find({
      where: { id: In([...new Set(rows.map((r) => r.userId))]) },
      select: ["id", "fullName"],
    });
    const nameById = new Map(names.map((n) => [n.id, n.fullName]));
    return rows.map((p) => ({
      id: p.id,
      userId: p.userId,
      employeeName: nameById.get(p.userId) || `User #${p.userId}`,
      periodLabel: p.periodLabel,
      periodStart: p.periodStart,
      periodEnd: p.periodEnd,
      amount: p.amount,
      currency: p.currency,
      fileUrl: p.fileUrl,
      notes: p.notes,
      uploadedBy: p.uploadedBy,
      createdAt: p.createdAt,
    }));
  }
}
