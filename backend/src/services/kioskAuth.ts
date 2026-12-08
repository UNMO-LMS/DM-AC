import { Response } from "express";
import jwt from "jsonwebtoken";

export const KIOSK_COOKIE = "kiosk_token";

/** Default 30 days — shop-floor tablets stay unlocked; renewed via /api/kiosk/refresh. */
function kioskMaxAgeMs(): number {
  const days = Number(process.env.KIOSK_TOKEN_MAX_AGE_DAYS || "30");
  if (!Number.isFinite(days) || days < 1) return 30 * 24 * 60 * 60 * 1000;
  return Math.min(days, 365) * 24 * 60 * 60 * 1000;
}

function kioskJwtExpiresInSeconds(): number {
  const days = Number(process.env.KIOSK_TOKEN_MAX_AGE_DAYS || "30");
  if (!Number.isFinite(days) || days < 1) return 30 * 24 * 60 * 60;
  return Math.min(days, 365) * 24 * 60 * 60;
}

export type KioskJwtPayload = {
  id: number;
  purpose: "kiosk";
  deviceScoped: true;
};

export function signKioskToken(userId: number): string {
  const secret = process.env.JWT_SECRET as jwt.Secret;
  if (!secret) throw new Error("JWT_SECRET not defined");
  const payload: KioskJwtPayload = {
    id: userId,
    purpose: "kiosk",
    deviceScoped: true,
  };
  return jwt.sign(payload, secret, { expiresIn: kioskJwtExpiresInSeconds() });
}

export function verifyKioskToken(token: string): KioskJwtPayload | null {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as KioskJwtPayload;
    if (decoded?.purpose !== "kiosk" || !decoded.id) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function sendKioskCookie(res: Response, userId: number) {
  const token = signKioskToken(userId);
  res.cookie(KIOSK_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: kioskMaxAgeMs(),
    path: "/",
  });
}

export function clearKioskCookie(res: Response) {
  res.clearCookie(KIOSK_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

/** APIs a shop-floor kiosk tablet is allowed to call. */
export function isKioskAllowedApi(path: string, method: string): boolean {
  const m = method.toUpperCase();
  if (
    path === "/api/kiosk/status" ||
    path === "/api/kiosk/lock" ||
    path === "/api/kiosk/refresh" ||
    path === "/api/auth/validate-pin"
  ) {
    return true;
  }
  if (path === "/api/clock/clock-in" || path === "/api/clock/clock-out") return m === "POST";
  if (path === "/api/clock/records" || path === "/api/clock/status" || path === "/api/clock/my-records") {
    return m === "GET";
  }
  if (path === "/api/users/employees") return m === "GET";
  if (path === "/api/activity/heartbeat") return m === "POST";
  // Allow reading /api/auth/me so the SPA can detect dual cookies; me reports kioskMode separately
  if (path === "/api/auth/me") return m === "GET";
  return false;
}
