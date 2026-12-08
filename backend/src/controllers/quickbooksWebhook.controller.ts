import { Request, Response } from "express";
import { verifyWebhookSignature, parseWebhookPayload } from "../services/quickbooksWebhook.service";
import {
  syncPurchaseOrderFromQuickBooks,
  syncInvoiceFromQuickBooks,
} from "../services/quickbooksSync.service";
import { log } from "../services/quickbooksLogger";
import {
  isQuickBooksEnabled,
  isInboundPurchaseOrderEnabled,
  isInboundInvoiceEnabled,
} from "../config/quickbooksFlags";

type SyncResult = { ok: boolean; skipped?: boolean; error?: string } & Record<string, unknown>;

interface BatchCounters {
  fetched: number;
  created: number;
  updated: number;
  skippedDisabled: number;
  skippedOther: number;
  errors: number;
  unsupported: number;
}

function newCounters(): BatchCounters {
  return { fetched: 0, created: 0, updated: 0, skippedDisabled: 0, skippedOther: 0, errors: 0, unsupported: 0 };
}

/**
 * GET /api/integrations/quickbooks/webhook
 */
export function handleWebhookGet(req: Request, res: Response): void {
  log({ level: "info", component: "qb-webhook", action: "webhook_received", reason: "GET", extra: { query: req.query } });
  res.status(200).send("OK");
}

/**
 * POST /api/integrations/quickbooks/webhook
 */
export function handleWebhookPost(req: Request, res: Response): void {
  const rawBody: Buffer | undefined = req.body;
  if (!rawBody || !Buffer.isBuffer(rawBody)) {
    log({ level: "warn", component: "qb-webhook", action: "error", reason: "invalid_body" });
    res.status(400).json({ error: "Invalid body" });
    return;
  }
  const signature = req.headers["intuit-signature"] as string | undefined;
  if (!verifyWebhookSignature(rawBody, signature)) {
    log({ level: "warn", component: "qb-webhook", action: "error", reason: "invalid_signature" });
    res.status(401).json({ error: "Invalid signature" });
    return;
  }
  // Always ACK quickly so Intuit does not retry; processing happens async below.
  res.status(200).send("OK");

  // If the master flag is off, acknowledge & record but do nothing.
  if (!isQuickBooksEnabled()) {
    log({ level: "info", component: "qb-webhook", action: "skip", reason: "integration_master_disabled" });
    return;
  }

  const events = parseWebhookPayload(rawBody);
  if (events.length > 0) {
    log({ level: "info", component: "qb-webhook", action: "webhook_received", reason: "POST", extra: { eventCount: events.length } });
  }

  for (const { realmId, entities } of events) {
    const normalizedRealmId = String(realmId).trim();
    const counters = newCounters();
    const batchStart = Date.now();
    const pending: Promise<void>[] = [];

    for (const entity of entities) {
      const entityId = String(entity.id).trim();
      const op = entity.operation;

      if (entity.name === "PurchaseOrder" && (op === "Create" || op === "Update")) {
        counters.fetched++;
        if (!isInboundPurchaseOrderEnabled()) {
          counters.skippedDisabled++;
          log({ level: "info", component: "qb-webhook", realmId: normalizedRealmId, qbEntityId: entityId, action: "skip", reason: "po_inbound_disabled" });
          continue;
        }
        log({ level: "info", component: "qb-webhook", realmId: normalizedRealmId, qbEntityId: entityId, action: "webhook_dispatched", reason: `PurchaseOrder.${op}` });
        pending.push(
          syncPurchaseOrderFromQuickBooks(normalizedRealmId, entityId)
            .then((r: SyncResult) => tallyResult(counters, op, r, "qb-webhook", normalizedRealmId, entityId))
            .catch((err) => { counters.errors++; logDispatchError("qb-webhook", normalizedRealmId, entityId, err); })
        );
        continue;
      }

      // QuickBooks Online does not emit webhooks for `SalesOrder`. Any
      // SalesOrder event we receive is logged and skipped so operators can
      // see it, but it never drives MRP writes.
      if (entity.name === "SalesOrder") {
        counters.skippedOther++;
        log({ level: "info", component: "qb-webhook", realmId: normalizedRealmId, qbEntityId: entityId, action: "skip", reason: "salesorder_not_supported_by_qb_webhooks" });
        continue;
      }

      // Invoice is the single source of truth for QuickBooks sales data in
      // MRP. Sales Orders are converted to Invoices in QuickBooks, and the
      // Invoice webhook drives an upsert straight into `sales_orders`.
      if (entity.name === "Invoice" && (op === "Create" || op === "Update")) {
        counters.fetched++;
        if (!isInboundInvoiceEnabled()) {
          counters.skippedDisabled++;
          log({ level: "info", component: "qb-webhook", realmId: normalizedRealmId, qbEntityId: entityId, action: "skip", reason: "invoice_inbound_disabled" });
          continue;
        }
        log({ level: "info", component: "qb-webhook", realmId: normalizedRealmId, qbEntityId: entityId, action: "webhook_dispatched", reason: `Invoice.${op}` });
        pending.push(
          syncInvoiceFromQuickBooks(normalizedRealmId, entityId)
            .then((r: SyncResult) => tallyResult(counters, op, r, "qb-webhook", normalizedRealmId, entityId))
            .catch((err) => { counters.errors++; logDispatchError("qb-webhook", normalizedRealmId, entityId, err); })
        );
        continue;
      }

      // Invoice deletes / voids: log but do not hard-delete MRP rows — the
      // business decision (cancel vs keep) is surfaced via logs only.
      if (entity.name === "Invoice" && (op === "Delete" || op === "Void" || op === "Merge")) {
        counters.skippedOther++;
        log({ level: "info", component: "qb-webhook", realmId: normalizedRealmId, qbEntityId: entityId, action: "skip", reason: `invoice_${String(op).toLowerCase()}_not_auto_applied` });
        continue;
      }

      counters.unsupported++;
    }

    // Summary: fires once per realm after all dispatched entities settle.
    Promise.allSettled(pending).then(() => {
      log({
        level: counters.errors > 0 ? "warn" : "info",
        component: "qb-webhook",
        realmId: normalizedRealmId,
        action: "webhook_result",
        reason: "batch_summary",
        durationMs: Date.now() - batchStart,
        extra: { ...counters, totalEntities: entities.length },
      });
    });
  }
}

function tallyResult(
  counters: BatchCounters,
  op: "Create" | "Update",
  result: SyncResult,
  component: "qb-webhook",
  realmId: string,
  entityId: string,
): void {
  if (result?.skipped) counters.skippedDisabled++;
  else if (!result?.ok) counters.errors++;
  else if (op === "Create") counters.created++;
  else counters.updated++;

  log({
    level: result?.ok ? "info" : "error",
    component,
    realmId,
    qbEntityId: entityId,
    action: "webhook_result",
    reason: result?.skipped ? "skipped" : result?.ok ? "ok" : "failed",
    errorMessage: result?.error,
  });
}

function logDispatchError(component: "qb-webhook", realmId: string, entityId: string, err: unknown): void {
  log({
    level: "error",
    component,
    realmId,
    qbEntityId: entityId,
    action: "webhook_result",
    reason: "exception",
    errorMessage: err instanceof Error ? err.message : String(err),
    errorStack: err instanceof Error ? err.stack : undefined,
  });
}
