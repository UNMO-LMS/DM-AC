function sanitizeFilenamePart(raw: string, fallback: string): string {
  const s = String(raw || "")
    .trim()
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return s || fallback;
}

function formatReportDate(d: Date | string | null | undefined): string {
  const dt = d == null ? new Date() : d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function buildDimensionalReportDisplayFilename(input: {
  jobNumber: string;
  itemCode: string;
  versionNo: number;
  finalizedAt?: Date | string | null;
  pdfGeneratedAt?: Date | string | null;
}): string {
  const job = sanitizeFilenamePart(input.jobNumber, "Job");
  const item = sanitizeFilenamePart(input.itemCode, "Item");
  const date = formatReportDate(input.finalizedAt ?? input.pdfGeneratedAt ?? null);
  return `SI-QC-043 Inspection Report - ${job} - ${item} - v${input.versionNo} - ${date}.pdf`;
}

/** @deprecated use buildDimensionalReportDisplayFilename */
export function suggestedDimensionalReportFilename(
  jobNumber: string,
  versionNo: number,
  itemCode?: string,
  date?: Date | string | null
): string {
  return buildDimensionalReportDisplayFilename({
    jobNumber,
    itemCode: itemCode ?? "Item",
    versionNo,
    finalizedAt: date,
  });
}
