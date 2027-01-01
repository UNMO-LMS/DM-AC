import "./config/loadEnv";
import dotenv from "dotenv";
dotenv.config();

import express, { Request, Response, NextFunction } from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import "reflect-metadata";
// Force restart 
import cors from "cors";
import { handleWebhookGet, handleWebhookPost } from "./controllers/quickbooksWebhook.controller";
import { handleConnect, handleCallback } from "./controllers/quickbooksOAuth.controller";
import { handleQuickBooksBackfillInvoices, handleQuickBooksStatus, handleQuickBooksTestConnection } from "./controllers/quickbooksStatus.controller";
import { handleWebhookGet as handleXeroWebhookGet, handleWebhookPost as handleXeroWebhookPost } from "./controllers/xeroWebhook.controller";
import { handleConnect as handleXeroConnect, handleCallback as handleXeroCallback, handleDisconnect as handleXeroDisconnect } from "./controllers/xeroOAuth.controller";
import { handleXeroStatus, handleXeroTestConnection } from "./controllers/xeroStatus.controller";
import {
  handleConfirmMapping,
  handleGetCustomersMapping,
  handleGetItemsMapping,
  handleGetQuickBooksExternalCustomers,
  handleGetQuickBooksExternalItems,
  handleGetQuickBooksExternalVendors,
  handleGetVendorsMapping,
  handleGetXeroExternalContacts,
  handleGetXeroExternalItems,
  handleRemoveMapping,
} from "./controllers/accountingMapping.controller";
import {
  handleSearchXeroVendors,
  handleMatchXeroVendor,
  handleUseExistingXeroVendor,
  handleCreateVendorInXero,
  handleMatchXeroCustomer,
  handleUseExistingXeroCustomer,
  handleCreateCustomerInXero,
  handleSearchXeroItems,
  handleEnsureAmpraItemFromXero,
  handleCreateXeroItem,
  handleConnectPurchaseOrderToXero,
  handleCheckVendorXeroPresence,
  handlePreviewXeroVendorsFetch,
  handleImportOneXeroVendor,
  handlePreviewXeroPurchaseOrdersFetch,
  handleImportOneXeroPurchaseOrder,
  handleSyncXeroPurchaseOrdersNow,
  handleSyncXeroVendorsNow,
} from "./controllers/xeroMasterData.controller";
import path from "path";
import fs from "fs";
import { ensureUploadsRoot, getUploadReadRoots, getUploadsRoot, resolveUploadOnDisk } from "./utils/uploadsPath";
import cookieParser from "cookie-parser";
import { AppDataSource } from "./config/data-source";
import { backfillInitialsAvatarColors } from "./utils/initialsAvatarColor";
import { failStaleDimensionalExtractionRuns } from "./services/dimensionalInspection/dimensionalExtractionService";
import { checkResendHealth, logEmailTransportSummary, resolveMailFrom, sendMailSafe, usesResend } from "./config/mailer";
import { handleFeedbackSubmission } from "./utils/feedbackSubmission";
import { isCustomerFeedbackDisabled } from "./utils/customerFeedbackKillSwitch";
import { rememberPublicOrigin } from "./utils/urlHelper";
import { requireAuth } from "./middlewares/requireAuth";
import { attachUserRole, checkRouteAccess } from "./middlewares/requireRole";

const apiAuth = [requireAuth, attachUserRole, checkRouteAccess];
import notificationRoutes from "./routes/notification.routes";
import emailSettingsRoutes from "./routes/emailSettings.routes";
import { requireEmailSettingsAdmin } from "./middlewares/requireEmailSettingsAdmin";
import { User } from "./entity/User";
import { PurchaseOrder } from "./entity/PurchaseOrder";
import { GoodsReceipt } from "./entity/GoodsReceipt";
import { MachinistRequest } from "./entity/MachinistRequest";
import salesOrderRoutes from "./routes/salesOrderRoutes";
import invoiceRoutes from "./routes/invoiceRoutes";
import vendorRoutes from "./routes/vendorRoutes";
import vendorNdaRoutes from "./routes/vendorNdaRoutes";
import publicVendorNdaRoutes from "./routes/publicVendorNdaRoutes";
import { getVendorNdaConfig } from "./controllers/vendorNda.controller";
import { isVendorNdaRequiredEnabled } from "./config/vendorNdaFlags";
import supportChatRoutes from "./routes/supportChat.routes";
import aiRoutes from "./routes/aiRoutes";
import adminAiChatHistoryRoutes from "./routes/adminAiChatHistoryRoutes";
import dashboardRoutes from "./routes/dashboardRoutes";
import licenseRoutes from "./routes/licenseRoutes";
import { getAiConfigSnapshot, isAiEnabled } from "./config/aiConfig";
import { ollamaService } from "./services/ollamaService";

import calendarEventRoutes from "./routes/calendarEvent.routes";
import inventoryRoutes from "./routes/inventoryRoutes";
import { startEventReminderCron } from "./cron/eventReminder.cron";
import { startTaskTimerCron } from "./cron/taskTimer.cron";
import { startSalesOrderItemDueReminderCron } from "./cron/salesOrderItemDueReminder.cron";
import { startDailyCalendarSummaryCron } from "./cron/dailyCalendarSummary.cron";
import { startWeeklyTeamHoursReportCron } from "./cron/weeklyTeamHoursReport.cron";
import { startDailyAdminBriefCron } from "./cron/dailyAdminBrief.cron";
import { startWeeklyOverviewCron } from "./cron/weeklyOverviewReport.cron";
import { startDailyUsageAggregationCron } from "./cron/dailyUsageAggregation.cron";
import { startWorkflowTaskRolloverCron } from "./cron/workflowTaskRollover.cron";
import { startLeaveRerouteCron } from "./cron/leaveReroute.cron";
import { startXeroPoInboundPollCron } from "./cron/xeroPoInboundPoll.cron";
import { startXeroInvoiceInboundPollCron } from "./cron/xeroInvoiceInboundPoll.cron";
import { startXeroTokenRefreshCron } from "./cron/xeroTokenRefresh.cron";
import { startVendorNdaExpiryCron } from "./cron/vendorNdaExpiry.cron";
import { assertVendorNdaStorageReady } from "./utils/vendorNdaStorage";
import { startSupportImapPoller } from "./services/supportImapService";


import customerLookupRoutes from "./routes/customerLookupRoutes";

import api from "./routes";
import profileRoutes from "./routes/profileRoutes";
import userSignatureTemplateRoutes from "./routes/userSignatureTemplateRoutes";
import customerRoutes from "./routes/customerRoutes";
import customerCommentRoutes from "./routes/customerCommentRoutes";
import vendorCommentRoutes from "./routes/vendorCommentRoutes";
import contractCommentRoutes from "./routes/contractCommentRoutes";
import quotationRoutes from "./routes/quotationRoutes";
import estimationRoutes from "./routes/estimationRoutes";
import pdfTemplateRoutes from "./routes/pdfTemplateRoutes";
import quotationCommentRoutes from "./routes/quotationCommentRoutes";
import quotationItemRoutes from "./routes/quotationItemRoutes";
import uploadRoutes from "./routes/uploadRoutes";
import contractRoutes from "./routes/contractRoutes";
import contractTemplateRoutes from "./routes/contractTemplateRoutes";
import contractUploadRoutes from "./routes/contractUploadRoutes";

import salesOrderItemRoutes from "./routes/salesOrderItemRoutes";
import salesOrderCommentRoutes from "./routes/salesOrderCommentRoutes";
import internalNoteReactionRoutes from "./routes/internalNoteReactionRoutes";

import salesOrderUploadRoutes from "./routes/salesOrderUploadRoutes";
import jobRoutes from "./routes/jobRoutes";
import productionJobRoutes from "./routes/productionJobRoutes";
import salesOrderItemsRoutes from "./routes/salesOrderItems.routes";
import goodsReceiptRoutes from "./routes/goodsReceiptRoutes";
import goodsReceiptListRoutes from "./routes/goodsReceiptListRoutes";
import userRoutes from "./routes/userRoutes";
import adminEmployeeProfileRoutes from "./routes/adminEmployeeProfileRoutes";
import purchaseOrderRoutes from "./routes/purchaseOrder.routes";
import purchaseItemsRoutes from "./routes/purchaseItems.routes";
import purchaseCommentsRoutes from "./routes/purchaseComments.routes";
import purchaseAttachmentsRoutes from "./routes/purchaseAttachments.routes";
import purchaseOrderUploadRoutes from "./routes/purchaseOrderUploadRoutes";
import purchasePlanningRoutes from "./routes/purchasePlanningRoutes";
import itemRoutes from "./routes/itemRoutes";
import itemUploadRoutes from "./routes/itemUploadRoutes";
import tagRoutes from "./routes/tagRoutes";
import workflowTagRoutes from "./routes/workflowTagRoutes";
import machineRoutes from "./routes/machineRoutes";
import machineWorkCategoryRoutes from "./routes/machineWorkCategoryRoutes";
import { machineController } from "./controllers/machineController";
import schedulingRoutes from "./routes/schedulingRoutes";
import machinistPortalRoutes from "./routes/machinistPortalRoutes";
import { machinistPortalController } from "./controllers/machinistPortalController";
import machinistAbsenceRoutes from "./routes/machinistAbsenceRoutes";
import bomRoutes from "./routes/bomRoutes";
import clientLogRoutes from "./routes/clientLogRoutes";
import routingRoutes from "./routes/routingRoutes";
import qualityRoutes from "./routes/qualityRoutes";
import recordHistoryRoutes from "./routes/recordHistoryRoutes";
import machineChatRoutes from "./routes/machineChat.routes";
import clockRoutes from "./routes/clockRoutes";
import visitorLogbookRoutes from "./routes/visitorLogbookRoutes";
import blogRoutes from "./routes/blog.routes";
import firstOffRoutes from "./routes/firstOffRoutes";
import employeeDetailRoutes from "./routes/employeeDetailRoutes";
import activityRoutes from "./routes/activityRoutes";
import orgHierarchyRoutes from "./routes/orgHierarchyRoutes";
import unsubscribeRoutes from "./routes/unsubscribeRoutes";

const qbVerifier = (process.env.QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN || "").trim();
const qbSkipVerify = process.env.SKIP_QB_WEBHOOK_VERIFY === "true";
if (qbSkipVerify) {
  console.warn("[QuickBooks] SKIP_QB_WEBHOOK_VERIFY=true - webhook signature verification DISABLED (debug only)");
} else if (qbVerifier) {
  console.log("[QuickBooks] Webhook verifier token loaded");
} else {
  console.warn("[QuickBooks] QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN not set - webhooks will fail signature verification");
}

// Print the active integration feature flags so operators can confirm the
// rollout phase without querying the DB. All flags default to FALSE on deploy.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getQuickBooksFlagSnapshot } = require("./config/quickbooksFlags") as typeof import("./config/quickbooksFlags");
const qbFlags = getQuickBooksFlagSnapshot();
console.log("[QuickBooks] Integration flags:", JSON.stringify(qbFlags));
if (!qbFlags.master) {
  console.warn("[QuickBooks] Master flag QUICKBOOKS_INTEGRATION_ENABLED=false — all inbound and outbound sync is disabled");
}

const xeroWebhookKey = (process.env.XERO_WEBHOOK_KEY || "").trim();
const xeroSkipVerify = process.env.SKIP_XERO_WEBHOOK_VERIFY === "true";
if (xeroSkipVerify) {
  console.warn("[Xero] SKIP_XERO_WEBHOOK_VERIFY=true - webhook signature verification DISABLED (debug only)");
} else if (xeroWebhookKey) {
  console.log("[Xero] Webhook signing key loaded");
} else {
  console.warn("[Xero] XERO_WEBHOOK_KEY not set - webhooks will fail signature verification");
}

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getXeroFlagSnapshot } = require("./config/xeroFlags") as typeof import("./config/xeroFlags");
const xeroFlags = getXeroFlagSnapshot();
console.log("[Xero] Integration flags:", JSON.stringify(xeroFlags));
if (!xeroFlags.master) {
  console.warn("[Xero] Master flag XERO_INTEGRATION_ENABLED=false — all inbound and outbound sync is disabled");
}

const aiFlags = getAiConfigSnapshot();
console.log("[AI] Integration flags:", JSON.stringify(aiFlags));
if (!aiFlags.enabled) {
  console.log("[AI] Disabled (AI_PROVIDER=none)");
}

const app = express();
app.set("trust proxy", 1);

app.use((req, _res, next) => {
  rememberPublicOrigin(req);
  next();
});

// Ensure uploads directory exists (so server can store files on startup).
// Live: set UPLOADS_DIR=/var/www/mrp/uploads so this matches nginx + existing files.
try {
  const uploadsDir = ensureUploadsRoot();
  console.log(`Uploads write root: ${uploadsDir}`);
  console.log(`Uploads read roots: ${getUploadReadRoots().join(" | ")}`);
} catch (err) {
  console.warn("Could not create uploads directory:", err);
}

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

app.use(cookieParser());

const supportSystemTarget = process.env.SUPPORT_SYSTEM_URL || "http://localhost:4500";
const supportApiKey = process.env.SUPPORT_API_KEY || "COMPANY_A_SECRET_KEY";

const supportProxy = createProxyMiddleware({
    target: supportSystemTarget,
    changeOrigin: true,
    pathRewrite: { "^/api/support-system": "/api" },
    onProxyReq: (proxyReq) => {
      proxyReq.setHeader("Authorization", `Bearer ${supportApiKey}`);
    },
});
app.use("/api/support-system", ...apiAuth, supportProxy);

// QuickBooks webhook: must receive raw body for signature verification (register before express.json)
app.post(
  "/api/integrations/quickbooks/webhook",
  (req, _res, next) => {
    console.log("[QuickBooks] Webhook POST request received (before body parse)");
    next();
  },
  express.raw({ type: () => true, limit: "1mb" }),
  (req: Request, res: Response) => handleWebhookPost(req, res)
);
app.get("/api/integrations/quickbooks/webhook", (req: Request, res: Response) => handleWebhookGet(req, res));
app.get("/api/integrations/quickbooks/connect", ...apiAuth, (req: Request, res: Response) => handleConnect(req, res));
app.get("/api/integrations/quickbooks/oauth/callback", (req: Request, res: Response) => {
  handleCallback(req, res).catch((err) => {
    console.error("[QuickBooks] Callback error:", err);
    if (!res.headersSent) res.status(500).send("Server error");
  });
});
// Read-only status (flags, connected realms, linked row counts). Never touches QuickBooks.
app.get("/api/integrations/quickbooks/status", ...apiAuth, (req: Request, res: Response) => {
  handleQuickBooksStatus(req, res).catch((err) => {
    console.error("[QuickBooks] Status error:", err);
    if (!res.headersSent) res.status(500).json({ ok: false, error: "Status endpoint failed" });
  });
});
// Diagnostic: force a token refresh and report the real Intuit error (invalid_grant, etc.)
// Needs a small JSON body, so parse it inline to avoid dragging in the global parser too early.
app.post("/api/integrations/quickbooks/test-connection", express.json({ limit: "10kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleQuickBooksTestConnection(req, res).catch((err) => {
    console.error("[QuickBooks] test-connection error:", err);
    if (!res.headersSent) res.status(500).json({ ok: false, error: "test-connection failed" });
  });
});

app.post("/api/integrations/quickbooks/backfill-invoices", express.json({ limit: "50kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleQuickBooksBackfillInvoices(req, res).catch((err) => {
    console.error("[QuickBooks] backfill-invoices error:", err);
    if (!res.headersSent) res.status(500).json({ ok: false, error: "backfill-invoices failed" });
  });
});

// Xero webhook: raw body required for signature verification (register before express.json)
app.post(
  "/api/integrations/xero/webhook",
  (req, _res, next) => {
    console.log("[Xero] Webhook POST request received (before body parse)");
    next();
  },
  express.raw({ type: () => true, limit: "1mb" }),
  (req: Request, res: Response) => handleXeroWebhookPost(req, res)
);
app.get("/api/integrations/xero/webhook", (req: Request, res: Response) => handleXeroWebhookGet(req, res));
app.get("/api/integrations/xero/connect", ...apiAuth, (req: Request, res: Response) => handleXeroConnect(req, res));
app.post("/api/integrations/xero/disconnect", express.json({ limit: "10kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleXeroDisconnect(req, res).catch((err) => {
    console.error("[Xero] Disconnect error:", err);
    if (!res.headersSent) res.status(500).json({ ok: false, error: "Disconnect failed" });
  });
});
app.get("/api/integrations/xero/oauth/callback", (req: Request, res: Response) => {
  handleXeroCallback(req, res).catch((err) => {
    console.error("[Xero] Callback error:", err);
    if (!res.headersSent) res.status(500).send("Server error");
  });
});
app.get("/api/integrations/xero/status", ...apiAuth, (req: Request, res: Response) => {
  handleXeroStatus(req, res).catch((err) => {
    console.error("[Xero] Status error:", err);
    if (!res.headersSent) res.status(500).json({ ok: false, error: "Status endpoint failed" });
  });
});
app.post("/api/integrations/xero/test-connection", express.json({ limit: "10kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleXeroTestConnection(req, res).catch((err) => {
    console.error("[Xero] test-connection error:", err);
    if (!res.headersSent) res.status(500).json({ ok: false, error: "test-connection failed" });
  });
});

app.get("/api/integrations/mapping/items", ...apiAuth, (req: Request, res: Response) => {
  handleGetItemsMapping(req, res);
});
app.get("/api/integrations/mapping/vendors", ...apiAuth, (req: Request, res: Response) => {
  handleGetVendorsMapping(req, res);
});
app.get("/api/integrations/mapping/customers", ...apiAuth, (req: Request, res: Response) => {
  handleGetCustomersMapping(req, res);
});
app.post("/api/integrations/mapping/confirm", express.json({ limit: "50kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleConfirmMapping(req, res);
});
app.delete("/api/integrations/mapping/:id", ...apiAuth, (req: Request, res: Response) => {
  handleRemoveMapping(req, res);
});
app.get("/api/integrations/mapping/xero/external-items", ...apiAuth, (req: Request, res: Response) => {
  handleGetXeroExternalItems(req, res);
});
app.get("/api/integrations/mapping/xero/external-contacts", ...apiAuth, (req: Request, res: Response) => {
  handleGetXeroExternalContacts(req, res);
});

app.get("/api/integrations/xero/vendors/search", ...apiAuth, (req: Request, res: Response) => {
  handleSearchXeroVendors(req, res);
});
app.post("/api/integrations/xero/vendors/match", express.json({ limit: "20kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleMatchXeroVendor(req, res);
});
app.post("/api/integrations/xero/vendors/use-existing", express.json({ limit: "20kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleUseExistingXeroVendor(req, res);
});
app.post("/api/integrations/xero/vendors/create-in-xero", express.json({ limit: "20kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleCreateVendorInXero(req, res);
});
app.post("/api/integrations/xero/customers/match", express.json({ limit: "20kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleMatchXeroCustomer(req, res);
});
app.post("/api/integrations/xero/customers/use-existing", express.json({ limit: "20kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleUseExistingXeroCustomer(req, res);
});
app.post("/api/integrations/xero/customers/create-in-xero", express.json({ limit: "20kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleCreateCustomerInXero(req, res);
});
app.get("/api/integrations/xero/vendors/fetch-preview", ...apiAuth, (req: Request, res: Response) => {
  handlePreviewXeroVendorsFetch(req, res);
});
app.post("/api/integrations/xero/vendors/import-one", express.json({ limit: "20kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleImportOneXeroVendor(req, res);
});
app.get("/api/integrations/xero/vendors/:vendorId/presence", ...apiAuth, (req: Request, res: Response) => {
  handleCheckVendorXeroPresence(req, res);
});
app.get("/api/integrations/xero/purchase-orders/fetch-preview", ...apiAuth, (req: Request, res: Response) => {
  handlePreviewXeroPurchaseOrdersFetch(req, res);
});
app.post("/api/integrations/xero/purchase-orders/import-one", express.json({ limit: "100kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleImportOneXeroPurchaseOrder(req, res);
});
app.post("/api/integrations/xero/purchase-orders/sync-now", express.json({ limit: "10kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleSyncXeroPurchaseOrdersNow(req, res);
});
app.post("/api/integrations/xero/vendors/sync-now", express.json({ limit: "10kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleSyncXeroVendorsNow(req, res);
});
app.get("/api/integrations/xero/items/search", ...apiAuth, (req: Request, res: Response) => {
  handleSearchXeroItems(req, res);
});
app.post("/api/integrations/xero/items/ensure-from-xero", express.json({ limit: "20kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleEnsureAmpraItemFromXero(req, res);
});
app.post("/api/integrations/xero/items/create-in-xero", express.json({ limit: "20kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleCreateXeroItem(req, res);
});
app.post("/api/purchase-order/:id/connect-to-xero", express.json({ limit: "10kb" }), ...apiAuth, (req: Request, res: Response) => {
  handleConnectPurchaseOrderToXero(req, res);
});
app.get("/api/integrations/mapping/quickbooks/external-items", ...apiAuth, (req: Request, res: Response) => {
  handleGetQuickBooksExternalItems(req, res);
});
app.get("/api/integrations/mapping/quickbooks/external-vendors", ...apiAuth, (req: Request, res: Response) => {
  handleGetQuickBooksExternalVendors(req, res);
});
app.get("/api/integrations/mapping/quickbooks/external-customers", ...apiAuth, (req: Request, res: Response) => {
  handleGetQuickBooksExternalCustomers(req, res);
});

app.use(express.json({ limit: "200mb" }));
app.use(express.urlencoded({ extended: true, limit: "200mb" }));

app.use("/api/contract-files", contractUploadRoutes);


app.use("/api/contract-files", contractUploadRoutes);
app.use("/api/contract-templates", ...apiAuth, contractTemplateRoutes);
app.use("/api/contracts", ...apiAuth, contractRoutes);
app.use("/api/sales-orders", ...apiAuth, salesOrderRoutes);
app.use("/api/invoices", ...apiAuth, invoiceRoutes);
app.use("/api/sales-order-items", ...apiAuth, salesOrderItemRoutes);
app.use("/api/sales-order-comments", ...apiAuth, salesOrderCommentRoutes);
app.use("/api/internal-note-reactions", ...apiAuth, internalNoteReactionRoutes);
app.use("/api/sales-order-file", ...apiAuth, salesOrderUploadRoutes);
app.use("/api/jobs", ...apiAuth, jobRoutes);
app.use("/api/production-jobs", ...apiAuth, productionJobRoutes);
// Purchase Orders
app.use("/api/purchase-order", ...apiAuth, purchaseOrderRoutes);
app.use("/api/purchase-order-file", ...apiAuth, purchaseOrderUploadRoutes);
app.use("/api/purchase-item", ...apiAuth, purchaseItemsRoutes);
app.use("/api/purchase-comment", ...apiAuth, purchaseCommentsRoutes);
app.use("/api/purchase-attachment", ...apiAuth, purchaseAttachmentsRoutes);
app.use("/api/purchasing", ...apiAuth, purchasePlanningRoutes);
app.use("/api/bom", ...apiAuth, bomRoutes);
app.use("/api/routing", ...apiAuth, routingRoutes);
app.use("/api/client-log", ...apiAuth, clientLogRoutes);
app.use("/api/quality", ...apiAuth, qualityRoutes);
app.use("/api/record-history", ...apiAuth, recordHistoryRoutes);
app.use("/api/machine-chat", ...apiAuth, machineChatRoutes);
// Sales order item scoped APIs
app.use("/api/sales-orders/:orderId/items", ...apiAuth, salesOrderItemsRoutes);
app.use("/api/purchase-orders/:id/grn", ...apiAuth, goodsReceiptRoutes);
app.use("/api/grn", ...apiAuth, goodsReceiptRoutes);
app.use("/api/goods-receipts", ...apiAuth, goodsReceiptListRoutes);
app.use("/api/customers", ...apiAuth, customerLookupRoutes);

// Uploads: search write root + legacy locations so old live files keep working
// after the backend/ split (repo-root uploads/, public/uploads/, backend/uploads/).
function serveUploadIfExists(req: Request, res: Response, rootDir: string, subPath: string): boolean {
  const full = path.join(rootDir, subPath);
  const resolved = path.resolve(full);
  const rootResolved = path.resolve(rootDir);
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) return false;
  try {
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return false;
    // Profile photos change often; avoid browsers flashing a stale cached file.
    if (subPath.startsWith("profiles/")) {
      res.setHeader("Cache-Control", "private, max-age=0, must-revalidate");
      res.setHeader("Pragma", "no-cache");
    }
    res.sendFile(resolved);
    return true;
  } catch {
    return false;
  }
}

app.use("/uploads", (req: Request, res: Response, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  let subPath = (req.path || "/").replace(/^\//, "").replace(/\/$/, "") || "";
  if (!subPath) return next();
  try {
    subPath = decodeURIComponent(subPath);
  } catch {
    // keep subPath as-is if decoding fails
  }
  for (const root of getUploadReadRoots()) {
    if (serveUploadIfExists(req, res, root, subPath)) return;
  }

  // Fallback: resolve using search directories, folder variants (items and inventory), and basename search
  const diskPath = resolveUploadOnDisk(subPath);
  if (diskPath) {
    try {
      res.sendFile(diskPath);
      return;
    } catch {
      /* ignore */
    }
  }

  next();
});

app.use("/api/uploads", ...apiAuth, uploadRoutes);
app.use("/api/calendar-events", ...apiAuth, calendarEventRoutes);
app.use("/api/notifications", ...apiAuth, notificationRoutes);
app.use("/api/email-settings", requireAuth, requireEmailSettingsAdmin, emailSettingsRoutes);
app.use("/api", unsubscribeRoutes);
app.use("/api/inventory", ...apiAuth, inventoryRoutes);
const supportChatEnabled = Boolean(
  String(process.env.SUPPORT_API_URL || "").trim() &&
  String(process.env.SUPPORT_API_KEY || "").trim()
);

if (supportChatEnabled) {
  app.use("/api/support-chat", supportChatRoutes);
} else {
  console.log("ℹ Support chat disabled (missing SUPPORT_API_URL or SUPPORT_API_KEY)");
}

if (isAiEnabled()) {
  app.use("/api/ai", ...apiAuth, aiRoutes);
  console.log("[AI] Routes mounted at /api/ai");
} else {
  app.get("/api/ai/status", ...apiAuth, (_req, res) => {
    res.json({ ok: true, enabled: false, provider: "none", online: false, connected: false });
  });
}
app.use("/api/admin/ai-chat-history", ...apiAuth, adminAiChatHistoryRoutes);
app.use("/api/customers", ...apiAuth, customerRoutes);
app.use("/api/comments", ...apiAuth, customerCommentRoutes);
app.use("/api/quotations", ...apiAuth, quotationRoutes);
app.use("/api/estimation", ...apiAuth, estimationRoutes);
app.use("/api/quotation-comments", ...apiAuth, quotationCommentRoutes);
app.use("/api/quotation-items", ...apiAuth, quotationItemRoutes);
app.use("/api/profile", ...apiAuth, profileRoutes);
app.use("/api/user/signature-templates", ...apiAuth, userSignatureTemplateRoutes);
app.use("/api/contracts", ...apiAuth, contractRoutes);
app.get("/api/config/vendor-nda", getVendorNdaConfig);
if (isVendorNdaRequiredEnabled()) {
  app.use("/api/public/vendor-nda", publicVendorNdaRoutes);
  app.use("/api/vendors", ...apiAuth, vendorNdaRoutes);
}
app.use("/api/vendors", ...apiAuth, vendorRoutes);
app.use("/api/vendor-comments", ...apiAuth, vendorCommentRoutes);
app.use("/api/contract-comments", ...apiAuth, contractCommentRoutes);
app.use("/api/tags", ...apiAuth, tagRoutes);
app.use("/api/workflow", ...apiAuth, workflowTagRoutes);
app.use("/api/pdf-templates", ...apiAuth, pdfTemplateRoutes);
app.use("/api/items", ...apiAuth, itemRoutes);
app.use("/api/item-images", ...apiAuth, itemUploadRoutes);
// Public: machines list for signup (no auth - user not logged in yet)
app.get("/api/machines/list-for-signup", (req, res) => machineController.listForSignup(req, res));
app.use("/api/machines", ...apiAuth, machineRoutes);
app.use("/api/machine-work-categories", ...apiAuth, machineWorkCategoryRoutes);
app.use("/api/scheduling", ...apiAuth, schedulingRoutes);
// Public: live Machines/Processes status for the shop-floor terminal login (no auth)
app.get("/api/machinist-portal/shop-floor", (req, res) =>
  machinistPortalController.getShopFloor(req, res)
);
app.use("/api/machinist-portal", ...apiAuth, machinistPortalRoutes);
app.use("/api/first-off", ...apiAuth, firstOffRoutes);
app.use("/api/machinist-absences", ...apiAuth, machinistAbsenceRoutes);
app.use("/api/clock", ...apiAuth, clockRoutes);
app.use("/api/employees", ...apiAuth, employeeDetailRoutes);
app.use("/api/org", ...apiAuth, orgHierarchyRoutes);
app.use("/api/activity", ...apiAuth, activityRoutes);
app.use("/api/dashboard", ...apiAuth, dashboardRoutes);
app.use("/api/licenses", licenseRoutes);
app.use("/api/visitor-logbook", visitorLogbookRoutes);
app.use("/api/blogs", blogRoutes);
app.use("/api", api);
app.use("/api/users", userRoutes);
app.use("/api/users", adminEmployeeProfileRoutes);

app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

// Serve static assets for /app before Vite SPA fallback proxy
app.use("/app/assets", express.static(path.join(__dirname, "..", "public", "assets")));

// Serve the NEW React Frontend under /app
let viteUpgradeProxy: ReturnType<typeof createProxyMiddleware> | undefined;
const reactShellAuth = [requireAuth];
if (process.env.NODE_ENV !== "production") {
  // Detect the actual Vite port — Vite may shift to 5174/5175 if 5173 is busy.
  // Set VITE_DEV_PORT=5174 in your env if needed, otherwise defaults to 5173.
  const vitePort = Number(process.env.VITE_DEV_PORT ?? 5173);
  const viteTarget = `http://localhost:${vitePort}`;
  console.log(`[Vite] Dev proxy → ${viteTarget}`);

  const viteProxy = createProxyMiddleware({
    target: viteTarget,
    changeOrigin: true,
  });
  viteUpgradeProxy = viteProxy;

  // Register Vite internal asset paths WITHOUT auth FIRST, so they are never intercepted
  // by the /app auth middleware. With Vite base="/app", these all live under /app/@...
  app.use("/app/@vite", viteProxy);
  app.use("/app/@react-refresh", viteProxy);
  app.use("/app/@fs", viteProxy);
  app.use("/app/node_modules", viteProxy);
  app.use("/app/src", viteProxy);
  // Legacy bare paths (bare /@vite/client etc.)
  app.use("/@vite", viteProxy);
  app.use("/@react-refresh", viteProxy);
  app.use("/src", viteProxy);
  app.use("/node_modules", viteProxy);
  app.use("/@fs", viteProxy);

  // Main /app route — requires auth, proxies everything else to Vite
  app.use("/app", ...reactShellAuth, viteProxy);
} else {
  const reactFrontendDir = path.join(__dirname, "..", "..", "frontend", "dist");
  const serveReactApp = (req: Request, res: Response) => {
    res.sendFile(path.join(reactFrontendDir, "index.html"));
  };
  app.use("/app", ...reactShellAuth, express.static(reactFrontendDir));
  app.get("/app", ...reactShellAuth, serveReactApp);
  app.get("/app/*", ...reactShellAuth, serveReactApp);
}

app.get("/legacy-views/machinist-job.html", requireAuth, (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "dashboard", "machinist-job.html"));
});

// Redirects from legacy/direct URLs to the React sub-routes
const routesToRedirect = [
  "dashboard", "customers", "vendors", "quotations", "estimation", "sales-orders", "purchase-orders",
  "rfqs", "goods-received", "purchase-planning", "contracts", "jobs",
  "scheduling", "calendar", "quality-control", "items", "items-v2", "inventory", "inventory-v2",
  "chat", "employees", "clock-in", "kiosk", "machinist-portal",
  "login", "signup", "forgot-password", "reset-password", "logbook",
  "profile", "legacy", "integrations"
];
routesToRedirect.forEach(route => {
  app.get(`/${route}`, (req, res) => {
    res.redirect(`/app${req.originalUrl}`);
  });
  app.get(`/${route}/*`, (req, res, next) => {
    // Exclude static assets (files with extensions) from redirecting
    const hasExtension = /\.[a-zA-Z0-9]{2,4}$/.test(req.path);
    if (hasExtension) {
      return next();
    }
    res.redirect(`/app${req.originalUrl}`);
  });
});

app.get("/appscheduling*", (req, res) => {
  const target = req.originalUrl.replace(/^\/appscheduling/, "/app/scheduling");
  res.redirect(target);
});



const checkStrategicRedirect = (req: Request, res: Response, next: NextFunction) => {
  const host = req.headers.host || "";
  const isStrategic = host.includes("strategic") || process.env.REDIRECT_TO_LOGIN === "true";
  if (isStrategic) {
    return res.redirect("/login");
  }
  next();
};

app.get("/", checkStrategicRedirect, (req: Request, res: Response) => {
  return res.sendFile(path.join(__dirname, "..", "public", "pages", "homepage.html"));
});

// Simple health check for uptime monitoring
app.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, uptime: process.uptime(), env: process.env.NODE_ENV || 'development' });
});

app.get("/product", checkStrategicRedirect, (req: Request, res: Response) => {
  return res.sendFile(path.join(__dirname, "..", "public", "pages", "product.html"));
});

app.get("/blog", checkStrategicRedirect, (req: Request, res: Response) => {
  return res.sendFile(path.join(__dirname, "..", "public", "pages", "blog.html"));
});

app.get("/blog/:slug", checkStrategicRedirect, (req: Request, res: Response) => {
  return res.sendFile(path.join(__dirname, "..", "public", "pages", "blog-post.html"));
});

app.get("/portfolio", checkStrategicRedirect, (req: Request, res: Response) => {
  return res.sendFile(path.join(__dirname, "..", "public", "pages", "portfolio.html"));
});

app.get("/resources", checkStrategicRedirect, (req: Request, res: Response) => {
  return res.sendFile(path.join(__dirname, "..", "public", "pages", "resources.html"));
});

app.get("/erp-crm", checkStrategicRedirect, (req: Request, res: Response) => {
  return res.sendFile(path.join(__dirname, "..", "public", "pages", "erp-crm.html"));
});

app.get("/erp-crm/", checkStrategicRedirect, (req: Request, res: Response) => {
  return res.sendFile(path.join(__dirname, "..", "public", "pages", "erp-crm.html"));
});

app.get("/contact", checkStrategicRedirect, (req: Request, res: Response) => {
  return res.sendFile(path.join(__dirname, "..", "public", "pages", "contact.html"));
});

// Clock-in is handled by the unified React router redirects above
// login, signup, logbook, forgot-password, reset-password are all handled by React router redirects above

// Fallback static for uploads (after multi-root handler above)
app.use("/uploads", express.static(getUploadsRoot()));

const publicDir = path.join(__dirname, "..", "public");
app.use(
  express.static(publicDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".wasm")) {
        res.setHeader("Content-Type", "application/wasm");
      }
    },
  })
);

const feedbackStoragePath = path.join(__dirname, "..", "feedback-submissions.json");

const ensureFeedbackStorage = async () => {
  try {
    await fs.promises.access(feedbackStoragePath, fs.constants.F_OK);
  } catch {
    await fs.promises.writeFile(feedbackStoragePath, JSON.stringify([], null, 2), "utf-8");
  }
};

const saveFeedbackSubmission = async (submission: any) => {
  await ensureFeedbackStorage();
  const raw = await fs.promises.readFile(feedbackStoragePath, "utf-8");
  const existing = Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : [];
  existing.push(submission);
  await fs.promises.writeFile(feedbackStoragePath, JSON.stringify(existing, null, 2), "utf-8");
};

app.get("/feedback/sales-order/:id", (req: Request, res: Response) => {
  if (isCustomerFeedbackDisabled()) {
    return res
      .status(503)
      .type("html")
      .send(
        "<!DOCTYPE html><html><head><meta charset=utf-8><title>Feedback unavailable</title></head><body style=font-family:sans-serif;padding:2rem><h1>Customer feedback is temporarily unavailable</h1><p>Please contact us directly if you need assistance with your order.</p></body></html>"
      );
  }
  res.sendFile(path.join(publicDir, "pages", "feedback.html"));
});

app.post("/api/feedback/sales-order/:id", express.json({ limit: "10mb" }), async (req: Request, res: Response) => {
  try {
    if (isCustomerFeedbackDisabled()) {
      return res.status(503).json({ ok: false, message: "Customer feedback is temporarily unavailable." });
    }
    const orderId = Number(req.params.id);
    if (!Number.isFinite(orderId)) {
      return res.status(400).json({ ok: false, message: "Invalid order id" });
    }

    const payload = req.body || {};
    const submission = {
      orderId,
      submittedAt: new Date().toISOString(),
      ip: req.ip,
      userAgent: req.headers["user-agent"] || null,
      payload,
    };

    const result = await handleFeedbackSubmission(orderId, payload, {
      saveSubmission: async () => {
        await saveFeedbackSubmission(submission);
      },
      sendMail: async (mailBody, htmlBody) => {
        try {
          const { resolveListRecipients, writeEmailLog } = await import("./services/emailPolicy.service");
          const resolved = await resolveListRecipients("other_feedback");
          if (!resolved.to.length) {
            await writeEmailLog({
              typeKey: "other_feedback",
              to: [],
              status: "skipped",
              skipReason: "no_recipients",
              subject: `Sales order feedback received (Order ${orderId})`,
            });
            return false;
          }
          let allOk = true;
          for (const feedbackTo of resolved.to) {
            const ok = await sendMailSafe(
              {
                to: feedbackTo,
                from: resolveMailFrom(),
                subject: `Sales order feedback received (Order ${orderId})`,
                text: mailBody,
                html: htmlBody || undefined,
              },
              "other_feedback"
            );
            if (!ok) allOk = false;
          }
          return allOk;
        } catch (error) {
          console.warn("Feedback email failed, but the submission was still saved:", error);
          return false;
        }
      },
    });

    return res.json(result);
  } catch (error: any) {
    console.error("Failed to save feedback submission:", error);
    return res.status(500).json({ ok: false, message: "Unable to save feedback" });
  }
});

app.get("/api/dashboard-data", ...apiAuth, async (req: any, res: Response) => {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const purchaseOrderRepo = AppDataSource.getRepository(PurchaseOrder);
    const goodsReceiptRepo = AppDataSource.getRepository(GoodsReceipt);
    const user = await userRepo.findOne({
      where: { id: req.userId },
      select: [
        "id",
        "fullName",
        "email",
        "phone",
        "gender",
        "country",
        "designation",
        "profileImage",
        "avatarPresetId",
        "role",
        "alsoMachinistApprovedAt",
      ],
    });

    if (!user) {
      return res.status(404).json({ ok: false, message: "User not found" });
    }

    let receivedPos = 0;
    let grnTotal = 0;
    let grnMissing = 0;
    let totals: any = null;
    try {
      receivedPos = await purchaseOrderRepo.count({ where: { status: "Received" } });
      grnTotal = await goodsReceiptRepo.count();
      grnMissing = Math.max(0, receivedPos - grnTotal);
      totals = await goodsReceiptRepo
        .createQueryBuilder("grn")
        .select("SUM(grn.totalAcceptedQty)", "accepted")
        .addSelect("SUM(grn.totalRejectedQty)", "rejected")
        .getRawOne();
    } catch (err) {
      console.warn("[Dashboard] GRN metrics lookup failed:", err);
    }

    const alsoMachinistApproved = !!user.alsoMachinistApprovedAt;
    const userOut = { ...user, alsoMachinistApproved } as any;
    delete userOut.alsoMachinistApprovedAt;
    let machinistRequestPending = false;
    try {
      const reqRepo = AppDataSource.getRepository(MachinistRequest);
      const pending = await reqRepo.findOne({ where: { userId: req.userId, status: "pending" } });
      machinistRequestPending = !!pending;
    } catch {
      // ignore
    }
    res.json({
      ok: true,
      user: userOut,
      machinistRequestPending,
      grnMetrics: {
        receivedPos,
        grnTotal,
        grnMissing,
        totalAcceptedQty: Number(totals?.accepted ?? 0),
        totalRejectedQty: Number(totals?.rejected ?? 0),
      },
    });
  } catch (err) {
    console.error("Dashboard data error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 4000;

AppDataSource.initialize()
  .then(async () => {
    console.log("✅ MySQL connected");
    try {
      const staleRuns = await failStaleDimensionalExtractionRuns("startup");
      if (staleRuns > 0) {
        console.warn(`⚠️ Dimensional extraction: marked ${staleRuns} stale run(s) failed on startup`);
      }
    } catch (err) {
      console.error("Dimensional extraction stale-run recovery failed:", err);
    }
    try {
      const updated = await backfillInitialsAvatarColors();
      if (updated > 0) console.log(`✅ Initials avatar colors assigned for ${updated} employee(s)`);
    } catch (err) {
      console.error("Initials avatar color backfill failed:", err);
    }
    try {
      const cols = await AppDataSource.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'lead_time'`
      );
      if (!cols || cols.length === 0) {
        await AppDataSource.query(`ALTER TABLE \`quotation_items\` ADD COLUMN \`lead_time\` VARCHAR(100) NULL DEFAULT NULL`);
        console.log("✅ Auto-created lead_time column in quotation_items table");
      }

      const soCols = await AppDataSource.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_orders' AND COLUMN_NAME = 'customer_contact'`
      );
      if (!soCols || soCols.length === 0) {
        await AppDataSource.query(`ALTER TABLE \`sales_orders\` ADD COLUMN \`customer_contact\` VARCHAR(150) NULL DEFAULT NULL`);
        console.log("✅ Auto-created customer_contact column in sales_orders table");
      }

      // Smart update legacy draft/inactive/null/empty status records: Active if linked to orders/quotations/POs, else Pending
      await AppDataSource.query(`
        UPDATE \`customers\` c
        SET c.\`status\` = CASE
          WHEN EXISTS (SELECT 1 FROM \`sales_orders\` so WHERE so.\`customer_id\` = c.id OR LOWER(so.\`customer_name\`) = LOWER(c.\`customerName\`)) THEN 'Active'
          WHEN EXISTS (SELECT 1 FROM \`quotations\` q WHERE q.\`customer_id\` = c.id OR LOWER(q.\`customer_name\`) = LOWER(c.\`customerName\`)) THEN 'Active'
          ELSE 'Pending'
        END
        WHERE c.\`status\` IS NULL OR c.\`status\` = '' OR LOWER(c.\`status\`) IN ('draft', 'inactive')
      `);

      await AppDataSource.query(`
        UPDATE \`vendors\` v
        SET v.\`status\` = CASE
          WHEN EXISTS (SELECT 1 FROM \`purchase_orders\` po WHERE po.\`vendor_id\` = v.id) THEN 'Active'
          ELSE 'Pending'
        END
        WHERE v.\`status\` IS NULL OR v.\`status\` = '' OR LOWER(v.\`status\`) IN ('draft', 'inactive')
      `);
      await AppDataSource.query(`
        CREATE TABLE IF NOT EXISTS \`pdf_templates\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`pdfType\` VARCHAR(50) NOT NULL UNIQUE,
          \`name\` VARCHAR(150) NOT NULL,
          \`title\` VARCHAR(150) NOT NULL,
          \`subtitle\` VARCHAR(150) NULL,
          \`docCode\` VARCHAR(100) NOT NULL,
          \`primaryColor\` VARCHAR(50) NOT NULL DEFAULT '#BF0B1B',
          \`secondaryColor\` VARCHAR(50) NOT NULL DEFAULT '#F3D0D3',
          \`fontFamily\` VARCHAR(150) NOT NULL DEFAULT '"Inter", Arial, sans-serif',
          \`fontSize\` VARCHAR(50) NOT NULL DEFAULT '11px',
          \`headerConfig\` JSON NULL,
          \`infoFieldsConfig\` JSON NULL,
          \`tableColumnsConfig\` JSON NULL,
          \`tableStyleConfig\` JSON NULL,
          \`totalsConfig\` JSON NULL,
          \`termsAndConditions\` TEXT NULL,
          \`footerNotes\` TEXT NULL,
          \`customCss\` TEXT NULL,
          \`createdAt\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          \`updatedAt\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
      console.log("✅ Verified pdf_templates table exists");

      // Auto-reconcile first-off columns across routing, sales_order_item_jobs, and job_schedule_assignments
      const safeAddColumn = async (table: string, colDef: string) => {
        try {
          await AppDataSource.query(`ALTER TABLE \`${table}\` ADD COLUMN ${colDef}`);
        } catch {
          // Column already exists
        }
      };

      await safeAddColumn("routing", "`first_off_required` TINYINT(1) NOT NULL DEFAULT 0");
      await safeAddColumn("routing", "`first_off_duration_minutes` DECIMAL(10,2) NOT NULL DEFAULT 0");
      await safeAddColumn("routing", "`first_off_cost` DECIMAL(12,2) NOT NULL DEFAULT 0");

      await safeAddColumn("sales_order_item_jobs", "`first_off_required` TINYINT(1) NOT NULL DEFAULT 0");
      await safeAddColumn("sales_order_item_jobs", "`first_off_duration_minutes` DECIMAL(10,2) NOT NULL DEFAULT 0");
      await safeAddColumn("sales_order_item_jobs", "`first_off_cost` DECIMAL(12,2) NOT NULL DEFAULT 0");

      await safeAddColumn("job_schedule_assignments", "`first_off_required` TINYINT(1) NOT NULL DEFAULT 0");
      await safeAddColumn("job_schedule_assignments", "`first_off_duration_minutes` DECIMAL(10,2) NOT NULL DEFAULT 0");
      await safeAddColumn("job_schedule_assignments", "`first_off_cost` DECIMAL(12,2) NOT NULL DEFAULT 0");
      await safeAddColumn("job_schedule_assignments", "`first_off_status` VARCHAR(32) NOT NULL DEFAULT 'not_required'");
      await safeAddColumn("job_schedule_assignments", "`first_off_approved_by_user_id` INT NULL");
      await safeAddColumn("job_schedule_assignments", "`first_off_approved_by_name` VARCHAR(255) NULL");
      await safeAddColumn("job_schedule_assignments", "`first_off_approved_at` DATETIME NULL");
      await safeAddColumn("job_schedule_assignments", "`first_off_rejected_by_user_id` INT NULL");
      await safeAddColumn("job_schedule_assignments", "`first_off_rejected_by_name` VARCHAR(255) NULL");
      await safeAddColumn("job_schedule_assignments", "`first_off_rejected_at` DATETIME NULL");
      await safeAddColumn("job_schedule_assignments", "`first_off_notes` TEXT NULL");
      await safeAddColumn("job_schedule_assignments", "`run_rule_planned` TINYINT(1) NULL DEFAULT NULL");
      await safeAddColumn("job_schedule_assignments", "`setup_attempt_count` INT NOT NULL DEFAULT 1");
      await safeAddColumn("job_schedule_assignments", "`fo_attempt_count` INT NOT NULL DEFAULT 0");
      await safeAddColumn("sales_order_item_jobs", "`run_rule_planned` TINYINT(1) NULL DEFAULT NULL");
      await safeAddColumn("customers", "`saved_addresses` TEXT NULL");
      await safeAddColumn("customers", "`phone_numbers` TEXT NULL");
      await safeAddColumn("vendors", "`saved_addresses` TEXT NULL");
      await safeAddColumn("vendors", "`phone_numbers` TEXT NULL");
      await safeAddColumn("purchase_orders", "`vendor_phone` VARCHAR(50) NULL");
      console.log("✅ Verified first-off schema columns exist");

      // Ensure invoices table allows multiple invoices per sales order (one per despatch note)
      try {
        const uqIndexes = await AppDataSource.query(
          `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND INDEX_NAME = 'UQ_invoice_sales_order_id'`
        );
        if (Array.isArray(uqIndexes) && uqIndexes.length > 0) {
          await AppDataSource.query(`ALTER TABLE \`invoices\` DROP INDEX \`UQ_invoice_sales_order_id\``);
          console.log("✅ Dropped obsolete unique index UQ_invoice_sales_order_id to allow multi-dispatch invoices");
        }
      } catch (dropErr) {
        console.warn("[DB] Note on UQ_invoice_sales_order_id check:", dropErr);
      }

      try {
        const regularIdx = await AppDataSource.query(
          `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND INDEX_NAME = 'IDX_invoice_sales_order'`
        );
        if (!Array.isArray(regularIdx) || regularIdx.length === 0) {
          await AppDataSource.query(`CREATE INDEX \`IDX_invoice_sales_order\` ON \`invoices\` (\`sales_order_id\`)`);
          console.log("✅ Created index IDX_invoice_sales_order on invoices table");
        }
      } catch (idxErr) {
        // index already present or table not ready
      }
    } catch (err) {
      console.warn("[DB] Column/table auto-check failed:", err);
    }
    // startEventReminderCron();
    startTaskTimerCron();
    startSalesOrderItemDueReminderCron();
    // startDailyCalendarSummaryCron();
    // End of Day Reminder removed as per request
    startWeeklyTeamHoursReportCron();
    startDailyAdminBriefCron();
    startWeeklyOverviewCron();
    startDailyUsageAggregationCron();
    startWorkflowTaskRolloverCron();
    startLeaveRerouteCron();
    startXeroTokenRefreshCron();
    startXeroPoInboundPollCron();
    startXeroInvoiceInboundPollCron();
    if (isVendorNdaRequiredEnabled()) {
      assertVendorNdaStorageReady();
      startVendorNdaExpiryCron();
    }
    if (supportChatEnabled) {
      startSupportImapPoller();
    }
    logEmailTransportSummary();
    const { logEmailTestRedirectWarningIfActive } = await import("./config/mailer");
    logEmailTestRedirectWarningIfActive();
    void import("./services/emailPolicy.service").then(
      async ({ ensureEmailPolicySeeded, logPolicyStartup, purgeOldEmailLogs }) => {
        await ensureEmailPolicySeeded();
        await logPolicyStartup();
      await purgeOldEmailLogs();
      // Daily purge of email_log (retention via EMAIL_LOG_RETENTION_DAYS, default 90)
      setInterval(() => {
        void purgeOldEmailLogs();
      }, 24 * 60 * 60 * 1000);
    });
    if (usesResend()) {
      void checkResendHealth().then((health) => {
        if (health.ok) {
          console.log(`[Mail] ${health.message}`);
        } else {
          console.error(`[Mail] ⚠️ ${health.message}`);
        }
      });
    }

    const server = app.listen(PORT, () => {
      console.log(`🚀 Server running at http://localhost:${PORT}`);

      if (isAiEnabled()) {
        setTimeout(async () => {
          console.log("[AI] Warming up Ollama model...");
          try {
            const ready = await ollamaService.warmUp();
            if (ready) {
              console.log("[AI] Ollama model warm and ready.");
            } else {
              console.log("[AI] Warm-up completed but model did not respond.");
            }
          } catch (err: any) {
            console.log("[AI] Warm-up failed (Ollama may not be running):", err?.message || err);
          }
        }, 3000);
      }
    });

    // WS-UPGRADE-ROUTER: each WebSocket goes to one proxy only
    server.on("upgrade", (req, socket, head) => {
      const url = req.url || "";
      if (url.startsWith("/api/support-system")) {
        supportProxy.upgrade?.(req as any, socket as any, head);
      } else if (viteUpgradeProxy) {
        viteUpgradeProxy.upgrade?.(req as any, socket as any, head);
      } else {
        socket.destroy();
      }
    });
  })
  .catch((err) => {
    console.error("❌ DB connection failed:", err);
    process.exit(1);
  });

