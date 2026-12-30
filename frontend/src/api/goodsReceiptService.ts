import { api } from "../lib/api";
import type {
  GoodsReceipt,
  GoodsReceiptSummary,
  GrnItemDraft,
  GrnPendingItem,
  GrnReceivingLine,
} from "../types/goodsReceipt.types";
import { shareInFlight } from "../lib/shareInFlight";

export const goodsReceiptService = {
  getAll: async (): Promise<GoodsReceipt[]> => {
    const res = await shareInFlight("goods-receipts", () =>
      api.get("/api/goods-receipts").then((r) => ({ data: r.data }))
    );
    return res.data?.data ?? [];
  },

  getSummary: async (): Promise<GoodsReceiptSummary> => {
    const res = await shareInFlight("goods-receipts/summary", () =>
      api.get("/api/goods-receipts/summary").then((r) => ({ data: r.data }))
    );
    return res.data?.summary ?? { total: 0, totalReceivedQty: 0, totalAcceptedQty: 0, totalRejectedQty: 0 };
  },

  getById: async (id: number | string): Promise<GoodsReceipt | null> => {
    const list = await goodsReceiptService.getAll();
    return list.find((g) => g.id === Number(id)) ?? null;
  },

  getNextNumber: async (poId: number | string): Promise<{ grnNumber: string; lotNumber: string }> => {
    const res = await api.get(`/api/goods-receipts/next-number?poId=${poId}`);
    return {
      grnNumber: res.data?.nextNumber ?? "",
      lotNumber: res.data?.nextLot ?? "",
    };
  },

  getByPurchaseOrder: async (poId: number | string): Promise<GoodsReceipt | null> => {
    const res = await api.get(`/api/purchase-orders/${poId}/grn`);
    return res.data?.data ?? null;
  },

  listByPurchaseOrder: async (poId: number | string): Promise<GoodsReceipt[]> => {
    const res = await shareInFlight(`grn-list:${poId}`, () =>
      api.get(`/api/purchase-orders/${poId}/grn/list`).then((r) => ({ data: r.data }))
    );
    return res.data?.data ?? [];
  },

  getPendingItems: async (
    poId: number | string
  ): Promise<{
    pendingItems: GrnPendingItem[];
    receivingLines: GrnReceivingLine[];
    poNumber: string;
    poStatus?: string;
  }> => {
    const res = await api.get(`/api/purchase-orders/${poId}/grn/pending`);
    return {
      pendingItems: res.data?.data?.pendingItems ?? [],
      receivingLines: res.data?.data?.receivingLines ?? [],
      poNumber: res.data?.data?.poNumber ?? `PO#${poId}`,
      poStatus: res.data?.data?.poStatus,
    };
  },

  create: async (
    poId: number | string,
    payload: {
      grnNumber?: string;
      lotNumber?: string;
      receivedDate?: string;
      receivedBy?: string;
      status?: string;
      notes?: string | null;
      attachments?: string[];
      items: GrnItemDraft[];
      forceReceived?: boolean;
    }
  ): Promise<{ ok?: boolean; data?: unknown; poStatus?: string }> => {
    const res = await api.post(`/api/purchase-orders/${poId}/grn`, payload);
    return res.data;
  },

  update: async (
    poId: number | string,
    payload: {
      grnId: number;
      grnNumber?: string;
      lotNumber?: string;
      receivedDate?: string;
      receivedBy?: string;
      status?: string;
      notes?: string | null;
      attachments?: string[];
      items: GrnItemDraft[];
      forceReceived?: boolean;
    }
  ): Promise<{ ok?: boolean; data?: unknown; poStatus?: string }> => {
    const res = await api.put(`/api/purchase-orders/${poId}/grn`, payload);
    return res.data;
  },

  patchItemExpectedDate: async (
    poId: number | string,
    grnId: number,
    itemId: number,
    expectedRemainingDate: string
  ) => {
    const res = await api.patch(
      `/api/purchase-orders/${poId}/grn/${grnId}/items/${itemId}/expected-date`,
      { expectedRemainingDate }
    );
    return res.data as { ok?: boolean };
  },

  uploadAttachment: async (poId: number | string | null | undefined, file: File) => {
    const form = new FormData();
    form.append("file", file);
    const endpoint = poId ? `/api/purchase-orders/${poId}/grn/attachments` : `/api/goods-receipts/attachments`;
    const res = await api.post(endpoint, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data as { ok: boolean; filePath?: string; fileName?: string };
  },
};
