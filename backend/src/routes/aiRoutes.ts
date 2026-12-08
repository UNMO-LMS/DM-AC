import { Router } from "express";
import { aiController } from "../controllers/aiController";

const router = Router();

router.get("/status", (req, res) => aiController.getStatus(req, res));
router.get("/health", (req, res) => aiController.getHealth(req, res));
router.get("/history", (req, res) => aiController.getHistory(req, res));
router.get("/sessions", (req, res) => aiController.listSessions(req, res));
router.post("/sessions", (req, res) => aiController.createSession(req, res));
router.delete("/sessions", (req, res) => aiController.clearAllSessions(req, res));
router.get("/sessions/:sessionId", (req, res) => aiController.getSession(req, res));
router.patch("/sessions/:sessionId", (req, res) => aiController.renameSession(req, res));
router.delete("/sessions/:sessionId", (req, res) => aiController.deleteSession(req, res));
router.get("/jobs-export.csv", (req, res) => aiController.exportJobsCsv(req, res));
router.post("/chat", (req, res) => aiController.chat(req, res));
router.post("/feedback", (req, res) => aiController.submitFeedback(req, res));
router.patch("/history/:historyId/feedback", (req, res) => aiController.submitFeedback(req, res));

export default router;
