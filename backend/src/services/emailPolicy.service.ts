import { AppDataSource } from "../config/data-source";
import {
  EMAIL_TYPE_REGISTRY,
  findEmailType,
  isListBackedType,
  legacyTopicToTypeKey,
  normalizeEmailTypeKey,
  type EmailTypeKey,
} from "../config/emailTypeRegistry";
import { EmailPolicy } from "../entity/EmailPolicy";
import { EmailTypeSetting } from "../entity/EmailTypeSetting";
import { EmailTypeRecipient } from "../entity/EmailTypeRecipient";
import { EmailUnsubscribe } from "../entity/EmailUnsubscribe";
import { EmailLog } from "../entity/EmailLog";
import {
  getAdminAndDirectorRecipientEmails,
  getDirectorRecipientEmails,
} from "./emailRecipients.service";
import { writeSecurityAudit } from "./securityAuditService";
import { isCustomerFeedbackDisabled } from "../utils/customerFeedbackKillSwitch";

const CACHE_TTL_MS = Number(process.env.EMAIL_POLICY_CACHE_TTL_MS || 45_000);
const LOG_RETENTION_DAYS = Number(process.env.EMAIL_LOG_RETENTION_DAYS || 90);

type CachedPolicy = {
  loadedAt: number;
  emailsEnabledDb: boolean;
  sandboxRedirectEnabled: boolean;
  sandboxRedirectEmail: string | null;
  seededAt: Date | null;
  typeEnabled: Map<string, boolean>;
  recipients: Map<string, { to: { email: string; enabled: boolean }[]; cc: { email: string; enabled: boolean }[] }>;
};

let cache: CachedPolicy | null = null;

function envFlag(name: string, defaultValue: boolean): boolean {
  const raw = (process.env[name] || "").trim().toLowerCase();
  if (!raw) return defaultValue;
  if (["0", "false", "no", "off"].includes(raw)) return false;
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  return defaultValue;
}

/** Env emergency kill switch — always wins when false. */
export function isEnvEmailsForcedOff(): boolean {
  return envFlag("EMAILS_ENABLED", true) === false;
}

export function clearEmailPolicyCache(): void {
  cache = null;
}

function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function splitEmails(raw: string | undefined | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const e = normalizeEmail(part);
    if (!e || !isValidEmailFormat(e) || seen.has(e)) continue;
    seen.add(e);
    out.push(e);
  }
  return out;
}

async function ensurePolicyRow(): Promise<EmailPolicy> {
  const repo = AppDataSource.getRepository(EmailPolicy);
  let row = await repo.findOne({ where: { id: 1 } });
  if (!row) {
    row = repo.create({
      id: 1,
      emailsEnabled: true,
      sandboxRedirectEnabled: false,
      sandboxRedirectEmail: null,
      seededAt: null,
      updatedByUserId: null,
    });
    await repo.save(row);
  }
  return row;
}

async function loadCache(): Promise<CachedPolicy> {
  if (cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) return cache;

  const policy = await ensurePolicyRow();
  const settings = await AppDataSource.getRepository(EmailTypeSetting).find();
  const recipients = await AppDataSource.getRepository(EmailTypeRecipient).find();

  const typeEnabled = new Map<string, boolean>();
  for (const s of settings) typeEnabled.set(s.typeKey, !!s.enabled);

  const recipientMap = new Map<
    string,
    { to: { email: string; enabled: boolean }[]; cc: { email: string; enabled: boolean }[] }
  >();
  for (const r of recipients) {
    let entry = recipientMap.get(r.typeKey);
    if (!entry) {
      entry = { to: [], cc: [] };
      recipientMap.set(r.typeKey, entry);
    }
    const item = { email: normalizeEmail(r.email), enabled: !!r.enabled };
    if (r.recipientRole === "cc") entry.cc.push(item);
    else entry.to.push(item);
  }

  cache = {
    loadedAt: Date.now(),
    emailsEnabledDb: !!policy.emailsEnabled,
    sandboxRedirectEnabled: !!policy.sandboxRedirectEnabled,
    sandboxRedirectEmail: policy.sandboxRedirectEmail ? normalizeEmail(policy.sandboxRedirectEmail) : null,
    seededAt: policy.seededAt,
    typeEnabled,
    recipients: recipientMap,
  };
  return cache;
}

export async function getEmailPolicySnapshot() {
  const c = await loadCache();
  const envForcedOff = isEnvEmailsForcedOff();
  const masterEnabled = envForcedOff ? false : c.emailsEnabledDb;
  const seeded = !!c.seededAt;

  const types = EMAIL_TYPE_REGISTRY.filter((t) => t.key !== "unclassified").map((def) => {
    const dbEnabled = c.typeEnabled.get(def.key);
    const fallbackEnabled =
      def.key === "customer_feedback"
        ? !isCustomerFeedbackDisabled()
        : envFlag(def.envFlag, def.envFlagDefault);
    const enabled = dbEnabled !== undefined ? !!dbEnabled : fallbackEnabled;
    const source: "db" | "env_fallback" =
      seeded && c.typeEnabled.has(def.key) ? "db" : dbEnabled !== undefined ? "db" : "env_fallback";

    const list = c.recipients.get(def.key) || { to: [], cc: [] };
    const enabledTo = list.to.filter((x) => x.enabled).map((x) => x.email);
    const enabledCc = list.cc.filter((x) => x.enabled).map((x) => x.email);
    const isPureFixedList = def.recipientMode === "fixed" || def.recipientMode === "fixed_with_cc";
    const emptyListWarning =
      seeded && isPureFixedList && enabledTo.length === 0
        ? "No enabled recipients — this type will send to nobody."
        : null;

    return {
      ...def,
      enabled,
      source,
      recipients: list,
      enabledToCount: enabledTo.length,
      enabledCcCount: enabledCc.length,
      emptyListWarning,
    };
  });

  return {
    emailsEnabled: masterEnabled,
    emailsEnabledDb: c.emailsEnabledDb,
    sandboxRedirectEnabled: c.sandboxRedirectEnabled,
    sandboxRedirectEmail: c.sandboxRedirectEmail,
    envForcedOff,
    seeded,
    seededAt: c.seededAt,
    types,
    cacheTtlMs: CACHE_TTL_MS,
  };
}

/** Effective master switch for sends. */
export async function isEmailsMasterEnabled(): Promise<boolean> {
  if (isEnvEmailsForcedOff()) return false;
  const c = await loadCache();
  return c.emailsEnabledDb;
}

/** Gate a type_key for send. */
export async function isEmailTypeEnabled(typeKeyInput: string): Promise<{ enabled: boolean; reason: string | null }> {
  const typeKey = normalizeEmailTypeKey(typeKeyInput);
  if (isEnvEmailsForcedOff()) {
    return { enabled: false, reason: "EMAILS_ENABLED=false" };
  }
  const c = await loadCache();
  if (!c.emailsEnabledDb) {
    return { enabled: false, reason: "emails_enabled=false (db)" };
  }
  const def = findEmailType(typeKey);
  if (c.typeEnabled.has(typeKey)) {
    if (!c.typeEnabled.get(typeKey)) {
      return { enabled: false, reason: `${typeKey}=false` };
    }
    return { enabled: true, reason: null };
  }
  // Pre-seed / unset row: env fallback
  if (def) {
    const fallbackEnabled =
      def.key === "customer_feedback"
        ? !isCustomerFeedbackDisabled()
        : envFlag(def.envFlag, def.envFlagDefault);
    if (!fallbackEnabled) {
      return { enabled: false, reason: `${def.envFlag}=false` };
    }
    return { enabled: true, reason: null };
  }
  return { enabled: true, reason: null };
}

export type ResolvedRecipients = {
  to: string[];
  cc: string[];
  source: "db" | "env_fallback";
  seeded: boolean;
};

/**
 * Resolve To/CC for list-backed types.
 * Before seed: env/role fallback.
 * After seed: DB enabled rows only (empty = nobody).
 */
export async function resolveListRecipients(typeKeyInput: string): Promise<ResolvedRecipients> {
  const typeKey = normalizeEmailTypeKey(typeKeyInput);
  const c = await loadCache();
  const seeded = !!c.seededAt;

  if (seeded) {
    const list = c.recipients.get(typeKey) || { to: [], cc: [] };
    return {
      to: list.to.filter((x) => x.enabled).map((x) => x.email),
      cc: list.cc.filter((x) => x.enabled).map((x) => x.email),
      source: "db",
      seeded: true,
    };
  }

  // Pre-seed fallback (current env / role behaviour)
  const fallback = await buildEnvFallbackRecipients(typeKey);
  return { ...fallback, source: "env_fallback", seeded: false };
}

async function buildEnvFallbackRecipients(
  typeKey: EmailTypeKey
): Promise<{ to: string[]; cc: string[] }> {
  switch (typeKey) {
    case "auth_approval": {
      const admin = normalizeEmail(process.env.ADMIN_APPROVAL_EMAIL);
      return { to: admin && isValidEmailFormat(admin) ? [admin] : [], cc: [] };
    }
    case "daily_admin_brief": {
      const main = normalizeEmail(process.env.DAILY_ADMIN_BRIEF_MAIN_EMAIL);
      if (main && isValidEmailFormat(main)) return { to: [main], cc: [] };
      return { to: (await getAdminAndDirectorRecipientEmails()).map(normalizeEmail), cc: [] };
    }
    case "daily_calendar_summary": {
      return { to: (await getAdminAndDirectorRecipientEmails()).map(normalizeEmail), cc: [] };
    }
    case "weekly_team_hours": {
      const main = normalizeEmail(process.env.WEEKLY_REPORT_MAIN_EMAIL);
      const cc = splitEmails(process.env.WEEKLY_REPORT_CC_EMAILS);
      if (main && isValidEmailFormat(main)) return { to: [main], cc };
      const directors = await getDirectorRecipientEmails();
      return { to: directors.map(normalizeEmail), cc: [] };
    }
    case "weekly_overview": {
      const main =
        normalizeEmail(process.env.WEEKLY_OVERVIEW_MAIN_EMAIL) ||
        normalizeEmail(process.env.WEEKLY_REPORT_MAIN_EMAIL);
      if (main && isValidEmailFormat(main)) return { to: [main], cc: [] };
      return { to: (await getAdminAndDirectorRecipientEmails()).map(normalizeEmail), cc: [] };
    }
    case "new_task":
    case "director_summary": {
      const emails =
        typeKey === "director_summary"
          ? await getDirectorRecipientEmails()
          : await getAdminAndDirectorRecipientEmails();
      return { to: emails.map(normalizeEmail), cc: [] };
    }
    case "other_feedback": {
      const feedback = normalizeEmail(process.env.FEEDBACK_EMAIL_TO);
      const internal = normalizeEmail(process.env.INTERNAL_NOTIFICATIONS_TO);
      if (feedback && isValidEmailFormat(feedback)) return { to: [feedback], cc: [] };
      if (internal && isValidEmailFormat(internal)) return { to: [internal], cc: [] };
      // No hardcoded production fallback — empty until seeded/configured
      return { to: [], cc: [] };
    }
    case "despatch_note_raised": {
      const list = splitEmails(
        String(process.env.DISPATCH_NOTE_NOTIFY_EMAIL || "").replace(/;/g, ",")
      );
      return { to: list, cc: [] };
    }
    default:
      return { to: [], cc: [] };
  }
}

/** Import preview: what each type would get if we seed from current env/roles + legacy unsubs. */
export async function buildImportPreview() {
  const unsubs = await AppDataSource.getRepository(EmailUnsubscribe).find();
  const unsubSet = new Set(unsubs.map((u) => `${normalizeEmail(u.email)}|${u.topic}`));

  const types = [];
  for (const def of EMAIL_TYPE_REGISTRY) {
    if (def.key === "unclassified") continue;
    const enabled =
      def.key === "customer_feedback"
        ? !isCustomerFeedbackDisabled()
        : envFlag(def.envFlag, def.envFlagDefault);
    let to: { email: string; enabled: boolean }[] = [];
    let cc: { email: string; enabled: boolean }[] = [];

    if (isListBackedType(def.key)) {
      const fb = await buildEnvFallbackRecipients(def.key);
      const topic = def.legacyUnsubscribeTopic;
      to = fb.to.map((email) => ({
        email,
        enabled: topic ? !unsubSet.has(`${email}|${topic}`) : true,
      }));
      // Also surface legacy unsubscribed addresses that were not in the env list (enabled=0)
      if (topic) {
        const present = new Set(to.map((t) => t.email));
        for (const u of unsubs) {
          if (u.topic !== topic) continue;
          const email = normalizeEmail(u.email);
          if (!email || present.has(email)) continue;
          to.push({ email, enabled: false });
          present.add(email);
        }
      }
      cc = fb.cc.map((email) => ({ email, enabled: true }));
    }

    types.push({
      typeKey: def.key,
      name: def.name,
      recipientMode: def.recipientMode,
      enabled,
      to,
      cc,
      note:
        def.recipientMode === "dynamic"
          ? "Recipient decided by the event — no list imported."
          : def.recipientMode === "event_with_recipients"
            ? "Customer/vendor/assignee decided by event. Any configured addresses here will be copied (To/CC)."
            : "Role-based lists are a snapshot. New directors/admins must be added manually after import.",
    });
  }

  return {
    emailsEnabled: envFlag("EMAILS_ENABLED", true),
    envForcedOff: isEnvEmailsForcedOff(),
    types,
    warnings: [
      "Nothing is written until you confirm Import.",
      "Role-based lists are snapshots — new directors/admins must be added manually.",
      "TEST_EMAIL_TO is not used for production sends (test scripts only).",
    ],
  };
}

export async function applyImportConfirm(actorUserId: number | null): Promise<void> {
  const preview = await buildImportPreview();
  const policy = await ensurePolicyRow();
  const before = {
    emailsEnabled: policy.emailsEnabled,
    seededAt: policy.seededAt,
  };
  const seededAt = new Date();

  await AppDataSource.transaction(async (manager) => {
    const pRepo = manager.getRepository(EmailPolicy);
    const sRepo = manager.getRepository(EmailTypeSetting);
    const rRepo = manager.getRepository(EmailTypeRecipient);

    await rRepo.createQueryBuilder().delete().execute();
    await sRepo.createQueryBuilder().delete().execute();

    for (const t of preview.types) {
      await sRepo.save(
        sRepo.create({
          typeKey: t.typeKey,
          enabled: t.enabled,
          updatedByUserId: actorUserId,
        })
      );
      for (const row of t.to) {
        await rRepo.save(
          rRepo.create({
            typeKey: t.typeKey,
            email: row.email,
            recipientRole: "to",
            enabled: row.enabled,
            createdByUserId: actorUserId,
          })
        );
      }
      for (const row of t.cc) {
        await rRepo.save(
          rRepo.create({
            typeKey: t.typeKey,
            email: row.email,
            recipientRole: "cc",
            enabled: row.enabled,
            createdByUserId: actorUserId,
          })
        );
      }
    }

    const p = await pRepo.findOne({ where: { id: 1 } });
    if (p) {
      p.emailsEnabled = preview.emailsEnabled;
      p.seededAt = seededAt;
      p.updatedByUserId = actorUserId;
      await pRepo.save(p);
    }
  });

  clearEmailPolicyCache();

  await writeSecurityAudit({
    action: "email_policy_import",
    message: `Imported email settings from env/role snapshot`.slice(0, 512),
    actorUserId,
    meta: { before, after: { emailsEnabled: preview.emailsEnabled, seededAt: seededAt.toISOString() } },
  });
}

export async function updateMasterEnabled(
  enabled: boolean,
  actorUserId: number | null
): Promise<void> {
  const policy = await ensurePolicyRow();
  const before = policy.emailsEnabled;
  policy.emailsEnabled = enabled;
  policy.updatedByUserId = actorUserId;
  await AppDataSource.getRepository(EmailPolicy).save(policy);
  clearEmailPolicyCache();
  await writeSecurityAudit({
    action: "email_policy_master",
    message: `Set emails_enabled ${enabled ? "on" : "off"}`.slice(0, 512),
    actorUserId,
    meta: { before, after: enabled },
  });
}

export async function getSandboxRedirectConfig(): Promise<{
  enabled: boolean;
  email: string | null;
}> {
  try {
    const c = await loadCache();
    const email = c.sandboxRedirectEmail;
    if (c.sandboxRedirectEnabled && email && isValidEmailFormat(email)) {
      return { enabled: true, email };
    }
    return { enabled: false, email };
  } catch {
    return { enabled: false, email: null };
  }
}

export async function updateSandboxRedirect(
  enabled: boolean,
  emailInput: string | null | undefined,
  actorUserId: number | null
): Promise<void> {
  const email = emailInput ? normalizeEmail(emailInput) : null;
  if (enabled && (!email || !isValidEmailFormat(email))) {
    throw new Error("A valid redirect email address is required to enable Sandbox Mode");
  }
  if (email && !isValidEmailFormat(email)) {
    throw new Error(`Invalid redirect email address: ${email}`);
  }
  const policy = await ensurePolicyRow();
  const before = {
    enabled: !!policy.sandboxRedirectEnabled,
    email: policy.sandboxRedirectEmail || null,
  };
  policy.sandboxRedirectEnabled = enabled;
  policy.sandboxRedirectEmail = email;
  policy.updatedByUserId = actorUserId;
  await AppDataSource.getRepository(EmailPolicy).save(policy);
  clearEmailPolicyCache();
  await writeSecurityAudit({
    action: "email_policy_sandbox",
    message: `${enabled ? "Enabled" : "Disabled"} sandbox redirect${email ? ` (${email})` : ""}`.slice(0, 512),
    actorUserId,
    meta: { before, after: { enabled, email } },
  });
}

export async function updateTypeEnabled(
  typeKeyInput: string,
  enabled: boolean,
  actorUserId: number | null
): Promise<void> {
  const typeKey = normalizeEmailTypeKey(typeKeyInput);
  if (typeKey === "unclassified") throw new Error("Cannot configure unclassified");
  if (!findEmailType(typeKey)) throw new Error("Unknown type_key");

  const repo = AppDataSource.getRepository(EmailTypeSetting);
  let row = await repo.findOne({ where: { typeKey } });
  const before = row ? !!row.enabled : null;
  if (!row) {
    row = repo.create({ typeKey, enabled, updatedByUserId: actorUserId });
  } else {
    row.enabled = enabled;
    row.updatedByUserId = actorUserId;
  }
  await repo.save(row);
  clearEmailPolicyCache();
  await writeSecurityAudit({
    action: "email_type_setting",
    message: `Set ${typeKey} ${enabled ? "on" : "off"}`.slice(0, 512),
    actorUserId,
    meta: { typeKey, before, after: enabled },
  });
}

export async function setTypeRecipients(
  typeKeyInput: string,
  to: string[],
  cc: string[],
  actorUserId: number | null
): Promise<void> {
  const typeKey = normalizeEmailTypeKey(typeKeyInput);
  const def = findEmailType(typeKey);
  if (!def || !isListBackedType(typeKey)) {
    throw new Error("type_key is not list-backed");
  }

  const normTo = dedupeValidEmails(to);
  const normCc = def.supportsCc ? dedupeValidEmails(cc) : [];

  const repo = AppDataSource.getRepository(EmailTypeRecipient);
  const existing = await repo.find({ where: { typeKey } });
  const before = {
    to: existing.filter((e) => e.recipientRole === "to").map((e) => ({ email: e.email, enabled: !!e.enabled })),
    cc: existing.filter((e) => e.recipientRole === "cc").map((e) => ({ email: e.email, enabled: !!e.enabled })),
  };

  // Preserve enabled=0 for addresses that remain in the new list if they were disabled
  const prevDisabled = new Set(
    existing.filter((e) => !e.enabled).map((e) => `${e.recipientRole}|${normalizeEmail(e.email)}`)
  );

  await AppDataSource.transaction(async (manager) => {
    const r = manager.getRepository(EmailTypeRecipient);
    await r.delete({ typeKey });
    for (const email of normTo) {
      await r.save(
        r.create({
          typeKey,
          email,
          recipientRole: "to",
          enabled: !prevDisabled.has(`to|${email}`),
          createdByUserId: actorUserId,
        })
      );
    }
    for (const email of normCc) {
      await r.save(
        r.create({
          typeKey,
          email,
          recipientRole: "cc",
          enabled: !prevDisabled.has(`cc|${email}`),
          createdByUserId: actorUserId,
        })
      );
    }
  });

  clearEmailPolicyCache();
  await writeSecurityAudit({
    action: "email_type_recipients",
    message: `Updated recipients for ${typeKey}`.slice(0, 512),
    actorUserId,
    meta: {
      typeKey,
      before,
      after: {
        to: normTo.map((email) => ({ email, enabled: !prevDisabled.has(`to|${email}`) })),
        cc: normCc.map((email) => ({ email, enabled: !prevDisabled.has(`cc|${email}`) })),
      },
    },
  });
}

export async function setRecipientEnabled(
  typeKeyInput: string,
  emailInput: string,
  enabled: boolean,
  actorUserId: number | null,
  recipientRole: "to" | "cc" = "to"
): Promise<boolean> {
  const typeKey = normalizeEmailTypeKey(typeKeyInput);
  const email = normalizeEmail(emailInput);
  if (!isListBackedType(typeKey) || !email) return false;

  const repo = AppDataSource.getRepository(EmailTypeRecipient);
  let row = await repo.findOne({ where: { typeKey, email, recipientRole } });
  const before = row ? !!row.enabled : null;
  if (!row) {
    row = repo.create({
      typeKey,
      email,
      recipientRole,
      enabled,
      createdByUserId: actorUserId,
    });
  } else {
    row.enabled = enabled;
  }
  await repo.save(row);
  clearEmailPolicyCache();
  await writeSecurityAudit({
    action: "email_type_recipient_enabled",
    message: `${enabled ? "Enabled" : "Disabled"} ${email} on ${typeKey}`.slice(0, 512),
    actorUserId,
    meta: { typeKey, email, recipientRole, before, after: enabled },
  });
  return true;
}

/**
 * Public unsubscribe / list-backed: disable address on the list (and keep legacy row for rollback).
 */
export async function disableListRecipientFromUnsubscribe(
  topic: string,
  emailInput: string
): Promise<void> {
  const typeKey = legacyTopicToTypeKey(topic);
  if (!typeKey) return;
  await setRecipientEnabled(typeKey, emailInput, false, null, "to");
}

function dedupeValidEmails(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const email = normalizeEmail(raw);
    if (!email || !isValidEmailFormat(email) || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

export function validateEmailOrThrow(email: string): string {
  const n = normalizeEmail(email);
  if (!isValidEmailFormat(n)) throw new Error(`Invalid email: ${email}`);
  return n;
}

export async function writeEmailLog(entry: {
  typeKey: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  status: "sent" | "skipped" | "failed" | "already_sent";
  skipReason?: string | null;
  subject?: string | null;
}): Promise<void> {
  try {
    if (!AppDataSource.isInitialized) return;
    const repo = AppDataSource.getRepository(EmailLog);
    await repo.save(
      repo.create({
        typeKey: normalizeEmailTypeKey(entry.typeKey),
        recipientsJson: {
          to: entry.to.map(normalizeEmail).filter(Boolean),
          cc: (entry.cc || []).map(normalizeEmail).filter(Boolean),
          bcc: (entry.bcc || []).map(normalizeEmail).filter(Boolean),
        },
        status: entry.status,
        skipReason: entry.skipReason || null,
        subject: entry.subject ? String(entry.subject).slice(0, 512) : null,
      })
    );
  } catch (err) {
    console.warn("[EmailLog] write failed:", err);
  }
}

export async function purgeOldEmailLogs(): Promise<number> {
  const days = Number.isFinite(LOG_RETENTION_DAYS) && LOG_RETENTION_DAYS > 0 ? LOG_RETENTION_DAYS : 90;
  try {
    if (!AppDataSource.isInitialized) return 0;
    const result = await AppDataSource.query(
      `DELETE FROM email_log WHERE created_at < (NOW() - INTERVAL ? DAY)`,
      [days]
    );
    const affected = result?.affectedRows ?? result?.affected ?? 0;
    if (affected) console.log(`[EmailLog] Purged ${affected} rows older than ${days} days`);
    return Number(affected) || 0;
  } catch (err) {
    console.warn("[EmailLog] purge failed:", err);
    return 0;
  }
}

export async function getLastSentByType(): Promise<Record<string, { at: string; status: string } | null>> {
  const out: Record<string, { at: string; status: string } | null> = {};
  for (const def of EMAIL_TYPE_REGISTRY) {
    if (def.key === "unclassified") continue;
    out[def.key] = null;
  }
  try {
    const rows: Array<{ type_key: string; created_at: Date; status: string }> = await AppDataSource.query(
      `SELECT type_key, created_at, status FROM email_log e1
       WHERE status = 'sent' AND created_at = (
         SELECT MAX(created_at) FROM email_log e2 WHERE e2.type_key = e1.type_key AND e2.status = 'sent'
       )`
    );
    for (const row of rows) {
      out[row.type_key] = {
        at: new Date(row.created_at).toISOString(),
        status: row.status,
      };
    }
  } catch (err) {
    console.warn("[EmailLog] last-sent query failed:", err);
  }
  return out;
}

export async function ensureEmailPolicySeeded(): Promise<void> {
  try {
    if (!AppDataSource.isInitialized) return;
    const policy = await ensurePolicyRow();
    if (!policy.seededAt) {
      await applyImportConfirm(null);
      console.log("[EmailPolicy] Auto-seeded initial DB policy from env/role defaults");
      return;
    }

    // Backfill any newly-registered email types added after initial seed
    const settingRepo = AppDataSource.getRepository(EmailTypeSetting);
    const existing = await settingRepo.find();
    const existingKeys = new Set(existing.map((s) => s.typeKey));
    let added = 0;

    for (const def of EMAIL_TYPE_REGISTRY) {
      if (def.key === "unclassified" || existingKeys.has(def.key)) continue;
      const enabled =
        def.key === "customer_feedback"
          ? !isCustomerFeedbackDisabled()
          : envFlag(def.envFlag, def.envFlagDefault);
      await settingRepo.save(
        settingRepo.create({
          typeKey: def.key,
          enabled,
          updatedByUserId: null,
        })
      );
      if (isListBackedType(def.key)) {
        const fb = await buildEnvFallbackRecipients(def.key);
        const recRepo = AppDataSource.getRepository(EmailTypeRecipient);
        for (const email of fb.to) {
          const exists = await recRepo.findOne({
            where: { typeKey: def.key, recipientRole: "to", email },
          });
          if (!exists) {
            await recRepo.save(
              recRepo.create({ typeKey: def.key, recipientRole: "to", email, enabled: true })
            );
          }
        }
      }
      added++;
    }
    if (added > 0) {
      clearEmailPolicyCache();
      console.log(`[EmailPolicy] Backfilled ${added} newly registered email type(s)`);
    }
  } catch (err) {
    console.warn("[EmailPolicy] auto-seed failed:", err);
  }
}

export async function logPolicyStartup(): Promise<void> {
  try {
    const snap = await getEmailPolicySnapshot();
    console.log(
      `[EmailPolicy] master=${snap.emailsEnabled ? "on" : "off"} envForcedOff=${snap.envForcedOff} seeded=${snap.seeded}`
    );
    for (const t of snap.types) {
      const recip =
        t.recipientMode === "dynamic"
          ? "dynamic"
          : `${t.enabledToCount} to` + (t.supportsCc ? `, ${t.enabledCcCount} cc` : "");
      console.log(`[EmailPolicy] ${t.key}: enabled=${t.enabled} source=${t.source} recipients=${recip}`);
    }
  } catch (err) {
    console.warn("[EmailPolicy] startup log failed:", err);
  }
}
