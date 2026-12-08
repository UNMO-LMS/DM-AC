export type QualityReportResult = "pass" | "fail" | "conditional";

export interface QualityReport {
  id: string;
  jobId: string;
  jobNumber: string;
  inspectionDate: string;
  inspector: string;
  result: QualityReportResult;
  defectCount: number;
  notes?: string;
}

export interface QualityReportFilters {
  dateFrom?: string;
  dateTo?: string;
  result?: QualityReportResult | "all";
  jobNumber?: string;
}
