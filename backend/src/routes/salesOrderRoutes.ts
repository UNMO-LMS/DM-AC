import { Router } from "express";
import multer from "multer";
import {
  createSalesOrder,
  createSalesOrderFromQuotation,
  getAllSalesOrders,
  getSalesOrderById,
  getNextSalesOrderNumberHandler,
  getSalesOrderPdf,
  getSalesOrderReportPdf,
  updateSalesOrder,
  deleteSalesOrder,
  linkPurchaseOrder,
  reserveStockForSalesOrderItem,
  dispatchSalesOrder,
  addItemsFromQuotation,
  getSalesOrderJobEconomics,
  getSalesOrderShipmentContext,
  createSalesOrderShipmentHandler,
  backfillLegacyDespatchNoteHandler,
  previewDespatchNoteInvoiceChargesHandler,
  confirmDespatchNoteInvoiceChargesHandler,
  repairSalesOrderShipmentInvoicesHandler,
  getSalesOrderItemEditHistory,
  restoreSalesOrderItemEditHistory,
  markSalesOrderItemEditHistoryRestored,
  recoverSalesOrderLinesFromQuotations,
  repairCorruptedSalesOrderPricingHandler,
  patchSalesOrderNumber,
  updateSalesOrderItemNotes,
  getFinishedGoodsReservationsForSalesOrderItem,
} from "../controllers/salesOrderController";
import { sendSalesOrderEmail } from "../controllers/salesOrderEmailController";
import {
  getDespatchNote,
  saveDespatchNote,
  getDespatchNoteHistory,
  downloadDespatchNotePdf,
} from "../controllers/despatchNoteController";
import { exportSalesOrderJobMonitoringCsvHandler } from "../controllers/salesOrderJobMonitoringExport.controller";
import {
  listCertificates,
  createCertificate,
  downloadCertificatePdf,
} from "../controllers/certificateOfConformityController";

import { fromParam, guardTagAction, salesOrderFromLineInBody } from "../services/workflow/tagActionGuard";

const router = Router();
const emailUpload = multer({ storage: multer.memoryStorage() });

router.get("/all", getAllSalesOrders);
router.post("/export/job-monitoring.csv", exportSalesOrderJobMonitoringCsvHandler);
router.get("/items/:salesOrderItemId/finished-goods-reservations", getFinishedGoodsReservationsForSalesOrderItem);
router.get("/report.pdf", getSalesOrderReportPdf);
router.get("/next-number", getNextSalesOrderNumberHandler);
router.post("/repair-corrupted-pricing", repairCorruptedSalesOrderPricingHandler);
router.get("/:id/job-economics", getSalesOrderJobEconomics);
router.get("/:id/shipment-context", getSalesOrderShipmentContext);
router.post("/:id/repair-shipment-invoices", repairSalesOrderShipmentInvoicesHandler);
router.post("/:id/shipments", guardTagAction("sales_order", "sales_order_despatch", fromParam("id")), createSalesOrderShipmentHandler);
router.get("/:id/despatch-notes/:dnId/invoice-charges-preview", previewDespatchNoteInvoiceChargesHandler);
router.post("/:id/despatch-notes/:dnId/invoice-charges-confirm", confirmDespatchNoteInvoiceChargesHandler);
router.post("/:id/despatch-notes/backfill-legacy", guardTagAction("sales_order", "sales_order_despatch", fromParam("id")), backfillLegacyDespatchNoteHandler);
router.get("/:id/certificates/:certId/pdf", downloadCertificatePdf);
router.get("/:id/certificates", listCertificates);
router.post("/:id/certificates", guardTagAction("sales_order", "sales_order_coc", fromParam("id")), createCertificate);
router.get("/:id/despatch-note/pdf", downloadDespatchNotePdf);
router.get("/:id/despatch-note/history", getDespatchNoteHistory);
router.get("/:id/despatch-note", getDespatchNote);
router.post("/:id/despatch-note", guardTagAction("sales_order", "sales_order_despatch", fromParam("id")), saveDespatchNote);
router.get("/:id/pdf", getSalesOrderPdf);
router.get("/:id", getSalesOrderById);
router.post("/add", createSalesOrder);
router.post("/from-quotation", createSalesOrderFromQuotation);
router.post("/reserve-stock", guardTagAction("sales_order", "sales_order_jobs", salesOrderFromLineInBody("salesOrderItemId")), reserveStockForSalesOrderItem);
router.post("/:id/dispatch", guardTagAction("sales_order", "sales_order_despatch", fromParam("id")), dispatchSalesOrder);
router.post("/:id/items-from-quotation", guardTagAction("sales_order", "sales_order_items", fromParam("id")), addItemsFromQuotation);
router.post("/:id/recover-lines-from-quotations", recoverSalesOrderLinesFromQuotations);
router.post("/:id/link-po", linkPurchaseOrder);
router.get("/:id/item-edit-history", getSalesOrderItemEditHistory);
router.post("/:id/item-edit-history/restore", restoreSalesOrderItemEditHistory);
router.post("/:id/item-edit-history/mark-restored", markSalesOrderItemEditHistoryRestored);
router.patch("/:id/sales-order-number", patchSalesOrderNumber);
router.patch("/:id/items/:itemId/notes", guardTagAction("sales_order", "sales_order_items", fromParam("id")), updateSalesOrderItemNotes);
router.put("/:id", updateSalesOrder);
router.delete("/:id", deleteSalesOrder);
router.post("/:id/email", emailUpload.single("attachment"), sendSalesOrderEmail);

export default router;