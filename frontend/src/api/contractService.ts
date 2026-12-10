import { api } from "../lib/api";
import type { Contract, ContractDetailResponse, ContractPayload } from "../types/contract.types";

export const contractService = {
  getAll: async (search?: string): Promise<Contract[]> => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    const res = await api.get(`/api/contracts/all${qs}`);
    return res.data?.contracts ?? [];
  },

  getById: async (id: number | string): Promise<ContractDetailResponse> => {
    const res = await api.get(`/api/contracts/${id}`);
    return { contract: res.data.contract, reviews: res.data.reviews };
  },

  getNextNumber: async (): Promise<string> => {
    const res = await api.get("/api/contracts/next-number");
    return res.data?.nextNumber ?? "";
  },

  create: async (payload: ContractPayload) => {
    const res = await api.post("/api/contracts/create", payload);
    return res.data;
  },

  update: async (id: number | string, payload: ContractPayload) => {
    const res = await api.put(`/api/contracts/${id}`, payload);
    return res.data;
  },

  remove: async (id: number | string) => {
    const res = await api.delete(`/api/contracts/${id}`);
    return res.data;
  },

  listByQuotation: async (quotationId: number | string): Promise<Contract[]> => {
    const res = await api.get(`/api/contracts/by-quotation/${quotationId}`);
    return res.data?.contracts ?? [];
  },

  listBySalesOrder: async (salesOrderId: number | string): Promise<Contract[]> => {
    const res = await api.get(`/api/contracts/by-sales-order/${salesOrderId}`);
    return res.data?.contracts ?? [];
  },

  getJobGatesForSalesOrder: async (
    salesOrderId: number | string
  ): Promise<{
    gates: Record<
      number,
      {
        allowed: boolean;
        reason?: string;
        contractId?: number;
        status?: string;
        state?: string;
        canCreateContractReview?: boolean;
      }
    >;
    policy: {
      applies: boolean;
      soEditable: boolean;
      lockReason: string;
      allLinesRejected: boolean;
      anyLineApproved: boolean;
    };
  }> => {
    const res = await api.get(`/api/contracts/job-gates/sales-order/${salesOrderId}`);
    return {
      gates: res.data?.gates ?? {},
      policy: res.data?.policy ?? {
        applies: false,
        soEditable: true,
        lockReason: "",
        allLinesRejected: false,
        anyLineApproved: false,
      },
    };
  },
};
