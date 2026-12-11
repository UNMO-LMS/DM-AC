import { Router } from "express";
import { machinesByUserIds } from "../controllers/employeeDetailController";
import {
  signup,
  login,
  loginPin,
  loginMachinist,
  loginMachinistTerminal,
  validatePin,
  forgotPassword,
  resetPassword,
  adminResetEmployeePassword,
  listEmployeeSessions,
  logoutEmployeeDevices,
  me,
  logout,
  refreshSession,
  approveAccount,
  rejectAccount,
  blockAccount,
  becomeMachinist,
  listMachinistRequests,
  approveMachinistRequest,
  rejectMachinistRequest,
  sendApprovalStatusEmail,
} from "../controllers/authController";
import { requireAuth } from "../middlewares/requireAuth";
import { attachUserRole, checkRouteAccess, requireRole } from "../middlewares/requireRole";
import { AppDataSource } from "../config/data-source";
import { In, Not, IsNull } from "typeorm";
import { hashPassword, comparePassword } from "../utils/hash";
import crypto from "crypto";
import { assertUserUniqueness } from "../services/userUniquenessService";
import { syncUserOrgRoleId } from "../services/syncUserOrgRole";
import { recordUserRoleChange } from "../services/userRoleHistoryService";
import { User } from "../entity/User";
import { UserMachine } from "../entity/UserMachine";
import { QualityInspection } from "../entity/QualityInspection";
import { Notification } from "../entity/Notification";
import { UsageTrackingService } from "../services/usageTrackingService";
import { getEmployeeReportPdf } from "../controllers/employeeReportController";
import { notifyAllStaff } from "../services/teamOpsService";
import { writeSecurityAudit } from "../services/securityAuditService";
import { UserRoleHistory } from "../entity/UserRoleHistory";

const router = Router();

function roleLabel(role?: string | null, alsoMachinist?: boolean): string {
  const base =
    role === "director"
      ? "Director"
      : role === "admin"
        ? "Admin"
        : role === "machinist"
          ? "Machinist"
          : role === "accountant"
            ? "Accountant"
            : role || "Staff";
  if (alsoMachinist && (role === "admin" || role === "director")) {
    return `${base} & Machinist`;
  }
  return base;
}

router.post("/signup", signup);
router.post("/login", login);
router.post("/login-pin", loginPin);
router.post("/login-machinist", loginMachinist);
router.post("/login-machinist-terminal", loginMachinistTerminal);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.get("/approve", approveAccount);
router.get("/reject", rejectAccount);
router.get("/block", blockAccount);
router.get("/me", requireAuth, attachUserRole, checkRouteAccess, me);
router.post("/refresh", requireAuth, refreshSession);
router.post("/logout", requireAuth, attachUserRole, checkRouteAccess, logout);
router.post("/validate-pin", requireAuth, attachUserRole, checkRouteAccess, requireRole(["admin", "director"]), validatePin);
router.post("/become-machinist", requireAuth, attachUserRole, checkRouteAccess, requireRole(["admin", "director"]), becomeMachinist);
router.get("/machinist-requests", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director"]), listMachinistRequests);
router.post("/machinist-requests/:id/approve", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director"]), approveMachinistRequest);
router.post("/machinist-requests/:id/reject", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director"]), rejectMachinistRequest);

router.get("/all", requireAuth, attachUserRole, checkRouteAccess, async (req, res) => {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const users = await userRepo.find({
      select: ["id", "fullName", "email", "designation", "role", "approvalStatus", "createdAt", "profileImage", "avatarPresetId"],
      order: { fullName: "ASC" },
    });
    res.json({
      ok: true,
      users: users.map((u) => ({
        ...u,
        approvalStatus: u.approvalStatus || "approved",
      })),
    });
  } catch (err) {
    console.error("Load users error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director/Admin: list all employees with roles (includes alsoMachinistApprovedAt for dual-role display) */
router.post("/employees", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director", "admin"]), async (req, res) => {
  try {
    const { fullName, email, password, confirmPassword, role, pin, machineIds, designation } = req.body;
    if (!fullName || !email) {
      return res.status(400).json({ ok: false, message: "Name and email are required" });
    }
    const selectedRole = String(role || "admin");
    const validRoles = ["director", "admin", "accountant", "machinist"];
    if (!validRoles.includes(selectedRole)) {
      return res.status(400).json({ ok: false, message: "Invalid role" });
    }

    const isMachinist = selectedRole === "machinist";
    if (!isMachinist) {
      if (!password || !confirmPassword) {
        return res.status(400).json({ ok: false, message: "Password and confirm password are required" });
      }
      if (password !== confirmPassword) {
        return res.status(400).json({ ok: false, message: "Passwords do not match" });
      }
    }

    if (selectedRole === "machinist" || selectedRole === "admin") {
      const pinStr = String(pin || "").trim();
      if (!/^[0-9]{4}$/.test(pinStr)) {
        return res.status(400).json({ ok: false, message: "PIN must be exactly 4 digits" });
      }
    }

    if (selectedRole === "machinist") {
      const machines = Array.isArray(machineIds) ? machineIds.map(Number).filter((id) => id > 0) : [];
      if (machines.length === 0) {
        return res.status(400).json({ ok: false, message: "Machinists must be assigned at least one machine" });
      }
    }

    const uniqueness = await assertUserUniqueness({
      email,
      fullName,
      password: isMachinist ? null : password,
      pin: selectedRole === "machinist" || selectedRole === "admin" ? String(pin || "").trim() : null,
    });
    if (uniqueness.ok === false) {
      return res.status(uniqueness.status).json({ ok: false, message: uniqueness.message });
    }

    const userRepo = AppDataSource.getRepository(User);

    const passwordHash = isMachinist
      ? await hashPassword(crypto.randomBytes(32).toString("hex"))
      : await hashPassword(password);

    const pinHash = selectedRole === "machinist" || selectedRole === "admin"
      ? await hashPassword(String(pin || "").trim())
      : null;

    const newUser = userRepo.create({
      fullName: String(fullName).trim(),
      email: String(email).trim().toLowerCase(),
      passwordHash,
      role: selectedRole as "director" | "admin" | "accountant" | "machinist",
      designation: designation ? String(designation).trim() : undefined,
      pinHash,
      approvalStatus: "approved",
      approvalToken: null,
      approvedAt: new Date(),
    });
    await syncUserOrgRoleId(newUser);
    await userRepo.save(newUser);

    if (selectedRole === "machinist" && Array.isArray(machineIds)) {
      const umRepo = AppDataSource.getRepository(UserMachine);
      const mids = machineIds.map(Number).filter((id) => id > 0);
      for (const machineId of mids) {
        const um = umRepo.create({
          user: newUser,
          machine: { id: machineId } as any,
        });
        await umRepo.save(um);
      }
    }

    void notifyAllStaff(
      `${newUser.fullName} was added to the team as ${roleLabel(selectedRole)}.`,
      "member_added",
      { userId: newUser.id, fullName: newUser.fullName, role: newUser.role, alsoMachinistApproved: false }
    ).catch((err) => console.error("[Users] create notify failed:", err));

    res.json({ ok: true, message: "Employee created successfully", user: { id: newUser.id, approvalStatus: newUser.approvalStatus } });
  } catch (err) {
    console.error("Create employee error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

router.get(
  "/employees/report.pdf",
  requireAuth,
  attachUserRole,
  checkRouteAccess,
  getEmployeeReportPdf
);

router.get("/employees", requireAuth, attachUserRole, checkRouteAccess, async (req, res) => {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const users = await userRepo.find({
      select: [
        "id",
        "fullName",
        "email",
        "designation",
        "role",
        "approvalStatus",
        "alsoMachinistApprovedAt",
        "profileImage",
        "avatarPresetId",
        "createdAt",
        "updatedAt",
        "lastSeenAt",
      ],
      order: { fullName: "ASC" },
    });
    const lastMap = await UsageTrackingService.getLastActivityMap(users.map((u) => u.id));
    const machineMap = await machinesByUserIds(users.map((u) => u.id));
    const toIso = (v: Date | string | null | undefined) => {
      if (!v) return null;
      const d = v instanceof Date ? v : new Date(v);
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    };
    const employees = users.map((u) => {
      let img = u.profileImage;
      if (img && typeof img === "string" && img.startsWith("/") && u.updatedAt) {
        const v = new Date(u.updatedAt).getTime();
        if (Number.isFinite(v)) {
          img = `${img}${img.includes("?") ? "&" : "?"}v=${v}`;
        }
      }
      const t1 = u.lastSeenAt ? new Date(u.lastSeenAt).getTime() : 0;
      const t2 = lastMap.get(u.id) ? new Date(lastMap.get(u.id)!).getTime() : 0;
      const maxTime = Math.max(t1, t2);
      const computedActivity = maxTime > 0 ? new Date(maxTime) : null;

      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        designation: u.designation,
        role: u.role,
        profileImage: img,
        avatarPresetId: u.avatarPresetId,
        approvalStatus: u.approvalStatus || "approved",
        alsoMachinistApprovedAt: u.alsoMachinistApprovedAt,
        createdAt: toIso(u.createdAt),
        lastActivityAt: toIso(computedActivity),
        assignedMachines: machineMap.get(u.id) || [],
      };
    });
    res.json({ ok: true, employees });
  } catch (err) {
    console.error("Load employees error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

router.get("/employees/role-history", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director", "admin"]), async (req, res) => {
  try {
    const historyRepo = AppDataSource.getRepository(UserRoleHistory);
    const rows = await historyRepo.find({
      order: { changedAt: "DESC" },
    });

    const userIds = Array.from(new Set(rows.map((row) => row.userId).filter(Boolean)));
    const actorIds = Array.from(new Set(rows.map((row) => row.changedByUserId).filter((id): id is number => !!id)));

    const userRepo = AppDataSource.getRepository(User);
    const users = userIds.length > 0 || actorIds.length > 0
      ? await userRepo.find({
        where: { id: In([...userIds, ...actorIds]) },
        select: ["id", "fullName"],
      })
      : [];

    const nameMap = new Map<number, string>();
    for (const u of users) {
      nameMap.set(u.id, u.fullName);
    }

    const history = rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      userName: nameMap.get(row.userId) || `Employee #${row.userId}`,
      oldRole: row.oldRole,
      newRole: row.newRole,
      changedByUserId: row.changedByUserId ?? null,
      changedByName: row.changedByUserId ? nameMap.get(row.changedByUserId) ?? null : null,
      changedAt: row.changedAt ? new Date(row.changedAt).toISOString() : null,
    }));

    res.json({ ok: true, history });
  } catch (err) {
    console.error("Load employee role history error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director and Admin: update user role and alsoMachinistApproved option */
router.put("/employees/:id/role", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director", "admin"]), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { role, alsoMachinistApproved, machineIds } = req.body;
    const validRoles = ["director", "admin", "accountant", "machinist"];
    if (!role || !validRoles.includes(role)) {
      return res.status(400).json({ ok: false, message: "Invalid role" });
    }
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });

    const actorRole = String((req as any).userRole || "").toLowerCase();
    if (role === "director" && user.role !== "director" && actorRole !== "director") {
      return res.status(403).json({
        ok: false,
        message: "Only directors can promote a user to the Director role.",
      });
    }

    const prevRole = user.role;
    const prevAlso = !!user.alsoMachinistApprovedAt;
    user.role = role as "director" | "admin" | "accountant" | "machinist";

    if (role === "machinist") {
      user.alsoMachinistApprovedAt = null;
    } else if (alsoMachinistApproved !== undefined) {
      user.alsoMachinistApprovedAt = alsoMachinistApproved ? new Date() : null;
    }

    const prevRoleLabel = roleLabel(prevRole, prevAlso);

    // If demoting off director, clear Director job title so hierarchy/org role stay consistent
    if (role !== "director" && (user.designation || "").trim().toLowerCase() === "director") {
      user.designation = role === "machinist" ? "Operator" : "Accounts and Admin";
    }
    if (role === "director" && !(user.designation || "").trim()) {
      user.designation = "Director";
    }

    await syncUserOrgRoleId(user);
    await userRepo.save(user);

    if ((role === "machinist" || alsoMachinistApproved) && Array.isArray(machineIds)) {
      const umRepo = AppDataSource.getRepository(UserMachine);
      const mids = machineIds.map(Number).filter((id) => id > 0);
      
      // Delete existing assignments for this user
      await umRepo.delete({ user: { id: user.id } });
      
      // Save new assignments
      for (const machineId of mids) {
        const um = umRepo.create({
          user: user,
          machine: { id: machineId } as any,
        });
        await umRepo.save(um);
      }
    }

    const nextAlso = !!user.alsoMachinistApprovedAt;
    const nextRoleLabel = roleLabel(user.role, nextAlso);
    if (prevRole !== user.role || prevAlso !== nextAlso) {
      const actorId = (req as any).userId as number | undefined;
      void notifyAllStaff(
        `${user.fullName}'s role was changed to ${nextRoleLabel}.`,
        "role_change",
        {
          userId: user.id,
          fullName: user.fullName,
          previousRole: prevRole,
          role: user.role,
          alsoMachinistApproved: nextAlso,
          actorId: actorId ?? null,
        }
      ).catch((err) => console.error("[Users] role change notify failed:", err));
      void writeSecurityAudit({
        action: "role_change",
        message: `${user.fullName}: ${prevRoleLabel} → ${nextRoleLabel}`,
        actorUserId: actorId ?? null,
        targetUserId: user.id,
        meta: {
          previousRole: prevRole,
          previousAlsoMachinist: prevAlso,
          role: user.role,
          alsoMachinistApproved: nextAlso,
        },
        req,
      });
    }

    await recordUserRoleChange({
      userId: user.id,
      oldRole: prevRoleLabel,
      newRole: nextRoleLabel,
      changedByUserId: (req as any).userId ?? null,
    });

    res.json({ ok: true, user: { id: user.id, role: user.role, alsoMachinistApprovedAt: user.alsoMachinistApprovedAt, orgRoleId: user.orgRoleId, designation: user.designation } });
  } catch (err) {
    console.error("Update role error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Line Manager / Director / Admin: request delete user (soft delete) */
router.delete("/employees/:id", requireAuth, attachUserRole, checkRouteAccess, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const currentUserId = (req as any).userId;
    if (id === currentUserId) {
      return res.status(400).json({ ok: false, message: "Cannot delete yourself" });
    }
    const userRepo = AppDataSource.getRepository(User);

    const user = await userRepo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });

    const actorRole = String((req as any).userRole || "");
    
    // Check hierarchy: only line manager or director/admin can delete
    if (actorRole !== "director" && actorRole !== "admin" && user.managerId !== currentUserId) {
      return res.status(403).json({ ok: false, message: "Only the direct line manager, an admin, or a director can delete this employee." });
    }

    if (user.role === "director" && actorRole !== "director") {
      return res.status(403).json({ ok: false, message: "Admins and Managers cannot delete a Director." });
    }

    // Instead of hard deleting, we mark for director approval (employee keeps access until then)
    user.deletionRequestedBy = currentUserId;
    user.deletionRequestedAt = new Date();
    await userRepo.save(user); 

    res.json({ ok: true, message: "Employee marked for deletion. Awaiting final director approval." });
  } catch (err) {
    console.error("Delete user error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director: list pending deletions */
router.get("/employees/pending-deletions", requireAuth, attachUserRole, requireRole(["director", "admin"]), async (req, res) => {
  try {
    const userRepo = AppDataSource.getRepository(User);

    // Fetch users that have a deletion request
    const allUsers = await userRepo.find();
    const deletedUsers = allUsers.filter(u => u.deletionRequestedAt !== null);

    // Get names of the requesters
    const requesterIds = [...new Set(deletedUsers.map(u => u.deletionRequestedBy).filter(Boolean))] as number[];
    const requesters = requesterIds.length > 0 ? await userRepo.find({ where: requesterIds.map(id => ({ id })) }) : [];
    const requesterMap = new Map(requesters.map(r => [r.id, r.fullName]));

    const results = deletedUsers.map(u => ({
      ...u,
      deletionRequestedByName: u.deletionRequestedBy ? requesterMap.get(u.deletionRequestedBy) || "Unknown" : "Unknown",
    }));

    res.json({ ok: true, employees: results });
  } catch (err) {
    console.error("List pending deletions error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director: approve permanent deletion */
router.post("/employees/:id/approve-deletion", requireAuth, attachUserRole, requireRole(["director"]), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userRepo = AppDataSource.getRepository(User);
    const qiRepo = AppDataSource.getRepository(QualityInspection);
    const noteRepo = AppDataSource.getRepository(Notification);

    const user = await userRepo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });

    // Programmatic cleanup for tables without CASCADE DELETE
    await qiRepo.update({ inspectedByUserId: id }, { inspectedByUser: null, inspectedByUserId: null });
    await noteRepo.delete({ userId: id });

    // Permanent hard delete
    await userRepo.remove(user);
    res.json({ ok: true, message: "Employee permanently deleted." });
  } catch (err) {
    console.error("Approve deletion error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director: reject deletion (restore) */
router.post("/employees/:id/reject-deletion", requireAuth, attachUserRole, requireRole(["director"]), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userRepo = AppDataSource.getRepository(User);

    const user = await userRepo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });

    user.deletionRequestedBy = null;
    user.deletionRequestedAt = null;
    await userRepo.save(user); // Clear fields

    res.json({ ok: true, message: "Employee deletion request rejected. Employee restored successfully." });
  } catch (err) {
    console.error("Reject deletion error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director/Admin: block user */
router.post("/employees/:id/block", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director", "admin"]), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const currentUserId = (req as any).userId;
    if (id === currentUserId) {
      return res.status(400).json({ ok: false, message: "Cannot block yourself" });
    }
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });

    const actorRole = String((req as any).userRole || "");
    if (user.role === "director" && actorRole !== "director") {
      return res.status(403).json({ ok: false, message: "Admins and Managers cannot block a Director." });
    }
    user.approvalStatus = "blocked";
    user.approvalToken = null;
    user.blockedAt = new Date();
    await userRepo.save(user);
    res.json({ ok: true, message: "User blocked", approvalStatus: "blocked" as const });
  } catch (err) {
    console.error("Block user error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director/Admin: approve user (direct change - no pending) */
router.post("/employees/:id/approve", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director", "admin"]), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });
    user.approvalStatus = "approved";
    user.approvalToken = null;
    user.approvedAt = new Date();
    user.rejectedAt = null;
    user.blockedAt = null;
    await userRepo.save(user);
    void notifyAllStaff(
      `${user.fullName} was added to the team as ${roleLabel(user.role, !!user.alsoMachinistApprovedAt)}.`,
      "member_added",
      {
        userId: user.id,
        fullName: user.fullName,
        role: user.role,
        alsoMachinistApproved: !!user.alsoMachinistApprovedAt,
      }
    ).catch((err) => console.error("[Users] member approve notify failed:", err));
    void sendApprovalStatusEmail(user, "approved").catch((err) => console.error("Failed to send approval email:", err));
    
    res.json({ ok: true, message: "User approved", approvalStatus: "approved" as const });
  } catch (err) {
    console.error("Approve user error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director/Admin: reject a pending signup */
router.post("/employees/:id/reject", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director", "admin"]), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });
    user.approvalStatus = "rejected";
    user.approvalToken = null;
    user.rejectedAt = new Date();
    await userRepo.save(user);
    void sendApprovalStatusEmail(user, "rejected").catch((err) => console.error("Failed to send rejection email:", err));
    res.json({ ok: true, message: "User rejected", approvalStatus: "rejected" as const });
  } catch (err) {
    console.error("Reject user error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director/Admin: unblock user */
router.post("/employees/:id/unblock", requireAuth, attachUserRole, checkRouteAccess, requireRole(["director", "admin"]), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });
    user.approvalStatus = "approved";
    user.approvalToken = null;
    user.blockedAt = null;
    await userRepo.save(user);
    res.json({ ok: true, message: "User unblocked", approvalStatus: "approved" as const });
  } catch (err) {
    console.error("Unblock user error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/** Director: set a permanent employee password (notifies the employee). Admin/director: email reset link. */
router.post(
  "/employees/:id/reset-password",
  requireAuth,
  attachUserRole,
  checkRouteAccess,
  requireRole(["admin", "director"]),
  adminResetEmployeePassword
);

/** List login devices / sessions for an employee (self or admin/director). */
router.get(
  "/employees/:id/sessions",
  requireAuth,
  attachUserRole,
  checkRouteAccess,
  listEmployeeSessions
);

/** Force logout all devices for an employee (bumps session_version). */
router.post(
  "/employees/:id/logout-devices",
  requireAuth,
  attachUserRole,
  checkRouteAccess,
  logoutEmployeeDevices
);

export default router;
