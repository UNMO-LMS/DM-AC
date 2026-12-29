import { api } from "../lib/api";
import { downloadBlobFromApi, downloadBlobFromApiPost } from "../lib/downloadBlob";
import { quotationService } from "./quotationService";
import type {
  SalesOrder,
  SalesOrderHeaderPayload,
  SalesOrderJob,
} from "../types/salesOrder.types";

export const salesOrderService = {
  getNextNumber: async (): Promise<string> => {
    const res = await api.get("/api/sales-orders/next-number");
    return res.data?.nextNumber ?? "";
  },

  getById: async (id: number | string): Promise<SalesOrder> => {
    const res = await api.get(`/api/sales-orders/${id}`);
    if (!res.data?.order) {
      throw new Error(res.data?.message || "Sales order not found");
    }
    return res.data.order;
  },

  getAll: async (): Promise<SalesOrder[]> => {
    const res = await api.get("/api/sales-orders/all");
    return res.data?.orders ?? [];
  },

  downloadJobMonitoringExport: async (orderIds: number[]): Promise<void> => {
    await downloadBlobFromApiPost("/api/sales-orders/export/job-monitoring.csv", { orderIds });
  },

  create: async (payload: SalesOrderHeaderPayload): Promise<SalesOrder> => {
    const res = await api.post("/api/sales-orders/add", payload);
    return res.data.salesOrder;
  },

  patchSalesOrderNumber: async (
    id: number | string,
    salesOrderNumber: string
  ): Promise<SalesOrder> => {
    const res = await api.patch(`/api/sales-orders/${id}/sales-order-number`, {
      sales_order_number: salesOrderNumber,
    });
    return res.data.salesOrder;
  },

  update: async (
    id: number | string,
    payload: Partial<SalesOrderHeaderPayload>
  ): Promise<{ salesOrder: SalesOrder; workflow?: {
    newlyAddedItemIds?: number[];
    needsInventoryCheck?: boolean;
    needsJobCreation?: boolean;
  }; tagNotices?: string[] }> => {
    const res = await api.put(`/api/sales-orders/${id}`, payload);
    return {
      salesOrder: res.data.salesOrder ?? res.data.order,
      workflow: res.data.workflow,
      tagNotices: res.data.tagNotices,
    };
  },

  createFromQuotation: async (quotationId: number) => {
    const res = await api.post("/api/sales-orders/from-quotation", { quotation_id: quotationId });
    const salesOrder = res.data.salesOrder;
    if (salesOrder && typeof salesOrder === "object") {
      (salesOrder as { appended?: boolean }).appended = Boolean(res.data.appended);
    }
    return salesOrder;
  },

  addItemsFromQuotation: async (
    orderId: number | string,
    quotationId: number,
    quotationItemIds?: number[],
    merge?: boolean
  ) => {
    const res = await api.post(`/api/sales-orders/${orderId}/items-from-quotation`, {
      quotation_id: quotationId,
      ...(quotationItemIds?.length ? { quotation_item_ids: quotationItemIds } : {}),
      merge: merge !== false
    });
    return res.data;
  },

  remove: async (id: number | string) => {
    const res = await api.delete(`/api/sales-orders/${id}`);
    return res.data;
  },

  linkPurchaseOrder: async (orderId: number | string, poId: number | string) => {
    const res = await api.post(`/api/sales-orders/${orderId}/link-po`, { po_id: poId });
    return res.data;
  },

  sendEmail: async (id: number | string, form: FormData) => {
    const res = await api.post(`/api/sales-orders/${id}/email`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  downloadPdf: async (id: number | string, filename?: string) => {
    await downloadBlobFromApi(`/api/sales-orders/${id}/pdf`, filename);
  },

  downloadPeriodReport: async (startDate: string, endDate: string) => {
    const qs = new URLSearchParams({ start_date: startDate, end_date: endDate });
    const filename = `Sales-Order-Report_${startDate}_to_${endDate}.pdf`;
    await downloadBlobFromApi(`/api/sales-orders/report.pdf?${qs.toString()}`, filename);
  },

  listJobs: async (orderId: number | string): Promise<SalesOrderJob[]> => {
    const res = await api.get(`/api/sales-orders/${orderId}/items/jobs`);
    return res.data?.jobs ?? [];
  },

  getJobEconomics: async (orderId: number | string) => {
    const res = await api.get(`/api/sales-orders/${orderId}/job-economics`);
    return res.data as { ok: boolean; lines: Array<Record<string, unknown>> };
  },

  getItemTimeline: async (orderId: number | string, itemId: number | string) => {
    const res = await api.get(`/api/sales-orders/${orderId}/items/${itemId}/timeline`);
    return res.data?.timeline ?? {};
  },

  saveItemTimeline: async (
    orderId: number | string,
    itemId: number | string,
    payload: Record<string, string | null>
  ) => {
    const res = await api.post(`/api/sales-orders/${orderId}/items/${itemId}/timeline`, payload);
    return res.data;
  },

  createJobForItem: async (orderId: number | string, itemId: number, body?: Record<string, unknown>) => {
    const res = await api.post(`/api/sales-orders/${orderId}/items/${itemId}/jobs`, body ?? {});
    return res.data;
  },

  uploadItemSupportingDocument: async (orderId: number | string, itemId: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await api.post(`/api/sales-orders/${orderId}/items/${itemId}/attachments`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data as {
      ok: boolean;
      attachment?: { fileName?: string; filePath?: string };
    };
  },

  materializeManualItem: async (orderId: number | string, lineId: number) => {
    const res = await api.post(`/api/sales-orders/${orderId}/items/${lineId}/materialize-manual-item`);
    return res.data as {
      ok: boolean;
      itemId: number;
      itemPath?: string;
      alreadyLinked?: boolean;
      pricingMode?: string;
    };
  },

  deleteJob: async (orderId: number | string, itemId: number | string, jobId: number | string) => {
    const res = await api.delete(`/api/sales-orders/${orderId}/items/${itemId}/jobs/${jobId}`);
    return res.data;
  },

  getItemEditHistory: async (orderId: number | string) => {
    const res = await api.get(`/api/sales-orders/${orderId}/item-edit-history`);
    return res.data as {
      ok: boolean;
      versions: Array<{
        versionGroupId: string;
        createdAt: string;
        updatedBy: string | null;
        summaries: string[];
        entries: Array<{
          id: number;
          salesOrderItemId: number | null;
          itemTitle: string | null;
          changeType: string;
          fieldName: string | null;
          oldValue: string | null;
          newValue: string | null;
        }>;
      }>;
    };
  },

  restoreItemEditHistory: async (orderId: number | string, versionGroupId: string) => {
    const res = await api.post(`/api/sales-orders/${orderId}/item-edit-history/restore`, {
      versionGroupId,
    });
    return res.data;
  },

  markItemEditHistoryRestored: async (orderId: number | string, versionGroupId: string) => {
    const res = await api.post(`/api/sales-orders/${orderId}/item-edit-history/mark-restored`, {
      versionGroupId,
    });
    return res.data as { ok: boolean; logged?: number; versions?: any[]; message?: string };
  },

  searchCustomers: quotationService.searchCustomers,
  getCustomer: quotationService.getCustomer,
  searchItems: quotationService.searchItems,
  getItemCost: quotationService.getItemCost,

  getFinishedGoodsReservations: async (salesOrderItemId: number) => {
    const res = await api.get(
      `/api/sales-orders/items/${salesOrderItemId}/finished-goods-reservations`
    );
    return res.data;
  },

  updateItemNotes: async (orderId: number | string, itemId: number, notes: string | null) => {
    const res = await api.patch(`/api/sales-orders/${orderId}/items/${itemId}/notes`, { notes });
    return res.data as { ok: boolean; id: number; notes: string | null };
  },
};
