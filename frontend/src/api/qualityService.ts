import { api } from "../lib/api";
import type { QualityInspection, QualityInspectionPayload, QualitySummary } from "../types/quality.types";

export const qualityService = {
  getAll: async (): Promise<QualityInspection[]> => {
    const res = await api.get("/api/quality/inspection/all");
    return res.data?.data ?? [];
  },

  getSummary: async (): Promise<QualitySummary> => {
    const res = await api.get("/api/quality/inspection/summary");
    return res.data?.summary ?? { total: 0, pending: 0, inProgress: 0, passed: 0, failed: 0 };
  },

  getById: async (id: number | string): Promise<QualityInspection> => {
    const res = await api.get(`/api/quality/inspection/${id}`);
    return res.data?.data;
  },

  getNextNumber: async (): Promise<string> => {
    const res = await api.get("/api/quality/inspection/next-number");
    return res.data?.nextNumber ?? "";
  },

  create: async (payload: QualityInspectionPayload) => {
    const res = await api.post("/api/quality/inspection/create", payload);
    return res.data;
  },

  update: async (id: number | string, payload: Partial<QualityInspectionPayload>) => {
    const res = await api.put(`/api/quality/inspection/${id}`, payload);
    return res.data;
  },

  remove: async (id: number | string) => {
    const res = await api.delete(`/api/quality/inspection/${id}`);
    return res.data;
  },

  approve: async (id: number | string) => {
    const res = await api.post(`/api/quality/inspection/${id}/approve`);
    return res.data;
  },

  reject: async (id: number | string) => {
    const res = await api.post(`/api/quality/inspection/${id}/reject`);
    return res.data;
  },
};
