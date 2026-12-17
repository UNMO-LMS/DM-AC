import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { presenceTracker } from "../services/presenceService";
import {
  KIOSK_COOKIE,
  isKioskAllowedApi,
  verifyKioskToken,
} from "../services/kioskAuth";

/** React auth pages must load without a session (otherwise /app/login → /app/login loop). */
const PUBLIC_APP_PATHS = new Set([
  "/app/login",
  "/app/signup",
  "/app/forgot-password",
  "/app/reset-password",
  "/app/machinist-portal",
  "/app/clock-in",
  "/app/kiosk",
  "/app/kiosk/unlock",
]);

function normalizeAppPathname(pathname: string): string {
  // Tablets/browsers often add a trailing slash; exact Set matches would miss
  // and bounce unauthenticated users to /app/login (then director dashboard if logged in).
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

function isPublicAppRoute(req: Request): boolean {
  const pathname = normalizeAppPathname(req.originalUrl.split("?")[0]);
  // Vendor NDA signing link (token in path) — no staff session required
  if (pathname.startsWith("/app/vendor-nda/")) return true;
  return PUBLIC_APP_PATHS.has(pathname);
}

function isAppShellAsset(req: Request): boolean {
  const pathname = req.originalUrl.split("?")[0];
  if (/\/@(?:vite|react-refresh|fs)(?:\/|$)/.test(pathname)) return true;
  if (pathname.startsWith("/app/src/") || pathname.startsWith("/src/")) return true;
  if (pathname.startsWith("/app/node_modules/") || pathname.startsWith("/node_modules/")) return true;
  if (/\.(?:js|mjs|css|map|tsx?|jsx?|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|eot)$/i.test(pathname)) {
    return true;
  }
  return false;
}

function allowUnauthenticatedAppRequest(req: Request): boolean {
  return isPublicAppRoute(req) || isAppShellAsset(req);
}

type AuthJwtPayload = {
  id: number;
  purpose?: string;
  sv?: number;
  sessionKind?: string;
  machineId?: number;
  exp?: number;
};

function clearAuthCookie(res: Response) {
  res.clearCookie("auth_token", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

/**
 * If this browser has a kiosk_token, only allow clock/kiosk APIs.
 * Devices without kiosk_token (normal admin laptops) are completely unaffected.
 */
function enforceKioskCookieRestriction(req: Request, res: Response): boolean {
  const kioskRaw = req.cookies?.[KIOSK_COOKIE];
  if (!kioskRaw) return false;

  const decoded = verifyKioskToken(kioskRaw);
  if (!decoded) return false;

  (req as any).kioskMode = true;
  (req as any).kioskUserId = decoded.id;

  const path = (req.originalUrl || "").split("?")[0];
  if (!path.startsWith("/api/")) return false; // SPA HTML — frontend redirects

  if (isKioskAllowedApi(path, req.method || "GET")) return false;

  res.status(403).json({
    ok: false,
    message: "This device is in kiosk mode and can only use Clock In / Out.",
    kiosk: true,
  });
  return true;
}

async function attachFromAuthToken(
  req: Request,
  token: string
): Promise<"ok" | "blocked" | "invalid" | "machinist_expired"> {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as AuthJwtPayload;
    // Legacy: ignore purpose=kiosk on auth_token (we no longer issue those)
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({
      where: { id: decoded.id },
      select: ["id", "approvalStatus", "sessionVersion"],
    });
    if (!user || user.approvalStatus === "blocked") return "blocked";
    // Tokens without `sv` (pre-migration) are accepted until password reset bumps version.
    const tokenSv = typeof decoded.sv === "number" ? decoded.sv : 0;
    const currentSv = user.sessionVersion ?? 0;
    if (tokenSv !== currentSv) return "invalid";
    (req as any).userId = decoded.id;
    if (decoded.sessionKind === "machinist_terminal") {
      (req as any).sessionKind = "machinist_terminal";
      if (decoded.machineId != null) (req as any).terminalMachineId = decoded.machineId;
      if (typeof decoded.exp === "number") (req as any).sessionExpiresAt = decoded.exp * 1000;
    }
    return "ok";
  } catch (err: any) {
    if (err?.name === "TokenExpiredError") {
      try {
        const decoded = jwt.decode(token) as AuthJwtPayload | null;
        if (decoded?.sessionKind === "machinist_terminal") return "machinist_expired";
      } catch {
        /* ignore */
      }
    }
    return "invalid";
  }
}

async function attachFromKioskToken(req: Request): Promise<boolean> {
  const kioskRaw = req.cookies?.[KIOSK_COOKIE];
  if (!kioskRaw) return false;
  const decoded = verifyKioskToken(kioskRaw);
  if (!decoded) return false;

  const userRepo = AppDataSource.getRepository(User);
  const user = await userRepo.findOne({
    where: { id: decoded.id },
    select: ["id", "approvalStatus"],
  });
  if (!user || user.approvalStatus === "blocked") return false;

  // Authenticate as the unlocking admin for clock APIs, without a normal session
  if (!(req as any).userId) {
    (req as any).userId = decoded.id;
  }
  (req as any).kioskMode = true;
  (req as any).authPurpose = "kiosk";
  return true;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== "string") return null;
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return null;
  return token.trim() || null;
}

function getQueryToken(req: Request): string | null {
  // Allow a token via query string for authenticated file downloads (e.g. PDFs
  // opened in the device browser / mobile app) where request headers cannot be set.
  const raw = req.query?.token;
  const token = Array.isArray(raw) ? raw[0] : raw;
  return typeof token === "string" && token.trim() ? token.trim() : null;
}

function getAuthToken(req: Request): string | null {
  return req.cookies?.auth_token || getBearerToken(req) || getQueryToken(req);
}

/** Attach userId when a valid auth cookie or Bearer token exists; never blocks the request. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = getAuthToken(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as AuthJwtPayload;
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOne({
        where: { id: decoded.id },
        select: ["id", "approvalStatus", "sessionVersion"],
      });
      if (user && user.approvalStatus !== "blocked") {
        const tokenSv = typeof decoded.sv === "number" ? decoded.sv : 0;
        if (tokenSv === (user.sessionVersion ?? 0)) {
          (req as any).userId = decoded.id;
        }
      }
    } catch {
      // ignore
    }
  }
  await attachFromKioskToken(req);
  next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const isApi = req.originalUrl.startsWith("/api/") || req.baseUrl.startsWith("/api/");

  // Kiosk tablet restriction first (based on kiosk_token, not auth_token)
  if (enforceKioskCookieRestriction(req, res)) return;

  const authToken = getAuthToken(req);
  const hasKiosk = !!verifyKioskToken(req.cookies?.[KIOSK_COOKIE] || "");

  if (!authToken && !hasKiosk) {
    if (!isApi && allowUnauthenticatedAppRequest(req)) return next();
    return isApi
      ? res.status(401).json({ ok: false, message: "Unauthorized" })
      : res.redirect("/app/login");
  }

  if (authToken) {
    const status = await attachFromAuthToken(req, authToken);
    if (status === "blocked") {
      clearAuthCookie(res);
      if (!isApi && allowUnauthenticatedAppRequest(req)) return next();
      return isApi
        ? res.status(401).json({ ok: false, message: "Account blocked. You have been logged out." })
        : res.redirect("/app/login");
    }
    if (status === "machinist_expired") {
      clearAuthCookie(res);
      if (!isApi && allowUnauthenticatedAppRequest(req)) return next();
      return isApi
        ? res.status(401).json({
            ok: false,
            code: "MACHINIST_SESSION_EXPIRED",
            message: "Machinist session expired. Please sign in again.",
          })
        : res.redirect("/app/machinist-portal");
    }
    if (status === "invalid") {
      clearAuthCookie(res);
      // Fall through to kiosk-only auth if present
      if (!hasKiosk) {
        if (!isApi && allowUnauthenticatedAppRequest(req)) return next();
        return isApi
          ? res.status(401).json({ ok: false, message: "Unauthorized" })
          : res.redirect("/app/login");
      }
    }
  }

  if (!(req as any).userId) {
    const ok = await attachFromKioskToken(req);
    if (!ok) {
      if (!isApi && allowUnauthenticatedAppRequest(req)) return next();
      return isApi
        ? res.status(401).json({ ok: false, message: "Unauthorized" })
        : res.redirect("/app/login");
    }
  } else {
    await attachFromKioskToken(req);
  }

  const userId = (req as any).userId as number;
  if (userId) {
    presenceTracker.touch(userId);
    void AppDataSource.getRepository(User)
      .update({ id: userId }, { lastSeenAt: new Date() })
      .catch((err) => console.warn("Last seen update failed:", err));
  }

  next();
}
