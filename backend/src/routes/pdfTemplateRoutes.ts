import { Router } from "express";
import { pdfTemplateController } from "../controllers/pdfTemplateController";

const router = Router();

router.get("/", pdfTemplateController.getAll);
router.get("/:type", pdfTemplateController.getOne);
router.put("/:type", pdfTemplateController.update);
router.post("/:type/reset", pdfTemplateController.reset);
router.post("/:type/preview-html", pdfTemplateController.previewSampleHtml);
router.get("/:type/preview-pdf", pdfTemplateController.previewSamplePdf);
router.post("/:type/preview-pdf", pdfTemplateController.previewSamplePdf);

export default router;
