import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { requireAuth } from "../middlewares/requireAuth";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

// Configure file storage for items and inventory
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(getUploadsRoot(), "items and inventory");
    
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    // Sanitize filename and add unique suffix
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const cleanName = file.originalname.replace(/\s+/g, "_");
    cb(null, `${uniqueSuffix}-${cleanName}`);
  },
});

// File filter to only allow PNG and JPG images
const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedMimes = ["image/png", "image/jpeg", "image/jpg"];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only PNG and JPG images are allowed"));
  }
};

const upload = multer({ 
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

// Upload endpoint
router.post("/", requireAuth, upload.single("image"), (req: any, res: any) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, message: "No file uploaded" });
    }

    // Return the relative path for storing in database
    const filePath = `/uploads/items and inventory/${req.file.filename}`;
    
    res.json({ 
      ok: true, 
      filePath,
      fileName: req.file.originalname,
    });
  } catch (err: any) {
    console.error("Item image upload error:", err);
    res.status(500).json({ ok: false, message: err.message || "File upload failed" });
  }
});

export default router;

