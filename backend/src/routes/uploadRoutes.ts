import express, { Request, Response } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { AppDataSource } from "../config/data-source";
import { Quotation } from "../entity/Quotation";
import { Item } from "../entity/Item";
import { Customer } from "../entity/Customer";
import { Vendor } from "../entity/Vendor";
import { getUploadsRoot } from "../utils/uploadsPath";
import { addCadModel, CAD_ALLOWED_EXTENSIONS } from "../services/cadModelService";

const router = express.Router();

function isStepUploadName(name: string): boolean {
  const ext = path.extname(name || "").toLowerCase();
  return CAD_ALLOWED_EXTENSIONS.has(ext);
}

/** Move a multer file into items-cad/ so addCadModel paths stay consistent. */
function relocateToCadFolder(file: Express.Multer.File): Express.Multer.File {
  const cadDir = path.join(getUploadsRoot(), "items-cad");
  if (!fs.existsSync(cadDir)) fs.mkdirSync(cadDir, { recursive: true });
  const dest = path.join(cadDir, file.filename);
  if (path.resolve(file.path) !== path.resolve(dest)) {
    fs.renameSync(file.path, dest);
    file.path = dest;
    file.destination = cadDir;
  }
  return file;
}

// ✅ Set up file storage
function isItemEntityUpload(req: { body?: Record<string, unknown> }): boolean {
  const body = req.body || {};
  const entityType = String(body.entityType ?? body.entity_type ?? "").toLowerCase();
  if (entityType === "item") return true;
  const itemId = body.item_id ?? body.itemId;
  return itemId != null && String(itemId).trim() !== "";
}

function isImageUploadFile(file: Express.Multer.File): boolean {
  const m = String(file.mimetype || "").toLowerCase();
  if (m.startsWith("image/")) return true;
  const ext = path.extname(file.originalname || "").toLowerCase();
  return [".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".heic", ".heif"].includes(ext);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Check if it's an item attachment (fields must be sent before `file` in multipart)
    if (isItemEntityUpload(req)) {
      const itemUploadPath = path.join(getUploadsRoot(), "items and inventory");
      if (!fs.existsSync(itemUploadPath)) {
        fs.mkdirSync(itemUploadPath, { recursive: true });
      }
      return cb(null, itemUploadPath);
    }
    
    if (req.body.entityType === 'customer') {
      const customerUploadPath = path.join(getUploadsRoot(), "customers");
      if (!fs.existsSync(customerUploadPath)) {
        fs.mkdirSync(customerUploadPath, { recursive: true });
      }
      return cb(null, customerUploadPath);
    }

    if (req.body.entityType === 'vendor') {
      const vendorUploadPath = path.join(getUploadsRoot(), "vendors");
      if (!fs.existsSync(vendorUploadPath)) {
        fs.mkdirSync(vendorUploadPath, { recursive: true });
      }
      return cb(null, vendorUploadPath);
    }

    if (String(req.body.entityType || "").toLowerCase() === "sales_order") {
      const soUploadPath = path.join(getUploadsRoot(), "sales_orders");
      if (!fs.existsSync(soUploadPath)) {
        fs.mkdirSync(soUploadPath, { recursive: true });
      }
      return cb(null, soUploadPath);
    }

    if (req.body.quotation_id) {
      const quotationUploadPath = path.join(getUploadsRoot(), "quotations", `${req.body.quotation_id}`);
      if (!fs.existsSync(quotationUploadPath)) {
        fs.mkdirSync(quotationUploadPath, { recursive: true });
      }
      return cb(null, quotationUploadPath);
    }

    const miscUploadPath = path.join(getUploadsRoot(), "misc");
    if (!fs.existsSync(miscUploadPath)) {
      fs.mkdirSync(miscUploadPath, { recursive: true });
    }
    cb(null, miscUploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    // Sanitize filename: replace non-alphanumeric chars (except dots/dashes) with underscores
    const cleanName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    cb(null, uniqueSuffix + "-" + cleanName);
  },
});

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

const parseAttachments = (value: any): string[] => {
  if (!value) return [];
  let list: any[] = [];
  if (Array.isArray(value)) list = value;
  else if (typeof value === "string") {
    const raw = value.trim();
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
      else list = [raw];
    } catch (_) {
      list = raw.split(",").map((entry) => entry.trim()).filter(Boolean);
    }
  }

  const result: string[] = [];
  for (const item of list) {
    if (!item) continue;
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed) result.push(trimmed);
    } else if (typeof item === "object") {
      const path = (item.path || item.filePath || item.url || item.fileName || item.name || "").toString().trim();
      if (path) result.push(path);
    }
  }
  return result;
};

const dedupeAttachmentPaths = (paths: any[]): string[] => {
  const parsed = parseAttachments(paths);
  const seenKeys = new Set<string>();
  const seenBasenames = new Set<string>();
  const out: string[] = [];

  for (const raw of parsed) {
    if (!raw || typeof raw !== "string") continue;
    let p = raw.trim().replace(/\\/g, "/");
    if (!p) continue;

    if (!p.startsWith("http") && !p.startsWith("/")) {
      p = "/" + p;
    }

    const key = p.toLowerCase();
    const basename = p.split("/").pop()?.toLowerCase() || key;

    if (seenKeys.has(key) || (basename && seenBasenames.has(basename))) continue;

    seenKeys.add(key);
    if (basename) seenBasenames.add(basename);
    out.push(p);
  }
  return out;
};


router.post("/", upload.single("file"), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    let filePath = `/uploads/${req.file.filename}`;
    // If it was saved to items and inventory, update the path
    if (isItemEntityUpload(req)) {
      filePath = `/uploads/items and inventory/${req.file.filename}`;
    } else if (req.body.entityType === 'customer') {
      filePath = `/uploads/customers/${req.file.filename}`;
    } else if (req.body.entityType === 'vendor') {
      filePath = `/uploads/vendors/${req.file.filename}`;
    } else if (String(req.body.entityType || "").toLowerCase() === "sales_order") {
      filePath = `/uploads/sales_orders/${req.file.filename}`;
    } else if (req.body.quotation_id) {
      filePath = `/uploads/quotations/${req.body.quotation_id}/${req.file.filename}`;
    } else {
      filePath = `/uploads/misc/${req.file.filename}`;
    }
    
    const quotationId = req.body.quotation_id; // will be sent from frontend
    const itemId = req.body.item_id ?? req.body.itemId;
    const customerId = req.body.customer_id;
    const vendorId = req.body.vendor_id;

    if (quotationId) {
      const quotationRepo = AppDataSource.getRepository(Quotation);
      const quotation = await quotationRepo.findOneBy({ id: Number(quotationId) });

      if (quotation) {
        // If already has attachments, append new one with comma separation
        quotation.attachments = quotation.attachments
          ? `${quotation.attachments},${filePath}`
          : filePath;

        await quotationRepo.save(quotation);
        console.log(`📎 File attached to quotation ID: ${quotationId}`);
      } else {
        console.warn(`⚠️ Quotation ID ${quotationId} not found`);
      }
    }

    if (itemId) {
      // STEP/STP → CAD models table, never items.attachments
      if (isStepUploadName(req.file.originalname)) {
        const itemRepo = AppDataSource.getRepository(Item);
        const item = await itemRepo.findOneBy({ id: Number(itemId) });
        if (!item) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            /* ignore */
          }
          return res.status(404).json({ message: "Item not found" });
        }
        const cadFile = relocateToCadFolder(req.file);
        const userId = (req as any).user?.id ? Number((req as any).user.id) : undefined;
        const model = await addCadModel(Number(itemId), cadFile, userId);
        return res.json({
          filePath: model.stepPath,
          routed: "cad",
          cadModel: model,
          message: "STEP file saved to 3D Models",
        });
      }

      const itemRepo = AppDataSource.getRepository(Item);
      const numericId = Number(itemId);
      const item = Number.isFinite(numericId) ? await itemRepo.findOneBy({ id: numericId }) : null;
      if (item) {
        const existing = parseAttachments(item.attachments);
        const updated = dedupeAttachmentPaths([...existing, filePath]);
        item.attachments = updated;
        if (isImageUploadFile(req.file)) {
          item.itemImage = filePath;
        }
        await itemRepo.save(item);
        if (item.isGroup && isImageUploadFile(req.file)) {
          const children = await itemRepo.find({ where: { parentItemId: item.id } });
          if (children.length) {
            for (const child of children) {
              child.itemImage = filePath;
            }
            await itemRepo.save(children);
          }
        }
        return res.json({
          filePath,
          attachments: updated,
          itemImage: item.itemImage ?? null,
        });
      }
      console.warn(`⚠️ Item ID ${itemId} not found`);
    }

    // STEP without item_id: do not leave in misc as a "document"
    if (isStepUploadName(req.file.originalname) && (req.body.entityType === "item" || req.body.entityType === "Item")) {
      try {
        fs.unlinkSync(req.file.path);
      } catch {
        /* ignore */
      }
      return res.status(400).json({
        message: "Save the item first, then upload the STEP file — it will go to 3D Models automatically.",
      });
    }

    if (customerId) {
      const customerRepo = AppDataSource.getRepository(Customer);
      const customer = await customerRepo.findOneBy({ id: Number(customerId) });
      if (customer) {
        const existing = parseAttachments(customer.attachments);
        const updated = [...existing, filePath];
        customer.attachments = updated.join(",");
        await customerRepo.save(customer);
        return res.json({ filePath, attachments: updated });
      }
      console.warn(`⚠️ Customer ID ${customerId} not found`);
    }

    if (vendorId) {
      const vendorRepo = AppDataSource.getRepository(Vendor);
      const vendor = await vendorRepo.findOneBy({ id: Number(vendorId) });
      if (vendor) {
        const existing = parseAttachments(vendor.attachments);
        const updated = [...existing, filePath];
        vendor.attachments = updated.join(",");
        await vendorRepo.save(vendor);
        return res.json({ filePath, attachments: updated });
      }
      console.warn(`⚠️ Vendor ID ${vendorId} not found`);
    }

    res.json({ filePath });
  } catch (err) {
    console.error("❌ Upload error:", err);
    res.status(500).json({ message: "File upload failed" });
  }
});

export default router;
