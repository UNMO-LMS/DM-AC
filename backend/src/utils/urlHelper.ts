import { Request } from "express";

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function isLocalHost(value: string): boolean {
  const host = value.toLowerCase();
  return (
    host.includes("localhost") ||
    host.includes("127.0.0.1") ||
    host.includes("[::1]") ||
    host.includes("::1")
  );
}

function configuredAppUrl(): string | null {
  const envUrl =
    process.env.APP_URL ||
    process.env.FRONTEND_URL ||
    process.env.PUBLIC_APP_URL ||
    process.env.API_BASE_URL;
  if (!envUrl?.trim()) return null;
  return stripTrailingSlash(envUrl.trim());
}

/** Origin of the request that hit this process (honours the reverse-proxy host). */
export function originFromRequest(req: Request): string | null {
  const host = String(req.get("x-forwarded-host") || req.get("host") || "")
    .split(",")[0]
    .trim();
  if (!host) return null;
  const forwardedProto = String(req.get("x-forwarded-proto") || "")
    .split(",")[0]
    .trim();
  const proto = forwardedProto || (isLocalHost(host) ? "http" : req.protocol || "https");
  return stripTrailingSlash(`${proto}://${host}`);
}

/** Public origin seen by this process. Never shared across servers. */
let observedPublicOrigin: string | null = null;

export function rememberPublicOrigin(req: Request): void {
  if (process.env.NODE_ENV !== "production") return;
  const origin = originFromRequest(req);
  if (origin && !isLocalHost(origin)) {
    observedPublicOrigin = origin;
  }
}

export function clearRememberedPublicOrigin(): void {
  observedPublicOrigin = null;
}

/**
 * Base URL for the customer feedback form.
 * Submissions are stored on the server that serves the form, so the link must
 * be this deployment only: local stays on localhost, strategic on strategic,
 * ampracore on ampracore.
 */
export function resolveFeedbackFormBaseUrl(req?: Request): string | null {
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    if (req) {
      const fromReq = originFromRequest(req);
      if (fromReq && isLocalHost(fromReq)) return fromReq;
    }
    const envUrl = configuredAppUrl();
    if (envUrl && isLocalHost(envUrl)) return envUrl;
    const port = String(process.env.PORT || "4000").trim() || "4000";
    return `http://localhost:${port}`;
  }

  if (req) {
    const fromReq = originFromRequest(req);
    if (fromReq && !isLocalHost(fromReq)) return fromReq;
  }

  if (observedPublicOrigin) return observedPublicOrigin;

  const envUrl = configuredAppUrl();
  if (envUrl && !isLocalHost(envUrl)) return envUrl;
  return null;
}

export function feedbackFormUrl(orderId: number, req?: Request): string | null {
  const base = resolveFeedbackFormBaseUrl(req);
  if (!base) return null;
  return `${base}/feedback/sales-order/${orderId}`;
}

/**
 * Resolves the public app base URL for emails and links.
 * 1. Uses FRONTEND_URL, APP_URL, or API_BASE_URL environment variables if set and non-localhost.
 * 2. Uses incoming Request host headers if available and non-localhost.
 * 3. Fallback to env variables if available.
 * 4. Production fallback to "https://ampracore.com".
 */
export function resolveAppUrl(req?: Request): string {
  const envUrl = process.env.FRONTEND_URL || process.env.APP_URL || process.env.API_BASE_URL;
  if (envUrl && !envUrl.includes("localhost") && !envUrl.includes("127.0.0.1")) {
    return envUrl.replace(/\/+$/, "");
  }

  if (req) {
    const host = req.get("host") || req.get("x-forwarded-host");
    const proto = req.get("x-forwarded-proto") || req.protocol || "https";
    if (host && !host.includes("localhost") && !host.includes("127.0.0.1")) {
      return `${proto}://${host}`;
    }
  }

  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }

  return "https://ampracore.com";
}
