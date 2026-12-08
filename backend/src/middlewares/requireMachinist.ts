import { Request, Response, NextFunction } from "express";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";

export function requireMachinist(req: Request, res: Response, next: NextFunction) {
  const userId = (req as any).userId;
  if (!userId) {
    return res.status(401).json({ ok: false, message: "Unauthorized" });
  }

  AppDataSource.getRepository(User)
    .findOne({ where: { id: userId }, select: ["id", "role", "alsoMachinistApprovedAt"] })
    .then((user) => {
      if (!user) return res.status(403).json({ ok: false, message: "Machinist access required" });
      const isAdminOrDirector = user.role === "admin" || user.role === "director";
      const isMachinist = user.role === "machinist" || !!user.alsoMachinistApprovedAt;
      if (!isMachinist && !isAdminOrDirector) {
        return res.status(403).json({ ok: false, message: "Machinist access required" });
      }
      next();
    })
    .catch((err) => {
      console.error("[requireMachinist] error:", err);
      res.status(500).json({ ok: false, message: "Server error" });
    });
}
