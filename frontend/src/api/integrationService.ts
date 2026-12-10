import { api } from "../lib/api";
import type {
  ExternalEntity,
  IntegrationProvider,
  MappingListResponse,
  QuickBooksStatusResponse,
  XeroStatusResponse,
} from "../types/integration.types";

export const integrationService = {
  quickbooksStatus: async () => {
    const res = await api.get<QuickBooksStatusResponse>("/api/integrations/quickbooks/status");
    return res.data;
  },

  xeroStatus: async () => {
    const res = await api.get<XeroStatusResponse>("/api/integrations/xero/status");
    return res.data;
  },

  testConnection: async (provider: IntegrationProvider) => {
    const res = await api.post(`/api/integrations/${provider}/test-connection`, {});
    return res.data;
  },

  disconnectXero: async () => {
    const res = await api.post("/api/integrations/xero/disconnect", {});
    return res.data as {
      ok: boolean;
      disconnected?: number;
      message?: string;
      entityLinksPreserved?: boolean;
      error?: string;
    };
  },

  listMappings: async (provider: IntegrationProvider, entity: "items" | "vendors" | "customers") => {
    const res = await api.get<MappingListResponse>(`/api/integrations/mapping/${entity}`, {
      params: { provider },
    });
    return res.data;
  },

  listExternalItems: async (provider: IntegrationProvider): Promise<ExternalEntity[]> => {
    if (provider === "xero") {
      const res = await api.get("/api/integrations/mapping/xero/external-items");
      return (res.data?.items ?? []).map((i: any) => ({
        id: String(i.id ?? i.ItemID ?? i.itemId ?? ""),
        name: String(i.name ?? i.Name ?? i.itemName ?? ""),
        code: i.code ?? i.Code ?? null,
      }));
    }
    const res = await api.get("/api/integrations/mapping/quickbooks/external-items");
    return (res.data?.items ?? []).map((i: any) => ({
      id: String(i.id ?? i.Id ?? ""),
      name: String(i.name ?? i.Name ?? ""),
      code: i.code ?? null,
    }));
  },

  listExternalVendors: async (provider: IntegrationProvider): Promise<ExternalEntity[]> => {
    if (provider === "xero") {
      const res = await api.get("/api/integrations/mapping/xero/external-contacts");
      return (res.data?.contacts ?? []).map((c: any) => ({
        id: String(c.external_id ?? c.id ?? c.ContactID ?? ""),
        name: String(c.external_name ?? c.name ?? c.Name ?? ""),
      }));
    }
    const res = await api.get("/api/integrations/mapping/quickbooks/external-vendors");
    return (res.data?.vendors ?? []).map((v: any) => ({
      id: String(v.external_id ?? v.id ?? v.Id ?? ""),
      name: String(v.external_name ?? v.name ?? v.DisplayName ?? v.Name ?? ""),
    }));
  },

  listExternalCustomers: async (provider: IntegrationProvider): Promise<ExternalEntity[]> => {
    if (provider === "xero") {
      const res = await api.get("/api/integrations/mapping/xero/external-contacts");
      return (res.data?.contacts ?? []).map((c: any) => ({
        id: String(c.external_id ?? c.id ?? c.ContactID ?? ""),
        name: String(c.external_name ?? c.name ?? c.Name ?? ""),
      }));
    }
    const res = await api.get("/api/integrations/mapping/quickbooks/external-customers");
    return (res.data?.customers ?? []).map((c: any) => ({
      id: String(c.external_id ?? c.id ?? c.Id ?? ""),
      name: String(c.external_name ?? c.name ?? c.DisplayName ?? c.Name ?? ""),
    }));
  },

  confirmMapping: async (payload: {
    provider: IntegrationProvider;
    entity_type: "item" | "vendor" | "customer";
    mrp_id: number;
    mrp_code?: string | null;
    mrp_name?: string | null;
    external_id: string;
    external_name?: string | null;
  }) => {
    const res = await api.post("/api/integrations/mapping/confirm", payload);
    return res.data;
  },

  searchXeroVendors: async (q?: string) => {
    const res = await api.get("/api/integrations/xero/vendors/search", { params: q ? { q } : {} });
    return (res.data?.contacts ?? []) as Array<{
      external_id: string;
      external_name: string;
      is_supplier: boolean;
      is_customer: boolean;
    }>;
  },

  matchXeroVendor: async (name: string) => {
    const res = await api.post("/api/integrations/xero/vendors/match", { name });
    return res.data as {
      ok: boolean;
      hasMatch: boolean;
      matches: Array<{ external_id: string; external_name: string }>;
    };
  },

  useExistingXeroVendor: async (payload: {
    external_id: string;
    external_name: string;
    mrp_vendor_id?: number | null;
    ampra_name?: string | null;
  }) => {
    const res = await api.post("/api/integrations/xero/vendors/use-existing", payload);
    return res.data as { ok: boolean; vendorId?: number; error?: string };
  },

  createVendorInXero: async (vendorId: number) => {
    const res = await api.post("/api/integrations/xero/vendors/create-in-xero", { vendor_id: vendorId });
    return res.data as { ok: boolean; contactId?: string; error?: string };
  },

  matchXeroCustomer: async (name: string) => {
    const res = await api.post("/api/integrations/xero/customers/match", { name });
    return res.data as {
      ok: boolean;
      hasMatch: boolean;
      matches: Array<{ external_id: string; external_name: string }>;
    };
  },

  useExistingXeroCustomer: async (payload: {
    external_id: string;
    external_name: string;
    mrp_customer_id: number;
    ampra_name?: string | null;
  }) => {
    const res = await api.post("/api/integrations/xero/customers/use-existing", payload);
    return res.data as { ok: boolean; customerId?: number; error?: string };
  },

  createCustomerInXero: async (customerId: number) => {
    const res = await api.post("/api/integrations/xero/customers/create-in-xero", {
      customer_id: customerId,
    });
    return res.data as { ok: boolean; contactId?: string; error?: string };
  },

  checkVendorXeroPresence: async (vendorId: number) => {
    const res = await api.get(`/api/integrations/xero/vendors/${vendorId}/presence`);
    return res.data as { ok: boolean; present: boolean; linked: boolean; vendorName?: string; error?: string };
  },

  previewXeroVendorsFetch: async () => {
    const res = await api.get("/api/integrations/xero/vendors/fetch-preview");
    return res.data as {
      ok: boolean;
      vendors: Array<{
        external_id: string;
        external_name: string;
        status: "already_linked" | "name_match" | "new";
        ampraMatches: Array<{ id: number; vendorName: string; vendorCode: string }>;
      }>;
      error?: string;
    };
  },

  importOneXeroVendor: async (payload: {
    external_id: string;
    external_name: string;
    action: "skip" | "create" | "link" | "duplicate";
    mrp_vendor_id?: number | null;
  }) => {
    const res = await api.post("/api/integrations/xero/vendors/import-one", payload);
    return res.data as { ok: boolean; vendorId?: number; skipped?: boolean; error?: string };
  },

  previewXeroPurchaseOrdersFetch: async () => {
    const res = await api.get("/api/integrations/xero/purchase-orders/fetch-preview");
    return res.data as {
      ok: boolean;
      purchase_orders: Array<{
        xero_po_id: string;
        po_number: string | null;
        vendor_name: string | null;
        status: "already_synced" | "new";
        mrp_po_id?: number;
        lines: Array<{
          line_index: number;
          xero_item_id: string | null;
          item_code: string;
          description: string;
          unit_price: number;
          quantity: number;
          ampraMatch: { id: number; itemId: string; itemName: string } | null;
        }>;
      }>;
      error?: string;
    };
  },

  importOneXeroPurchaseOrder: async (payload: {
    xero_po_id: string;
    item_decisions?: Array<{
      line_index: number;
      action: "use_existing" | "duplicate" | "create";
      mrp_item_id?: number | null;
    }>;
  }) => {
    const res = await api.post("/api/integrations/xero/purchase-orders/import-one", payload);
    return res.data as { ok: boolean; mrpPoId?: number; skipped?: boolean; error?: string; reason?: string };
  },

  syncXeroVendorsNow: async () => {
    const res = await api.post("/api/integrations/xero/vendors/sync-now", {});
    return res.data as {
      ok: boolean;
      imported?: number;
      linked?: number;
      skipped?: number;
      errors?: number;
      error?: string;
    };
  },

  syncXeroPurchaseOrdersNow: async (full = false) => {
    const res = await api.post("/api/integrations/xero/purchase-orders/sync-now", { full });
    return res.data as {
      ok: boolean;
      skipped?: boolean;
      reason?: string;
      tenants?: Array<{ listed: number; synced: number; errors: number; skipped: number }>;
      error?: string;
    };
  },

  searchXeroItems: async (q?: string) => {
    const res = await api.get("/api/integrations/xero/items/search", { params: q ? { q } : {} });
    return (res.data?.items ?? []) as Array<{
      external_id: string;
      external_code: string | null;
      external_name: string;
    }>;
  },

  ensureAmpraItemFromXero: async (payload: {
    xero_item_id?: string;
    item_code?: string;
    description?: string;
    unit_price?: number;
    auto_create?: boolean;
  }) => {
    const res = await api.post("/api/integrations/xero/items/ensure-from-xero", payload);
    return res.data;
  },

  createXeroItem: async (itemId: number) => {
    const res = await api.post("/api/integrations/xero/items/create-in-xero", { item_id: itemId });
    return res.data;
  },

  removeMapping: async (id: number) => {
    const res = await api.delete(`/api/integrations/mapping/${id}`);
    return res.data;
  },
};

