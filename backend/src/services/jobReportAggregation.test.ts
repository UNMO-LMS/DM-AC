import {
  buildJobReportAggregation,
  buildTrendPoints,
  getJobStatusKey,
  jobAmount,
  resolveTrendMode,
  type ReportJobRow,
} from "./jobReportAggregation.service";
import { previousPeriodDates } from "./salesOrderReportDateRange";

describe("jobReport aggregation", () => {
  const base: ReportJobRow[] = [
    {
      id: 1,
      job_number: "100",
      status: "completed",
      created_at: "2026-10-20T12:00:00.000Z",
      job_type: "Production",
      item_cost: 1000,
      customer_name: "Acme",
    },
    {
      id: 2,
      job_number: "101",
      status: "pending",
      created_at: "2026-10-21T12:00:00.000Z",
      job_type: "Production",
      item_cost: 500,
      customer_name: "Acme",
    },
    {
      id: 3,
      job_number: "102",
      status: "cancelled",
      created_at: "2026-10-22T12:00:00.000Z",
      job_type: "Production",
      item_cost: 2000,
      customer_name: "Beta",
    },
  ];

  it("excludes cancelled from value totals", () => {
    const start = "2026-10-20";
    const end = "2026-10-22";
    const { prevStart, prevEnd } = previousPeriodDates(start, end);
    const mode = resolveTrendMode(start, end);
    const trend = buildTrendPoints(base, start, end, mode);
    const agg = buildJobReportAggregation(base, start, end, prevStart, prevEnd, mode, trend);

    expect(agg.jobCount).toBe(3);
    expect(agg.totalValue).toBe(1500);
    expect(jobAmount(base[2])).toBe(2000);
    expect(getJobStatusKey("cancelled")).toBe("cancelled");
    expect(agg.completedCount).toBe(1);
    expect(agg.pendingCount).toBe(1);
  });
});
