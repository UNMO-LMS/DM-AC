import { buildDimensionalReportDisplayFilename } from "../services/dimensionalInspection/dimensionalReportNaming";

describe("buildDimensionalReportDisplayFilename", () => {
  it("formats SI-QC-043 inspection report filename", () => {
    const name = buildDimensionalReportDisplayFilename({
      jobNumber: "JOB-9001",
      itemCode: "IT-42",
      versionNo: 2,
      finalizedAt: new Date(2026, 2, 15),
    });
    expect(name).toBe("SI-QC-043 Inspection Report - JOB-9001 - IT-42 - v2 - 2026-03-15.pdf");
  });

  it("sanitizes unsafe characters", () => {
    const name = buildDimensionalReportDisplayFilename({
      jobNumber: "Job / 1",
      itemCode: "A:B",
      versionNo: 1,
      pdfGeneratedAt: "2026-01-02",
    });
    expect(name).toMatch(/^SI-QC-043 Inspection Report - Job-1 - A-B - v1 - 2026-01-02\.pdf$/);
  });
});
