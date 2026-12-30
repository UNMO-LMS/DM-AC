import { Router } from "express";
import multer from "multer";
import { purchaseOrderController } from "../controllers/purchaseOrder.controller";
import {
  getPurchaseOrderPdf,
  sendPurchaseOrderEmail,
  sendRfqEmail,
} from "../controllers/purchaseOrderEmailController";
import { getPurchaseOrderReportPdf } from "../controllers/purchaseOrder.controller";
import { fromParam, guardTagAction } from "../services/workflow/tagActionGuard";

const router = Router();
const emailUpload = multer({ storage: multer.memoryStorage() });

router.post("/send-rfq", emailUpload.array("attachments"), sendRfqEmail);
router.post("/create", purchaseOrderController.createPurchaseOrder);
router.get("/next-number", purchaseOrderController.getNextPurchaseOrderNumber);
router.get("/all", purchaseOrderController.getAllPurchaseOrders);
router.get("/report.pdf", getPurchaseOrderReportPdf);
router.get("/summary", purchaseOrderController.getPurchaseOrderSummary);
router.get("/rfqs", purchaseOrderController.getAllRfqs);
router.get("/rfqs/:id/edit-history", purchaseOrderController.getRfqEditHistory);
router.post("/rfqs/:id/edit-history/mark-restored", purchaseOrderController.markRfqEditHistoryRestored);
router.get("/rfqs/:id", purchaseOrderController.getSingleRfq);
router.post("/rfqs/save", purchaseOrderController.saveRfq);
router.patch("/rfqs/:id/status", purchaseOrderController.updateRfqStatus);
router.delete("/rfqs/:id", purchaseOrderController.deleteRfq);
router.post("/:id/email", emailUpload.single("attachment"), sendPurchaseOrderEmail);
router.get("/:id/pdf", getPurchaseOrderPdf);
router.post("/:id/send-to-xero", purchaseOrderController.sendToXero);
router.post("/xero/create-vendor-contact", purchaseOrderController.createXeroVendorContact);
router.post("/subcontractor", purchaseOrderController.createSubcontractorPO);
router.get("/:id/item-edit-history", purchaseOrderController.getItemEditHistory);
router.post("/:id/item-edit-history/restore", purchaseOrderController.restoreItemEditHistory);
router.post("/:id/item-edit-history/mark-restored", purchaseOrderController.markItemEditHistoryRestored);
router.patch("/:id/items/:itemId/notes", guardTagAction("purchase_order", "po_items", fromParam("id")), purchaseOrderController.updatePurchaseOrderItemNotes);
router.get("/:id", purchaseOrderController.getSinglePurchaseOrder);
router.put("/:id", purchaseOrderController.updatePurchaseOrder);
router.patch("/:id", purchaseOrderController.updatePurchaseOrder);
router.delete("/:id", purchaseOrderController.deletePurchaseOrder);

export default router;

