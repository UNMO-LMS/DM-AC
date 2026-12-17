import nodemailer from "nodemailer";
import * as crypto from "crypto";
import * as fs from "fs";
import { loadEnv } from "./loadEnv";
import { isEmailsEnabled } from "./emailConfig";
import { normalizeEmailTypeKey, type EmailTypeKey } from "./emailTypeRegistry";
import { isEmailTypeEnabled, writeEmailLog } from "../services/emailPolicy.service";

loadEnv();

const smtpPort = Number(process.env.SMTP_PORT) || 587;

export const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: smtpPort,
  secure: smtpPort === 465,
  auth: process.env.SMTP_USER
    ? {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      }
    : undefined,
  tls: {
    rejectUnauthorized: false,
  },
  // Prevent create/save APIs from hanging forever when SMTP is unreachable.
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
});

/** Last send/verify failure — used by API handlers for clearer 503 messages. */
let lastMailError: string | null = null;

export function getLastMailError(): string | null {
  return lastMailError;
}

export function usesResend(): boolean {
  return Boolean((process.env.RESEND_API_KEY || "").trim());
}

/** True when either Resend or SMTP is configured for outbound mail. */
export function isOutboundEmailConfigured(): boolean {
  if (usesResend()) return true;
  return Boolean((process.env.SMTP_HOST || "").trim() && (process.env.SMTP_USER || "").trim());
}

/**
 * Build a valid From header.
 * Prefer MAIL_FROM / RESEND_FROM (Resend), then SMTP_FROM / SMTP_USER.
 * If the value already contains angle brackets, use it as-is.
 */
/** Strip stray wrapping quotes from .env values like `"Name" <email@domain>`. */
function normalizeFromHeader(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  // `"Strategic Innovations" <email@...>` → `Strategic Innovations <email@...>`
  return trimmed.replace(/^"([^"]+)"\s*</, "$1 <");
}

export function resolveMailFrom(displayName = "Strategic Innovations"): string {
  const raw = normalizeFromHeader(
    (
      process.env.MAIL_FROM ||
      process.env.RESEND_FROM ||
      process.env.SMTP_FROM ||
      process.env.SMTP_USER ||
      ""
    ).trim()
  );
  if (!raw) return `"${displayName}" <noreply@example.com>`;
  if (raw.includes("<") && raw.includes(">")) return raw;
  if (raw.includes("@")) return `"${displayName}" <${raw}>`;
  return `"${displayName}" <${process.env.SMTP_USER || raw}>`;
}

export function extractFromEmail(fromHeader: string): string | null {
  const normalized = normalizeFromHeader(fromHeader);
  const match = normalized.match(/<([^>]+)>/);
  if (match?.[1]) return match[1].trim().toLowerCase();
  return normalized.includes("@") ? normalized.trim().toLowerCase() : null;
}

export function extractFromDomain(fromHeader: string): string | null {
  const email = extractFromEmail(fromHeader);
  if (!email) return null;
  const parts = email.split("@");
  return parts.length === 2 ? parts[1].toLowerCase() : null;
}

/** List Resend domains and whether the configured From domain is verified. */
export async function checkResendHealth(): Promise<{
  ok: boolean;
  message: string;
  fromAddress?: string;
  fromDomain?: string;
  domains?: { name: string; status: string }[];
}> {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) {
    return { ok: false, message: "RESEND_API_KEY is not set" };
  }

  const from = resolveMailFrom();
  const fromAddress = extractFromEmail(from) || undefined;
  const fromDomain = extractFromDomain(from) || undefined;

  try {
    const res = await fetch("https://api.resend.com/domains", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15_000),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      message?: string;
      name?: string;
      data?: { name?: string; status?: string }[];
    };

    if (!res.ok) {
      return {
        ok: false,
        message: `Resend domains API ${res.status}: ${payload.message || payload.name || res.statusText}`,
        fromAddress,
        fromDomain,
      };
    }

    const domains = (payload.data || []).map((d) => ({
      name: String(d.name || ""),
      status: String(d.status || "unknown"),
    }));

    if (!fromDomain) {
      return {
        ok: false,
        message: `Could not parse domain from From header: ${from}`,
        fromAddress,
        fromDomain,
        domains,
      };
    }

    const match = domains.find((d) => d.name.toLowerCase() === fromDomain);
    if (!match) {
      return {
        ok: false,
        message: `Domain "${fromDomain}" is not added in Resend. Add it at resend.com/domains.`,
        fromAddress,
        fromDomain,
        domains,
      };
    }

    if (match.status !== "verified") {
      return {
        ok: false,
        message: `Domain "${fromDomain}" exists in Resend but status is "${match.status}" (must be "verified").`,
        fromAddress,
        fromDomain,
        domains,
      };
    }

    return {
      ok: true,
      message: `Resend OK — "${fromDomain}" is verified. From: ${from}`,
      fromAddress,
      fromDomain,
      domains,
    };
  } catch (err: any) {
    return {
      ok: false,
      message: `Resend health check failed: ${err?.message || err}`,
      fromAddress,
      fromDomain,
    };
  }
}

export function logEmailTransportSummary(): void {
  const transport = usesResend() ? "Resend API" : isOutboundEmailConfigured() ? "SMTP" : "not configured";
  const from = resolveMailFrom();
  console.log(`[Mail] Transport: ${transport} | From: ${from}`);
  if (!isEmailsEnabled()) {
    console.warn("[Mail] EMAILS_ENABLED=false — all outbound email is disabled (quotation/SO/job notifications will not send).");
  }
  if (usesResend() && process.env.SMTP_HOST) {
    console.log("[Mail] RESEND_API_KEY is set — SMTP_* is ignored for outbound mail.");
  }
  if (!isOutboundEmailConfigured()) {
    console.warn("[Mail] Outbound email is NOT configured. Set RESEND_API_KEY or SMTP_*.");
  }
}

export function resolveMailReplyTo(): string | undefined {
  const raw = (
    process.env.MAIL_REPLY_TO ||
    process.env.SMTP_USER ||
    extractFromEmail(resolveMailFrom()) ||
    ""
  ).trim();
  return raw.includes("@") ? raw : undefined;
}

function toAddressList(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);
  return String(value)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function bufferFromAttachmentContent(content: unknown): Buffer | null {
  if (!content) return null;
  if (Buffer.isBuffer(content)) return content;
  if (typeof content === "string") return Buffer.from(content);
  if (content instanceof Uint8Array) return Buffer.from(content);
  return null;
}

function guessContentType(filename: string): string | undefined {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  return undefined;
}

async function sendViaResend(options: nodemailer.SendMailOptions): Promise<boolean> {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) {
    lastMailError = "RESEND_API_KEY missing";
    return false;
  }

  const from = String(options.from || resolveMailFrom());
  const to = toAddressList(options.to);
  if (!to.length) {
    lastMailError = "No recipients (to)";
    return false;
  }

  const attachments: {
    filename: string;
    content: string;
    content_type?: string;
    content_id?: string;
    content_disposition?: string;
  }[] = [];
  for (const att of options.attachments || []) {
    const anyAtt = att as {
      filename?: string;
      content?: unknown;
      path?: string;
      contentType?: string;
      cid?: string;
      contentDisposition?: string;
    };
    if (!anyAtt.filename) continue;

    let buf = bufferFromAttachmentContent(anyAtt.content);
    if (!buf && anyAtt.path && fs.existsSync(anyAtt.path)) {
      buf = fs.readFileSync(anyAtt.path);
    }
    if (!buf) continue;

    const entry: {
      filename: string;
      content: string;
      content_type?: string;
      content_id?: string;
      content_disposition?: string;
    } = {
      filename: anyAtt.filename,
      content: buf.toString("base64"),
      content_type: anyAtt.contentType || guessContentType(anyAtt.filename),
    };
    if (anyAtt.cid) {
      entry.content_id = String(anyAtt.cid).replace(/^cid:/i, "");
      // Keep inline images out of Gmail's attachment chips when possible
      entry.content_disposition = anyAtt.contentDisposition || "inline";
    } else if (anyAtt.contentDisposition) {
      entry.content_disposition = anyAtt.contentDisposition;
    }
    attachments.push(entry);
  }

  const body: Record<string, unknown> = {
    from,
    to,
    subject: options.subject || "(no subject)",
  };
  const cc = toAddressList(options.cc);
  const bcc = toAddressList(options.bcc);
  if (cc.length) body.cc = cc;
  if (bcc.length) body.bcc = bcc;
  if (options.html) body.html = options.html;
  if (options.text) body.text = options.text;
  if (!options.html && !options.text) body.text = "";
  if (attachments.length) body.attachments = attachments;

  const replyTo = options.replyTo
    ? toAddressList(options.replyTo)
    : resolveMailReplyTo()
      ? [resolveMailReplyTo()!]
      : [];
  if (replyTo.length) body.reply_to = replyTo.length === 1 ? replyTo[0] : replyTo;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const payload = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (!res.ok) {
      lastMailError = `Resend API ${res.status}: ${payload.message || payload.name || res.statusText}`;
      console.error("❌ Resend send failed:", lastMailError, payload);
      return false;
    }
    console.log(`✅ Mail successfully dispatched [Resend] to ${to.join(", ")}. ID: ${payload.id || "n/a"}`);
    lastMailError = null;
    return true;
  } catch (err: any) {
    lastMailError = `Resend request failed: ${err?.message || err}`;
    console.error("❌ Resend send failed:", err?.message || err);
    return false;
  }
}

let smtpVerifyOk = false;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function ensureMailerReady() {
  if (usesResend()) {
    lastMailError = null;
    return true;
  }
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
    lastMailError = "SMTP_HOST or SMTP_USER missing (and RESEND_API_KEY not set)";
    console.log("ℹ SMTP not configured. Skipping email send.");
    return false;
  }
  if (smtpVerifyOk) return true;
  try {
    await withTimeout(mailer.verify(), 10_000, "SMTP verify");
    smtpVerifyOk = true;
    lastMailError = null;
    return true;
  } catch (err: any) {
    lastMailError = `SMTP verify failed: ${err?.message || err}`;
    console.error("SMTP verify failed:", err?.message || err);
    return false;
  }
}

function addressListFromOptions(value: unknown): string[] {
  return toAddressList(value).map((s) => s.trim().toLowerCase()).filter(Boolean);
}

const DEFAULT_EMAIL_TEST_RECIPIENT = "hamzaparvaiz200227@gmail.com";

/** Digest/cron types that must not repeat to the same person on the same London day. */
const SEND_ONCE_TYPE_KEYS = new Set([
  "daily_admin_brief",
  "weekly_team_hours",
  "weekly_overview",
  "daily_calendar_summary",
]);

export function isSendOnceEmailType(typeKey: string): boolean {
  return SEND_ONCE_TYPE_KEYS.has(normalizeEmailTypeKey(typeKey));
}

/** Europe/London calendar date YYYY-MM-DD for send-once claims. */
export function londonLocalDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Redirect outbound mail only when EMAIL_TEST_RECIPIENT is explicitly set.
 * Never redirects in production (ignores the variable there).
 */
export function shouldRedirectOutboundToTestRecipient(): boolean {
  const raw = (process.env.EMAIL_TEST_RECIPIENT || "").trim();
  if (!raw) return false;
  if (String(process.env.NODE_ENV || "").toLowerCase() === "production") {
    return false;
  }
  return true;
}

export function resolveEmailTestRecipient(): string {
  return (process.env.EMAIL_TEST_RECIPIENT || "").trim().toLowerCase() || DEFAULT_EMAIL_TEST_RECIPIENT;
}

/** Loud console warning when test redirect is active — call once at startup. */
export function logEmailTestRedirectWarningIfActive(): void {
  const raw = (process.env.EMAIL_TEST_RECIPIENT || "").trim();
  const nodeEnv = String(process.env.NODE_ENV || "").toLowerCase();
  if (nodeEnv === "production" && raw) {
    console.error(
      "████████████████████████████████████████████████████████████████████████████████\n" +
        "[Mail] EMAIL_TEST_RECIPIENT is set but NODE_ENV=production — redirect is DISABLED.\n" +
        "       Remove EMAIL_TEST_RECIPIENT from production .env unless you intend live redirects.\n" +
        "████████████████████████████████████████████████████████████████████████████████"
    );
    return;
  }
  if (!shouldRedirectOutboundToTestRecipient()) return;
  console.error(
    "████████████████████████████████████████████████████████████████████████████████\n" +
      `[Mail] EMAIL TEST REDIRECT ACTIVE — all outbound To/CC/BCC → ${resolveEmailTestRecipient()}\n` +
      "       Intended recipients appear in subject prefix and server logs only.\n" +
      "       Unset EMAIL_TEST_RECIPIENT to deliver to real addresses.\n" +
      "████████████████████████████████████████████████████████████████████████████████"
  );
}

/**
 * Claim send-once slots for each recipient. Returns emails that were newly claimed.
 * Already-claimed recipients are omitted (duplicate for type_key + London date).
 */
export async function claimEmailSendOnceDetailed(
  typeKey: string,
  recipientEmails: string[],
  localDate = londonLocalDate()
): Promise<{ claimed: string[]; unavailable: boolean }> {
  const claimed: string[] = [];
  let hadInfraError = false;
  try {
    const { AppDataSource } = await import("./data-source");
    if (!AppDataSource.isInitialized) {
      console.warn("[Mail] send-once DB not initialized — failing closed");
      return { claimed: [], unavailable: true };
    }
    const { EmailSendDedupe } = await import("../entity/EmailSendDedupe");
    const repo = AppDataSource.getRepository(EmailSendDedupe);
    for (const raw of recipientEmails) {
      const email = String(raw || "").trim().toLowerCase();
      if (!email) continue;
      try {
        await repo.insert({
          typeKey,
          localDate,
          recipientEmail: email,
        });
        claimed.push(email);
      } catch (err: any) {
        const code = err?.code || err?.driverError?.code;
        // MySQL / Postgres duplicate / unique violation
        if (code === "ER_DUP_ENTRY" || code === "23505") continue;
        hadInfraError = true;
        console.warn("[Mail] send-once claim failed (failing closed):", err?.message || err);
      }
    }
  } catch (err) {
    console.warn("[Mail] send-once unavailable (failing closed):", err);
    return { claimed: [], unavailable: true };
  }
  return { claimed, unavailable: claimed.length === 0 && hadInfraError };
}

export async function claimEmailSendOnce(
  typeKey: string,
  recipientEmails: string[],
  localDate = londonLocalDate()
): Promise<string[]> {
  const { claimed } = await claimEmailSendOnceDetailed(typeKey, recipientEmails, localDate);
  return claimed;
}

const DEFAULT_EVENT_DEDUPE_COOLDOWN_MS = Number(
  process.env.EMAIL_EVENT_DEDUPE_COOLDOWN_MS || 60_000
);

export type SendMailSafeOptions = nodemailer.SendMailOptions & {
  dedupeKey?: string;
  allowDuplicate?: boolean;
  cooldownMs?: number;
};

export function computeEventFingerprint(
  typeKey: string,
  options: Pick<SendMailSafeOptions, "dedupeKey" | "subject" | "text" | "html">
): string {
  const raw = options.dedupeKey
    ? `key:${String(options.dedupeKey).trim()}`
    : [
        `type:${typeKey}`,
        `sub:${String(options.subject ?? "").trim()}`,
        `txt:${String(options.text ?? "").trim()}`,
        `html:${String(options.html ?? "").trim()}`,
      ].join("\n");
  return crypto.createHash("sha256").update(raw).digest("hex");
}

/**
 * Claim a short-window cooldown slot for event-driven emails.
 * Returns only the recipients not already claimed in the current cooldown bucket.
 */
export async function claimEventSendCooldown(
  typeKey: string,
  recipientEmails: string[],
  fingerprintHash: string,
  cooldownMs = DEFAULT_EVENT_DEDUPE_COOLDOWN_MS,
  nowMs = Date.now()
): Promise<string[]> {
  if (!Number.isFinite(cooldownMs) || cooldownMs <= 0) {
    return recipientEmails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  }
  const claimed: string[] = [];
  const windowBucket = String(Math.floor(nowMs / cooldownMs));
  try {
    const { AppDataSource } = await import("./data-source");
    if (!AppDataSource.isInitialized) {
      return recipientEmails.map((e) => e.trim().toLowerCase()).filter(Boolean);
    }
    const { EmailEventDedupe } = await import("../entity/EmailEventDedupe");
    const repo = AppDataSource.getRepository(EmailEventDedupe);
    for (const raw of recipientEmails) {
      const email = String(raw || "").trim().toLowerCase();
      if (!email) continue;
      try {
        await repo.insert({
          typeKey,
          recipientEmail: email,
          fingerprintHash,
          windowBucket,
        });
        claimed.push(email);
      } catch (err: any) {
        const code = err?.code || err?.driverError?.code;
        if (code === "ER_DUP_ENTRY" || code === "23505") continue;
        console.warn("[Mail] event cooldown claim failed:", err?.message || err);
        // Fail open for event emails on unexpected DB errors
        claimed.push(email);
      }
    }
  } catch (err) {
    console.warn("[Mail] event cooldown unavailable:", err);
    return recipientEmails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  }
  return claimed;
}

/**
 * Central outbound send. typeKey is required for gating + email_log attribution.
 * Unknown keys are logged as "unclassified".
 *
 * Policy To/CC are applied ONLY when the caller passed an empty `to`
 * (single list email). Callers that already set `to` (per-recipient digests)
 * keep that list and do not receive policy merges.
 */
export async function sendMailSafe(
  rawOptions: SendMailSafeOptions,
  typeKeyInput: EmailTypeKey | string
): Promise<boolean> {
  const { dedupeKey, allowDuplicate, cooldownMs, ...options } = rawOptions;
  const typeKey = normalizeEmailTypeKey(typeKeyInput);
  if (String(typeKeyInput || "").trim() !== typeKey || typeKey === "unclassified") {
    if (String(typeKeyInput || "").trim() !== "unclassified") {
      console.warn(`[Mail] Unclassified type_key=${JSON.stringify(typeKeyInput)} — fix the call site`);
    }
  }

  const to = addressListFromOptions(options.to);
  const cc = addressListFromOptions(options.cc);
  const bcc = addressListFromOptions(options.bcc);
  let subject = options.subject ? String(options.subject) : null;
  const callerProvidedTo = to.length > 0;

  // Fill from policy only when caller left To empty (not a per-recipient digest).
  if (!callerProvidedTo) {
    try {
      const { resolveListRecipients } = await import("../services/emailPolicy.service");
      const policyRecips = await resolveListRecipients(typeKey);
      if (policyRecips.to && policyRecips.to.length > 0) {
        options.to = policyRecips.to.join(", ");
        to.push(...policyRecips.to.map((e) => e.trim().toLowerCase()).filter(Boolean));
      }
      if (policyRecips.cc && policyRecips.cc.length > 0) {
        const mergedCc = Array.from(
          new Set([...cc, ...policyRecips.cc.map((e) => e.trim().toLowerCase()).filter(Boolean)])
        );
        options.cc = mergedCc.join(", ");
        cc.length = 0;
        cc.push(...mergedCc);
      }
    } catch {
      // Non-fatal if policy recipients cannot be resolved
    }
  }

  const gate = await isEmailTypeEnabled(typeKey);
  if (!gate.enabled) {
    lastMailError = `Email skipped (${gate.reason})`;
    console.log(`ℹ Email skipped (${gate.reason}) type=${typeKey} to=${options.to}`);
    await writeEmailLog({
      typeKey,
      to,
      cc,
      bcc,
      status: "skipped",
      skipReason: gate.reason,
      subject,
    });
    return false;
  }

  if (!to.length) {
    lastMailError = "Email skipped (no_recipients)";
    console.log(`ℹ Email skipped (no_recipients) type=${typeKey}`);
    await writeEmailLog({
      typeKey,
      to: [],
      cc,
      bcc,
      status: "skipped",
      skipReason: "no_recipients",
      subject,
    });
    return false;
  }

  // Send-once on intended recipients (before test redirect) for digest types,
  // and 1-minute cooldown deduplication for event-driven types.
  const intendedTo = [...to];
  if (isSendOnceEmailType(typeKey)) {
    const { claimed, unavailable } = await claimEmailSendOnceDetailed(typeKey, intendedTo);
    if (claimed.length === 0) {
      const skipReason = unavailable ? "dedupe_unavailable" : "already_sent";
      const status = unavailable ? "skipped" : "already_sent";
      lastMailError = `Email skipped (${skipReason})`;
      console.log(`ℹ Email skipped (${skipReason}) type=${typeKey} to=${intendedTo.join(", ")}`);
      await writeEmailLog({
        typeKey,
        to: intendedTo,
        cc,
        bcc,
        status,
        skipReason,
        subject,
      });
      return false;
    }
    if (claimed.length !== intendedTo.length) {
      to.length = 0;
      to.push(...claimed);
      options.to = claimed.join(", ");
    }
  } else if (!allowDuplicate) {
    const effectiveCooldownMs = cooldownMs ?? DEFAULT_EVENT_DEDUPE_COOLDOWN_MS;
    const fingerprint = computeEventFingerprint(typeKey, {
      dedupeKey,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    const claimed = await claimEventSendCooldown(
      typeKey,
      intendedTo,
      fingerprint,
      effectiveCooldownMs
    );
    if (claimed.length === 0) {
      lastMailError = "Email skipped (event_cooldown)";
      console.log(`ℹ Email skipped (event_cooldown) type=${typeKey} to=${intendedTo.join(", ")}`);
      await writeEmailLog({
        typeKey,
        to: intendedTo,
        cc,
        bcc,
        status: "already_sent",
        skipReason: "event_cooldown",
        subject,
      });
      return false;
    }
    if (claimed.length !== intendedTo.length) {
      to.length = 0;
      to.push(...claimed);
      options.to = claimed.join(", ");
    }
  }

  // Non-production / EMAIL_TEST_RECIPIENT: never deliver to real staff locally.
  if (shouldRedirectOutboundToTestRecipient()) {
    const testTo = resolveEmailTestRecipient();
    const intendedLabel = intendedTo.join(", ");
    console.log(
      `[Mail] TEST REDIRECT type=${typeKey} intendedTo=[${intendedLabel}] → ${testTo}`
    );
    subject = `[TEST intended: ${intendedLabel}] ${subject || ""}`.trim().slice(0, 512);
    options.subject = subject;
    options.to = testTo;
    options.cc = undefined;
    options.bcc = undefined;
    to.length = 0;
    to.push(testTo);
    cc.length = 0;
    bcc.length = 0;
  } else {
    let sandboxTo: string | null = null;
    try {
      const { getSandboxRedirectConfig } = await import("../services/emailPolicy.service");
      if (typeof getSandboxRedirectConfig === "function") {
        const sb = await getSandboxRedirectConfig();
        if (sb?.enabled && sb?.email) sandboxTo = sb.email;
      }
    } catch {
      /* ignore if unavailable */
    }

    if (sandboxTo) {
      const intendedLabel = intendedTo.join(", ");
      console.log(
        `[Mail] SANDBOX REDIRECT type=${typeKey} intendedTo=[${intendedLabel}] → ${sandboxTo}`
      );
      subject = `[SANDBOX intended: ${intendedLabel}] ${subject || ""}`.trim().slice(0, 512);
      options.subject = subject;
      options.to = sandboxTo;
      options.cc = undefined;
      options.bcc = undefined;
      to.length = 0;
      to.push(sandboxTo);
      cc.length = 0;
      bcc.length = 0;
    } else {
      options.to = to.join(", ");
      if (cc.length) options.cc = cc.join(", ");
      if (bcc.length) options.bcc = bcc.join(", ");
    }
  }

  if (!options.from) {
    options.from = resolveMailFrom();
  }
  const replyTo = resolveMailReplyTo();
  if (!options.replyTo && replyTo) {
    options.replyTo = replyTo;
  }

  if (usesResend()) {
    console.log(`✉ Sending [${typeKey}] via Resend → ${options.to}`);
    const ok = await sendViaResend(options);
    await writeEmailLog({
      typeKey,
      to,
      cc,
      bcc,
      status: ok ? "sent" : "failed",
      skipReason: ok ? null : lastMailError,
      subject,
    });
    return ok;
  }

  const ready = await ensureMailerReady();
  if (!ready) {
    await writeEmailLog({
      typeKey,
      to,
      cc,
      bcc,
      status: "failed",
      skipReason: lastMailError || "mailer_not_ready",
      subject,
    });
    return false;
  }

  try {
    const info = await mailer.sendMail(options);
    console.log(
      `✅ Mail successfully dispatched [SMTP/${typeKey}] to ${options.to}. Message ID: ${info.messageId}`
    );
    if (info.rejected.length > 0) {
      console.warn(`⚠️ The following recipients were rejected by the server:`, info.rejected);
    }
    lastMailError = null;
    await writeEmailLog({
      typeKey,
      to,
      cc,
      bcc,
      status: "sent",
      skipReason: null,
      subject,
    });
    return true;
  } catch (err: any) {
    lastMailError = `SMTP send failed: ${err?.message || err}`;
    console.error(`❌ SMTP send failed [${typeKey}] to=${options.to}:`, err?.message || err);
    smtpVerifyOk = false;
    await writeEmailLog({
      typeKey,
      to,
      cc,
      bcc,
      status: "failed",
      skipReason: lastMailError,
      subject,
    });
    return false;
  }
}
