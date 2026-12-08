import { randomUUID } from "crypto";
import { AppDataSource } from "../config/data-source";
import { SecurityAuditLog } from "../entity/SecurityAuditLog";
import { User } from "../entity/User";
import { UsageTrackingService } from "./usageTrackingService";

function clientMeta(req?: { ip?: string; headers?: any; socket?: any }) {
  if (!req) return { ipAddress: null as string | null, userAgent: null as string | null };
  const forwarded = req.headers?.["x-forwarded-for"];
  const ip =
    (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : null) ||
    req.ip ||
    req.socket?.remoteAddress ||
    null;
  const ua =
    typeof req.headers?.["user-agent"] === "string"
      ? req.headers["user-agent"].slice(0, 512)
      : null;
  return { ipAddress: ip, userAgent: ua };
}

export function parseDeviceLabel(userAgent?: string | null): string {
  if (!userAgent) return "Unknown device";
  const ua = userAgent;
  if (/iPad/i.test(ua)) return "iPad";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/Android/i.test(ua) && /Mobile/i.test(ua)) return "Android phone";
  if (/Android/i.test(ua)) return "Android tablet";
  if (/Windows NT/i.test(ua)) return "Windows PC";
  if (/Macintosh/i.test(ua)) return "Mac";
  if (/CrOS/i.test(ua)) return "Chromebook";
  if (/Linux/i.test(ua)) return "Linux PC";
  return "Web browser";
}

function normalizeIp(ip?: string | null): string | null {
  if (!ip) return null;
  const cleaned = ip.replace(/^::ffff:/i, "").trim();
  return cleaned || null;
}

function isPrivateIp(ip: string): boolean {
  if (ip === "::1" || ip === "127.0.0.1" || ip === "localhost") return true;
  if (ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.")) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  return false;
}

const ipLocationCache = new Map<string, { label: string; at: number }>();
const IP_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

/** Approximate city/region from public IP (best-effort; private IPs → Local network). */
export async function lookupIpLocation(ipRaw?: string | null): Promise<string | null> {
  const ip = normalizeIp(ipRaw);
  if (!ip) return null;
  if (isPrivateIp(ip)) return "Local network / office";

  const cached = ipLocationCache.get(ip);
  if (cached && Date.now() - cached.at < IP_CACHE_TTL_MS) return cached.label;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,city,regionName,country`, {
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      status?: string;
      city?: string;
      regionName?: string;
      country?: string;
    };
    if (data.status !== "success") return null;
    const parts = [data.city, data.regionName, data.country].filter(Boolean);
    const label = parts.length ? parts.join(", ") : null;
    if (label) ipLocationCache.set(ip, { label, at: Date.now() });
    return label;
  } catch {
    return null;
  }
}

export async function writeSecurityAudit(opts: {
  action: string;
  message: string;
  actorUserId?: number | null;
  targetUserId?: number | null;
  meta?: Record<string, unknown> | null;
  req?: any;
}) {
  try {
    const { ipAddress, userAgent } = clientMeta(opts.req);
    const repo = AppDataSource.getRepository(SecurityAuditLog);
    await repo.save(
      repo.create({
        id: randomUUID(),
        action: opts.action,
        message: opts.message.slice(0, 512),
        actorUserId: opts.actorUserId ?? null,
        targetUserId: opts.targetUserId ?? null,
        meta: opts.meta || null,
        ipAddress,
        userAgent,
      })
    );
  } catch (err) {
    console.error("[SecurityAudit] write failed:", err);
  }
}

/** Bump session_version so existing JWTs for this user become invalid. */
export async function bumpSessionVersion(userId: number): Promise<number> {
  const userRepo = AppDataSource.getRepository(User);
  const user = await userRepo.findOne({
    where: { id: userId },
    select: ["id", "sessionVersion"],
  });
  if (!user) return 0;
  const next = (user.sessionVersion || 0) + 1;
  await userRepo.update({ id: userId }, { sessionVersion: next });
  await UsageTrackingService.endOpenSessions(userId);
  return next;
}

/**
 * Authorized kiosk unlockers.
 * If KIOSK_UNLOCK_EMAILS is set (comma-separated), ONLY those emails may unlock.
 * Otherwise any approved admin/director may unlock (legacy behaviour).
 */
export function getKioskUnlockAllowlist(): string[] | null {
  const raw = (process.env.KIOSK_UNLOCK_EMAILS || "").trim();
  if (!raw) return null;
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isEmailAllowedToUnlockKiosk(email: string, role: string): boolean {
  const allow = getKioskUnlockAllowlist();
  const r = (role || "").toLowerCase();
  if (r !== "admin" && r !== "director") return false;
  if (!allow) return true;
  return allow.includes(email.trim().toLowerCase());
}
