import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";

export async function notifyDirectorsAndAdminsForComment(params: {
  authorUserId?: number | null;
  authorName?: string | null;
  entityType: string; // e.g. "quotation", "sales_order", "purchase_order", "customer", "vendor"
  entityIdentifier: string | number; // e.g. "#101" or "ABC Corp"
  commentSnippet?: string | null;
  meta?: Record<string, any>;
}) {
  try {
    const { authorUserId, authorName, entityType, entityIdentifier, commentSnippet, meta } = params;
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);

    // Find all users with director or admin roles
    const directorsAndAdmins = await userRepo.find({
      where: [
        { role: "director" },
        { role: "admin" },
      ],
      select: ["id", "fullName", "email", "role"],
    });

    if (!directorsAndAdmins.length) return;

    // Filter out the author so they don't receive self-notifications
    const recipients = authorUserId
      ? directorsAndAdmins.filter((u) => u.id !== Number(authorUserId))
      : directorsAndAdmins;

    if (!recipients.length) return;

    const formattedAuthor = authorName || "Someone";
    const formattedEntity = entityType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const snippetText = commentSnippet?.trim()
      ? ` "${commentSnippet.trim().slice(0, 60)}${commentSnippet.trim().length > 60 ? "…" : ""}"`
      : "";

    const message = `💬 ${formattedAuthor} commented on ${formattedEntity} ${entityIdentifier}${snippetText}`;

    const payloads = recipients.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "comment",
        icon: "💬",
        meta: {
          ...meta,
          entityType,
          entityIdentifier,
          authorName: formattedAuthor,
        },
      })
    );

    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("[CommentNotification] Failed to notify directors and admins:", err);
  }
}
