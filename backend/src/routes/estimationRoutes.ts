import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import os from "os";
import { getEstimationMaxUploadMb } from "../config/estimationConfig";
import {
  chatSession,
  confirmSession,
  costSession,
  createSession,
  getSession,
  patchSession,
  putBomRouting,
  scanSession,
} from "../controllers/estimationController";

const router = Router();

const maxMb = getEstimationMaxUploadMb();
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dir = path.join(os.tmpdir(), "mrp-estimation-uploads");
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req, file, cb) => {
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      const clean = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
      cb(null, `${unique}-${clean}`);
    },
  }),
  limits: { fileSize: maxMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype === "application/pdf" ||
      path.extname(file.originalname).toLowerCase() === ".pdf";
    if (!ok) {
      cb(new Error("Only PDF drawings are allowed"));
      return;
    }
    cb(null, true);
  },
});

router.post(
  "/sessions",
  (req, res, next) => {
    upload.single("drawing")(req, res, (err) => {
      if (err) {
        const msg = err.message || "Upload failed";
        const status = /file too large|File too large/i.test(msg) ? 413 : 400;
        return res.status(status).json({
          ok: false,
          message: status === 413 ? `PDF exceeds maximum size of ${maxMb} MB` : msg,
        });
      }
      next();
    });
  },
  createSession
);

router.get("/sessions/:id", getSession);
router.patch("/sessions/:id", patchSession);
router.post("/sessions/:id/scan", scanSession);
router.post("/sessions/:id/confirm", confirmSession);
router.put("/sessions/:id/bom-routing", putBomRouting);
router.post("/sessions/:id/cost", costSession);
router.post("/sessions/:id/chat", chatSession);

export default router;
