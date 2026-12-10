import type { PdfTextItem } from "../../shared/pdf/types";
import type { DimensionalExclusionRegion } from "../../services/dimensionalInspection/extraction/exclusionRegions";

/** Test/harness helper only — not used in production extraction. */
export function inferInspectionTableExclusionRegions(
  items: PdfTextItem[],
  page: number
): DimensionalExclusionRegion[] {
  const onPage = items.filter((i) => i.page === page);
  const hasReport = onPage.some((i) => /INSPECTION\s+REPORT/i.test(String(i.str || "")));
  if (!hasReport) return [];

  return [
    {
      page,
      x0: 540,
      y0: 330,
      x1: 900,
      y1: 580,
      label: "inspection-table-auto",
    },
  ];
}
