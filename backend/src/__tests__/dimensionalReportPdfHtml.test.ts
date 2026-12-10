import { buildDimensionalInspectionReportHtml } from "../services/dimensionalInspection/dimensionalReportPdfHtml";
import { buildReportSheets } from "../services/dimensionalInspection/dimensionalReportPdfService";
import type { DimensionalReportHeaderModel } from "../services/dimensionalInspection/dimensionalReportPdfTypes";
import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";

const header: DimensionalReportHeaderModel = {
  formCode: "SI-QC-043",
  reportRef: "KNL0036",
  customer: "Acme",
  partNumber: "PART-1",
  partDescription: "Test Tube",
  jobNumber: "521",
  salesOrderNumber: "SO-100",
  drawingNumber: "DRW-1",
  drawingRevision: "A",
  quantity: 3,
  units: "IN",
  material: "Aluminum",
  hardness: "—",
  inspectionDate: "07/11/2026",
};

describe("dimensionalReportPdfHtml", () => {
  it("includes SI-QC-043 and table headers", () => {
    const rows = [
      {
        ref: 1,
        sortIndex: 0,
        dimensionText: "2.280",
        minValue: "2.275",
        maxValue: "2.285",
      } as JobDimensionalPlanRow,
    ];
    const sheets = buildReportSheets(header, rows, 3, "IN");
    const html = buildDimensionalInspectionReportHtml(sheets, 1);
    expect(html).toContain("SI-QC-043");
    expect(html).toContain("Dimensional Inspection Report");
    expect(html).toContain("Tolerance Min");
    expect(html).toContain("S/N 1");
    expect(html).toContain("S/N 3");
    expect(html).toContain("<thead>");
  });
});
