import { api } from "../lib/api";
import type { Rfq } from "../types/rfq.types";

export const rfqService = {
  getAll: async (): Promise<Rfq[]> => {
    const res = await api.get("/api/purchase-order/rfqs");
    return res.data?.rfqs ?? [];
  },

  getById: async (id: number | string): Promise<Rfq | null> => {
    const rfqs = await rfqService.getAll();
    return rfqs.find((r) => r.id === Number(id)) ?? null;
  },

  save: async (payload: Partial<Rfq> & { rfqNumber: string; scope: string }): Promise<Rfq> => {
    const res = await api.post("/api/purchase-order/rfqs/save", payload);
    const rfq = res.data?.rfq;
    if (rfq && typeof rfq === "object") {
      Object.defineProperty(rfq, "tagNotices", { value: res.data?.tagNotices || [], enumerable: false });
    }
    return rfq;
  },

  updateStatus: async (id: number | string, status: string) => {
    const res = await api.patch(`/api/purchase-order/rfqs/${id}/status`, { status });
    return res.data;
  },

  remove: async (id: number | string) => {
    const res = await api.delete(`/api/purchase-order/rfqs/${id}`);
    return res.data;
  },
};
