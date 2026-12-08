import { api } from "../lib/api";
import type {
  CustomersListResponse,
  DashboardStatsResponse,
} from "../types/customer.types";

export const customerService = {
  getDashboardStats: async (): Promise<DashboardStatsResponse> => {
    const res = await api.get<DashboardStatsResponse>(
      "/api/customers/dashboard-stats"
    );
    return res.data;
  },

  getAllCustomers: async (): Promise<CustomersListResponse> => {
    const res = await api.get<CustomersListResponse>("/api/customers");
    return res.data;
  },

  updateCustomerStatus: async (id: number | string, status: string) => {
    const res = await api.put(`/api/customers/update/${id}`, { status });
    return res.data;
  },

  deleteCustomer: async (id: number | string) => {
    const res = await api.delete(`/api/customers/${id}`);
    return res.data;
  },
};
