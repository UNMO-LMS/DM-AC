import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Contract } from "../entity/Contract";
import { ContractComment } from "../entity/ContractComment";
import { User } from "../entity/User";
import { notifyDirectorsAndAdminsForComment } from "../services/commentNotificationService";
import { internalNoteWordLimitMessage } from "../utils/internalNoteLimits";

export const addContractComment = async (req: Request, res: Response) => {
  try {
    const { contractId, userId, commentText, parentCommentId, attachmentPath, attachmentName } =
      req.body;

    if (!contractId || !userId || (!commentText?.trim() && !attachmentPath)) {
      return res.status(400).json({ ok: false, message: "A comment or attachment is required" });
    }

    const wordLimitMsg = internalNoteWordLimitMessage(String(commentText || ""));
    if (wordLimitMsg) {
      return res.status(400).json({ ok: false, message: wordLimitMsg });
    }

    const contractRepo = AppDataSource.getRepository(Contract);
    const userRepo = AppDataSource.getRepository(User);
    const commentRepo = AppDataSource.getRepository(ContractComment);

    const contract = await contractRepo.findOne({ where: { id: Number(contractId) } });
    const user = await userRepo.findOne({ where: { id: Number(userId) } });

    if (!contract || !user) {
      return res.status(404).json({ ok: false, message: "Contract or user not found" });
    }

    const newComment = commentRepo.create({
      commentText: commentText || "",
      contract,
      user,
      attachmentPath: attachmentPath || null,
      attachmentName: attachmentName || null,
    });

    if (parentCommentId) {
      const parent = await commentRepo.findOne({ where: { id: Number(parentCommentId) } });
      if (parent) newComment.parentComment = parent;
    }

    await commentRepo.save(newComment);

    await notifyDirectorsAndAdminsForComment({
      authorUserId: user.id,
      authorName: user.fullName || user.email || "User",
      entityType: "contract",
      entityIdentifier: contract.contractNo || `#${contractId}`,
      commentSnippet: commentText,
      meta: { source: "contract", contractId: Number(contractId), commentId: newComment.id },
    });

    res.json({ ok: true, message: "Comment added successfully", comment: newComment });
  } catch (error) {
    console.error("Error adding contract comment:", error);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const getCommentsByContract = async (req: Request, res: Response) => {
  try {
    const { contractId } = req.params;

    if (!contractId) {
      return res.status(400).json({ ok: false, message: "Contract ID is required" });
    }

    const commentRepo = AppDataSource.getRepository(ContractComment);
    const all = await commentRepo.find({
      where: { contract: { id: Number(contractId) } },
      relations: ["user", "parentComment"],
      order: { createdAt: "ASC" },
    });

    const noteIds = all.map((c) => c.id);
    let reactionsDb: any[] = [];
    if (noteIds.length > 0) {
      reactionsDb = await AppDataSource.query(
        `
        SELECT note_id, emoji, COUNT(*) as count
        FROM internal_note_reactions
        WHERE note_type = 'contract' AND note_id IN (?)
        GROUP BY note_id, emoji
      `,
        [noteIds]
      );
    }

    const userId = (req as any).userId ? Number((req as any).userId) : null;
    let myReactionsDb: any[] = [];
    if (userId && noteIds.length > 0) {
      myReactionsDb = await AppDataSource.query(
        `
        SELECT note_id, emoji
        FROM internal_note_reactions
        WHERE note_type = 'contract' AND note_id IN (?) AND user_id = ?
      `,
        [noteIds, userId]
      );
    }

    const rxByNote = new Map<number, { emoji: string; count: number }[]>();
    reactionsDb.forEach((r) => {
      const noteId = Number(r.note_id);
      if (!rxByNote.has(noteId)) rxByNote.set(noteId, []);
      rxByNote.get(noteId)!.push({ emoji: r.emoji, count: Number(r.count) });
    });

    const myRxByNote = new Map<number, Set<string>>();
    myReactionsDb.forEach((r) => {
      const noteId = Number(r.note_id);
      if (!myRxByNote.has(noteId)) myRxByNote.set(noteId, new Set());
      myRxByNote.get(noteId)!.add(r.emoji);
    });

    const nodeById = new Map<number, any>();
    all.forEach((c) => {
      const myRx = myRxByNote.get(c.id) || new Set<string>();
      const reactions = (rxByNote.get(c.id) || []).map((r) => ({
        ...r,
        reactedByMe: myRx.has(r.emoji),
      }));

      nodeById.set(c.id, {
        id: c.id,
        commentText: c.commentText,
        attachmentPath: c.attachmentPath ?? null,
        attachmentName: c.attachmentName ?? null,
        createdAt: c.createdAt,
        user: c.user ? { id: c.user.id, fullName: (c.user as any).fullName } : null,
        reactions,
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
    console.error("Error fetching contract comments:", error);
    res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const deleteContractComment = async (req: Request, res: Response) => {
  try {
    const commentId = Number(req.params.commentId);
    if (!commentId) {
      return res.status(400).json({ ok: false, message: "Valid comment ID is required" });
    }

    const commentRepo = AppDataSource.getRepository(ContractComment);
    const existing = await commentRepo.findOne({
      where: { id: commentId },
      relations: ["user"],
    });
    if (!existing) {
      return res.status(404).json({ ok: false, message: "Comment not found" });
    }

    const reqUserId = (req as any).userId ? Number((req as any).userId) : null;
    const reqRole = String((req as any).userRole || "").toLowerCase();
    const isAuthor = reqUserId != null && existing.user?.id === reqUserId;
    const isPrivileged = reqRole === "admin" || reqRole === "director";
    if (!isAuthor && !isPrivileged) {
      return res.status(403).json({ ok: false, message: "You can only delete your own comments" });
    }

    try {
      await AppDataSource.query(
        `DELETE FROM internal_note_reads WHERE note_id = ? AND note_type = 'contract'`,
        [commentId]
      );
      await AppDataSource.query(
        `DELETE FROM internal_note_reactions WHERE note_id = ? AND note_type = 'contract'`,
        [commentId]
      );
    } catch {
      /* optional cleanup */
    }

    await commentRepo.remove(existing);
    return res.json({ ok: true, id: commentId });
  } catch (error) {
    console.error("Error deleting contract comment:", error);
    return res.status(500).json({ ok: false, message: "Server error deleting comment" });
  }
};