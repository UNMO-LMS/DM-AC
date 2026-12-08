import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { routingController } from "../controllers/routingController";
import { requireAuth } from "../middlewares/requireAuth";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

// Configure file storage for routing operation images
const routingImageStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(getUploadsRoot(), "routing-images");
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const cleanName = file.originalname.replace(/\s+/g, "_");
    cb(null, `${uniqueSuffix}-${cleanName}`);
  },
});

const routingImageUpload = multer({
  storage: routingImageStorage,
  fileFilter: (req, file, cb) => {
    const allowedMimes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only PNG, JPG, and WEBP images are allowed"));
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

// All routes require authentication
router.use(requireAuth);

// Routing operations
router.get("/item/:itemId", routingController.getByItem);
router.post("/", routingController.create);
router.put("/reorder", routingController.reorder);
router.put("/:id", routingController.update);
router.delete("/:id", routingController.delete);

// Operation templates (single-step presets)
router.get("/templates", routingController.getTemplates);
router.post("/templates", routingController.createTemplate);

// Full routing sequence templates (multi-step)
router.get("/sequence-templates", routingController.listSequenceTemplates);
router.get("/sequence-templates/:id", routingController.getSequenceTemplate);
router.post("/sequence-templates", routingController.createSequenceTemplate);
router.post("/sequence-templates/from-item/:itemId", routingController.saveSequenceTemplateFromItem);
router.post("/sequence-templates/:templateId/apply/:itemId", routingController.applySequenceTemplate);
router.delete("/sequence-templates/:id", routingController.deleteSequenceTemplate);

// Upload image for routing operation
router.post("/:id/image", requireAuth, routingImageUpload.single("image"), routingController.uploadImage);

export default router;

