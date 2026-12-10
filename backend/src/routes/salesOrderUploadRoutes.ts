import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { AppDataSource } from "../config/data-source";
import { SalesOrder } from "../entity/SalesOrder";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Get order number from req.body (parsed by multer)
    const orderNumber = (req.body?.order_number as string) || "temp";

    const dir = path.join(getUploadsRoot(), "sales_orders", orderNumber);

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    cb(null, dir);
  },
  filename: (req, file, cb) => {
    // Sanitize filename
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const cleanName = file.originalname.replace(/\s+/g, "_");
    cb(null, `${uniqueSuffix}-${cleanName}`);
  },
});

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

// Handle both multipart form data and file uploads
router.post("/", upload.single("file"), async (req: any, res: any) => {
  try {
    console.log("📁 Upload request received. Body:", req.body, "File:", req.file ? req.file.filename : "none");

    if (!req.file) {
      console.log("❌ No file in request");
      return res.status(400).json({ ok: false, message: "No file uploaded" });
    }

    const orderId = Number(req.body.sales_order_id || 0);
    const orderNumber = (req.body.order_number as string) || "temp";

    console.log("📁 Processing file. Order ID:", orderId, "Order Number:", orderNumber, "File:", req.file.filename);

    let filePath = `uploads/sales_orders/${orderNumber}/${req.file.filename}`;

    // If multer stored file under temp due to field ordering, move it now
    if (orderNumber && orderNumber !== "temp" && req.file?.path && req.file.path.includes(`${path.sep}temp${path.sep}`)) {
      const targetDir = path.join(getUploadsRoot(), "sales_orders", orderNumber);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      const targetPath = path.join(targetDir, req.file.filename);
      fs.renameSync(req.file.path, targetPath);
      filePath = `uploads/sales_orders/${orderNumber}/${req.file.filename}`;
    }

    // If we have an ID, update DB immediately
    if (orderId && orderId > 0) {
      const repo = AppDataSource.getRepository(SalesOrder);
      const so = await repo.findOneBy({ id: orderId });

      if (!so) {
        console.log("❌ Sales Order not found with ID:", orderId);
        return res.status(404).json({ ok: false, message: "Sales Order not found" });
      }

      // Safe append logic
      let currentAttachments = so.attachments || "";
      let attachmentList: string[] = [];

      if (Array.isArray(currentAttachments)) {
        attachmentList = currentAttachments;
      } else if (typeof currentAttachments === 'string' && currentAttachments.trim()) {
        // Handle string format "file1,file2" or JSON string
        try {
          attachmentList = JSON.parse(currentAttachments);
        } catch (e) {
          attachmentList = currentAttachments.split(",").map(f => f.trim()).filter(Boolean);
        }
      }

      attachmentList.push(filePath);

      // Save back to DB - store as JSON string
      so.attachments = JSON.stringify(attachmentList);
      await repo.save(so);
      console.log("✅ File added to Sales Order", orderId, "Total attachments:", attachmentList.length);
    } else {
      console.log("⚠️ No Sales Order ID provided, file stored but not linked to order");
    }

    return res.json({
      ok: true,
      message: "File uploaded successfully",
      filePath,
    });

  } catch (error) {
    console.error("❌ Upload error:", error);
    return res.status(500).json({ ok: false, message: "File upload failed: " + (error instanceof Error ? error.message : "Unknown error") });
  }
});

export default router;