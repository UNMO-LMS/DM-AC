import { api } from "../lib/api";
import { downloadBlobFromApi } from "../lib/downloadBlob";
import type { CatalogItem, ItemVendorLink, ItemsSummary } from "../types/item.types";
import type { Vendor } from "../types/vendor.types";

export const itemService = {
  getAllWithInventory: async (
    catalog?: "inventory-v2" | "items-v2"
  ): Promise<CatalogItem[]> => {
    const q = catalog ? `?catalog=${encodeURIComponent(catalog)}` : "";
    const res = await api.get(`/api/items/all-with-inventory${q}`);
    const rows = res.data?.items ?? [];
    return rows.map((item: CatalogItem) => {
      const listedV2 =
        item.items_v2_listed ??
        (item.itemsV2Listed === true || item.itemsV2Listed === 1 ? true : undefined);
      const listedInv2 =
        item.inventory_v2_listed ??
        (item.inventoryV2Listed === true || item.inventoryV2Listed === 1 ? true : undefined);
      return {
        ...item,
        inventory_category:
          item.inventory_category ??
          (item as CatalogItem & { inventoryCategory?: string | null }).inventoryCategory ??
          null,
        items_v2_listed: listedV2,
        inventory_v2_listed: listedInv2,
      };
    });
  },

  getSummary: async (): Promise<ItemsSummary | null> => {
    const res = await api.get("/api/items/summary");
    return res.data?.summary ?? null;
  },

  getById: async (id: number | string): Promise<CatalogItem> => {
    const res = await api.get(`/api/items/${id}`);
    return res.data?.item ?? res.data;
  },

  getFinishedGoodsLots: async (
    itemId: number | string,
    filter: "all" | "available" | "shipped" | "on_hand" = "all"
  ) => {
    const res = await api.get(`/api/items/${itemId}/finished-goods-lots?filter=${filter}`);
    return res.data;
  },

  checkNameExists: async (
    name: string
  ): Promise<{ exists: boolean; item?: { id: number; itemId: string; itemName: string } | null }> => {
    const res = await api.get(`/api/items/check-name?name=${encodeURIComponent(name.trim())}`);
    return { exists: Boolean(res.data?.exists), item: res.data?.item ?? null };
  },

  getInventory: async (itemId: number | string) => {
    const res = await api.get(`/api/items/inventory/${itemId}`);
    return res.data;
  },

  adjustInventory: async (itemId: number | string, data: { delta: number; reference?: string; reason?: string }) => {
    const res = await api.post(`/api/items/${itemId}/inventory/adjust`, data);
    return res.data;
  },

  getQuotations: async (itemId: number | string): Promise<any[]> => {
    const res = await api.get(`/api/items/${itemId}/quotations`);
    return res.data?.quotations ?? res.data?.data ?? [];
  },

  getExpectedSupply: async (itemId: number | string) => {
    const res = await api.get(`/api/items/expected-supply/${itemId}`);
    return res.data;
  },

  getHistory: async (itemId: number | string) => {
    const res = await api.get(`/api/items/${itemId}/history`);
    return res.data;
  },

  getVendors: async (itemId: number | string): Promise<ItemVendorLink[]> => {
    const res = await api.get(`/api/items/${itemId}/vendors`);
    return res.data?.vendors ?? res.data?.data ?? [];
  },

  searchVendors: async (term: string): Promise<Vendor[]> => {
    const q = term.trim();
    if (!q) return [];
    const res = await api.get(`/api/vendors/search?name=${encodeURIComponent(q)}`);
    return res.data?.vendors ?? [];
  },

  addVendor: async (itemId: number | string, data: Record<string, unknown>) => {
    const unitPrice = data.unitPrice ?? data.unitCost;
    const moq = data.minimumOrderQuantity ?? data.moq;
    const partNo = String(data.vendorPartNumber ?? "").trim();
    const payload = {
      vendorId: data.vendorId,
      unitPrice: unitPrice != null ? Number(unitPrice) : 0,
      leadTimeDays: data.leadTimeDays,
      minimumOrderQuantity: moq != null && moq !== "" ? Number(moq) : null,
      isPrimary: data.isPrimary,
      notes:
        data.notes ??
        (partNo ? `Supplier P/N: ${partNo}` : null),
    };
    const res = await api.post(`/api/items/${itemId}/vendors`, payload);
    return res.data;
  },

  updateVendor: async (itemId: number | string, vendorId: number | string, data: Record<string, unknown>) => {
    const unitPrice = data.unitPrice ?? data.unitCost;
    const moq = data.minimumOrderQuantity ?? data.moq;
    const partNo = String(data.vendorPartNumber ?? "").trim();
    const payload: Record<string, unknown> = {};
    if (unitPrice !== undefined) payload.unitPrice = Number(unitPrice);
    if (data.leadTimeDays !== undefined) payload.leadTimeDays = data.leadTimeDays;
    if (moq !== undefined) payload.minimumOrderQuantity = moq != null && moq !== "" ? Number(moq) : null;
    if (data.isPrimary !== undefined) payload.isPrimary = data.isPrimary;
    if (data.notes !== undefined) payload.notes = data.notes;
    else if (partNo) payload.notes = `Supplier P/N: ${partNo}`;
    const res = await api.put(`/api/items/${itemId}/vendors/${vendorId}`, payload);
    return res.data;
  },

  removeVendor: async (itemId: number | string, vendorId: number | string) => {
    const res = await api.delete(`/api/items/${itemId}/vendors/${vendorId}`);
    return res.data;
  },

  create: async (form: FormData) => {
    // Let the browser set multipart boundary — do not force Content-Type
    const res = await api.post("/api/items", form);
    return res.data;
  },

  appendAttachments: async (id: number | string, paths: string[]) => {
    const res = await api.post(`/api/items/${id}/attachments`, { paths });
    return res.data?.attachments ?? [];
  },

  update: async (id: number | string, form: FormData | Record<string, unknown>) => {
    if (form instanceof FormData) {
      const res = await api.put(`/api/items/${id}`, form);
      return res.data;
    }
    const res = await api.put(`/api/items/${id}`, form);
    return res.data;
  },

  remove: async (id: number | string) => {
    const res = await api.delete(`/api/items/${id}`);
    return res.data;
  },

  getSalesOrders: async (itemId: number | string) => {
    const res = await api.get(`/api/items/${itemId}/sales-orders`);
    return res.data?.salesOrders ?? [];
  },

  getPurchaseOrders: async (itemId: number | string) => {
    const res = await api.get(`/api/items/${itemId}/purchase-orders`);
    return res.data?.purchaseOrders ?? [];
  },

  getBom: async (itemId: number | string) => {
    const res = await api.get(`/api/bom/item/${itemId}`);
    return res.data?.bom ?? [];
  },

  getRouting: async (itemId: number | string) => {
    const res = await api.get(`/api/routing/item/${itemId}`);
    return res.data?.routing ?? res.data?.operations ?? [];
  },

  getCadModels: async (itemId: number | string) => {
    const res = await api.get(`/api/items/${itemId}/cad-models`);
    return res.data?.cadModels ?? res.data?.models ?? [];
  },

  getConsolidatedCertifications: async (itemId: number | string) => {
    const res = await api.get(`/api/items/${itemId}/consolidated-certifications`);
    return res.data;
  },

  uploadCadModel: async (itemId: number | string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await api.post(`/api/items/${itemId}/cad-models`, fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  uploadCertification: async (itemId: number | string, file: File, notes?: string) => {
    const fd = new FormData();
    fd.append("file", file);
    if (notes) fd.append("notes", notes);
    const res = await api.post(`/api/items/${itemId}/certifications`, fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  deleteCertification: async (itemId: number | string, filePath: string) => {
    const res = await api.delete(`/api/items/${itemId}/certifications`, {
      data: { filePath }
    });
    return res.data;
  },

  updateCertification: async (itemId: number | string, index: number, data: { notes?: string, status?: string }) => {
    const res = await api.put(`/api/items/${itemId}/certifications/${index}/notes`, data);
    return res.data;
  },

  downloadManufacturingTravelerPdf: async (itemId: number | string, filename?: string) => {
    const name = filename ?? `Item-Report-${itemId}.pdf`;
    await downloadBlobFromApi(`/api/items/${itemId}/manufacturing-traveler/pdf`, name);
  },
};
