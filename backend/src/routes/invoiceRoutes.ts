import { Router } from "express";
import {
  handleListInvoices,
  handleGetInvoice,
  handleCreateInvoiceFromSalesOrder,
  handleCreateInvoiceFromDespatchNote,
  handleUpdateInvoice,
  handleSendInvoiceToXero,
  handleConnectInvoiceToSalesOrder,
  handleUnlinkInvoiceFromSalesOrder,
  handleCreateSalesOrderFromInvoice,
  handleListSalesOrdersForConnect,
  handleInvoicePdf,
  handlePreviewXeroInvoices,
  handleSearchXeroInvoicesForLink,
  handleImportOneXeroInvoice,
  handleSyncXeroInvoicesNow,
  handleCheckInvoiceNumberExists,
} from "../controllers/invoice.controller";

const router = Router();

router.get("/check-exists", handleCheckInvoiceNumberExists);
router.get("/", handleListInvoices);
router.get("/sales-orders-for-connect", handleListSalesOrdersForConnect);
router.get("/xero/fetch-preview", handlePreviewXeroInvoices);
router.get("/xero/search", handleSearchXeroInvoicesForLink);
router.post("/xero/import-one", handleImportOneXeroInvoice);
router.post("/xero/sync-now", handleSyncXeroInvoicesNow);
router.post("/from-sales-order/:soId", handleCreateInvoiceFromSalesOrder);
router.post("/from-despatch-note/:despatchNoteId", handleCreateInvoiceFromDespatchNote);
router.get("/:id/pdf", handleInvoicePdf);
router.get("/:id", handleGetInvoice);
router.put("/:id", handleUpdateInvoice);
router.post("/:id/send-to-xero", handleSendInvoiceToXero);
router.post("/:id/connect-sales-order", handleConnectInvoiceToSalesOrder);
router.post("/:id/unlink-sales-order", handleUnlinkInvoiceFromSalesOrder);
router.post("/:id/create-sales-order", handleCreateSalesOrderFromInvoice);

export default router;
