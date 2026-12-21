import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { AppDataSource } from "../config/data-source";
import { SalesOrder } from "../entity/SalesOrder";
import { addSalesOrderComment, deleteSalesOrderComment, getSalesOrderComments, markSalesOrderCommentsAsRead } from "../controllers/salesOrderCommentController";
import { getUploadsRoot } from "../utils/uploadsPath";
// import { requireAuth } from "../middlewares/requireAuth"; 

const router = express.Router();

const storage = multer.diskStorage({
	destination: async (req: any, _file, cb) => {
		try {
			let orderNumber = (req.body?.order_number as string) || "";
			const orderId = Number(req.body?.sales_order_id || 0);
			if (!orderNumber && orderId) {
				const repo = AppDataSource.getRepository(SalesOrder);
				const order = await repo.findOne({ where: { id: orderId } });
				orderNumber = order?.sales_order_number || "";
			}
			if (!orderNumber) orderNumber = "temp";
			req.__resolvedOrderNumber = orderNumber;
			const dir = path.join(getUploadsRoot(), "sales_orders", orderNumber, "notes");
			if (!fs.existsSync(dir)) {
				fs.mkdirSync(dir, { recursive: true });
			}
			cb(null, dir);
		} catch (err) {
			console.error("❌ Notes upload destination error:", err);
			const dir = path.join(getUploadsRoot(), "sales_orders", "temp", "notes");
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

router.post("/add", addSalesOrderComment);
router.post("/upload", upload.single("file"), async (req, res) => {
	try {
		if (!req.file) {
			return res.status(400).json({ ok: false, message: "No file uploaded" });
		}
		const orderNumber = (req as any).__resolvedOrderNumber || (req.body?.order_number as string) || "temp";
		const filePath = `uploads/sales_orders/${orderNumber}/notes/${req.file.filename}`;
		return res.json({ ok: true, filePath });
	} catch (error) {
		console.error("❌ Sales order note upload error:", error);
		return res.status(500).json({ ok: false, message: "File upload failed" });
	}
});
router.get("/:sales_order_id", getSalesOrderComments);
router.delete("/:comment_id", deleteSalesOrderComment);
router.post("/mark-read-bulk", markSalesOrderCommentsAsRead);
export default router;
