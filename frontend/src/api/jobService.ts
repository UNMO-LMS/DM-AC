import { api } from "../lib/api";
import { downloadBlobFromApi } from "../lib/downloadBlob";
import { jobNcrFromApi, jobNcrToApiPayload, type JobNcrSummary } from "../lib/jobNcrApi";
import type { JobNcrFormData } from "../types/ncr.types";
import type { JobCadItemGroup, JobDetail, JobListItem } from "../types/job.types";

export const jobService = {
  getAll: async (search?: string, filter?: string, origin?: string): Promise<JobListItem[]> => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (filter) params.set("filter", filter);
    if (origin) params.set("origin", origin);
    const qs = params.toString() ? `?${params.toString()}` : "";
    const res = await api.get(`/api/jobs/all${qs}`);
    // change88: null/invalid rows hata do (Operations tab crash fix)
    const rows = Array.isArray(res.data?.jobs) ? res.data.jobs : [];
    return rows.filter((j: any) => j && typeof j === "object");
  },

  searchStockAssemblies: async (term: string) => {
    const q = encodeURIComponent(term.trim());
    const res = await api.get(`/api/jobs/stock/assembly-search?q=${q}`);
    return (res.data?.items ?? []) as Array<{
      id: number;
      itemName?: string;
      itemTitle?: string;
      itemSubtitle?: string | null;
      inventory_category?: string;
    }>;
  },

  stockCostPreview: async (catalogItemId: number, quantity: number) => {
    const params = new URLSearchParams({
      catalogItemId: String(catalogItemId),
      quantity: String(quantity),
    });
    const res = await api.get(`/api/jobs/stock/cost-preview?${params}`);
    return res.data;
  },

  createStockJob: async (catalogItemId: number, quantity: number) => {
    const res = await api.post("/api/jobs/stock", { catalogItemId, quantity });
    return res.data;
  },

  getById: async (id: number | string): Promise<JobDetail> => {
    const res = await api.get(`/api/jobs/${id}`);
    return res.data?.job ?? res.data;
  },

  update: async (id: number | string, payload: Record<string, unknown>) => {
    const res = await api.put(`/api/jobs/${id}`, payload);
    return res.data;
  },

  toggleSubcontract: async (
    id: number | string,
    isFullySubcontracted: boolean,
    vendorId?: number | null,
    extras?: { issueMaterials?: boolean; scope?: "full" | "remaining" | "operations"; operationJobIds?: number[] }
  ) => {
    const res = await api.put(`/api/jobs/${id}/toggle-subcontract`, {
      isFullySubcontracted,
      vendorId: vendorId ?? null,
      ...(extras || {}),
    });
    return res.data;
  },

  subcontractOperations: async (
    id: number | string,
    payload: {
      vendorId?: number | null;
      issueMaterials?: boolean;
      scope?: "full" | "remaining" | "operations";
      operationJobIds?: number[];
    }
  ) => {
    const res = await api.post(`/api/jobs/${id}/subcontract-operations`, payload);
    return res.data;
  },

  toggleResourceAllocation: async (id: number | string, allocate: boolean) => {
    const res = await api.put(`/api/jobs/${id}/toggle-resource-allocation`, { allocate });
    return res.data;
  },

  warehouseFifoAllocate: async (
    jobId: number | string,
    payload: { itemId: number; quantity: number }
  ) => {
    const res = await api.post(`/api/jobs/${jobId}/allocate-warehouse-fifo`, payload);
    return res.data;
  },

  forceCompleteWithSkippedOperations: async (id: number | string) => {
    const res = await api.post(`/api/jobs/${id}/force-complete-skipped-operations`);
    return res.data;
  },

  getCadModels: async (id: number | string): Promise<JobCadItemGroup[]> => {
    const res = await api.get(`/api/jobs/${id}/cad-models`);
    return res.data?.items ?? [];
  },

  remove: async (id: number | string) => {
    const res = await api.delete(`/api/jobs/${id}`);
    return res.data;
  },

  checkComponentAvailability: async (id: number | string) => {
    const res = await api.get(`/api/jobs/${id}/component-availability`);
    return res.data;
  },

  prepareManufacturingDespiteStock: async (id: number | string) => {
    const res = await api.post(`/api/jobs/${id}/prepare-manufacturing-despite-stock`);
    return res.data;
  },

  getTraveler: async (id: number | string) => {
    const res = await api.get(`/api/jobs/${id}/traveler`);
    return res.data;
  },

  downloadTravelerPdf: async (id: number | string): Promise<Blob> => {
    const res = await api.get(`/api/jobs/${id}/traveler/pdf`, { responseType: "blob" });
    return res.data as Blob;
  },

  submitToolCondition: async (id: number | string, payload: Record<string, unknown>) => {
    const res = await api.post(`/api/jobs/${id}/tool-condition`, payload);
    return res.data;
  },

  checkComponentReplacement: async (jobId: number | string, itemId: number, overrideFreeIssue?: boolean) => {
    const res = await api.get(`/api/jobs/${jobId}/component-replacement-check`, {
      params: { itemId, overrideFreeIssue }
    });
    return res.data;
  },

  submitComponentCondition: async (
    id: number | string,
    payload: {
      reusable?: Array<{ componentItemId: number; quantity: number }>;
      destroyed?: Array<{
        componentItemId: number;
        componentName?: string;
        quantity: number;
        replacementQuantity: number;
        grnItemId: number | null;
      }>;
      haltJob?: boolean;
      assignmentId?: number;
    }
  ) => {
    const res = await api.post(`/api/jobs/${id}/component-condition`, payload);
    return res.data;
  },

  getPendingReusable: async (id: number | string) => {
    const res = await api.get(`/api/jobs/${id}/pending-reusable`);
    return res.data as { ok: boolean; pending: boolean; summary: any[] };
  },

  returnAllReusableEligible: async (id: number | string) => {
    const res = await api.post(`/api/jobs/${id}/component-condition/return-all-reusable`);
    return res.data;
  },

  recordReplacementDecision: async (
    id: number | string,
    payload: {
      componentItemId: number;
      replacementRequired: boolean;
      notes?: string;
      assignmentId?: number;
    }
  ) => {
    const res = await api.post(`/api/jobs/${id}/component-condition/replacement-decision`, payload);
    return res.data;
  },

  allocateFreeIssueReplacement: async (
    id: number | string,
    payload: {
      componentItemId?: number;
      quantity?: number;
      notes?: string;
      replacements?: Array<{ componentItemId: number; quantityToAdd: number }>;
      quantityToAdd?: number;
    }
  ) => {
    const res = await api.post(`/api/jobs/${id}/allocate-free-issue-replacement`, payload);
    return res.data;
  },

  convertToProduction: async (id: number | string) => {
    const res = await api.post(`/api/jobs/${id}/convert-to-production`);
    return res.data;
  },

  getAllocationOptions: async (id: number | string, itemId: number | string) => {
    const res = await api.get(`/api/jobs/${id}/allocation-options/${itemId}`);
    return res.data;
  },

  saveManualAllocations: async (
    id: number | string,
    allocations: any[],
    options?: { incremental?: boolean }
  ) => {
    const res = await api.post(`/api/jobs/${id}/allocate-manual`, {
      allocations,
      incremental: Boolean(options?.incremental),
    });
    return res.data;
  },

  downloadPeriodReport: async (startDate: string, endDate: string) => {
    const qs = new URLSearchParams({ start_date: startDate, end_date: endDate });
    const filename = `Job-Report_${startDate}_to_${endDate}.pdf`;
    await downloadBlobFromApi(`/api/jobs/report.pdf?${qs.toString()}`, filename);
  },

  listNcrs: async (jobId: number | string): Promise<JobNcrSummary[]> => {
    const res = await api.get(`/api/jobs/${jobId}/ncrs`);
    const rows = Array.isArray(res.data?.ncrs) ? res.data.ncrs : [];
    return rows.map((row: Record<string, unknown>) => ({
      ...jobNcrFromApi(row),
      id: Number(row.id),
      jobId: Number(row.jobId ?? row.job_id),
      createdAt: String(row.createdAt ?? row.created_at ?? ""),
      updatedAt: String(row.updatedAt ?? row.updated_at ?? ""),
    }));
  },

  getNcr: async (jobId: number | string, ncrId: number | string): Promise<JobNcrFormData> => {
    const res = await api.get(`/api/jobs/${jobId}/ncrs/${ncrId}`);
    return jobNcrFromApi(res.data?.ncr ?? {});
  },

  createNcr: async (jobId: number | string, form: JobNcrFormData) => {
    const res = await api.post(`/api/jobs/${jobId}/ncrs`, jobNcrToApiPayload(form));
    return res.data?.ncr;
  },

  updateNcr: async (jobId: number | string, ncrId: number | string, form: JobNcrFormData) => {
    const res = await api.patch(`/api/jobs/${jobId}/ncrs/${ncrId}`, jobNcrToApiPayload(form));
    return res.data?.ncr;
  },
};
