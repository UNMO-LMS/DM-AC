import { api } from "../lib/api";
import type {
  EstimateBomLine,
  EstimateRoutingOp,
  EstimationApiEnvelope,
  EstimationSession,
} from "../types/estimation.types";

export const estimationService = {
  async createSession(form: FormData): Promise<EstimationApiEnvelope<EstimationSession>> {
    const { data } = await api.post<EstimationApiEnvelope<EstimationSession>>(
      "/api/estimation/sessions",
      form,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
    return data;
  },

  async getSession(id: number): Promise<EstimationApiEnvelope<EstimationSession>> {
    const { data } = await api.get<EstimationApiEnvelope<EstimationSession>>(
      `/api/estimation/sessions/${id}`
    );
    return data;
  },

  async patchSession(
    id: number,
    patch: Partial<{
      itemName: string;
      specification: string;
      quantity: number;
      material: string;
      grade: string;
    }>
  ): Promise<EstimationApiEnvelope<EstimationSession>> {
    const { data } = await api.patch<EstimationApiEnvelope<EstimationSession>>(
      `/api/estimation/sessions/${id}`,
      patch
    );
    return data;
  },

  async scan(id: number): Promise<EstimationApiEnvelope<EstimationSession>> {
    const { data } = await api.post<EstimationApiEnvelope<EstimationSession>>(
      `/api/estimation/sessions/${id}/scan`
    );
    return data;
  },

  async confirm(
    id: number,
    body: {
      material?: string;
      grade?: string | null;
      tolerances?: string;
      threads?: string;
      acceptUnknownGrade?: boolean;
    }
  ): Promise<EstimationApiEnvelope<EstimationSession>> {
    const { data } = await api.post<EstimationApiEnvelope<EstimationSession>>(
      `/api/estimation/sessions/${id}/confirm`,
      body
    );
    return data;
  },

  async putBomRouting(
    id: number,
    bom: EstimateBomLine[],
    routing: EstimateRoutingOp[]
  ): Promise<EstimationApiEnvelope<EstimationSession>> {
    const { data } = await api.put<EstimationApiEnvelope<EstimationSession>>(
      `/api/estimation/sessions/${id}/bom-routing`,
      { bom, routing }
    );
    return data;
  },

  async cost(
    id: number,
    quantity?: number
  ): Promise<EstimationApiEnvelope<EstimationSession>> {
    const { data } = await api.post<EstimationApiEnvelope<EstimationSession>>(
      `/api/estimation/sessions/${id}/cost`,
      quantity != null ? { quantity } : {}
    );
    return data;
  },

  async chat(
    id: number,
    message: string
  ): Promise<EstimationApiEnvelope<EstimationSession>> {
    const { data } = await api.post<EstimationApiEnvelope<EstimationSession>>(
      `/api/estimation/sessions/${id}/chat`,
      { message }
    );
    return data;
  },
};
