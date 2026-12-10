import { Request, Response } from "express";

const MAX_BODY_BYTES = 4096;
const MAX_REQUESTS_PER_MINUTE = 30;

/** userId -> timestamps (ms) of recent posts */
const recentByUser = new Map<number, number[]>();

function pruneOld(timestamps: number[], now: number): number[] {
  const cutoff = now - 60_000;
  return timestamps.filter((t) => t >= cutoff);
}

function rateLimited(userId: number): boolean {
  const now = Date.now();
  const prev = recentByUser.get(userId) ?? [];
  const kept = pruneOld(prev, now);
  if (kept.length >= MAX_REQUESTS_PER_MINUTE) {
    recentByUser.set(userId, kept);
    return true;
  }
  kept.push(now);
  recentByUser.set(userId, kept);
  return false;
}

export const clientLogController = {
  post(req: Request, res: Response) {
    const userId = Number((req as any).userId);
    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }

    if (rateLimited(userId)) {
      return res.status(429).json({ ok: false, message: "Rate limit exceeded" });
    }

    let raw = "";
    try {
      raw = JSON.stringify(req.body ?? {});
    } catch {
      return res.status(400).json({ ok: false, message: "Invalid body" });
    }

    if (raw.length > MAX_BODY_BYTES) {
      return res.status(413).json({ ok: false, message: "Payload too large" });
    }

    const body = req.body as Record<string, unknown>;
    const level = String(body.level ?? "info").slice(0, 16);
    const event = String(body.event ?? "unknown").slice(0, 64);
    const role = String((req as any).userRole ?? "unknown").slice(0, 32);

    const { level: _l, event: _e, ...rest } = body;
    let payloadJson = "{}";
    try {
      payloadJson = JSON.stringify(rest);
    } catch {
      payloadJson = "{}";
    }

    console.log(
      `[CLIENT-LOG] user=${userId} role=${role} level=${level} event=${event} ${payloadJson}`
    );

    return res.json({ ok: true });
  },
};
