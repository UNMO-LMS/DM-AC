import { Request, Response, NextFunction } from "express";

type Bucket = { count: number; windowStart: number };

const buckets = new Map<string, Bucket>();

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 40;

function clientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

/**
 * Simple in-memory rate limit for public vendor NDA routes (per process).
 * Returns 429 when exceeded; logs nothing PII-heavy.
 */
export function vendorNdaPublicRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = clientIp(req);
  const key = `${ip}:${req.method}:${req.baseUrl}`;
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now - bucket.windowStart > WINDOW_MS) {
    bucket = { count: 0, windowStart: now };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > MAX_PER_WINDOW) {
    res.status(429).json({ ok: false, message: "Too many requests. Please try again later." });
    return;
  }
  next();
}