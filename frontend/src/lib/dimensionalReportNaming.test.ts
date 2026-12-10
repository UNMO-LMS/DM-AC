import { describe, expect, it } from "vitest";
import { buildDimensionalReportDisplayFilename } from "./dimensionalReportNaming";

describe("buildDimensionalReportDisplayFilename", () => {
  it("matches backend naming pattern", () => {
    const name = buildDimensionalReportDisplayFilename({
      jobNumber: "J-100",
      itemCode: "PART-1",
      versionNo: 3,
      finalizedAt: "2026-06-01",
    });
    expect(name).toBe("SI-QC-043 Inspection Report - J-100 - PART-1 - v3 - 2026-06-01.pdf");
  });
});
