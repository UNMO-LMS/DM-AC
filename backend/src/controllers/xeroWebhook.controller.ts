import { Request, Response } from "express";
import { verifyWebhookSignature, parseWebhookPayload } from "../services/xeroWebhook.service";
import { syncPurchaseOrderFromXero, syncInvoiceFromXero } from "../services/xeroSync.service";
import { log } from "../services/xeroLogger";
import {
  isXeroEnabled,
  isInboundXeroPurchaseOrderEnabled,
  isInboundXeroInvoiceEnabled,
} from "../config/xeroFlags";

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

export function handleWebhookGet(req: Request, res: Response): void {
  log({ level: "info", component: "xero-webhook", action: "webhook_received", reason: "GET", extra: { query: req.query } });
  res.status(200).send("OK");
}

export function handleWebhookPost(req: Request, res: Response): void {
  const rawBody: Buffer | undefined = req.body;
  if (!rawBody || !Buffer.isBuffer(rawBody)) {
    log({ level: "warn", component: "xero-webhook", action: "error", reason: "invalid_body" });
    res.status(400).json({ error: "Invalid body" });
    return;
  }

  const signature = req.headers["x-xero-signature"] as string | undefined;
  if (!verifyWebhookSignature(rawBody, signature)) {
    log({ level: "warn", component: "xero-webhook", action: "error", reason: "invalid_signature" });
    res.status(401).send();
    return;
  }

  res.status(200).send();

  if (!isXeroEnabled()) {
    log({ level: "info", component: "xero-webhook", action: "skip", reason: "integration_master_disabled" });
    return;
  }

  const events = parseWebhookPayload(rawBody);
  if (events.length > 0) {
    log({ level: "info", component: "xero-webhook", action: "webhook_received", reason: "POST", extra: { eventCount: events.length } });
  }

  const byTenant = new Map<string, typeof events>();
  for (const event of events) {
    const tid = String(event.tenantId).trim();
    const list = byTenant.get(tid) || [];
    list.push(event);
    byTenant.set(tid, list);
  }

  for (const [tenantId, tenantEvents] of byTenant) {
    const counters = newCounters();
    const batchStart = Date.now();
    const pending: Promise<void>[] = [];

    for (const event of tenantEvents) {
      const entityId = String(event.resourceId).trim();
      const category = String(event.eventCategory || "").toUpperCase();
      const eventType = String(event.eventType || "").toUpperCase();

      if (eventType === "DELETE") {
        counters.skippedOther++;
        log({ level: "info", component: "xero-webhook", tenantId, xeroEntityId: entityId, action: "skip", reason: "delete_not_auto_applied" });
        continue;
      }

      if (category === "PURCHASEORDER" && (eventType === "CREATE" || eventType === "UPDATE")) {
        counters.fetched++;
        if (!isInboundXeroPurchaseOrderEnabled()) {
          counters.skippedDisabled++;
          continue;
        }
        pending.push(
          syncPurchaseOrderFromXero(tenantId, entityId)
            .then((r: SyncResult) => tallyResult(counters, eventType, r, tenantId, entityId))
            .catch((err) => { counters.errors++; logDispatchError(tenantId, entityId, err); })
        );
        continue;
      }

      if (category === "INVOICE" && (eventType === "CREATE" || eventType === "UPDATE")) {
        counters.fetched++;
        if (!isInboundXeroInvoiceEnabled()) {
          counters.skippedDisabled++;
          continue;
        }
        pending.push(
          syncInvoiceFromXero(tenantId, entityId)
            .then((r: SyncResult) => tallyResult(counters, eventType, r, tenantId, entityId))
            .catch((err) => { counters.errors++; logDispatchError(tenantId, entityId, err); })
        );
        continue;
      }

      counters.unsupported++;
    }

    Promise.allSettled(pending).then(() => {
      log({
        level: counters.errors > 0 ? "warn" : "info",
        component: "xero-webhook",
        tenantId,
        action: "webhook_result",
        reason: "batch_summary",
        durationMs: Date.now() - batchStart,
        extra: { ...counters, totalEntities: tenantEvents.length },
      });
    });
  }
}

function tallyResult(
  counters: BatchCounters,
  op: string,
  result: SyncResult,
  tenantId: string,
  entityId: string,
): void {
  if (result?.skipped) counters.skippedDisabled++;
  else if (!result?.ok) counters.errors++;
  else if (op === "CREATE") counters.created++;
  else counters.updated++;

  log({
    level: result?.ok ? "info" : "error",
    component: "xero-webhook",
    tenantId,
    xeroEntityId: entityId,
    action: "webhook_result",
    reason: result?.skipped ? "skipped" : result?.ok ? "ok" : "failed",
    errorMessage: result?.error,
  });
}

function logDispatchError(tenantId: string, entityId: string, err: unknown): void {
  log({
    level: "error",
    component: "xero-webhook",
    tenantId,
    xeroEntityId: entityId,
    action: "webhook_result",
    reason: "exception",
    errorMessage: err instanceof Error ? err.message : String(err),
    errorStack: err instanceof Error ? err.stack : undefined,
  });
}
