import { Router } from "express";
import { addInternalNoteReaction } from "../controllers/internalNoteReactionController";

const router = Router();

router.post("/add", addInternalNoteReaction);

export default router;
