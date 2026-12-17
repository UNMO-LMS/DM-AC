import { Request, Response, NextFunction } from "express";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";

export function getEmailSettingsAdminAllowlist(): string[] {
  const raw = [
    process.env.EMAIL_SETTINGS_ADMIN_EMAIL || "",
    process.env.EMAIL_SETTINGS_ADMIN_EMAILS || "",
  ]
    .filter(Boolean)
    .join(",");
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;\s]+/)) {
    const email = part.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

export function isEmailSettingsAdmin(email: string | null | undefined): boolean {
  const allowlist = getEmailSettingsAdminAllowlist();
  if (allowlist.length === 0) return false;
  const normalized = (email || "").trim().toLowerCase();
  return Boolean(normalized) && allowlist.includes(normalized);
}

/** requireAuth must run first. 403 unless the login email is in EMAIL_SETTINGS_ADMIN_EMAIL(S). */
export async function requireEmailSettingsAdmin(req: Request, res: Response, next: NextFunction) {
  const userId = (req as any).userId as number | undefined;
  if (!userId) {
    res.status(401).json({ ok: false, message: "Unauthorized" });
    return;
  }

  try {
    const user = await AppDataSource.getRepository(User).findOne({
      where: { id: userId },
      select: ["id", "email", "fullName"],
    });
    if (!user || !isEmailSettingsAdmin(user.email)) {
      res.status(403).json({ ok: false, message: "Forbidden" });
      return;
    }
    (req as any).emailSettingsActor = user;
    next();
  } catch (err) {
    console.error("[EmailSettings] admin check failed:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}
