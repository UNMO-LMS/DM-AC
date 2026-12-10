import { api } from "../lib/api";
import { downloadBlobFromApi } from "../lib/downloadBlob";
import type { Invoice, SalesOrderForConnect } from "../types/invoice.types";

export const invoiceService = {
  list: async (params?: {
    linked?: "all" | "linked" | "unlinked";
    search?: string;
    sales_order_id?: number;
  }): Promise<Invoice[]> => {
    const qs = new URLSearchParams();
    if (params?.linked && params.linked !== "all") qs.set("linked", params.linked);
    if (params?.search) qs.set("search", params.search);
    if (params?.sales_order_id) qs.set("sales_order_id", String(params.sales_order_id));
    const q = qs.toString();
    const res = await api.get(`/api/invoices${q ? `?${q}` : ""}`);
    return res.data?.invoices ?? [];
  },

  getById: async (id: number | string): Promise<Invoice> => {
    const res = await api.get(`/api/invoices/${id}`);
    if (!res.data?.invoice) throw new Error(res.data?.error || "Invoice not found");
    return res.data.invoice;
  },

  checkExists: async (invoiceNumber: string, salesOrderId?: number): Promise<boolean> => {
    try {
      const qs = new URLSearchParams({ number: invoiceNumber });
      if (salesOrderId != null && Number(salesOrderId) > 0) {
        qs.set("sales_order_id", String(salesOrderId));
      }
      const res = await api.get(`/api/invoices/check-exists?${qs.toString()}`);
      return Boolean(res.data?.exists);
    } catch {
      return false;
    }
  },

  createFromSalesOrder: async (soId: number | string): Promise<{
    ok: boolean;
    invoice?: Invoice;
    error?: string;
    code?: string;
  }> => {
    const res = await api.post(`/api/invoices/from-sales-order/${soId}`, {});
    return res.data;
  },

  createFromDespatchNote: async (
    despatchNoteId: number,
    invoiceNumberBase?: string
  ): Promise<{
    ok: boolean;
    invoice?: Invoice;
    error?: string;
    code?: string;
    created?: boolean;
    xeroWarning?: string;
  }> => {
    const res = await api.post(`/api/invoices/from-despatch-note/${despatchNoteId}`, {
      invoiceNumberBase: invoiceNumberBase || undefined,
    });
    return res.data;
  },

  update: async (id: number | string, payload: Partial<Invoice>): Promise<Invoice> => {
    const res = await api.put(`/api/invoices/${id}`, payload);
    if (!res.data?.invoice) throw new Error(res.data?.error || "Update failed");
    return res.data.invoice;
  },

  sendToXero: async (id: number | string) => {
    try {
      const res = await api.post(`/api/invoices/${id}/send-to-xero`, {});
      return res.data as {
        ok: boolean;
        error?: string;
        code?: string;
        customerId?: number;
        customerName?: string;
        invoice?: Invoice;
        xeroInvoiceId?: string;
      };
    } catch (err: any) {
      const data = err?.response?.data;
      if (data && typeof data === "object") return data;
      throw err;
    }
  },

  connectToSalesOrder: async (id: number | string, salesOrderId: number) => {
    const res = await api.post(`/api/invoices/${id}/connect-sales-order`, { sales_order_id: salesOrderId });
    return res.data as { ok: boolean; error?: string; invoice?: Invoice };
  },

  unlinkFromSalesOrder: async (id: number | string) => {
    const res = await api.post(`/api/invoices/${id}/unlink-sales-order`, {});
    return res.data as { ok: boolean; error?: string; invoice?: Invoice };
  },

  createSalesOrderFromInvoice: async (id: number | string) => {
    const res = await api.post(`/api/invoices/${id}/create-sales-order`, {});
    return res.data as {
      ok: boolean;
      error?: string;
      invoice?: Invoice;
      sales_order_id?: number;
      sales_order_number?: string;
    };
  },

  listSalesOrdersForConnect: async (search?: string): Promise<SalesOrderForConnect[]> => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    const res = await api.get(`/api/invoices/sales-orders-for-connect${qs}`);
    return res.data?.sales_orders ?? [];
  },

  fetchPdfBlob: async (id: number | string, opts?: { cacheBust?: boolean }): Promise<Blob> => {
    const bust = opts?.cacheBust ? `?t=${Date.now()}` : "";
    const res = await api.get(`/api/invoices/${id}/pdf${bust}`, { responseType: "blob" });
    return res.data as Blob;
  },

  downloadPdf: async (id: number | string, filename?: string) => {
    await downloadBlobFromApi(`/api/invoices/${id}/pdf`, filename);
  },

  searchXeroForLink: async (q: string) => {
    const res = await api.get(`/api/invoices/xero/search?q=${encodeURIComponent(q)}`);
    return res.data as {
      ok: boolean;
      error?: string;
      invoices: Array<{
        xero_invoice_id: string;
        invoice_number: string | null;
        customer_name: string | null;
        reference: string | null;
        total: number;
        amount_due: number;
        status: "already_synced" | "new";
        mrp_invoice_id?: number;
        sales_order_id?: number | null;
        suggested_sales_order_id?: number | null;
      }>;
    };
  },

  previewXeroFetch: async () => {
    const res = await api.get("/api/invoices/xero/fetch-preview");
    return res.data as {
      ok: boolean;
      error?: string;
      invoices: Array<{
        xero_invoice_id: string;
        invoice_number: string | null;
        customer_name: string | null;
        reference: string | null;
        total: number;
        amount_due: number;
        status: "already_synced" | "new";
        mrp_invoice_id?: number;
        sales_order_id?: number | null;
        suggested_sales_order_id?: number | null;
      }>;
    };
  },

  importOneFromXero: async (payload: { xero_invoice_id: string; sales_order_id?: number | null }) => {
    const res = await api.post("/api/invoices/xero/import-one", payload);
    return res.data as { ok: boolean; error?: string; invoiceId?: number; invoice?: Invoice };
  },

  syncXeroNow: async (full = false) => {
    const res = await api.post("/api/invoices/xero/sync-now", { full });
    return res.data as {
      ok: boolean;
      listed?: number;
      synced?: number;
      errors?: number;
      skipped?: number;
      error?: string;
    };
  },
};
