import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { attachUserRole, requireRole } from "../middlewares/requireRole";
import { adminAiChatHistoryController } from "../controllers/adminAiChatHistoryController";

const router = Router();
const auth = [requireAuth, attachUserRole, requireRole(["admin", "director"])];

router.get("/", ...auth, adminAiChatHistoryController.list);
router.get("/export.csv", ...auth, adminAiChatHistoryController.exportCsv);
router.get("/export.md", ...auth, adminAiChatHistoryController.exportMarkdown);

export default router;
