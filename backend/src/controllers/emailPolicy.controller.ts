import { Request, Response } from "express";
import {
  applyImportConfirm,
  buildImportPreview,
  getEmailPolicySnapshot,
  getLastSentByType,
  setTypeRecipients,
  updateMasterEnabled,
  updateSandboxRedirect,
  updateTypeEnabled,
  validateEmailOrThrow,
} from "../services/emailPolicy.service";
import { getLastMailError, sendMailSafe } from "../config/mailer";
import { getScheduleForEmailType, runDigestNow } from "../services/emailSchedule.service";
import { findEmailType, isListBackedType, normalizeEmailTypeKey } from "../config/emailTypeRegistry";
import { AppDataSource } from "../config/data-source";
import { EmailLog } from "../entity/EmailLog";
import { SecurityAuditLog } from "../entity/SecurityAuditLog";
import { User } from "../entity/User";
import { In } from "typeorm";

function actorId(req: Request): number | null {
  const actor = (req as any).emailSettingsActor;
  if (actor?.id) return Number(actor.id);
  if ((req as any).userId) return Number((req as any).userId);
  return null;
}

export async function getEmailPolicy(req: Request, res: Response) {
  try {
    const snap = await getEmailPolicySnapshot();
    const lastSent = await getLastSentByType();
    let unclassifiedCount = 0;
    try {
      unclassifiedCount = await AppDataSource.getRepository(EmailLog).count({
        where: { typeKey: "unclassified" },
      });
    } catch {
      /* table may not exist yet */
    }

    res.json({
      ok: true,
      policy: {
        emailsEnabled: snap.emailsEnabled,
        emailsEnabledDb: snap.emailsEnabledDb,
        sandboxRedirectEnabled: snap.sandboxRedirectEnabled,
        sandboxRedirectEmail: snap.sandboxRedirectEmail,
        envForcedOff: snap.envForcedOff,
        seeded: snap.seeded,
        seededAt: snap.seededAt,
        cacheTtlMs: snap.cacheTtlMs,
        roleListSnapshotNote:
          "Role-based lists are snapshots. New directors/admins must be added manually after import.",
        authUserWarning: "Disabling auth_user blocks password reset emails.",
        testEmailNote: "TEST_EMAIL_TO is not used for production sends (test scripts only).",
      },
      types: snap.types.map((t) => ({
        key: t.key,
        name: t.name,
        description: t.description,
        trigger: t.trigger,
        triggerDetail: t.triggerDetail,
        recipientMode: t.recipientMode,
        supportsCc: !!t.supportsCc,
        uiWarning: t.uiWarning || null,
        enabled: t.enabled,
        source: t.source,
        recipients: t.recipients,
        enabledToCount: t.enabledToCount,
        enabledCcCount: t.enabledCcCount,
        emptyListWarning: t.emptyListWarning,
        lastSent: lastSent[t.key] || null,
        schedule: getScheduleForEmailType(t.key),
      })),
      unclassifiedCount,
    });
  } catch (err) {
    console.error("[EmailPolicy] GET failed:", err);
    res.status(500).json({ ok: false, message: "Unable to load email policy" });
  }
}

export async function putEmailPolicy(req: Request, res: Response) {
  try {
    const body = req.body || {};
    const actor = actorId(req);

    if (typeof body.emailsEnabled === "boolean") {
      await updateMasterEnabled(body.emailsEnabled, actor);
    }

    if (
      typeof body.sandboxRedirectEnabled === "boolean" ||
      body.sandboxRedirectEmail !== undefined
    ) {
      const current = await getEmailPolicySnapshot();
      const nextEnabled =
        typeof body.sandboxRedirectEnabled === "boolean"
          ? body.sandboxRedirectEnabled
          : current.sandboxRedirectEnabled;
      const nextEmail =
        body.sandboxRedirectEmail !== undefined
          ? body.sandboxRedirectEmail
          : current.sandboxRedirectEmail;
      await updateSandboxRedirect(nextEnabled, nextEmail, actor);
    }

    if (body.typeKey && typeof body.enabled === "boolean") {
      const typeKey = normalizeEmailTypeKey(body.typeKey);
      if (typeKey === "unclassified" || !findEmailType(typeKey)) {
        res.status(400).json({ ok: false, message: "Unknown type_key" });
        return;
      }
      await updateTypeEnabled(typeKey, body.enabled, actor);
    }

    if (body.typeKey && (Array.isArray(body.to) || Array.isArray(body.cc))) {
      const typeKey = normalizeEmailTypeKey(body.typeKey);
      if (!isListBackedType(typeKey)) {
        res.status(400).json({ ok: false, message: "type_key is not list-backed" });
        return;
      }
      const toRaw = Array.isArray(body.to) ? body.to : [];
      const ccRaw = Array.isArray(body.cc) ? body.cc : [];
      const to: string[] = [];
      const cc: string[] = [];
      try {
        for (const item of toRaw) {
          const email = typeof item === "string" ? item : item?.email;
          to.push(validateEmailOrThrow(email));
        }
        for (const item of ccRaw) {
          const email = typeof item === "string" ? item : item?.email;
          cc.push(validateEmailOrThrow(email));
        }
      } catch (e: any) {
        res.status(400).json({ ok: false, message: e?.message || "Invalid email" });
        return;
      }
      await setTypeRecipients(typeKey, to, cc, actor);

      // Apply enabled flags when provided as objects
      const { setRecipientEnabled } = await import("../services/emailPolicy.service");
      for (const item of toRaw) {
        if (item && typeof item === "object" && typeof item.enabled === "boolean") {
          await setRecipientEnabled(typeKey, item.email, item.enabled, actor, "to");
        }
      }
      for (const item of ccRaw) {
        if (item && typeof item === "object" && typeof item.enabled === "boolean") {
          await setRecipientEnabled(typeKey, item.email, item.enabled, actor, "cc");
        }
      }
    }

    const snap = await getEmailPolicySnapshot();
    res.json({ ok: true, seeded: snap.seeded, envForcedOff: snap.envForcedOff });
  } catch (err: any) {
    console.error("[EmailPolicy] PUT failed:", err);
    res.status(500).json({ ok: false, message: err?.message || "Unable to update email policy" });
  }
}

export async function getImportPreview(_req: Request, res: Response) {
  try {
    const preview = await buildImportPreview();
    res.json({ ok: true, preview });
  } catch (err) {
    console.error("[EmailPolicy] import preview failed:", err);
    res.status(500).json({ ok: false, message: "Unable to build import preview" });
  }
}

export async function postImportConfirm(req: Request, res: Response) {
  try {
    if (req.body?.confirm !== true) {
      res.status(400).json({ ok: false, message: "Set confirm:true after reviewing the preview" });
      return;
    }
    await applyImportConfirm(actorId(req));
    const snap = await getEmailPolicySnapshot();
    res.json({ ok: true, seeded: snap.seeded, seededAt: snap.seededAt });
  } catch (err: any) {
    console.error("[EmailPolicy] import confirm failed:", err);
    res.status(500).json({ ok: false, message: err?.message || "Import failed" });
  }
}

export async function getEmailLogRecent(req: Request, res: Response) {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const typeKey = req.query.typeKey ? String(req.query.typeKey).trim() : null;
    const status = req.query.status ? String(req.query.status).trim() : null;
    const search = req.query.search ? String(req.query.search).trim().toLowerCase() : null;

    const repo = AppDataSource.getRepository(EmailLog);
    const qb = repo
      .createQueryBuilder("log")
      .orderBy("log.createdAt", "DESC")
      .skip(offset)
      .take(limit);

    if (typeKey) qb.andWhere("log.typeKey = :typeKey", { typeKey });
    if (status && ["sent", "skipped", "failed", "already_sent"].includes(status)) {
      qb.andWhere("log.status = :status", { status });
    }
    if (search) {
      qb.andWhere(
        "(LOWER(COALESCE(log.subject, '')) LIKE :q OR LOWER(log.typeKey) LIKE :q OR LOWER(COALESCE(log.skipReason, '')) LIKE :q OR LOWER(CAST(log.recipientsJson AS CHAR)) LIKE :q)",
        { q: `%${search}%` }
      );
    }

    const [rows, total] = await qb.getManyAndCount();

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const summaryRows = await repo
      .createQueryBuilder("log")
      .select("log.status", "status")
      .addSelect("COUNT(*)", "cnt")
      .where("log.createdAt >= :since", { since })
      .groupBy("log.status")
      .getRawMany<{ status: string; cnt: string }>();

    const summary24h = { sent: 0, skipped: 0, already_sent: 0, failed: 0 };
    for (const r of summaryRows) {
      if (r.status in summary24h) {
        (summary24h as any)[r.status] = Number(r.cnt) || 0;
      }
    }

    res.json({
      ok: true,
      total,
      summary24h,
      logs: rows.map((r) => ({
        id: r.id,
        typeKey: r.typeKey,
        recipients: r.recipientsJson,
        status: r.status,
        skipReason: r.skipReason,
        subject: r.subject,
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    console.error("[EmailPolicy] log list failed:", err);
    res.status(500).json({ ok: false, message: "Unable to load email log" });
  }
}

export async function getEmailPolicyAudit(req: Request, res: Response) {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const repo = AppDataSource.getRepository(SecurityAuditLog);

    const [rows, total] = await repo
      .createQueryBuilder("a")
      .where("a.action LIKE :prefix", { prefix: "email_%" })
      .orderBy("a.createdAt", "DESC")
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    const actorIds = Array.from(
      new Set(rows.map((r) => r.actorUserId).filter((id): id is number => id != null))
    );
    const actorMap = new Map<number, { fullName: string; email: string }>();
    if (actorIds.length > 0) {
      const users = await AppDataSource.getRepository(User).find({
        where: { id: In(actorIds) },
        select: ["id", "fullName", "email"],
      });
      for (const u of users) {
        actorMap.set(u.id, { fullName: u.fullName, email: u.email });
      }
    }

    res.json({
      ok: true,
      total,
      audits: rows.map((r) => {
        const actor = r.actorUserId ? actorMap.get(r.actorUserId) : null;
        return {
          id: r.id,
          action: r.action,
          message: r.message,
          meta: r.meta,
          actorUserId: r.actorUserId,
          actorName: actor?.fullName || null,
          actorEmail: actor?.email || null,
          createdAt: r.createdAt,
        };
      }),
    });
  } catch (err) {
    console.error("[EmailPolicy] audit list failed:", err);
    res.status(500).json({ ok: false, message: "Unable to load policy change history" });
  }
}

export async function postTestEmail(req: Request, res: Response) {
  try {
    let to: string;
    try {
      to = validateEmailOrThrow(req.body?.to);
    } catch (e: any) {
      res.status(400).json({ ok: false, message: e?.message || "Valid recipient email is required" });
      return;
    }

    const requestedType = req.body?.typeKey ? normalizeEmailTypeKey(req.body.typeKey) : "auth_user";
    const typeDef = findEmailType(requestedType);
    const label = typeDef ? `${typeDef.name} (${typeDef.key})` : requestedType;

    const ok = await sendMailSafe(
      {
        to,
        subject: `[TEST] Email Control Center Verification — ${label}`,
        text: `This is a test email triggered from Email Settings.\nType reference: ${label}\nTime: ${new Date().toISOString()}`,
        html: `<div style="font-family:sans-serif;padding:16px"><h3>Email Control Center — Test Email</h3><p>This test confirms outbound mail delivery is working.</p><p><strong>Type reference:</strong> ${label}<br/><strong>Sent at:</strong> ${new Date().toISOString()}</p></div>`,
        allowDuplicate: true,
      },
      typeDef ? typeDef.key : "unclassified"
    );

    if (!ok) {
      res.status(400).json({
        ok: false,
        message: getLastMailError() || "Test email was skipped or failed to send",
      });
      return;
    }

    res.json({ ok: true, message: `Test email sent to ${to}` });
  } catch (err: any) {
    console.error("[EmailPolicy] test send failed:", err);
    res.status(500).json({ ok: false, message: err?.message || "Test send failed" });
  }
}

export async function postRunDigest(req: Request, res: Response) {
  try {
    const rawKey = req.body?.typeKey ? String(req.body.typeKey) : "";
    if (!rawKey) {
      res.status(400).json({ ok: false, message: "typeKey is required" });
      return;
    }
    const typeKey = normalizeEmailTypeKey(rawKey);
    const result = await runDigestNow(typeKey, actorId(req));
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    console.error("[EmailPolicy] run digest failed:", err);
    res.status(500).json({ ok: false, message: err?.message || "Failed to run digest" });
  }
}
