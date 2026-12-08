import { Router } from "express";
import { getRecordHistory } from "../controllers/recordHistoryController";

const router = Router();

router.get("/:type/:id", getRecordHistory);

export default router;
