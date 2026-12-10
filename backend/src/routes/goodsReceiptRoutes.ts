import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { goodsReceiptController } from "../controllers/goodsReceiptController";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router({ mergeParams: true });

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const poId = req.params.id;
    const baseDir = path.join(getUploadsRoot(), "goods-receipts", `po-${poId}`);
    fs.mkdirSync(baseDir, { recursive: true });
    cb(null, baseDir);
  },
  filename: (_req, file, cb) => {
    // Replace spaces and URL-unsafe chars (# ? & %) so links work (browser strips after #)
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

router.get("/", goodsReceiptController.getByPurchaseOrder);
router.get("/list", goodsReceiptController.listByPurchaseOrder);
router.get("/pending", goodsReceiptController.getPendingItems);
router.get("/by-item/:itemId", goodsReceiptController.listByItem);
router.post("/", goodsReceiptController.create);
router.put("/", goodsReceiptController.update);
router.patch("/:grnId/items/:itemId/expected-date", goodsReceiptController.patchItemExpectedDate);
router.get("/attachments/serve", goodsReceiptController.serveAttachment);
router.post("/attachments", upload.single("file"), goodsReceiptController.uploadAttachment);

export default router;
