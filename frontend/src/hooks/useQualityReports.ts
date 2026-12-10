import { useState, useEffect, useCallback } from "react";
import { qualityReportService } from "../api/qualityReportService";
import type { QualityReport, QualityReportFilters } from "../types/qualityReport.types";

export function useQualityReports(filters: QualityReportFilters) {
  const [reports, setReports] = useState<QualityReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const data = await qualityReportService.list(filters);
      setReports(data);
      setError(null);
    } catch {
      setError("Failed to load quality reports");
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, [filters.dateFrom, filters.dateTo, filters.result, filters.jobNumber]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  return { reports, loading, error, refetch: fetchReports };
}
