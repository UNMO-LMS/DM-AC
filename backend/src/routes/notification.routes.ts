import { Router } from "express";
import { NotificationController } from "../controllers/notification.controller";

const router = Router();

router.get("/", NotificationController.list);
router.get("/unread", NotificationController.unread);
router.post("/mark-read", NotificationController.markRead);
router.post("/mark-all-read", NotificationController.markAllRead);

export default router;


