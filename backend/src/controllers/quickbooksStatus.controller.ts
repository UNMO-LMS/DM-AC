import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { QuickBooksConnection } from "../entity/QuickBooksConnection";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { SalesOrder } from "../entity/SalesOrder";
import { Item } from "../entity/Item";
import { getQuickBooksFlagSnapshot } from "../config/quickbooksFlags";
import { Not, IsNull } from "typeorm";
import { backfillQuickBooksInvoices, getLastAuthFailure, testQuickBooksConnection } from "../services/quickbooksSync.service";

/**
 * GET /api/integrations/quickbooks/status
 *
 * Read-only dashboard endpoint for the QuickBooks integration. Reports:
 *   - current feature-flag state (master + per-flow)
 *   - connected QB realm(s) + company name (no tokens leaked)
 *   - counts of MRP rows linked to QB (POs / SOs / Items)
 *
 * Safe to call at any time: it never contacts QuickBooks and performs no
 * write operations. Use it to validate a deploy before flipping flags ON.
 */
export async function handleQuickBooksStatus(_req: Request, res: Response): Promise<void> {
  try {
    const flags = getQuickBooksFlagSnapshot();

    const connRepo = AppDataSource.getRepository(QuickBooksConnection);
    const connections = await connRepo.find({ order: { id: "ASC" } });
    const connectionSummary = connections.map((c) => ({
      id: c.id,
      realmId: c.realmId,
      companyName: c.companyName,
      hasRefreshToken: Boolean(c.refreshToken),
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      lastAuthFailure: getLastAuthFailure(c.realmId),
    }));

    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const itemRepo = AppDataSource.getRepository(Item);

    const [
      poTotal,
      poLinked,
      soTotal,
      soLinked,
      itemTotal,
      itemLinked,
    ] = await Promise.all([
      poRepo.count(),
      poRepo.count({ where: { quickbooksPoId: Not(IsNull()) } }),
      soRepo.count(),
      soRepo.count({ where: { quickbooksSalesOrderId: Not(IsNull()) } }),
      itemRepo.count(),
      itemRepo.count({ where: { quickbooksItemId: Not(IsNull()) } }),
    ]);

    res.json({
      ok: true,
      flags,
      connections: connectionSummary,
      counts: {
        purchaseOrders: { total: poTotal, linkedToQuickBooks: poLinked },
        salesOrders: { total: soTotal, linkedToQuickBooks: soLinked },
        items: { total: itemTotal, linkedToQuickBooks: itemLinked },
      },
      // Echo env hints that influence behavior (no secrets returned).
      envHints: {
        hasClientId: Boolean((process.env.QUICKBOOKS_CLIENT_ID || "").trim()),
        hasClientSecret: Boolean((process.env.QUICKBOOKS_CLIENT_SECRET || "").trim()),
        hasRedirectUri: Boolean((process.env.QUICKBOOKS_OAUTH_REDIRECT_URI || "").trim()),
        hasWebhookVerifier: Boolean((process.env.QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN || "").trim()),
        skipWebhookVerify: process.env.SKIP_QB_WEBHOOK_VERIFY === "true",
        defaultPoExpenseAccountId: Boolean((process.env.QUICKBOOKS_DEFAULT_PO_EXPENSE_ACCOUNT_ID || "").trim()),
        defaultSoItemId: Boolean((process.env.QUICKBOOKS_DEFAULT_SO_ITEM_ID || "").trim()),
        logLevel: (process.env.QUICKBOOKS_PO_SYNC_LOG_LEVEL || "info").toLowerCase(),
      },
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to build QuickBooks status" });
  }
}

/**
 * POST /api/integrations/quickbooks/test-connection
 *
 * Forces a token refresh against Intuit's OAuth endpoint and reports the
 * exact outcome — including the real Intuit error code (`invalid_grant`,
 * `unauthorized_client`, etc.) when it fails. Does NOT call the QuickBooks
 * REST API and does NOT write business data, so it's safe to invoke at any
 * time, regardless of the integration flag state.
 *
 * Body (optional): { realmId: string } — defaults to the first connected realm.
 */
export async function handleQuickBooksTestConnection(req: Request, res: Response): Promise<void> {
  try {
    const connRepo = AppDataSource.getRepository(QuickBooksConnection);
    const requestedRealmId = String((req.body?.realmId ?? req.query?.realmId ?? "")).trim();
    let realmId = requestedRealmId;
    if (!realmId) {
      const first = await connRepo.find({ order: { id: "ASC" }, take: 1 });
      realmId = first[0]?.realmId?.trim() || "";
    }
    if (!realmId) {
      res.status(400).json({ ok: false, error: "No QuickBooks realm configured. Run OAuth connect first." });
      return;
    }

    const result = await testQuickBooksConnection(realmId);
    res.status(result.ok ? 200 : 502).json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "test-connection failed" });
  }
}

/**
 * POST /api/integrations/quickbooks/backfill-invoices
 *
 * Imports historical QuickBooks Invoices (last N months) into MRP by calling
 * the same Invoice-first upsert used by webhooks. Safe for existing MRP Sales
 * Orders: it never matches by doc number/customer and only creates new rows
 * (or updates already-imported invoice-linked rows).
 *
 * Body: { months?: number, realmId?: string }
 */
export async function handleQuickBooksBackfillInvoices(req: Request, res: Response): Promise<void> {
  try {
    const connRepo = AppDataSource.getRepository(QuickBooksConnection);
    const requestedRealmId = String((req.body?.realmId ?? req.query?.realmId ?? "")).trim();
    let realmId = requestedRealmId;
    if (!realmId) {
      const first = await connRepo.find({ order: { id: "ASC" }, take: 1 });
      realmId = first[0]?.realmId?.trim() || "";
    }
    if (!realmId) {
      res.status(400).json({ ok: false, error: "No QuickBooks realm configured. Run OAuth connect first." });
      return;
    }
    const months = Number(req.body?.months ?? req.query?.months ?? 8);
    const result = await backfillQuickBooksInvoices(realmId, months);
    res.status(result.ok ? 200 : 502).json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "backfill-invoices failed" });
  }
}
