import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseAttachment } from "../entity/PurchaseAttachment";
import { getUploadsRoot, resolveUploadOnDisk, getUploadReadRoots } from "../utils/uploadsPath";

const router = Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Get PO number from req.body (parsed by multer)
    const poNumber = (req.body?.po_number as string) || "temp";

    // Sanitize PO number for directory usage (remove # and other special chars)
    const safePoNumber = poNumber.replace(/[^a-zA-Z0-9-_]/g, "_");
    const dir = path.join(getUploadsRoot(), "purchase_orders", safePoNumber);

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    cb(null, dir);
  },
  filename: (req, file, cb) => {
    // Sanitize filename
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const cleanName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${uniqueSuffix}-${cleanName}`);
  },
});

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

function resolveAttachmentFilePath(filePath: string, rootDir: string): string | null {
  if (!filePath) return null;
  let relative = filePath.replace(/^[\\/]+/, "");
  if (relative.startsWith("uploads/")) {
    relative = relative.slice("uploads/".length);
  }
  const full = path.join(rootDir, relative);
  const resolved = path.resolve(full);
  const rootResolved = path.resolve(rootDir);
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) return null;
  try {
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return null;
    return resolved;
  } catch {
    return null;
  }
}

function findFileByName(baseDir: string, filename: string, depth = 4): string | null {
  if (!filename || depth < 0) return null;
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(baseDir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const entry of entries) {
    const fullPath = path.join(baseDir, entry.name);
    if (entry.isFile() && entry.name === filename) return fullPath;
    if (entry.isDirectory()) {
      const found = findFileByName(fullPath, filename, depth - 1);
      if (found) return found;
    }
  }
  return null;
}

// Handle file uploads for purchase orders
router.post("/", upload.single("file"), async (req: any, res: any) => {
  try {
    console.log("📁 Purchase Order Upload request received. Body:", req.body, "File:", req.file ? req.file.filename : "none");

    if (!req.file) {
      console.log("❌ No file in request");
      return res.status(400).json({ ok: false, message: "No file uploaded" });
    }

    const poId = Number(req.body.po_id || 0);
    const poNumber = (req.body.po_number as string) || "temp";
    const uploadedByUserId = Number(req.body.uploaded_by_user_id || (req as any).userId || 0);

    console.log("📁 Processing file. PO ID:", poId, "PO Number:", poNumber, "File:", req.file.filename);

    // Path under root uploads (same as express.static("/uploads")) for frontend access
    const safePoNumber = poNumber.replace(/[^a-zA-Z0-9-_]/g, "_");
    const targetDir = path.join(getUploadsRoot(), "purchase_orders", safePoNumber);
    const targetPath = path.join(targetDir, req.file.filename);

    // Ensure target directory exists
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // Move file if it's not already in the correct place
    // (Multer might have saved it to 'temp' if po_number wasn't available in body yet)
    // Move file if it's not already in the correct place
    // (Multer might have saved it to 'temp' if po_number wasn't available in body yet)
    if (path.resolve(req.file.path) !== path.resolve(targetPath)) {
      console.log(`📂 Moving file from ${req.file.path} to ${targetPath}`);
      try {
        fs.copyFileSync(req.file.path, targetPath);
        fs.unlinkSync(req.file.path);
        console.log("✅ File moved successfully");
      } catch (moveError: any) {
        console.error("❌ Failed to move file:", moveError);
        // If move fails, we must keep the old path to avoid broken link, 
        // OR return partial success. For now, let's assume if move fails, we use the original path?
        // But the original path is 'temp'. The link generated below uses 'safePoNumber'.
        // This mismatch is the 404 cause.
        // We will log it and THROW to ensure we don't save a broken record.
        throw new Error(`File move failed: ${moveError.message}`);
      }
    }

    const filePath = `uploads/purchase_orders/${safePoNumber}/${req.file.filename}`;

    // Save to PurchaseAttachment table
    const attachmentRepo = AppDataSource.getRepository(PurchaseAttachment);
    const attachment = attachmentRepo.create({
      poId: poId || 0, // Will be 0 for new orders, updated after save
      fileName: req.file.originalname,
      fileSize: String(req.file.size),
      uploadedByUserId: uploadedByUserId,
      filePath: filePath,
    });

    await attachmentRepo.save(attachment);
    console.log("✅ File saved to PurchaseAttachment table. ID:", attachment.id);

    return res.json({
      ok: true,
      message: "File uploaded successfully",
      filePath,
      attachment: {
        id: attachment.id,
        fileName: attachment.fileName,
        filePath: attachment.filePath,
        fileSize: attachment.fileSize,
        poId: attachment.poId,
      },
    });

  } catch (error) {
    console.error("❌ Purchase Order Upload error:", error);
    return res.status(500).json({ ok: false, message: "File upload failed: " + (error instanceof Error ? error.message : "Unknown error") });
  }
});

// Download attachment with legacy fallback lookup
router.get("/download/:id", async (req: any, res: any) => {
  try {
    const id = Number(req.params.id);
    const attachmentRepo = AppDataSource.getRepository(PurchaseAttachment);
    const attachment = await attachmentRepo.findOne({ where: { id } });

    if (!attachment) {
      return res.status(404).json({ ok: false, message: "Attachment not found" });
    }

    const filePath = String(attachment.filePath || "").trim();
    if (/^https?:\/\//i.test(filePath)) {
      return res.redirect(filePath);
    }

    const direct = resolveUploadOnDisk(filePath.startsWith("/") ? filePath : `/${filePath}`);
    if (direct) return res.sendFile(direct);

    const filename = path.basename(filePath.replace(/\\/g, "/"));
    for (const root of getUploadReadRoots()) {
      const legacy = findFileByName(path.join(root, "purchase_orders"), filename);
      if (legacy) return res.sendFile(legacy);
    }

    return res.status(404).json({ ok: false, message: "File not found on server" });
  } catch (error) {
    console.error("❌ Error downloading attachment:", error);
    return res.status(500).json({ ok: false, message: "Failed to download attachment" });
  }
});

// Get all attachments for a purchase order
router.get("/:poId", async (req: any, res: any) => {
  try {
    const poId = Number(req.params.poId);
    const attachmentRepo = AppDataSource.getRepository(PurchaseAttachment);
    const attachments = await attachmentRepo.find({
      where: { poId: poId },
      order: { createdAt: "DESC" },
    });

    return res.json({
      ok: true,
      attachments: attachments.map(att => ({
        id: att.id,
        fileName: att.fileName,
        filePath: att.filePath,
        fileSize: att.fileSize,
        createdAt: att.createdAt,
      })),
    });
  } catch (error) {
    console.error("❌ Error fetching attachments:", error);
    return res.status(500).json({ ok: false, message: "Failed to fetch attachments" });
  }
});

// Update attachment PO ID (for files uploaded before PO was saved)
router.put("/:id", async (req: any, res: any) => {
  try {
    const id = Number(req.params.id);
    const { po_id } = req.body;
    const attachmentRepo = AppDataSource.getRepository(PurchaseAttachment);
    const attachment = await attachmentRepo.findOne({ where: { id } });

    if (!attachment) {
      return res.status(404).json({ ok: false, message: "Attachment not found" });
    }

    attachment.poId = Number(po_id);
    await attachmentRepo.save(attachment);

    return res.json({ ok: true, message: "Attachment updated successfully", attachment });
  } catch (error) {
    console.error("❌ Error updating attachment:", error);
    return res.status(500).json({ ok: false, message: "Failed to update attachment" });
  }
});

// Delete an attachment
router.delete("/:id", async (req: any, res: any) => {
  try {
    const id = Number(req.params.id);
    const attachmentRepo = AppDataSource.getRepository(PurchaseAttachment);
    const attachment = await attachmentRepo.findOne({ where: { id } });

    if (!attachment) {
      return res.status(404).json({ ok: false, message: "Attachment not found" });
    }

    // Delete file from filesystem (attachment.filePath is e.g. uploads/purchase_orders/...)
    const fullPath = path.join(__dirname, "..", "..", attachment.filePath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }

    // Delete from database
    await attachmentRepo.remove(attachment);

    return res.json({ ok: true, message: "Attachment deleted successfully" });
  } catch (error) {
    console.error("❌ Error deleting attachment:", error);
    return res.status(500).json({ ok: false, message: "Failed to delete attachment" });
  }
});

export default router;

