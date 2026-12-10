import { Request, Response, NextFunction } from "express";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";

export function isEmailSettingsAdmin(email: string | null | undefined): boolean {
  const allowed = (process.env.EMAIL_SETTINGS_ADMIN_EMAIL || "").trim().toLowerCase();
  if (!allowed) return false;
  return (email || "").trim().toLowerCase() === allowed;
}

/** requireAuth must run first. 403 unless the login email matches EMAIL_SETTINGS_ADMIN_EMAIL. */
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
