import { api } from "./api";
import type { TravelerFinalReportOption } from "../components/jobs/detail/JobTravelerInspectionReportsDialog";

export async function fetchJobFinalDimensionalReports(
  jobId: number
): Promise<TravelerFinalReportOption[]> {
  const res = await api.get(`/api/jobs/${jobId}/dimensional-reports`);
  const reports = (res.data?.reports || []) as Array<{
    versionId: number;
    versionNo: number;
    finalizedAt: string | null;
    pdfGeneratedAt: string | null;
    displayFileName: string;
  }>;
  return reports.map((r) => ({
    versionId: r.versionId,
    versionNo: r.versionNo,
    finalizedAt: r.finalizedAt,
    pdfGeneratedAt: r.pdfGeneratedAt,
    displayFileName: r.displayFileName,
  }));
}
