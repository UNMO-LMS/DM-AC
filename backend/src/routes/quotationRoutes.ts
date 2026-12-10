import express from "express";
import multer from "multer";
import {
  createQuotation,
  deleteQuotation,
  getAllQuotations,
  getQuotationById,
  getNextQuotationNumberHandler,
  updateQuotation,
  linkQuotationToSalesOrder,
  unlinkQuotationSalesOrder,
  getQuotationPdf,
  getQuotationReportPdf,
  convertToSalesOrder,
  createFromRemainingItems,
  getQuotationItemEditHistory,
  restoreQuotationItemEditHistory,
  markQuotationItemEditHistoryRestored,
  getQuotationTemporaryItemsHandler,
  materializeQuotationTemporaryItemsHandler,
  getQuotationAssociatedRecords,
} from "../controllers/quotationController";
import { sendQuotationEmail } from "../controllers/quotationEmailController";
import { getItemCostForQuotation } from "../controllers/quotationItemCostController";

const router = express.Router();
const emailUpload = multer({ storage: multer.memoryStorage() });

router.post("/add", createQuotation);
router.get("/next-number", getNextQuotationNumberHandler);
router.get("/all", getAllQuotations);
router.get("/item-cost/:itemId", getItemCostForQuotation);
router.post("/item-cost/:itemId", getItemCostForQuotation);
router.get("/report.pdf", getQuotationReportPdf);
router.get("/:id/pdf", getQuotationPdf);
router.get("/:id/temporary-items", getQuotationTemporaryItemsHandler);
router.post("/:id/materialize-temporary-items", materializeQuotationTemporaryItemsHandler);
router.get("/:id/item-edit-history", getQuotationItemEditHistory);
router.post("/:id/item-edit-history/restore", restoreQuotationItemEditHistory);
router.post("/:id/item-edit-history/mark-restored", markQuotationItemEditHistoryRestored);
router.get("/:id", getQuotationById);
router.get("/:id/associated-records", getQuotationAssociatedRecords);
router.post("/:id/convert-to-sales-order", convertToSalesOrder);
router.post("/:id/create-from-remaining-items", createFromRemainingItems);
router.put("/:id", updateQuotation);
router.patch("/:id/link-sales-order", linkQuotationToSalesOrder);
router.post("/:id/unlink-sales-order", unlinkQuotationSalesOrder);
router.post("/:id/email", emailUpload.single("attachment"), sendQuotationEmail);
router.delete("/:id", deleteQuotation);

export default router;

