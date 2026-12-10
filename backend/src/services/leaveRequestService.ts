import { AppDataSource } from "../config/data-source";
import { MachinistAbsence, AbsenceType, AbsenceApprovalStatus } from "../entity/MachinistAbsence";
import { User } from "../entity/User";
import { OrgRole } from "../entity/OrgRole";
import { notifyUser, notifyAllStaff, TeamOpsService } from "./teamOpsService";
import { rerouteWorkOnEmployeeLeave, leaveOverlapsToday } from "./workflow/leaveJobRerouteService";

const ABSENCE_TYPES: AbsenceType[] = ["sick", "holiday", "personal", "other"];

export function mapCalendarLeaveToAbsenceType(value: unknown): AbsenceType {
  const v = String(value || "other").toLowerCase().trim();
  if (ABSENCE_TYPES.includes(v as AbsenceType)) return v as AbsenceType;
  const legacy: Record<string, AbsenceType> = {
    sickness: "sick",
    paid_leave: "holiday",
  };
  return legacy[v] || "other";
}

export function absenceTypeLabel(type: AbsenceType): string {
  const labels: Record<AbsenceType, string> = {
    sick: "Sick",
    holiday: "Holiday",
    personal: "Personal",
    other: "Other",
  };
  return labels[type] || "Other";
}

/** Calendar leaveType vocabulary used by the React calendar UI. */
export function absenceTypeToCalendarLeaveType(type: AbsenceType): string {
  const map: Record<AbsenceType, string> = {
    sick: "sickness",
    holiday: "paid_leave",
    personal: "other",
    other: "other",
  };
  return map[type] || "other";
}

function isPrivilegedRole(role: string): boolean {
  return role === "admin" || role === "director";
}

/** True when this manager is a director (system role or org director-tier title). */
export async function isDirectorLevelUser(userId: number): Promise<boolean> {
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["id", "role", "orgRoleId"],
  });
  if (!user) return false;
  if (user.role === "director") return true;
  if (!user.orgRoleId) return false;
  const orgRole = await AppDataSource.getRepository(OrgRole).findOne({
    where: { id: user.orgRoleId },
    select: ["id", "isDirectorTier"],
  });
  return !!orgRole?.isDirectorTier;
}

/**
 * Auto-approve when:
 * - actor is booking leave for someone else and is their line manager, or
 * - actor is booking leave for someone else and is director/admin, or
 * - subject has no line manager (top of working hierarchy) — nobody above them, or
 * - subject reports directly to a director (or director-tier org role)
 *
 * Never auto-approve a normal team member's own request just because their system
 * role is admin — that must go to their line manager.
 */
export async function resolveLeaveApproval(opts: {
  subject: Pick<User, "id" | "role" | "managerId" | "fullName">;
  actorId: number;
  actorRole: string;
}): Promise<{ status: AbsenceApprovalStatus; reviewedBy: number | null }> {
  const { subject, actorId, actorRole } = opts;
  const isSelfRequest = subject.id === actorId;

  // Manager or director/admin booking leave on behalf of someone else → approved by actor
  if (!isSelfRequest) {
    if (subject.managerId === actorId || isPrivilegedRole(actorRole)) {
      return { status: "approved", reviewedBy: actorId };
    }
  }

  // Top of working hierarchy (no line manager) — e.g. "Top of hierarchy" on the org tree.
  // There is nobody to send the request to, so leave is auto-approved.
  if (!subject.managerId) {
    return { status: "approved", reviewedBy: actorId };
  }

  const manager = await AppDataSource.getRepository(User).findOne({
    where: { id: subject.managerId },
    select: ["id", "role", "fullName", "orgRoleId"],
  });

  // Reports directly to a director (or director-tier org role) → auto-approved
  if (manager && (manager.role === "director" || (await isDirectorLevelUser(manager.id)))) {
    return { status: "approved", reviewedBy: manager.id };
  }

  // Own leave for a team person (even if system role is admin) → pending for line manager
  return { status: "pending", reviewedBy: null };
}

export async function formatAbsenceAsCalendarEvent(
  absence: MachinistAbsence,
  approvedByName?: string | null,
  assignedUser?: Pick<
    User,
    "id" | "fullName" | "email" | "profileImage" | "lastSeenAt" | "avatarPresetId"
  > | null
) {
  const typeLabel = absenceTypeLabel(absence.absenceType);
  let reviewerName = approvedByName ?? null;
  if (!reviewerName && absence.reviewedBy && absence.approvalStatus === "approved") {
    const reviewer = await AppDataSource.getRepository(User).findOne({
      where: { id: absence.reviewedBy },
      select: ["id", "fullName"],
    });
    reviewerName = reviewer?.fullName || null;
  }

  let user = assignedUser || null;
  if (!user && absence.machinistId) {
    user = await AppDataSource.getRepository(User).findOne({
      where: { id: absence.machinistId },
      select: ["id", "fullName", "email", "profileImage", "lastSeenAt", "avatarPresetId"],
    });
  }

  const fullName = user?.fullName || absence.machinistName || "Unknown";
  const initials = fullName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return {
    id: -(4_000_000 + absence.id),
    machinistAbsenceId: absence.id,
    source: "machinist_absence" as const,
    type: "absence" as const,
    title: `${fullName} — ${typeLabel}`,
    description: absence.notes || "",
    startDate: absence.startDate,
    endDate: absence.endDate,
    leaveType: absenceTypeToCalendarLeaveType(absence.absenceType),
    absenceType: absence.absenceType,
    approvalStatus: absence.approvalStatus || "pending",
    reviewedBy: absence.reviewedBy,
    reviewedAt: absence.reviewedAt,
    approvedByName: reviewerName,
    machinistId: absence.machinistId,
    machinistName: fullName,
    assignedTo: absence.machinistId,
    isFullDay: true,
    fullDay: true,
    priority: "low",
    readOnly: true,
    assignedUser: {
      id: absence.machinistId,
      fullName,
      email: user?.email ?? null,
      profileImage: user?.profileImage ?? null,
      avatarPresetId: user?.avatarPresetId ?? null,
      lastSeenAt: user?.lastSeenAt ? user.lastSeenAt.toISOString() : null,
      initials,
    },
    createdBy: absence.machinistId,
    createdAt: absence.createdAt,
  };
}

export type CreateLeaveInput = {
  actorId: number;
  actorRole: string;
  subjectUserId: number;
  startDate: string;
  endDate: string;
  absenceType: AbsenceType;
  notes?: string | null;
  title?: string | null;
};

/**
 * Create a leave request (from calendar Absence or Teams API).
 * Pending requests notify the line manager and do not appear on the calendar.
 * Approved leave is returned as a calendar-shaped event.
 */
export async function createLeaveRequest(input: CreateLeaveInput) {
  const userRepo = AppDataSource.getRepository(User);
  const subject = await userRepo.findOne({
    where: { id: input.subjectUserId },
    select: ["id", "role", "fullName", "managerId"],
  });
  if (!subject) {
    throw Object.assign(new Error("Employee not found"), { status: 404 });
  }

  const startDate = String(input.startDate).slice(0, 10);
  const endDate = String(input.endDate || input.startDate).slice(0, 10);
  if (startDate > endDate) {
    throw Object.assign(new Error("End date cannot be before start date"), { status: 400 });
  }

  const CALENDAR_MAX_YEAR = 2036;
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const maxDate = `${CALENDAR_MAX_YEAR}-12-31`;
  if (startDate < today || startDate > maxDate || endDate < today || endDate > maxDate) {
    throw Object.assign(
      new Error(`Leave can only be planned from today through ${CALENDAR_MAX_YEAR}`),
      { status: 400 }
    );
  }

  const repo = AppDataSource.getRepository(MachinistAbsence);
  // Block duplicate / overlapping leave for the same person (pending or approved).
  // Date ranges overlap when existing.start <= new.end AND existing.end >= new.start.
  const overlapping = await repo
    .createQueryBuilder("a")
    .where("a.machinist_id = :uid", { uid: subject.id })
    .andWhere("a.approval_status IN (:...statuses)", { statuses: ["pending", "approved"] })
    .andWhere("a.start_date <= :endDate", { endDate })
    .andWhere("a.end_date >= :startDate", { startDate })
    .orderBy("a.start_date", "ASC")
    .getOne();

  if (overlapping) {
    const dayLabel =
      overlapping.startDate === overlapping.endDate
        ? overlapping.startDate
        : `${overlapping.startDate} → ${overlapping.endDate}`;
    const message =
      overlapping.approvalStatus === "approved"
        ? `Your leave has already been approved for this day (${dayLabel}).`
        : `You already have a leave request pending for this day (${dayLabel}).`;
    throw Object.assign(new Error(message), { status: 409 });
  }

  const { status, reviewedBy } = await resolveLeaveApproval({
    subject,
    actorId: input.actorId,
    actorRole: input.actorRole,
  });

  const notesParts = [input.notes?.trim(), input.title?.trim()].filter(Boolean);
  const notes = notesParts.length ? notesParts.join(" — ") : null;

  const absence = repo.create({
    machinistId: subject.id,
    machinistName: subject.fullName || "Employee",
    startDate,
    endDate,
    absenceType: input.absenceType,
    notes,
    approvalStatus: status,
    reviewedBy,
    reviewedAt: status === "approved" ? new Date() : null,
  });
  const saved = await repo.save(absence);

  if (saved.approvalStatus === "pending" && subject.managerId) {
    const mgrIds = await TeamOpsService.getManagementChainUserIds(subject.id);
    for (const mgrId of mgrIds) {
      await notifyUser(
        mgrId,
        `${subject.fullName} requested ${absenceTypeLabel(saved.absenceType)} leave (${saved.startDate} → ${saved.endDate})`,
        "leave",
        { absenceId: saved.id, employeeId: subject.id }
      );
    }
  } else if (saved.approvalStatus === "approved") {
    await notifyUser(
      subject.id,
      `✅ Your ${absenceTypeLabel(saved.absenceType)} leave (${saved.startDate} → ${saved.endDate}) has been approved.`,
      "leave",
      { absenceId: saved.id, status: "approved" }
    );
    await notifyAllStaff(
      `📢 ${subject.fullName}'s ${absenceTypeLabel(saved.absenceType)} leave (${saved.startDate} → ${saved.endDate}) has been approved.`,
      "leave",
      { absenceId: saved.id, status: "approved" },
      { excludeUserIds: [subject.id] }
    );
  }

  let reroute: { documentTasksRerouted: number; jobOpsNotified: number } | null = null;
  if (saved.approvalStatus === "approved" && leaveOverlapsToday(saved.startDate, saved.endDate)) {
    try {
      reroute = await rerouteWorkOnEmployeeLeave(subject.id, {
        id: saved.id,
        startDate: saved.startDate,
        endDate: saved.endDate,
      });
    } catch (e) {
      console.error("[LeaveRequest] leave reroute failed:", e);
    }
  }

  const event =
    saved.approvalStatus === "approved"
      ? await formatAbsenceAsCalendarEvent(saved)
      : null;

  const pending = saved.approvalStatus === "pending";
  return {
    absence: saved,
    event,
    pending,
    reroute,
    message: pending
      ? subject.managerId
        ? "Leave request sent to your line management. It will appear on the calendar after approval."
        : "Leave request could not be routed — no line manager is set."
      : "Leave approved and added to the calendar.",
  };
}
