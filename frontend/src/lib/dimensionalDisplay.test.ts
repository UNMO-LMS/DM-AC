import { describe, expect, it } from "vitest";
import {
  displayRowSource,
  formatDimensionDisplayText,
  formatDimensionalNumber,
  rowMissingMinMax,
} from "./dimensionalDisplay";
import type { DimensionalPlanRow } from "../api/jobDimensionalInspectionApi";

describe("dimensionalDisplay", () => {
  it("trims numbers to at most 4 decimals", () => {
    expect(formatDimensionalNumber("0.745000")).toBe("0.745");
    expect(formatDimensionalNumber("2.280")).toBe("2.28");
  });

  it("formats angle dimension text", () => {
    expect(formatDimensionDisplayText("56°40'")).toBe("56° 40′");
  });

  it("shows angle rows as Printed when stored general_tolerance", () => {
    const row = {
      id: 1,
      ref: 2,
      sortIndex: 1,
      dimensionText: "56°40'",
      minValue: null,
      maxValue: null,
      source: "general_tolerance",
      confidence: "low",
      locked: false,
      extractionMetaJson: { kind: "angle" },
    } as DimensionalPlanRow;
    expect(displayRowSource(row)).toBe("printed");
  });

  it("detects missing min/max", () => {
    expect(rowMissingMinMax({ minValue: null, maxValue: "1" } as DimensionalPlanRow)).toBe(true);
    expect(rowMissingMinMax({ minValue: "1", maxValue: "2" } as DimensionalPlanRow)).toBe(false);
  });
});
