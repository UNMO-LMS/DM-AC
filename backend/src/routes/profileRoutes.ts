import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import multer from "multer";
import fs from "fs";
import path from "path";
import {
  getProfile,
  updateProfile,
  changePassword,
  getPendingProfileChangeRequests,
  approveProfileChangeRequest,
  rejectProfileChangeRequest,
  getProfileHistory,
} from "../controllers/profileController";
import { getUploadsRoot } from "../utils/uploadsPath";

// ✅ Define and ensure uploads directory exists
const uploadDir = path.join(getUploadsRoot(), "profiles");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// ✅ Configure multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});

const upload = multer({ storage });

const router = Router();

// ✅ Routes
router.get("/", requireAuth, getProfile);
router.get("/get", requireAuth, getProfile);
router.put("/", requireAuth, updateProfile);
router.post("/update", requireAuth, upload.single("profileImage"), updateProfile);
router.post("/change-password", requireAuth, changePassword);

// Profile Edit Approval & History Routes
router.get("/change-requests/pending", requireAuth, getPendingProfileChangeRequests);
router.post("/change-requests/:id/approve", requireAuth, approveProfileChangeRequest);
router.post("/change-requests/:id/reject", requireAuth, rejectProfileChangeRequest);
router.get("/history", requireAuth, getProfileHistory);
router.get("/history/:userId", requireAuth, getProfileHistory);

export default router;
