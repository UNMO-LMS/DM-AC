import { downloadBlobFromApi } from "./downloadBlob";

export async function downloadJobTravelerPdf(
  jobId: number | string,
  opts?: { filename?: string; appendVersionIds?: number[] }
) {
  const ids = opts?.appendVersionIds?.filter((n) => Number.isFinite(n) && n > 0) ?? [];
  const qs =
    ids.length > 0
      ? `?appendVersionIds=${encodeURIComponent(ids.join(","))}`
      : "";
  await downloadBlobFromApi(`/api/jobs/${jobId}/traveler/pdf${qs}`, opts?.filename);
}
