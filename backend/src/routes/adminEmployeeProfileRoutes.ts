import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { EmployeeBreakTimeAudit } from "../entity/EmployeeBreakTimeAudit";
import { recordUserRoleChange } from "../services/userRoleHistoryService";
import { requireAuth } from "../middlewares/requireAuth";
import { attachUserRole, checkRouteAccess, requireRole } from "../middlewares/requireRole";
import { getUploadsRoot } from "../utils/uploadsPath";
import { syncUserOrgRoleId } from "../services/syncUserOrgRole";
import { assertUserUniqueness } from "../services/userUniquenessService";
import { TeamOpsService, notifyUser } from "../services/teamOpsService";

import { recordProfileFieldChanges } from "../services/userProfileHistoryService";
import { stampInitialsAvatarPreset } from "../utils/initialsAvatarColor";
import { UserProfileHistory } from "../entity/UserProfileHistory";

const router = Router();

const uploadDir = path.join(getUploadsRoot(), "profiles");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});

const upload = multer({ storage });

const auth = [requireAuth, attachUserRole, checkRouteAccess, requireRole(["director", "admin"])];
const breakAuth = [requireAuth, attachUserRole];

async function canEditBreakMinutes(
  actorId: number,
  actorRole: string,
  targetUserId: number
): Promise<boolean> {
  if (!actorId || !targetUserId) return false;
  if (actorRole === "director" || actorRole === "admin") return true;
  const reportIds = await TeamOpsService.getHierarchyReportIds(actorId);
  return reportIds.includes(targetUserId);
}

async function applyBreakMinutesChange(
  actorId: number,
  target: User,
  nextValue: number
): Promise<void> {
  const oldValue = Math.max(0, Number(target.breakMinutes ?? 0) || 0);
  const newValue = Math.max(0, Math.min(480, Math.round(nextValue)));
  if (oldValue === newValue) return;
  target.breakMinutes = newValue;
  await AppDataSource.getRepository(User).save(target);
  await AppDataSource.getRepository(EmployeeBreakTimeAudit).save(
    AppDataSource.getRepository(EmployeeBreakTimeAudit).create({
      changedByUserId: actorId,
      targetEmployeeId: target.id,
      oldValue,
      newValue,
    })
  );

  const actor = await AppDataSource.getRepository(User).findOne({
    where: { id: actorId },
    select: ["id", "fullName"],
  });
  const actorName = actor?.fullName?.trim() || "Someone";
  const targetName = target.fullName?.trim() || "employee";
  const sentence = `${actorName} updated break time for ${targetName} from ${oldValue} to ${newValue} minutes`;

  // Bell notification for the employee (and actor if different, so the change shows in-app)
  await notifyUser(target.id, sentence, "break_time", {
    targetEmployeeId: target.id,
    oldValue,
    newValue,
    changedByUserId: actorId,
  });
  if (actorId !== target.id) {
    await notifyUser(actorId, sentence, "break_time", {
      targetEmployeeId: target.id,
      oldValue,
      newValue,
      changedByUserId: actorId,
    });
  }
}

router.get("/employees/:id/profile", ...auth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ ok: false, message: "Invalid id" });

    const repo = AppDataSource.getRepository(User);
    const user = await repo.findOne({ where: { id } });

    if (!user) return res.status(404).json({ ok: false, message: "Employee not found" });
    res.json({ ok: true, user });
  } catch (err) {
    console.error("Admin employee profile get error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

router.post("/employees/:id/profile", ...auth, upload.single("profileImage"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ ok: false, message: "Invalid id" });

    const {
      fullName,
      designation,
      avatarPresetId,
      department,
      team,
      managerId,
      managerName,
      location,
      shiftLabel,
      managerNotes,
      emergencyContactName,
      emergencyContactPhone,
      reportingManagerName,
      reportingManagerPhone,
      skills,
      breakMinutes,
    } = req.body as any;
    const file = (req as any).file as Express.Multer.File | undefined;

    const repo = AppDataSource.getRepository(User);
    const user = await repo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "Employee not found" });

    const actorId = Number((req as any).userId) || 0;
    const actorRole = String((req as any).userRole || "");

    // 🔒 PROTECTION RULE: Admins or managers cannot edit a Director's profile.
    if (user.role === "director" && actorRole !== "director") {
      return res.status(403).json({
        ok: false,
        message: "Admins and Managers cannot edit a Director's profile.",
      });
    }

    const previousRole = user.role;
    const oldSnapshot = { ...user };

    if (fullName !== undefined) {
      const uniqueness = await assertUserUniqueness({
        fullName: String(fullName),
        excludeUserId: id,
      });
      if (uniqueness.ok === false) {
        return res.status(uniqueness.status).json({ ok: false, message: uniqueness.message });
      }
      user.fullName = String(fullName).trim();
    }
    if (designation !== undefined) {
      user.designation = String(designation);
      user.department = String(designation);
    }
    if (department !== undefined) user.department = String(department);
    if (team !== undefined) user.team = String(team);
    if (managerId !== undefined) user.managerId = managerId ? Number(managerId) : null as any;
    if (managerName !== undefined) user.managerName = String(managerName);
    if (location !== undefined) user.location = String(location);
    if (shiftLabel !== undefined) user.shiftLabel = String(shiftLabel);
    if (managerNotes !== undefined) user.managerNotes = String(managerNotes);
    if (emergencyContactName !== undefined) user.emergencyContactName = String(emergencyContactName);
    if (emergencyContactPhone !== undefined) user.emergencyContactPhone = String(emergencyContactPhone);
    if (reportingManagerName !== undefined) user.reportingManagerName = String(reportingManagerName);
    if (reportingManagerPhone !== undefined) user.reportingManagerPhone = String(reportingManagerPhone);
    if (skills !== undefined) user.skills = String(skills);

    if (avatarPresetId !== undefined) {
      user.avatarPresetId = avatarPresetId ? stampInitialsAvatarPreset(String(avatarPresetId), user.id) : null;
      if (user.avatarPresetId) {
        user.profileImage = null as any;
      }
    }

    if (file) {
      const uploadPath = `/uploads/profiles/${file.filename}`;
      if (user.profileImage && fs.existsSync(path.join(__dirname, "../..", user.profileImage))) {
        fs.unlinkSync(path.join(__dirname, "../..", user.profileImage));
      }
      user.profileImage = uploadPath;
      user.avatarPresetId = null;
    }

    if (designation !== undefined) {
      await syncUserOrgRoleId(user);
    }

    await repo.save(user);

    // Audit profile field changes
    const actorUser = actorId ? await repo.findOne({ where: { id: actorId }, select: ["fullName"] }) : null;
    await recordProfileFieldChanges({
      targetUserId: user.id,
      actorUserId: actorId || null,
      actorName: actorUser?.fullName || null,
      oldUser: oldSnapshot,
      newFields: req.body || {},
    });

    if (breakMinutes !== undefined && actorId) {
      await applyBreakMinutesChange(actorId, user, Number(breakMinutes));
    }

    await recordUserRoleChange({
      userId: user.id,
      oldRole: previousRole,
      newRole: user.role,
      changedByUserId: (req as any).userId ?? null,
    });

    const refreshed = await repo.findOne({ where: { id } });
    res.json({
      ok: true,
      user: refreshed || user,
    });
  } catch (err) {
    console.error("Admin employee profile update error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/**
 * Fetch detailed field-level edit history for an employee's profile
 */
router.get("/employees/:id/profile-history", ...auth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ ok: false, message: "Invalid id" });

    const historyRepo = AppDataSource.getRepository(UserProfileHistory);
    const history = await historyRepo.find({
      where: { userId: id },
      order: { changedAt: "DESC" },
      take: 100,
    });

    return res.json({ ok: true, history });
  } catch (err) {
    console.error("Fetch profile history error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});

/**
 * Line managers (and directors/admins) can set break minutes for anyone in their
 * downward reporting subtree. Employees can read their own via GET profile elsewhere.
 */
router.patch("/employees/:id/break-minutes", ...breakAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const actorId = Number((req as any).userId) || 0;
    const actorRole = String((req as any).userRole || "");
    const breakMinutes = Number((req.body as any)?.breakMinutes);

    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ ok: false, message: "Invalid id" });
    }
    if (!Number.isFinite(breakMinutes) || breakMinutes < 0) {
      return res.status(400).json({ ok: false, message: "breakMinutes must be a non-negative number" });
    }

    const allowed = await canEditBreakMinutes(actorId, actorRole, id);
    if (!allowed) {
      return res.status(403).json({ ok: false, message: "Not allowed to edit break time for this employee" });
    }

    const repo = AppDataSource.getRepository(User);
    const user = await repo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "Employee not found" });

    await applyBreakMinutesChange(actorId, user, breakMinutes);
    const refreshed = await repo.findOne({ where: { id } });
    return res.json({ ok: true, user: refreshed, breakMinutes: refreshed?.breakMinutes ?? 0 });
  } catch (err) {
    console.error("Break minutes update error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});

export default router;
