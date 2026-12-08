import {
  eachLondonDateInclusive,
  formatBenchmarkRangeLabel,
  formatComparisonPeriodLabel,
  previousPeriodDates,
} from "./salesOrderReportDateRange";

describe("salesOrderReportDateRange", () => {
  it("previous period for 19-25 Oct 2026 is 12-18 Oct", () => {
    const { prevStart, prevEnd } = previousPeriodDates("2026-10-19", "2026-10-25");
    expect(prevStart).toBe("2026-10-12");
    expect(prevEnd).toBe("2026-10-18");
    expect(formatComparisonPeriodLabel(prevStart, prevEnd)).toBe("vs 12-18 Oct");
    expect(formatBenchmarkRangeLabel(prevStart, prevEnd)).toBe("12–18 Oct");
  });

  it("daily buckets cover start to end inclusive", () => {
    const days = eachLondonDateInclusive("2026-10-19", "2026-10-25");
    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2026-10-19");
    expect(days[6]).toBe("2026-10-25");
  });
});
