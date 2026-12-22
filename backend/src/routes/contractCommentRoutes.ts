import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import {
  addContractComment,
  deleteContractComment,
  getCommentsByContract,
} from "../controllers/contractCommentController";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const dir = path.join(getUploadsRoot(), "contracts", "comments");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const cleanName = file.originalname.replace(/\s+/g, "_");
    cb(null, `${uniqueSuffix}-${cleanName}`);
  },
});

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const upload = multer({ storage, limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 } });

router.post("/upload", upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ ok: false, message: "No file uploaded" });
  }
  const filePath = `uploads/contracts/comments/${req.file.filename}`;
  return res.json({ ok: true, filePath, fileName: req.file.originalname });
});

router.get("/:contractId", getCommentsByContract);
router.post("/", addContractComment);
router.delete("/:commentId", deleteContractComment);

export default router;