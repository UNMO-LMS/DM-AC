import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { comparePassword } from "../utils/hash";
import {
  clearKioskCookie,
  sendKioskCookie,
  verifyKioskToken,
  KIOSK_COOKIE,
} from "../services/kioskAuth";
import {
  isEmailAllowedToUnlockKiosk,
  getKioskUnlockAllowlist,
  writeSecurityAudit,
} from "../services/securityAuditService";
import { UsageTrackingService } from "../services/usageTrackingService";

function clearAuthCookie(res: Response) {
  res.clearCookie("auth_token", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

/**
 * Deliberate shop-floor unlock. Sets `kiosk_token` and clears any leftover
 * `auth_token` so a prior director login on the same tablet cannot open the dashboard.
 * Open this once on the physical tablet via /app/kiosk/unlock.
 *
 * If KIOSK_UNLOCK_EMAILS is set, ONLY those accounts may unlock (still must be admin/director).
 */
export async function unlockKiosk(req: Request, res: Response) {
  try {
    const email = String(req.body?.email || req.body?.adminEmail || "").trim();
    const password = String(req.body?.password || req.body?.adminPassword || "");
    if (!email || !password) {
      return res.status(400).json({ ok: false, message: "Email and password required" });
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { email } });
    if (!user) return res.status(401).json({ ok: false, message: "Invalid credentials" });
    if (user.approvalStatus === "blocked") {
      return res.status(403).json({ ok: false, message: "Account blocked" });
    }
    if (user.approvalStatus !== "approved") {
      return res.status(403).json({ ok: false, message: "Account not approved" });
    }

    const match = await comparePassword(password, user.passwordHash);
    if (!match) return res.status(401).json({ ok: false, message: "Invalid credentials" });

    if (!isEmailAllowedToUnlockKiosk(user.email, user.role)) {
      const allow = getKioskUnlockAllowlist();
      void writeSecurityAudit({
        action: "kiosk_unlock_denied",
        message: `${user.email} attempted kiosk unlock but is not authorized`,
        actorUserId: user.id,
        targetUserId: user.id,
        meta: { allowlistConfigured: !!allow },
        req,
      });
      return res.status(403).json({
        ok: false,
        message: allow
          ? "Only the designated kiosk unlock account can unlock this tablet"
          : "Only Director or Admin can unlock a kiosk device",
      });
    }

    // Drop any prior full MRP session on this browser so catch-all / home cannot
    // land on the director dashboard while the tablet is meant for Clock In only.
    clearAuthCookie(res);
    sendKioskCookie(res, user.id);

    try {
      await UsageTrackingService.startSession(user.id, req);
    } catch {
      /* ignore */
    }

    void writeSecurityAudit({
      action: "kiosk_unlock",
      message: `${user.fullName} unlocked the clock-in kiosk`,
      actorUserId: user.id,
      targetUserId: user.id,
      req,
    });

    return res.json({
      ok: true,
      message: "Kiosk unlocked",
      kiosk: true,
      user: { id: user.id, fullName: user.fullName, role: user.role },
    });
  } catch (err) {
    console.error("[Kiosk] unlock error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
}

/** Clears kiosk_token only — leaves any normal auth_token alone. */
export async function lockKiosk(_req: Request, res: Response) {
  clearKioskCookie(res);
  return res.json({ ok: true, message: "Kiosk locked" });
}

/** Whether this browser has an active kiosk_token (does not require auth_token). */
export async function kioskStatus(req: Request, res: Response) {
  const token = req.cookies?.[KIOSK_COOKIE];
  if (!token) {
    return res.json({ ok: true, kiosk: false });
  }
  const decoded = verifyKioskToken(token);
  if (!decoded) {
    clearKioskCookie(res);
    return res.json({ ok: true, kiosk: false });
  }

  const userRepo = AppDataSource.getRepository(User);
  const user = await userRepo.findOne({
    where: { id: decoded.id },
    select: ["id", "fullName", "role", "approvalStatus"],
  });
  if (!user || user.approvalStatus === "blocked") {
    clearKioskCookie(res);
    return res.json({ ok: true, kiosk: false });
  }

  return res.json({
    ok: true,
    kiosk: true,
    user: { id: user.id, fullName: user.fullName, role: user.role },
  });
}

/** Renew kiosk_token for unattended tablets (does not touch auth_token). */
export async function refreshKiosk(req: Request, res: Response) {
  const token = req.cookies?.[KIOSK_COOKIE];
  const decoded = token ? verifyKioskToken(token) : null;
  if (!decoded) {
    clearKioskCookie(res);
    return res.status(401).json({ ok: false, message: "No active kiosk session" });
  }

  const userRepo = AppDataSource.getRepository(User);
  const user = await userRepo.findOne({
    where: { id: decoded.id },
    select: ["id", "approvalStatus", "role"],
  });
  if (!user || user.approvalStatus === "blocked") {
    clearKioskCookie(res);
    return res.status(401).json({ ok: false, message: "Kiosk session invalid" });
  }

  sendKioskCookie(res, user.id);
  return res.json({ ok: true, kiosk: true });
}
