import { Request, Response } from "express";
import { UsageTrackingService } from "../services/usageTrackingService";

function isPrivileged(role: string) {
  return role === "director" || role === "admin";
}

function mustAllowUsageAccess(req: Request, targetUserId: number) {
  const viewerId = (req as any).userId as number | undefined;
  const viewerRole = (req as any).userRole as string | undefined;
  if (!viewerId || !viewerRole) return false;
  if (isPrivileged(viewerRole)) return true;
  return viewerId === targetUserId;
}

import { presenceTracker } from "../services/presenceService";

/** POST /api/activity/heartbeat — active-tab/background-tab poll from frontend */
export async function postHeartbeat(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as number | undefined;
    if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });
    presenceTracker.touch(userId);
    const session = await UsageTrackingService.heartbeat(userId, req);
    res.json({ ok: true, sessionId: session.id, lastHeartbeatAt: session.lastHeartbeatAt });
  } catch (err: any) {
    console.error("[Activity] heartbeat error:", err);
    res.status(500).json({ ok: false, message: err?.message || "Server error" });
  }
}

/** POST /api/activity/disconnect — sendBeacon signal when user closes browser tab */
export async function postDisconnect(req: Request, res: Response) {
  try {
    const userId = (req as any).userId as number | undefined;
    if (userId) {
      presenceTracker.disconnect(userId);
    }
    res.json({ ok: true });
  } catch {
    res.json({ ok: false });
  }
}

/** GET /api/employees/:id/usage — 30-day summary (self or admin/director) */
export async function getEmployeeUsage(req: Request, res: Response) {
  try {
    const userId = Number(req.params.id);
    if (!Number.isFinite(userId)) {
      return res.status(400).json({ ok: false, message: "Invalid employee id" });
    }
    if (!mustAllowUsageAccess(req, userId)) {
      return res.status(403).json({ ok: false, message: "Forbidden" });
    }

    const summary = await UsageTrackingService.getUsageSummary(userId, 30);
    res.json({
      ok: true,
      usage: {
        dailyUsage: summary.dailyUsage,
        loginCount30d: summary.loginCount30d,
        avgDailyMinutes: summary.avgDailyMinutes,
        lastActivityAt: summary.lastActivityAt,
      },
    });
  } catch (err: any) {
    console.error("[Activity] usage summary error:", err);
    res.status(500).json({ ok: false, message: err?.message || "Server error" });
  }
}
