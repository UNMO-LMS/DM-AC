import { api } from "../lib/api";
import { downloadBlobFromApi } from "../lib/downloadBlob";
import { sortBySearchRelevance } from "../utils/searchRelevance";
import type { Vendor } from "../types/vendor.types";
import type {
  PurchaseOrder,
  PurchaseOrderHeaderPayload,
} from "../types/purchaseOrder.types";

export const purchaseOrderService = {
  getNextNumber: async (lastUsed?: string): Promise<string> => {
    const qs = lastUsed ? `?lastUsed=${encodeURIComponent(lastUsed)}` : "";
    const res = await api.get(`/api/purchase-order/next-number${qs}`);
    return res.data?.nextNumber ?? res.data?.po_number ?? "";
  },

  getSummary: async () => {
    const res = await api.get("/api/purchase-order/summary");
    return res.data?.summary ?? res.data;
  },

  getAll: async (): Promise<PurchaseOrder[]> => {
    const res = await api.get("/api/purchase-order/all");
    return res.data?.data ?? [];
  },

  getById: async (id: number | string): Promise<PurchaseOrder> => {
    const res = await api.get(`/api/purchase-order/${id}`);
    if (!res.data?.data) throw new Error(res.data?.message || "Purchase order not found");
    return res.data.data;
  },

  create: async (payload: PurchaseOrderHeaderPayload): Promise<PurchaseOrder> => {
    const res = await api.post("/api/purchase-order/create", payload);
    return res.data?.data ?? res.data?.purchaseOrder;
  },

  update: async (id: number | string, payload: Partial<PurchaseOrderHeaderPayload>): Promise<PurchaseOrder> => {
    const res = await api.put(`/api/purchase-order/${id}`, payload);
    const po = res.data?.data ?? res.data?.purchaseOrder;
    // Workflow tag notices ride along without becoming part of the PO data.
    if (po && typeof po === "object") {
      Object.defineProperty(po, "tagNotices", { value: res.data?.tagNotices || [], enumerable: false });
    }
    return po;
  },

  getItemEditHistory: async (id: number | string) => {
    const res = await api.get(`/api/purchase-order/${id}/item-edit-history`);
    return res.data as { ok: boolean; versions: any[] };
  },

  restoreItemEditHistory: async (id: number | string, versionGroupId: string) => {
    const res = await api.post(`/api/purchase-order/${id}/item-edit-history/restore`, {
      versionGroupId,
    });
    return res.data;
  },

  markItemEditHistoryRestored: async (id: number | string, versionGroupId: string) => {
    const res = await api.post(`/api/purchase-order/${id}/item-edit-history/mark-restored`, {
      versionGroupId,
    });
    return res.data as { ok: boolean; logged?: number; versions?: any[]; message?: string };
  },

  remove: async (id: number | string) => {
    const res = await api.delete(`/api/purchase-order/${id}`);
    return res.data;
  },

  sendEmail: async (id: number | string, form: FormData) => {
    const res = await api.post(`/api/purchase-order/${id}/email`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  fetchPdfBlob: async (id: number | string): Promise<Blob> => {
    const res = await api.get(`/api/purchase-order/${id}/pdf`, { responseType: "blob" });
    return res.data as Blob;
  },

  downloadPeriodReport: async (startDate: string, endDate: string) => {
    const qs = new URLSearchParams({ start_date: startDate, end_date: endDate });
    const filename = `Purchase-Order-Report_${startDate}_to_${endDate}.pdf`;
    await downloadBlobFromApi(`/api/purchase-order/report.pdf?${qs.toString()}`, filename);
  },

  downloadPdf: async (id: number | string, filename?: string) => {
    await downloadBlobFromApi(`/api/purchase-order/${id}/pdf`, filename);
  },

  sendToXero: async (id: number | string) => {
    const res = await api.post(`/api/purchase-order/${id}/send-to-xero`, {});
    return res.data as {
      ok: boolean;
      xeroPoId?: string;
      error?: string;
      code?: string;
      vendorId?: number;
      vendorName?: string;
    };
  },

  connectToXero: async (id: number | string) => {
    const res = await api.post(`/api/purchase-order/${id}/connect-to-xero`, {});
    return res.data as {
      ok: boolean;
      xeroPoId?: string;
      error?: string;
      code?: string;
      vendorId?: number;
      vendorName?: string;
      matches?: Array<{ external_id: string; external_name: string }>;
      itemsCreatedInXero?: number;
    };
  },

  updateItemNotes: async (poId: number | string, itemId: number, itemNotes: string | null) => {
    const res = await api.patch(`/api/purchase-order/${poId}/items/${itemId}/notes`, {
      itemNotes,
    });
    return res.data as { ok: boolean; id: number; itemNotes: string | null };
  },

  createXeroVendorContact: async (vendorId: number) => {
    const res = await api.post(`/api/purchase-order/xero/create-vendor-contact`, { vendor_id: vendorId });
    return res.data as {
      ok: boolean;
      contactId?: string;
      contactName?: string;
      error?: string;
      code?: string;
    };
  },

  searchVendors: async (term: string): Promise<Vendor[]> => {
    const res = await api.get(`/api/vendors/search?name=${encodeURIComponent(term)}`);
    const vendors: Vendor[] = res.data?.vendors ?? [];
    return sortBySearchRelevance(vendors, term, (v) => [
      { text: v.vendorName, weight: 1.0 },
      { text: v.vendorCode, weight: 0.9 },
      { text: v.speciality, weight: 0.7 },
      { text: v.emailAddress, weight: 0.5 },
    ]);
  },

  getVendor: async (id: number | string): Promise<Vendor> => {
    const res = await api.get(`/api/vendors/${id}`);
    return res.data?.vendor ?? res.data;
  },

  searchItems: async (term: string) => {
    const res = await api.get(
      `/api/items/search?q=${encodeURIComponent(term)}&forPurchaseOrder=true`
    );
    const items = res.data?.items ?? [];
    return sortBySearchRelevance(items, term, (it: any) => [
      { text: it.itemName, weight: 1.0 },
      { text: it.itemId, weight: 0.9 },
      { text: it.itemSubtitle, weight: 0.8 },
      { text: it.description, weight: 0.5 },
    ]);
  },
};
