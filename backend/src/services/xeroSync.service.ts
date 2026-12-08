import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { Vendor } from "../entity/Vendor";
import { Customer } from "../entity/Customer";
import { Item } from "../entity/Item";
import { XeroConnection } from "../entity/XeroConnection";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { IsNull } from "typeorm";
import { log } from "./xeroLogger";
import {
  isXeroEnabled,
  isInboundXeroPurchaseOrderEnabled,
  isInboundXeroInvoiceEnabled,
  isOutboundXeroPurchaseOrderEnabled,
  isOutboundXeroSalesOrderEnabled,
} from "../config/xeroFlags";
import { lookupMappedExternalId, lookupMappedMrpId, confirmAccountingMapping, nextHumanVendorCode, nextHumanCustomerCode } from "./accountingMapping.service";
import { buildXeroContactAddresses } from "../utils/xeroAddress";

const XERO_CLIENT_ID = process.env.XERO_CLIENT_ID || "";
const XERO_CLIENT_SECRET = process.env.XERO_CLIENT_SECRET || "";
const XERO_TOKEN_URL = "https://identity.xero.com/connect/token";
const XERO_API = "https://api.xero.com/api.xro/2.0";

const inflightSyncs = new Map<string, Promise<unknown>>();
async function withInflightLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflightSyncs.get(key);
  if (existing) {
    try { await existing; } catch { /* ignore */ }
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

const tokenCache = new Map<string, { token: string; expiresAt: number }>();
/**
 * Xero refresh tokens are single-use and shared across authorised orgs.
 * One global lock prevents concurrent refresh races (cron + mapping + API).
 */
let globalRefreshLock: Promise<unknown> | null = null;

async function withGlobalRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  while (globalRefreshLock) {
    try {
      await globalRefreshLock;
    } catch {
      /* ignore */
    }
  }
  const run = (async () => fn())();
  globalRefreshLock = run;
  try {
    return await run;
  } finally {
    if (globalRefreshLock === run) globalRefreshLock = null;
  }
}

export interface XeroAuthFailure {
  tenantId: string;
  reason: string;
  status?: number;
  at: string;
}
const lastAuthFailures = new Map<string, XeroAuthFailure>();

export function getLastAuthFailure(tenantId: string): XeroAuthFailure | null {
  return lastAuthFailures.get(String(tenantId).trim()) || null;
}

function recordAuthFailure(tenantId: string, reason: string, extra?: Partial<XeroAuthFailure>): void {
  lastAuthFailures.set(String(tenantId).trim(), {
    tenantId: String(tenantId).trim(),
    reason,
    at: new Date().toISOString(),
    ...extra,
  });
}

function clearAuthFailure(tenantId: string): void {
  lastAuthFailures.delete(String(tenantId).trim());
}

export async function getPrimaryXeroTenantId(): Promise<string | null> {
  const repo = AppDataSource.getRepository(XeroConnection);
  // Prefer the most recently updated org that still has a refresh token (OAuth alive).
  // Entity links (PO/invoice/vendor maps) are independent and must survive OAuth expiry.
  const withToken = await repo.find({
    order: { updatedAt: "DESC", id: "DESC" },
    take: 20,
  });
  const live = withToken.find((c) => Boolean(String(c.refreshToken || "").trim()));
  if (live?.tenantId?.trim()) return live.tenantId.trim();
  // Fall back to any remembered tenant (links still valid; API needs reconnect)
  return withToken[0]?.tenantId?.trim() || null;
}

/** True when AmpraCore has a usable Xero refresh token for at least one tenant. */
export async function hasLiveXeroOAuth(): Promise<boolean> {
  const repo = AppDataSource.getRepository(XeroConnection);
  const rows = await repo.find({ take: 50 });
  return rows.some((c) => Boolean(String(c.refreshToken || "").trim()));
}

async function getRefreshTokenForTenant(tenantId: string): Promise<string | null> {
  const normalized = String(tenantId).trim();
  const repo = AppDataSource.getRepository(XeroConnection);
  const one = await repo.findOne({ where: { tenantId: normalized } });
  if (one?.refreshToken && String(one.refreshToken).trim()) {
    return one.refreshToken;
  }
  // Same Xero OAuth session covers every authorised org — reuse any live refresh token.
  const rows = await repo.find({ order: { updatedAt: "DESC", id: "DESC" }, take: 20 });
  const live = rows.find((c) => Boolean(String(c.refreshToken || "").trim()));
  return live?.refreshToken || null;
}

/**
 * Xero refresh tokens are single-use and shared across all orgs authorised in one Connect.
 * Persist the rotated token onto every live OAuth row (and the target tenant).
 */
async function persistRotatedRefreshToken(
  tenantId: string,
  newRefreshToken: string,
  previousRefreshToken?: string | null
): Promise<void> {
  const normalized = String(tenantId).trim();
  const newTok = String(newRefreshToken || "").trim();
  if (!newTok) return;

  const repo = AppDataSource.getRepository(XeroConnection);
  const rows = await repo.find();
  let touched = false;

  for (const row of rows) {
    const sameTenant = row.tenantId === normalized;
    const hasLiveToken = Boolean(String(row.refreshToken || "").trim());
    const sameOldToken =
      Boolean(previousRefreshToken) &&
      String(row.refreshToken || "").trim() === String(previousRefreshToken || "").trim();

    // Update: target tenant, any row still holding the previous token, or any live
    // OAuth row (Xero issues one refresh token for the whole authorised session).
    if (!sameTenant && !sameOldToken && !hasLiveToken) continue;

    if (row.refreshToken !== newTok) {
      row.refreshToken = newTok;
      await repo.save(row);
    }
    touched = true;
  }

  if (!touched) {
    await repo.save(
      repo.create({ tenantId: normalized, refreshToken: newTok, tenantName: null })
    );
  }

  log({
    level: "info",
    component: "xero-webhook",
    tenantId: normalized,
    action: "update",
    reason: "refresh_token_rotated",
  });
}

type RefreshAttemptResult = {
  ok: boolean;
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  status?: number;
  body?: string;
};

async function attemptXeroTokenRefresh(refreshToken: string): Promise<RefreshAttemptResult> {
  const res = await fetch(XERO_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${XERO_CLIENT_ID}:${XERO_CLIENT_SECRET}`).toString("base64")}`,
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
  });
  const body = await res.text();
  if (!res.ok) {
    return { ok: false, status: res.status, body };
  }
  try {
    const data = JSON.parse(body) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!data.access_token) return { ok: false, status: res.status, body };
    return {
      ok: true,
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in,
    };
  } catch {
    return { ok: false, status: res.status, body };
  }
}

function seedAccessTokenCache(
  primaryTenantId: string,
  accessToken: string,
  expiresInSeconds: number
): void {
  const expiresAt = Date.now() + (expiresInSeconds || 1800) * 1000;
  tokenCache.set(primaryTenantId, { token: accessToken, expiresAt });
  clearAuthFailure(primaryTenantId);

  // Same access token is valid for all orgs under this OAuth session.
  void AppDataSource.getRepository(XeroConnection)
    .find({ take: 50 })
    .then((siblings) => {
      for (const row of siblings) {
        if (!row.tenantId || row.tenantId === primaryTenantId) continue;
        if (!String(row.refreshToken || "").trim()) continue;
        tokenCache.set(row.tenantId, { token: accessToken, expiresAt });
        clearAuthFailure(row.tenantId);
      }
    })
    .catch(() => undefined);
}

async function getAccessToken(tenantId: string): Promise<string | null> {
  const normalized = String(tenantId).trim();

  if (!XERO_CLIENT_ID || !XERO_CLIENT_SECRET) {
    recordAuthFailure(normalized, "missing_client_credentials");
    return null;
  }

  const cached = tokenCache.get(normalized);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  return withGlobalRefreshLock(async () => {
    // Re-check cache after waiting for any prior refresh.
    const again = tokenCache.get(normalized);
    if (again && again.expiresAt > Date.now() + 60_000) {
      return again.token;
    }

    let refreshToken = await getRefreshTokenForTenant(normalized);
    if (!refreshToken) {
      recordAuthFailure(normalized, "missing_refresh_token");
      return null;
    }

    let result = await attemptXeroTokenRefresh(refreshToken);

    // Another path may have rotated the token between our read and refresh — retry once from DB.
    if (!result.ok && (result.status === 400 || result.status === 401)) {
      await new Promise((r) => setTimeout(r, 250));
      const latest = await getRefreshTokenForTenant(normalized);
      if (latest && latest !== refreshToken) {
        refreshToken = latest;
        result = await attemptXeroTokenRefresh(refreshToken);
      }
    }

    if (!result.ok || !result.accessToken) {
      const errText = (result.body || "").slice(0, 500);
      const isInvalidGrant = /invalid_grant/i.test(errText);
      recordAuthFailure(normalized, isInvalidGrant ? "invalid_grant" : "token_refresh_failed", {
        status: result.status,
      });
      log({
        level: "error",
        component: "xero-webhook",
        tenantId: normalized,
        action: "error",
        reason: isInvalidGrant ? "invalid_grant" : "token_refresh_failed",
        errorMessage: errText,
      });
      console.error(
        `[XeroAuth] Token refresh failed for tenant ${normalized}: ${
          isInvalidGrant ? "invalid_grant (reconnect required)" : errText
        }`
      );
      // Do NOT clear refresh_token here — reconnect is an explicit user action.
      return null;
    }

    // Critical: always persist the NEW refresh token Xero returns (single-use rotation).
    if (result.refreshToken) {
      await persistRotatedRefreshToken(normalized, result.refreshToken, refreshToken);
    } else {
      log({
        level: "error",
        component: "xero-webhook",
        tenantId: normalized,
        action: "error",
        reason: "refresh_response_missing_refresh_token",
        errorMessage: "Xero token response had access_token but no refresh_token",
      });
    }

    seedAccessTokenCache(normalized, result.accessToken, result.expiresIn || 1800);
    return result.accessToken;
  });
}

/**
 * Proactive refresh for all live Xero OAuth sessions.
 * Access tokens expire ~30 minutes; run every ~20 minutes so rotation happens
 * on a schedule instead of only when an API call fails.
 */
export async function refreshAllLiveXeroTokens(): Promise<{
  ok: boolean;
  refreshed: number;
  failed: number;
  skipped: number;
  details: Array<{ tenantId: string; ok: boolean; reason?: string }>;
}> {
  if (!XERO_CLIENT_ID || !XERO_CLIENT_SECRET) {
    return { ok: false, refreshed: 0, failed: 0, skipped: 1, details: [{ tenantId: "*", ok: false, reason: "missing_client_credentials" }] };
  }

  return withGlobalRefreshLock(async () => {
    const repo = AppDataSource.getRepository(XeroConnection);
    const rows = await repo.find({ order: { updatedAt: "DESC", id: "DESC" } });
    const liveRows = rows.filter((r) => Boolean(String(r.refreshToken || "").trim()));

    // Deduplicate by refresh token — one Xero OAuth session covers many tenants.
    const byRefresh = new Map<string, { token: string; tenants: string[] }>();
    for (const row of liveRows) {
      const tok = String(row.refreshToken).trim();
      const entry = byRefresh.get(tok) || { token: tok, tenants: [] };
      if (row.tenantId && !entry.tenants.includes(row.tenantId)) entry.tenants.push(row.tenantId);
      byRefresh.set(tok, entry);
    }

    if (byRefresh.size === 0) {
      return { ok: true, refreshed: 0, failed: 0, skipped: 1, details: [{ tenantId: "*", ok: true, reason: "no_live_connections" }] };
    }

    let refreshed = 0;
    let failed = 0;
    const details: Array<{ tenantId: string; ok: boolean; reason?: string }> = [];

    for (const { token, tenants } of byRefresh.values()) {
      const primaryTenant = tenants[0] || "unknown";
      // Force refresh even if in-memory access token still looks valid.
      for (const t of tenants) tokenCache.delete(t);

      let result = await attemptXeroTokenRefresh(token);
      if (!result.ok && (result.status === 400 || result.status === 401)) {
        await new Promise((r) => setTimeout(r, 250));
        const latest = await getRefreshTokenForTenant(primaryTenant);
        if (latest && latest !== token) {
          result = await attemptXeroTokenRefresh(latest);
        }
      }

      if (!result.ok || !result.accessToken) {
        failed += 1;
        const errText = (result.body || "").slice(0, 500);
        const isInvalidGrant = /invalid_grant/i.test(errText);
        for (const t of tenants) {
          recordAuthFailure(t, isInvalidGrant ? "invalid_grant" : "token_refresh_failed", {
            status: result.status,
          });
          details.push({
            tenantId: t,
            ok: false,
            reason: isInvalidGrant ? "invalid_grant" : "token_refresh_failed",
          });
        }
        console.error(
          `[XeroAuth] Proactive refresh failed for ${tenants.join(",")}: ${
            isInvalidGrant ? "invalid_grant — open Integrations → Reconnect Xero" : errText
          }`
        );
        log({
          level: "error",
          component: "xero-webhook",
          tenantId: primaryTenant,
          action: "error",
          reason: isInvalidGrant ? "invalid_grant" : "proactive_refresh_failed",
          errorMessage: errText,
        });
        continue;
      }

      if (result.refreshToken) {
        await persistRotatedRefreshToken(primaryTenant, result.refreshToken, token);
      }

      const expiresIn = result.expiresIn || 1800;
      for (const t of tenants) {
        tokenCache.set(t, {
          token: result.accessToken,
          expiresAt: Date.now() + expiresIn * 1000,
        });
        clearAuthFailure(t);
        details.push({ tenantId: t, ok: true, reason: "refreshed" });
      }
      refreshed += 1;
      console.log(
        `[XeroAuth] Proactive refresh OK for tenant(s) ${tenants.join(",")} (expires_in=${expiresIn}s)`
      );
    }

    return {
      ok: failed === 0,
      refreshed,
      failed,
      skipped: 0,
      details,
    };
  });
}

export async function getXeroAccessTokenForTenant(tenantId: string): Promise<string | null> {
  return getAccessToken(tenantId);
}

export async function testXeroConnection(tenantId: string): Promise<{
  ok: boolean;
  tenantId: string;
  error?: XeroAuthFailure | null;
}> {
  const normalized = String(tenantId).trim();
  tokenCache.delete(normalized);
  const token = await getAccessToken(normalized);
  if (token) return { ok: true, tenantId: normalized };
  return { ok: false, tenantId: normalized, error: getLastAuthFailure(normalized) };
}

function xeroHeaders(token: string, tenantId: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Xero-tenant-id": tenantId,
    Accept: "application/json",
    "Content-Type": "application/json",
  };
}

async function xeroGet(
  token: string,
  tenantId: string,
  path: string,
  extraHeaders?: Record<string, string>
): Promise<{ status: number; json: any | null }> {
  const res = await fetch(`${XERO_API}/${path}`, {
    headers: { ...xeroHeaders(token, tenantId), ...(extraHeaders || {}) },
  });
  if (res.status === 304) return { status: 304, json: null };
  const text = await res.text();
  if (!res.ok) return { status: res.status, json: null };
  try {
    return { status: res.status, json: JSON.parse(text) };
  } catch {
    return { status: res.status, json: null };
  }
}

/** UTC timestamp Xero expects for If-Modified-Since: yyyy-mm-ddThh:mm:ss */
function formatXeroIfModifiedSince(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "").replace(/Z$/, "");
}

async function xeroPost(token: string, tenantId: string, path: string, body: unknown): Promise<{ ok: boolean; json?: any; text?: string; status: number }> {
  const res = await fetch(`${XERO_API}/${path}`, {
    method: "POST",
    headers: xeroHeaders(token, tenantId),
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: any;
  try { json = JSON.parse(text); } catch { json = undefined; }
  return { ok: res.ok, json, text, status: res.status };
}

export function normalizePoNumberKey(poNumber: string): string {
  return String(poNumber || "").trim().replace(/^PO[#\-]?\s*/i, "").trim();
}

export function poDocNumbersMatch(poNumber: string, docNumber: string | undefined): boolean {
  if (!docNumber) return false;
  const a = normalizePoNumberKey(poNumber);
  const b = String(docNumber).trim();
  return a === b || String(poNumber).trim() === b;
}

function generatePoNumber(): string {
  const n = Math.floor(Date.now() / 1000) % 100000;
  return `PO#${String(n).padStart(5, "0")}`;
}

function parseXeroDate(v: any): Date | null {
  if (!v) return null;
  const m = String(v).match(/\/Date\((\d+)(?:[+-]\d+)?\)\//);
  if (m) return new Date(Number(m[1]));
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Format a Xero date value as YYYY-MM-DD for MySQL DATE columns. */
function formatXeroDateOnly(v: any): string | null {
  const d = parseXeroDate(v);
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

function vendorXeroId(vendor: Vendor): string | null {
  const c = (vendor.vendorCode || "").trim();
  return c.toLowerCase().startsWith("xero-") ? c.slice(5).trim() || null : null;
}

function customerXeroId(customer: Customer | null | undefined): string | null {
  if (!customer) return null;
  const m = (customer.customerCode || "").trim().match(/^XERO-([a-f0-9-]+)(?:-\d+)?$/i);
  return m ? m[1] : null;
}

async function resolveVendorXeroContactId(vendorId: number, vendor: Vendor): Promise<string | null> {
  const mapped = await lookupMappedExternalId("xero", "vendor", vendorId);
  if (mapped) return mapped;
  return vendorXeroId(vendor);
}

async function resolveCustomerXeroContactId(customerId: number, customer: Customer | null | undefined): Promise<string | null> {
  if (!customer) return null;
  const mapped = await lookupMappedExternalId("xero", "customer", customerId);
  if (mapped) return mapped;
  return customerXeroId(customer);
}

export async function resolveXeroItemId(mrpItemId: number | null | undefined): Promise<string | null> {
  if (!mrpItemId) return null;
  const mapped = await lookupMappedExternalId("xero", "item", mrpItemId);
  if (mapped) return mapped;
  const itemRepo = AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { id: mrpItemId } });
  return item?.xeroItemId?.trim() || null;
}

export async function resolveXeroVendor(xeroContactId: string, displayName: string): Promise<number | null> {
  const mappedId = await lookupMappedMrpId("xero", "vendor", xeroContactId);
  if (mappedId) return mappedId;

  const repo = AppDataSource.getRepository(Vendor);
  const byCode = await repo.findOne({ where: { vendorCode: `XERO-${xeroContactId}` } });
  if (byCode) {
    await confirmAccountingMapping({
      provider: "xero",
      entity_type: "vendor",
      mrp_id: byCode.id,
      mrp_code: byCode.vendorCode,
      mrp_name: byCode.vendorName,
      external_id: xeroContactId,
      external_name: displayName,
    });
    return byCode.id;
  }
  const byName = await repo.findOne({ where: { vendorName: displayName } });
  if (byName) {
    await confirmAccountingMapping({
      provider: "xero",
      entity_type: "vendor",
      mrp_id: byName.id,
      mrp_code: byName.vendorCode,
      mrp_name: byName.vendorName,
      external_id: xeroContactId,
      external_name: displayName,
    });
    return byName.id;
  }
  const created = repo.create({
    vendorCode: await nextHumanVendorCode(),
    vendorName: displayName || `Vendor ${xeroContactId.slice(0, 8)}`,
    pointOfContact: null, phoneNo: "", emailAddress: null,
    shippingMethod: null, address: null, paymentTerms: null,
    speciality: null, attachments: null, lead_time_days: null,
  });
  await repo.save(created);
  await confirmAccountingMapping({
    provider: "xero",
    entity_type: "vendor",
    mrp_id: created.id,
    mrp_code: created.vendorCode,
    mrp_name: created.vendorName,
    external_id: xeroContactId,
    external_name: displayName,
  });
  return created.id;
}

export async function resolveXeroCustomer(xeroContactId: string, displayName: string): Promise<number | null> {
  const mappedId = await lookupMappedMrpId("xero", "customer", xeroContactId);
  if (mappedId) return mappedId;

  const repo = AppDataSource.getRepository(Customer);
  const code = `XERO-${xeroContactId}`;
  const byCode = await repo.findOne({ where: { customerCode: code } });
  if (byCode) {
    await confirmAccountingMapping({
      provider: "xero",
      entity_type: "customer",
      mrp_id: byCode.id,
      mrp_code: byCode.customerCode,
      mrp_name: byCode.customerName,
      external_id: xeroContactId,
      external_name: displayName,
    });
    return byCode.id;
  }
  const byName = await repo.findOne({ where: { customerName: displayName } });
  if (byName) {
    await confirmAccountingMapping({
      provider: "xero",
      entity_type: "customer",
      mrp_id: byName.id,
      mrp_code: byName.customerCode,
      mrp_name: byName.customerName,
      external_id: xeroContactId,
      external_name: displayName,
    });
    return byName.id;
  }

  const created = repo.create({
    customerCode: await nextHumanCustomerCode(),
    customerName: displayName || `Customer ${xeroContactId.slice(0, 8)}`,
    phoneNo: "", emailAddress: null, shippingMethod: null, address: null,
    billingAddress: null, shippingAddress: null, paymentTerms: null,
    notes: null, pointsOfContact: null, attachments: null,
  });
  await repo.save(created);
  await confirmAccountingMapping({
    provider: "xero",
    entity_type: "customer",
    mrp_id: created.id,
    mrp_code: created.customerCode,
    mrp_name: created.customerName,
    external_id: xeroContactId,
    external_name: displayName,
  });
  return created.id;
}

function mapXeroPoLineItems(xeroPo: any, tenantId: string, xeroPoId: string) {
  const lines = xeroPo.LineItems || [];
  return lines.map((line: any, idx: number) => {
    const qty = Number(line.Quantity ?? 1);
    const unitPrice = Number(line.UnitAmount ?? 0);
    const amount = Number(line.LineAmount ?? qty * unitPrice);
    log({
      level: "debug", component: "xero-po-inbound", tenantId, xeroEntityId: xeroPoId,
      action: "line_map", lineIndex: idx, lineQty: qty, lineAmount: amount, reason: "processing_line",
    });
    return {
      item_number: line.ItemCode || line.Description || "Item",
      item_description: line.Description || line.ItemCode || "Item",
      unit_price: unitPrice, order_quantity: qty, pieces: Math.round(qty), subtotal: amount,
      accounting_code: line.AccountCode || null, item_notes: null,
      expected_receive_date: formatXeroDateOnly(xeroPo.DeliveryDate || xeroPo.Date),
      parent_item_id: null as null,
      item_id: null as number | null,
      _xeroItemId: line.Item?.ItemID ? String(line.Item.ItemID) : (line.ItemID ? String(line.ItemID) : null),
    };
  });
}

async function attachWarehouseItemsToPoLines(
  lines: ReturnType<typeof mapXeroPoLineItems>,
  resolveLine?: (
    line: ReturnType<typeof mapXeroPoLineItems>[number],
    idx: number
  ) => Promise<{
    item_id: number | null;
    item_number?: string;
    item_description?: string;
  } | null>
): Promise<
  Array<{
    item_number: string;
    item_description: string;
    unit_price: number;
    order_quantity: number;
    pieces: number;
    subtotal: number;
    accounting_code: string | null;
    item_notes: null;
    expected_receive_date: string | null;
    parent_item_id: null;
    item_id: number | null;
  }>
> {
  const { ensureAmpraCoreItemFromXeroLine } = await import("./xeroMasterData.service.js");
  const out: Array<{
    item_number: string;
    item_description: string;
    unit_price: number;
    order_quantity: number;
    pieces: number;
    subtotal: number;
    accounting_code: string | null;
    item_notes: null;
    expected_receive_date: string | null;
    parent_item_id: null;
    item_id: number | null;
  }> = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (resolveLine) {
      const custom = await resolveLine(line, idx);
      if (custom) {
        out.push({
          item_number: custom.item_number || line.item_number,
          item_description: custom.item_description || line.item_description,
          unit_price: line.unit_price,
          order_quantity: line.order_quantity,
          pieces: line.pieces,
          subtotal: line.subtotal,
          accounting_code: line.accounting_code,
          item_notes: line.item_notes,
          expected_receive_date: line.expected_receive_date,
          parent_item_id: line.parent_item_id,
          item_id: custom.item_id,
        });
        continue;
      }
    }
    const resolved = await ensureAmpraCoreItemFromXeroLine({
      xeroItemId: line._xeroItemId,
      itemCode: line.item_number,
      description: line.item_description,
      unitPrice: line.unit_price,
      autoCreate: true,
    });
    out.push({
      item_number: resolved.lineItemNumber || line.item_number,
      item_description: resolved.lineItemDescription || line.item_description,
      unit_price: line.unit_price,
      order_quantity: line.order_quantity,
      pieces: line.pieces,
      subtotal: line.subtotal,
      accounting_code: line.accounting_code,
      item_notes: line.item_notes,
      expected_receive_date: line.expected_receive_date,
      parent_item_id: line.parent_item_id,
      item_id: resolved.itemId,
    });
  }
  return out;
}

async function replacePurchaseOrderLineItems(
  poId: number,
  items: Array<{
    item_number: string;
    item_description: string;
    unit_price: number;
    order_quantity: number;
    pieces: number;
    subtotal: number;
    accounting_code: string | null;
    item_notes: null;
    expected_receive_date: string | null;
    parent_item_id: null;
    item_id: number | null;
  }>
): Promise<void> {
  const itemRepo = AppDataSource.getRepository(PurchaseOrderItem);
  await itemRepo.delete({ poId });
  for (const it of items) {
    await itemRepo.save(itemRepo.create({
      poId, itemNumber: it.item_number, itemDescription: it.item_description,
      unitPrice: Number(it.unit_price), orderQuantity: Number(it.order_quantity),
      pieces: it.pieces, subtotal: Number(it.subtotal),
      accountingCode: it.accounting_code, itemNotes: it.item_notes,
      expectedReceiveDate: it.expected_receive_date, parentItemId: it.parent_item_id,
      itemId: it.item_id, addToCalendar: 0, calendarEventId: null,
    }));
  }
}

function mapXeroInvoiceLineItems(inv: any, tenantId: string, invoiceId: string) {
  const lines = inv.LineItems || [];
  return lines
    .filter((line: any) => line.LineItemID || line.Description)
    .map((line: any, idx: number) => {
      const qty = Number(line.Quantity ?? 1);
      const unit = Number(line.UnitAmount ?? 0);
      const total = Number(line.LineAmount ?? qty * unit);
      log({
        level: "debug", component: "xero-so-inbound", tenantId, xeroEntityId: invoiceId,
        action: "line_map", lineIndex: idx, lineQty: qty, lineAmount: total, reason: "processing_line",
      });
      return {
        itemTitle: line.Description || line.ItemCode || "Item",
        itemSubtitle: line.ItemCode || null,
        price: unit, quantity: qty, total, itemId: null as null,
      };
    });
}

async function replaceSalesOrderItemsFromXero(salesOrderId: number, lines: ReturnType<typeof mapXeroInvoiceLineItems>): Promise<void> {
  const itemRepo = AppDataSource.getRepository(SalesOrderItem);
  await itemRepo.createQueryBuilder().delete().where("sales_order_id = :id", { id: salesOrderId }).execute();
  const soRef = { id: salesOrderId } as SalesOrder;
  for (const row of lines) {
    await itemRepo.save(itemRepo.create({
      salesOrder: soRef, itemTitle: row.itemTitle, itemSubtitle: row.itemSubtitle,
      price: row.price, quantity: row.quantity, total: row.total, itemId: row.itemId,
      ordered_date: null, production_due_date: null, ship_by_date: null,
      delivery_due_date: null, estimated_low_priority_date: null, estimated_moderate_priority_date: null,
    }));
  }
}

async function findPurchaseOrderForInboundSync(
  tenantId: string, xeroPoId: string, vendorId: number, docNumber: string | undefined, logStart: number
): Promise<{ po: PurchaseOrder | null; reason: string }> {
  const poRepo = AppDataSource.getRepository(PurchaseOrder);
  const byXero = await poRepo.findOne({ where: { xeroTenantId: tenantId, xeroPoId } });
  if (byXero) {
    log({ level: "info", component: "xero-po-inbound", tenantId, xeroEntityId: xeroPoId, mrpEntityId: byXero.id, action: "dedupe", reason: "matched_xero_po_id", durationMs: Date.now() - logStart });
    return { po: byXero, reason: "matched_xero_po_id" };
  }

  const legacyQuote = await poRepo.findOne({ where: { quoteRef: `XERO-${xeroPoId}` } });
  if (legacyQuote) {
    return { po: legacyQuote, reason: "matched_legacy_quote_ref" };
  }

  if (docNumber) {
    const candidates = await poRepo.find({ where: { vendorId, xeroPoId: IsNull() } });
    const matches = candidates.filter((p) => poDocNumbersMatch(p.poNumber, docNumber));
    if (matches.length === 1) return { po: matches[0], reason: "matched_doc_number_and_vendor" };
    if (matches.length > 1) return { po: null, reason: "ambiguous" };
  }

  return { po: null, reason: "not_found" };
}

async function findSalesOrderForInboundInvoice(
  tenantId: string, invoiceId: string, logStart: number
): Promise<{ so: SalesOrder | null; reason: string }> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const byInv = await soRepo.findOne({ where: { xeroTenantId: tenantId, xeroInvoiceId: invoiceId } });
  if (byInv) {
    log({ level: "info", component: "xero-so-inbound", tenantId, xeroEntityId: invoiceId, mrpEntityId: byInv.id, action: "dedupe", reason: "matched_xero_invoice_id", durationMs: Date.now() - logStart });
    return { so: byInv, reason: "matched_xero_invoice_id" };
  }
  return { so: null, reason: "not_found" };
}

function mapXeroPoStatus(status: string | undefined): string {
  const s = String(status || "").toUpperCase();
  if (s === "DRAFT") return "Draft";
  if (s === "BILLED") return "Received";
  return "Ordered";
}

export async function syncPurchaseOrderFromXero(
  tenantId: string,
  xeroPoId: string,
  options: {
    /** When true, existing linked POs are left untouched (Fetch All — no duplicates / no overwrite). */
    skipIfExists?: boolean;
    /** Allow import even when XERO_SYNC_PO_INBOUND is off (explicit UI Fetch All). */
    forceManualImport?: boolean;
    resolveLineItem?: (
      line: {
        item_number: string;
        item_description: string;
        unit_price: number;
        _xeroItemId: string | null;
      },
      idx: number
    ) => Promise<{
      item_id: number | null;
      item_number?: string;
      item_description?: string;
    } | null>;
  } = {}
): Promise<{ ok: boolean; mrpPoId?: number; skipped?: boolean; error?: string; reason?: string }> {
  const t0 = Date.now();
  const normalizedTenant = String(tenantId).trim();
  const normalizedPoId = String(xeroPoId).trim();

  if (!isInboundXeroPurchaseOrderEnabled() && !options.forceManualImport) {
    return { ok: true, skipped: true };
  }

  return withInflightLock(`xero-po:${normalizedTenant}:${normalizedPoId}`, async () => {
    try {
      const token = await getAccessToken(normalizedTenant);
      if (!token) return { ok: false, error: "Xero OAuth not configured or token refresh failed" };

      const { json } = await xeroGet(token, normalizedTenant, `PurchaseOrders/${normalizedPoId}`);
      const xeroPo = json?.PurchaseOrders?.[0];
      if (!xeroPo) return { ok: false, error: "Failed to fetch Purchase Order from Xero" };

      const contact = xeroPo.Contact || {};
      const contactId = contact.ContactID || "";
      const contactName = contact.Name || "";
      if (!contactId) return { ok: false, error: "Xero PO has no vendor contact" };

      const vendorId = await resolveXeroVendor(contactId, contactName);
      if (!vendorId) return { ok: false, error: "Could not resolve or create vendor" };

      const rawItems = mapXeroPoLineItems(xeroPo, normalizedTenant, normalizedPoId);
      const items = await attachWarehouseItemsToPoLines(rawItems, options.resolveLineItem);
      if (items.length === 0) return { ok: false, error: "Xero PO has no line items" };

      const docNumber = xeroPo.PurchaseOrderNumber ? String(xeroPo.PurchaseOrderNumber).trim() : undefined;
      const { po: existing, reason: findReason } = await findPurchaseOrderForInboundSync(normalizedTenant, normalizedPoId, vendorId, docNumber, t0);
      if (findReason === "ambiguous") return { ok: false, error: "Ambiguous local PO match for Xero PO number" };

      const poRepo = AppDataSource.getRepository(PurchaseOrder);

      if (existing) {
        if (options.skipIfExists) {
          // Still backfill AmpraCore warehouse items if PO lines were imported without them
          const itemRepo = AppDataSource.getRepository(PurchaseOrderItem);
          const existingLines = await itemRepo.find({ where: { poId: existing.id } });
          const missingWarehouse = existingLines.some((l) => !l.itemId);
          if (!missingWarehouse) {
            return { ok: true, skipped: true, mrpPoId: existing.id, reason: "already_exists" };
          }
          await replacePurchaseOrderLineItems(existing.id, items);
          return { ok: true, mrpPoId: existing.id, reason: "backfilled_items" };
        }
        existing.xeroTenantId = normalizedTenant;
        existing.xeroPoId = normalizedPoId;
        existing.xeroPoNumber = docNumber ?? existing.xeroPoNumber;
        existing.vendorId = vendorId;
        existing.createdDate = parseXeroDate(xeroPo.Date) || existing.createdDate;
        existing.status = mapXeroPoStatus(xeroPo.Status);
        if (docNumber && !(existing.poNumber || "").trim()) existing.poNumber = docNumber;
        await poRepo.save(existing);
        await replacePurchaseOrderLineItems(existing.id, items);
        return { ok: true, mrpPoId: existing.id };
      }

      const po = poRepo.create({
        poNumber: docNumber || generatePoNumber(),
        vendorId,
        createdDate: parseXeroDate(xeroPo.Date) || new Date(),
        status: mapXeroPoStatus(xeroPo.Status),
        poType: "Standard", receivingStatus: null,
        notesToVendor: xeroPo.Reference || null,
        discount: "0", tax: "0", receivedQuantityTotal: 0, createdByUserId: 0,
        shipTo: null, billTo: null, leadTimeDays: null,
        quoteRef: null,
        xeroTenantId: normalizedTenant,
        xeroPoId: normalizedPoId,
        xeroPoNumber: docNumber ?? null,
        requiredDocumentation: null, salesOrderId: null, salesOrderItemJobId: null,
      });

      try {
        await poRepo.save(po);
      } catch (err: any) {
        if (isUniqueViolation(err)) {
          const reloaded = await poRepo.findOne({ where: { xeroTenantId: normalizedTenant, xeroPoId: normalizedPoId } });
          if (reloaded) {
            if (options.skipIfExists) {
              return { ok: true, skipped: true, mrpPoId: reloaded.id, reason: "already_exists" };
            }
            await replacePurchaseOrderLineItems(reloaded.id, items);
            return { ok: true, mrpPoId: reloaded.id };
          }
        }
        throw err;
      }
      await replacePurchaseOrderLineItems(po.id, items);
      return { ok: true, mrpPoId: po.id };
    } catch (err: any) {
      log({ level: "error", component: "xero-po-inbound", tenantId: normalizedTenant, xeroEntityId: normalizedPoId, action: "error", errorMessage: err.message, durationMs: Date.now() - t0 });
      return { ok: false, error: err.message };
    }
  });
}

export async function syncInvoiceFromXero(
  tenantId: string,
  invoiceId: string
): Promise<{
  ok: boolean;
  skipped?: boolean;
  action?: "create" | "update";
  mrpSoId?: number;
  invoiceId?: number;
  error?: string;
}> {
  if (!isInboundXeroInvoiceEnabled()) {
    return { ok: true, skipped: true };
  }

  const { syncInvoiceEntityFromXero } = await import("./xeroInvoice.service.js");
  const r = await syncInvoiceEntityFromXero(tenantId, invoiceId, { autoLinkSalesOrder: true });
  if (!r.ok) return { ok: false, error: r.error };
  if (r.skipped) return { ok: true, skipped: true };
  return {
    ok: true,
    action: r.action,
    invoiceId: r.invoiceId,
    mrpSoId: r.suggestedSalesOrderId || undefined,
  };
}

export async function createOrUpdatePurchaseOrderInXero(
  mrpPoId: number,
  options: { allowCreate?: boolean } = {}
): Promise<{ ok: boolean; error?: string; skipped?: boolean; code?: string; xeroPoId?: string; vendorId?: number; vendorName?: string }> {
  if (!isOutboundXeroPurchaseOrderEnabled()) return { ok: true, skipped: true };

  const tenant = await getPrimaryXeroTenantId();
  if (!tenant) return { ok: false, error: "No Xero tenant configured" };

  const accountCode = (process.env.XERO_DEFAULT_PO_ACCOUNT_CODE || "").trim();
  if (!accountCode) return { ok: false, error: "XERO_DEFAULT_PO_ACCOUNT_CODE not configured" };

  try {
    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const po = await poRepo.findOne({ where: { id: mrpPoId }, relations: ["vendor", "items"] });
    if (!po || !po.items?.length) return { ok: false, error: "PO not found or has no lines" };

    const existingXeroPoId = (po.xeroPoId || "").trim();
    // Auto-save path: only update POs already linked from Xero.
    // Explicit "Send to Xero" passes allowCreate to create a new Xero PO.
    // Skip before token refresh so AmpraCore-native creates don't burn the refresh token.
    if (!existingXeroPoId && !options.allowCreate) {
      log({
        level: "info",
        component: "xero-po-outbound",
        tenantId: tenant,
        mrpEntityId: mrpPoId,
        action: "skip",
        reason: "not_linked_to_xero",
      });
      return { ok: true, skipped: true };
    }

    const token = await getAccessToken(tenant);
    if (!token) return { ok: false, error: "Xero token unavailable" };

    const xeroContactId = await resolveVendorXeroContactId(po.vendorId, po.vendor);
    if (!xeroContactId) {
      return {
        ok: false,
        code: "VENDOR_NOT_LINKED",
        error: "Vendor is not linked to a Xero contact",
        vendorId: po.vendorId,
        vendorName: po.vendor?.vendorName || undefined,
      };
    }

    const LineItems = po.items.map((it) => ({
      Description: it.itemDescription || it.itemNumber,
      Quantity: Number(it.orderQuantity),
      UnitAmount: Number(it.unitPrice),
      AccountCode: accountCode,
      LineAmount: Number(it.subtotal ?? it.orderQuantity * Number(it.unitPrice)),
    }));

    const payload: Record<string, unknown> = {
      Contact: { ContactID: xeroContactId },
      Date: (po.createdDate instanceof Date ? po.createdDate : new Date(po.createdDate)).toISOString().slice(0, 10),
      LineItems,
      Reference: po.poNumber,
      Status: "AUTHORISED",
    };
    if (existingXeroPoId) payload.PurchaseOrderID = existingXeroPoId;

    const result = await xeroPost(token, tenant, "PurchaseOrders", { PurchaseOrders: [payload] });
    const saved = result.json?.PurchaseOrders?.[0];
    if (!result.ok || !saved?.PurchaseOrderID) {
      const detail = result.text?.slice(0, 300) || `HTTP ${result.status}`;
      return { ok: false, error: `Xero rejected purchase order payload (${detail})` };
    }

    po.xeroTenantId = tenant;
    po.xeroPoId = String(saved.PurchaseOrderID);
    po.xeroPoNumber = saved.PurchaseOrderNumber != null ? String(saved.PurchaseOrderNumber) : po.xeroPoNumber;
    await poRepo.save(po);
    log({
      level: "info",
      component: "xero-po-outbound",
      tenantId: tenant,
      mrpEntityId: mrpPoId,
      xeroEntityId: po.xeroPoId,
      action: existingXeroPoId ? "update" : "create",
      reason: options.allowCreate && !existingXeroPoId ? "explicit_send_to_xero" : "pushed_to_xero",
    });
    return { ok: true, xeroPoId: po.xeroPoId };
  } catch (err: any) {
    return { ok: false, error: err.message };
  }
}

/**
 * Explicit create-in-Xero for AmpraCore-native POs (Send to Xero button).
 * Does not run on normal save.
 */
export async function sendPurchaseOrderToXero(mrpPoId: number): Promise<{
  ok: boolean;
  error?: string;
  code?: string;
  xeroPoId?: string;
  vendorId?: number;
  vendorName?: string;
  alreadyLinked?: boolean;
}> {
  if (!isOutboundXeroPurchaseOrderEnabled()) {
    return { ok: false, error: "XERO_SYNC_PO_OUTBOUND is disabled" };
  }

  const poRepo = AppDataSource.getRepository(PurchaseOrder);
  const po = await poRepo.findOne({ where: { id: mrpPoId }, relations: ["vendor"] });
  if (!po) return { ok: false, error: "PO not found" };

  if ((po.xeroPoId || "").trim()) {
    return {
      ok: false,
      code: "ALREADY_LINKED",
      error: "This PO is already linked to Xero",
      xeroPoId: po.xeroPoId || undefined,
      alreadyLinked: true,
    };
  }

  return createOrUpdatePurchaseOrderInXero(mrpPoId, { allowCreate: true });
}

/**
 * Explicitly create a Xero supplier contact from an AmpraCore vendor, then map it.
 * Never called automatically — only from a confirmed UI action.
 */
export async function createXeroSupplierContactFromVendor(vendorId: number): Promise<{
  ok: boolean;
  contactId?: string;
  contactName?: string;
  error?: string;
  code?: string;
}> {
  if (!isXeroEnabled()) {
    return { ok: false, error: "Xero integration is disabled" };
  }

  const vendorRepo = AppDataSource.getRepository(Vendor);
  const vendor = await vendorRepo.findOne({ where: { id: vendorId } });
  if (!vendor) return { ok: false, error: "Vendor not found" };

  const existing = await resolveVendorXeroContactId(vendorId, vendor);
  if (existing) {
    return { ok: true, contactId: existing, contactName: vendor.vendorName, code: "ALREADY_LINKED" };
  }

  const tenant = await getPrimaryXeroTenantId();
  if (!tenant) return { ok: false, error: "No Xero tenant configured" };
  const token = await getAccessToken(tenant);
  if (!token) return { ok: false, error: "Xero token unavailable" };

  const contactPayload: Record<string, unknown> = {
    // Preserve AmpraCore spelling exactly (e.g. "BaySide Club"), only trim edges
    Name: String(vendor.vendorName || "").trim(),
    IsSupplier: true,
    IsCustomer: false,
  };
  if (vendor.emailAddress) contactPayload.EmailAddress = vendor.emailAddress;
  if (vendor.phoneNo) {
    contactPayload.Phones = [{ PhoneType: "DEFAULT", PhoneNumber: vendor.phoneNo }];
  }

  const result = await xeroPost(token, tenant, "Contacts", { Contacts: [contactPayload] });
  const saved = result.json?.Contacts?.[0];
  const contactId = saved?.ContactID ? String(saved.ContactID).trim() : "";
  if (!result.ok || !contactId) {
    const detail = result.text?.slice(0, 300) || `HTTP ${result.status}`;
    return { ok: false, error: `Xero rejected contact create (${detail})` };
  }

  await confirmAccountingMapping({
    provider: "xero",
    entity_type: "vendor",
    mrp_id: vendorId,
    mrp_code: vendor.vendorCode,
    mrp_name: vendor.vendorName,
    external_id: contactId,
    external_name: saved.Name != null ? String(saved.Name) : vendor.vendorName,
  });

  log({
    level: "info",
    component: "xero-po-outbound",
    tenantId: tenant,
    mrpEntityId: vendorId,
    xeroEntityId: contactId,
    action: "create",
    reason: "explicit_vendor_contact_create",
  });

  return {
    ok: true,
    contactId,
    contactName: saved.Name != null ? String(saved.Name) : vendor.vendorName,
  };
}

/**
 * Explicitly create a Xero customer contact from an AmpraCore customer, then map it.
 */
export async function createXeroCustomerContactFromCustomer(customerId: number): Promise<{
  ok: boolean;
  contactId?: string;
  contactName?: string;
  error?: string;
  code?: string;
}> {
  if (!isXeroEnabled()) {
    return { ok: false, error: "Xero integration is disabled" };
  }

  const customerRepo = AppDataSource.getRepository(Customer);
  const customer = await customerRepo.findOne({ where: { id: customerId } });
  if (!customer) return { ok: false, error: "Customer not found" };

  const existing = await resolveCustomerXeroContactId(customerId, customer);
  if (existing) {
    return { ok: true, contactId: existing, contactName: customer.customerName, code: "ALREADY_LINKED" };
  }

  const tenant = await getPrimaryXeroTenantId();
  if (!tenant) return { ok: false, error: "No Xero tenant configured" };
  const token = await getAccessToken(tenant);
  if (!token) return { ok: false, error: "Xero token unavailable" };

  const contactPayload: Record<string, unknown> = {
    Name: String(customer.customerName || "").trim(),
    IsCustomer: true,
    IsSupplier: false,
  };
  if (customer.emailAddress) contactPayload.EmailAddress = customer.emailAddress;
  if (customer.phoneNo) {
    contactPayload.Phones = [{ PhoneType: "DEFAULT", PhoneNumber: customer.phoneNo }];
  }
  const addresses = buildXeroContactAddresses({
    billingAddress: customer.billingAddress,
    shippingAddress: customer.shippingAddress,
    fallbackAddress: customer.address,
  });
  if (addresses) contactPayload.Addresses = addresses;

  const result = await xeroPost(token, tenant, "Contacts", { Contacts: [contactPayload] });
  const saved = result.json?.Contacts?.[0];
  const contactId = saved?.ContactID ? String(saved.ContactID).trim() : "";
  if (!result.ok || !contactId) {
    const detail = result.text?.slice(0, 300) || `HTTP ${result.status}`;
    return { ok: false, error: `Xero rejected contact create (${detail})` };
  }

  await confirmAccountingMapping({
    provider: "xero",
    entity_type: "customer",
    mrp_id: customerId,
    mrp_code: customer.customerCode,
    mrp_name: customer.customerName,
    external_id: contactId,
    external_name: saved.Name != null ? String(saved.Name) : customer.customerName,
  });

  log({
    level: "info",
    component: "xero-so-outbound",
    tenantId: tenant,
    mrpEntityId: customerId,
    xeroEntityId: contactId,
    action: "create",
    reason: "explicit_customer_contact_create",
  });

  return {
    ok: true,
    contactId,
    contactName: saved.Name != null ? String(saved.Name) : customer.customerName,
  };
}

/** @deprecated SO save must not create Xero invoices — use Invoice send-to-xero. */
export async function createOrUpdateSalesOrderInXero(mrpSoId: number): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  log({
    level: "info",
    component: "xero-so-outbound",
    mrpEntityId: mrpSoId,
    action: "skip",
    reason: "so_to_xero_invoice_disabled_use_invoice_entity",
  });
  return { ok: true, skipped: true };
}

const POLL_PAGE_SIZE = 100;
/** Overlap when re-querying so edge-of-window updates / failed syncs get another chance. */
const POLL_OVERLAP_MS = 2 * 60 * 1000;

function pollLookbackMs(envName: string, defaultHours: number): number {
  const hours = Number(process.env[envName] || defaultHours);
  const safe = Number.isFinite(hours) && hours > 0 ? hours : defaultHours;
  return safe * 60 * 60 * 1000;
}

export interface XeroPollTenantResult {
  tenantId: string;
  mode: "full" | "incremental" | "initial_lookback";
  since: string | null;
  listed: number;
  synced: number;
  errors: number;
  skipped: number;
  cursorAdvanced: boolean;
  error?: string;
}

export interface XeroPollResult {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  tenants: XeroPollTenantResult[];
}

export type XeroPollOptions = {
  /** Ignore watermark and list every page (no If-Modified-Since). */
  full?: boolean;
};

async function listXeroEntityIds(
  tenantId: string,
  resource: "PurchaseOrders" | "Invoices",
  idField: "PurchaseOrderID" | "InvoiceID",
  since: Date | null,
  queryExtra = ""
): Promise<{ ok: boolean; ids: string[]; error?: string }> {
  const normalizedTenant = String(tenantId).trim();
  const token = await getAccessToken(normalizedTenant);
  if (!token) {
    return { ok: false, ids: [], error: "Xero OAuth not configured or token refresh failed" };
  }

  const ids: string[] = [];
  const extraHeaders = since
    ? { "If-Modified-Since": formatXeroIfModifiedSince(since) }
    : undefined;
  let page = 1;

  for (;;) {
    const sep = queryExtra ? `&${queryExtra.replace(/^\?/, "").replace(/^&/, "")}` : "";
    const path = `${resource}?page=${page}${sep}`;
    const { status, json } = await xeroGet(token, normalizedTenant, path, extraHeaders);

    if (status === 304) break;
    if (status < 200 || status >= 300 || !json) {
      return {
        ok: false,
        ids,
        error: `Xero ${resource} list failed (HTTP ${status})`,
      };
    }

    const batch: Array<Record<string, unknown>> = Array.isArray(json[resource]) ? json[resource] : [];
    for (const row of batch) {
      const id = row?.[idField] != null ? String(row[idField]).trim() : "";
      if (id) ids.push(id);
    }

    if (batch.length < POLL_PAGE_SIZE) break;
    page += 1;
    if (page > 200) {
      return { ok: false, ids, error: `Xero ${resource} pagination exceeded safety limit` };
    }
  }

  return { ok: true, ids: [...new Set(ids)] };
}

/** @deprecated use listXeroEntityIds — kept for callers expecting the old name */
export async function listPurchaseOrderIdsModifiedSince(
  tenantId: string,
  since: Date
): Promise<{ ok: boolean; ids: string[]; error?: string }> {
  return listXeroEntityIds(tenantId, "PurchaseOrders", "PurchaseOrderID", since);
}

/**
 * Poll connected tenants for POs. Pass `{ full: true }` to pull every PO (all pages),
 * ignoring the watermark — use for one-shot backfill.
 */
export async function pollInboundPurchaseOrdersFromXero(
  options: XeroPollOptions = {}
): Promise<XeroPollResult> {
  if (!isInboundXeroPurchaseOrderEnabled()) {
    return { ok: true, skipped: true, reason: "XERO_SYNC_PO_INBOUND disabled", tenants: [] };
  }

  const full = Boolean(options.full);
  const connRepo = AppDataSource.getRepository(XeroConnection);
  const connections = await connRepo.find({ order: { id: "ASC" } });
  if (connections.length === 0) {
    return { ok: true, skipped: true, reason: "no_xero_connections", tenants: [] };
  }

  const tenants: XeroPollTenantResult[] = [];

  for (const conn of connections) {
    const tenantId = String(conn.tenantId || "").trim();
    if (!tenantId) continue;

    const pollStartedAt = new Date();
    let mode: XeroPollTenantResult["mode"] = "full";
    let since: Date | null = null;
    if (!full) {
      if (conn.poInboundLastSyncedAt) {
        mode = "incremental";
        since = new Date(conn.poInboundLastSyncedAt.getTime() - POLL_OVERLAP_MS);
      } else {
        mode = "initial_lookback";
        since = new Date(Date.now() - pollLookbackMs("XERO_PO_INBOUND_POLL_LOOKBACK_HOURS", 168));
      }
    }

    const tenantResult: XeroPollTenantResult = {
      tenantId,
      mode,
      since: since?.toISOString() ?? null,
      listed: 0,
      synced: 0,
      errors: 0,
      skipped: 0,
      cursorAdvanced: false,
    };

    log({
      level: "info",
      component: "xero-po-inbound",
      tenantId,
      action: "poll_start",
      reason: mode,
      extra: { since: tenantResult.since, lastSyncedAt: conn.poInboundLastSyncedAt?.toISOString() ?? null, full },
    });

    const listed = await listXeroEntityIds(tenantId, "PurchaseOrders", "PurchaseOrderID", since);
    if (!listed.ok) {
      tenantResult.errors += 1;
      tenantResult.error = listed.error;
      log({
        level: "error",
        component: "xero-po-inbound",
        tenantId,
        action: "poll_error",
        errorMessage: listed.error,
      });
      tenants.push(tenantResult);
      continue;
    }

    tenantResult.listed = listed.ids.length;

    for (const poId of listed.ids) {
      const r = await syncPurchaseOrderFromXero(tenantId, poId);
      if (r.skipped) {
        tenantResult.skipped += 1;
      } else if (r.ok) {
        tenantResult.synced += 1;
      } else {
        tenantResult.errors += 1;
        log({
          level: "warn",
          component: "xero-po-inbound",
          tenantId,
          xeroEntityId: poId,
          action: "error",
          errorMessage: r.error || "sync_failed",
        });
      }
    }

    if (tenantResult.errors === 0) {
      conn.poInboundLastSyncedAt = pollStartedAt;
      await connRepo.save(conn);
      tenantResult.cursorAdvanced = true;
    }

    log({
      level: tenantResult.errors > 0 ? "warn" : "info",
      component: "xero-po-inbound",
      tenantId,
      action: "poll_result",
      extra: { ...tenantResult },
    });

    tenants.push(tenantResult);
  }

  const anyError = tenants.some((t) => t.errors > 0);
  return { ok: !anyError, tenants };
}

/**
 * Poll connected tenants for ACCREC invoices → sales orders.
 * Pass `{ full: true }` to pull every invoice page (no If-Modified-Since).
 */
export async function pollInboundInvoicesFromXero(
  options: XeroPollOptions = {}
): Promise<XeroPollResult> {
  if (!isInboundXeroInvoiceEnabled()) {
    return { ok: true, skipped: true, reason: "XERO_SYNC_INVOICE_INBOUND disabled", tenants: [] };
  }

  const full = Boolean(options.full);
  const connRepo = AppDataSource.getRepository(XeroConnection);
  const connections = await connRepo.find({ order: { id: "ASC" } });
  if (connections.length === 0) {
    return { ok: true, skipped: true, reason: "no_xero_connections", tenants: [] };
  }

  const tenants: XeroPollTenantResult[] = [];
  // Sales invoices only (syncInvoiceFromXero also skips non-ACCREC).
  const whereAccrec = `where=${encodeURIComponent('Type=="ACCREC"')}`;

  for (const conn of connections) {
    const tenantId = String(conn.tenantId || "").trim();
    if (!tenantId) continue;

    const pollStartedAt = new Date();
    let mode: XeroPollTenantResult["mode"] = "full";
    let since: Date | null = null;
    if (!full) {
      if (conn.invoiceInboundLastSyncedAt) {
        mode = "incremental";
        since = new Date(conn.invoiceInboundLastSyncedAt.getTime() - POLL_OVERLAP_MS);
      } else {
        mode = "initial_lookback";
        since = new Date(Date.now() - pollLookbackMs("XERO_INVOICE_INBOUND_POLL_LOOKBACK_HOURS", 168));
      }
    }

    const tenantResult: XeroPollTenantResult = {
      tenantId,
      mode,
      since: since?.toISOString() ?? null,
      listed: 0,
      synced: 0,
      errors: 0,
      skipped: 0,
      cursorAdvanced: false,
    };

    log({
      level: "info",
      component: "xero-so-inbound",
      tenantId,
      action: "poll_start",
      reason: mode,
      extra: {
        since: tenantResult.since,
        lastSyncedAt: conn.invoiceInboundLastSyncedAt?.toISOString() ?? null,
        full,
      },
    });

    const listed = await listXeroEntityIds(tenantId, "Invoices", "InvoiceID", since, whereAccrec);
    if (!listed.ok) {
      tenantResult.errors += 1;
      tenantResult.error = listed.error;
      log({
        level: "error",
        component: "xero-so-inbound",
        tenantId,
        action: "poll_error",
        errorMessage: listed.error,
      });
      tenants.push(tenantResult);
      continue;
    }

    tenantResult.listed = listed.ids.length;

    for (const invoiceId of listed.ids) {
      const r = await syncInvoiceFromXero(tenantId, invoiceId);
      if (r.skipped) {
        tenantResult.skipped += 1;
      } else if (r.ok) {
        tenantResult.synced += 1;
      } else {
        tenantResult.errors += 1;
        log({
          level: "warn",
          component: "xero-so-inbound",
          tenantId,
          xeroEntityId: invoiceId,
          action: "error",
          errorMessage: r.error || "sync_failed",
        });
      }
    }

    if (tenantResult.errors === 0) {
      conn.invoiceInboundLastSyncedAt = pollStartedAt;
      await connRepo.save(conn);
      tenantResult.cursorAdvanced = true;
    }

    log({
      level: tenantResult.errors > 0 ? "warn" : "info",
      component: "xero-so-inbound",
      tenantId,
      action: "poll_result",
      extra: { ...tenantResult },
    });

    tenants.push(tenantResult);
  }

  const anyError = tenants.some((t) => t.errors > 0);
  return { ok: !anyError, tenants };
}
