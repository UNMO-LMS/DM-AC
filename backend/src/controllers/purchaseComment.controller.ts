import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { PurchaseComment } from "../entity/PurchaseComment";
import { User } from "../entity/User";
import { InternalNoteReaction } from "../entity/InternalNoteReaction";
import { In } from "typeorm";
import { Notification } from "../entity/Notification";
import { notifyDirectorsAndAdminsForComment } from "../services/commentNotificationService";
import { internalNoteWordLimitMessage } from "../utils/internalNoteLimits";

export const purchaseCommentController = {
  async add(req: Request, res: Response) {
    try {
      const { purchase_order_id, comment, attachment_path, mentions } = req.body;
      // Also check explicitly mapped fields if sent differently
      const poId = purchase_order_id || req.body.po_id;
      const commentText = comment || req.body.comment_text;

      if (!poId) {
        return res.status(400).json({ success: false, message: "Purchase Order ID is required" });
      }

      const wordLimitMsg = internalNoteWordLimitMessage(String(commentText || ""));
      if (wordLimitMsg) {
        return res.status(400).json({ success: false, message: wordLimitMsg });
      }

      const userId = (req as any).userId || req.body.commented_by_user_id || 0;
      let authorName = "User";
      let authorAvatar = "";

      if (userId) {
        const userRepo = AppDataSource.getRepository(User);
        const user = await userRepo.findOne({ where: { id: userId } });
        if (user) {
          authorName = user.fullName || user.email || "User";
          authorAvatar = user.profileImage || "";
        }
      }

      const repo = AppDataSource.getRepository(PurchaseComment);
      const c = repo.create({
        poId: Number(poId),
        commentText: commentText,
        commentedByUserId: userId,
        attachmentPath: attachment_path || null,
      });
      await repo.save(c);

      // Send comment notification to all Directors & Admins
      const poIdNum = Number(poId);
      const poMeta = {
        source: "purchase_order",
        entityType: "purchase_order",
        entityId: poIdNum,
        purchaseOrderId: poIdNum,
        poId: poIdNum,
        commentId: c.id,
      };

      await notifyDirectorsAndAdminsForComment({
        authorUserId: userId,
        authorName: authorName,
        entityType: "purchase_order",
        entityIdentifier: `#${poId}`,
        commentSnippet: commentText,
        meta: poMeta,
      });

      const mentionIdsRaw = Array.isArray(mentions)
        ? mentions
        : Array.isArray(req.body.mentioned_user_ids)
          ? req.body.mentioned_user_ids
          : [];
      const mentionIds = Array.from(
        new Set(mentionIdsRaw.map((id: unknown) => Number(id)).filter((id: number) => id > 0))
      );
      const actorId = userId ? Number(userId) : 0;
      const filteredMentionIds = actorId ? mentionIds.filter((id) => id !== actorId) : mentionIds;

      if (filteredMentionIds.length) {
        const userRepo = AppDataSource.getRepository(User);
        const notificationRepo = AppDataSource.getRepository(Notification);
        const users = await userRepo.find({ where: { id: In(filteredMentionIds) }, select: ["id"] });
        if (users.length) {
          const notifications = users.map((u) =>
            notificationRepo.create({
              userId: u.id,
              message: `${authorName} mentioned you in the internal notes of purchase order ${poIdNum}.`,
              type: "mention",
              icon: "💬",
              meta: poMeta,
            })
          );
          await notificationRepo.save(notifications);
        }
      }

      // Return formatted comment for frontend
      const formattedComment = {
        id: c.id,
        message: c.commentText,
        authorName: authorName,
        avatarUrl: authorAvatar ? (authorAvatar.startsWith('http') ? authorAvatar : `/uploads/${authorAvatar}`) : `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(authorName)}`,
        timeLabel: "Just now",
        isSelf: true,
        attachmentPath: c.attachmentPath,
        createdAt: c.createdAt
      };

      return res.json({ success: true, message: "Comment added", data: formattedComment, ok: true });
    } catch (err: any) {
      console.error("Error adding purchase comment:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const commentId = Number(req.params.comment_id);
      if (!commentId) {
        return res.status(400).json({ success: false, message: "Valid comment ID is required" });
      }
      const repo = AppDataSource.getRepository(PurchaseComment);
      const existing = await repo.findOne({ where: { id: commentId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: "Note not found" });
      }
      try {
        await AppDataSource.query(`DELETE FROM internal_note_reads WHERE note_id = ? AND note_type = 'purchase_order'`, [commentId]);
        await AppDataSource.query(`DELETE FROM internal_note_reactions WHERE note_id = ? AND note_type = 'purchase_order'`, [commentId]);
      } catch {
        /* optional cleanup */
      }
      await repo.remove(existing);
      return res.json({ ok: true, id: commentId });
    } catch (err: any) {
      console.error("Error deleting purchase comment:", err);
      return res.status(500).json({ success: false, message: "Server error deleting comment" });
    }
  },
  async getForPO(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(PurchaseComment);
      const list = await repo.find({
        where: { poId: Number(req.params.po_id) },
        order: { createdAt: "ASC" },
      });

      // Enrich with user details
      const userRepo = AppDataSource.getRepository(User);
      const userIds = [...new Set(list.map(c => c.commentedByUserId).filter(id => id > 0))];

      let usersMap: Record<number, User> = {};
      if (userIds.length > 0) {
        const users = await userRepo.find({ where: { id: In(userIds) } });
        usersMap = users.reduce((acc, u) => ({ ...acc, [u.id]: u }), {});
      }

      const currentUserId = (req as any).userId || 0;

      // Fetch reactions
      const commentIds = list.map(c => c.id);
      let reactionsMap: Record<number, any[]> = {};
      let myReactionsMap: Record<number, string[]> = {};

      if (commentIds.length > 0) {
        // Fetch aggregated counts
        const allReactions = await AppDataSource.query(
          `SELECT note_id, emoji, COUNT(*) as count 
           FROM internal_note_reactions 
           WHERE note_type = 'purchase_order' AND note_id IN (?) 
           GROUP BY note_id, emoji`,
          [commentIds]
        );

        allReactions.forEach((r: any) => {
          if (!reactionsMap[r.note_id]) reactionsMap[r.note_id] = [];
          reactionsMap[r.note_id].push({ emoji: r.emoji, count: Number(r.count) });
        });

        // Fetch user's own reactions
        if (currentUserId) {
          const myReactions = await AppDataSource.query(
            `SELECT note_id, emoji 
             FROM internal_note_reactions 
             WHERE note_type = 'purchase_order' AND note_id IN (?) AND user_id = ?`,
            [commentIds, currentUserId]
          );

          myReactions.forEach((r: any) => {
            if (!myReactionsMap[r.note_id]) myReactionsMap[r.note_id] = [];
            myReactionsMap[r.note_id].push(r.emoji);
          });
        }
      }

      const formattedList = list.map(c => {
        const user = usersMap[c.commentedByUserId];
        const authorName = user ? (user.fullName || user.email) : "Unknown";
        const authorAvatar = user?.profileImage || "";

        return {
          id: c.id,
          comment: c.commentText, // Component expects 'comment' property for loaded notes (legacy check)
          created_by: authorName, // renderNotes uses created_by
          createdAt: c.createdAt,
          attachment_path: c.attachmentPath,
          isSelf: c.commentedByUserId === currentUserId,
          authorId: user?.id ?? (c.commentedByUserId || null),
          userId: user?.id ?? (c.commentedByUserId || null),
          authorAvatarUrl: user?.profileImage ?? null,
          authorAvatarPresetId: user?.avatarPresetId ?? null,
          user: user ? {
            id: user.id,
            fullName: user.fullName || user.email,
            email: user.email,
            avatarUrl: user.profileImage,
            avatarPresetId: user.avatarPresetId,
            jobTitle: user.designation,
            department: user.department,
          } : { fullName: authorName },
          // Extra fields if needed by appendNote logic
          message: c.commentText,
          authorName: authorName,
          avatarUrl: authorAvatar ? (authorAvatar.startsWith('http') ? authorAvatar : `/uploads/${authorAvatar}`) : `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(authorName)}`,
          reactions: reactionsMap[c.id] || [],
          myReactions: myReactionsMap[c.id] || []
        };
      });

      return res.json({ success: true, data: formattedList });
    } catch (err: any) {
      console.error("Error fetching PO comments:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },
};

