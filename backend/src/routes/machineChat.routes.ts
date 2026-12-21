import { Router, Request, Response, NextFunction } from "express";
import path from "path";
import fs from "fs";
import multer from "multer";
import * as MachineChatController from "../controllers/machineChat.controller";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

const chatUploadPath = path.join(getUploadsRoot(), "chat");
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(chatUploadPath)) fs.mkdirSync(chatUploadPath, { recursive: true });
    cb(null, chatUploadPath);
  },
  filename: (_req, file, cb) => {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const clean = (file.originalname || "file").replace(/[^a-zA-Z0-9.-]/g, "_");
    cb(null, unique + "-" + clean);
  },
});

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const upload = multer({ storage, limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 } });

function optionalFile(req: Request, res: Response, next: NextFunction) {
  if (req.is("multipart/form-data")) {
    return upload.single("file")(req, res, next);
  }
  next();
}

router.get("/rooms", MachineChatController.listRooms);
router.post("/rooms", MachineChatController.createRoom);
router.post("/job-room", MachineChatController.getOrCreateJobRoom);
router.post("/job-operation-room", MachineChatController.getOrCreateJobOperationRoom);
router.get("/rooms/:roomId/messages", MachineChatController.getMessages);
router.patch("/rooms/:roomId/seen", MachineChatController.markRoomSeen);
router.patch("/rooms/:roomId", MachineChatController.updateRoom);
router.post("/rooms/:roomId/participants", MachineChatController.addParticipants);
router.post("/messages", optionalFile, MachineChatController.sendMessage);
router.post("/messages/forward", MachineChatController.forwardMessage);
router.post("/messages/:messageId/reactions", MachineChatController.addReaction);
router.get("/users/search", MachineChatController.searchUsers);
router.delete("/rooms/:roomId", MachineChatController.deleteRoom);
router.delete("/messages/:messageId", MachineChatController.deleteMessage);

export default router;
