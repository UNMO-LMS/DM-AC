import { Router } from "express";
import multer from "multer";
import { SupportChatController } from "../controllers/supportChatController";

const router = Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 }
});

router.get("/messages", SupportChatController.list);
router.post("/messages", upload.single("file"), SupportChatController.create);
router.post("/reset", SupportChatController.reset);

export default router;
