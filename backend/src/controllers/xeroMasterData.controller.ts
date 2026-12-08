import { Request, Response } from "express";
import {
  listXeroContactsSorted,
  findMatchingXeroVendors,
  useExistingXeroVendor,
  createVendorInXeroFromAmpraCore,
  findMatchingXeroCustomers,
  useExistingXeroCustomer,
  createCustomerInXeroFromAmpraCore,
  listXeroItemsSorted,
  ensureAmpraCoreItemFromXeroLine,
  createXeroItemFromAmpraCoreItem,
  connectPurchaseOrderToXero,
  checkVendorXeroPresence,
  previewXeroVendorsForFetch,
  importOneXeroVendor,
  previewXeroPurchaseOrdersForFetch,
  importOneXeroPurchaseOrder,
  syncXeroVendorsSilent,
} from "../services/xeroMasterData.service";
import { runXeroPoInboundPoll } from "../cron/xeroPoInboundPoll.cron";

export async function handleSearchXeroVendors(req: Request, res: Response): Promise<void> {
  try {
    const q = String(req.query.q || "").trim();
    const contacts = await listXeroContactsSorted(q || undefined);
    res.json({ ok: true, contacts });
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to search Xero vendors" });
  }
}

export async function handleMatchXeroVendor(req: Request, res: Response): Promise<void> {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) {
      res.status(400).json({ ok: false, error: "name is required" });
      return;
    }
    const matches = await findMatchingXeroVendors(name);
    res.json({ ok: true, matches, hasMatch: matches.length > 0 });
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to match Xero vendor" });
  }
}

export async function handleUseExistingXeroVendor(req: Request, res: Response): Promise<void> {
  try {
    const result = await useExistingXeroVendor({
      external_id: String(req.body?.external_id || ""),
      external_name: String(req.body?.external_name || ""),
      mrp_vendor_id: req.body?.mrp_vendor_id != null ? Number(req.body.mrp_vendor_id) : null,
      ampra_name: req.body?.ampra_name != null ? String(req.body.ampra_name) : null,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to link Xero vendor" });
  }
}

export async function handleCreateVendorInXero(req: Request, res: Response): Promise<void> {
  try {
    const vendorId = Number(req.body?.vendor_id);
    if (!Number.isFinite(vendorId) || vendorId <= 0) {
      res.status(400).json({ ok: false, error: "vendor_id is required" });
      return;
    }
    const result = await createVendorInXeroFromAmpraCore(vendorId);
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to create Xero vendor" });
  }
}

export async function handleMatchXeroCustomer(req: Request, res: Response): Promise<void> {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) {
      res.status(400).json({ ok: false, error: "name is required" });
      return;
    }
    const matches = await findMatchingXeroCustomers(name);
    res.json({ ok: true, matches, hasMatch: matches.length > 0 });
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to match Xero customer" });
  }
}

export async function handleUseExistingXeroCustomer(req: Request, res: Response): Promise<void> {
  try {
    const result = await useExistingXeroCustomer({
      external_id: String(req.body?.external_id || ""),
      external_name: String(req.body?.external_name || ""),
      mrp_customer_id: Number(req.body?.mrp_customer_id),
      ampra_name: req.body?.ampra_name != null ? String(req.body.ampra_name) : null,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to link Xero customer" });
  }
}

export async function handleCreateCustomerInXero(req: Request, res: Response): Promise<void> {
  try {
    const customerId = Number(req.body?.customer_id);
    if (!Number.isFinite(customerId) || customerId <= 0) {
      res.status(400).json({ ok: false, error: "customer_id is required" });
      return;
    }
    const result = await createCustomerInXeroFromAmpraCore(customerId);
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to create Xero customer" });
  }
}

export async function handleSearchXeroItems(req: Request, res: Response): Promise<void> {
  try {
    const q = String(req.query.q || "").trim();
    const items = await listXeroItemsSorted(q || undefined);
    res.json({ ok: true, items });
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to search Xero items" });
  }
}

export async function handleEnsureAmpraItemFromXero(req: Request, res: Response): Promise<void> {
  try {
    const result = await ensureAmpraCoreItemFromXeroLine({
      xeroItemId: req.body?.xero_item_id,
      itemCode: req.body?.item_code,
      description: req.body?.description,
      unitPrice: req.body?.unit_price != null ? Number(req.body.unit_price) : 0,
      autoCreate: req.body?.auto_create !== false,
    });
    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to ensure AmpraCore item" });
  }
}

export async function handleCreateXeroItem(req: Request, res: Response): Promise<void> {
  try {
    const itemId = Number(req.body?.item_id);
    if (!Number.isFinite(itemId) || itemId <= 0) {
      res.status(400).json({ ok: false, error: "item_id is required" });
      return;
    }
    const result = await createXeroItemFromAmpraCoreItem(itemId);
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to create Xero item" });
  }
}

export async function handleConnectPurchaseOrderToXero(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ ok: false, error: "Invalid purchase order id" });
      return;
    }
    const result = await connectPurchaseOrderToXero(id);
    if (result.code === "VENDOR_NOT_LINKED" || result.code === "ALREADY_LINKED") {
      res.status(400).json(result);
      return;
    }
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || "Failed to connect PO to Xero" });
  }
}

export async function handleCheckVendorXeroPresence(req: Request, res: Response): Promise<void> {
  try {
    const vendorId = Number(req.params.vendorId || req.body?.vendor_id);
    if (!Number.isFinite(vendorId) || vendorId <= 0) {
      res.status(400).json({ ok: false, error: "vendor id is required" });
      return;
    }
    const result = await checkVendorXeroPresence(vendorId);
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to check vendor in Xero" });
  }
}

export async function handlePreviewXeroVendorsFetch(req: Request, res: Response): Promise<void> {
  try {
    const result = await previewXeroVendorsForFetch();
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to preview Xero vendors" });
  }
}

export async function handleImportOneXeroVendor(req: Request, res: Response): Promise<void> {
  try {
    const result = await importOneXeroVendor({
      external_id: String(req.body?.external_id || ""),
      external_name: String(req.body?.external_name || ""),
      action: req.body?.action,
      mrp_vendor_id: req.body?.mrp_vendor_id != null ? Number(req.body.mrp_vendor_id) : null,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to import Xero vendor" });
  }
}

export async function handlePreviewXeroPurchaseOrdersFetch(req: Request, res: Response): Promise<void> {
  try {
    const result = await previewXeroPurchaseOrdersForFetch();
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to preview Xero purchase orders" });
  }
}

export async function handleImportOneXeroPurchaseOrder(req: Request, res: Response): Promise<void> {
  try {
    const result = await importOneXeroPurchaseOrder({
      xero_po_id: String(req.body?.xero_po_id || ""),
      item_decisions: Array.isArray(req.body?.item_decisions) ? req.body.item_decisions : [],
    });
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to import Xero purchase order" });
  }
}

export async function handleSyncXeroPurchaseOrdersNow(req: Request, res: Response): Promise<void> {
  try {
    const full = req.body?.full === true || req.query.full === "1";
    const result = await runXeroPoInboundPoll({ full });
    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to sync purchase orders from Xero" });
  }
}

export async function handleSyncXeroVendorsNow(req: Request, res: Response): Promise<void> {
  try {
    const result = await syncXeroVendorsSilent();
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || "Failed to sync vendors from Xero" });
  }
}
