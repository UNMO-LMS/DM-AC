import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { machineController } from "../controllers/machineController";
import { requireAuth } from "../middlewares/requireAuth";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const uploadPath = path.join(getUploadsRoot(), "machines");
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const cleanName = file.originalname.replace(/\s+/g, "_");
    cb(null, `${uniqueSuffix}-${cleanName}`);
  },
});

const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedMimes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only PNG, JPG, and WebP images are allowed"));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

// Machine CRUD operations
// IMPORTANT: /all and /list-for-signup must come before /:id to avoid route conflicts
router.get("/list-for-signup", machineController.listForSignup);
router.get("/all", requireAuth, machineController.listAll);
router.get("/:id/cost-variables", requireAuth, machineController.getCostVariables);
router.get("/:id/assigned-users", requireAuth, machineController.getAssignedUsers);
router.put("/:id/assigned-users", requireAuth, machineController.setAssignedUsers);
router.post("/:id/cost-variables", requireAuth, machineController.addCostVariable);
router.put("/:id/cost-variables/:varId", requireAuth, machineController.updateCostVariable);
router.delete("/:id/cost-variables/:varId", requireAuth, machineController.deleteCostVariable);
router.get("/:id", requireAuth, machineController.getById);
router.post("/create", requireAuth, machineController.create);
router.put("/:id", requireAuth, machineController.update);
router.delete("/:id", requireAuth, machineController.delete);
router.post("/:id/images", requireAuth, upload.single("image"), machineController.addImage);
router.delete("/:id/images", requireAuth, machineController.removeImage);

// Machine shifts
router.get("/:id/shifts", machineController.getShifts);
router.post("/:id/shifts", requireAuth, machineController.createShift);
router.put("/:id/shifts/:shiftId", requireAuth, machineController.updateShift);
router.delete("/:id/shifts/:shiftId", requireAuth, machineController.deleteShift);

// Machine maintenance
router.get("/:id/maintenance", machineController.getMaintenance);
router.post("/:id/maintenance", requireAuth, machineController.createMaintenance);
router.put("/:id/maintenance/:maintenanceId", requireAuth, machineController.updateMaintenance);
router.delete("/:id/maintenance/:maintenanceId", requireAuth, machineController.deleteMaintenance);

// Shop-floor machine break (Machine Down + Halt) — machine-level resolve
router.post("/:id/resolve-breakdown", requireAuth, machineController.resolveBreakdown);

export default router;

