import { api } from "../lib/api";
import type { VendorsListResponse } from "../types/vendor.types";

export const vendorService = {
  getAllVendors: async (): Promise<VendorsListResponse> => {
    const res = await api.get<VendorsListResponse>("/api/vendors");
    return res.data;
  },

  getVendor: async (id: number | string): Promise<any> => {
    const res = await api.get(`/api/vendors/${id}`);
    return res.data.vendor || res.data;
  },

  updateVendorStatus: async (id: number | string, status: string) => {
    const res = await api.put(`/api/vendors/${id}`, { status });
    return res.data;
  },

  deleteVendor: async (id: number | string) => {
    const res = await api.delete(`/api/vendors/${id}`);
    return res.data;
  },
};
