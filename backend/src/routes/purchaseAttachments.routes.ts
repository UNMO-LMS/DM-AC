import { Router } from "express";
import { purchaseAttachmentController } from "../controllers/purchaseAttachment.controller";

const router = Router();

router.post("/upload", purchaseAttachmentController.upload);
router.delete("/:id", purchaseAttachmentController.delete);

export default router;

