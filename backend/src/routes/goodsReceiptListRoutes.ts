import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { goodsReceiptController } from "../controllers/goodsReceiptController";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const poId = req.params.id || req.query.poId || req.body.poId || "general";
    const baseDir = path.join(getUploadsRoot(), "goods-receipts", `po-${poId}`);
    fs.mkdirSync(baseDir, { recursive: true });
    cb(null, baseDir);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname
      .replace(/\s+/g, "_")
      .replace(/[#?&%]/g, "_");
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

router.get("/", goodsReceiptController.list);
router.get("/next-number", goodsReceiptController.getNextNumber);
router.get("/summary", goodsReceiptController.summary);
router.post("/free-issue", goodsReceiptController.receiveFreeIssue);
router.post("/receive-free-issue", goodsReceiptController.receiveFreeIssue);

router.get("/attachments/serve", goodsReceiptController.serveAttachment);
router.post("/attachments", upload.single("file"), goodsReceiptController.uploadAttachment);

router.get("/:grnNumber", goodsReceiptController.getByGrnNumber);

export default router;
