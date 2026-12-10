import { Request, Response } from "express";
import {
  applyImportConfirm,
  buildImportPreview,
  getEmailPolicySnapshot,
  getLastSentByType,
  setTypeRecipients,
  updateMasterEnabled,
  updateTypeEnabled,
  validateEmailOrThrow,
} from "../services/emailPolicy.service";
import { findEmailType, isListBackedType, normalizeEmailTypeKey } from "../config/emailTypeRegistry";
import { AppDataSource } from "../config/data-source";
import { EmailLog } from "../entity/EmailLog";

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
    const typeKey = req.query.typeKey ? String(req.query.typeKey) : null;
    const qb = AppDataSource.getRepository(EmailLog)
      .createQueryBuilder("log")
      .orderBy("log.createdAt", "DESC")
      .take(limit);
    if (typeKey) qb.andWhere("log.typeKey = :typeKey", { typeKey });
    const rows = await qb.getMany();
    res.json({
      ok: true,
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
