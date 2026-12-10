import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { qualityController } from "../controllers/qualityController";
import { AppDataSource } from "../config/data-source";
import { QualityInspection } from "../entity/QualityInspection";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

const parseAttachments = (value: any): string[] => {
	if (Array.isArray(value)) return value.filter(Boolean);
	if (typeof value !== "string") return [];
	const raw = value.trim();
	if (!raw) return [];
	try {
		const parsed = JSON.parse(raw);
		if (Array.isArray(parsed)) return parsed.filter(Boolean);
	} catch (_) {
		// ignore parse errors
	}
	return raw.split(",").map((entry) => entry.trim()).filter(Boolean);
};

const inspectionStorage = multer.diskStorage({
	destination: async (req, _file, cb) => {
		try {
			const inspectionId = Number(req.params.id || 0);
			const repo = AppDataSource.getRepository(QualityInspection);
			const inspection = await repo.findOne({ where: { id: inspectionId } });
			const folder = inspection?.inspectionNumber || `inspection-${inspectionId || "temp"}`;
			const dir = path.join(getUploadsRoot(), "quality", "inspections", folder, "attachments");
			if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
			cb(null, dir);
		} catch (err) {
			console.error("Quality attachment destination error:", err);
			const dir = path.join(getUploadsRoot(), "quality", "inspections", "temp", "attachments");
			if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
			cb(null, dir);
		}
	},
	filename: (_req, file, cb) => {
		const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
		const cleanName = file.originalname.replace(/\s+/g, "_");
		cb(null, `${uniqueSuffix}-${cleanName}`);
	},
});

const inspectionUpload = multer({ storage: inspectionStorage });

const inspectionTempStorage = multer.diskStorage({
	destination: async (_req, _file, cb) => {
		try {
			const dir = path.join(getUploadsRoot(), "quality", "inspections", "temp", "attachments");
			if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
			cb(null, dir);
		} catch (err) {
			console.error("Quality temp attachment destination error:", err);
			const dir = path.join(getUploadsRoot(), "quality", "inspections", "temp", "attachments");
			if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
			cb(null, dir);
		}
	},
	filename: (_req, file, cb) => {
		const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
		const cleanName = file.originalname.replace(/\s+/g, "_");
		cb(null, `${uniqueSuffix}-${cleanName}`);
	},
});

const inspectionTempUpload = multer({ storage: inspectionTempStorage });

router.get("/inspection/next-number", qualityController.getNextInspectionNumber);
router.post("/inspection/create", qualityController.createInspection);
router.get("/inspection/all", qualityController.getAllInspections);
router.get("/inspection/summary", qualityController.getInspectionSummary);
router.get("/inspection/:id", qualityController.getInspectionById);
router.put("/inspection/:id", qualityController.updateInspection);
router.delete("/inspection/:id", qualityController.deleteInspection);
router.get("/inspection/by-purchase-order/:poId", qualityController.getInspectionsByPurchaseOrder);
router.get("/inspection/by-job/:jobId", qualityController.getInspectionsByJob);
router.get("/inspection/by-sales-order/:soId", qualityController.getInspectionsBySalesOrder);
router.get("/inspection/by-item/:itemId", qualityController.getInspectionsByItem);
router.post("/inspection/:id/approve", qualityController.approveInspection);
router.post("/inspection/:id/reject", qualityController.rejectInspection);

router.post("/inspection/:id/upload", inspectionUpload.single("file"), async (req, res) => {
	try {
		const inspectionId = Number(req.params.id || 0);
		if (!inspectionId) return res.status(400).json({ ok: false, message: "Invalid inspection id" });
		if (!req.file) return res.status(400).json({ ok: false, message: "No file uploaded" });

		const repo = AppDataSource.getRepository(QualityInspection);
		const inspection = await repo.findOne({ where: { id: inspectionId } });
		if (!inspection) return res.status(404).json({ ok: false, message: "Inspection not found" });

		const folder = inspection.inspectionNumber || `inspection-${inspectionId}`;
		const filePath = `/uploads/quality/inspections/${folder}/attachments/${req.file.filename}`;
		const existing = parseAttachments(inspection.attachments);
		const updated = [...existing, filePath];
		inspection.attachments = JSON.stringify(updated);
		await repo.save(inspection);

		return res.json({ ok: true, filePath, attachments: updated });
	} catch (err: any) {
		console.error("Quality attachment upload error:", err);
		return res.status(500).json({ ok: false, message: err.message || "Upload failed" });
	}
});

router.post("/inspection/upload-temp", inspectionTempUpload.single("file"), async (req, res) => {
	try {
		if (!req.file) return res.status(400).json({ ok: false, message: "No file uploaded" });
		const filePath = `/uploads/quality/inspections/temp/attachments/${req.file.filename}`;
		return res.json({ ok: true, filePath });
	} catch (err: any) {
		console.error("Quality temp attachment upload error:", err);
		return res.status(500).json({ ok: false, message: err.message || "Upload failed" });
	}
});

export default router;

