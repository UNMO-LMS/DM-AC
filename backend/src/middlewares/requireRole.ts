import { Request, Response, NextFunction } from "express";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { UserRole, canAccessRoute } from "../config/rolePermissions";

declare global {
  namespace Express {
    interface Request {
      userRole?: UserRole;
    }
  }
}

/** Load user role and attach to req. Must be used after requireAuth. */
export async function attachUserRole(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const userId = (req as any).userId;
  if (!userId) return next();
  try {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({
      where: { id: userId },
      select: ["id", "role"],
    });
    (req as any).userRole = user?.role || "admin";
    next();
  } catch (err) {
    console.error("attachUserRole error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
}

/** Check if current user can access this route. Returns 403 if denied. Use after requireAuth + attachUserRole. */
export function checkRouteAccess(req: Request, res: Response, next: NextFunction) {
  const fullPath = (req.originalUrl || "").split("?")[0];
  const role = ((req as any).userRole || "admin") as UserRole;
  if (canAccessRoute(role, fullPath)) return next();
  res.status(403).json({ ok: false, message: "Forbidden" });
}

/** Restrict route to specific roles. Must be used after requireAuth. */
export function requireRole(allowedRoles: UserRole[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const userId = (req as any).userId;
    if (!userId) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }

    try {
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOne({
        where: { id: userId },
        select: ["id", "role"],
      });
      if (!user) {
        return res.status(401).json({ ok: false, message: "User not found" });
      }

      const role = (user.role || "admin") as UserRole;
      (req as any).userRole = role;

      if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
        return res.status(403).json({ ok: false, message: "Forbidden" });
      }
      next();
    } catch (err) {
      console.error("requireRole error:", err);
      res.status(500).json({ ok: false, message: "Server error" });
    }
  };
}
