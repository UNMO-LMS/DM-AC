import { AppDataSource } from "../config/data-source";
import { AccountingEntityMap, AccountingEntityType, AccountingProvider } from "../entity/AccountingEntityMap";
import { Item } from "../entity/Item";
import { Vendor } from "../entity/Vendor";
import { Customer } from "../entity/Customer";
import { XeroConnection } from "../entity/XeroConnection";
import { QuickBooksConnection } from "../entity/QuickBooksConnection";

const XERO_API = "https://api.xero.com/api.xro/2.0";
const QB_MINOR_VERSION = "65";

const qbTokenCache = new Map<string, { token: string; expiresAt: number }>();

function normalizeProvider(raw: string): AccountingProvider | null {
  const v = String(raw || "").trim().toLowerCase();
  if (v === "quickbooks" || v === "xero") return v;
  return null;
}

async function getPrimaryXeroTenantId(): Promise<string | null> {
  const repo = AppDataSource.getRepository(XeroConnection);
  const rows = await repo.find({ order: { updatedAt: "DESC", id: "DESC" }, take: 20 });
  const live = rows.find((c) => Boolean(String(c.refreshToken || "").trim()));
  if (live?.tenantId?.trim()) return live.tenantId.trim();
  return rows[0]?.tenantId?.trim() || null;
}

async function getPrimaryQuickBooksRealmId(): Promise<string | null> {
  const env = (process.env.QUICKBOOKS_REALM_ID || "").trim();
  if (env) return env;
  const repo = AppDataSource.getRepository(QuickBooksConnection);
  const conn = await repo.find({ take: 1, order: { id: "ASC" } });
  return conn[0]?.realmId?.trim() || null;
}

export async function lookupMappedExternalId(
  provider: AccountingProvider,
  entityType: AccountingEntityType,
  mrpId: number,
): Promise<string | null> {
  const repo = AppDataSource.getRepository(AccountingEntityMap);
  const row = await repo.findOne({ where: { provider, entityType, mrpId } });
  return row?.externalId?.trim() || null;
}

export async function lookupMappedMrpId(
  provider: AccountingProvider,
  entityType: AccountingEntityType,
  externalId: string,
): Promise<number | null> {
  const id = String(externalId || "").trim();
  if (!id) return null;
  const repo = AppDataSource.getRepository(AccountingEntityMap);
  const row = await repo.findOne({ where: { provider, entityType, externalId: id } });
  return row?.mrpId ?? null;
}

export async function nextHumanVendorCode(): Promise<string> {
  const repo = AppDataSource.getRepository(Vendor);
  for (let i = 0; i < 30; i++) {
    const code = `VEND-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    if (!(await repo.findOne({ where: { vendorCode: code } }))) return code;
  }
  return `VEND-${Date.now()}`;
}

export async function nextHumanCustomerCode(): Promise<string> {
  const repo = AppDataSource.getRepository(Customer);
  for (let i = 0; i < 30; i++) {
    const code = `CUST-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    if (!(await repo.findOne({ where: { customerCode: code } }))) return code;
  }
  return `CUST-${Date.now()}`;
}

/** Always go through xeroSync — never refresh Xero tokens here (single-use refresh tokens). */
async function getXeroAccessToken(tenantId: string): Promise<string | null> {
  // Lazy require avoids circular import with xeroSync.service
  const { getXeroAccessTokenForTenant } = require("./xeroSync.service") as typeof import("./xeroSync.service");
  return getXeroAccessTokenForTenant(tenantId);
}

async function getQuickBooksAccessToken(realmId: string): Promise<string | null> {
  const normalized = String(realmId).trim();
  const cached = qbTokenCache.get(normalized);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;

  const connRepo = AppDataSource.getRepository(QuickBooksConnection);
  const conn = await connRepo.findOne({ where: { realmId: normalized } });
  const refreshToken = conn?.refreshToken || (normalized === (process.env.QUICKBOOKS_REALM_ID || "").trim() ? process.env.QUICKBOOKS_REFRESH_TOKEN : "") || "";
  const clientId = process.env.QUICKBOOKS_CLIENT_ID || "";
  const clientSecret = process.env.QUICKBOOKS_CLIENT_SECRET || "";
  if (!refreshToken || !clientId || !clientSecret) return null;

  const res = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
  });
  if (!res.ok) return null;

  const data = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!data.access_token) return null;

  if (data.refresh_token && conn && data.refresh_token !== conn.refreshToken) {
    conn.refreshToken = data.refresh_token;
    await connRepo.save(conn);
  }

  qbTokenCache.set(normalized, {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  });
  return data.access_token;
}

async function getMappingsByMrpId(provider: AccountingProvider, entityType: AccountingEntityType) {
  const repo = AppDataSource.getRepository(AccountingEntityMap);
  const rows = await repo.find({ where: { provider, entityType } });
  const map = new Map<number, AccountingEntityMap>();
  for (const row of rows) map.set(row.mrpId, row);
  return map;
}

function legacyItemExternalId(provider: AccountingProvider, item: Item): { id: string | null; name: string | null } {
  if (provider === "quickbooks" && item.quickbooksItemId) {
    return { id: item.quickbooksItemId, name: item.itemName };
  }
  if (provider === "xero" && item.xeroItemId) {
    return { id: item.xeroItemId, name: item.itemName };
  }
  return { id: null, name: null };
}

function legacyVendorExternalId(provider: AccountingProvider, vendor: Vendor): { id: string | null; name: string | null } {
  const code = (vendor.vendorCode || "").trim();
  if (provider === "quickbooks" && code.toLowerCase().startsWith("qb-")) {
    return { id: code.slice(3).trim() || null, name: vendor.vendorName };
  }
  if (provider === "xero" && code.toLowerCase().startsWith("xero-")) {
    return { id: code.slice(5).trim() || null, name: vendor.vendorName };
  }
  return { id: null, name: null };
}

function legacyCustomerExternalId(provider: AccountingProvider, customer: Customer): { id: string | null; name: string | null } {
  const code = (customer.customerCode || "").trim();
  if (provider === "quickbooks") {
    const m = code.match(/^QB-(\d+)(?:-\d+)?$/i);
    if (m) return { id: m[1], name: customer.customerName };
  }
  if (provider === "xero") {
    const m = code.match(/^XERO-([a-f0-9-]+)(?:-\d+)?$/i);
    if (m) return { id: m[1], name: customer.customerName };
  }
  return { id: null, name: null };
}

export async function getItemsMappingList(provider: AccountingProvider) {
  const itemRepo = AppDataSource.getRepository(Item);
  const mrpItems = await itemRepo.find({ where: { isGroup: false }, order: { itemName: "ASC" } });
  const mappingByMrpId = await getMappingsByMrpId(provider, "item");

  return mrpItems.map((item) => {
    const existing = mappingByMrpId.get(item.id);
    const legacy = legacyItemExternalId(provider, item);
    const externalId = existing?.externalId || legacy.id;
    const externalName = existing?.externalName || legacy.name;
    return {
      map_id: existing?.id ?? null,
      mrp_id: item.id,
      mrp_code: item.itemId,
      mrp_name: item.itemName,
      item_type: item.item_type,
      external_id: externalId,
      external_name: externalName,
      mapped_by: existing?.mappedBy || (legacy.id ? "auto" : null),
      status: externalId ? "mapped" : "unmatched",
    };
  });
}

export async function getVendorsMappingList(provider: AccountingProvider) {
  const vendorRepo = AppDataSource.getRepository(Vendor);
  const mrpVendors = await vendorRepo.find({ order: { vendorName: "ASC" } });
  const mappingByMrpId = await getMappingsByMrpId(provider, "vendor");

  return mrpVendors.map((vendor) => {
    const existing = mappingByMrpId.get(vendor.id);
    const legacy = legacyVendorExternalId(provider, vendor);
    const externalId = existing?.externalId || legacy.id;
    const externalName = existing?.externalName || legacy.name;
    return {
      map_id: existing?.id ?? null,
      mrp_id: vendor.id,
      mrp_code: vendor.vendorCode,
      mrp_name: vendor.vendorName,
      external_id: externalId,
      external_name: externalName,
      mapped_by: existing?.mappedBy || (legacy.id ? "auto" : null),
      status: externalId ? "mapped" : "unmatched",
    };
  });
}

export async function getCustomersMappingList(provider: AccountingProvider) {
  const customerRepo = AppDataSource.getRepository(Customer);
  const mrpCustomers = await customerRepo.find({ order: { customerName: "ASC" } });
  const mappingByMrpId = await getMappingsByMrpId(provider, "customer");

  return mrpCustomers.map((customer) => {
    const existing = mappingByMrpId.get(customer.id);
    const legacy = legacyCustomerExternalId(provider, customer);
    const externalId = existing?.externalId || legacy.id;
    const externalName = existing?.externalName || legacy.name;
    return {
      map_id: existing?.id ?? null,
      mrp_id: customer.id,
      mrp_code: customer.customerCode,
      mrp_name: customer.customerName,
      external_id: externalId,
      external_name: externalName,
      mapped_by: existing?.mappedBy || (legacy.id ? "auto" : null),
      status: externalId ? "mapped" : "unmatched",
    };
  });
}

async function applyLegacyColumnUpdates(
  provider: AccountingProvider,
  entityType: AccountingEntityType,
  mrpId: number,
  externalId: string,
): Promise<void> {
  if (entityType === "item") {
    const itemRepo = AppDataSource.getRepository(Item);
    if (provider === "xero") {
      await itemRepo.update(mrpId, { xeroItemId: externalId });
    } else {
      await itemRepo.update(mrpId, { quickbooksItemId: externalId });
    }
  }
  // Vendors/customers: keep user-facing codes (VEND-/CUST-). Xero/QB IDs live on AccountingEntityMap.
}

export async function confirmAccountingMapping(input: {
  provider: AccountingProvider;
  entity_type: AccountingEntityType;
  mrp_id: number;
  mrp_code?: string | null;
  mrp_name?: string | null;
  external_id: string;
  external_name?: string | null;
}) {
  const repo = AppDataSource.getRepository(AccountingEntityMap);
  const externalId = String(input.external_id).trim();
  if (!externalId) throw new Error("external_id is required");

  let row = await repo.findOne({
    where: { provider: input.provider, entityType: input.entity_type, mrpId: input.mrp_id },
  });

  if (row) {
    row.externalId = externalId;
    row.externalName = input.external_name ?? row.externalName;
    row.mrpCode = input.mrp_code ?? row.mrpCode;
    row.mrpName = input.mrp_name ?? row.mrpName;
    row.mappedBy = "manual";
    await repo.save(row);
  } else {
    row = repo.create({
      provider: input.provider,
      entityType: input.entity_type,
      mrpId: input.mrp_id,
      mrpCode: input.mrp_code ?? null,
      mrpName: input.mrp_name ?? null,
      externalId,
      externalName: input.external_name ?? null,
      mappedBy: "manual",
    });
    await repo.save(row);
  }

  await applyLegacyColumnUpdates(input.provider, input.entity_type, input.mrp_id, externalId);
  return row;
}

export async function removeAccountingMapping(mapId: number): Promise<boolean> {
  const repo = AppDataSource.getRepository(AccountingEntityMap);
  const row = await repo.findOne({ where: { id: mapId } });
  if (!row) return false;

  if (row.entityType === "item") {
    const itemRepo = AppDataSource.getRepository(Item);
    if (row.provider === "xero") await itemRepo.update(row.mrpId, { xeroItemId: null });
    else await itemRepo.update(row.mrpId, { quickbooksItemId: null });
  }

  await repo.delete(row.id);
  return true;
}

export async function fetchXeroExternalItems() {
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) throw new Error("Xero not connected");

  const token = await getXeroAccessToken(tenantId);
  if (!token) throw new Error("Xero token unavailable");

  const res = await fetch(`${XERO_API}/Items`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Xero-tenant-id": tenantId,
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error("Failed to fetch Xero items");

  const json = (await res.json()) as { Items?: Array<{ ItemID?: string; Name?: string; Code?: string }> };
  return (json.Items || []).map((i) => ({
    external_id: String(i.ItemID || ""),
    external_name: i.Name || i.Code || "Item",
    external_code: i.Code || null,
  })).filter((i) => i.external_id);
}

export async function fetchXeroExternalContacts() {
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) throw new Error("Xero not connected");

  const token = await getXeroAccessToken(tenantId);
  if (!token) throw new Error("Xero token unavailable");

  const res = await fetch(`${XERO_API}/Contacts`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Xero-tenant-id": tenantId,
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error("Failed to fetch Xero contacts");

  const json = (await res.json()) as {
    Contacts?: Array<{ ContactID?: string; Name?: string; IsSupplier?: boolean; IsCustomer?: boolean }>;
  };
  return (json.Contacts || []).map((c) => ({
    external_id: String(c.ContactID || ""),
    external_name: c.Name || "Contact",
    is_supplier: Boolean(c.IsSupplier),
    is_customer: Boolean(c.IsCustomer),
  })).filter((c) => c.external_id);
}

async function qbQuery(realmId: string, accessToken: string, query: string): Promise<any[]> {
  const base = `https://quickbooks.api.intuit.com/v3/company/${realmId}/query`;
  const url = `${base}?query=${encodeURIComponent(query)}&minorversion=${QB_MINOR_VERSION}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } });
  if (!res.ok) return [];
  const json = await res.json();
  const key = Object.keys(json?.QueryResponse || {}).find((k) => k !== "maxResults" && k !== "startPosition" && k !== "totalCount");
  return key ? json.QueryResponse[key] || [] : [];
}

export async function fetchQuickBooksExternalItems() {
  const realmId = await getPrimaryQuickBooksRealmId();
  if (!realmId) throw new Error("QuickBooks not connected");

  const token = await getQuickBooksAccessToken(realmId);
  if (!token) throw new Error("QuickBooks token unavailable");

  const rows = await qbQuery(realmId, token, "SELECT Id, Name, Sku, Type FROM Item MAXRESULTS 1000");
  return rows.map((i: any) => ({
    external_id: String(i.Id || ""),
    external_name: i.Name || i.Sku || "Item",
    external_code: i.Sku || null,
    item_type: i.Type || null,
  })).filter((i: { external_id: string }) => i.external_id);
}

export async function fetchQuickBooksExternalVendors() {
  const realmId = await getPrimaryQuickBooksRealmId();
  if (!realmId) throw new Error("QuickBooks not connected");

  const token = await getQuickBooksAccessToken(realmId);
  if (!token) throw new Error("QuickBooks token unavailable");

  const rows = await qbQuery(realmId, token, "SELECT Id, DisplayName, CompanyName FROM Vendor MAXRESULTS 1000");
  return rows.map((v: any) => ({
    external_id: String(v.Id || ""),
    external_name: v.DisplayName || v.CompanyName || "Vendor",
  })).filter((v: { external_id: string }) => v.external_id);
}

export async function fetchQuickBooksExternalCustomers() {
  const realmId = await getPrimaryQuickBooksRealmId();
  if (!realmId) throw new Error("QuickBooks not connected");

  const token = await getQuickBooksAccessToken(realmId);
  if (!token) throw new Error("QuickBooks token unavailable");

  const rows = await qbQuery(realmId, token, "SELECT Id, DisplayName, CompanyName FROM Customer MAXRESULTS 1000");
  return rows.map((c: any) => ({
    external_id: String(c.Id || ""),
    external_name: c.DisplayName || c.CompanyName || "Customer",
  })).filter((c: { external_id: string }) => c.external_id);
}

export function parseMappingProvider(raw: unknown): AccountingProvider | null {
  return normalizeProvider(String(raw || ""));
}
