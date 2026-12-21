import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { SalesOrderComment } from "../entity/SalesOrderComment";
import { SalesOrder } from "../entity/SalesOrder";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";
import { In } from "typeorm";
import { notifyDirectorsAndAdminsForComment } from "../services/commentNotificationService";
import { internalNoteWordLimitMessage } from "../utils/internalNoteLimits";

export const addSalesOrderComment = async (req: Request, res: Response) => {
  try {
    const { sales_order_id, comment, created_by, attachment_path } = req.body;
    const { mentioned_user_ids } = req.body;

    const repo = AppDataSource.getRepository(SalesOrder);
    const order = await repo.findOneBy({ id: sales_order_id });
    if (!order) return res.status(404).json({ message: "Not found" });

    const wordLimitMsg = internalNoteWordLimitMessage(String(comment || ""));
    if (wordLimitMsg) {
      return res.status(400).json({ message: wordLimitMsg });
    }

    let author = created_by;
    if (!author && (req as any).userId) {
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOne({ where: { id: (req as any).userId } });
      author = user?.fullName || user?.email || "User";
    }

    const commentRepo = AppDataSource.getRepository(SalesOrderComment);

    const newComment = commentRepo.create({
      salesOrder: order,
      comment,
      created_by: author ?? "Unknown",
      attachment_path: attachment_path || null,
    });

    await commentRepo.save(newComment);

    const actorId = (req as any).userId ? Number((req as any).userId) : null;

    // Send comment notification to all Directors & Admins
    await notifyDirectorsAndAdminsForComment({
      authorUserId: actorId,
      authorName: author || "Someone",
      entityType: "sales_order",
      entityIdentifier: order.sales_order_number || `#${sales_order_id}`,
      commentSnippet: comment,
      meta: { source: "sales_order", salesOrderId: Number(sales_order_id), commentId: newComment.id },
    });

    const mentionIdsRaw = Array.isArray(mentioned_user_ids) ? mentioned_user_ids : [];
    const mentionIds = Array.from(new Set(mentionIdsRaw.map((id: any) => Number(id)).filter((id: number) => id > 0)));
    const filteredMentionIds = actorId ? mentionIds.filter((id) => id !== actorId) : mentionIds;

    if (filteredMentionIds.length) {
      const userRepo = AppDataSource.getRepository(User);
      const notificationRepo = AppDataSource.getRepository(Notification);
      const users = await userRepo.find({ where: { id: In(filteredMentionIds) }, select: ["id"] });
      if (users.length) {
        const notifications = users.map((u) =>
          notificationRepo.create({
            userId: u.id,
            message: `${author ?? "Someone"} mentioned you in the internal notes of sales order ${sales_order_id}.`,
            type: "mention",
            icon: "💬",
            meta: {
              source: "sales_order",
              entityType: "sales_order",
              entityId: Number(sales_order_id),
              salesOrderId: Number(sales_order_id),
              commentId: newComment.id,
            },
          })
        );
        await notificationRepo.save(notifications);
      }
    }

    res.json({ ok: true, comment: newComment });
  } catch (error) {
    console.error("❌ ERROR ADDING COMMENT:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

export const getSalesOrderComments = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.sales_order_id);
    const repo = AppDataSource.getRepository(SalesOrderComment);
    const userId = (req as any).userId ? Number((req as any).userId) : null;

    const comments = await repo.find({
      where: { salesOrder: { id } },
      order: { id: "ASC" },
    });

    // Fetch read receipts for all comments
    const commentIds = comments.map(c => c.id);
    if (commentIds.length > 0) {
      const readReceipts = await AppDataSource.query(
        `SELECT inr.note_id, inr.user_id, inr.read_at, u.fullName as user_name, u.email
         FROM internal_note_reads inr
         LEFT JOIN users u ON inr.user_id = u.id
         WHERE inr.note_id IN (?) AND inr.note_type = 'sales_order'`,
        [commentIds]
      );

      // Group read receipts by comment ID
      const readsByComment = readReceipts.reduce((acc: any, read: any) => {
        if (!acc[read.note_id]) acc[read.note_id] = [];
        acc[read.note_id].push({
          userId: read.user_id,
          userName: read.user_name || read.email || 'Unknown',
          readAt: read.read_at
        });
        return acc;
      }, {});

      const reactionsRows = await AppDataSource.query(
        `SELECT note_id, emoji, COUNT(*) as count
         FROM internal_note_reactions
         WHERE note_id IN (?) AND note_type = 'sales_order'
         GROUP BY note_id, emoji`,
        [commentIds]
      );

      const reactionsByNote = reactionsRows.reduce((acc: any, row: any) => {
        if (!acc[row.note_id]) acc[row.note_id] = [];
        acc[row.note_id].push({ emoji: row.emoji, count: Number(row.count) });
        return acc;
      }, {});

      const myReactionsByNote: Record<number, string[]> = {};
      if (userId) {
        const myRows = await AppDataSource.query(
          `SELECT note_id, emoji
           FROM internal_note_reactions
           WHERE note_id IN (?) AND note_type = 'sales_order' AND user_id = ?`,
          [commentIds, userId]
        );
        myRows.forEach((row: any) => {
          if (!myReactionsByNote[row.note_id]) myReactionsByNote[row.note_id] = [];
          myReactionsByNote[row.note_id].push(row.emoji);
        });
      }

      // Look up author users to provide avatar, preset ID, and profile details for hover cards
      const authorNames = Array.from(new Set(comments.map(c => c.created_by).filter(Boolean)));
      const usersByAuthor: Record<string, any> = {};
      if (authorNames.length > 0) {
        const userRepo = AppDataSource.getRepository(User);
        const matchedUsers = await userRepo
          .createQueryBuilder("u")
          .where("LOWER(u.fullName) IN (:...names) OR LOWER(u.email) IN (:...names)", {
            names: authorNames.map(n => n.toLowerCase().trim()),
          })
          .getMany();

        matchedUsers.forEach(u => {
          if (u.fullName) usersByAuthor[u.fullName.toLowerCase().trim()] = u;
          if (u.email) usersByAuthor[u.email.toLowerCase().trim()] = u;
        });
      }

      // Attach read receipts + reactions + author details to comments
      const commentsWithReads = comments.map(comment => {
        const cleanName = (comment.created_by || "").toLowerCase().trim();
        const u = usersByAuthor[cleanName];
        return {
          ...comment,
          authorId: u?.id ?? null,
          userId: u?.id ?? null,
          authorAvatarUrl: u?.profileImage ?? null,
          authorAvatarPresetId: u?.avatarPresetId ?? null,
          user: u ? {
            id: u.id,
            fullName: u.fullName || comment.created_by,
            email: u.email,
            avatarUrl: u.profileImage,
            avatarPresetId: u.avatarPresetId,
            jobTitle: u.designation,
            department: u.department,
          } : { fullName: comment.created_by },
          readBy: readsByComment[comment.id] || [],
          reactions: reactionsByNote[comment.id] || [],
          myReactions: myReactionsByNote[comment.id] || []
        };
      });
      return res.json(commentsWithReads);
    }

    res.json(comments);
  } catch (error) {
    console.error("❌ ERROR FETCHING COMMENTS:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

export const markSalesOrderCommentsAsRead = async (req: Request, res: Response) => {
  try {
    const { comment_ids } = req.body;
    const userId = (req as any).userId;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!Array.isArray(comment_ids) || comment_ids.length === 0) {
      return res.status(400).json({ message: "Invalid comment_ids" });
    }

    const commentIdsNum = comment_ids.map(id => Number(id)).filter(id => id > 0);

    // Get existing reads to avoid duplicates
    const existing = await AppDataSource.query(
      `SELECT note_id FROM internal_note_reads WHERE note_id IN (?) AND user_id = ? AND note_type = 'sales_order'`,
      [commentIdsNum.length ? commentIdsNum : [0], userId]
    );

    const existingIds = new Set(existing.map((r: any) => r.note_id));
    const newIds = commentIdsNum.filter(id => !existingIds.has(id));

    if (newIds.length > 0) {
      const values = newIds.map(id => `(${id}, ${userId}, NOW(), 'sales_order')`).join(',');
      await AppDataSource.query(
        `INSERT INTO internal_note_reads (note_id, user_id, read_at, note_type) VALUES ${values}`
      );
    }

    res.json({ ok: true, message: `Marked ${newIds.length} comments as read` });
  } catch (err) {
    console.error("❌ Error marking multiple comments as read:", err);
    res.status(500).json({ message: "Server error marking comments as read" });
  }
};


export const deleteSalesOrderComment = async (req: Request, res: Response) => {
  try {
    const commentId = Number(req.params.comment_id);
    if (!commentId) return res.status(400).json({ message: "Valid comment ID is required" });
    const repo = AppDataSource.getRepository(SalesOrderComment);
    const existing = await repo.findOne({ where: { id: commentId } });
    if (!existing) return res.status(404).json({ message: "Note not found" });
    try {
      await AppDataSource.query(`DELETE FROM internal_note_reads WHERE note_id = ? AND note_type = 'sales_order'`, [commentId]);
      await AppDataSource.query(`DELETE FROM internal_note_reactions WHERE note_id = ? AND note_type = 'sales_order'`, [commentId]);
    } catch {
      /* optional cleanup */
    }
    await repo.remove(existing);
    return res.json({ ok: true, id: commentId });
  } catch (err) {
    console.error("Error deleting sales order comment:", err);
    return res.status(500).json({ message: "Server error deleting comment" });
  }
};