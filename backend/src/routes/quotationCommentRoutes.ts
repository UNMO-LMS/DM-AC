import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { AppDataSource } from "../config/data-source";
import { Quotation } from "../entity/Quotation";
import {
  addQuotationComment,
  deleteQuotationComment,
  getQuotationComments,
  markCommentAsRead,
  markMultipleCommentsAsRead,
  updateQuotationComment,
} from "../controllers/quotationCommentController";
import { requireAuth } from "../middlewares/requireAuth";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = express.Router();

const storage = multer.diskStorage({
	destination: async (req: any, _file, cb) => {
		try {
			let quotationNumber = (req.body?.quotation_number as string) || "";
			const quotationId = Number(req.body?.quotation_id || 0);
			if (!quotationNumber && quotationId) {
				const repo = AppDataSource.getRepository(Quotation);
				const quotation = await repo.findOne({ where: { id: quotationId } });
				quotationNumber = quotation?.quotation_number || "";
			}
			if (!quotationNumber) quotationNumber = "temp";
			req.__resolvedQuotationNumber = quotationNumber;
			const dir = path.join(getUploadsRoot(), "quotations", quotationNumber, "notes");
			if (!fs.existsSync(dir)) {
				fs.mkdirSync(dir, { recursive: true });
			}
			cb(null, dir);
		} catch (err) {
			console.error("❌ Quotation notes upload destination error:", err);
			const dir = path.join(getUploadsRoot(), "quotations", "temp", "notes");
			if (!fs.existsSync(dir)) {
				fs.mkdirSync(dir, { recursive: true });
			}
			cb(null, dir);
		}
	},
	filename: (_req, file, cb) => {
		const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
		const cleanName = file.originalname.replace(/\s+/g, "_");
		cb(null, `${uniqueSuffix}-${cleanName}`);
	},
});

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const upload = multer({
	storage,
	limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

router.post("/add", requireAuth, addQuotationComment);
router.post("/upload", upload.single("file"), async (req, res) => {
	try {
		if (!req.file) {
			return res.status(400).json({ ok: false, message: "No file uploaded" });
		}
		const quotationNumber = (req as any).__resolvedQuotationNumber || (req.body?.quotation_number as string) || "temp";
		const filePath = `uploads/quotations/${quotationNumber}/notes/${req.file.filename}`;
		return res.json({ ok: true, filePath });
	} catch (error) {
		console.error("❌ Quotation note upload error:", error);
		return res.status(500).json({ ok: false, message: "File upload failed" });
	}
});
router.get("/:quotation_id", requireAuth, getQuotationComments);
router.patch("/:comment_id", requireAuth, updateQuotationComment);
router.delete("/:comment_id", requireAuth, deleteQuotationComment);
router.post("/:comment_id/mark-read", requireAuth, markCommentAsRead);
router.post("/mark-read-bulk", requireAuth, markMultipleCommentsAsRead);

export default router;
