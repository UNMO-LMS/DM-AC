import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { MachinistAbsence, AbsenceType } from "../entity/MachinistAbsence";
import { User } from "../entity/User";
import { notifyUser, notifyAllStaff, TeamOpsService } from "../services/teamOpsService";
import {
  createLeaveRequest,
  formatAbsenceAsCalendarEvent,
  mapCalendarLeaveToAbsenceType,
  resolveLeaveApproval,
  absenceTypeLabel,
} from "../services/leaveRequestService";
import { rerouteWorkOnEmployeeLeave, leaveOverlapsToday } from "../services/workflow/leaveJobRerouteService";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(value: unknown): string | null {
  if (typeof value !== "string" || !dateRegex.test(value.trim())) return null;
  const d = new Date(value.trim() + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  return value.trim();
}

function formatAbsenceResponse(
  absence: MachinistAbsence,
  event?: Awaited<ReturnType<typeof formatAbsenceAsCalendarEvent>> | null
) {
  return {
    id: absence.id,
    machinist_id: absence.machinistId,
    machinist_name: absence.machinistName,
    start_date: absence.startDate,
    end_date: absence.endDate,
    absence_type: absence.absenceType,
    approval_status: absence.approvalStatus || "pending",
    reviewed_by: absence.reviewedBy,
    reviewed_at: absence.reviewedAt,
    notes: absence.notes,
    created_at: absence.createdAt,
    event: event ?? null,
  };
}

async function getUserRole(userId: number): Promise<{ role: string; fullName: string } | null> {
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["id", "role", "fullName"],
  });
  if (!user) return null;
  return { role: user.role, fullName: user.fullName || "Machinist" };
}

function isAdminRole(role: string): boolean {
  return role === "admin" || role === "director";
}

export const machinistAbsenceController = {
  async list(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const roleInfo = await getUserRole(userId);
      if (!roleInfo) {
        return res.status(401).json({ ok: false, message: "Unauthorized" });
      }

      const repo = AppDataSource.getRepository(MachinistAbsence);
      const qb = repo.createQueryBuilder("a").orderBy("a.start_date", "DESC");

      if (isAdminRole(roleInfo.role)) {
        const machinistFilter = req.query.machinistId;
        if (machinistFilter && machinistFilter !== "all") {
          qb.andWhere("a.machinist_id = :machinistId", {
            machinistId: Number(machinistFilter),
          });
        }
      } else {
        const reportIds = await TeamOpsService.getHierarchyReportIds(userId);
        const visible = [...new Set([userId, ...reportIds])];
        qb.where("a.machinist_id IN (:...visible)", { visible });
      }

      const absences = await qb.getMany();
      const events = [];
      for (const a of absences) {
        if (a.approvalStatus !== "approved") continue;
        const ev = await formatAbsenceAsCalendarEvent(a);
        events.push(ev);
      }

      const absencesOut = [];
      for (const a of absences) {
        const ev =
          a.approvalStatus === "approved" ? await formatAbsenceAsCalendarEvent(a) : null;
        absencesOut.push(formatAbsenceResponse(a, ev));
      }

      return res.json({
        ok: true,
        absences: absencesOut,
        events,
      });
    } catch (err: any) {
      console.error("[MachinistAbsence] list error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async create(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const user = await AppDataSource.getRepository(User).findOne({
        where: { id: userId },
        select: ["id", "role", "fullName", "managerId"],
      });
      if (!user) {
        return res.status(401).json({ ok: false, message: "Unauthorized" });
      }

      const startDate = parseDate(req.body.start_date ?? req.body.startDate);
      const endDate = parseDate(req.body.end_date ?? req.body.endDate ?? startDate);
      if (!startDate) {
        return res.status(400).json({ ok: false, message: "Start date is required" });
      }
      if (!endDate) {
        return res.status(400).json({ ok: false, message: "End date is required" });
      }
      if (new Date(startDate) > new Date(endDate)) {
        return res.status(400).json({ ok: false, message: "End date cannot be before start date" });
      }

      const result = await createLeaveRequest({
        actorId: userId,
        actorRole: user.role,
        subjectUserId: userId,
        startDate,
        endDate,
        absenceType: mapCalendarLeaveToAbsenceType(
          req.body.absence_type ?? req.body.absenceType ?? req.body.leaveType
        ),
        notes: typeof req.body.notes === "string" ? req.body.notes : null,
        title: typeof req.body.title === "string" ? req.body.title : null,
      });

      return res.status(201).json({
        ok: true,
        pending: result.pending,
        message: result.message,
        absence: formatAbsenceResponse(result.absence, result.event),
        event: result.event,
      });
    } catch (err: any) {
      console.error("[MachinistAbsence] create error:", err);
      const status = err?.status || 500;
      return res.status(status).json({ ok: false, message: err.message });
    }
  },

  async update(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const id = Number(req.params.id);
      if (!id) {
        return res.status(400).json({ ok: false, message: "Invalid absence id" });
      }

      const repo = AppDataSource.getRepository(MachinistAbsence);
      const absence = await repo.findOne({ where: { id } });
      if (!absence) {
        return res.status(404).json({ ok: false, message: "Absence not found" });
      }

      const roleInfo = await getUserRole(userId);
      if (!roleInfo) {
        return res.status(401).json({ ok: false, message: "Unauthorized" });
      }

      if (!isAdminRole(roleInfo.role) && absence.machinistId !== userId) {
        return res.status(403).json({ ok: false, message: "You can only edit your own absences" });
      }

      const wasApproved = absence.approvalStatus === "approved";
      const oldStartDate = absence.startDate;
      const oldEndDate = absence.endDate;

      if (req.body.start_date !== undefined || req.body.startDate !== undefined) {
        const startDate = parseDate(req.body.start_date ?? req.body.startDate);
        if (!startDate) {
          return res.status(400).json({ ok: false, message: "Invalid start date" });
        }
        absence.startDate = startDate;
      }

      if (req.body.end_date !== undefined || req.body.endDate !== undefined) {
        const endDate = parseDate(req.body.end_date ?? req.body.endDate);
        if (!endDate) {
          return res.status(400).json({ ok: false, message: "Invalid end date" });
        }
        absence.endDate = endDate;
      }

      if (new Date(absence.startDate) > new Date(absence.endDate)) {
        return res.status(400).json({ ok: false, message: "End date cannot be before start date" });
      }

      if (req.body.absence_type !== undefined || req.body.absenceType !== undefined) {
        absence.absenceType = mapCalendarLeaveToAbsenceType(
          req.body.absence_type ?? req.body.absenceType
        ) as AbsenceType;
      }

      if (req.body.notes !== undefined) {
        absence.notes = typeof req.body.notes === "string" ? req.body.notes.trim() || null : null;
      }

      if (wasApproved &&
        (absence.startDate !== oldStartDate ||
          absence.endDate !== oldEndDate ||
          absence.absenceType !== (req.body.absence_type ?? req.body.absenceType))) {

        absence.approvalStatus = "pending";
        absence.reviewedBy = null;
        absence.reviewedAt = null;

        const saved = await repo.save(absence);
        const machinist = await AppDataSource.getRepository(User).findOne({
          where: { id: absence.machinistId },
          select: ["id", "fullName", "managerId", "role"],
        });

        if (machinist?.managerId) {
          const mgrIds = await TeamOpsService.getManagementChainUserIds(absence.machinistId);
          for (const mgrId of mgrIds) {
            await notifyUser(
              mgrId,
              `🔔 ${machinist.fullName} updated their ${absenceTypeLabel(absence.absenceType)} leave request (${absence.startDate} → ${absence.endDate}) and requires your re-approval.`,
              "leave",
              { absenceId: id, employeeId: absence.machinistId, action: "updated" }
            );
          }
        } else {
          const approvalResult = await resolveLeaveApproval({
            subject: machinist as any,
            actorId: userId,
            actorRole: roleInfo.role,
          });
          saved.approvalStatus = approvalResult.status;
          saved.reviewedBy = approvalResult.reviewedBy;
          saved.reviewedAt = approvalResult.status === "approved" ? new Date() : null;
          await repo.save(saved);

          if (approvalResult.status === "approved") {
            await notifyAllStaff(
              `🔔 ${machinist?.fullName} updated their ${absenceTypeLabel(absence.absenceType)} leave (${absence.startDate} → ${absence.endDate}).`,
              "leave",
              { absenceId: id }
            );
          }
        }

        return res.json({
          ok: true,
          pending: saved.approvalStatus === "pending",
          message: saved.approvalStatus === "pending"
            ? "Leave request updated and sent to your line manager for re-approval."
            : "Leave updated successfully.",
          absence: formatAbsenceResponse(saved, null),
          event: null,
        });
      }

      const saved = await repo.save(absence);
      return res.json({
        ok: true,
        absence: formatAbsenceResponse(saved, null),
        event: null,
      });
    } catch (err: any) {
      console.error("[MachinistAbsence] update error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const id = Number(req.params.id);
      if (!id) {
        return res.status(400).json({ ok: false, message: "Invalid absence id" });
      }

      const repo = AppDataSource.getRepository(MachinistAbsence);
      const absence = await repo.findOne({ where: { id } });
      if (!absence) {
        return res.status(404).json({ ok: false, message: "Absence not found" });
      }

      const roleInfo = await getUserRole(userId);
      if (!roleInfo) {
        return res.status(401).json({ ok: false, message: "Unauthorized" });
      }

      const isOwner = absence.machinistId === userId;
      if (!isAdminRole(roleInfo.role) && !isOwner) {
        return res.status(403).json({ ok: false, message: "You can only delete your own absences" });
      }

      const wasApproved = absence.approvalStatus === "approved";
      const machinistName = absence.machinistName;
      const absenceType = absence.absenceType;
      const startDate = absence.startDate;
      const endDate = absence.endDate;
      const machinistId = absence.machinistId;

      await repo.remove(absence);

      const cancellerUser = await AppDataSource.getRepository(User).findOne({ where: { id: userId } });
      const cancellerName = cancellerUser ? (cancellerUser.fullName || cancellerUser.email || "Admin") : "Admin";

      const notifMessage = isOwner
        ? `❌ ${machinistName} cancelled their ${absenceTypeLabel(absenceType)} leave scheduled for ${startDate} → ${endDate}.`
        : `❌ ${cancellerName} cancelled the ${absenceTypeLabel(absenceType)} leave request for ${machinistName} scheduled for ${startDate} → ${endDate}.`;

      const mgrIds = await TeamOpsService.getManagementChainUserIds(machinistId);
      for (const mgrId of mgrIds) {
        await notifyUser(
          mgrId,
          notifMessage,
          "leave",
          { absenceId: id, employeeId: machinistId, action: "cancelled" }
        );
      }

      if (wasApproved) {
        await notifyAllStaff(
          notifMessage,
          "leave",
          { absenceId: id, action: "cancelled" },
          { excludeUserIds: mgrIds }
        );
      }

      return res.json({ ok: true, message: "Leave request cancelled successfully" });
    } catch (err: any) {
      console.error("[MachinistAbsence] remove error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Line manager (of the employee) or admin/director approve/reject. */
  async review(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const roleInfo = await getUserRole(userId);
      if (!roleInfo) {
        return res.status(401).json({ ok: false, message: "Unauthorized" });
      }
      const id = Number(req.params.id);
      const status = String(req.body.status || req.body.approval_status || "").toLowerCase();
      if (!id || (status !== "approved" && status !== "rejected")) {
        return res.status(400).json({ ok: false, message: "Provide status: approved or rejected" });
      }
      const repo = AppDataSource.getRepository(MachinistAbsence);
      const absence = await repo.findOne({ where: { id } });
      if (!absence) {
        return res.status(404).json({ ok: false, message: "Absence not found" });
      }

      const allowed = await TeamOpsService.canManageEmployee(
        userId,
        roleInfo.role,
        absence.machinistId
      );
      if (!allowed || userId === absence.machinistId) {
        return res.status(403).json({
          ok: false,
          message: "Only the line manager (or admin) can review this leave request",
        });
      }

      absence.approvalStatus = status as "approved" | "rejected";
      absence.reviewedBy = userId;
      absence.reviewedAt = new Date();
      const saved = await repo.save(absence);

      await notifyUser(
        absence.machinistId,
        status === "approved"
          ? `✅ Your ${absenceTypeLabel(absence.absenceType)} leave (${saved.startDate} → ${saved.endDate}) was approved by ${roleInfo.fullName}`
          : `❌ Your ${absenceTypeLabel(absence.absenceType)} leave (${saved.startDate} → ${saved.endDate}) was rejected by ${roleInfo.fullName}`,
        "leave",
        { absenceId: saved.id, status }
      );

      if (status === "approved") {
        await notifyAllStaff(
          `📢 ${absence.machinistName}'s ${absenceTypeLabel(absence.absenceType)} leave (${saved.startDate} → ${saved.endDate}) was approved by ${roleInfo.fullName}.`,
          "leave",
          { absenceId: saved.id, status },
          { excludeUserIds: [absence.machinistId] }
        );
      } else if (status === "rejected") {
        await notifyAllStaff(
          `📢 ${absence.machinistName}'s ${absenceTypeLabel(absence.absenceType)} leave (${saved.startDate} → ${saved.endDate}) was rejected by ${roleInfo.fullName}.`,
          "leave",
          { absenceId: saved.id, status },
          { excludeUserIds: [absence.machinistId] }
        );
      }

      let reroute: { documentTasksRerouted: number; jobOpsNotified: number } | null = null;
      if (status === "approved") {
        try {
          if (leaveOverlapsToday(saved.startDate, saved.endDate)) {
            reroute = await rerouteWorkOnEmployeeLeave(absence.machinistId, {
              id: saved.id,
              startDate: saved.startDate,
              endDate: saved.endDate,
            });
          }
        } catch (e) {
          console.error("[MachinistAbsence] leave reroute failed:", e);
        }
      }

      const event =
        status === "approved" ? await formatAbsenceAsCalendarEvent(saved, roleInfo.fullName) : null;

      return res.json({
        ok: true,
        message: status === "approved" ? "Leave approved" : "Leave rejected",
        absence: formatAbsenceResponse(saved, event),
        event,
        reroute,
      });
    } catch (err: any) {
      console.error("[MachinistAbsence] review error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};
