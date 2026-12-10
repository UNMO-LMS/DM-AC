import { api } from "../lib/api";
import type { DemandAggregationResponse } from "../types/purchasePlanning.types";

export const purchasePlanningService = {
  async getDemandAggregation(batchWindowDays?: number): Promise<DemandAggregationResponse> {
    const res = await api.get<DemandAggregationResponse>("/api/purchasing/demand-aggregation", {
      params: batchWindowDays != null ? { batchWindowDays } : undefined,
    });
    return res.data;
  },
};
