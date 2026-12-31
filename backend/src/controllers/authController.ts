import { Request, Response } from "express";
import { Not, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { defaultUseMaterialFormulaPricing } from "../config/defaultUseMaterialFormulaPricing";
import { User } from "../entity/User";
import { UserMachine } from "../entity/UserMachine";
import { Machine } from "../entity/Machine";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { MachinistRequest } from "../entity/MachinistRequest";
import { Notification } from "../entity/Notification";
import { hashPassword, comparePassword } from "../utils/hash";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { UsageTrackingService } from "../services/usageTrackingService";
import { escapeHtml, sendLoginLogoutEmail, sendSystemNoticeEmail } from "../services/systemEmailService";
import { isEmailSettingsAdmin } from "../middlewares/requireEmailSettingsAdmin";
import { isOutboundEmailConfigured } from "../config/mailer";
import { healDirectorRoleMismatch } from "../services/syncUserOrgRole";
import { notifyAllStaff } from "../services/teamOpsService";
import {
  bumpSessionVersion,
  parseDeviceLabel,
  lookupIpLocation,
  writeSecurityAudit,
} from "../services/securityAuditService";
import { UserSessionLog } from "../entity/UserSessionLog";
import { assertUserUniqueness } from "../services/userUniquenessService";

type ApprovalStatus = "pending" | "approved" | "rejected" | "blocked";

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

const pinAttemptStore = new Map<string, { count: number; lockedUntil: number }>();

function getPinRateLimitKey(req: Request): string {
  const ip = String(req.ip || req.socket?.remoteAddress || "unknown");
  return `pin:${ip}`;
}

function checkPinRateLimit(req: Request): { lockedOut: boolean; message?: string } {
  const key = getPinRateLimitKey(req);
  const entry = pinAttemptStore.get(key);
  const now = Date.now();
  if (entry && entry.lockedUntil > now) {
    const secs = Math.ceil((entry.lockedUntil - now) / 1000);
    return { lockedOut: true, message: `Too many failed PIN attempts. Try again in ${secs}s.` };
  }
  return { lockedOut: false };
}

function recordPinFailure(req: Request) {
  const key = getPinRateLimitKey(req);
  const entry = pinAttemptStore.get(key) || { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= 5) {
    entry.lockedUntil = Date.now() + 60_000;
    entry.count = 0;
  }
  pinAttemptStore.set(key, entry);
}

function clearPinAttempts(req: Request) {
  pinAttemptStore.delete(getPinRateLimitKey(req));
}

async function notifyPasswordChangedByDirector(actorId: number, targetId: number, actorName: string) {
  console.log(
    `[Audit] password_set actor=${actorId} target=${targetId} at=${new Date().toISOString()}`
  );
  try {
    const notificationRepo = AppDataSource.getRepository(Notification);
    const notif = notificationRepo.create({
      userId: targetId,
      message: `Your password was changed successfully by ${actorName}`,
      type: "security",
      icon: "lock",
      meta: { actorId, targetId, actorName, at: new Date().toISOString() },
    });
    await notificationRepo.save(notif);
  } catch (err) {
    console.error("Password change notification error:", err);
  }
}

async function logPasswordResetAudit(actorId: number, targetId: number, mode: string) {
  console.log(
    `[Audit] password_reset actor=${actorId} target=${targetId} mode=${mode} at=${new Date().toISOString()}`
  );
}

async function sendPasswordResetLinkEmail(req: Request, user: User): Promise<boolean> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  user.resetToken = rawToken;
  user.resetTokenExpiresAt = expiresAt;
  const userRepo = AppDataSource.getRepository(User);
  await userRepo.save(user);

  const baseResetUrl =
    (process.env.RESET_LINK_BASE_URL && process.env.RESET_LINK_BASE_URL.trim()) ||
    `${req.protocol}://${req.get("host")}/app/reset-password`;
  const separator = baseResetUrl.includes("?") ? "&" : "?";
  const resetUrl = `${baseResetUrl}${separator}token=${rawToken}`;

  return sendSystemNoticeEmail({
    to: user.email,
    subject: "Password Reset - AmpraCore",
    title: "Password reset",
    mainTitle: "PASSWORD RESET",
    greeting: `Hello ${user.fullName || "User"},`,
    subtitle: "Security notice and password reset instructions.",
    typeKey: "auth_user",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hello ${escapeHtml(user.fullName || "")},</p>
      <p style="margin:0 0 12px;">An administrator requested a password reset for your account. Click below to set a new password:</p>
      <p style="margin:0 0 12px;"><a href="${resetUrl}" target="_blank" style="display:inline-block;padding:10px 16px;background:#d31a1c;color:#fff;text-decoration:none;border-radius:6px;font-weight:700;">Reset password</a></p>
      <p style="margin:0;color:#666;font-size:13px;">This link will expire in 15 minutes.<br/>Or open: ${escapeHtml(resetUrl)}</p>
    `,
  });
}

function getApprovalBaseUrl(req: Request) {
  const configured = (process.env.APPROVAL_LINK_BASE_URL || "").trim();
  if (configured) return configured.replace(/\/$/, "");
  return `${req.protocol}://${req.get("host")}/api/auth`;
}

async function sendApprovalEmail(req: Request, user: User, token: string) {
  if (!isOutboundEmailConfigured()) {
    console.warn("[Auth] Email not configured (RESEND_API_KEY or SMTP_*); skipping approval email");
    return;
  }
  const { resolveListRecipients, writeEmailLog } = await import("../services/emailPolicy.service");
  const resolved = await resolveListRecipients("auth_approval");
  const adminEmails = resolved.to;
  if (!adminEmails.length) {
    console.warn("[Auth] auth_approval has no recipients; skipping approval email to admin");
    await writeEmailLog({
      typeKey: "auth_approval",
      to: [],
      status: "skipped",
      skipReason: "no_recipients",
      subject: "User Approval Required - AmpraCore",
    });
    return;
  }
  const base = getApprovalBaseUrl(req);
  const approveUrl = `${base}/approve?token=${token}`;
  const rejectUrl = `${base}/reject?token=${token}`;
  const blockUrl = `${base}/block?token=${token}`;

  for (const adminEmail of adminEmails) {
    const ok = await sendSystemNoticeEmail({
      to: adminEmail,
      subject: "User Approval Required - AmpraCore",
      title: "User approval required",
      mainTitle: "USER REGISTRATION",
      greeting: "Dear Administrator,",
      subtitle: "A new user registration requires administrator approval.",
      typeKey: "auth_approval",
      bodyHtml: `
      <p style="margin:0 0 12px;">A new user has signed up and is awaiting approval.</p>
      <p style="margin:0 0 6px;"><strong>Name:</strong> ${escapeHtml(user.fullName || "")}</p>
      <p style="margin:0 0 6px;"><strong>Email:</strong> ${escapeHtml(user.email)}</p>
      <p style="margin:0 0 16px;"><strong>Role:</strong> ${escapeHtml(user.role || "")}</p>
      <p style="margin:0;">
        <a href="${approveUrl}" target="_blank" style="padding:8px 12px; background:#16a34a; color:#fff; text-decoration:none; border-radius:6px;">Approve</a>
        <a href="${rejectUrl}" target="_blank" style="padding:8px 12px; background:#dc2626; color:#fff; text-decoration:none; border-radius:6px; margin-left:8px;">Reject</a>
        <a href="${blockUrl}" target="_blank" style="padding:8px 12px; background:#111827; color:#fff; text-decoration:none; border-radius:6px; margin-left:8px;">Block</a>
      </p>
    `,
    });
    if (ok) {
      console.log("[Auth] Approval email sent to admin:", adminEmail, "for user:", user.email);
    } else {
      console.error("[Auth] Failed to send approval email to admin:", adminEmail);
    }
  }
}

export async function sendApprovalStatusEmail(user: User, status: ApprovalStatus) {
  if (!isOutboundEmailConfigured()) {
    console.warn("[Auth] Email not configured (RESEND_API_KEY or SMTP_*); skipping approval status email to user");
    return;
  }

  const subjectByStatus: Record<ApprovalStatus, string> = {
    pending: "Signup Pending Approval - MRP System",
    approved: "Account Approved - MRP System",
    rejected: "Account Rejected - MRP System",
    blocked: "Account Blocked - MRP System",
  };

  const messageByStatus: Record<ApprovalStatus, string> = {
    pending: "Your signup is pending admin approval.",
    approved:
      "Congratulations! You are now part of the Ampracore family. Please login to start working.",
    rejected: "Your account request was rejected by the admin.",
    blocked: "Your account has been blocked. Please contact admin for help.",
  };

  const ok = await sendSystemNoticeEmail({
    to: user.email,
    subject: subjectByStatus[status].replace("MRP System", "AmpraCore"),
    title: subjectByStatus[status].split(" - ")[0] || "Account update",
    mainTitle: status === "approved" ? "ACCOUNT APPROVED" : "ACCOUNT STATUS",
    greeting: `Hello ${user.fullName || "User"},`,
    subtitle: "Your account status has been updated.",
    typeKey: "auth_user",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hello ${escapeHtml(user.fullName || "")},</p>
      <p style="margin:0;">${escapeHtml(messageByStatus[status])}</p>
    `,
  });
  if (ok) {
    console.log("[Auth] Approval status email sent to:", user.email, "status:", status);
  } else {
    console.error("[Auth] Failed to send approval status email to:", user.email, "- check that the email address exists and is valid");
  }
}
type AuthTokenOptions = {
  expiresIn?: string | number;
  maxAgeMs?: number;
  sessionKind?: "machinist_terminal";
  machineId?: number;
};

function createAuthToken(userId: number, sessionVersion = 0, opts?: AuthTokenOptions): string {
  const secret = process.env.JWT_SECRET as jwt.Secret;
  const expiresIn = opts?.expiresIn ?? process.env.JWT_EXPIRES_IN ?? "7d";
  if (!secret) throw new Error("JWT_SECRET not defined");

  const payload: Record<string, unknown> = { id: userId, sv: sessionVersion };
  if (opts?.sessionKind) payload.sessionKind = opts.sessionKind;
  if (opts?.machineId != null) payload.machineId = opts.machineId;

  return jwt.sign(payload, secret, {
    expiresIn: expiresIn as jwt.SignOptions["expiresIn"],
  });
}

async function sendAuthCookie(res: Response, userId: number, opts?: AuthTokenOptions): Promise<string> {
  const userRepo = AppDataSource.getRepository(User);
  const user = await userRepo.findOne({
    where: { id: userId },
    select: ["id", "sessionVersion"],
  });
  const token = createAuthToken(userId, user?.sessionVersion ?? 0, opts);

  res.cookie("auth_token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: opts?.maxAgeMs ?? 24 * 60 * 60 * 1000,
    path: "/",
  });

  return token;
}

async function recordLoginSession(userId: number, req: Request) {
  try {
    await UsageTrackingService.startSession(userId, req);
  } catch (err) {
    console.error("[Auth] Failed to record login session:", err);
  }
}


const VALID_ROLES = ["director", "admin", "accountant", "machinist"] as const;

export const signup = async (req: Request, res: Response) => {
  try {
    const { fullName, email, password, confirmPassword, role, pin, machineIds, designation } = req.body;
    if (!fullName || !email) {
      return res.status(400).json({ ok: false, message: "All fields required" });
    }

    const selectedRole = (role || "admin") as string;
    if (!VALID_ROLES.includes(selectedRole as any))
      return res.status(400).json({ ok: false, message: "Invalid role" });

    const isMachinist = selectedRole === "machinist";
    if (!isMachinist) {
      if (!password || !confirmPassword) {
        return res.status(400).json({ ok: false, message: "All fields required" });
      }
      if (password !== confirmPassword) {
        return res.status(400).json({ ok: false, message: "Passwords do not match" });
      }
    }

    if (selectedRole === "machinist" || selectedRole === "admin") {
      const pinStr = String(pin || "").trim();
      if (!/^\d{4}$/.test(pinStr))
        return res.status(400).json({ ok: false, message: "PIN must be exactly 4 digits" });
    }
    if (selectedRole === "machinist") {
      const machineIdsArr = Array.isArray(machineIds) ? machineIds.map(Number).filter((id) => id > 0) : [];
      if (machineIdsArr.length === 0)
        return res.status(400).json({ ok: false, message: "Machinists must select at least one machine" });
    }

    const userRepo = AppDataSource.getRepository(User);
    const uniqueness = await assertUserUniqueness({
      email,
      fullName,
      password: isMachinist ? null : password,
      pin: selectedRole === "machinist" || selectedRole === "admin" ? String(pin || "").trim() : null,
    });
    if (uniqueness.ok === false) {
      return res.status(uniqueness.status).json({ ok: false, message: uniqueness.message });
    }

    // Machinists authenticate with PIN (email+PIN or PIN-only), not password.
    // We still store a passwordHash because the DB schema requires it.
    const passwordHash = isMachinist
      ? await hashPassword(crypto.randomBytes(32).toString("hex"))
      : await hashPassword(password);
    const approvalToken = crypto.randomBytes(32).toString("hex");

    // Hash PIN for admins and machinists
    let pinHash: string | null = null;
    if (selectedRole === "machinist" || selectedRole === "admin") {
      pinHash = await hashPassword(String(pin).trim());
    }

    const newUser = userRepo.create({
      fullName: String(fullName).trim(),
      email: String(email).trim().toLowerCase(),
      passwordHash,
      role: selectedRole as "director" | "admin" | "accountant" | "machinist",
      designation: designation ? String(designation).trim() : undefined,
      pinHash,
      approvalStatus: "pending" as ApprovalStatus,
      approvalToken,
    });
    await userRepo.save(newUser);

    if (selectedRole === "machinist" && Array.isArray(machineIds)) {
      const umRepo = AppDataSource.getRepository(UserMachine);
      const mids = machineIds.map(Number).filter((id) => id > 0);
      for (const machineId of mids) {
        const um = umRepo.create({
          user: newUser,
          machine: { id: machineId } as Machine,
        });
        await umRepo.save(um);
      }
    }

    try {
      await sendApprovalEmail(req, newUser, approvalToken);
    } catch (emailErr) {
      console.error("Approval email send failed:", emailErr);
    }

    void notifyAllStaff(
      `${newUser.fullName} signed up as ${roleLabel(selectedRole)} and is pending approval.`,
      "member_added",
      {
        userId: newUser.id,
        fullName: newUser.fullName,
        role: selectedRole,
        approvalStatus: "pending",
      }
    ).catch((err) => console.error("[Auth] member signup notify failed:", err));

    res.json({ ok: true, message: "Signup successful. Your account is pending admin approval." });
  } catch (err: any) {
    console.error("Signup error:", err);
    const msg = err?.message || "Server error";
    res.status(500).json({ ok: false, message: msg });
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ ok: false, message: "Email and password required" });

    const userRepo = AppDataSource.getRepository(User);
    const normalizedEmail = String(email).trim().toLowerCase();
    const user =
      (await userRepo
        .createQueryBuilder("u")
        .where("LOWER(TRIM(u.email)) = :email", { email: normalizedEmail })
        .getOne()) || null;
    if (!user) return res.status(401).json({ ok: false, message: "Invalid credentials" });

    if (user.approvalStatus === "pending") {
      return res.status(403).json({ ok: false, message: "Your account is pending admin approval." });
    }
    if (user.approvalStatus === "blocked") {
      return res.status(403).json({ ok: false, message: "Your account is blocked. Contact admin." });
    }
    if (user.approvalStatus === "rejected") {
      return res.status(401).json({ ok: false, message: "Account does not exist." });
    }

    const match = await comparePassword(password, user.passwordHash);
    if (!match) return res.status(401).json({ ok: false, message: "Invalid credentials" });

    const token = await sendAuthCookie(res, user.id);
    await recordLoginSession(user.id, req);
    void sendLoginLogoutEmail(user, "login", { method: "password" }).catch((err) =>
      console.warn("[Auth] Login email skipped/failed:", err?.message || err)
    );
    res.json({
      ok: true,
      message: "Login successful",
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        role: user.role,
        mustChangePassword: !!user.mustChangePassword,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ ok: false, message: "Email required" });

    const userRepo = AppDataSource.getRepository(User);
    const user =
      (await userRepo
        .createQueryBuilder("u")
        .where("LOWER(TRIM(u.email)) = :email", { email: String(email).trim().toLowerCase() })
        .getOne()) || null;
    if (!user)
      return res.json({ ok: true, message: "If account exists, reset link was sent." });

    const rawToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    user.resetToken = rawToken;
    user.resetTokenExpiresAt = expiresAt;
    await userRepo.save(user);

    // Build reset URL from env or derive from request host
    const baseResetUrl = (process.env.RESET_LINK_BASE_URL && process.env.RESET_LINK_BASE_URL.trim()) || `${req.protocol}://${req.get("host")}/app/reset-password`;
    const separator = baseResetUrl.includes("?") ? "&" : "?";
    const resetUrl = `${baseResetUrl}${separator}token=${rawToken}`;

    const emailSent = await sendSystemNoticeEmail({
      to: user.email,
      subject: "Password Reset - AmpraCore",
      title: "Password reset",
      mainTitle: "PASSWORD RESET",
      greeting: `Hello ${user.fullName || "User"},`,
      subtitle: "Security notice and password reset instructions.",
      typeKey: "auth_user",
      bodyHtml: `
          <p style="margin:0 0 12px;">Hello ${escapeHtml(user.fullName || "")},</p>
          <p style="margin:0 0 12px;">You requested a password reset. Click below to set a new password:</p>
          <p style="margin:0 0 12px;"><a href="${resetUrl}" target="_blank" style="display:inline-block;padding:10px 16px;background:#d31a1c;color:#fff;text-decoration:none;border-radius:6px;font-weight:700;">Reset password</a></p>
          <p style="margin:0;color:#666;font-size:13px;">This link will expire in 15 minutes.</p>
        `,
    });
    if (!emailSent) {
      console.warn("[Auth] Password reset email skipped/failed for", user.email);
    }

    res.json({ ok: true, message: "If account exists and email is configured, a reset link was sent to your email." });
  } catch (err) {
    console.error("Forgot password error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { token, newPassword, confirmPassword, logoutOtherDevices } = req.body;
    if (!token || !newPassword || !confirmPassword)
      return res.status(400).json({ ok: false, message: "Missing fields" });

    if (newPassword !== confirmPassword)
      return res.status(400).json({ ok: false, message: "Passwords do not match" });

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { resetToken: token } });

    if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt.getTime() < Date.now())
      return res.status(400).json({ ok: false, message: "Invalid or expired reset link" });

    user.passwordHash = await hashPassword(newPassword);
    user.resetToken = null;
    user.resetTokenExpiresAt = null;
    user.mustChangePassword = false;
    await userRepo.save(user);

    let loggedOutDevices = false;
    if (logoutOtherDevices !== false) {
      // Default ON for self-service reset — safer after a compromised password
      await bumpSessionVersion(user.id);
      loggedOutDevices = true;
      void writeSecurityAudit({
        action: "password_reset_logout_devices",
        message: `${user.fullName} reset password and logged out other devices`,
        actorUserId: user.id,
        targetUserId: user.id,
        req,
      });
    }

    res.json({
      ok: true,
      message: loggedOutDevices
        ? "Password updated. All other devices have been logged out."
        : "Password updated successfully",
      loggedOutDevices,
    });
  } catch (err) {
    console.error("Reset password error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const me = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    if (!userId) return res.status(401).json({ ok: false, message: "Not logged in" });
    // kioskMode = this browser has kiosk_token (separate cookie). Does NOT mean auth_token was downgraded.
    const kioskMode = !!(req as any).kioskMode;

    await healDirectorRoleMismatch(userId);

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({
      where: { id: userId },
      select: [
        "id",
        "fullName",
        "email",
        "role",
        "createdAt",
        "approvalStatus",
        "alsoMachinistApprovedAt",
        "mustChangePassword",
        "profileImage",
        "avatarPresetId",
        "updatedAt",
      ],
    });

    if (!user) return res.status(404).json({ ok: false, message: "User not found" });
    if (user.approvalStatus === "blocked") {
      res.clearCookie("auth_token", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
      return res.status(401).json({ ok: false, message: "Account blocked. You have been logged out." });
    }
    const { approvalStatus, ...safeUser } = user;
    const alsoMachinistApproved = !!(safeUser as any).alsoMachinistApprovedAt;
    const out = {
      ...safeUser,
      alsoMachinistApproved,
      canManageEmailNotifications: isEmailSettingsAdmin(user.email),
    } as any;
    delete out.alsoMachinistApprovedAt;
    // Cache-bust avatar URLs so browsers don't flash a stale image after updates
    if (out.profileImage && typeof out.profileImage === "string" && out.profileImage.startsWith("/") && out.updatedAt) {
      const v = new Date(out.updatedAt).getTime();
      if (Number.isFinite(v)) {
        out.profileImage = `${out.profileImage}${out.profileImage.includes("?") ? "&" : "?"}v=${v}`;
      }
    }
    out.avatarUrl = out.profileImage || null;
    let machinistRequestPending = false;
    try {
      const reqRepo = AppDataSource.getRepository(MachinistRequest);
      const pending = await reqRepo.findOne({ where: { userId, status: "pending" } });
      machinistRequestPending = !!pending;
    } catch {
      // ignore
    }
    const sessionKind =
      (req as any).sessionKind === "machinist_terminal" ? "machinist_terminal" : undefined;
    const terminalMachineId =
      typeof (req as any).terminalMachineId === "number" ? (req as any).terminalMachineId : undefined;
    const sessionExpiresAt =
      typeof (req as any).sessionExpiresAt === "number" ? (req as any).sessionExpiresAt : undefined;

    res.json({
      ok: true,
      user: out,
      kioskMode,
      machinistRequestPending,
      mustChangePassword: !!user.mustChangePassword,
      sessionKind,
      terminalMachineId,
      expiresAt: sessionExpiresAt,
      appConfig: {
        defaultUseMaterialFormulaPricing: defaultUseMaterialFormulaPricing(),
      },
    });
  } catch (err) {
    console.error("Me error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

/** Quietly renew the httpOnly auth cookie (for unattended kiosk tablets). */
export const refreshSession = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId as number | undefined;
    if (!userId) return res.status(401).json({ ok: false, message: "Not logged in" });

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({
      where: { id: userId },
      select: ["id", "approvalStatus"],
    });
    if (!user) return res.status(401).json({ ok: false, message: "User not found" });
    if (user.approvalStatus === "blocked") {
      res.clearCookie("auth_token", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
      return res.status(401).json({ ok: false, message: "Account blocked. You have been logged out." });
    }

    await sendAuthCookie(res, user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error("Refresh session error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

/** Send email to admin/director when an admin/director requests to become a machinist */
async function sendBecomeMachinistApprovalEmail(req: Request, requestingUser: User, dashboardUrl: string) {
  if (!isOutboundEmailConfigured()) {
    console.warn("[Auth] Email not configured (RESEND_API_KEY or SMTP_*); cannot send become-machinist approval email");
    return;
  }
  const { resolveListRecipients, writeEmailLog } = await import("../services/emailPolicy.service");
  const resolved = await resolveListRecipients("auth_approval");
  if (!resolved.to.length) {
    console.warn("[Auth] auth_approval has no recipients — cannot send become-machinist approval email");
    await writeEmailLog({
      typeKey: "auth_approval",
      to: [],
      status: "skipped",
      skipReason: "no_recipients",
      subject: "Machinist access requested - AmpraCore",
    });
    return;
  }
  for (const adminEmail of resolved.to) {
    const ok = await sendSystemNoticeEmail({
      to: adminEmail,
      subject: "Machinist access requested - AmpraCore",
      title: "Machinist access requested",
      mainTitle: "ACCESS REQUEST",
      greeting: "Dear Administrator,",
      subtitle: "Machinist shop floor access approval requested.",
      typeKey: "auth_approval",
      bodyHtml: `
      <p style="margin:0 0 12px;">An admin/director has requested to become a machinist and use the shop floor portal.</p>
      <p style="margin:0 0 6px;"><strong>Name:</strong> ${escapeHtml(requestingUser.fullName || "")}</p>
      <p style="margin:0 0 6px;"><strong>Email:</strong> ${escapeHtml(requestingUser.email)}</p>
      <p style="margin:0 0 16px;"><strong>Role:</strong> ${escapeHtml(requestingUser.role || "")}</p>
      <p style="margin:0 0 12px;">Please go to the <strong>Employees</strong> section in the dashboard to approve or reject this request.</p>
      <p style="margin:0;"><a href="${dashboardUrl}" target="_blank" style="padding:8px 12px; background:#16a34a; color:#fff; text-decoration:none; border-radius:6px;">Open Dashboard → Employees</a></p>
    `,
    });
    if (ok) console.log("[Auth] Become-machinist approval email sent to:", adminEmail);
  }
}

/** Admin/director: request to become a machinist (creates pending request, sends approval email) */
export const becomeMachinist = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    if (!userId) return res.status(401).json({ ok: false, message: "Not logged in" });
    const { password, pin, machineIds } = req.body;
    const pinStr = String(pin ?? "").trim();
    if (!password) return res.status(400).json({ ok: false, message: "Password is required" });
    if (!pinStr || !/^\d{4}$/.test(pinStr)) return res.status(400).json({ ok: false, message: "Valid 4-digit PIN required" });
    const ids = Array.isArray(machineIds) ? machineIds : (machineIds != null ? [Number(machineIds)] : []);
    const machineIdList = ids.filter((id: any) => Number(id) > 0).map((id: any) => Number(id));
    if (machineIdList.length === 0) return res.status(400).json({ ok: false, message: "Select at least one machine" });

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId }, select: ["id", "fullName", "email", "role", "passwordHash", "alsoMachinistApprovedAt"] });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });
    if (user.role !== "admin" && user.role !== "director") return res.status(403).json({ ok: false, message: "Only admin or director can request to become a machinist" });
    if (user.alsoMachinistApprovedAt) return res.status(400).json({ ok: false, message: "You are already an approved machinist. Use “Login as machinist” to open the portal." });

    const match = await comparePassword(String(password), user.passwordHash);
    if (!match) return res.status(401).json({ ok: false, message: "Invalid password" });

    const reqRepo = AppDataSource.getRepository(MachinistRequest);
    const existing = await reqRepo.findOne({ where: { userId, status: "pending" } });
    if (existing) return res.status(400).json({ ok: false, message: "You already have a pending request. Wait for director approval." });

    const uniqueness = await assertUserUniqueness({ pin: pinStr, excludeUserId: userId });
    if (uniqueness.ok === false) {
      return res.status(uniqueness.status).json({ ok: false, message: uniqueness.message });
    }

    const pinHash = await hashPassword(pinStr);

    if (user.role === "director") {
      const userMachineRepo = AppDataSource.getRepository(UserMachine);
      const machineRepo = AppDataSource.getRepository(Machine);

      for (const mid of machineIdList) {
        const machine = await machineRepo.findOne({ where: { id: mid } });
        if (machine) {
          const existingUm = await userMachineRepo.findOne({ where: { user: { id: user.id }, machine: { id: mid } } });
          if (!existingUm) {
            await userMachineRepo.save(userMachineRepo.create({ user: { id: user.id }, machine: { id: mid } }));
          }
        }
      }

      user.alsoMachinistApprovedAt = new Date();
      user.pinHash = pinHash;
      await userRepo.save(user);

      const machinistReq = reqRepo.create({
        userId,
        status: "approved",
        approvedAt: new Date(),
        approvedById: userId,
        requestedMachineIds: machineIdList,
        pinHash,
      });
      await reqRepo.save(machinistReq);

      void notifyAllStaff(
        `${user.fullName} enabled Machinist access (${roleLabel(user.role, true)}).`,
        "role_change",
        {
          userId: user.id,
          fullName: user.fullName,
          role: user.role,
          alsoMachinistApproved: true,
        }
      );

      return res.json({ ok: true, approved: true, message: "Machinist access enabled successfully." });
    }

    const machinistReq = reqRepo.create({
      userId,
      status: "pending",
      requestedMachineIds: machineIdList,
      pinHash,
    });
    await reqRepo.save(machinistReq);

    const base = `${req.protocol}://${req.get("host")}`;
    const dashboardUrl = `${base}/dashboard/index.html?view=employees`;
    await sendBecomeMachinistApprovalEmail(req, user, dashboardUrl);

    res.json({ ok: true, message: "Request submitted. A director will be notified to approve." });
  } catch (err) {
    console.error("Become machinist error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

/** Director: list pending machinist requests */
export const listMachinistRequests = async (req: Request, res: Response) => {
  try {
    const reqRepo = AppDataSource.getRepository(MachinistRequest);
    const userRepo = AppDataSource.getRepository(User);
    const list = await reqRepo.find({
      where: { status: "pending" },
      relations: ["user"],
      order: { requestedAt: "DESC" },
    });
    const out = list.map((r) => ({
      id: r.id,
      userId: r.userId,
      status: r.status,
      requestedMachineIds: r.requestedMachineIds,
      requestedAt: r.requestedAt,
      user: r.user ? { id: r.user.id, fullName: r.user.fullName, email: r.user.email, role: r.user.role } : null,
    }));
    res.json({ ok: true, requests: out });
  } catch (err) {
    console.error("List machinist requests error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

/** Director: approve a machinist request (set also_machinist_approved_at, pin, UserMachine rows) */
export const approveMachinistRequest = async (req: Request, res: Response) => {
  try {
    const directorId = (req as any).userId;
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "Invalid request id" });

    const reqRepo = AppDataSource.getRepository(MachinistRequest);
    const userRepo = AppDataSource.getRepository(User);
    const userMachineRepo = AppDataSource.getRepository(UserMachine);
    const machineRepo = AppDataSource.getRepository(Machine);

    const machinistReq = await reqRepo.findOne({ where: { id, status: "pending" }, relations: ["user"] });
    if (!machinistReq) return res.status(404).json({ ok: false, message: "Request not found or already processed" });

    const user = await userRepo.findOne({ where: { id: machinistReq.userId }, select: ["id", "role", "pinHash", "alsoMachinistApprovedAt"] });
    if (!user) return res.status(404).json({ ok: false, message: "User not found" });
    if (user.role !== "admin" && user.role !== "director") return res.status(400).json({ ok: false, message: "User is not admin/director" });

    const machineIds = machinistReq.requestedMachineIds || [];
    for (const mid of machineIds) {
      const machine = await machineRepo.findOne({ where: { id: mid } });
      if (machine) {
        const existing = await userMachineRepo.findOne({ where: { user: { id: user.id }, machine: { id: mid } } });
        if (!existing) await userMachineRepo.save(userMachineRepo.create({ user: { id: user.id }, machine: { id: mid } }));
      }
    }
    user.alsoMachinistApprovedAt = new Date();
    if (machinistReq.pinHash) user.pinHash = machinistReq.pinHash;
    await userRepo.save(user);
    machinistReq.status = "approved";
    machinistReq.approvedAt = new Date();
    machinistReq.approvedById = directorId;
    await reqRepo.save(machinistReq);

    const target = await userRepo.findOne({
      where: { id: user.id },
      select: ["id", "fullName", "role"],
    });
    void notifyAllStaff(
      `${target?.fullName || "A staff member"} was granted Machinist access (${roleLabel(target?.role, true)}).`,
      "role_change",
      {
        userId: user.id,
        fullName: target?.fullName,
        role: target?.role,
        alsoMachinistApproved: true,
      }
    ).catch((err) => console.error("[Auth] machinist approve notify failed:", err));

    res.json({ ok: true, message: "Approved. User can now use “Login as machinist”." });
  } catch (err) {
    console.error("Approve machinist request error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

/** Director: reject a machinist request */
export const rejectMachinistRequest = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "Invalid request id" });
    const reqRepo = AppDataSource.getRepository(MachinistRequest);
    const machinistReq = await reqRepo.findOne({ where: { id, status: "pending" } });
    if (!machinistReq) return res.status(404).json({ ok: false, message: "Request not found or already processed" });
    machinistReq.status = "rejected";
    await reqRepo.save(machinistReq);
    res.json({ ok: true, message: "Request rejected" });
  } catch (err) {
    console.error("Reject machinist request error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

/** Machinist login with email + PIN (Fulcrum style). Allows role machinist or admin/director with alsoMachinistApprovedAt. */
export const loginMachinist = async (req: Request, res: Response) => {
  try {
    const { email, pin } = req.body;
    const emailStr = String(email || "").trim().toLowerCase();
    const pinStr = String(pin || "").trim();
    if (!emailStr)
      return res.status(400).json({ ok: false, message: "Email is required" });
    if (!pinStr || !/^\d{4}$/.test(pinStr))
      return res.status(400).json({ ok: false, message: "Valid 4-digit PIN required" });

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({
      where: { email: emailStr },
      select: ["id", "fullName", "email", "role", "pinHash", "approvalStatus", "alsoMachinistApprovedAt"],
    });

    if (!user || !user.pinHash)
      return res.status(401).json({ ok: false, message: "Invalid email or PIN" });
    const isMachinist = user.role === "machinist";
    const isDualRole = (user.role === "admin" || user.role === "director") && !!user.alsoMachinistApprovedAt;
    if (!isMachinist && !isDualRole)
      return res.status(401).json({ ok: false, message: "Invalid email or PIN" });

    const pinMatch = await comparePassword(pinStr, user.pinHash);
    if (!pinMatch)
      return res.status(401).json({ ok: false, message: "Invalid email or PIN" });

    if (user.approvalStatus === "pending")
      return res.status(403).json({ ok: false, message: "Your account is pending admin approval." });
    if (user.approvalStatus === "blocked")
      return res.status(403).json({ ok: false, message: "Your account is blocked. Contact admin." });
    if (user.approvalStatus === "rejected")
      return res.status(401).json({ ok: false, message: "Account does not exist." });

    const token = await sendAuthCookie(res, user.id);
    await recordLoginSession(user.id, req);
    void sendLoginLogoutEmail(user, "login", { method: "machinist PIN" }).catch((err) =>
      console.warn("[Auth] Machinist login email skipped/failed:", err?.message || err)
    );
    res.json({
      ok: true,
      message: "Login successful",
      token,
      user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role },
    });
  } catch (err) {
    console.error("Login machinist error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

const MACHINIST_TERMINAL_TTL_MS = 5 * 60 * 1000;

async function findActiveAssignmentIdForMachine(machineId: number): Promise<number | null> {
  const { resolveTerminalOpenAssignmentId } = await import("../services/terminalOpenAssignment");
  return resolveTerminalOpenAssignmentId(machineId);
}

/**
 * Shop-floor terminal login: PIN + selected machine/process only (no email).
 * Issues a 5-minute machinist_terminal session cookie.
 */
export const loginMachinistTerminal = async (req: Request, res: Response) => {
  try {
    const rate = checkPinRateLimit(req);
    if (rate.lockedOut) {
      return res.status(429).json({ ok: false, message: rate.message, lockedOut: true });
    }

    const pinStr = String(req.body?.pin || "").trim();
    const machineId = Number(req.body?.machineId);
    if (!pinStr || !/^\d{4}$/.test(pinStr)) {
      return res.status(400).json({ ok: false, message: "Valid 4-digit PIN required" });
    }
    if (!Number.isFinite(machineId) || machineId <= 0) {
      return res.status(400).json({ ok: false, message: "machineId is required" });
    }

    const machine = await AppDataSource.getRepository(Machine).findOne({
      where: { id: machineId },
      select: ["id", "name", "category", "status", "isActive"],
    });
    if (!machine || String(machine.status || "").toLowerCase() === "retired" || machine.isActive === false) {
      return res.status(404).json({ ok: false, message: "Machine or process not found" });
    }

    const userRepo = AppDataSource.getRepository(User);
    const users = await userRepo.find({
      where: [
        { role: "machinist", pinHash: Not(IsNull()) },
        { role: "admin", pinHash: Not(IsNull()) },
        { role: "director", pinHash: Not(IsNull()) },
      ],
      select: ["id", "fullName", "email", "role", "pinHash", "approvalStatus", "alsoMachinistApprovedAt"],
    });

    const matchedUsers: User[] = [];
    for (const u of users) {
      if (!u.pinHash) continue;
      const isMachinist = u.role === "machinist";
      const isDual =
        (u.role === "admin" || u.role === "director") && !!u.alsoMachinistApprovedAt;
      if (!isMachinist && !isDual) continue;
      try {
        if (await comparePassword(pinStr, u.pinHash)) matchedUsers.push(u);
      } catch {
        continue;
      }
    }

    if (matchedUsers.length > 1) {
      return res.status(409).json({
        ok: false,
        message: "This PIN is assigned to multiple users. Please contact admin to reset to a unique PIN.",
      });
    }

    const matchedUser = matchedUsers[0] || null;
    if (!matchedUser) {
      recordPinFailure(req);
      return res.status(401).json({ ok: false, message: "Invalid PIN" });
    }

    if (matchedUser.approvalStatus === "pending")
      return res.status(403).json({ ok: false, message: "Your account is pending admin approval." });
    if (matchedUser.approvalStatus === "blocked")
      return res.status(403).json({ ok: false, message: "Your account is blocked. Contact admin." });
    if (matchedUser.approvalStatus === "rejected")
      return res.status(401).json({ ok: false, message: "Account does not exist." });

    const {
      userIsMachineTeamMember,
      getTagsForResource,
      getMachineDirectAssigneeUserIds,
    } = await import("../services/workflow/resourceTagAccess");
    const tags = await getTagsForResource(machineId);
    const directAssignees = await getMachineDirectAssigneeUserIds(machineId);
    const machineHasTeam = tags.length > 0 || directAssignees.length > 0;
    if (machineHasTeam) {
      const allowed = await userIsMachineTeamMember(matchedUser.id, machineId);
      if (!allowed) {
        return res.status(403).json({
          ok: false,
          message: "You are not assigned to this workcenter. Contact your line manager.",
        });
      }
    }

    clearPinAttempts(req);

    const expiresAt = Date.now() + MACHINIST_TERMINAL_TTL_MS;
    const token = await sendAuthCookie(res, matchedUser.id, {
      expiresIn: "5m",
      maxAgeMs: MACHINIST_TERMINAL_TTL_MS,
      sessionKind: "machinist_terminal",
      machineId,
    });
    await recordLoginSession(matchedUser.id, req);

    const activeAssignmentId = await findActiveAssignmentIdForMachine(machineId);
    const redirect = activeAssignmentId ? "operation" : "dashboard";

    res.json({
      ok: true,
      message: "Login successful",
      token,
      user: {
        id: matchedUser.id,
        fullName: matchedUser.fullName,
        email: matchedUser.email,
        role: matchedUser.role,
      },
      machineId,
      machineName: machine.name,
      expiresAt,
      activeAssignmentId,
      redirect,
      sessionKind: "machinist_terminal",
    });
  } catch (err) {
    console.error("Login machinist terminal error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const loginPin = async (req: Request, res: Response) => {
  try {
    const rate = checkPinRateLimit(req);
    if (rate.lockedOut) {
      return res.status(429).json({ ok: false, message: rate.message, lockedOut: true });
    }

    const { pin } = req.body;
    const pinStr = String(pin || "").trim();
    if (!pinStr || !/^\d{4}$/.test(pinStr))
      return res.status(400).json({ ok: false, message: "Valid 4-digit PIN required" });

    const userRepo = AppDataSource.getRepository(User);
    // Search machinists, admins, and directors — all can have PINs and clock in
    const users = await userRepo.find({
      where: [
        { role: "machinist", pinHash: Not(IsNull()) },
        { role: "admin", pinHash: Not(IsNull()) },
        { role: "director", pinHash: Not(IsNull()) },
      ],
      select: ["id", "fullName", "role", "pinHash", "approvalStatus"],
    });

    const matchedUsers: User[] = [];
    for (const u of users) {
      if (!u.pinHash) continue;
      try {
        if (await comparePassword(pinStr, u.pinHash)) {
          matchedUsers.push(u);
        }
      } catch {
        continue;
      }
    }

    if (matchedUsers.length > 1) {
      return res.status(409).json({
        ok: false,
        message: "This PIN is assigned to multiple users. Please contact admin to reset to a unique PIN.",
      });
    }

    const matchedUser = matchedUsers[0] || null;

    if (!matchedUser) {
      recordPinFailure(req);
      return res.status(401).json({ ok: false, message: "Invalid PIN" });
    }

    if (matchedUser.approvalStatus === "pending")
      return res.status(403).json({ ok: false, message: "Your account is pending admin approval." });
    if (matchedUser.approvalStatus === "blocked")
      return res.status(403).json({ ok: false, message: "Your account is blocked. Contact admin." });
    if (matchedUser.approvalStatus === "rejected")
      return res.status(401).json({ ok: false, message: "Account does not exist." });

    clearPinAttempts(req);

    try {
      const token = await sendAuthCookie(res, matchedUser.id);
      await recordLoginSession(matchedUser.id, req);
      res.json({
        ok: true,
        message: "Login successful",
        token,
        user: { id: matchedUser.id, fullName: matchedUser.fullName, role: matchedUser.role },
      });
    } catch (cookieErr: any) {
      console.error("Login PIN sendAuthCookie error:", cookieErr);
      return res.status(500).json({ ok: false, message: "Server configuration error. Check JWT_SECRET." });
    }
  } catch (err) {
    console.error("Login PIN error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const validatePin = async (req: Request, res: Response) => {
  try {
    const rate = checkPinRateLimit(req);
    if (rate.lockedOut) {
      return res.status(429).json({ ok: false, message: rate.message, lockedOut: true });
    }

    const { pin } = req.body;
    const pinStr = String(pin || "").trim();
    if (!pinStr || !/^\d{4}$/.test(pinStr))
      return res.status(400).json({ ok: false, message: "Valid 4-digit PIN required" });

    const userRepo = AppDataSource.getRepository(User);
    // Search machinists, admins, and directors — all can have PINs and clock in
    const users = await userRepo.find({
      where: [
        { role: "machinist", pinHash: Not(IsNull()) },
        { role: "admin", pinHash: Not(IsNull()) },
        { role: "director", pinHash: Not(IsNull()) },
      ],
      select: ["id", "fullName", "pinHash", "approvalStatus"],
    });

    const matchedUsers: User[] = [];
    for (const u of users) {
      if (u.pinHash && (await comparePassword(pinStr, u.pinHash))) {
        matchedUsers.push(u);
      }
    }

    if (matchedUsers.length > 1) {
      return res.status(409).json({
        ok: false,
        message: "This PIN is assigned to multiple users. Please contact admin to reset to a unique PIN.",
      });
    }

    const matchedUser = matchedUsers[0] || null;

    if (!matchedUser) {
      recordPinFailure(req);
      return res.status(401).json({ ok: false, message: "Invalid PIN" });
    }

    if (matchedUser.approvalStatus === "pending")
      return res.status(403).json({ ok: false, message: "Your account is pending admin approval." });
    if (matchedUser.approvalStatus === "blocked")
      return res.status(403).json({ ok: false, message: "Your account is blocked. Contact admin." });
    if (matchedUser.approvalStatus === "rejected")
      return res.status(401).json({ ok: false, message: "Account does not exist." });

    clearPinAttempts(req);

    res.json({
      ok: true,
      userId: matchedUser.id,
      fullName: matchedUser.fullName,
    });
  } catch (err) {
    console.error("Validate PIN error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const listEmployeeSessions = async (req: Request, res: Response) => {
  try {
    const actorId = (req as any).userId as number;
    const actorRole = String((req as any).userRole || "").toLowerCase();
    const targetId = parseInt(req.params.id, 10);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ ok: false, message: "Invalid employee id" });
    }

    const isSelf = actorId === targetId;
    const isDirector = actorRole === "director";
    if (!isSelf && !isDirector) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }

    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "20"), 10) || 20));
    const repo = AppDataSource.getRepository(UserSessionLog);
    const rows = await repo.find({
      where: { userId: targetId },
      order: { loginAt: "DESC" },
      take: limit,
    });

    const sessions = await Promise.all(
      rows.map(async (s) => {
        const active = !s.logoutAt;
        const locationLabel = await lookupIpLocation(s.ipAddress);
        return {
          id: s.id,
          loginAt: s.loginAt,
          logoutAt: s.logoutAt,
          lastHeartbeatAt: s.lastHeartbeatAt,
          ipAddress: s.ipAddress,
          userAgent: s.userAgent,
          deviceLabel: parseDeviceLabel(s.userAgent),
          locationLabel,
          active,
        };
      })
    );

    const activeCount = sessions.filter((s) => s.active).length;
    return res.json({
      ok: true,
      sessions,
      activeCount,
      note:
        "Shows password/PIN login sessions (device, IP, approximate location). Kiosk PIN clock-ins alone are not listed here.",
    });
  } catch (err) {
    console.error("List employee sessions error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};

/** Force-logout all devices for a user by bumping session_version. */
export const logoutEmployeeDevices = async (req: Request, res: Response) => {
  try {
    const actorId = (req as any).userId as number;
    const actorRole = String((req as any).userRole || "").toLowerCase();
    const targetId = parseInt(req.params.id, 10);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ ok: false, message: "Invalid employee id" });
    }

    const isSelf = actorId === targetId;
    const isPrivileged = actorRole === "director" || actorRole === "admin";
    if (!isSelf && !isPrivileged) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }

    await bumpSessionVersion(targetId);
    void writeSecurityAudit({
      action: "logout_all_devices",
      message: `Logged out all devices for user #${targetId}`,
      actorUserId: actorId,
      targetUserId: targetId,
      req,
    });

    if (isSelf) {
      res.clearCookie("auth_token", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
    }

    return res.json({ ok: true, message: "All devices logged out" });
  } catch (err) {
    console.error("Logout employee devices error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const adminResetEmployeePassword = async (req: Request, res: Response) => {
  try {
    const actorId = (req as any).userId as number;
    const actorRole = (req as any).userRole as string;

    const targetId = parseInt(req.params.id, 10);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ ok: false, message: "Invalid employee id" });
    }

    const body = (req.body || {}) as {
      mode?: string;
      newPassword?: string;
      logoutOtherDevices?: boolean;
    };
    const mode = String(body.mode || "set") as "set" | "link" | "temp";
    const logoutOtherDevices = body.logoutOtherDevices !== false; // default true

    const userRepo = AppDataSource.getRepository(User);
    const actor = await userRepo.findOne({
      where: { id: actorId },
      select: ["id", "fullName", "role"],
    });
    const target = await userRepo.findOne({ where: { id: targetId } });
    if (!target) return res.status(404).json({ ok: false, message: "Employee not found" });

    // Permanent password set — directors only
    if (mode === "set" || (!body.mode && body.newPassword)) {
      if (actorRole !== "director") {
        return res.status(403).json({ ok: false, message: "Only a director can set an employee password" });
      }
      const newPassword = String(body.newPassword || "");
      if (newPassword.length < 8) {
        return res.status(400).json({ ok: false, message: "Password must be at least 8 characters" });
      }
      if (targetId === actorId) {
        return res.status(400).json({ ok: false, message: "Use Change Password on your own profile instead" });
      }

      target.passwordHash = await hashPassword(newPassword);
      target.mustChangePassword = false;
      target.resetToken = null;
      target.resetTokenExpiresAt = null;
      await userRepo.save(target);

      let loggedOutDevices = false;
      if (logoutOtherDevices) {
        await bumpSessionVersion(target.id);
        loggedOutDevices = true;
      }

      const actorName = actor?.fullName || "a director";
      await notifyPasswordChangedByDirector(actorId, targetId, actorName);
      void writeSecurityAudit({
        action: "password_set_by_director",
        message: `${actorName} set password for ${target.fullName}${
          loggedOutDevices ? " and logged out their other devices" : ""
        }`,
        actorUserId: actorId,
        targetUserId: targetId,
        meta: { loggedOutDevices },
        req,
      });

      return res.json({
        ok: true,
        success: true,
        loggedOutDevices,
        message: loggedOutDevices
          ? `Password updated. ${target.fullName} has been notified and logged out of other devices.`
          : `Password updated. ${target.fullName} has been notified.`,
      });
    }

    if (actorRole !== "admin" && actorRole !== "director") {
      return res.status(403).json({ ok: false, message: "Only admin or director can reset passwords" });
    }

    if (mode === "link") {
      const emailSent = await sendPasswordResetLinkEmail(req, target);
      await logPasswordResetAudit(actorId, targetId, "link");
      return res.json({
        ok: true,
        success: true,
        message: emailSent
          ? "Reset link sent to employee email"
          : "Reset link created but email could not be sent (check SMTP)",
      });
    }

    return res.status(400).json({
      ok: false,
      message: "Temporary passwords are disabled. Set a permanent password or send a reset link.",
    });
  } catch (err) {
    console.error("Admin reset employee password error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const logout = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId as number | undefined;
    if (userId) {
      try {
        const userRepo = AppDataSource.getRepository(User);
        const user = await userRepo.findOne({
          where: { id: userId },
          select: ["id", "email", "fullName", "lastSeenAt"],
        });
        if (user) {
          user.lastSeenAt = new Date();
          await userRepo.save(user);
          void sendLoginLogoutEmail(user, "logout").catch((err) =>
            console.warn("[Auth] Logout email skipped/failed:", err?.message || err)
          );
        }
      } catch (mailErr) {
        console.warn("[Auth] Logout email lookup failed:", mailErr);
      }
      await UsageTrackingService.endOpenSessions(userId);
    }
  } catch (err) {
    console.error("[Auth] Failed to close usage session on logout:", err);
  }
  res.clearCookie("auth_token", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.json({ ok: true, message: "Logged out" });
};

export const approveAccount = async (req: Request, res: Response) => {
  try {
    const token = String(req.query.token || "");
    if (!token) return res.status(400).send("Missing token");
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { approvalToken: token } });
    if (!user) return res.status(404).send("Invalid token");
    user.approvalStatus = "approved";
    user.approvalToken = null;
    user.approvedAt = new Date();
    await userRepo.save(user);
    await sendApprovalStatusEmail(user, "approved");
    void notifyAllStaff(
      `${user.fullName} was added to the team as ${roleLabel(user.role, !!user.alsoMachinistApprovedAt)}.`,
      "member_added",
      {
        userId: user.id,
        fullName: user.fullName,
        role: user.role,
        alsoMachinistApproved: !!user.alsoMachinistApprovedAt,
      }
    ).catch((err) => console.error("[Auth] email-approve notify failed:", err));
    res.send("User approved successfully.");
  } catch (err) {
    console.error("Approve account error:", err);
    res.status(500).send("Server error");
  }
};

export const rejectAccount = async (req: Request, res: Response) => {
  try {
    const token = String(req.query.token || "");
    if (!token) return res.status(400).send("Missing token");
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { approvalToken: token } });
    if (!user) return res.status(404).send("Invalid token");
    await sendApprovalStatusEmail(user, "rejected");
    await userRepo.remove(user);
    res.send("User rejected and removed.");
  } catch (err) {
    console.error("Reject account error:", err);
    res.status(500).send("Server error");
  }
};

export const blockAccount = async (req: Request, res: Response) => {
  try {
    const token = String(req.query.token || "");
    if (!token) return res.status(400).send("Missing token");
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { approvalToken: token } });
    if (!user) return res.status(404).send("Invalid token");
    user.approvalStatus = "blocked";
    user.approvalToken = null;
    user.blockedAt = new Date();
    await userRepo.save(user);
    await sendApprovalStatusEmail(user, "blocked");
    res.send("User blocked successfully.");
  } catch (err) {
    console.error("Block account error:", err);
    res.status(500).send("Server error");
  }
};
