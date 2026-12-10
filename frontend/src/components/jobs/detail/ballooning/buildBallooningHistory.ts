import type { DimensionalPlanSummaryResponse, DimensionalVersionSummary } from "../../../../api/jobDimensionalInspectionApi";
import type { BallooningHistoryEntry } from "./ballooningTypes";

export function fileNameFromPath(path: string | null | undefined): string | null {
  if (!path) return null;
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

function dateLabel(v: DimensionalVersionSummary): string {
  const raw = v.pdfGeneratedAt ?? v.finalizedAt ?? v.updatedAt ?? v.createdAt;
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  return `v${v.versionNo}`;
}

export function buildBallooningHistoryEntries(
  summary: DimensionalPlanSummaryResponse | null,
  rowCounts: Record<number, number | undefined>,
  attachmentFileNames: Record<number, string | null>
): BallooningHistoryEntry[] {
  if (!summary) return [];
  const items: BallooningHistoryEntry[] = [];

  if (summary.draft) {
    const d = summary.draft;
    items.push({
      id: d.id,
      kind: "draft",
      status: "draft",
      fileName: attachmentFileNames[d.id] ?? fileNameFromPath(d.drawingFilePath),
      dateLabel: dateLabel(d),
      rowCount: rowCounts[d.id],
    });
  }

  for (const f of summary.finals ?? []) {
    items.push({
      id: f.id,
      kind: "final",
      status: "final",
      fileName:
        f.reportDisplayName ??
        attachmentFileNames[f.id] ??
        fileNameFromPath(f.drawingFilePath),
      dateLabel: dateLabel(f),
      rowCount: rowCounts[f.id],
    });
  }

  items.sort((a, b) => {
    const av = summary.versions.find((x) => x.id === a.id);
    const bv = summary.versions.find((x) => x.id === b.id);
    const at = new Date(av?.updatedAt ?? 0).getTime();
    const bt = new Date(bv?.updatedAt ?? 0).getTime();
    return bt - at;
  });

  return items;
}
