import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { QuotationComment } from "../entity/QuotationComment";
import { Quotation } from "../entity/Quotation";
import { User } from "../entity/User";
import { Notification } from "../entity/Notification";
import { In } from "typeorm";
import { notifyDirectorsAndAdminsForComment } from "../services/commentNotificationService";
import { internalNoteWordLimitMessage } from "../utils/internalNoteLimits";

export const addQuotationComment = async (req: Request, res: Response) => {
  try {
    const { quotation_id, comment, created_by, attachment_path, mentioned_user_ids } = req.body;

    console.log('DEBUG: addQuotationComment body:', req.body);

    if (!quotation_id || !comment) {
      return res.status(400).json({ message: "Missing fields" });
    }

    const quotationRepo = AppDataSource.getRepository(Quotation);
    const quotation = await quotationRepo.findOneBy({ id: quotation_id });
    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    const wordLimitMsg = internalNoteWordLimitMessage(String(comment || ""));
    if (wordLimitMsg) {
      return res.status(400).json({ message: wordLimitMsg });
    }

    let authorName = created_by;
    if (!authorName && (req as any).userId) {
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOne({ where: { id: (req as any).userId } });
      if (user) {
        authorName = user.fullName || user.email || "User";
      }
    }
    if (!authorName) authorName = "Unknown";

    const commentRepo = AppDataSource.getRepository(QuotationComment);
    const newComment = commentRepo.create({
      quotation,
      comment,
      created_by: authorName,
      attachment_path: attachment_path || null,
    });

    await commentRepo.save(newComment);

    const actorId = (req as any).userId ? Number((req as any).userId) : null;

    // Send comment notification to all Directors & Admins
    await notifyDirectorsAndAdminsForComment({
      authorUserId: actorId,
      authorName: authorName,
      entityType: "quotation",
      entityIdentifier: quotation.quotation_number || `#${quotation_id}`,
      commentSnippet: comment,
      meta: {
        source: "quotation",
        entityType: "quotation",
        entityId: Number(quotation_id),
        quotationId: Number(quotation_id),
        commentId: newComment.id,
      },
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
            message: `${authorName} mentioned you in the internal notes of quotation ${quotation_id}.`,
            type: "mention",
            icon: "💬",
            meta: {
              source: "quotation",
              entityType: "quotation",
              entityId: Number(quotation_id),
              quotationId: Number(quotation_id),
              commentId: newComment.id,
            },
          })
        );
        await notificationRepo.save(notifications);
      }
    }

    res.json({ ok: true, comment: newComment });
  } catch (err) {
    console.error("❌ Error adding comment:", err);
    res.status(500).json({ message: "Server error adding comment" });
  }
};

export const getQuotationComments = async (req: Request, res: Response) => {
  try {
    const { quotation_id } = req.params;
    const commentRepo = AppDataSource.getRepository(QuotationComment);
    const userId = (req as any).userId ? Number((req as any).userId) : null;

    const comments = await commentRepo.find({
      where: { quotation: { id: Number(quotation_id) } },
      order: { created_at: "ASC" },
    });

    // Fetch read receipts for all comments
    const commentIds = comments.map(c => c.id);
    const readReceipts = await AppDataSource.query(
      `SELECT inr.note_id, inr.user_id, inr.read_at, u.fullName as user_name, u.email
       FROM internal_note_reads inr
       LEFT JOIN users u ON inr.user_id = u.id
       WHERE inr.note_id IN (?) AND inr.note_type = 'quotation'`,
      [commentIds.length ? commentIds : [0]]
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
       WHERE note_id IN (?) AND note_type = 'quotation'
       GROUP BY note_id, emoji`,
      [commentIds.length ? commentIds : [0]]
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
         WHERE note_id IN (?) AND note_type = 'quotation' AND user_id = ?`,
        [commentIds.length ? commentIds : [0], userId]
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

    res.json(commentsWithReads);
  } catch (err) {
    console.error("❌ Error fetching comments:", err);
    res.status(500).json({ message: "Server error fetching comments" });
  }
};

export const markCommentAsRead = async (req: Request, res: Response) => {
  try {
    const { comment_id } = req.params;
    const userId = (req as any).userId;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    // Check if already marked as read
    const existing = await AppDataSource.query(
      `SELECT id FROM internal_note_reads WHERE note_id = ? AND user_id = ? AND note_type = 'quotation'`,
      [Number(comment_id), userId]
    );

    if (existing.length > 0) {
      return res.json({ ok: true, message: "Already marked as read" });
    }

    // Insert read receipt
    await AppDataSource.query(
      `INSERT INTO internal_note_reads (note_id, user_id, read_at, note_type) VALUES (?, ?, NOW(), 'quotation')`,
      [Number(comment_id), userId]
    );

    res.json({ ok: true, message: "Marked as read" });
  } catch (err) {
    console.error("❌ Error marking comment as read:", err);
    res.status(500).json({ message: "Server error marking comment as read" });
  }
};

export const markMultipleCommentsAsRead = async (req: Request, res: Response) => {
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
      `SELECT note_id FROM internal_note_reads WHERE note_id IN (?) AND user_id = ? AND note_type = 'quotation'`,
      [commentIdsNum.length ? commentIdsNum : [0], userId]
    );

    const existingIds = new Set(existing.map((r: any) => r.note_id));
    const newIds = commentIdsNum.filter(id => !existingIds.has(id));

    if (newIds.length > 0) {
      const values = newIds.map(id => `(${id}, ${userId}, NOW(), 'quotation')`).join(',');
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

export const updateQuotationComment = async (req: Request, res: Response) => {
  try {
    const commentId = Number(req.params.comment_id);
    const trimmed = String(req.body?.comment ?? "").trim();
    if (!commentId || !trimmed) {
      return res.status(400).json({ message: "Comment text is required" });
    }

    const wordLimitMsg = internalNoteWordLimitMessage(trimmed);
    if (wordLimitMsg) {
      return res.status(400).json({ message: wordLimitMsg });
    }

    const commentRepo = AppDataSource.getRepository(QuotationComment);
    const existing = await commentRepo.findOne({
      where: { id: commentId },
      relations: ["quotation"],
    });
    if (!existing) {
      return res.status(404).json({ message: "Note not found" });
    }

    const statusLower = String(existing.quotation?.status || "").toLowerCase().trim();
    if (["won", "completed", "lost", "rejected"].includes(statusLower)) {
      return res.status(403).json({
        message: `Cannot edit internal notes on a ${statusLower} quotation.`,
      });
    }

    existing.comment = trimmed;
    await commentRepo.save(existing);
    return res.json({ ok: true, comment: existing });
  } catch (err) {
    console.error("❌ Error updating comment:", err);
    return res.status(500).json({ message: "Server error updating comment" });
  }
};

export const deleteQuotationComment = async (req: Request, res: Response) => {
  try {
    const commentId = Number(req.params.comment_id);
    if (!commentId) {
      return res.status(400).json({ message: "Valid comment ID is required" });
    }

    const commentRepo = AppDataSource.getRepository(QuotationComment);
    const existing = await commentRepo.findOne({
      where: { id: commentId },
      relations: ["quotation"],
    });
    if (!existing) {
      return res.status(404).json({ message: "Note not found" });
    }

    const statusLower = String(existing.quotation?.status || "").toLowerCase().trim();
    if (["won", "completed", "lost", "rejected"].includes(statusLower)) {
      return res.status(403).json({
        message: `Cannot delete internal notes on a ${statusLower} quotation.`,
      });
    }

    try {
      await AppDataSource.query(
        `DELETE FROM internal_note_reads WHERE note_id = ? AND note_type = 'quotation'`,
        [commentId]
      );
      await AppDataSource.query(
        `DELETE FROM internal_note_reactions WHERE note_id = ? AND note_type = 'quotation'`,
        [commentId]
      );
    } catch {
      /* optional cleanup */
    }

    await commentRepo.remove(existing);
    return res.json({ ok: true, id: commentId });
  } catch (err) {
    console.error("❌ Error deleting comment:", err);
    return res.status(500).json({ message: "Server error deleting comment" });
  }
};
