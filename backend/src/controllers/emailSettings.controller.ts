import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { EmailUnsubscribe } from "../entity/EmailUnsubscribe";
import {
  EMAIL_NOTIFICATION_TOPICS,
  findEmailNotificationTopic,
} from "../config/emailNotificationTopics";
import { resubscribeEmail, unsubscribeEmail } from "../services/unsubscribe.service";
import { writeSecurityAudit } from "../services/securityAuditService";

const INELIGIBLE = "Not sent to this role";

function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export async function getEmailSettings(_req: Request, res: Response) {
  try {
    const users = await AppDataSource.getRepository(User)
      .createQueryBuilder("user")
      .select(["user.id", "user.fullName", "user.email", "user.role"])
      .where("user.email IS NOT NULL")
      .andWhere("TRIM(user.email) <> ''")
      .orderBy("user.fullName", "ASC")
      .addOrderBy("user.id", "ASC")
      .getMany();

    const rows = await AppDataSource.getRepository(EmailUnsubscribe).find({
      select: ["id", "email", "topic"],
    });
    const off = new Set(rows.map((row) => `${normalizeEmail(row.email)}|${row.topic}`));

    res.json({
      ok: true,
      topics: EMAIL_NOTIFICATION_TOPICS.map((topic) => ({
        key: topic.key,
        label: topic.label,
        description: topic.description,
        columnNote: topic.columnNote || null,
      })),
      users: users.map((user) => {
        const email = normalizeEmail(user.email);
        return {
          id: user.id,
          fullName: user.fullName,
          email,
          role: user.role,
          settings: EMAIL_NOTIFICATION_TOPICS.map((topic) => {
            const eligible = topic.eligible({ email, role: user.role });
            return {
              topic: topic.key,
              enabled: !off.has(`${email}|${topic.key}`),
              eligible,
              ineligibleReason: eligible ? null : INELIGIBLE,
            };
          }),
        };
      }),
    });
  } catch (err) {
    console.error("[EmailSettings] list failed:", err);
    res.status(500).json({ ok: false, message: "Unable to load email settings" });
  }
}

export async function updateEmailSetting(req: Request, res: Response) {
  try {
    const email = normalizeEmail(req.body?.email);
    const topicKey = String(req.body?.topic ?? "").trim();
    const enabled = req.body?.enabled;

    if (!email || !topicKey || typeof enabled !== "boolean") {
      res.status(400).json({ ok: false, message: "email, topic, and enabled (boolean) are required" });
      return;
    }

    const topic = findEmailNotificationTopic(topicKey);
    if (!topic) {
      res.status(400).json({ ok: false, message: "Unknown email topic" });
      return;
    }

    const user = await AppDataSource.getRepository(User)
      .createQueryBuilder("user")
      .where("LOWER(TRIM(user.email)) = :email", { email })
      .getOne();
    if (!user) {
      res.status(400).json({ ok: false, message: "Email does not belong to a user" });
      return;
    }

    if (!topic.eligible({ email, role: user.role })) {
      res.status(400).json({ ok: false, message: INELIGIBLE });
      return;
    }

    // Keep email_unsubscribes for rollback; list-backed types also update the recipient list
    if (enabled) {
      await resubscribeEmail(email, topic.key);
    } else {
      await unsubscribeEmail(email, topic.key);
    }
    try {
      const { legacyTopicToTypeKey } = await import("../config/emailTypeRegistry");
      const { setRecipientEnabled } = await import("../services/emailPolicy.service");
      const typeKey = legacyTopicToTypeKey(topic.key);
      if (typeKey) {
        await setRecipientEnabled(typeKey, email, enabled, (req as any).emailSettingsActor?.id ?? null, "to");
      }
    } catch (err) {
      console.warn("[EmailSettings] list sync failed:", err);
    }

    const actor = (req as any).emailSettingsActor as Pick<User, "id" | "fullName" | "email"> | undefined;
    const at = new Date().toISOString();
    const state = enabled ? "on" : "off";
    await writeSecurityAudit({
      action: "email_notification_setting",
      message: `${actor?.fullName || "Admin"} set ${topic.key} ${state} for ${email} at ${at}`.slice(0, 512),
      actorUserId: actor?.id ?? (req as any).userId ?? null,
      targetUserId: user.id,
      meta: {
        targetEmail: email,
        topic: topic.key,
        enabled,
        at,
      },
      req,
    });

    res.json({ ok: true, email, topic: topic.key, enabled });
  } catch (err) {
    console.error("[EmailSettings] update failed:", err);
    res.status(500).json({ ok: false, message: "Unable to update email setting" });
  }
}
