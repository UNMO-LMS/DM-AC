import { useCallback, useEffect, useState } from "react";
import { qualityService } from "../api/qualityService";
import type { QualityInspection, QualitySummary } from "../types/quality.types";

export function useQualityInspections() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inspections, setInspections] = useState<QualityInspection[]>([]);
  const [summary, setSummary] = useState<QualitySummary | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, sum] = await Promise.all([qualityService.getAll(), qualityService.getSummary()]);
      setInspections(list);
      setSummary(sum);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load inspections");
      setInspections([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { loading, error, inspections, summary, refetch };
}
