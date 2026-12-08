import { Request, Response } from "express";
import {
  confirmAccountingMapping,
  fetchQuickBooksExternalCustomers,
  fetchQuickBooksExternalItems,
  fetchQuickBooksExternalVendors,
  fetchXeroExternalContacts,
  fetchXeroExternalItems,
  getCustomersMappingList,
  getItemsMappingList,
  getVendorsMappingList,
  parseMappingProvider,
  removeAccountingMapping,
} from "../services/accountingMapping.service";
import { AccountingEntityType } from "../entity/AccountingEntityMap";

function parseEntityType(raw: unknown): AccountingEntityType | null {
  const v = String(raw || "").trim().toLowerCase();
  if (v === "item" || v === "vendor" || v === "customer") return v;
  return null;
}

export async function handleGetItemsMapping(req: Request, res: Response): Promise<void> {
  try {
    const provider = parseMappingProvider(req.query.provider);
    if (!provider) {
      res.status(400).json({ ok: false, error: "provider must be 'xero' or 'quickbooks'" });
      return;
    }
    const items = await getItemsMappingList(provider);
    res.json({ ok: true, provider, items });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to load item mappings" });
  }
}

export async function handleGetVendorsMapping(req: Request, res: Response): Promise<void> {
  try {
    const provider = parseMappingProvider(req.query.provider);
    if (!provider) {
      res.status(400).json({ ok: false, error: "provider must be 'xero' or 'quickbooks'" });
      return;
    }
    const vendors = await getVendorsMappingList(provider);
    res.json({ ok: true, provider, vendors });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to load vendor mappings" });
  }
}

export async function handleGetCustomersMapping(req: Request, res: Response): Promise<void> {
  try {
    const provider = parseMappingProvider(req.query.provider);
    if (!provider) {
      res.status(400).json({ ok: false, error: "provider must be 'xero' or 'quickbooks'" });
      return;
    }
    const customers = await getCustomersMappingList(provider);
    res.json({ ok: true, provider, customers });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to load customer mappings" });
  }
}

export async function handleConfirmMapping(req: Request, res: Response): Promise<void> {
  try {
    const provider = parseMappingProvider(req.body?.provider);
    const entityType = parseEntityType(req.body?.entity_type);
    const mrpId = Number(req.body?.mrp_id);
    const externalId = String(req.body?.external_id || "").trim();

    if (!provider || !entityType || !Number.isFinite(mrpId) || mrpId <= 0 || !externalId) {
      res.status(400).json({ ok: false, error: "provider, entity_type, mrp_id, and external_id are required" });
      return;
    }

    const row = await confirmAccountingMapping({
      provider,
      entity_type: entityType,
      mrp_id: mrpId,
      mrp_code: req.body?.mrp_code ?? null,
      mrp_name: req.body?.mrp_name ?? null,
      external_id: externalId,
      external_name: req.body?.external_name ?? null,
    });

    res.json({ ok: true, success: true, mapping: { id: row.id, provider: row.provider, entity_type: row.entityType, mrp_id: row.mrpId } });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to confirm mapping" });
  }
}

export async function handleRemoveMapping(req: Request, res: Response): Promise<void> {
  try {
    const mapId = Number(req.params.id);
    if (!Number.isFinite(mapId) || mapId <= 0) {
      res.status(400).json({ ok: false, error: "Invalid mapping id" });
      return;
    }
    const removed = await removeAccountingMapping(mapId);
    if (!removed) {
      res.status(404).json({ ok: false, error: "Mapping not found" });
      return;
    }
    res.json({ ok: true, success: true });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to remove mapping" });
  }
}

export async function handleGetXeroExternalItems(_req: Request, res: Response): Promise<void> {
  try {
    const items = await fetchXeroExternalItems();
    res.json({ ok: true, items });
  } catch (err: any) {
    res.status(err?.message?.includes("not connected") ? 400 : 502).json({ ok: false, error: err?.message || "Failed to fetch Xero items" });
  }
}

export async function handleGetXeroExternalContacts(_req: Request, res: Response): Promise<void> {
  try {
    const contacts = await fetchXeroExternalContacts();
    res.json({ ok: true, contacts });
  } catch (err: any) {
    res.status(err?.message?.includes("not connected") ? 400 : 502).json({ ok: false, error: err?.message || "Failed to fetch Xero contacts" });
  }
}

export async function handleGetQuickBooksExternalItems(_req: Request, res: Response): Promise<void> {
  try {
    const items = await fetchQuickBooksExternalItems();
    res.json({ ok: true, items });
  } catch (err: any) {
    res.status(err?.message?.includes("not connected") ? 400 : 502).json({ ok: false, error: err?.message || "Failed to fetch QuickBooks items" });
  }
}

export async function handleGetQuickBooksExternalVendors(_req: Request, res: Response): Promise<void> {
  try {
    const vendors = await fetchQuickBooksExternalVendors();
    res.json({ ok: true, vendors });
  } catch (err: any) {
    res.status(err?.message?.includes("not connected") ? 400 : 502).json({ ok: false, error: err?.message || "Failed to fetch QuickBooks vendors" });
  }
}

export async function handleGetQuickBooksExternalCustomers(_req: Request, res: Response): Promise<void> {
  try {
    const customers = await fetchQuickBooksExternalCustomers();
    res.json({ ok: true, customers });
  } catch (err: any) {
    res.status(err?.message?.includes("not connected") ? 400 : 502).json({ ok: false, error: err?.message || "Failed to fetch QuickBooks customers" });
  }
}
