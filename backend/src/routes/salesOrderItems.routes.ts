import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { salesOrderItemTimelineController } from "../controllers/salesOrderItemTimeline.controller";
import { salesOrderItemAttachmentController } from "../controllers/salesOrderItemAttachment.controller";
import { salesOrderItemJobController } from "../controllers/salesOrderItemJob.controller";
import { getUploadsRoot } from "../utils/uploadsPath";

import { fromParam, guardTagAction  } from "../services/workflow/tagActionGuard";

const router = Router({ mergeParams: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const { orderId, itemId } = req.params;
    const baseDir = path.join(getUploadsRoot(), "sales-orders", `order-${orderId}`, `item-${itemId}`);
    fs.mkdirSync(baseDir, { recursive: true });
    cb(null, baseDir);
  },
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/\s+/g, "_");
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({ storage });

// /api/sales-orders/:orderId/items/:itemId/timeline
router.get("/:itemId/timeline", salesOrderItemTimelineController.get);
router.post("/:itemId/timeline", guardTagAction("sales_order", "sales_order_items", fromParam("orderId")), salesOrderItemTimelineController.upsert);

// attachments
router.get("/:itemId/attachments", salesOrderItemAttachmentController.list);
router.get("/:itemId/attachments/:attachmentId/raw", salesOrderItemAttachmentController.raw);
router.post("/:itemId/attachments", guardTagAction("sales_order", "sales_order_items", fromParam("orderId")), upload.single("file"), salesOrderItemAttachmentController.upload);
router.delete("/:itemId/attachments/:attachmentId", guardTagAction("sales_order", "sales_order_items", fromParam("orderId")), salesOrderItemAttachmentController.remove);

router.post("/:itemId/materialize-manual-item", guardTagAction("sales_order", "sales_order_jobs", fromParam("orderId")), salesOrderItemJobController.materializeManualItem);

// jobs
router.get("/jobs", salesOrderItemJobController.listForOrder);
router.get("/:itemId/jobs", salesOrderItemJobController.list);
router.post("/:itemId/jobs", guardTagAction("sales_order", "sales_order_jobs", fromParam("orderId")), salesOrderItemJobController.create);
router.post("/:itemId/jobs/:jobId/fully-subcontract", guardTagAction("sales_order", "sales_order_jobs", fromParam("orderId")), salesOrderItemJobController.fullySubcontract);
router.patch("/:itemId/jobs/:jobId", guardTagAction("sales_order", "sales_order_jobs", fromParam("orderId")), salesOrderItemJobController.patch);
router.delete("/:itemId/jobs/:jobId", guardTagAction("sales_order", "sales_order_jobs", fromParam("orderId")), salesOrderItemJobController.remove);

export default router;

