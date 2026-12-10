import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import {
  formatReportDimensionText,
  formatReportToleranceNumber,
  mapRowForReport,
} from "../services/dimensionalInspection/dimensionalReportPdfFormat";

describe("dimensionalReportPdfFormat", () => {
  it("formats limit stack inches with quotes", () => {
    expect(formatReportDimensionText("Ø0.745 / 0.755", "IN")).toBe('Ø0.745" / 0.755"');
  });

  it("formats angle spacing", () => {
    expect(formatReportDimensionText("56°40'", "IN")).toBe("56° 40′");
  });

  it("formats tolerance min with inch suffix", () => {
    expect(formatReportToleranceNumber("0.74500", "IN")).toBe('0.745"');
  });

  it("maps row for report", () => {
    const row = {
      ref: 1,
      dimensionText: "Ø0.745 / 0.755",
      minValue: "0.745",
      maxValue: "0.755",
    } as JobDimensionalPlanRow;
    expect(mapRowForReport(row, "IN")).toEqual({
      ref: 1,
      dimensions: 'Ø0.745" / 0.755"',
      toleranceMin: '0.745"',
      toleranceMax: '0.755"',
    });
  });
});
