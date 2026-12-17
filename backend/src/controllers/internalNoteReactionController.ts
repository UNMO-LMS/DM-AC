import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import {
  isAllowedReactionNoteType,
  normalizeReactionNoteType,
} from "../utils/internalNoteReactionType";

export const addInternalNoteReaction = async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const note_id = body.note_id ?? body.noteId;
    const note_type = body.note_type ?? body.noteType;
    const emoji = body.emoji;
    const userId = (req as any).userId ? Number((req as any).userId) : null;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const noteId = Number(note_id);
    const noteType = normalizeReactionNoteType(note_type);
    const emojiValue = String(emoji || "").trim();

    if (!noteId || !noteType || !emojiValue) {
      return res.status(400).json({ message: "Missing fields" });
    }

    if (!isAllowedReactionNoteType(noteType)) {
      return res.status(400).json({ message: "Invalid note type" });
    }

    const existing = await AppDataSource.query(
      `SELECT emoji FROM internal_note_reactions WHERE note_id = ? AND note_type = ? AND user_id = ?`,
      [noteId, noteType, userId]
    );

    if (existing.length > 0 && existing[0].emoji === emojiValue) {
      await AppDataSource.query(
        `DELETE FROM internal_note_reactions WHERE note_id = ? AND note_type = ? AND user_id = ?`,
        [noteId, noteType, userId]
      );
    } else {
      await AppDataSource.query(
        `INSERT INTO internal_note_reactions (note_id, note_type, user_id, emoji, created_at)
         VALUES (?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE emoji = VALUES(emoji)`,
        [noteId, noteType, userId, emojiValue]
      );
    }

    const reactions = await AppDataSource.query(
      `SELECT emoji, COUNT(*) as count
       FROM internal_note_reactions
       WHERE note_id = ? AND note_type = ?
       GROUP BY emoji`,
      [noteId, noteType]
    );

    const myReactions = await AppDataSource.query(
      `SELECT emoji
       FROM internal_note_reactions
       WHERE note_id = ? AND note_type = ? AND user_id = ?`,
      [noteId, noteType, userId]
    );

    res.json({
      ok: true,
      reactions: reactions || [],
      myReactions: (myReactions || []).map((r: any) => r.emoji)
    });
  } catch (err) {
    console.error("❌ Error adding reaction:", err);
    res.status(500).json({ message: "Server error adding reaction" });
  }
};
