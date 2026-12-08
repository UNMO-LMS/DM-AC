import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { XeroConnection } from "../entity/XeroConnection";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { SalesOrder } from "../entity/SalesOrder";
import { Item } from "../entity/Item";
import { getXeroFlagSnapshot } from "../config/xeroFlags";
import { Not, IsNull } from "typeorm";
import { getLastAuthFailure, testXeroConnection, hasLiveXeroOAuth } from "../services/xeroSync.service";
import { Invoice } from "../entity/Invoice";
import { AccountingEntityMap } from "../entity/AccountingEntityMap";

export async function handleXeroStatus(_req: Request, res: Response): Promise<void> {
  try {
    const flags = getXeroFlagSnapshot();

    const connRepo = AppDataSource.getRepository(XeroConnection);
    const connections = await connRepo.find({ order: { id: "ASC" } });
    const oauthLive = await hasLiveXeroOAuth();
    const connectionSummary = connections.map((c) => ({
      id: c.id,
      tenantId: c.tenantId,
      tenantName: c.tenantName,
      hasRefreshToken: Boolean(String(c.refreshToken || "").trim()),
      poInboundLastSyncedAt: c.poInboundLastSyncedAt,
      invoiceInboundLastSyncedAt: c.invoiceInboundLastSyncedAt,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      lastAuthFailure: getLastAuthFailure(c.tenantId),
    }));

    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const itemRepo = AppDataSource.getRepository(Item);
    const invRepo = AppDataSource.getRepository(Invoice);
    const mapRepo = AppDataSource.getRepository(AccountingEntityMap);

    const [poTotal, poLinked, soTotal, soLinked, itemTotal, itemLinked, invTotal, invLinked, vendorMaps, customerMaps] =
      await Promise.all([
        poRepo.count(),
        poRepo.count({ where: { xeroPoId: Not(IsNull()) } }),
        soRepo.count(),
        soRepo.count({ where: { xeroInvoiceId: Not(IsNull()) } }),
        itemRepo.count(),
        itemRepo.count({ where: { xeroItemId: Not(IsNull()) } }),
        invRepo.count(),
        invRepo.count({ where: { xeroInvoiceId: Not(IsNull()) } }),
        mapRepo.count({ where: { provider: "xero", entityType: "vendor" } }),
        mapRepo.count({ where: { provider: "xero", entityType: "customer" } }),
      ]);

    res.json({
      ok: true,
      flags,
      oauthLive,
      /** Entity Xero IDs / maps are never cleared by OAuth disconnect — only by explicit Remove mapping. */
      entityLinksPreserved: true,
      connections: connectionSummary,
      counts: {
        purchaseOrders: { total: poTotal, linkedToXero: poLinked },
        salesOrders: { total: soTotal, linkedToXero: soLinked },
        invoices: { total: invTotal, linkedToXero: invLinked },
        items: { total: itemTotal, linkedToXero: itemLinked },
        vendors: { linkedToXero: vendorMaps },
        customers: { linkedToXero: customerMaps },
      },
      envHints: {
        hasClientId: Boolean((process.env.XERO_CLIENT_ID || "").trim()),
        hasClientSecret: Boolean((process.env.XERO_CLIENT_SECRET || "").trim()),
        hasRedirectUri: Boolean((process.env.XERO_OAUTH_REDIRECT_URI || "").trim()),
        hasWebhookKey: Boolean((process.env.XERO_WEBHOOK_KEY || "").trim()),
        skipWebhookVerify: process.env.SKIP_XERO_WEBHOOK_VERIFY === "true",
        defaultPoAccountCode: Boolean((process.env.XERO_DEFAULT_PO_ACCOUNT_CODE || "").trim()),
        defaultSoAccountCode: Boolean((process.env.XERO_DEFAULT_SO_ACCOUNT_CODE || "").trim()),
        logLevel: (process.env.XERO_SYNC_LOG_LEVEL || "info").toLowerCase(),
        poInboundPollCron: (process.env.XERO_PO_INBOUND_POLL_CRON || "*/30 * * * *").trim(),
        poInboundPollLookbackHours: Number(process.env.XERO_PO_INBOUND_POLL_LOOKBACK_HOURS || 168),
        invoiceInboundPollCron: (process.env.XERO_INVOICE_INBOUND_POLL_CRON || "*/30 * * * *").trim(),
        invoiceInboundPollLookbackHours: Number(process.env.XERO_INVOICE_INBOUND_POLL_LOOKBACK_HOURS || 168),
      },
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to build Xero status" });
  }
}

export async function handleXeroTestConnection(req: Request, res: Response): Promise<void> {
  try {
    const connRepo = AppDataSource.getRepository(XeroConnection);
    const requestedTenantId = String((req.body?.tenantId ?? req.query?.tenantId ?? "")).trim();
    let tenantId = requestedTenantId;
    if (!tenantId) {
      const first = await connRepo.find({ order: { id: "ASC" }, take: 1 });
      tenantId = first[0]?.tenantId?.trim() || "";
    }
    if (!tenantId) {
      res.status(400).json({ ok: false, error: "No Xero tenant configured. Run OAuth connect first." });
      return;
    }

    const result = await testXeroConnection(tenantId);
    res.status(result.ok ? 200 : 502).json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "test-connection failed" });
  }
}
