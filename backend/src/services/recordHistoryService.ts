import { AppDataSource } from "../config/data-source";
import { RecordEditHistory } from "../entity/RecordEditHistory";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";

export type HistoryAction =
  | "created"
  | "updated"
  | "deleted"
  | "completed"
  | "cancelled"
  | "submitted_for_approval"
  | "approved"
  | "rejected"
  | (string & {});

export async function resolveActorName(userId?: number | null, fallback?: string | null) {
  if (userId) {
    try {
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOne({ where: { id: userId }, select: ["fullName", "email"] });
      if (user) return user.fullName || user.email || fallback || null;
    } catch (err) {
      console.warn("[RecordHistory] Failed to resolve user name:", err);
    }
  }
  return fallback || null;
}

export async function logRecordHistory(params: {
  recordType: string;
  recordId: number;
  action: HistoryAction;
  userId?: number | null;
  fallbackName?: string | null;
  summary?: string | null;
}) {
  const { recordType, recordId, action, userId, fallbackName, summary } = params;
  if (!recordType || !recordId) return;
  try {
    const updatedBy = await resolveActorName(userId, fallbackName);
    const historyRepo = AppDataSource.getRepository(RecordEditHistory);
    const entry = historyRepo.create({
      recordType,
      recordId,
      action,
      updatedBy: updatedBy || null,
      updatedByUserId: userId || null,
      summary: summary || null,
    });
    await historyRepo.save(entry);
  } catch (err) {
    console.error("[RecordHistory] Failed to log history:", err);
  }
}

export async function broadcastDeletionNotification(params: {
  entityName: string;
  identifier: string;
  userId?: number | null;
  meta?: Record<string, any>;
}) {
  try {
    const { entityName, identifier, userId, meta } = params;
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id", "fullName"] });
    if (!users.length) return;
    const actorName = (await resolveActorName(userId, null)) || "Someone";
    const entityType = entityName.toLowerCase().replace(/\s+/g, "_");
    const message = `${entityName} Deleted: ${identifier}`;
    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: entityType,
        icon: "🗑️",
        meta: { ...meta, action: "deleted", deletedBy: actorName, entityName, identifier },
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("[RecordHistory] Deletion notification error:", err);
  }
}
