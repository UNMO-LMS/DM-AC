import { api } from "../lib/api";
import type { QualityInspection } from "../types/quality.types";
import type { QualityReport, QualityReportFilters, QualityReportResult } from "../types/qualityReport.types";

function mapResult(status?: string | null, overall?: string | null): QualityReportResult {
  const value = (overall || status || "").toLowerCase();
  if (value.includes("fail")) return "fail";
  if (value.includes("conditional") || value.includes("partial")) return "conditional";
  return "pass";
}

function toReport(row: QualityInspection): QualityReport {
  const defectCount = row.nonConformances?.length ?? row.quantityFailed ?? 0;
  return {
    id: String(row.id),
    jobId: row.relatedJobId ? String(row.relatedJobId) : "—",
    jobNumber: row.inspectionNumber || `INS-${row.id}`,
    inspectionDate: row.inspectionDate || row.createdAt || "",
    inspector: row.inspectorName || row.inspected_by_user_name || "—",
    result: mapResult(row.status, row.overallResult),
    defectCount: Number(defectCount) || 0,
    notes: row.notes || undefined,
  };
}

export const qualityReportService = {
  list: async (filters?: QualityReportFilters): Promise<QualityReport[]> => {
    const params: Record<string, string> = { limit: "1000" };
    if (filters?.dateFrom) params.from = filters.dateFrom;
    if (filters?.dateTo) params.to = filters.dateTo;
    const res = await api.get("/api/quality/inspection/all", { params });
    const rows: QualityInspection[] = res.data?.data ?? [];
    let mapped = rows.map(toReport);

    if (filters?.jobNumber?.trim()) {
      const q = filters.jobNumber.trim().toLowerCase();
      mapped = mapped.filter((r) => r.jobNumber.toLowerCase().includes(q));
    }
    if (filters?.result && filters.result !== "all") {
      mapped = mapped.filter((r) => r.result === filters.result);
    }
    return mapped;
  },

  exportCsv: async (filters?: QualityReportFilters): Promise<Blob> => {
    const rows = await qualityReportService.list(filters);
    const headers = ["Inspection", "Job ID", "Date", "Inspector", "Result", "Defects", "Notes"];
    const lines = rows.map((r) =>
      [
        r.jobNumber,
        r.jobId,
        r.inspectionDate,
        r.inspector,
        r.result,
        String(r.defectCount),
        (r.notes || "").replace(/"/g, '""'),
      ]
        .map((c) => `"${c}"`)
        .join(",")
    );
    const csv = [headers.map((h) => `"${h}"`).join(","), ...lines].join("\n");
    return new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  },
};
