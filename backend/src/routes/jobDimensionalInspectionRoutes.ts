import { Router } from "express";
import multer from "multer";
import os from "os";
import path from "path";
import { dimensionalInspectionController } from "../controllers/dimensionalInspectionController";
import { requireRole } from "../middlewares/requireRole";

const router = Router({ mergeParams: true });

const drawingUploadDir = path.join(os.tmpdir(), "mrp-ballooning-uploads");
const drawingUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      try {
        const fs = require("fs");
        fs.mkdirSync(drawingUploadDir, { recursive: true });
      } catch {
        /* ignore */
      }
      cb(null, drawingUploadDir);
    },
    filename: (_req, file, cb) => {
      const safe = (file.originalname || "drawing.pdf").replace(/[^\w.\-]+/g, "-");
      cb(null, `${Date.now()}-${safe}`);
    },
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype === "application/pdf" || /\.pdf$/i.test(file.originalname || "");
    cb(null, ok);
  },
});

/** Dimensional Inspection (Job Details): director and admin only — view, edit, extract, finalize. */
const directorAdmin = requireRole(["director", "admin"]);

router.post(
  "/upload-drawing",
  directorAdmin,
  drawingUpload.single("file"),
  dimensionalInspectionController.uploadJobDrawing
);
router.get("/", directorAdmin, dimensionalInspectionController.getSummary);
router.get("/versions/:versionId", directorAdmin, dimensionalInspectionController.getVersion);

router.post("/versions", directorAdmin, dimensionalInspectionController.createVersion);
router.patch("/versions/:versionId", directorAdmin, dimensionalInspectionController.patchVersion);
router.put("/versions/:versionId/rows", directorAdmin, dimensionalInspectionController.putRows);
router.post("/versions/:versionId/rows", directorAdmin, dimensionalInspectionController.postRow);
router.delete("/versions/:versionId/rows/:rowId", directorAdmin, dimensionalInspectionController.deleteRow);
router.post("/versions/:versionId/finalize", directorAdmin, dimensionalInspectionController.finalize);

router.post("/versions/:versionId/extract", directorAdmin, dimensionalInspectionController.startExtract);
router.get("/versions/:versionId/extraction-runs", directorAdmin, dimensionalInspectionController.listExtractionRuns);
router.get("/versions/:versionId/extraction-runs/:runId", directorAdmin, dimensionalInspectionController.getExtractionRun);
router.get("/versions/:versionId/raster/meta", directorAdmin, dimensionalInspectionController.getRasterMeta);
router.get("/versions/:versionId/raster", directorAdmin, dimensionalInspectionController.getRaster);
router.get("/versions/:versionId/drawing", directorAdmin, dimensionalInspectionController.getVersionDrawing);
router.get(
  "/versions/:versionId/ballooned-drawing",
  directorAdmin,
  dimensionalInspectionController.getBalloonedDrawingPdf
);
router.post(
  "/versions/:versionId/regions/extract",
  directorAdmin,
  dimensionalInspectionController.extractRegion
);
router.post(
  "/versions/:versionId/regions/reextract",
  directorAdmin,
  dimensionalInspectionController.reextractMarkedRows
);
router.post(
  "/versions/:versionId/regions/apply",
  directorAdmin,
  dimensionalInspectionController.applyLinks
);
router.get(
  "/versions/:versionId/change-history",
  directorAdmin,
  dimensionalInspectionController.listChangeHistory
);
router.get("/versions/:versionId/pdf", directorAdmin, dimensionalInspectionController.getVersionPdf);
router.post(
  "/versions/:versionId/pdf/attach-to-job",
  directorAdmin,
  dimensionalInspectionController.attachVersionPdfToJob
);

export default router;
