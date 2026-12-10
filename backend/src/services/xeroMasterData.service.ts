/**
 * Xero ↔ AmpraCore master-data helpers (vendors + items).
 * Used by explicit UI flows and by PO connect / inbound sync.
 */
import { AppDataSource } from "../config/data-source";
import { Vendor } from "../entity/Vendor";
import { Customer } from "../entity/Customer";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { isXeroEnabled } from "../config/xeroFlags";
import { confirmAccountingMapping, lookupMappedExternalId, nextHumanVendorCode } from "./accountingMapping.service";
import {
  getPrimaryXeroTenantId,
  getXeroAccessTokenForTenant,
  createXeroSupplierContactFromVendor,
  createXeroCustomerContactFromCustomer,
  resolveXeroVendor,
  resolveXeroItemId,
  sendPurchaseOrderToXero,
  syncPurchaseOrderFromXero,
} from "./xeroSync.service";
import { log } from "./xeroLogger";
import { AccountingEntityMap } from "../entity/AccountingEntityMap";

const XERO_API = "https://api.xero.com/api.xro/2.0";

/**
 * Case-insensitive name key for Xero ↔ AmpraCore matching.
 * Ignores spaces and punctuation so "GatewayMotors" ≡ "Gateway Motors".
 */
export function normalizeEntityName(name: string): string {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

async function xeroGetJson(tenantId: string, path: string): Promise<any | null> {
  const token = await getXeroAccessTokenForTenant(tenantId);
  if (!token) return null;
  const res = await fetch(`${XERO_API}/${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Xero-tenant-id": tenantId,
      Accept: "application/json",
    },
  });
  if (!res.ok) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function xeroPostJson(tenantId: string, path: string, body: unknown): Promise<{ ok: boolean; json?: any; text?: string }> {
  const token = await getXeroAccessTokenForTenant(tenantId);
  if (!token) return { ok: false, text: "token unavailable" };
  const res = await fetch(`${XERO_API}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Xero-tenant-id": tenantId,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { ok: res.ok, json, text };
}

export type XeroContactMatch = {
  external_id: string;
  external_name: string;
  is_supplier: boolean;
  is_customer: boolean;
};

export async function listXeroContactsSorted(query?: string): Promise<XeroContactMatch[]> {
  if (!isXeroEnabled()) return [];
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return [];

  const json = await xeroGetJson(tenantId, "Contacts?page=1");
  // Paginate lightly (first 5 pages / 500 contacts) for picker
  const all: XeroContactMatch[] = [];
  for (let page = 1; page <= 5; page++) {
    const pageJson = page === 1 ? json : await xeroGetJson(tenantId, `Contacts?page=${page}`);
    const batch = pageJson?.Contacts || [];
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const c of batch) {
      const id = String(c.ContactID || "").trim();
      const name = String(c.Name || "").trim();
      if (!id || !name) continue;
      all.push({
        external_id: id,
        external_name: name,
        is_supplier: Boolean(c.IsSupplier),
        is_customer: Boolean(c.IsCustomer),
      });
    }
    if (batch.length < 100) break;
  }

  const q = normalizeEntityName(query || "");
  let rows = all;
  if (q) {
    rows = all.filter((c) => normalizeEntityName(c.external_name).includes(q));
  }
  // Prefer suppliers, then A–Z
  rows.sort((a, b) => {
    if (a.is_supplier !== b.is_supplier) return a.is_supplier ? -1 : 1;
    return a.external_name.localeCompare(b.external_name, undefined, { sensitivity: "base" });
  });
  return rows;
}

export async function findMatchingXeroVendors(name: string): Promise<XeroContactMatch[]> {
  const target = normalizeEntityName(name);
  if (!target) return [];
  const all = await listXeroContactsSorted();
  return all.filter((c) => normalizeEntityName(c.external_name) === target);
}

export async function findMatchingXeroCustomers(name: string): Promise<XeroContactMatch[]> {
  const target = normalizeEntityName(name);
  if (!target) return [];
  const all = await listXeroContactsSorted();
  const customers = all.filter((c) => c.is_customer);
  const pool = customers.length ? customers : all;
  return pool.filter((c) => normalizeEntityName(c.external_name) === target);
}

export async function useExistingXeroCustomer(input: {
  external_id: string;
  external_name: string;
  mrp_customer_id: number;
  ampra_name?: string | null;
}): Promise<{ ok: boolean; customerId?: number; error?: string }> {
  const externalId = String(input.external_id || "").trim();
  const externalName = String(input.external_name || "").trim() || "Customer";
  const customerId = Number(input.mrp_customer_id);
  if (!externalId) return { ok: false, error: "external_id is required" };
  if (!Number.isFinite(customerId) || customerId <= 0) return { ok: false, error: "mrp_customer_id is required" };

  const customerRepo = AppDataSource.getRepository(Customer);
  const customer = await customerRepo.findOne({ where: { id: customerId } });
  if (!customer) return { ok: false, error: "AmpraCore customer not found" };

  const ampraName = String(input.ampra_name || customer.customerName || "").trim();
  if (ampraName && customer.customerName !== ampraName) {
    customer.customerName = ampraName;
    await customerRepo.save(customer);
  }

  if (ampraName && ampraName !== externalName) {
    const tenantId = await getPrimaryXeroTenantId();
    if (tenantId) {
      await xeroPostJson(tenantId, "Contacts", {
        Contacts: [{ ContactID: externalId, Name: ampraName, IsCustomer: true }],
      });
    }
  }

  await confirmAccountingMapping({
    provider: "xero",
    entity_type: "customer",
    mrp_id: customerId,
    mrp_code: customer.customerCode,
    mrp_name: ampraName || customer.customerName,
    external_id: externalId,
    external_name: ampraName || externalName,
  });

  return { ok: true, customerId };
}

export async function createCustomerInXeroFromAmpraCore(customerId: number): Promise<{
  ok: boolean;
  contactId?: string;
  error?: string;
}> {
  const result = await createXeroCustomerContactFromCustomer(customerId);
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, contactId: result.contactId };
}

/**
 * If this AmpraCore vendor is linked to Xero, push vendorName onto the Xero contact.
 * No-op when Xero is off or the vendor is not linked.
 */
export async function pushAmpraCoreVendorNameToXero(vendorId: number): Promise<{
  ok: boolean;
  updated: boolean;
  error?: string;
}> {
  if (!isXeroEnabled()) return { ok: true, updated: false };

  const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: vendorId } });
  if (!vendor) return { ok: false, updated: false, error: "Vendor not found" };

  const ampraName = String(vendor.vendorName || "").trim();
  if (!ampraName) return { ok: true, updated: false };

  let contactId = await lookupMappedExternalId("xero", "vendor", vendorId);
  if (!contactId) {
    const code = (vendor.vendorCode || "").trim();
    const m = code.match(/^XERO-([a-f0-9-]+)(?:-\d+)?$/i);
    contactId = m ? m[1] : null;
  }
  if (!contactId) return { ok: true, updated: false };

  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return { ok: false, updated: false, error: "No Xero tenant" };

  const result = await xeroPostJson(tenantId, "Contacts", {
    Contacts: [{ ContactID: contactId, Name: ampraName, IsSupplier: true }],
  });
  if (!result.ok) {
    return {
      ok: false,
      updated: false,
      error: `Xero name update failed (${(result.text || "").slice(0, 200)})`,
    };
  }

  await confirmAccountingMapping({
    provider: "xero",
    entity_type: "vendor",
    mrp_id: vendorId,
    mrp_code: vendor.vendorCode,
    mrp_name: ampraName,
    external_id: contactId,
    external_name: ampraName,
  });

  return { ok: true, updated: true };
}

/**
 * Link an existing Xero contact to an AmpraCore vendor (create AmpraCore row if needed).
 * AmpraCore display spelling wins: Xero contact Name is updated when it differs
 * (e.g. Xero "Gateway Motors" → AmpraCore "Gatewaymotor").
 */
export async function useExistingXeroVendor(input: {
  external_id: string;
  external_name: string;
  mrp_vendor_id?: number | null;
  /** Preferred AmpraCore spelling to store locally and push to Xero */
  ampra_name?: string | null;
}): Promise<{ ok: boolean; vendorId?: number; error?: string }> {
  const externalId = String(input.external_id || "").trim();
  const externalName = String(input.external_name || "").trim() || "Vendor";
  const ampraName = String(input.ampra_name || "").trim();
  if (!externalId) return { ok: false, error: "external_id is required" };

  let vendorId = input.mrp_vendor_id ? Number(input.mrp_vendor_id) : null;
  if (vendorId && Number.isFinite(vendorId)) {
    const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: vendorId } });
    if (!vendor) return { ok: false, error: "AmpraCore vendor not found" };
    if (ampraName && vendor.vendorName !== ampraName) {
      vendor.vendorName = ampraName;
      await AppDataSource.getRepository(Vendor).save(vendor);
    }
  } else {
    // Prefer AmpraCore spelling when creating/resolving the local vendor row
    vendorId = await resolveXeroVendor(externalId, ampraName || externalName);
    if (!vendorId) return { ok: false, error: "Could not create AmpraCore vendor" };
    if (ampraName) {
      const vendorRepo = AppDataSource.getRepository(Vendor);
      const v = await vendorRepo.findOne({ where: { id: vendorId } });
      if (v && v.vendorName !== ampraName) {
        v.vendorName = ampraName;
        await vendorRepo.save(v);
      }
    }
  }

  const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: vendorId! } });
  const preferredName = ampraName || String(vendor?.vendorName || "").trim() || externalName;

  // Push AmpraCore spelling onto the Xero supplier contact when it differs
  if (preferredName && preferredName !== externalName) {
    const tenantId = await getPrimaryXeroTenantId();
    if (tenantId) {
      await xeroPostJson(tenantId, "Contacts", {
        Contacts: [{ ContactID: externalId, Name: preferredName, IsSupplier: true }],
      });
    }
  }

  await confirmAccountingMapping({
    provider: "xero",
    entity_type: "vendor",
    mrp_id: vendorId!,
    mrp_code: vendor?.vendorCode,
    mrp_name: preferredName,
    external_id: externalId,
    external_name: preferredName,
  });

  return { ok: true, vendorId: vendorId! };
}

/**
 * Create vendor in Xero (if needed) + ensure AmpraCore mapping. AmpraCore vendor must already exist.
 */
export async function createVendorInXeroFromAmpraCore(vendorId: number): Promise<{
  ok: boolean;
  contactId?: string;
  error?: string;
}> {
  const result = await createXeroSupplierContactFromVendor(vendorId);
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, contactId: result.contactId };
}

export type XeroItemMatch = {
  external_id: string;
  external_code: string | null;
  external_name: string;
};

export async function listXeroItemsSorted(query?: string): Promise<XeroItemMatch[]> {
  if (!isXeroEnabled()) return [];
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return [];

  const all: XeroItemMatch[] = [];
  for (let page = 1; page <= 5; page++) {
    const pageJson = await xeroGetJson(tenantId, `Items?page=${page}`);
    const batch = pageJson?.Items || [];
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const i of batch) {
      const id = String(i.ItemID || "").trim();
      if (!id) continue;
      all.push({
        external_id: id,
        external_code: i.Code != null ? String(i.Code) : null,
        external_name: String(i.Name || i.Code || "Item"),
      });
    }
    if (batch.length < 100) break;
  }

  const q = normalizeEntityName(query || "");
  let rows = all;
  if (q) {
    rows = all.filter(
      (i) =>
        normalizeEntityName(i.external_name).includes(q) ||
        normalizeEntityName(i.external_code || "").includes(q)
    );
  }
  rows.sort((a, b) => a.external_name.localeCompare(b.external_name, undefined, { sensitivity: "base" }));
  return rows;
}

async function nextItemCode(): Promise<string> {
  const itemRepo = AppDataSource.getRepository(Item);
  const last = await itemRepo.find({ order: { id: "DESC" }, take: 1 });
  const nextId = last.length > 0 ? last[0].id + 1 : 1;
  return `IT#${String(nextId).padStart(4, "0")}`;
}

async function createAmpraCoreWarehouseItem(input: {
  itemIdStr: string;
  itemName: string;
  subtitle?: string | null;
  unitPrice?: number;
  xeroItemId?: string | null;
  externalNameForMap?: string;
}): Promise<Item> {
  const itemRepo = AppDataSource.getRepository(Item);
  const created = itemRepo.create({
    itemId: input.itemIdStr,
    itemName: input.itemName,
    itemImage: null as any,
    itemSubtitle: input.subtitle || null,
    perUnitPrice: Number(input.unitPrice) || 0,
    vendorId: null as any,
    vendorName: null as any,
    speciality: null as any,
    item_type: "Buy Sell",
    status: "Active",
    unit_of_measure: "Pieces",
    default_unit_price: Number(input.unitPrice) || 0,
    description: input.itemName,
    xeroItemId: input.xeroItemId || null,
  });
  await itemRepo.save(created);

  try {
    const invRepo = AppDataSource.getRepository(ItemInventory);
    await invRepo.save(
      invRepo.create({
        item_id: created.id,
        quantity_on_hand: 0,
        quantity_available: 0,
        quantity_reserved: 0,
        quantity_incoming: 0,
        quantity_demand: 0,
      } as any)
    );
  } catch {
    /* inventory optional */
  }

  if (input.xeroItemId) {
    await confirmAccountingMapping({
      provider: "xero",
      entity_type: "item",
      mrp_id: created.id,
      mrp_code: created.itemId,
      mrp_name: created.itemName,
      external_id: input.xeroItemId,
      external_name: input.externalNameForMap || input.itemName,
    });
  }

  return created;
}

/** Soft match only — does not create or mutate. Used by Fetch All PO preview prompts. */
export async function findAmpraCoreItemConflict(input: {
  xeroItemId?: string | null;
  itemCode?: string | null;
  description?: string | null;
}): Promise<{ id: number; itemId: string; itemName: string } | null> {
  const itemRepo = AppDataSource.getRepository(Item);
  const xeroItemId = (input.xeroItemId || "").trim();
  const code = (input.itemCode || "").trim();
  const name = (input.description || code || "").trim();

  if (xeroItemId) {
    const byXero = await itemRepo.findOne({ where: { xeroItemId } });
    if (byXero) return { id: byXero.id, itemId: byXero.itemId, itemName: byXero.itemName };
  }
  if (code) {
    const byCode = await itemRepo.findOne({ where: { itemId: code } });
    if (byCode) return { id: byCode.id, itemId: byCode.itemId, itemName: byCode.itemName };
  }
  const target = normalizeEntityName(name);
  if (target) {
    const candidates = await itemRepo.find({ take: 500, order: { id: "DESC" } });
    const byName = candidates.find((i) => normalizeEntityName(i.itemName) === target);
    if (byName) return { id: byName.id, itemId: byName.itemId, itemName: byName.itemName };
  }
  return null;
}

/** Find AmpraCore item by xero id, code, or normalized name — else create warehouse item. */
export async function ensureAmpraCoreItemFromXeroLine(input: {
  xeroItemId?: string | null;
  itemCode?: string | null;
  description?: string | null;
  unitPrice?: number;
  autoCreate?: boolean;
  /** Force a new warehouse row even if a similar item exists (Fetch All PO duplicate path). */
  forceDuplicate?: boolean;
  /** Explicitly use this AmpraCore item (and AmpraCore wording on the PO line). */
  preferItemId?: number | null;
}): Promise<{
  itemId: number | null;
  created: boolean;
  needsPrompt: boolean;
  match?: { id: number; itemId: string; itemName: string } | null;
  lineItemNumber?: string | null;
  lineItemDescription?: string | null;
}> {
  const itemRepo = AppDataSource.getRepository(Item);
  const xeroItemId = (input.xeroItemId || "").trim();
  const code = (input.itemCode || "").trim();
  const name = (input.description || code || "Item").trim();
  const autoCreate = input.autoCreate !== false;

  if (input.preferItemId && Number.isFinite(Number(input.preferItemId))) {
    const preferred = await itemRepo.findOne({ where: { id: Number(input.preferItemId) } });
    if (preferred) {
      if (xeroItemId && !preferred.xeroItemId) {
        preferred.xeroItemId = xeroItemId;
        await itemRepo.save(preferred);
      }
      return {
        itemId: preferred.id,
        created: false,
        needsPrompt: false,
        match: { id: preferred.id, itemId: preferred.itemId, itemName: preferred.itemName },
        lineItemNumber: preferred.itemId,
        lineItemDescription: preferred.itemName,
      };
    }
  }

  if (!input.forceDuplicate && xeroItemId) {
    const byXero = await itemRepo.findOne({ where: { xeroItemId } });
    if (byXero) {
      return {
        itemId: byXero.id,
        created: false,
        needsPrompt: false,
        match: { id: byXero.id, itemId: byXero.itemId, itemName: byXero.itemName },
        lineItemNumber: byXero.itemId,
        lineItemDescription: byXero.itemName,
      };
    }
  }

  if (!input.forceDuplicate && code) {
    const byCode = await itemRepo.findOne({ where: { itemId: code } });
    if (byCode) {
      if (xeroItemId && !byCode.xeroItemId) {
        byCode.xeroItemId = xeroItemId;
        await itemRepo.save(byCode);
      }
      return {
        itemId: byCode.id,
        created: false,
        needsPrompt: false,
        match: { id: byCode.id, itemId: byCode.itemId, itemName: byCode.itemName },
        lineItemNumber: byCode.itemId,
        lineItemDescription: byCode.itemName,
      };
    }
  }

  const target = normalizeEntityName(name);
  if (!input.forceDuplicate && target) {
    const candidates = await itemRepo.find({ take: 500, order: { id: "DESC" } });
    const byName = candidates.find((i) => normalizeEntityName(i.itemName) === target);
    if (byName) {
      if (xeroItemId && !byName.xeroItemId) {
        byName.xeroItemId = xeroItemId;
        await itemRepo.save(byName);
      }
      return {
        itemId: byName.id,
        created: false,
        needsPrompt: false,
        match: { id: byName.id, itemId: byName.itemId, itemName: byName.itemName },
        lineItemNumber: byName.itemId,
        lineItemDescription: byName.itemName,
      };
    }
  }

  if (!autoCreate && !input.forceDuplicate) {
    return { itemId: null, created: false, needsPrompt: true, match: null };
  }

  // AmpraCore wording / codes for new rows (IT#0001 style when forcing duplicate or no code)
  const itemIdStr =
    input.forceDuplicate || !code || code.length > 50 ? await nextItemCode() : code;
  const created = await createAmpraCoreWarehouseItem({
    itemIdStr,
    itemName: name,
    subtitle: code || null,
    unitPrice: input.unitPrice,
    // Duplicate warehouse rows keep AmpraCore identity; do not steal the Xero item link
    xeroItemId: input.forceDuplicate ? null : xeroItemId || null,
    externalNameForMap: name,
  });

  return {
    itemId: created.id,
    created: true,
    needsPrompt: false,
    lineItemNumber: created.itemId,
    lineItemDescription: created.itemName,
  };
}

/** Push AmpraCore item to Xero Items (create), then map. No confirmation — intentional for PO connect. */
export async function createXeroItemFromAmpraCoreItem(mrpItemId: number): Promise<{
  ok: boolean;
  xeroItemId?: string;
  skipped?: boolean;
  error?: string;
}> {
  if (!isXeroEnabled()) return { ok: false, error: "Xero integration disabled" };
  const existing = await resolveXeroItemId(mrpItemId);
  if (existing) return { ok: true, xeroItemId: existing, skipped: true };

  const item = await AppDataSource.getRepository(Item).findOne({ where: { id: mrpItemId } });
  if (!item) return { ok: false, error: "Item not found" };

  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return { ok: false, error: "No Xero tenant" };

  const code = (item.itemId || `IT${item.id}`).replace(/[^A-Za-z0-9\-_]/g, "").slice(0, 30) || `IT${item.id}`;
  const payload = {
    Items: [
      {
        Code: code,
        Name: item.itemName.slice(0, 50),
        Description: item.description || item.itemName,
        PurchaseDetails: {
          UnitPrice: Number(item.perUnitPrice) || 0,
          AccountCode: (process.env.XERO_DEFAULT_PO_ACCOUNT_CODE || "300").trim(),
        },
      },
    ],
  };

  const result = await xeroPostJson(tenantId, "Items", payload);
  const saved = result.json?.Items?.[0];
  const xeroItemId = saved?.ItemID ? String(saved.ItemID) : "";
  if (!result.ok || !xeroItemId) {
    return { ok: false, error: `Xero item create failed (${(result.text || "").slice(0, 200)})` };
  }

  item.xeroItemId = xeroItemId;
  await AppDataSource.getRepository(Item).save(item);
  await confirmAccountingMapping({
    provider: "xero",
    entity_type: "item",
    mrp_id: item.id,
    mrp_code: item.itemId,
    mrp_name: item.itemName,
    external_id: xeroItemId,
    external_name: saved.Name || item.itemName,
  });

  log({
    level: "info",
    component: "xero-item-resolve",
    tenantId,
    mrpEntityId: item.id,
    xeroEntityId: xeroItemId,
    action: "create",
    reason: "ampra_to_xero_item",
  });

  return { ok: true, xeroItemId };
}

export async function ensureVendorLinkedForPo(vendorId: number): Promise<{
  ok: boolean;
  linked: boolean;
  matches?: XeroContactMatch[];
  error?: string;
}> {
  const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: vendorId } });
  if (!vendor) return { ok: false, linked: false, error: "Vendor not found" };

  const mapped = await lookupMappedExternalId("xero", "vendor", vendorId);
  if (mapped) return { ok: true, linked: true };

  const code = (vendor.vendorCode || "").trim();
  if (code.toLowerCase().startsWith("xero-") && code.length > 5) {
    return { ok: true, linked: true };
  }

  const matches = await findMatchingXeroVendors(vendor.vendorName);
  // Same spelling (normalized) already in Xero → auto-link, no prompt needed
  if (matches.length > 0) {
    const best = matches[0];
    const ampraName = String(vendor.vendorName || "").trim();
    // Prefer AmpraCore display spelling on the Xero supplier (e.g. "BaySide Club")
    if (ampraName && best.external_name.trim() !== ampraName) {
      const tenantId = await getPrimaryXeroTenantId();
      if (tenantId) {
        await xeroPostJson(tenantId, "Contacts", {
          Contacts: [{ ContactID: best.external_id, Name: ampraName, IsSupplier: true }],
        });
        best.external_name = ampraName;
      }
    }
    const linked = await useExistingXeroVendor({
      external_id: best.external_id,
      external_name: best.external_name,
      mrp_vendor_id: vendorId,
      ampra_name: ampraName,
    });
    if (linked.ok) return { ok: true, linked: true, matches };
  }

  return { ok: true, linked: false, matches: [] };
}

/**
 * Full "Connect this PO to Xero" orchestration:
 * 1) ensure vendor linked — auto-link same spelling, else create Xero supplier with AmpraCore exact name
 * 2) push AmpraCore line items missing in Xero
 * 3) create Xero PO
 */
export async function connectPurchaseOrderToXero(mrpPoId: number): Promise<{
  ok: boolean;
  xeroPoId?: string;
  error?: string;
  code?: string;
  vendorId?: number;
  vendorName?: string;
  matches?: XeroContactMatch[];
  itemsCreatedInXero?: number;
}> {
  const poRepo = AppDataSource.getRepository(PurchaseOrder);
  const po = await poRepo.findOne({ where: { id: mrpPoId }, relations: ["vendor", "items"] });
  if (!po) return { ok: false, error: "PO not found" };
  if ((po.xeroPoId || "").trim()) {
    return { ok: false, code: "ALREADY_LINKED", error: "This PO is already linked to Xero", xeroPoId: po.xeroPoId || undefined };
  }

  let vendorCheck = await ensureVendorLinkedForPo(po.vendorId);
  if (!vendorCheck.ok) return { ok: false, error: vendorCheck.error };

  if (!vendorCheck.linked) {
    // No same-spelling match in Xero → create supplier using AmpraCore exact name (e.g. "BaySide Club")
    const created = await createVendorInXeroFromAmpraCore(po.vendorId);
    if (!created.ok) {
      return {
        ok: false,
        code: "VENDOR_NOT_LINKED",
        error: created.error || "Could not create vendor in Xero",
        vendorId: po.vendorId,
        vendorName: po.vendor?.vendorName || undefined,
      };
    }
    vendorCheck = { ok: true, linked: true };
  }

  let itemsCreatedInXero = 0;
  for (const line of po.items || []) {
    const mrpItemId = line.itemId ? Number(line.itemId) : null;
    if (!mrpItemId) continue;
    const pushed = await createXeroItemFromAmpraCoreItem(mrpItemId);
    if (pushed.ok && !pushed.skipped) itemsCreatedInXero += 1;
  }

  const sent = await sendPurchaseOrderToXero(mrpPoId);
  if (!sent.ok) {
    return {
      ok: false,
      error: sent.error,
      code: sent.code,
      vendorId: sent.vendorId,
      vendorName: sent.vendorName,
      itemsCreatedInXero,
    };
  }
  return { ok: true, xeroPoId: sent.xeroPoId, itemsCreatedInXero };
}

/** Presence check only — does not create or link. Same spelling counts as present. */
export async function checkVendorXeroPresence(vendorId: number): Promise<{
  ok: boolean;
  present: boolean;
  linked: boolean;
  vendorName?: string;
  error?: string;
}> {
  const vendor = await AppDataSource.getRepository(Vendor).findOne({ where: { id: vendorId } });
  if (!vendor) return { ok: false, present: false, linked: false, error: "Vendor not found" };

  const mapped = await lookupMappedExternalId("xero", "vendor", vendorId);
  if (mapped) {
    return { ok: true, present: true, linked: true, vendorName: vendor.vendorName };
  }
  const code = (vendor.vendorCode || "").trim();
  if (code.toLowerCase().startsWith("xero-") && code.length > 5) {
    return { ok: true, present: true, linked: true, vendorName: vendor.vendorName };
  }
  const matches = await findMatchingXeroVendors(vendor.vendorName);
  return {
    ok: true,
    present: matches.length > 0,
    linked: false,
    vendorName: vendor.vendorName,
  };
}

export type XeroVendorFetchRow = {
  external_id: string;
  external_name: string;
  status: "already_linked" | "name_match" | "new";
  ampraMatches: Array<{ id: number; vendorName: string; vendorCode: string }>;
};

export async function previewXeroVendorsForFetch(): Promise<{
  ok: boolean;
  vendors: XeroVendorFetchRow[];
  error?: string;
}> {
  if (!isXeroEnabled()) return { ok: false, vendors: [], error: "Xero integration disabled" };
  const allContacts = await listXeroContactsSorted();
  const suppliers = allContacts.filter((c) => c.is_supplier);
  const list = suppliers.length ? suppliers : allContacts;

  const vendorRepo = AppDataSource.getRepository(Vendor);
  const mapRepo = AppDataSource.getRepository(AccountingEntityMap);
  const allVendors = await vendorRepo.find({ take: 5000, order: { id: "DESC" } });
  const mappings = await mapRepo.find({ where: { provider: "xero", entityType: "vendor" } });
  const byExternal = new Map(mappings.map((m) => [String(m.externalId).trim(), m]));

  const rows: XeroVendorFetchRow[] = [];
  for (const c of list) {
    const mapped = byExternal.get(c.external_id);
    if (mapped) {
      rows.push({
        external_id: c.external_id,
        external_name: c.external_name,
        status: "already_linked",
        ampraMatches: [],
      });
      continue;
    }
    const byCode = allVendors.find(
      (v) => (v.vendorCode || "").trim().toLowerCase() === `xero-${c.external_id}`.toLowerCase()
    );
    if (byCode) {
      rows.push({
        external_id: c.external_id,
        external_name: c.external_name,
        status: "already_linked",
        ampraMatches: [{ id: byCode.id, vendorName: byCode.vendorName, vendorCode: byCode.vendorCode }],
      });
      continue;
    }
    const target = normalizeEntityName(c.external_name);
    const ampraMatches = allVendors
      .filter((v) => normalizeEntityName(v.vendorName) === target)
      .map((v) => ({ id: v.id, vendorName: v.vendorName, vendorCode: v.vendorCode }));
    rows.push({
      external_id: c.external_id,
      external_name: c.external_name,
      status: ampraMatches.length ? "name_match" : "new",
      ampraMatches,
    });
  }
  rows.sort((a, b) => a.external_name.localeCompare(b.external_name, undefined, { sensitivity: "base" }));
  return { ok: true, vendors: rows };
}

export async function importOneXeroVendor(input: {
  external_id: string;
  external_name: string;
  action: "skip" | "create" | "link" | "duplicate";
  mrp_vendor_id?: number | null;
}): Promise<{ ok: boolean; vendorId?: number; skipped?: boolean; error?: string }> {
  const externalId = String(input.external_id || "").trim();
  const externalName = String(input.external_name || "").trim() || "Vendor";
  if (!externalId) return { ok: false, error: "external_id is required" };
  if (input.action === "skip") return { ok: true, skipped: true };

  if (input.action === "link") {
    const mrpId = input.mrp_vendor_id != null ? Number(input.mrp_vendor_id) : null;
    if (!mrpId) {
      const matches = await AppDataSource.getRepository(Vendor).find({ take: 500 });
      const hit = matches.find((v) => normalizeEntityName(v.vendorName) === normalizeEntityName(externalName));
      if (!hit) return { ok: false, error: "No AmpraCore vendor to link" };
      return useExistingXeroVendor({
        external_id: externalId,
        external_name: externalName,
        mrp_vendor_id: hit.id,
      });
    }
    return useExistingXeroVendor({
      external_id: externalId,
      external_name: externalName,
      mrp_vendor_id: mrpId,
    });
  }

  if (input.action === "duplicate" || input.action === "create") {
    if (input.action === "create") {
      // Prefer resolve (by code / name / create) when brand new
      const existingMapped = await AppDataSource.getRepository(AccountingEntityMap).findOne({
        where: { provider: "xero", entityType: "vendor", externalId },
      });
      if (existingMapped) return { ok: true, vendorId: existingMapped.mrpId, skipped: true };

      const byCode = await AppDataSource.getRepository(Vendor).findOne({
        where: { vendorCode: `XERO-${externalId}` },
      });
      if (byCode) {
        await confirmAccountingMapping({
          provider: "xero",
          entity_type: "vendor",
          mrp_id: byCode.id,
          mrp_code: byCode.vendorCode,
          mrp_name: byCode.vendorName,
          external_id: externalId,
          external_name: externalName,
        });
        return { ok: true, vendorId: byCode.id };
      }
    }

    const repo = AppDataSource.getRepository(Vendor);
    const vendorCode = await nextHumanVendorCode();
    const created = await repo.save(
      repo.create({
        vendorCode,
        vendorName: externalName,
        pointOfContact: null,
        phoneNo: "",
        emailAddress: null,
        shippingMethod: null,
        address: null,
        paymentTerms: null,
        speciality: null,
        attachments: null,
        lead_time_days: null,
        status: "Active",
      } as Partial<Vendor>)
    );
    await confirmAccountingMapping({
      provider: "xero",
      entity_type: "vendor",
      mrp_id: created.id,
      mrp_code: created.vendorCode,
      mrp_name: created.vendorName,
      external_id: externalId,
      external_name: externalName,
    });
    return { ok: true, vendorId: created.id };
  }

  return { ok: false, error: "Invalid action" };
}

export type XeroPoFetchLine = {
  line_index: number;
  xero_item_id: string | null;
  item_code: string;
  description: string;
  unit_price: number;
  quantity: number;
  ampraMatch: { id: number; itemId: string; itemName: string } | null;
};

export type XeroPoFetchRow = {
  xero_po_id: string;
  po_number: string | null;
  vendor_name: string | null;
  status: "already_synced" | "new";
  mrp_po_id?: number;
  lines: XeroPoFetchLine[];
};

export async function previewXeroPurchaseOrdersForFetch(): Promise<{
  ok: boolean;
  purchase_orders: XeroPoFetchRow[];
  error?: string;
}> {
  if (!isXeroEnabled()) return { ok: false, purchase_orders: [], error: "Xero integration disabled" };
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return { ok: false, purchase_orders: [], error: "No Xero tenant configured" };

  const poRepo = AppDataSource.getRepository(PurchaseOrder);
  const existing = await poRepo.find({
    where: { xeroTenantId: tenantId },
    select: ["id", "xeroPoId"],
    take: 10000,
  });
  const byXeroId = new Map(
    existing
      .filter((p) => (p.xeroPoId || "").trim())
      .map((p) => [String(p.xeroPoId).trim(), p.id])
  );

  const rows: XeroPoFetchRow[] = [];
  for (let page = 1; page <= 20; page++) {
    const pageJson = await xeroGetJson(tenantId, `PurchaseOrders?page=${page}`);
    const batch = pageJson?.PurchaseOrders || [];
    if (!Array.isArray(batch) || batch.length === 0) break;

    for (const po of batch) {
      const xeroPoId = String(po.PurchaseOrderID || "").trim();
      if (!xeroPoId) continue;
      const mrpId = byXeroId.get(xeroPoId);
      if (mrpId) {
        rows.push({
          xero_po_id: xeroPoId,
          po_number: po.PurchaseOrderNumber != null ? String(po.PurchaseOrderNumber) : null,
          vendor_name: po.Contact?.Name != null ? String(po.Contact.Name) : null,
          status: "already_synced",
          mrp_po_id: mrpId,
          lines: [],
        });
        continue;
      }

      const linesRaw = Array.isArray(po.LineItems) ? po.LineItems : [];
      const lines: XeroPoFetchLine[] = [];
      for (let i = 0; i < linesRaw.length; i++) {
        const line = linesRaw[i];
        const itemCode = String(line.ItemCode || line.Description || "Item");
        const description = String(line.Description || line.ItemCode || "Item");
        const xeroItemId = line.Item?.ItemID
          ? String(line.Item.ItemID)
          : line.ItemID
            ? String(line.ItemID)
            : null;
        const ampraMatch = await findAmpraCoreItemConflict({
          xeroItemId,
          itemCode,
          description,
        });
        lines.push({
          line_index: i,
          xero_item_id: xeroItemId,
          item_code: itemCode,
          description,
          unit_price: Number(line.UnitAmount) || 0,
          quantity: Number(line.Quantity) || 0,
          ampraMatch,
        });
      }

      rows.push({
        xero_po_id: xeroPoId,
        po_number: po.PurchaseOrderNumber != null ? String(po.PurchaseOrderNumber) : null,
        vendor_name: po.Contact?.Name != null ? String(po.Contact.Name) : null,
        status: "new",
        lines,
      });
    }
    if (batch.length < 100) break;
  }

  return { ok: true, purchase_orders: rows };
}

export async function importOneXeroPurchaseOrder(input: {
  xero_po_id: string;
  item_decisions?: Array<{
    line_index: number;
    action: "use_existing" | "duplicate" | "create";
    mrp_item_id?: number | null;
  }>;
}): Promise<{ ok: boolean; mrpPoId?: number; skipped?: boolean; error?: string; reason?: string }> {
  const tenantId = await getPrimaryXeroTenantId();
  if (!tenantId) return { ok: false, error: "No Xero tenant configured" };
  const xeroPoId = String(input.xero_po_id || "").trim();
  if (!xeroPoId) return { ok: false, error: "xero_po_id is required" };

  const decisions = new Map(
    (input.item_decisions || []).map((d) => [Number(d.line_index), d])
  );

  return syncPurchaseOrderFromXero(tenantId, xeroPoId, {
    skipIfExists: true,
    forceManualImport: true,
    resolveLineItem: async (line, idx) => {
      const d = decisions.get(idx);
      if (!d) return null; // default auto-resolve
      if (d.action === "use_existing") {
        const resolved = await ensureAmpraCoreItemFromXeroLine({
          xeroItemId: line._xeroItemId,
          itemCode: line.item_number,
          description: line.item_description,
          unitPrice: line.unit_price,
          preferItemId: d.mrp_item_id,
          autoCreate: false,
        });
        return {
          item_id: resolved.itemId,
          item_number: resolved.lineItemNumber || undefined,
          item_description: resolved.lineItemDescription || undefined,
        };
      }
      if (d.action === "duplicate") {
        const resolved = await ensureAmpraCoreItemFromXeroLine({
          xeroItemId: line._xeroItemId,
          itemCode: line.item_number,
          description: line.item_description,
          unitPrice: line.unit_price,
          forceDuplicate: true,
          autoCreate: true,
        });
        return {
          item_id: resolved.itemId,
          item_number: resolved.lineItemNumber || undefined,
          item_description: resolved.lineItemDescription || undefined,
        };
      }
      // create
      const resolved = await ensureAmpraCoreItemFromXeroLine({
        xeroItemId: line._xeroItemId,
        itemCode: line.item_number,
        description: line.item_description,
        unitPrice: line.unit_price,
        autoCreate: true,
      });
      return {
        item_id: resolved.itemId,
        item_number: resolved.lineItemNumber || undefined,
        item_description: resolved.lineItemDescription || undefined,
      };
    },
  });
}

/**
 * Silent vendor sync (no UI prompts): skip linked, auto-link name matches, create new.
 * Complements the 30‑min PO cron — vendors have no scheduled poll of their own.
 */
export async function syncXeroVendorsSilent(): Promise<{
  ok: boolean;
  imported: number;
  linked: number;
  skipped: number;
  errors: number;
  error?: string;
}> {
  const preview = await previewXeroVendorsForFetch();
  if (!preview.ok) return { ok: false, imported: 0, linked: 0, skipped: 0, errors: 0, error: preview.error };

  let imported = 0;
  let linked = 0;
  let skipped = 0;
  let errors = 0;

  for (const row of preview.vendors) {
    if (row.status === "already_linked") {
      skipped += 1;
      continue;
    }
    try {
      if (row.status === "name_match") {
        const result = await importOneXeroVendor({
          external_id: row.external_id,
          external_name: row.external_name,
          action: "link",
          mrp_vendor_id: row.ampraMatches[0]?.id ?? null,
        });
        if (result.ok) linked += 1;
        else errors += 1;
      } else {
        const result = await importOneXeroVendor({
          external_id: row.external_id,
          external_name: row.external_name,
          action: "create",
        });
        if (result.ok) imported += 1;
        else errors += 1;
      }
    } catch {
      errors += 1;
    }
  }

  return { ok: true, imported, linked, skipped, errors };
}
