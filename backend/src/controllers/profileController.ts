import { Request, Response } from "express";
import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";
import { UserProfileHistory } from "../entity/UserProfileHistory";
import { UserProfileChangeRequest } from "../entity/UserProfileChangeRequest";
import { recordProfileFieldChanges } from "../services/userProfileHistoryService";
import path from "path";
import fs from "fs";
import { comparePassword, hashPassword } from "../utils/hash";
import { syncUserOrgRoleId } from "../services/syncUserOrgRole";
import { bumpSessionVersion, writeSecurityAudit } from "../services/securityAuditService";
import jwt from "jsonwebtoken";
import { assertUserUniqueness } from "../services/userUniquenessService";
import { logRecordHistory } from "../services/recordHistoryService";
import { stampInitialsAvatarPreset } from "../utils/initialsAvatarColor";

// Fetch profile
export const getProfile = async (req: Request, res: Response) => {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const userId = (req as any).userId;
    let user: any = null;
    try {
      user = await userRepo
        .createQueryBuilder("u")
        .select([
          "u.id",
          "u.fullName",
          "u.email",
          "u.phone",
          "u.gender",
          "u.country",
          "u.designation",
          "u.profileImage",
          "u.role",
          "u.approvalStatus",
          "u.autoStatusChange",
          "u.createdAt",
          "u.updatedAt",
          "u.department",
          "u.team",
          "u.managerId",
          "u.managerName",
          "u.location",
          "u.shiftLabel",
          "u.skills",
        ])
        .addSelect("u.avatarPresetId")
        .where("u.id = :id", { id: userId })
        .getOne();
    } catch {
      // Backward compatible fallback if DB migration hasn't run yet.
      user = await userRepo
        .createQueryBuilder("u")
        .select([
          "u.id",
          "u.fullName",
          "u.email",
          "u.phone",
          "u.gender",
          "u.country",
          "u.designation",
          "u.profileImage",
          "u.role",
          "u.approvalStatus",
          "u.autoStatusChange",
          "u.createdAt",
          "u.updatedAt",
        ])
        .where("u.id = :id", { id: userId })
        .getOne();
      if (user) user.avatarPresetId = null;
    }

    if (!user) return res.status(404).json({ ok: false, message: "User not found" });

    // Prefer live hierarchy link over free-text managerName
    let managementChain: { id: number; name: string; jobTitle: string }[] = [];
    if (user.managerId) {
      const seen = new Set<number>([user.id]);
      let nextId: number | null = Number(user.managerId);
      let guard = 0;
      while (nextId && !seen.has(nextId) && guard < 20) {
        seen.add(nextId);
        const mgr = await userRepo.findOne({ where: { id: nextId } });
        if (!mgr) break;
        managementChain.push({
          id: mgr.id,
          name: mgr.fullName,
          jobTitle: mgr.designation || mgr.role || "",
        });
        nextId = mgr.managerId ? Number(mgr.managerId) : null;
        guard += 1;
      }
      if (managementChain[0]) {
        user.managerName = managementChain[0].name;
      }
    }

    res.json({ ok: true, user, managementChain });
  } catch (err) {
    console.error("Profile fetch error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const updateProfile = async (req: Request, res: Response) => {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const actorUserId = Number((req as any).userId);
    const targetUserId = Number(req.body?.targetUserId || req.params?.userId || actorUserId);
    const actorRole = String((req as any).userRole || "");
    const { fullName, phone, email, gender, country, designation, auto_status_change, avatarPresetId, department, team, managerName, location, shiftLabel, skills } = req.body;
    const file = (req as any).file;

    const user = await userRepo.findOne({ where: { id: targetUserId } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });

    // 🔒 PROTECTION RULE: Admins or managers cannot edit a Director's profile.
    if (user.role === "director" && actorRole !== "director" && actorUserId !== targetUserId) {
      return res.status(403).json({
        ok: false,
        message: "Admins and Managers cannot edit a Director's profile.",
      });
    }

    const uniqueness = await assertUserUniqueness({
      email: email !== undefined ? email : null,
      fullName: fullName !== undefined ? fullName : null,
      excludeUserId: targetUserId,
    });
    if (uniqueness.ok === false) {
      return res.status(uniqueness.status).json({ ok: false, message: uniqueness.message });
    }

    const isActorAdminOrDirector = actorRole === "director" || actorRole === "admin";
    const isSelfUpdateByNonAdmin = !isActorAdminOrDirector || String(actorRole) === "machinist" || (String(user.role) === "machinist" && actorUserId === targetUserId);
    if (isSelfUpdateByNonAdmin) {
      const proposed: Record<string, any> = {};
      if (fullName !== undefined) proposed.fullName = fullName;
      if (phone !== undefined) proposed.phone = phone;
      if (email !== undefined) proposed.email = String(email).trim().toLowerCase();
      if (gender !== undefined) proposed.gender = gender;
      if (country !== undefined) proposed.country = country;
      if (designation !== undefined) proposed.designation = designation;
      if (department !== undefined) proposed.department = department;
      if (team !== undefined) proposed.team = team;
      if (managerName !== undefined) proposed.managerName = managerName;
      if (location !== undefined) proposed.location = location;
      if (shiftLabel !== undefined) proposed.shiftLabel = shiftLabel;
      if (skills !== undefined) proposed.skills = skills;
      if (avatarPresetId !== undefined) {
        proposed.avatarPresetId = avatarPresetId
          ? stampInitialsAvatarPreset(String(avatarPresetId), user.id)
          : null;
      }
      if (file) proposed.profileImage = `/uploads/profiles/${file.filename}`;

      const changeReqRepo = AppDataSource.getRepository(UserProfileChangeRequest);
      
      // Auto-reject any existing pending requests for this user to avoid duplication
      await changeReqRepo.update(
        { userId: user.id, status: "pending" },
        { status: "rejected", rejectionReason: "Superseded by a newer request" }
      );

      const newReq = changeReqRepo.create({
        userId: user.id,
        managerId: user.managerId ? Number(user.managerId) : null,
        status: "pending",
        proposedChanges: JSON.stringify(proposed),
      });
      await changeReqRepo.save(newReq);

      // Send notification to Line Manager or Directors
      try {
        const notifRepo = AppDataSource.getRepository(Notification);
        let recipients: number[] = [];
        if (user.managerId) {
          recipients.push(Number(user.managerId));
        } else {
          const directors = await userRepo.find({ where: { role: "director" } });
          recipients = directors.map((d) => d.id);
        }

        for (const targetId of recipients) {
          const notif = new Notification();
          notif.userId = targetId;
          notif.message = `🔔 Profile update request from ${user.fullName} requires Line Manager approval.`;
          notif.type = "profile_approval";
          notif.icon = "user";
          notif.meta = { requestId: newReq.id, employeeId: user.id, employeeName: user.fullName };
          await notifRepo.save(notif);
        }
      } catch (notifErr) {
        console.error("Line manager notification error:", notifErr);
      }

      try {
        await logRecordHistory({
          recordType: "employee_profile",
          recordId: user.id,
          action: "submitted_for_approval",
          userId: actorUserId,
          fallbackName: user.fullName,
          summary: `Profile edits submitted by ${user.fullName} sent to Line Manager for approval.`,
        });
      } catch {}

      return res.json({
        ok: true,
        pendingApproval: true,
        message: "Profile update submitted to your Line Manager for approval.",
        user,
      });
    }

    // Direct update for Directors / Admins
    const oldSnapshot = { ...user };
    if (fullName !== undefined) user.fullName = fullName;
    if (phone !== undefined) user.phone = phone;
    if (email !== undefined) user.email = String(email).trim().toLowerCase();
    if (gender !== undefined) user.gender = gender;
    if (country !== undefined) user.country = country;
    if (designation !== undefined) {
      user.designation = designation;
      user.department = designation || user.department;
    }
    if (department !== undefined) user.department = department;
    if (team !== undefined) user.team = team;
    if (managerName !== undefined) user.managerName = managerName;
    if (location !== undefined) user.location = location;
    if (shiftLabel !== undefined) user.shiftLabel = shiftLabel;
    if (skills !== undefined) user.skills = skills;
    if (avatarPresetId !== undefined) {
      (user as any).avatarPresetId = avatarPresetId
        ? stampInitialsAvatarPreset(String(avatarPresetId), user.id)
        : null;
      if ((user as any).avatarPresetId) user.profileImage = null as any;
    }
    if (auto_status_change !== undefined) user.autoStatusChange = Boolean(auto_status_change);
    if (file) {
      user.profileImage = `/uploads/profiles/${file.filename}`;
      (user as any).avatarPresetId = null;
    }

    if (designation !== undefined) {
      await syncUserOrgRoleId(user);
    }

    await userRepo.save(user);

    // Audit profile field changes
    const actorUser = actorUserId ? await userRepo.findOne({ where: { id: actorUserId }, select: ["fullName"] }) : null;
    await recordProfileFieldChanges({
      targetUserId: user.id,
      actorUserId: actorUserId || null,
      actorName: actorUser?.fullName || null,
      oldUser: oldSnapshot,
      newFields: req.body || {},
    });

    try {
      await logRecordHistory({
        recordType: "employee_profile",
        recordId: user.id,
        action: "updated",
        userId: actorUserId,
        fallbackName: user.fullName,
        summary: `Profile updated by ${actorUser?.fullName || user.fullName}.`,
      });
    } catch {}

    return res.json({ ok: true, message: "Profile updated successfully", user });
  } catch (err) {
    console.error("Profile update error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};

/**
 * Fetch pending profile change requests for Line Manager / Admin approval
 */
export const getPendingProfileChangeRequests = async (req: Request, res: Response) => {
  try {
    const userId = Number((req as any).userId);
    const userRole = String((req as any).userRole || "");
    const changeReqRepo = AppDataSource.getRepository(UserProfileChangeRequest);
    const userRepo = AppDataSource.getRepository(User);

    let requests: UserProfileChangeRequest[] = [];
    if (userRole === "director" || userRole === "admin") {
      requests = await changeReqRepo.find({
        where: { status: "pending" },
        order: { createdAt: "DESC" },
      });
    } else {
      requests = await changeReqRepo.find({
        where: { managerId: userId, status: "pending" },
        order: { createdAt: "DESC" },
      });
    }

    const employeeIds = Array.from(new Set(requests.map((r) => r.userId)));
    const employees = employeeIds.length > 0 ? await userRepo.find({ where: { id: In(employeeIds) } }) : [];
    const empMap = new Map<number, User>();
    for (const emp of employees) empMap.set(emp.id, emp);

    const formatted = requests.map((r) => ({
      id: r.id,
      userId: r.userId,
      employeeName: empMap.get(r.userId)?.fullName || "Unknown",
      employeeEmail: empMap.get(r.userId)?.email || "",
      proposedChanges: JSON.parse(r.proposedChanges || "{}"),
      status: r.status,
      createdAt: r.createdAt,
    }));

    return res.json({ ok: true, requests: formatted });
  } catch (err) {
    console.error("Fetch pending profile change requests error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};

/**
 * Approve a pending profile change request
 */
export const approveProfileChangeRequest = async (req: Request, res: Response) => {
  try {
    const requestId = Number(req.params.id);
    const actorId = Number((req as any).userId);
    const changeReqRepo = AppDataSource.getRepository(UserProfileChangeRequest);
    const userRepo = AppDataSource.getRepository(User);

    const changeReq = await changeReqRepo.findOne({ where: { id: requestId } });
    if (!changeReq) return res.status(404).json({ ok: false, message: "Change request not found" });
    if (changeReq.status !== "pending") {
      return res.status(400).json({ ok: false, message: `Request is already ${changeReq.status}` });
    }

    const user = await userRepo.findOne({ where: { id: changeReq.userId } });
    if (!user) return res.status(404).json({ ok: false, message: "Employee not found" });

    const actor = await userRepo.findOne({ where: { id: actorId }, select: ["fullName"] });
    const actorName = actor?.fullName || "Line Manager";

    const proposed = JSON.parse(changeReq.proposedChanges || "{}");
    const oldSnapshot = { ...user };

    // Apply proposed fields to user
    if (proposed.fullName !== undefined) user.fullName = proposed.fullName;
    if (proposed.phone !== undefined) user.phone = proposed.phone;
    if (proposed.email !== undefined) user.email = proposed.email;
    if (proposed.gender !== undefined) user.gender = proposed.gender;
    if (proposed.country !== undefined) user.country = proposed.country;
    if (proposed.designation !== undefined) {
      user.designation = proposed.designation;
      user.department = proposed.designation;
    }
    if (proposed.department !== undefined) user.department = proposed.department;
    if (proposed.team !== undefined) user.team = proposed.team;
    if (proposed.managerName !== undefined) user.managerName = proposed.managerName;
    if (proposed.location !== undefined) user.location = proposed.location;
    if (proposed.shiftLabel !== undefined) user.shiftLabel = proposed.shiftLabel;
    if (proposed.skills !== undefined) user.skills = proposed.skills;
    if (proposed.profileImage !== undefined) user.profileImage = proposed.profileImage;
    if (proposed.avatarPresetId !== undefined) {
      user.avatarPresetId = proposed.avatarPresetId
        ? stampInitialsAvatarPreset(String(proposed.avatarPresetId), user.id)
        : null;
    }

    await userRepo.save(user);

    // Record audit history
    await recordProfileFieldChanges({
      targetUserId: user.id,
      actorUserId: actorId,
      actorName,
      oldUser: oldSnapshot,
      newFields: proposed,
    });

    changeReq.status = "approved";
    changeReq.reviewedByUserId = actorId;
    changeReq.reviewedByName = actorName;
    await changeReqRepo.save(changeReq);

    // Notify employee of approval
    try {
      const notifRepo = AppDataSource.getRepository(Notification);
      const notif = new Notification();
      notif.userId = user.id;
      notif.message = `✅ Your profile update request has been approved by ${actorName}.`;
      notif.type = "profile_approved";
      notif.icon = "check";
      await notifRepo.save(notif);
    } catch {}

    return res.json({ ok: true, message: "Profile change request approved", user });
  } catch (err) {
    console.error("Approve profile change request error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};

/**
 * Reject a pending profile change request
 */
export const rejectProfileChangeRequest = async (req: Request, res: Response) => {
  try {
    const requestId = Number(req.params.id);
    const actorId = Number((req as any).userId);
    const { reason } = req.body as { reason?: string };

    const changeReqRepo = AppDataSource.getRepository(UserProfileChangeRequest);
    const userRepo = AppDataSource.getRepository(User);

    const changeReq = await changeReqRepo.findOne({ where: { id: requestId } });
    if (!changeReq) return res.status(404).json({ ok: false, message: "Change request not found" });
    if (changeReq.status !== "pending") {
      return res.status(400).json({ ok: false, message: `Request is already ${changeReq.status}` });
    }

    const actor = await userRepo.findOne({ where: { id: actorId }, select: ["fullName"] });
    const actorName = actor?.fullName || "Line Manager";

    changeReq.status = "rejected";
    changeReq.rejectionReason = reason || "Declined by manager";
    changeReq.reviewedByUserId = actorId;
    changeReq.reviewedByName = actorName;
    await changeReqRepo.save(changeReq);

    // Notify employee of rejection
    try {
      const notifRepo = AppDataSource.getRepository(Notification);
      const notif = new Notification();
      notif.userId = changeReq.userId;
      notif.message = `❌ Your profile update request was rejected by ${actorName}. Reason: ${changeReq.rejectionReason}`;
      notif.type = "profile_rejected";
      notif.icon = "x";
      await notifRepo.save(notif);
    } catch {}

    return res.json({ ok: true, message: "Profile change request rejected" });
  } catch (err) {
    console.error("Reject profile change request error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};

/**
 * Get profile field change audit history for a user
 */
export const getProfileHistory = async (req: Request, res: Response) => {
  try {
    const targetUserId = Number(req.params.userId || (req as any).userId);
    if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
      return res.status(400).json({ ok: false, message: "Invalid user ID" });
    }

    const historyRepo = AppDataSource.getRepository(UserProfileHistory);
    const history = await historyRepo.find({
      where: { userId: targetUserId },
      order: { changedAt: "DESC" },
      take: 100,
    });

    return res.json({ ok: true, history });
  } catch (err) {
    console.error("Get profile history error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const changePassword = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const { currentPassword, newPassword, logoutOtherDevices } = req.body as {
      currentPassword?: string;
      newPassword?: string;
      logoutOtherDevices?: boolean;
    };

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ ok: false, message: "Current and new password are required" });
    }
    if (String(newPassword).length < 8) {
      return res.status(400).json({ ok: false, message: "New password must be at least 8 characters" });
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });

    const match = await comparePassword(String(currentPassword), user.passwordHash);
    if (!match) {
      return res.status(401).json({ ok: false, message: "Current password is incorrect" });
    }

    user.passwordHash = await hashPassword(String(newPassword));
    user.mustChangePassword = false;
    await userRepo.save(user);

    const shouldLogout = logoutOtherDevices !== false;
    if (shouldLogout) {
      const nextSv = await bumpSessionVersion(userId);
      const secret = process.env.JWT_SECRET as jwt.Secret;
      const token = jwt.sign({ id: userId, sv: nextSv }, secret, {
        expiresIn: (process.env.JWT_EXPIRES_IN || "7d") as jwt.SignOptions["expiresIn"],
      });
      res.cookie("auth_token", token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 24 * 60 * 60 * 1000,
        path: "/",
      });
      void writeSecurityAudit({
        action: "password_change_logout_devices",
        message: `${user.fullName} changed password and logged out other devices`,
        actorUserId: userId,
        targetUserId: userId,
        req,
      });
    }

    res.json({
      ok: true,
      success: true,
      loggedOutDevices: shouldLogout,
      message: shouldLogout
        ? "Password updated. Other devices have been logged out."
        : "Password updated successfully",
    });
  } catch (err) {
    console.error("Change password error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

// Helper for array queries
function InArray(ids: number[]) {
  const { In } = require("typeorm");
  return In(ids);
}