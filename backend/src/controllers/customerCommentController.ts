import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { CustomerComment } from "../entity/CustomerComment";
import { Customer } from "../entity/Customer";
import { User } from "../entity/User";
import { notifyDirectorsAndAdminsForComment } from "../services/commentNotificationService";
import { internalNoteWordLimitMessage } from "../utils/internalNoteLimits";

export const addComment = async (req: Request, res: Response) => {
  try {
    const { customerId, userId, commentText, parentCommentId, attachmentPath, attachmentName } = req.body;

    if (!customerId || !userId || (!commentText?.trim() && !attachmentPath)) {
      return res.status(400).json({ ok: false, message: "A comment or attachment is required" });
    }

    const wordLimitMsg = internalNoteWordLimitMessage(String(commentText || ""));
    if (wordLimitMsg) {
      return res.status(400).json({ ok: false, message: wordLimitMsg });
    }

    const customerRepo = AppDataSource.getRepository(Customer);
    const userRepo = AppDataSource.getRepository(User);
    const commentRepo = AppDataSource.getRepository(CustomerComment);

    const customer = await customerRepo.findOne({ where: { id: Number(customerId) } });
    const user = await userRepo.findOne({ where: { id: Number(userId) } });

    if (!customer || !user) {
      return res.status(404).json({ ok: false, message: "Customer or user not found" });
    }

    const newComment = commentRepo.create({
      commentText: commentText || "",
      customer,
      user,
      attachmentPath: attachmentPath || null,
      attachmentName: attachmentName || null,
    });

    if (parentCommentId) {
      const parent = await commentRepo.findOne({ where: { id: Number(parentCommentId) } });
      if (parent) newComment.parentComment = parent;
    }

    await commentRepo.save(newComment);

    // Send comment notification to all Directors & Admins
    await notifyDirectorsAndAdminsForComment({
      authorUserId: user.id,
      authorName: user.fullName || user.email || "User",
      entityType: "customer",
      entityIdentifier: customer.customerName || `#${customerId}`,
      commentSnippet: commentText,
      meta: { source: "customer", customerId: Number(customerId), commentId: newComment.id },
    });

    res.json({ ok: true, message: "Comment added successfully", comment: newComment });
  } catch (error) {
    console.error("Error adding comment:", error);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const getCommentsByCustomer = async (req: Request, res: Response) => {
  try {
    const { customerId } = req.params;

    if (!customerId) {
      return res.status(400).json({ ok: false, message: "Customer ID is required" });
    }

    const commentRepo = AppDataSource.getRepository(CustomerComment);
    // Fetch every comment for this customer (flat), then build a full-depth tree
    // so replies-of-replies (any nesting level) are returned.
    const all = await commentRepo.find({
      where: { customer: { id: Number(customerId) } },
      relations: ["user", "parentComment"],
      order: { createdAt: "ASC" },
    });

    const noteIds = all.map(c => c.id);
    let reactionsDb: any[] = [];
    if (noteIds.length > 0) {
      reactionsDb = await AppDataSource.query(`
        SELECT note_id, emoji, COUNT(*) as count
        FROM internal_note_reactions
        WHERE note_type = 'customer' AND note_id IN (?)
        GROUP BY note_id, emoji
      `, [noteIds]);
    }

    const userId = (req as any).userId ? Number((req as any).userId) : null;
    let myReactionsDb: any[] = [];
    if (userId && noteIds.length > 0) {
      myReactionsDb = await AppDataSource.query(`
        SELECT note_id, emoji
        FROM internal_note_reactions
        WHERE note_type = 'customer' AND note_id IN (?) AND user_id = ?
      `, [noteIds, userId]);
    }

    // Map reactions
    const rxByNote = new Map<number, any[]>();
    reactionsDb.forEach(r => {
      if (!rxByNote.has(r.note_id)) rxByNote.set(r.note_id, []);
      rxByNote.get(r.note_id)!.push({ emoji: r.emoji, count: Number(r.count) });
    });

    const myRxByNote = new Map<number, Set<string>>();
    myReactionsDb.forEach(r => {
      if (!myRxByNote.has(r.note_id)) myRxByNote.set(r.note_id, new Set());
      myRxByNote.get(r.note_id)!.add(r.emoji);
    });

    const nodeById = new Map<number, any>();
    all.forEach((c) => {
      const rx = rxByNote.get(c.id) || [];
      const myRx = myRxByNote.get(c.id) || new Set();
      
      const reactions = rx.map(r => ({
        ...r,
        reactedByMe: myRx.has(r.emoji)
      }));

      nodeById.set(c.id, {
        id: c.id,
        commentText: c.commentText,
        attachmentPath: c.attachmentPath ?? null,
        attachmentName: c.attachmentName ?? null,
        createdAt: c.createdAt,
        user: c.user ? { id: c.user.id, fullName: (c.user as any).fullName } : null,
        reactions: reactions,
        myReactions: Array.from(myRx),
        replies: [],
      });
    });

    const roots: any[] = [];
    all.forEach((c) => {
      const node = nodeById.get(c.id);
      const parentId = c.parentComment?.id;
      if (parentId && nodeById.has(parentId)) {
        nodeById.get(parentId).replies.push(node);
      } else {
        roots.push(node);
      }
    });

    res.json({ ok: true, comments: roots });
  } catch (error) {
    console.error("Error fetching comments:", error);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};
