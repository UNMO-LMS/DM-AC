import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { Vendor } from "../entity/Vendor";
import { Customer } from "../entity/Customer";
import { Item } from "../entity/Item";
import { QuickBooksConnection } from "../entity/QuickBooksConnection";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { IsNull } from "typeorm";
import { log } from "./quickbooksLogger";
import {
  isInboundPurchaseOrderEnabled,
  isInboundSalesOrderEnabled,
  isInboundInvoiceEnabled,
  isOutboundPurchaseOrderEnabled,
  isOutboundSalesOrderEnabled,
} from "../config/quickbooksFlags";
import { lookupMappedExternalId, lookupMappedMrpId, confirmAccountingMapping, nextHumanVendorCode, nextHumanCustomerCode } from "./accountingMapping.service";

/**
 * In-process mutex keyed by the QuickBooks entity id to prevent concurrent
 * webhook deliveries for the same PO/SO from racing into two new MRP rows.
 * Multi-node deployments still rely on the DB unique index
 * (quickbooks_realm_id, quickbooks_po_id) for cross-process safety; the
 * service layer catches the resulting unique-violation and retries the
 * matching pass.
 */
const inflightSyncs = new Map<string, Promise<unknown>>();
async function withInflightLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflightSyncs.get(key);
  if (existing) {
    try { await existing; } catch { /* ignore; we still want to run our own sync */ }
  }
  const run = (async () => fn())();
  inflightSyncs.set(key, run);
  try {
    return await run;
  } finally {
    if (inflightSyncs.get(key) === run) inflightSyncs.delete(key);
  }
}

function isUniqueViolation(err: any): boolean {
  if (!err) return false;
  const code = err.code || err.driverError?.code;
  return code === "ER_DUP_ENTRY" || code === "SQLITE_CONSTRAINT" || code === "23505";
}

const QB_CLIENT_ID = process.env.QUICKBOOKS_CLIENT_ID || "";
const QB_CLIENT_SECRET = process.env.QUICKBOOKS_CLIENT_SECRET || "";
const QB_REALM_ID_ENV = process.env.QUICKBOOKS_REALM_ID || "";
const QB_REFRESH_TOKEN_ENV = process.env.QUICKBOOKS_REFRESH_TOKEN || "";
const QB_MINOR_VERSION = "65";

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

/**
 * Last failure per realm from `getAccessToken`. Exposed via
 * `getLastAuthFailure` so the /status endpoint can surface the real Intuit
 * error reason instead of the generic "no_token" string.
 */
export interface QuickBooksAuthFailure {
  realmId: string;
  reason: string;
  status?: number;
  intuitError?: string;
  intuitErrorDescription?: string;
  at: string;
}
const lastAuthFailures = new Map<string, QuickBooksAuthFailure>();

export function getLastAuthFailure(realmId: string): QuickBooksAuthFailure | null {
  return lastAuthFailures.get(String(realmId).trim()) || null;
}

function recordAuthFailure(realmId: string, reason: string, extra?: Partial<QuickBooksAuthFailure>): void {
  lastAuthFailures.set(String(realmId).trim(), {
    realmId: String(realmId).trim(),
    reason,
    at: new Date().toISOString(),
    ...extra,
  });
}

function clearAuthFailure(realmId: string): void {
  lastAuthFailures.delete(String(realmId).trim());
}

/** Return an 8-char preview of a token so we can confirm which one is in play without leaking it. */
function tokenPreview(token: string | null | undefined): string {
  if (!token) return "<empty>";
  const trimmed = String(token).trim();
  if (trimmed.length <= 10) return `${trimmed.length}:<short>`;
  return `${trimmed.length}:${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;
}

// ---------------------------------------------------------------------------
// Realm + Token helpers
// ---------------------------------------------------------------------------

export async function getPrimaryQuickBooksRealmId(): Promise<string | null> {
  const env = QB_REALM_ID_ENV.trim();
  if (env) return env;
  const repo = AppDataSource.getRepository(QuickBooksConnection);
  const conn = await repo.find({ take: 1, order: { id: "ASC" } });
  return conn[0]?.realmId?.trim() || null;
}

async function getRefreshTokenForRealm(realmId: string): Promise<string | null> {
  const normalizedRealmId = String(realmId).trim();
  const repo = AppDataSource.getRepository(QuickBooksConnection);
  const one = await repo.findOne({ where: { realmId: normalizedRealmId } });
  if (one?.refreshToken) return one.refreshToken;
  if (normalizedRealmId === QB_REALM_ID_ENV.trim() && QB_REFRESH_TOKEN_ENV) return QB_REFRESH_TOKEN_ENV;
  return null;
}

/**
 * Persist a rotated refresh token returned by Intuit.
 *
 * **Critical:** QuickBooks Online rotates the refresh_token on every
 * successful refresh. If we keep using the original stored token, Intuit will
 * eventually reject it with `invalid_grant` and the integration dies silently
 * (surfaced as `no_token`). Always save the new one immediately.
 */
async function persistRotatedRefreshToken(realmId: string, newRefreshToken: string): Promise<void> {
  const normalizedRealmId = String(realmId).trim();
  const repo = AppDataSource.getRepository(QuickBooksConnection);
  const existing = await repo.findOne({ where: { realmId: normalizedRealmId } });
  if (existing) {
    if (existing.refreshToken !== newRefreshToken) {
      existing.refreshToken = newRefreshToken;
      await repo.save(existing);
      log({ level: "info", component: "qb-webhook", realmId: normalizedRealmId, action: "update", reason: "refresh_token_rotated", extra: { tokenPreview: tokenPreview(newRefreshToken) } });
    }
  } else {
    await repo.save(repo.create({ realmId: normalizedRealmId, refreshToken: newRefreshToken, companyName: null }));
    log({ level: "info", component: "qb-webhook", realmId: normalizedRealmId, action: "create", reason: "refresh_token_rotated_new_row", extra: { tokenPreview: tokenPreview(newRefreshToken) } });
  }
}

async function getAccessToken(realmId: string): Promise<string | null> {
  const normalizedRealmId = String(realmId).trim();

  if (!QB_CLIENT_ID || !QB_CLIENT_SECRET) {
    recordAuthFailure(normalizedRealmId, "missing_client_credentials");
    log({ level: "error", component: "qb-webhook", realmId: normalizedRealmId, action: "error", reason: "missing_client_credentials", errorMessage: "QUICKBOOKS_CLIENT_ID or QUICKBOOKS_CLIENT_SECRET not set" });
    return null;
  }

  const refreshToken = await getRefreshTokenForRealm(normalizedRealmId);
  if (!refreshToken) {
    recordAuthFailure(normalizedRealmId, "missing_refresh_token");
    log({ level: "error", component: "qb-webhook", realmId: normalizedRealmId, action: "error", reason: "missing_refresh_token", errorMessage: "No refresh_token found in quickbooks_connections for this realm (OAuth connect needed)" });
    return null;
  }

  const cached = tokenCache.get(normalizedRealmId);
  if (cached && cached.expiresAt > Date.now() + 60000) return cached.token;

  const url = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
  const auth = Buffer.from(`${QB_CLIENT_ID}:${QB_CLIENT_SECRET}`).toString("base64");

  let res: Response;
  let rawBody = "";
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        Authorization: `Basic ${auth}`,
      },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
    });
    rawBody = await res.text();
  } catch (err: any) {
    recordAuthFailure(normalizedRealmId, "network_error", { intuitErrorDescription: err?.message });
    log({ level: "error", component: "qb-webhook", realmId: normalizedRealmId, action: "error", reason: "token_network_error", errorMessage: err?.message, errorStack: err?.stack });
    return null;
  }

  if (!res.ok) {
    // Parse Intuit's structured error: {"error":"invalid_grant","error_description":"..."}
    let intuitError: string | undefined;
    let intuitErrorDescription: string | undefined;
    try {
      const parsed = JSON.parse(rawBody) as { error?: string; error_description?: string };
      intuitError = parsed.error;
      intuitErrorDescription = parsed.error_description;
    } catch { /* non-JSON body; fall back to raw */ }

    recordAuthFailure(normalizedRealmId, "token_refresh_failed", {
      status: res.status,
      intuitError,
      intuitErrorDescription,
    });

    log({
      level: "error",
      component: "qb-webhook",
      realmId: normalizedRealmId,
      action: "error",
      reason: "token_refresh_failed",
      errorMessage: `Intuit token endpoint returned ${res.status}: ${intuitError || "unknown"}`,
      extra: {
        status: res.status,
        intuitError,
        intuitErrorDescription,
        rawBody: rawBody.slice(0, 500),
        usedRefreshTokenPreview: tokenPreview(refreshToken),
        clientIdPreview: tokenPreview(QB_CLIENT_ID),
      },
    });

    // If the refresh token is revoked / expired, purge the cache so we don't
    // keep trying the same bad token inside the 60s cache window.
    if (intuitError === "invalid_grant" || res.status === 400 || res.status === 401) {
      tokenCache.delete(normalizedRealmId);
    }
    return null;
  }

  let data: { access_token?: string; expires_in?: number; refresh_token?: string; x_refresh_token_expires_in?: number };
  try {
    data = JSON.parse(rawBody);
  } catch (err: any) {
    recordAuthFailure(normalizedRealmId, "token_response_not_json", { intuitErrorDescription: err?.message });
    log({ level: "error", component: "qb-webhook", realmId: normalizedRealmId, action: "error", reason: "token_response_not_json", errorMessage: err?.message, extra: { rawBody: rawBody.slice(0, 500) } });
    return null;
  }

  if (!data.access_token) {
    recordAuthFailure(normalizedRealmId, "token_response_missing_access_token");
    log({ level: "error", component: "qb-webhook", realmId: normalizedRealmId, action: "error", reason: "token_response_missing_access_token", extra: { rawBody: rawBody.slice(0, 500) } });
    return null;
  }

  // Persist the rotated refresh token BEFORE returning, so concurrent callers
  // pick up the new one.
  if (data.refresh_token && data.refresh_token !== refreshToken) {
    try {
      await persistRotatedRefreshToken(normalizedRealmId, data.refresh_token);
    } catch (err: any) {
      // Failure to persist is serious (next refresh will use the old token and
      // eventually fail invalid_grant) but should not block this call.
      log({ level: "error", component: "qb-webhook", realmId: normalizedRealmId, action: "error", reason: "refresh_token_persist_failed", errorMessage: err?.message, errorStack: err?.stack });
    }
  }

  tokenCache.set(normalizedRealmId, {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  });
  clearAuthFailure(normalizedRealmId);
  log({ level: "info", component: "qb-webhook", realmId: normalizedRealmId, action: "fetch", reason: "token_refresh_ok", extra: { expiresInSeconds: data.expires_in, rotated: Boolean(data.refresh_token && data.refresh_token !== refreshToken) } });
  return data.access_token;
}

/**
 * Public helper so the read-only `/status` endpoint can force a token refresh
 * and report the outcome (never calls the QB REST API; only hits the OAuth
 * token endpoint). Always safe to call — does not write business data.
 */
export async function testQuickBooksConnection(realmId: string): Promise<{
  ok: boolean;
  realmId: string;
  error?: QuickBooksAuthFailure | null;
}> {
  const normalizedRealmId = String(realmId).trim();
  // Bypass the 60s access-token cache so operators always see a fresh result.
  tokenCache.delete(normalizedRealmId);
  const token = await getAccessToken(normalizedRealmId);
  if (token) {
    return { ok: true, realmId: normalizedRealmId };
  }
  return { ok: false, realmId: normalizedRealmId, error: getLastAuthFailure(normalizedRealmId) };
}

// ---------------------------------------------------------------------------
// QB REST helpers
// ---------------------------------------------------------------------------

function qbUrl(realmId: string, path: string): string {
  return `https://quickbooks.api.intuit.com/v3/company/${realmId}/${path}?minorversion=${QB_MINOR_VERSION}`;
}

async function qbGet(accessToken: string, realmId: string, path: string): Promise<any | null> {
  const url = qbUrl(realmId, path);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } });
  const rawBody = await res.text();
  if (!res.ok) return null;
  try { return JSON.parse(rawBody); } catch { return null; }
}

async function qbPostJson(realmId: string, accessToken: string, path: string, body: unknown): Promise<{ ok: boolean; json?: any; text?: string; status: number }> {
  const url = qbUrl(realmId, path);
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: any;
  try { json = JSON.parse(text); } catch { json = undefined; }
  return { ok: res.ok, json, text, status: res.status };
}

async function fetchPurchaseOrderFromQB(accessToken: string, realmId: string, poId: string): Promise<any | null> {
  const json = await qbGet(accessToken, realmId, `purchaseorder/${poId}`);
  return json?.QueryResponse?.PurchaseOrder?.[0] || json?.PurchaseOrder || null;
}

async function fetchSalesOrderFromQB(accessToken: string, realmId: string, soId: string): Promise<any | null> {
  const json = await qbGet(accessToken, realmId, `salesorder/${soId}`);
  return json?.QueryResponse?.SalesOrder?.[0] || json?.SalesOrder || null;
}

async function fetchInvoiceFromQB(accessToken: string, realmId: string, invoiceId: string): Promise<any | null> {
  const json = await qbGet(accessToken, realmId, `invoice/${invoiceId}`);
  return json?.QueryResponse?.Invoice?.[0] || json?.Invoice || null;
}

type QbQueryResponse<T> = { QueryResponse?: { [key: string]: any; startPosition?: number; maxResults?: number; totalCount?: number } } & T;

async function qbQuery(accessToken: string, realmId: string, query: string): Promise<any | null> {
  const base = `https://quickbooks.api.intuit.com/v3/company/${realmId}/query`;
  const url = `${base}?query=${encodeURIComponent(query)}&minorversion=${QB_MINOR_VERSION}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } });
  const rawBody = await res.text();
  if (!res.ok) {
    log({
      level: "error",
      component: "qb-webhook",
      realmId,
      action: "error",
      reason: "qb_query_failed",
      errorMessage: `QB query failed ${res.status}`,
      extra: { query, rawBody: rawBody.slice(0, 500) },
    });
    return null;
  }
  try {
    return JSON.parse(rawBody) as QbQueryResponse<any>;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Normalize helpers
// ---------------------------------------------------------------------------

export function normalizePoNumberKey(poNumber: string): string {
  return String(poNumber || "").trim().replace(/^PO[#\-]?\s*/i, "").trim();
}

export function poDocNumbersMatch(poNumber: string, docNumber: string | undefined): boolean {
  if (!docNumber) return false;
  const a = normalizePoNumberKey(poNumber);
  const b = String(docNumber).trim();
  return a === b || String(poNumber).trim() === b;
}

export function normalizeSalesOrderNumberKey(soNumber: string): string {
  return String(soNumber || "").trim().replace(/^SO[#\-]?\s*/i, "").trim();
}

export function salesOrderDocNumbersMatch(soNumber: string, docNumber: string | undefined): boolean {
  if (!docNumber) return false;
  const a = normalizeSalesOrderNumberKey(soNumber);
  const b = String(docNumber).trim();
  return a === b || String(soNumber).trim() === b;
}

// ---------------------------------------------------------------------------
// Vendor / Customer resolution
// ---------------------------------------------------------------------------

export async function resolveVendor(qbVendorId: string, qbDisplayName: string): Promise<number | null> {
  const mappedId = await lookupMappedMrpId("quickbooks", "vendor", qbVendorId);
  if (mappedId) return mappedId;

  const repo = AppDataSource.getRepository(Vendor);
  const byCode = await repo.findOne({ where: { vendorCode: `QB-${qbVendorId}` } });
  if (byCode) {
    await confirmAccountingMapping({
      provider: "quickbooks",
      entity_type: "vendor",
      mrp_id: byCode.id,
      mrp_code: byCode.vendorCode,
      mrp_name: byCode.vendorName,
      external_id: qbVendorId,
      external_name: qbDisplayName,
    });
    return byCode.id;
  }
  const byName = await repo.findOne({ where: { vendorName: qbDisplayName } });
  if (byName) {
    await confirmAccountingMapping({
      provider: "quickbooks",
      entity_type: "vendor",
      mrp_id: byName.id,
      mrp_code: byName.vendorCode,
      mrp_name: byName.vendorName,
      external_id: qbVendorId,
      external_name: qbDisplayName,
    });
    return byName.id;
  }
  const created = repo.create({
    vendorCode: await nextHumanVendorCode(),
    vendorName: qbDisplayName || `Vendor ${qbVendorId}`,
    pointOfContact: null, phoneNo: "", emailAddress: null,
    shippingMethod: null, address: null, paymentTerms: null,
    speciality: null, attachments: null, lead_time_days: null,
  });
  await repo.save(created);
  await confirmAccountingMapping({
    provider: "quickbooks",
    entity_type: "vendor",
    mrp_id: created.id,
    mrp_code: created.vendorCode,
    mrp_name: created.vendorName,
    external_id: qbVendorId,
    external_name: qbDisplayName,
  });
  return created.id;
}

export async function resolveCustomer(qbCustomerId: string, qbDisplayName: string): Promise<number | null> {
  const mappedId = await lookupMappedMrpId("quickbooks", "customer", qbCustomerId);
  if (mappedId) return mappedId;

  const repo = AppDataSource.getRepository(Customer);
  const code = `QB-${qbCustomerId}`;
  const byCode = await repo.findOne({ where: { customerCode: code } });
  if (byCode) {
    await confirmAccountingMapping({
      provider: "quickbooks",
      entity_type: "customer",
      mrp_id: byCode.id,
      mrp_code: byCode.customerCode,
      mrp_name: byCode.customerName,
      external_id: qbCustomerId,
      external_name: qbDisplayName,
    });
    return byCode.id;
  }
  const byName = await repo.findOne({ where: { customerName: qbDisplayName } });
  if (byName) {
    await confirmAccountingMapping({
      provider: "quickbooks",
      entity_type: "customer",
      mrp_id: byName.id,
      mrp_code: byName.customerCode,
      mrp_name: byName.customerName,
      external_id: qbCustomerId,
      external_name: qbDisplayName,
    });
    return byName.id;
  }

  const created = repo.create({
    customerCode: await nextHumanCustomerCode(),
    customerName: qbDisplayName || `Customer ${qbCustomerId}`,
    phoneNo: "", emailAddress: null, shippingMethod: null, address: null,
    billingAddress: null, shippingAddress: null, paymentTerms: null,
    notes: null, pointsOfContact: null, attachments: null,
  });
  await repo.save(created);
  await confirmAccountingMapping({
    provider: "quickbooks",
    entity_type: "customer",
    mrp_id: created.id,
    mrp_code: created.customerCode,
    mrp_name: created.customerName,
    external_id: qbCustomerId,
    external_name: qbDisplayName,
  });
  return created.id;
}

// ---------------------------------------------------------------------------
// Item resolution (QB ↔ MRP)
// ---------------------------------------------------------------------------

async function fetchAllItemsFromQB(accessToken: string, realmId: string): Promise<any[]> {
  const json = await qbGet(accessToken, realmId, `query?query=${encodeURIComponent("SELECT * FROM Item MAXRESULTS 1000")}`);
  return json?.QueryResponse?.Item || [];
}

export async function resolveQBItemId(
  mrpItemId: number | null | undefined,
  realmId: string,
  accessToken: string
): Promise<string> {
  const fallback = (process.env.QUICKBOOKS_DEFAULT_SO_ITEM_ID || "").trim();
  if (!mrpItemId) {
    log({ level: "debug", component: "qb-item-resolve", realmId, action: "item_resolve", reason: "no_mrp_item_id_using_fallback", qbItemId: fallback });
    return fallback;
  }

  const itemRepo = AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { id: mrpItemId } });
  if (!item) {
    log({ level: "warn", component: "qb-item-resolve", realmId, mrpItemId, action: "item_resolve", reason: "mrp_item_not_found_using_fallback", qbItemId: fallback });
    return fallback;
  }

  const mapped = await lookupMappedExternalId("quickbooks", "item", mrpItemId);
  if (mapped) {
    log({ level: "debug", component: "qb-item-resolve", realmId, mrpItemId, action: "item_resolve", reason: "mapping_table", qbItemId: mapped });
    return mapped;
  }

  if (item.quickbooksItemId) {
    log({ level: "debug", component: "qb-item-resolve", realmId, mrpItemId, action: "item_resolve", reason: "cached_mapping", qbItemId: item.quickbooksItemId });
    return item.quickbooksItemId;
  }

  try {
    const qbItems = await fetchAllItemsFromQB(accessToken, realmId);
    const nameLower = (item.itemName || "").trim().toLowerCase();
    const match = qbItems.find((qb: any) => (qb.Name || "").trim().toLowerCase() === nameLower);
    if (match) {
      await itemRepo.update(mrpItemId, { quickbooksItemId: String(match.Id), quickbooksItemSyncToken: match.SyncToken != null ? String(match.SyncToken) : null });
      log({ level: "info", component: "qb-item-resolve", realmId, mrpItemId, action: "item_resolve", reason: "name_matched", qbItemId: String(match.Id) });
      return String(match.Id);
    }
  } catch (err: any) {
    log({ level: "warn", component: "qb-item-resolve", realmId, mrpItemId, action: "error", errorMessage: err.message, reason: "qb_item_fetch_failed" });
  }

  log({ level: "warn", component: "qb-item-resolve", realmId, mrpItemId, action: "item_resolve", reason: "no_qb_match_found_using_fallback", qbItemId: fallback, extra: { mrpItemName: item.itemName } });
  return fallback;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function generatePoNumber(): string {
  const n = Math.floor(Date.now() / 1000) % 100000;
  return `PO#${String(n).padStart(5, "0")}`;
}

function linkedTxnBestInvoice(so: any): { id: string } | null {
  const list = so?.LinkedTxn;
  if (!Array.isArray(list)) return null;
  let last: { id: string } | null = null;
  for (const t of list) {
    if (String(t?.TxnType || "").toLowerCase() === "invoice" && t.TxnId) {
      last = { id: String(t.TxnId) };
    }
  }
  return last;
}

function parseQbMetadataTime(v: any): Date | null {
  if (!v) return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

function vendorQuickBooksId(vendor: Vendor): string | null {
  const c = (vendor.vendorCode || "").trim();
  return c.toLowerCase().startsWith("qb-") ? c.slice(3).trim() || null : null;
}

function customerQuickBooksId(customer: Customer | null | undefined): string | null {
  if (!customer) return null;
  const m = (customer.customerCode || "").trim().match(/^QB-(\d+)(?:-\d+)?$/i);
  return m ? m[1] : null;
}

async function resolveVendorQuickBooksId(vendorId: number, vendor: Vendor): Promise<string | null> {
  const mapped = await lookupMappedExternalId("quickbooks", "vendor", vendorId);
  if (mapped) return mapped;
  return vendorQuickBooksId(vendor);
}

async function resolveCustomerQuickBooksId(customerId: number, customer: Customer | null | undefined): Promise<string | null> {
  if (!customer) return null;
  const mapped = await lookupMappedExternalId("quickbooks", "customer", customerId);
  if (mapped) return mapped;
  return customerQuickBooksId(customer);
}

// ---------------------------------------------------------------------------
// PO line mapping (inbound)
// ---------------------------------------------------------------------------

function mapQbPoLineItems(qbPo: any, realmId: string, qbPoId: string): Array<{
  item_number: string; item_description: string;
  unit_price: number; order_quantity: number; pieces: number; subtotal: number;
  accounting_code: null; item_notes: null; expected_receive_date: string | null;
  parent_item_id: null; item_id: null;
}> {
  const lineItems = qbPo.Line || [];
  const mapped = lineItems
    .filter((line: any) =>
      line.DetailType === "ItemBasedExpenseLineDetail" ||
      line.DetailType === "AccountBasedExpenseLineDetail" ||
      !line.DetailType
    )
    .map((line: any, idx: number) => {
      const detail = line.ItemBasedExpenseLineDetail || line.AccountBasedExpenseLineDetail || {};
      const qty = line.Qty ?? detail.Qty ?? 1;
      const unitPrice = line.UnitPrice ?? detail.UnitPrice ?? 0;
      const amount = line.Amount ?? qty * unitPrice;

      log({
        level: "debug",
        component: "qb-po-inbound",
        realmId,
        qbEntityId: qbPoId,
        action: "line_map",
        lineIndex: idx,
        lineQty: Number(qty),
        lineAmount: Number(amount),
        qbItemId: detail.ItemRef?.value,
        reason: "processing_line",
      });

      return {
        item_number: line.Description || detail.ItemRef?.name || "Item",
        item_description: line.Description || detail.ItemRef?.name || "Item",
        unit_price: unitPrice,
        order_quantity: qty,
        pieces: Math.round(Number(qty)),
        subtotal: amount,
        accounting_code: null as null,
        item_notes: null as null,
        expected_receive_date: (qbPo.TxnDate as string) || null,
        parent_item_id: null as null,
        item_id: null as null,
      };
    });
  return mapped;
}

async function replacePurchaseOrderLineItems(poId: number, items: ReturnType<typeof mapQbPoLineItems>): Promise<void> {
  const itemRepo = AppDataSource.getRepository(PurchaseOrderItem);
  await itemRepo.delete({ poId });
  for (const it of items) {
    const row = itemRepo.create({
      poId, itemNumber: it.item_number, itemDescription: it.item_description,
      unitPrice: Number(it.unit_price), orderQuantity: Number(it.order_quantity),
      pieces: it.pieces, subtotal: Number(it.subtotal),
      accountingCode: it.accounting_code, itemNotes: it.item_notes,
      expectedReceiveDate: it.expected_receive_date, parentItemId: it.parent_item_id,
      itemId: it.item_id, addToCalendar: 0, calendarEventId: null,
    });
    await itemRepo.save(row);
  }
}

// ---------------------------------------------------------------------------
// PO dedupe (inbound)
// ---------------------------------------------------------------------------

async function findPurchaseOrderForInboundSync(
  normalizedRealmId: string, normalizedPoId: string,
  vendorId: number, docNumber: string | undefined, logStart: number
): Promise<{ po: PurchaseOrder | null; reason: string }> {
  const poRepo = AppDataSource.getRepository(PurchaseOrder);

  const byQbCols = await poRepo.findOne({ where: { quickbooksRealmId: normalizedRealmId, quickbooksPoId: normalizedPoId } });
  if (byQbCols) {
    log({ level: "info", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, mrpEntityId: byQbCols.id, action: "dedupe", reason: "matched_quickbooks_po_id", durationMs: Date.now() - logStart });
    return { po: byQbCols, reason: "matched_quickbooks_po_id" };
  }

  const legacyQuote = await poRepo.findOne({ where: { quoteRef: `QB-${normalizedPoId}` } });
  if (legacyQuote) {
    log({ level: "info", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, mrpEntityId: legacyQuote.id, action: "link", reason: "matched_legacy_quote_ref", durationMs: Date.now() - logStart });
    return { po: legacyQuote, reason: "matched_legacy_quote_ref" };
  }

  if (docNumber) {
    const candidates = await poRepo.find({ where: { vendorId, quickbooksPoId: IsNull() } });
    const matches = candidates.filter((p) => poDocNumbersMatch(p.poNumber, docNumber));
    if (matches.length === 1) {
      log({ level: "info", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, mrpEntityId: matches[0].id, action: "link", reason: "matched_doc_number_and_vendor", durationMs: Date.now() - logStart });
      return { po: matches[0], reason: "matched_doc_number_and_vendor" };
    }
    if (matches.length > 1) {
      log({ level: "warn", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, action: "skip", reason: "LINK_SKIPPED_AMBIGUOUS", errorMessage: `multiple POs match doc ${docNumber} for vendor ${vendorId}`, durationMs: Date.now() - logStart });
      return { po: null, reason: "ambiguous" };
    }
  }

  return { po: null, reason: "not_found" };
}

// ---------------------------------------------------------------------------
// SO line mapping (inbound)
// ---------------------------------------------------------------------------

function mapSalesOrderLineItemsFromQb(qbSo: any, realmId: string, qbSoId: string): Array<{
  itemTitle: string; itemSubtitle: string | null;
  price: number; quantity: number; total: number; itemId: null;
}> {
  const lines = qbSo.Line || [];
  const out: Array<{ itemTitle: string; itemSubtitle: string | null; price: number; quantity: number; total: number; itemId: null }> = [];
  let idx = 0;
  for (const line of lines) {
    if (line.DetailType === "SubTotalLineDetail" || line.DetailType === "DiscountLineDetail") continue;
    if (!line.SalesItemLineDetail && !line.ItemBasedExpenseLineDetail && line.Description) {
      const amt = Number(line.Amount || 0);
      log({ level: "debug", component: "qb-so-inbound", realmId, qbEntityId: qbSoId, action: "line_map", lineIndex: idx, lineQty: 1, lineAmount: amt, reason: "description_only_line" });
      out.push({ itemTitle: line.Description, itemSubtitle: null, price: amt, quantity: 1, total: amt, itemId: null });
      idx++;
      continue;
    }
    if (line.SalesItemLineDetail) {
      const d = line.SalesItemLineDetail;
      const qty = Number(d.Qty ?? line.Qty ?? 1);
      const unit = Number(d.UnitPrice ?? line.UnitPrice ?? 0);
      const total = Number(line.Amount ?? qty * unit);
      const name = d.ItemRef?.name || line.Description || "Item";
      log({ level: "debug", component: "qb-so-inbound", realmId, qbEntityId: qbSoId, action: "line_map", lineIndex: idx, lineQty: qty, lineAmount: total, qbItemId: d.ItemRef?.value, reason: "processing_line" });
      out.push({ itemTitle: name, itemSubtitle: line.Description || null, price: unit, quantity: qty, total, itemId: null });
      idx++;
    }
  }
  return out;
}

async function replaceSalesOrderItemsFromQb(salesOrderId: number, lines: ReturnType<typeof mapSalesOrderLineItemsFromQb>): Promise<void> {
  const itemRepo = AppDataSource.getRepository(SalesOrderItem);
  await itemRepo.createQueryBuilder().delete().where("sales_order_id = :id", { id: salesOrderId }).execute();
  const soRef = { id: salesOrderId } as SalesOrder;
  for (const row of lines) {
    const it = itemRepo.create({
      salesOrder: soRef, itemTitle: row.itemTitle, itemSubtitle: row.itemSubtitle,
      price: row.price, quantity: row.quantity, total: row.total, itemId: row.itemId,
      ordered_date: null, production_due_date: null, ship_by_date: null,
      delivery_due_date: null, estimated_low_priority_date: null, estimated_moderate_priority_date: null,
    });
    await itemRepo.save(it);
  }
}

// ---------------------------------------------------------------------------
// SO dedupe (inbound)
// ---------------------------------------------------------------------------

async function findSalesOrderForInboundSync(
  normalizedRealmId: string, normalizedSoId: string,
  customerId: number, docNumber: string | undefined, logStart: number
): Promise<{ so: SalesOrder | null; reason: string }> {
  const soRepo = AppDataSource.getRepository(SalesOrder);

  const byQb = await soRepo.findOne({ where: { quickbooksRealmId: normalizedRealmId, quickbooksSalesOrderId: normalizedSoId } });
  if (byQb) {
    log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, mrpEntityId: byQb.id, action: "dedupe", reason: "matched_quickbooks_so_id", durationMs: Date.now() - logStart });
    return { so: byQb, reason: "matched_quickbooks_so_id" };
  }

  if (docNumber) {
    const candidates = await soRepo.createQueryBuilder("so")
      .where("so.customer_id = :cid", { cid: customerId })
      .andWhere("so.quickbooks_sales_order_id IS NULL")
      .getMany();
    const matches = candidates.filter((s) => salesOrderDocNumbersMatch(s.sales_order_number, docNumber));
    if (matches.length === 1) {
      log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, mrpEntityId: matches[0].id, action: "link", reason: "matched_doc_number_and_customer", durationMs: Date.now() - logStart });
      return { so: matches[0], reason: "matched_doc_number_and_customer" };
    }
    if (matches.length > 1) {
      log({ level: "warn", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, action: "skip", reason: "LINK_SKIPPED_AMBIGUOUS", errorMessage: `multiple SOs match doc ${docNumber} for customer ${customerId}`, durationMs: Date.now() - logStart });
      return { so: null, reason: "ambiguous" };
    }
  }

  return { so: null, reason: "not_found" };
}

// ---------------------------------------------------------------------------
// INBOUND PO sync
// ---------------------------------------------------------------------------

export async function syncPurchaseOrderFromQuickBooks(
  realmId: string, qbPoId: string
): Promise<{ ok: boolean; mrpPoId?: number; skipped?: boolean; error?: string }> {
  const t0 = Date.now();
  const normalizedRealmId = String(realmId).trim();
  const normalizedPoId = String(qbPoId).trim();

  if (!isInboundPurchaseOrderEnabled()) {
    log({ level: "info", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, action: "skip", reason: "inbound_po_disabled" });
    return { ok: true, skipped: true };
  }

  log({ level: "info", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, action: "fetch", reason: "sync_start" });

  return withInflightLock(`po:${normalizedRealmId}:${normalizedPoId}`, async () => {
  try {
    const token = await getAccessToken(normalizedRealmId);
    if (!token) {
      log({ level: "error", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, action: "error", reason: "no_token", durationMs: Date.now() - t0 });
      return { ok: false, error: "QuickBooks OAuth not configured or token refresh failed" };
    }

    const qbPo = await fetchPurchaseOrderFromQB(token, normalizedRealmId, normalizedPoId);
    if (!qbPo) {
      log({ level: "error", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, action: "error", reason: "fetch_failed", durationMs: Date.now() - t0 });
      return { ok: false, error: "Failed to fetch Purchase Order from QuickBooks" };
    }

    const vendorRef = qbPo.VendorRef;
    const vendorIdQB = vendorRef?.value || "";
    const vendorDisplayName = vendorRef?.name || "";
    if (!vendorIdQB) {
      log({ level: "error", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, action: "error", reason: "no_vendor", durationMs: Date.now() - t0 });
      return { ok: false, error: "QuickBooks PO has no vendor" };
    }

    const vendorId = await resolveVendor(vendorIdQB, vendorDisplayName);
    if (!vendorId) {
      log({ level: "error", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, action: "error", reason: "vendor_resolve_failed", durationMs: Date.now() - t0 });
      return { ok: false, error: "Could not resolve or create vendor" };
    }

    const items = mapQbPoLineItems(qbPo, normalizedRealmId, normalizedPoId);
    if (items.length === 0) {
      log({ level: "warn", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, action: "skip", reason: "no_line_items", durationMs: Date.now() - t0 });
      return { ok: false, error: "QuickBooks PO has no line items" };
    }

    const docNumber = qbPo.DocNumber ? String(qbPo.DocNumber).trim() : undefined;
    const syncToken = qbPo.SyncToken != null ? String(qbPo.SyncToken) : null;

    const { po: existing, reason: findReason } = await findPurchaseOrderForInboundSync(normalizedRealmId, normalizedPoId, vendorId, docNumber, t0);

    if (findReason === "ambiguous") {
      return { ok: false, error: "Ambiguous local PO match for QuickBooks doc number" };
    }

    const poRepo = AppDataSource.getRepository(PurchaseOrder);

    if (existing) {
      existing.quickbooksRealmId = normalizedRealmId;
      existing.quickbooksPoId = normalizedPoId;
      existing.quickbooksPoSyncToken = syncToken;
      existing.vendorId = vendorId;
      existing.createdDate = qbPo.TxnDate ? new Date(qbPo.TxnDate) : existing.createdDate;
      existing.status = qbPo.PrivateNote ? "Draft" : "Ordered";
      existing.notesToVendor = qbPo.PrivateNote || existing.notesToVendor;
      existing.tax = String(qbPo.TotalTax ?? existing.tax);
      existing.shipTo = qbPo.ShipAddr?.Line1 ? [qbPo.ShipAddr.Line1, qbPo.ShipAddr.Line2, qbPo.ShipAddr.Line3].filter(Boolean).join("\n") : existing.shipTo;
      if (docNumber && !(existing.poNumber || "").trim()) existing.poNumber = docNumber;
      await poRepo.save(existing);
      await replacePurchaseOrderLineItems(existing.id, items);

      log({ level: "info", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, mrpEntityId: existing.id, action: "update", reason: findReason, durationMs: Date.now() - t0 });
      return { ok: true, mrpPoId: existing.id };
    }

    const poNumber = docNumber || generatePoNumber();
    const po = poRepo.create({
      poNumber, vendorId,
      createdDate: qbPo.TxnDate ? new Date(qbPo.TxnDate) : new Date(),
      status: qbPo.PrivateNote ? "Draft" : "Ordered",
      poType: "Standard", receivingStatus: null,
      notesToVendor: qbPo.PrivateNote || null,
      discount: "0", tax: String(qbPo.TotalTax ?? 0),
      receivedQuantityTotal: 0, createdByUserId: 0,
      shipTo: qbPo.ShipAddr?.Line1 ? [qbPo.ShipAddr.Line1, qbPo.ShipAddr.Line2, qbPo.ShipAddr.Line3].filter(Boolean).join("\n") : null,
      billTo: null, leadTimeDays: null,
      quoteRef: null,
      quickbooksRealmId: normalizedRealmId,
      quickbooksPoId: normalizedPoId,
      quickbooksPoSyncToken: syncToken,
      requiredDocumentation: null, salesOrderId: null, salesOrderItemJobId: null,
    });
    try {
      await poRepo.save(po);
    } catch (err: any) {
      // Cross-process race: another worker inserted the row between our find
      // and save. The unique index (quickbooks_realm_id, quickbooks_po_id)
      // guarantees we can re-fetch and fall into the update branch instead.
      if (isUniqueViolation(err)) {
        const reloaded = await poRepo.findOne({ where: { quickbooksRealmId: normalizedRealmId, quickbooksPoId: normalizedPoId } });
        if (reloaded) {
          log({ level: "warn", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, mrpEntityId: reloaded.id, action: "dedupe", reason: "race_recovered_unique_violation" });
          reloaded.quickbooksPoSyncToken = syncToken;
          if (docNumber && !(reloaded.poNumber || "").trim()) reloaded.poNumber = docNumber;
          await poRepo.save(reloaded);
          await replacePurchaseOrderLineItems(reloaded.id, items);
          return { ok: true, mrpPoId: reloaded.id };
        }
      }
      throw err;
    }
    await replacePurchaseOrderLineItems(po.id, items);

    log({ level: "info", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, mrpEntityId: po.id, action: "create", reason: "new_from_quickbooks", durationMs: Date.now() - t0 });
    return { ok: true, mrpPoId: po.id };
  } catch (err: any) {
    log({ level: "error", component: "qb-po-inbound", realmId: normalizedRealmId, qbEntityId: normalizedPoId, action: "error", errorMessage: err.message, errorStack: err.stack, durationMs: Date.now() - t0 });
    return { ok: false, error: err.message };
  }
  });
}

// ---------------------------------------------------------------------------
// INBOUND SO sync
// ---------------------------------------------------------------------------

async function enrichSalesOrderInvoiceFields(token: string, realmId: string, qbSo: any, order: SalesOrder): Promise<void> {
  const inv = linkedTxnBestInvoice(qbSo);
  if (!inv) { order.quickbooksInvoiceId = null; order.quickbooksInvoiceDocNumber = null; return; }
  order.quickbooksInvoiceId = inv.id;
  const invBody = await fetchInvoiceFromQB(token, realmId, inv.id);
  order.quickbooksInvoiceDocNumber = invBody?.DocNumber != null ? String(invBody.DocNumber) : null;
}

export async function syncSalesOrderFromQuickBooks(
  realmId: string, qbSoId: string
): Promise<{ ok: boolean; mrpSoId?: number; skipped?: boolean; error?: string }> {
  const t0 = Date.now();
  const normalizedRealmId = String(realmId).trim();
  const normalizedSoId = String(qbSoId).trim();

  if (!isInboundSalesOrderEnabled()) {
    log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, action: "skip", reason: "inbound_so_disabled" });
    return { ok: true, skipped: true };
  }

  log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, action: "fetch", reason: "sync_start" });

  return withInflightLock(`so:${normalizedRealmId}:${normalizedSoId}`, async () => {
  try {
    const token = await getAccessToken(normalizedRealmId);
    if (!token) {
      log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, action: "error", reason: "no_token", durationMs: Date.now() - t0 });
      return { ok: false, error: "QuickBooks OAuth not configured or token refresh failed" };
    }

    const qbSo = await fetchSalesOrderFromQB(token, normalizedRealmId, normalizedSoId);
    if (!qbSo) {
      log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, action: "error", reason: "fetch_failed", durationMs: Date.now() - t0 });
      return { ok: false, error: "Failed to fetch Sales Order from QuickBooks" };
    }

    const custRef = qbSo.CustomerRef;
    const qbCustId = custRef?.value || "";
    const custName = custRef?.name || "";
    if (!qbCustId) {
      log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, action: "error", reason: "no_customer", durationMs: Date.now() - t0 });
      return { ok: false, error: "QuickBooks Sales Order has no customer" };
    }

    const customerId = await resolveCustomer(qbCustId, custName);
    if (!customerId) {
      log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, action: "error", reason: "customer_resolve_failed", durationMs: Date.now() - t0 });
      return { ok: false, error: "Could not resolve or create customer" };
    }

    const docNumber = qbSo.DocNumber != null ? String(qbSo.DocNumber).trim() : undefined;
    const syncToken = qbSo.SyncToken != null ? String(qbSo.SyncToken) : null;
    const totalAmt = qbSo.TotalAmt != null ? String(qbSo.TotalAmt) : null;
    const balance = qbSo.Balance != null ? String(qbSo.Balance) : null;
    const remoteUpd = parseQbMetadataTime(qbSo.MetaData?.LastUpdatedTime);

    const lines = mapSalesOrderLineItemsFromQb(qbSo, normalizedRealmId, normalizedSoId);
    if (lines.length === 0) {
      log({ level: "warn", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, action: "skip", reason: "no_line_items", durationMs: Date.now() - t0 });
      return { ok: false, error: "QuickBooks Sales Order has no line items" };
    }

    const { so: existing, reason: findReason } = await findSalesOrderForInboundSync(normalizedRealmId, normalizedSoId, customerId, docNumber, t0);

    if (findReason === "ambiguous") return { ok: false, error: "Ambiguous local Sales Order match for QuickBooks doc number" };

    const soRepo = AppDataSource.getRepository(SalesOrder);

    if (existing) {
      existing.quickbooksRealmId = normalizedRealmId;
      existing.quickbooksSalesOrderId = normalizedSoId;
      existing.quickbooksSoSyncToken = syncToken;
      existing.quickbooksTotalAmt = totalAmt;
      existing.quickbooksBalance = balance;
      existing.quickbooksRemoteUpdatedAt = remoteUpd;
      existing.customer = { id: customerId } as any;
      existing.customer_name = custName || existing.customer_name;
      await enrichSalesOrderInvoiceFields(token, normalizedRealmId, qbSo, existing);
      if (docNumber && !(existing.sales_order_number || "").trim()) existing.sales_order_number = docNumber;
      existing.subtotal = Number(qbSo.TotalAmt ?? existing.subtotal) || existing.subtotal;
      existing.total_amount = Number(qbSo.TotalAmt ?? existing.total_amount) || existing.total_amount;
      await soRepo.save(existing);
      await replaceSalesOrderItemsFromQb(existing.id, lines);

      log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, mrpEntityId: existing.id, action: "update", reason: findReason, durationMs: Date.now() - t0 });
      return { ok: true, mrpSoId: existing.id };
    }

    const salesOrderNumber = docNumber || `SO-QB-${normalizedSoId}`;
    const created = soRepo.create({
      sales_order_number: salesOrderNumber,
      customer_name: custName,
      customer: { id: customerId } as any,
      status: "pending", priority: null, payment_status: null, shipped_status: null,
      currency_code: qbSo.CurrencyRef?.Value || "GBP",
      customer_tier: null, payment_terms: null, customer_po: null, sales_person: null,
      customer_phone: "", customer_email: "",
      customer_address: qbSo.ShipAddr?.Line1 ? [qbSo.ShipAddr.Line1, qbSo.ShipAddr.Line2, qbSo.ShipAddr.City].filter(Boolean).join(", ") : "",
      customer_notes: (typeof qbSo.CustomerMemo === "string" ? qbSo.CustomerMemo : qbSo.CustomerMemo?.value) || null,
      subtotal: Number(qbSo.TotalAmt ?? 0) || 0,
      tax_amount: Number(qbSo.TxnTaxDetail?.TotalTax ?? 0) || 0,
      total_amount: Number(qbSo.TotalAmt ?? 0) || 0,
      include_tax: true, attachments: null, quotation_id: null,
      quickbooksRealmId: normalizedRealmId, quickbooksSalesOrderId: normalizedSoId,
      quickbooksSoSyncToken: syncToken, quickbooksTotalAmt: totalAmt,
      quickbooksBalance: balance, quickbooksRemoteUpdatedAt: remoteUpd,
      quickbooksInvoiceId: null, quickbooksInvoiceDocNumber: null,
    });
    try {
      await soRepo.save(created);
    } catch (err: any) {
      if (isUniqueViolation(err)) {
        const reloaded = await soRepo.findOne({ where: { quickbooksRealmId: normalizedRealmId, quickbooksSalesOrderId: normalizedSoId } });
        if (reloaded) {
          log({ level: "warn", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, mrpEntityId: reloaded.id, action: "dedupe", reason: "race_recovered_unique_violation" });
          reloaded.quickbooksSoSyncToken = syncToken;
          await soRepo.save(reloaded);
          await enrichSalesOrderInvoiceFields(token, normalizedRealmId, qbSo, reloaded);
          await soRepo.save(reloaded);
          await replaceSalesOrderItemsFromQb(reloaded.id, lines);
          return { ok: true, mrpSoId: reloaded.id };
        }
      }
      throw err;
    }
    await enrichSalesOrderInvoiceFields(token, normalizedRealmId, qbSo, created);
    await soRepo.save(created);
    await replaceSalesOrderItemsFromQb(created.id, lines);

    log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, mrpEntityId: created.id, action: "create", reason: "new_from_quickbooks", durationMs: Date.now() - t0 });
    return { ok: true, mrpSoId: created.id };
  } catch (err: any) {
    log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedSoId, action: "error", errorMessage: err.message, errorStack: err.stack, durationMs: Date.now() - t0 });
    return { ok: false, error: err.message };
  }
  });
}

// ---------------------------------------------------------------------------
// INVOICE as source-of-truth inbound sync
// ---------------------------------------------------------------------------
//
// QuickBooks Online does NOT emit webhook events for the `SalesOrder` entity
// (it is a QBO UI concept; only `Invoice` is webhook-supported). Once a Sales
// Order is converted to an Invoice inside QuickBooks, we receive an
// `Invoice.Create`/`Update` webhook — that is our trigger. We treat the
// Invoice payload itself as the authoritative record and upsert it straight
// into `sales_orders`, so the existing Sales Orders screen displays it
// without any UI rework.
//
// Dedupe priority (highest → lowest):
//   1. `(quickbooksRealmId, quickbooksInvoiceId)` on sales_orders
//   2. If the Invoice has a `LinkedTxn → SalesOrder`, match by
//      `(quickbooksRealmId, quickbooksSalesOrderId)` from a legacy import
//      and upgrade that row to an invoice-linked record
//   3. Same-customer unlinked row whose sales_order_number matches
//      `Invoice.DocNumber`
//
// NOTE: we intentionally keep `syncSalesOrderFromQuickBooks` (SO-first path)
// available for backfill/admin usage, but the webhook dispatcher routes only
// Invoice events into `syncInvoiceFromQuickBooks`.
// ---------------------------------------------------------------------------

async function findSalesOrderForInboundInvoice(
  normalizedRealmId: string,
  normalizedInvoiceId: string,
  linkedSoId: string | undefined,
  logStart: number,
): Promise<{ so: SalesOrder | null; reason: string }> {
  const soRepo = AppDataSource.getRepository(SalesOrder);

  const byInv = await soRepo.findOne({ where: { quickbooksRealmId: normalizedRealmId, quickbooksInvoiceId: normalizedInvoiceId } });
  if (byInv) {
    log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedInvoiceId, mrpEntityId: byInv.id, action: "dedupe", reason: "matched_quickbooks_invoice_id", durationMs: Date.now() - logStart });
    return { so: byInv, reason: "matched_quickbooks_invoice_id" };
  }

  if (linkedSoId) {
    const bySo = await soRepo.findOne({ where: { quickbooksRealmId: normalizedRealmId, quickbooksSalesOrderId: String(linkedSoId) } });
    if (bySo) {
      log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: normalizedInvoiceId, mrpEntityId: bySo.id, action: "link", reason: "matched_linked_quickbooks_so_id", durationMs: Date.now() - logStart });
      return { so: bySo, reason: "matched_linked_quickbooks_so_id" };
    }
  }

  return { so: null, reason: "not_found" };
}

export async function syncInvoiceFromQuickBooks(
  realmId: string,
  qbInvoiceId: string,
): Promise<{ ok: boolean; skipped?: boolean; action?: "create" | "update"; mrpSoId?: number; error?: string }> {
  const t0 = Date.now();
  const normalizedRealmId = String(realmId).trim();
  const invId = String(qbInvoiceId).trim();

  if (!isInboundInvoiceEnabled()) {
    log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, action: "skip", reason: "inbound_invoice_disabled" });
    return { ok: true, skipped: true };
  }

  log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, action: "fetch", reason: "invoice_sync_start" });

  return withInflightLock(`inv:${normalizedRealmId}:${invId}`, async () => {
    try {
      const token = await getAccessToken(normalizedRealmId);
      if (!token) {
        log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, action: "error", reason: "no_token", durationMs: Date.now() - t0 });
        return { ok: false, error: "QuickBooks OAuth not configured or token refresh failed" };
      }

      const inv = await fetchInvoiceFromQB(token, normalizedRealmId, invId);
      if (!inv) {
        log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, action: "error", reason: "fetch_failed", durationMs: Date.now() - t0 });
        return { ok: false, error: "Failed to fetch Invoice from QuickBooks" };
      }

      const custRef = inv.CustomerRef;
      const qbCustId = custRef?.value || "";
      const custName = custRef?.name || "";
      if (!qbCustId) {
        log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, action: "error", reason: "no_customer", durationMs: Date.now() - t0 });
        return { ok: false, error: "QuickBooks Invoice has no customer" };
      }

      const customerId = await resolveCustomer(qbCustId, custName);
      if (!customerId) {
        log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, action: "error", reason: "customer_resolve_failed", durationMs: Date.now() - t0 });
        return { ok: false, error: "Could not resolve or create customer" };
      }

      const invDocNumber = inv.DocNumber != null ? String(inv.DocNumber).trim() : undefined;
      const syncToken = inv.SyncToken != null ? String(inv.SyncToken) : null;
      const totalAmt = inv.TotalAmt != null ? String(inv.TotalAmt) : null;
      const balance = inv.Balance != null ? String(inv.Balance) : null;
      const remoteUpd = parseQbMetadataTime(inv.MetaData?.LastUpdatedTime);

      // Invoice line items share the same SalesItemLineDetail shape as Sales
      // Orders, so we can reuse the existing mapper.
      const lines = mapSalesOrderLineItemsFromQb(inv, normalizedRealmId, invId);
      if (lines.length === 0) {
        log({ level: "warn", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, action: "skip", reason: "no_line_items", durationMs: Date.now() - t0 });
        return { ok: false, error: "QuickBooks Invoice has no line items" };
      }

      // If the Invoice was created from a QB Sales Order, capture its id so
      // previously-imported SO rows can be deduped into the same MRP record.
      const linkedSoRef = (inv.LinkedTxn || []).find((t: any) => String(t?.TxnType || "").toLowerCase() === "salesorder" && t.TxnId);
      const linkedSoId = linkedSoRef?.TxnId != null ? String(linkedSoRef.TxnId) : undefined;

      const { so: existing, reason: findReason } = await findSalesOrderForInboundInvoice(
        normalizedRealmId, invId, linkedSoId, t0,
      );

      const soRepo = AppDataSource.getRepository(SalesOrder);

      if (existing) {
        existing.quickbooksRealmId = normalizedRealmId;
        existing.quickbooksInvoiceId = invId;
        existing.quickbooksInvoiceDocNumber = invDocNumber ?? existing.quickbooksInvoiceDocNumber;
        existing.quickbooksSoSyncToken = syncToken;
        existing.quickbooksTotalAmt = totalAmt;
        existing.quickbooksBalance = balance;
        existing.quickbooksRemoteUpdatedAt = remoteUpd;
        if (linkedSoId && !existing.quickbooksSalesOrderId) existing.quickbooksSalesOrderId = linkedSoId;
        existing.customer = { id: customerId } as any;
        existing.customer_name = custName || existing.customer_name;
        if (invDocNumber && !(existing.sales_order_number || "").trim()) existing.sales_order_number = invDocNumber;
        existing.subtotal = Number(inv.TotalAmt ?? existing.subtotal) || existing.subtotal;
        existing.tax_amount = Number(inv.TxnTaxDetail?.TotalTax ?? existing.tax_amount) || existing.tax_amount;
        existing.total_amount = Number(inv.TotalAmt ?? existing.total_amount) || existing.total_amount;
        await soRepo.save(existing);
        await replaceSalesOrderItemsFromQb(existing.id, lines);

        log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, mrpEntityId: existing.id, action: "update", reason: findReason, durationMs: Date.now() - t0 });
        return { ok: true, action: "update", mrpSoId: existing.id };
      }

      const salesOrderNumber = invDocNumber || `INV-QB-${invId}`;
      const created = soRepo.create({
        sales_order_number: salesOrderNumber,
        customer_name: custName,
        customer: { id: customerId } as any,
        status: "pending", priority: null, payment_status: null, shipped_status: null,
        currency_code: inv.CurrencyRef?.value || inv.CurrencyRef?.Value || "GBP",
        customer_tier: null, payment_terms: null, customer_po: null, sales_person: null,
        customer_phone: "", customer_email: "",
        customer_address: inv.ShipAddr?.Line1 ? [inv.ShipAddr.Line1, inv.ShipAddr.Line2, inv.ShipAddr.City].filter(Boolean).join(", ") : "",
        customer_notes: (typeof inv.CustomerMemo === "string" ? inv.CustomerMemo : inv.CustomerMemo?.value) || null,
        subtotal: Number(inv.TotalAmt ?? 0) || 0,
        tax_amount: Number(inv.TxnTaxDetail?.TotalTax ?? 0) || 0,
        total_amount: Number(inv.TotalAmt ?? 0) || 0,
        include_tax: true, attachments: null, quotation_id: null,
        quickbooksRealmId: normalizedRealmId,
        quickbooksSalesOrderId: linkedSoId || null,
        quickbooksSoSyncToken: syncToken,
        quickbooksTotalAmt: totalAmt,
        quickbooksBalance: balance,
        quickbooksRemoteUpdatedAt: remoteUpd,
        quickbooksInvoiceId: invId,
        quickbooksInvoiceDocNumber: invDocNumber ?? null,
      });
      try {
        await soRepo.save(created);
      } catch (err: any) {
        if (isUniqueViolation(err)) {
          const reloaded = await soRepo.findOne({ where: { quickbooksRealmId: normalizedRealmId, quickbooksInvoiceId: invId } });
          if (reloaded) {
            log({ level: "warn", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, mrpEntityId: reloaded.id, action: "dedupe", reason: "race_recovered_unique_violation" });
            reloaded.quickbooksSoSyncToken = syncToken;
            reloaded.quickbooksInvoiceDocNumber = invDocNumber ?? reloaded.quickbooksInvoiceDocNumber;
            await soRepo.save(reloaded);
            await replaceSalesOrderItemsFromQb(reloaded.id, lines);
            return { ok: true, action: "update", mrpSoId: reloaded.id };
          }
        }
        throw err;
      }
      await replaceSalesOrderItemsFromQb(created.id, lines);

      log({ level: "info", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, mrpEntityId: created.id, action: "create", reason: "new_from_invoice", durationMs: Date.now() - t0 });
      return { ok: true, action: "create", mrpSoId: created.id };
    } catch (err: any) {
      log({ level: "error", component: "qb-so-inbound", realmId: normalizedRealmId, qbEntityId: invId, action: "error", errorMessage: err.message, errorStack: err.stack, durationMs: Date.now() - t0 });
      return { ok: false, error: err.message };
    }
  });
}

export async function backfillQuickBooksInvoices(
  realmId: string,
  months: number,
): Promise<{
  ok: boolean;
  realmId: string;
  months: number;
  sinceDate: string;
  found: number;
  created: number;
  updated: number;
  errors: number;
}> {
  const normalizedRealmId = String(realmId).trim();
  const safeMonths = Math.max(1, Math.min(36, Number(months) || 8));
  const since = new Date();
  since.setMonth(since.getMonth() - safeMonths);
  const sinceDate = since.toISOString().slice(0, 10); // YYYY-MM-DD

  const token = await getAccessToken(normalizedRealmId);
  if (!token) {
    return { ok: false, realmId: normalizedRealmId, months: safeMonths, sinceDate, found: 0, created: 0, updated: 0, errors: 1 };
  }

  // QBO query is paginated by startposition/maxresults.
  const pageSize = 200;
  let start = 1;
  let found = 0;
  let created = 0;
  let updated = 0;
  let errors = 0;

  while (true) {
    const q = `select Id from Invoice where TxnDate >= '${sinceDate}' order by TxnDate desc startposition ${start} maxresults ${pageSize}`;
    const json = await qbQuery(token, normalizedRealmId, q);
    const rows = json?.QueryResponse?.Invoice || [];
    if (!Array.isArray(rows) || rows.length === 0) break;

    for (const row of rows) {
      const id = String(row?.Id || "").trim();
      if (!id) continue;
      found++;
      const result = await syncInvoiceFromQuickBooks(normalizedRealmId, id);
      if (result.ok) {
        if (result.action === "create") created++;
        else if (result.action === "update") updated++;
      } else {
        errors++;
      }
    }

    if (rows.length < pageSize) break;
    start += pageSize;
  }

  return { ok: errors === 0, realmId: normalizedRealmId, months: safeMonths, sinceDate, found, created, updated, errors };
}

/**
 * Legacy name retained so any caller still importing
 * `syncSalesOrderFromQuickBooksInvoiceWebhook` keeps working. The
 * implementation now delegates to the Invoice-first sync.
 * @deprecated Use {@link syncInvoiceFromQuickBooks} instead.
 */
export async function syncSalesOrderFromQuickBooksInvoiceWebhook(
  realmId: string, qbInvoiceId: string,
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  return syncInvoiceFromQuickBooks(realmId, qbInvoiceId);
}

// ---------------------------------------------------------------------------
// OUTBOUND PO push
// ---------------------------------------------------------------------------

export async function createOrUpdatePurchaseOrderInQuickBooks(mrpPoId: number): Promise<{ ok: boolean; error?: string }> {
  if (!isOutboundPurchaseOrderEnabled()) {
    log({ level: "debug", component: "qb-po-outbound", mrpEntityId: mrpPoId, action: "skip", reason: "outbound_disabled" });
    return { ok: true };
  }

  const t0 = Date.now();
  const realm = await getPrimaryQuickBooksRealmId();
  if (!realm) return { ok: false, error: "No QuickBooks realm configured" };

  const expenseAccount = (process.env.QUICKBOOKS_DEFAULT_PO_EXPENSE_ACCOUNT_ID || "").trim();
  if (!expenseAccount) {
    log({ level: "warn", component: "qb-po-outbound", mrpEntityId: mrpPoId, action: "skip", reason: "QUICKBOOKS_DEFAULT_PO_EXPENSE_ACCOUNT_ID_not_set" });
    return { ok: false, error: "QUICKBOOKS_DEFAULT_PO_EXPENSE_ACCOUNT_ID not configured" };
  }

  const token = await getAccessToken(realm);
  if (!token) return { ok: false, error: "QuickBooks token unavailable" };

  log({ level: "info", component: "qb-po-outbound", realmId: realm, mrpEntityId: mrpPoId, action: "fetch", reason: "outbound_start" });

  try {
    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const po = await poRepo.findOne({ where: { id: mrpPoId }, relations: ["vendor", "items"] });
    if (!po || !po.items?.length) return { ok: false, error: "PO not found or has no lines" };

    const outboundWasUpdate = Boolean(po.quickbooksPoId && po.quickbooksPoSyncToken);
    const qbVendorId = await resolveVendorQuickBooksId(po.vendorId, po.vendor);
    if (!qbVendorId) {
      log({ level: "warn", component: "qb-po-outbound", mrpEntityId: mrpPoId, action: "skip", reason: "vendor_not_linked_to_quickbooks", extra: { vendorId: po.vendorId } });
      return { ok: false, error: "Vendor is not linked to QuickBooks (expected vendorCode QB-{id})" };
    }

    const docNumber = normalizePoNumberKey(po.poNumber) || String(po.poNumber || "").replace(/^PO#/i, "");

    const Line = [];
    for (let i = 0; i < po.items.length; i++) {
      const it = po.items[i];
      const qbItemId = await resolveQBItemId(it.itemId, realm, token);
      const amount = Number(it.subtotal ?? it.orderQuantity * Number(it.unitPrice));
      const usedFallback = qbItemId === (process.env.QUICKBOOKS_DEFAULT_SO_ITEM_ID || "").trim();

      log({
        level: "debug", component: "qb-po-outbound", realmId: realm, mrpEntityId: mrpPoId,
        action: "line_map", lineIndex: i, lineQty: Number(it.orderQuantity), lineAmount: amount,
        mrpItemId: it.itemId ?? undefined, qbItemId,
        reason: usedFallback ? "used_fallback_item" : "item_matched",
      });

      if (qbItemId) {
        Line.push({
          Amount: amount,
          DetailType: "ItemBasedExpenseLineDetail",
          ItemBasedExpenseLineDetail: {
            ItemRef: { value: qbItemId },
            Qty: Number(it.orderQuantity),
            UnitPrice: Number(it.unitPrice),
            AccountRef: { value: expenseAccount },
          },
          Description: it.itemDescription || it.itemNumber,
        });
      } else {
        Line.push({
          Amount: amount,
          DetailType: "AccountBasedExpenseLineDetail",
          AccountBasedExpenseLineDetail: { AccountRef: { value: expenseAccount } },
          Description: it.itemDescription || it.itemNumber,
        });
      }
    }

    const payload: Record<string, unknown> = {
      VendorRef: { value: qbVendorId },
      TxnDate: (po.createdDate instanceof Date ? po.createdDate : new Date(po.createdDate)).toISOString().slice(0, 10),
      Line,
    };
    if (po.notesToVendor) payload.PrivateNote = String(po.notesToVendor).slice(0, 4000);
    if (docNumber) payload.DocNumber = String(docNumber).slice(0, 21);
    if (po.quickbooksPoId && po.quickbooksPoSyncToken) {
      payload.Id = po.quickbooksPoId;
      payload.SyncToken = po.quickbooksPoSyncToken;
    }

    const result = await qbPostJson(realm, token, "purchaseorder", payload);
    const saved = result.json?.PurchaseOrder;
    if (!result.ok || !saved?.Id) {
      log({ level: "error", component: "qb-po-outbound", realmId: realm, mrpEntityId: mrpPoId, qbEntityId: po.quickbooksPoId || undefined, action: "error", reason: "qb_post_failed", errorMessage: JSON.stringify(result.json?.Fault || result.text?.slice(0, 500)), extra: { status: result.status }, durationMs: Date.now() - t0 });
      return { ok: false, error: "QuickBooks rejected purchase order payload" };
    }

    po.quickbooksRealmId = realm;
    po.quickbooksPoId = String(saved.Id);
    po.quickbooksPoSyncToken = saved.SyncToken != null ? String(saved.SyncToken) : po.quickbooksPoSyncToken;
    await poRepo.save(po);

    log({ level: "info", component: "qb-po-outbound", realmId: realm, qbEntityId: String(saved.Id), mrpEntityId: po.id, action: outboundWasUpdate ? "update" : "create", reason: "outbound_ok", durationMs: Date.now() - t0 });
    return { ok: true };
  } catch (err: any) {
    log({ level: "error", component: "qb-po-outbound", realmId: realm, mrpEntityId: mrpPoId, action: "error", errorMessage: err.message, errorStack: err.stack, durationMs: Date.now() - t0 });
    return { ok: false, error: err.message };
  }
}

// ---------------------------------------------------------------------------
// OUTBOUND SO push
// ---------------------------------------------------------------------------

export async function createOrUpdateSalesOrderInQuickBooks(mrpSoId: number): Promise<{ ok: boolean; error?: string }> {
  if (!isOutboundSalesOrderEnabled()) {
    log({ level: "debug", component: "qb-so-outbound", mrpEntityId: mrpSoId, action: "skip", reason: "outbound_disabled" });
    return { ok: true };
  }

  const t0 = Date.now();
  const realm = await getPrimaryQuickBooksRealmId();
  if (!realm) return { ok: false, error: "No QuickBooks realm configured" };

  const defaultItemId = (process.env.QUICKBOOKS_DEFAULT_SO_ITEM_ID || "").trim();
  if (!defaultItemId) return { ok: false, error: "QUICKBOOKS_DEFAULT_SO_ITEM_ID not configured" };

  const token = await getAccessToken(realm);
  if (!token) return { ok: false, error: "QuickBooks token unavailable" };

  log({ level: "info", component: "qb-so-outbound", realmId: realm, mrpEntityId: mrpSoId, action: "fetch", reason: "outbound_start" });

  try {
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({ where: { id: mrpSoId }, relations: ["items", "customer"] });
    if (!order || !order.items?.length) return { ok: false, error: "Sales order not found or has no lines" };

    const outboundWasUpdate = Boolean(order.quickbooksSalesOrderId && order.quickbooksSoSyncToken);
    const qbCustId = await resolveCustomerQuickBooksId(order.customer?.id ?? 0, order.customer);
    if (!qbCustId) return { ok: false, error: "Customer is not linked to QuickBooks (expected customerCode QB-{id})" };

    const Line = [];
    for (let i = 0; i < order.items.length; i++) {
      const it = order.items[i];
      const qty = Math.max(1, Number(it.quantity) || 1);
      const unit = Number(it.price) || 0;
      const amount = Number(it.total) || qty * unit;
      const qbItemId = await resolveQBItemId(it.itemId, realm, token);
      const usedFallback = qbItemId === defaultItemId;

      log({
        level: "debug", component: "qb-so-outbound", realmId: realm, mrpEntityId: mrpSoId,
        action: "line_map", lineIndex: i, lineQty: qty, lineAmount: amount,
        mrpItemId: it.itemId ?? undefined, qbItemId,
        reason: usedFallback ? "used_fallback_item" : "item_matched",
      });

      Line.push({
        Amount: amount,
        DetailType: "SalesItemLineDetail",
        SalesItemLineDetail: {
          ItemRef: { value: qbItemId || defaultItemId },
          Qty: qty,
          UnitPrice: unit,
        },
        Description: it.itemTitle || "",
      });
    }

    const docNumber = normalizeSalesOrderNumberKey(order.sales_order_number) || String(order.sales_order_number || "").replace(/^SO-/i, "");
    const payload: Record<string, unknown> = {
      CustomerRef: { value: qbCustId },
      TxnDate: new Date().toISOString().slice(0, 10),
      Line,
    };
    if (order.customer_notes) payload.CustomerMemo = String(order.customer_notes).slice(0, 4000);
    if (docNumber) payload.DocNumber = String(docNumber).slice(0, 21);
    if (order.quickbooksSalesOrderId && order.quickbooksSoSyncToken) {
      payload.Id = order.quickbooksSalesOrderId;
      payload.SyncToken = order.quickbooksSoSyncToken;
    }

    const result = await qbPostJson(realm, token, "salesorder", payload);
    const saved = result.json?.SalesOrder;
    if (!result.ok || !saved?.Id) {
      log({ level: "error", component: "qb-so-outbound", realmId: realm, mrpEntityId: mrpSoId, action: "error", reason: "qb_post_failed", errorMessage: JSON.stringify(result.json?.Fault || result.text?.slice(0, 500)), durationMs: Date.now() - t0 });
      return { ok: false, error: "QuickBooks rejected sales order payload" };
    }

    order.quickbooksRealmId = realm;
    order.quickbooksSalesOrderId = String(saved.Id);
    order.quickbooksSoSyncToken = saved.SyncToken != null ? String(saved.SyncToken) : order.quickbooksSoSyncToken;
    order.quickbooksTotalAmt = saved.TotalAmt != null ? String(saved.TotalAmt) : order.quickbooksTotalAmt;
    order.quickbooksBalance = saved.Balance != null ? String(saved.Balance) : order.quickbooksBalance;
    await soRepo.save(order);

    log({ level: "info", component: "qb-so-outbound", realmId: realm, qbEntityId: String(saved.Id), mrpEntityId: order.id, action: outboundWasUpdate ? "update" : "create", reason: "outbound_ok", durationMs: Date.now() - t0 });
    return { ok: true };
  } catch (err: any) {
    log({ level: "error", component: "qb-so-outbound", realmId: realm, mrpEntityId: mrpSoId, action: "error", errorMessage: err.message, errorStack: err.stack, durationMs: Date.now() - t0 });
    return { ok: false, error: err.message };
  }
}
