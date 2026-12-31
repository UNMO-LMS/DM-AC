import { Request, Response } from "express";
import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { UserMachine } from "../entity/UserMachine";
import { Machine } from "../entity/Machine";
import { resolveAssignmentFirstOff } from "../services/assignmentFirstOffResolver";
import {
  canPerformFirstOffInspection,
  getSetupCompletedByUserId,
  loadUserForWorkflowCheck,
  buildWorkflowTeamSummary,
} from "../services/workflow/assignmentWorkflowAccess";
import { getActiveOperatorFromNotes, parseAssignmentNotes } from "../services/schedulingAssignmentMeta";
import { RoutingService } from "../services/routingService";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { buildOperationJobDisplayLabel } from "../utils/operationJobDisplay";
import { foRunPieceRuleApiFields } from "../services/operationTimePlan";

function isAuthorizedAdminOrDirector(req: Request): boolean {
  const sessionUser = (req as any).session?.user;
  const authUser = (req as any).user;
  const userRole = (req as any).userRole || sessionUser?.role || authUser?.role;
  const normalized = String(userRole || "").trim().toLowerCase();
  return normalized === "admin" || normalized === "director";
}

async function getCurrentUserInfo(req: Request): Promise<{ id: number | null; name: string }> {
  const sessionUser = (req as any).session?.user;
  const authUser = (req as any).user;
  const id = (req as any).userId || sessionUser?.id || authUser?.id || null;

  if (id) {
    try {
      const userRepo = AppDataSource.getRepository(User);
      const dbUser = await userRepo.findOne({ where: { id: Number(id) } });
      if (dbUser) {
        const name = dbUser.fullName || dbUser.email || (dbUser.role ? `${dbUser.role.charAt(0).toUpperCase() + dbUser.role.slice(1)}` : "Admin");
        return { id: Number(id), name };
      }
    } catch {
      /* ignore */
    }
  }

  const role = (req as any).userRole || sessionUser?.role || authUser?.role;
  const roleName = role ? `${String(role).charAt(0).toUpperCase() + String(role).slice(1)}` : null;

  const name =
    sessionUser?.fullName ||
    authUser?.fullName ||
    roleName ||
    sessionUser?.email ||
    authUser?.email ||
    "Director";
  return { id: id ? Number(id) : null, name };
}

function isAssignmentSetupCompleted(assignment: JobScheduleAssignment): boolean {
  if (!assignment) return false;
  if (assignment.actualOperationStartTime) return true;
  if (assignment.actualRuntimeMinutes != null) return true;
  if (assignment.schedulingStatus === "running" || assignment.schedulingStatus === "completed") return true;

  try {
    if (assignment.notes) {
      const meta = typeof assignment.notes === "string" ? JSON.parse(assignment.notes) : assignment.notes;
      if (meta && (meta._setupCompletedAt || meta._setupElapsedSeconds != null || meta._setupActualMinutesEntered != null || meta.setup_completed === true)) {
        return true;
      }
    }
  } catch {
    if (typeof assignment.notes === "string" && (
      assignment.notes.includes("_setupCompletedAt") ||
      assignment.notes.includes("_setupElapsedSeconds") ||
      assignment.notes.includes("Setup complete") ||
      assignment.notes.includes('"setup_completed":true')
    )) {
      return true;
    }
  }

  const job = assignment.job as any;
  if (job?.actual_operation_start_time || job?.setup_completed || job?.status === "running" || job?.status === "completed") {
    return true;
  }

  return false;
}

export const firstOffController = {
  /**
   * List First-Off items (pending by default, or filtered by ?status=)
   */
  async list(req: Request, res: Response) {
    try {
      const statusFilter = req.query.status as string | undefined;
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

      const qb = assignmentRepo
        .createQueryBuilder("assignment")
        .innerJoinAndSelect("assignment.job", "job")
        .leftJoinAndSelect("job.parentJob", "parentJob")
        .leftJoinAndSelect("job.item", "soItem")
        .leftJoinAndSelect("soItem.salesOrder", "salesOrder")
        .leftJoinAndSelect("assignment.machine", "machine")
        .where("(assignment.firstOffRequired = :req OR job.first_off_required = :req)", { req: true });

      if (statusFilter === "pending" || !statusFilter) {
        // Only explicit pending first-offs where setup is finished (ready for admin sign-off).
        qb.andWhere("assignment.firstOffStatus = 'pending'");
        qb.andWhere("assignment.schedulingStatus NOT IN ('completed', 'cancelled')");
      } else if (statusFilter === "rejected") {
        qb.andWhere("assignment.schedulingStatus NOT IN ('completed', 'cancelled')");
        const { isFoRunPieceRuleEnabled } = await import("../config/foRunPieceRule");
        if (isFoRunPieceRuleEnabled()) {
          qb.andWhere(
            "(assignment.firstOffStatus = 'rejected' OR (assignment.foAttemptCount > 0 AND assignment.schedulingStatus = 'setup_pending'))"
          );
        } else {
          qb.andWhere("assignment.firstOffStatus = 'rejected'");
        }
      } else if (statusFilter !== "all") {
        qb.andWhere("assignment.firstOffStatus = :st", { st: statusFilter });
      }

      qb.orderBy("assignment.updatedAt", "DESC");

      const assignments = await qb.getMany();

      const itemIds = Array.from(
        new Set(assignments.map((a) => a.job?.item?.id).filter((id): id is number => !!id))
      );
      const productionByItemId = new Map<number, SalesOrderItemJob>();
      if (itemIds.length > 0) {
        const productionJobs = await AppDataSource.getRepository(SalesOrderItemJob).find({
          where: { item: { id: In(itemIds) }, job_type: "Production" },
          relations: ["item"],
          order: { id: "ASC" },
        });
        for (const pj of productionJobs) {
          const iid = pj.item?.id;
          if (iid && !productionByItemId.has(iid)) productionByItemId.set(iid, pj);
        }
      }

      const userIds = Array.from(
        new Set(
          assignments
            .map((a) => a.firstOffApprovedByUserId || a.firstOffRejectedByUserId)
            .filter((id): id is number => typeof id === "number" && id > 0)
        )
      );

      const userMap = new Map<number, string>();
      if (userIds.length > 0) {
        try {
          const userRepo = AppDataSource.getRepository(User);
          const users = await userRepo.find({ where: { id: In(userIds) } });
          users.forEach((u) => {
            const displayName = u.fullName || u.email || (u.role ? u.role.charAt(0).toUpperCase() + u.role.slice(1) : "Director");
            userMap.set(u.id, displayName);
          });
        } catch {
          /* ignore */
        }
      }

      const enriched = assignments.map((a) => {
        const isDone = isAssignmentSetupCompleted(a);
        const resolvedApprover =
          (a.firstOffApprovedByUserId && userMap.get(a.firstOffApprovedByUserId)) ||
          (a.firstOffApprovedByName && a.firstOffApprovedByName !== "Admin" ? a.firstOffApprovedByName : null) ||
          (a.firstOffApprovedByUserId ? userMap.get(a.firstOffApprovedByUserId) : null) ||
          "Director";

        const resolvedRejecter =
          (a.firstOffRejectedByUserId && userMap.get(a.firstOffRejectedByUserId)) ||
          (a.firstOffRejectedByName && a.firstOffRejectedByName !== "Admin" ? a.firstOffRejectedByName : null) ||
          "Director";

        const fo = resolveAssignmentFirstOff({
          firstOffRequired: a.firstOffRequired,
          firstOffDurationMinutes: a.firstOffDurationMinutes,
          firstOffCost: a.firstOffCost,
          firstOffStatus: a.firstOffStatus,
          schedulingStatus: a.schedulingStatus,
          job: a.job,
        });

        const productionParent =
          a.job?.parentJob?.job_type === "Production"
            ? a.job.parentJob
            : a.job?.item?.id
              ? productionByItemId.get(a.job.item.id) ?? null
              : null;

        const operationSequence = RoutingService.extractSequenceFromNotes(a.job?.job_notes);
        const displayJobLabel = a.job
          ? buildOperationJobDisplayLabel(a.job, productionParent)
          : `Assignment #${a.id}`;

        return {
          ...a,
          operation_sequence: operationSequence,
          production_job_id: productionParent?.id ?? null,
          parent_job_number: productionParent?.job_number ?? null,
          display_job_label: displayJobLabel,
          job: a.job
            ? {
                ...a.job,
                parent_job_id: a.job.parentJobId ?? productionParent?.id ?? null,
                parent_job_number: productionParent?.job_number ?? null,
                operation_sequence: operationSequence,
                display_job_label: displayJobLabel,
              }
            : a.job,
          firstOffDurationMinutes: fo.durationMinutes,
          first_off_duration_minutes: fo.durationMinutes,
          firstOffCost: fo.cost,
          first_off_cost: fo.cost,
          firstOffApprovedByName: a.firstOffStatus === "approved" ? resolvedApprover : a.firstOffApprovedByName,
          first_off_approved_by_name: a.firstOffStatus === "approved" ? resolvedApprover : a.firstOffApprovedByName,
          firstOffRejectedByName: a.firstOffStatus === "rejected" ? resolvedRejecter : a.firstOffRejectedByName,
          first_off_rejected_by_name: a.firstOffStatus === "rejected" ? resolvedRejecter : a.firstOffRejectedByName,
          setup_completed: isDone,
          setupCompleted: isDone,
          ...foRunPieceRuleApiFields(a),
        };
      });

      const data =
        statusFilter === "pending" || !statusFilter
          ? enriched.filter((a) => a.setup_completed)
          : enriched;

      return res.json({
        ok: true,
        data,
        count: data.length,
      });
    } catch (err: any) {
      console.error("[FirstOff] Error listing First-Offs:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to list First-Offs" });
    }
  },

  /**
   * Get counts of First-Offs by status (for notification badges)
   */
  async getCounts(_req: Request, res: Response) {
    try {
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const pendingCandidates = await assignmentRepo
        .createQueryBuilder("assignment")
        .innerJoinAndSelect("assignment.job", "job")
        .where("(assignment.firstOffRequired = true OR job.first_off_required = true)")
        .andWhere("assignment.firstOffStatus = 'pending'")
        .andWhere("assignment.schedulingStatus NOT IN ('completed', 'cancelled')")
        .getMany();
      const pendingCount = pendingCandidates.filter((a) => isAssignmentSetupCompleted(a)).length;

      const approvedCount = await assignmentRepo
        .createQueryBuilder("assignment")
        .innerJoin("assignment.job", "job")
        .where("(assignment.firstOffRequired = true OR job.first_off_required = true)")
        .andWhere("assignment.firstOffStatus = 'approved'")
        .getCount();

      const { isFoRunPieceRuleEnabled } = await import("../config/foRunPieceRule");
      const rejectedQb = assignmentRepo
        .createQueryBuilder("assignment")
        .innerJoin("assignment.job", "job")
        .where("(assignment.firstOffRequired = true OR job.first_off_required = true)")
        .andWhere("assignment.schedulingStatus NOT IN ('completed', 'cancelled')");
      if (isFoRunPieceRuleEnabled()) {
        rejectedQb.andWhere(
          "(assignment.firstOffStatus = 'rejected' OR (assignment.foAttemptCount > 0 AND assignment.schedulingStatus = 'setup_pending'))"
        );
      } else {
        rejectedQb.andWhere("assignment.firstOffStatus = 'rejected'");
      }
      const rejectedCount = await rejectedQb.getCount();

      return res.json({
        ok: true,
        counts: {
          pending: pendingCount,
          approved: approvedCount,
          rejected: rejectedCount,
          total: pendingCount + approvedCount + rejectedCount,
        },
        fo_run_piece_rule_enabled: isFoRunPieceRuleEnabled(),
      });
    } catch (err: any) {
      console.error("[FirstOff] Error getting counts:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /**
   * Approve a First-Off inspection
   * Allowed for Admin, Director, or another machinist (who did not perform setup)
   */
  async approve(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      if (!assignmentId || isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine", "job.item"],
      });

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      // STRICT CHECK: Can only approve when setup has been completed
      const isSetupDone = isAssignmentSetupCompleted(assignment);

      if (!isSetupDone) {
        return res.status(400).json({
          ok: false,
          message: "Setup is not completed yet. The machinist must finish machine setup before First-Off inspection can be approved.",
        });
      }

      const actorId = (req as any).userId || (req as any).session?.user?.id || (req as any).user?.id;
      if (!actorId) {
        return res.status(401).json({ ok: false, message: "Authentication required" });
      }

      const actor = await loadUserForWorkflowCheck(Number(actorId));
      const foCheck = await canPerformFirstOffInspection({
        userId: actor.id,
        userRole: actor.role,
        alsoMachinistApproved: actor.alsoMachinistApproved,
        assignment,
      });
      if (!foCheck.allowed) {
        return res.status(403).json({ ok: false, message: foCheck.reason || "Not permitted to approve First-Off." });
      }

      const { notes } = req.body;
      const user = await getCurrentUserInfo(req);

      assignment.firstOffStatus = "approved";
      assignment.firstOffApprovedByUserId = user.id;
      assignment.firstOffApprovedByName = user.name;
      assignment.firstOffApprovedAt = new Date();
      if (notes) {
        assignment.firstOffNotes = String(notes).trim();
      }

      if (assignment.job?.id) {
        const { healSetupPieceCreditIfDue } = await import("../services/foRunPieceCreditService");
        const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
        const opJob = await jobRepo.findOne({ where: { id: assignment.job.id } });
        if (opJob && (await healSetupPieceCreditIfDue(assignment, opJob))) {
          await jobRepo.save(opJob);
          assignment.job = opJob;
        }
      }

      await assignmentRepo.save(assignment);

      try {
        const { TaskCompletionService } = await import("../services/taskCompletionService");
        await TaskCompletionService.tryAutoFinishZeroRunLabor(assignmentId, Number(actorId) || undefined);
      } catch (autoErr) {
        console.warn("[FirstOff] zero-run auto complete skipped:", autoErr);
      }

      // Notify the machinist who ran setup (and other directly involved operators)
      try {
        const notifRepo = AppDataSource.getRepository(Notification);
        const targetUserIds = new Set<number>();
        const activeOp = getActiveOperatorFromNotes(assignment.notes);
        if (activeOp.id) targetUserIds.add(activeOp.id);

        const meta = parseAssignmentNotes(assignment.notes);
        if (meta._setupCompletedByUserId) targetUserIds.add(Number(meta._setupCompletedByUserId));
        if (assignment.responsibleUserId) targetUserIds.add(assignment.responsibleUserId);

        if (targetUserIds.size === 0 && assignment.machine?.id) {
          const umRepo = AppDataSource.getRepository(UserMachine);
          const ums = await umRepo.find({
            where: { machine: { id: assignment.machine.id } },
            relations: ["user"],
          });
          ums.forEach((um) => {
            if (um.user?.id) targetUserIds.add(um.user.id);
          });
        }

        const jobRef = assignment.job?.job_number || assignment.job?.id || assignmentId;
        for (const targetUserId of targetUserIds) {
          if (targetUserId === user.id) continue;
          await notifRepo.save(
            notifRepo.create({
              userId: targetUserId,
              message: `First-Off APPROVED by ${user.name} for Job #${jobRef} on ${assignment.machine?.name || "Machine"}. You may now begin labor runtime.`,
              type: "first_off_approved",
              icon: "check-circle",
              meta: { assignmentId: assignment.id, jobId: assignment.job?.id },
              isRead: 0,
            })
          );
        }
      } catch (nErr) {
        console.warn("[FirstOff] Notification error:", nErr);
      }

      console.log(`[FirstOff] Assignment ${assignmentId} First-Off APPROVED by ${user.name} (${user.id})`);

      return res.json({
        ok: true,
        message: "First-Off inspection approved successfully. Machinist can now begin labor runtime.",
        data: assignment,
      });
    } catch (err: any) {
      console.error("[FirstOff] Error approving:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to approve First-Off" });
    }
  },

  /**
   * Reject a First-Off inspection
   * Allowed for Admin, Director, or another machinist (who did not perform setup)
   */
  async reject(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      if (!assignmentId || isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine", "job.item"],
      });

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const actorId = (req as any).userId || (req as any).session?.user?.id || (req as any).user?.id;
      if (!actorId) {
        return res.status(401).json({ ok: false, message: "Authentication required" });
      }

      const actor = await loadUserForWorkflowCheck(Number(actorId));
      const foCheck = await canPerformFirstOffInspection({
        userId: actor.id,
        userRole: actor.role,
        alsoMachinistApproved: actor.alsoMachinistApproved,
        assignment,
      });
      if (!foCheck.allowed) {
        return res.status(403).json({ ok: false, message: foCheck.reason || "Not permitted to reject First-Off." });
      }

      const { reason, notes } = req.body;
      const rejectionReason = reason || notes || "First-Off test did not pass inspection standards.";
      const user = await getCurrentUserInfo(req);

      const { isFoRunPieceRuleEnabled } = await import("../config/foRunPieceRule");
      const { applyFoRejectedRework } = await import("../services/foRunPieceCreditService");
      const foRequired = Boolean(
        assignment.firstOffRequired || assignment.job?.first_off_required
      );
      const useRework =
        isFoRunPieceRuleEnabled() &&
        foRequired &&
        assignment.job != null &&
        applyFoRejectedRework(assignment, assignment.job);

      if (!useRework) {
        assignment.firstOffStatus = "rejected";
        assignment.firstOffRejectedByUserId = user.id;
        assignment.firstOffRejectedByName = user.name;
        assignment.firstOffRejectedAt = new Date();
        assignment.firstOffNotes = String(rejectionReason).trim();
      } else {
        assignment.firstOffRejectedByUserId = user.id;
        assignment.firstOffRejectedByName = user.name;
        assignment.firstOffRejectedAt = new Date();
        assignment.firstOffNotes = String(rejectionReason).trim();
        if (assignment.job?.id) {
          await AppDataSource.getRepository(SalesOrderItemJob).save(assignment.job);
        }
      }

      await assignmentRepo.save(assignment);

      // Create notification for assigned machinist or responsible users
      try {
        const notifRepo = AppDataSource.getRepository(Notification);
        const targetUserIds = new Set<number>();
        if (assignment.responsibleUserId) targetUserIds.add(assignment.responsibleUserId);
        if ((assignment as any).userId) targetUserIds.add((assignment as any).userId);
        if ((assignment as any).operatorUserId) targetUserIds.add((assignment as any).operatorUserId);

        if (assignment.notes) {
          try {
            const meta = typeof assignment.notes === "string" ? JSON.parse(assignment.notes) : assignment.notes;
            if (meta?.activeOperatorId) targetUserIds.add(Number(meta.activeOperatorId));
            if (meta?._setupCompletedByUserId) targetUserIds.add(Number(meta._setupCompletedByUserId));
            if (meta?._foRejectedSetupByUserId) targetUserIds.add(Number(meta._foRejectedSetupByUserId));
            if (meta?.activeOperator?.id) targetUserIds.add(Number(meta.activeOperator.id));
          } catch {}
        }

        if (assignment.machine?.id) {
          try {
            const umRepo = AppDataSource.getRepository(UserMachine);
            const ums = await umRepo.find({ where: { machine: { id: assignment.machine.id } }, relations: ["user"] });
            ums.forEach((um) => {
              if (um.user?.id) targetUserIds.add(um.user.id);
            });
          } catch {}
        }

        if (targetUserIds.size === 0) {
          try {
            const userRepo = AppDataSource.getRepository(User);
            const machinists = await userRepo.find({ where: { role: "machinist" as any }, select: ["id"] });
            machinists.forEach((u) => targetUserIds.add(u.id));
          } catch {}
        }

        for (const targetUserId of targetUserIds) {
          await notifRepo.save(
            notifRepo.create({
              userId: targetUserId,
              message: `First-Off REJECTED by ${user.name} for Job #${assignment.job?.id || assignmentId}: "${rejectionReason}". Please adjust setup.`,
              type: "first_off_rejected",
              icon: "alert-triangle",
              meta: { assignmentId: assignment.id, jobId: assignment.job?.id },
            })
          );
        }
      } catch (nErr) {
        console.warn("[FirstOff] Notification error:", nErr);
      }

      console.log(`[FirstOff] Assignment ${assignmentId} First-Off REJECTED by ${user.name}: ${rejectionReason}`);

      return res.json({
        ok: true,
        message: "First-Off inspection rejected. Machinist notified to make adjustments.",
        data: assignment,
      });
    } catch (err: any) {
      console.error("[FirstOff] Error rejecting:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to reject First-Off" });
    }
  },

  /**
   * Machinist requests inspection or re-inspection
   */
  async requestInspection(req: Request, res: Response) {
    try {
      const assignmentId = Number(req.params.assignmentId);
      if (!assignmentId || isNaN(assignmentId)) {
        return res.status(400).json({ ok: false, message: "Invalid assignment ID" });
      }

      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const assignment = await assignmentRepo.findOne({
        where: { id: assignmentId },
        relations: ["job", "machine"],
      });

      if (!assignment) {
        return res.status(404).json({ ok: false, message: "Assignment not found" });
      }

      const user = await getCurrentUserInfo(req);

      assignment.firstOffRequired = true;
      assignment.firstOffStatus = "pending";
      assignment.firstOffNotes = req.body.notes ? String(req.body.notes).trim() : null;

      await assignmentRepo.save(assignment);

      // Notify all Admins and Directors
      try {
        const userRepo = AppDataSource.getRepository(User);
        const notifRepo = AppDataSource.getRepository(Notification);
        const admins = await userRepo.find({
          where: [{ role: "admin" as any }, { role: "director" as any }],
          select: ["id"],
        });
        for (const adm of admins) {
          await notifRepo.save(
            notifRepo.create({
              userId: adm.id,
              message: `First-Off Inspection Requested by ${user.name} for Job #${assignment.job?.id || assignmentId} on ${assignment.machine?.name || "Machine"}.`,
              type: "first_off_requested",
              icon: "alert-circle",
              meta: { assignmentId: assignment.id, jobId: assignment.job?.id },
            })
          );
        }
      } catch (nErr) {
        console.warn("[FirstOff] Notification error:", nErr);
      }

      console.log(`[FirstOff] Assignment ${assignmentId} inspection requested by ${user.name} (${user.id})`);

      return res.json({
        ok: true,
        message: "First-Off inspection requested. An Admin or Director will inspect the setup.",
        data: assignment,
      });
    } catch (err: any) {
      console.error("[FirstOff] Error requesting inspection:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};
