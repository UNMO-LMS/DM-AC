import { Request, Response } from "express";
import path from "path";
import fs from "fs";
import multer from "multer";
import { AppDataSource } from "../config/data-source";
import { EmployeePayslip } from "../entity/EmployeePayslip";
import { User } from "../entity/User";
import { TeamOpsService, notifyUser } from "../services/teamOpsService";
import {
  listPendingMachineAssignmentRequests,
  reviewMachineAssignmentRequest,
} from "../services/machineAssignmentRequestService";
import { getUploadsRoot } from "../utils/uploadsPath";

const uploadDir = path.join(getUploadsRoot(), "payslips");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/\s+/g, "_")}`),
});

export const payslipUpload = multer({
  storage,
  limits: { fileSize: 12 * 1024 * 1024 },
});

import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { parseAssignmentNotes } from "../services/schedulingAssignmentMeta";
import { machinistPortalController } from "./machinistPortalController";
import {
  listPendingOperationTimeApprovals,
  reviewOperationTimeApproval as applyOperationTimeApprovalReview,
} from "../services/operationTimeApprovalService";

export async function getTeamApprovals(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    const [pending, pendingOvertime, pendingMachines, pendingProfileChanges, pendingOperationTimes] =
      await Promise.all([
      TeamOpsService.listPendingApprovals(userId, role),
      TeamOpsService.listPendingOvertime(userId, role),
      listPendingMachineAssignmentRequests(userId),
      TeamOpsService.listPendingProfileChanges(userId, role),
      listPendingOperationTimeApprovals(userId, role),
    ]);

    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const toolAssignments = await assignmentRepo
      .createQueryBuilder("a")
      .leftJoinAndSelect("a.job", "job")
      .leftJoinAndSelect("a.machine", "machine")
      .where("a.notes LIKE :pendingKey", { pendingKey: '%"_pendingToolResolutionRequest"%' })
      .getMany();

    const pendingToolResolutions: any[] = [];
    for (const a of toolAssignments) {
      const meta = parseAssignmentNotes(a.notes);
      const reqMeta = meta._pendingToolResolutionRequest as any;
      if (reqMeta && reqMeta.status === "pending_admin_approval") {
        pendingToolResolutions.push({
          assignmentId: a.id,
          jobId: a.job?.parentJobId || a.job?.id || a.id,
          jobNumber: a.job?.job_number || `#${a.job?.id}`,
          operationName: (a as any).operationName || (a.job as any)?.operation_name || "Operation",
          machineName: a.machine?.name || "Machine",
          toolName: reqMeta.toolName,
          requestedByUserId: reqMeta.requestedByUserId,
          requestedByName: reqMeta.requestedByName,
          requestedAt: reqMeta.requestedAt,
          resolutionNotes: reqMeta.resolutionNotes,
        });
      }
    }

    return res.json({
      ok: true,
      pending,
      pendingOvertime,
      pendingMachines,
      pendingToolResolutions,
      pendingProfileChanges,
      pendingOperationTimes,
    });
  } catch (err: any) {
    console.error("[TeamOps] approvals error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load approvals" });
  }
}

export async function reviewToolResolutionApproval(req: Request, res: Response) {
  try {
    const assignmentId = Number(req.params.id);
    const userId = Number((req as any).userId);
    const { replacementNotes } = req.body;
    return await machinistPortalController.resolveToolBreakageBlock(
      { params: { id: String(assignmentId) }, user: { id: userId }, body: { replacementNotes } } as any,
      res
    );
  } catch (err: any) {
    console.error("[TeamOps] reviewToolResolutionApproval error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to approve tool resolution" });
  }
}

export async function reviewOperationTimeApproval(req: Request, res: Response) {
  try {
    const assignmentId = Number(req.params.assignmentId);
    const appealId = String(req.params.appealId || "");
    const status = String(req.body?.status || "").toLowerCase();
    const userId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    if (!appealId || (status !== "approved" && status !== "rejected")) {
      return res.status(400).json({ ok: false, message: "status must be approved or rejected" });
    }
    await applyOperationTimeApprovalReview({
      assignmentId,
      appealId,
      approved: status === "approved",
      reviewerId: userId,
      reviewerRole: role,
    });
    return res.json({
      ok: true,
      message: status === "approved" ? "Reported time approved" : "Planned time applied",
    });
  } catch (err: any) {
    const code = err?.status || 500;
    console.error("[TeamOps] reviewOperationTimeApproval error:", err);
    return res.status(code).json({ ok: false, message: err.message || "Failed to review time" });
  }
}

export async function getTeamLeaveRecords(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    const records = await TeamOpsService.listLeaveRecords(userId, role);
    return res.json({ ok: true, records });
  } catch (err: any) {
    console.error("[TeamOps] leave records error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load leave records" });
  }
}

export async function getTeamWeeklyHours(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    const report = await TeamOpsService.weeklyHoursReport(userId, role);
    return res.json({ ok: true, ...report });
  } catch (err: any) {
    console.error("[TeamOps] weekly hours error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load hours" });
  }
}

export async function listTeamPayslips(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    const payslips = await TeamOpsService.listPayslips(userId, role);
    return res.json({ ok: true, payslips });
  } catch (err: any) {
    console.error("[TeamOps] payslips list error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load payslips" });
  }
}

export async function createTeamPayslip(req: Request, res: Response) {
  try {
    const actorId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    const targetUserId = Number(req.body?.userId || req.body?.user_id);
    if (!targetUserId) return res.status(400).json({ ok: false, message: "userId is required" });

    if (role !== "director" && role !== "admin") {
      const reports = await TeamOpsService.getHierarchyReportIds(actorId);
      if (!reports.includes(targetUserId)) {
        return res.status(403).json({
          ok: false,
          message: "You can only add payslips for people who report to you",
        });
      }
    }

    // Nobody generates their own payslip — only line manager / admin / director for others
    if (targetUserId === actorId) {
      return res.status(403).json({
        ok: false,
        message: "You cannot add a payslip for yourself. Your line manager adds payslip records.",
      });
    }

    const periodLabel = String(req.body?.periodLabel || req.body?.period_label || "").trim();
    if (!periodLabel) return res.status(400).json({ ok: false, message: "periodLabel is required" });

    const file = (req as any).file as Express.Multer.File | undefined;
    const fileUrl = file ? `/uploads/payslips/${file.filename}` : null;

    const repo = AppDataSource.getRepository(EmployeePayslip);
    const row = repo.create({
      userId: targetUserId,
      periodLabel,
      periodStart: req.body?.periodStart || req.body?.period_start || null,
      periodEnd: req.body?.periodEnd || req.body?.period_end || null,
      amount: req.body?.amount != null && req.body.amount !== "" ? String(req.body.amount) : null,
      currency: String(req.body?.currency || "GBP").slice(0, 8),
      fileUrl,
      notes: typeof req.body?.notes === "string" ? req.body.notes.trim() || null : null,
      uploadedBy: actorId,
    });
    const saved = await repo.save(row);

    const actor = await AppDataSource.getRepository(User).findOne({
      where: { id: actorId },
      select: ["fullName"],
    });
    if (targetUserId !== actorId) {
      await notifyUser(
        targetUserId,
        `A payslip (${periodLabel}) was added by ${actor?.fullName || "your manager"}`,
        "payslip",
        { payslipId: saved.id }
      );
    }

    return res.status(201).json({ ok: true, payslip: saved });
  } catch (err: any) {
    console.error("[TeamOps] create payslip error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to create payslip" });
  }
}

export async function getOvertimeHistory(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    const records = await TeamOpsService.listOvertimeHistory(userId, role);
    return res.json({ ok: true, records });
  } catch (err: any) {
    console.error("[TeamOps] overtime history error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load overtime history" });
  }
}

export async function reviewOvertime(req: Request, res: Response) {
  try {
    const actorId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    const id = Number(req.params.id);
    const status = String(req.body?.status || "").toLowerCase();
    if (!id || (status !== "approved" && status !== "rejected")) {
      return res.status(400).json({ ok: false, message: "Provide status: approved or rejected" });
    }
    const saved = await TeamOpsService.reviewOvertime(actorId, role, id, status as "approved" | "rejected");
    return res.json({
      ok: true,
      message: status === "approved" ? "Overtime approved" : "Overtime rejected",
      record: saved,
    });
  } catch (err: any) {
    console.error("[TeamOps] overtime review error:", err);
    const code = err?.status || 500;
    return res.status(code).json({ ok: false, message: err.message || "Failed to review overtime" });
  }
}

export async function reviewMachineAssignment(req: Request, res: Response) {
  try {
    const actorId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    const id = Number(req.params.id);
    const status = String(req.body?.status || "").toLowerCase();
    if (!id || (status !== "approved" && status !== "rejected")) {
      return res.status(400).json({ ok: false, message: "Provide status: approved or rejected" });
    }
    const saved = await reviewMachineAssignmentRequest(
      actorId,
      role,
      id,
      status as "approved" | "rejected"
    );
    return res.json({
      ok: true,
      message:
        status === "approved" ? "Machine assignment approved" : "Machine assignment rejected",
      record: saved,
    });
  } catch (err: any) {
    console.error("[TeamOps] machine assignment review error:", err);
    const code = err?.status || 500;
    return res.status(code).json({
      ok: false,
      message: err.message || "Failed to review machine assignment",
    });
  }
}

export async function downloadOvertimeCsv(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    const role = String((req as any).userRole || "admin");
    const records = await TeamOpsService.listOvertimeHistory(userId, role);
    const header = [
      "Employee",
      "Week Start",
      "Week End",
      "Week Label",
      "Contracted Hours",
      "Worked Hours",
      "Overtime Hours",
      "Status",
      "Approved/Rejected By",
      "Reviewed At",
    ];
    const escape = (v: unknown) => {
      const s = v == null ? "" : String(v);
      if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const lines = [
      header.join(","),
      ...records.map((r) =>
        [
          r.employeeName,
          r.weekStart,
          r.weekEnd,
          r.weekLabel,
          r.contractedHours,
          r.workedHours,
          r.overtimeHours,
          r.approvalStatus,
          r.reviewedByName || "",
          r.reviewedAt ? new Date(r.reviewedAt).toISOString() : "",
        ]
          .map(escape)
          .join(",")
      ),
    ];
    const csv = lines.join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="overtime-history-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    return res.send(csv);
  } catch (err: any) {
    console.error("[TeamOps] overtime csv error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to export CSV" });
  }
}
