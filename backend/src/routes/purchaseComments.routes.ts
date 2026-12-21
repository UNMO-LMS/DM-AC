import { Router } from "express";
import { purchaseCommentController } from "../controllers/purchaseComment.controller";
import multer from "multer";
import path from "path";
import fs from "fs";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

// Configure multer for file uploads
const uploadDir = path.join(getUploadsRoot(), "purchase-comments");
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    },
});

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const upload = multer({ storage, limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 } });

// Upload endpoint for internal notes attachments
router.post("/upload", upload.single("file"), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ ok: false, message: "No file uploaded" });
        }
        const filePath = `/uploads/purchase-comments/${req.file.filename}`;
        return res.json({ ok: true, filePath, fileName: req.file.originalname });
    } catch (err: any) {
        console.error("Error uploading file:", err);
        return res.status(500).json({ ok: false, message: err.message });
    }
});

router.post("/add", purchaseCommentController.add);
router.get("/:po_id", purchaseCommentController.getForPO);
router.delete("/:comment_id", purchaseCommentController.remove);

export default router;
