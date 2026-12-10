import {
  buildQuotationReportAggregation,
  buildTrendPoints,
  quotationAmount,
  resolveTrendMode,
  type ReportQuotationRow,
} from "./quotationReportAggregation.service";
import { previousPeriodDates } from "./salesOrderReportDateRange";

describe("quotationReport aggregation", () => {
  const base: ReportQuotationRow[] = [
    {
      id: 1,
      quotation_number: "QT-100",
      status: "won",
      createdAt: "2026-10-20T12:00:00.000Z",
      total_amount: 1000,
      customer_name: "Acme",
    },
    {
      id: 2,
      quotation_number: "QT-101",
      status: "pending",
      createdAt: "2026-10-21T12:00:00.000Z",
      total_amount: 500,
      customer_name: "Acme",
    },
    {
      id: 3,
      quotation_number: "QT-102",
      status: "lost",
      createdAt: "2026-10-22T12:00:00.000Z",
      total_amount: 2000,
      customer_name: "Beta",
    },
  ];

  it("excludes lost from value totals", () => {
    const start = "2026-10-20";
    const end = "2026-10-22";
    const { prevStart, prevEnd } = previousPeriodDates(start, end);
    const mode = resolveTrendMode(start, end);
    const trend = buildTrendPoints(base, start, end, mode);
    const agg = buildQuotationReportAggregation(base, start, end, prevStart, prevEnd, mode, trend);

    expect(agg.quotationCount).toBe(3);
    expect(agg.totalValue).toBe(1500);
    expect(quotationAmount(base[2])).toBe(2000);
    expect(agg.wonCount).toBe(1);
    expect(agg.pendingCount).toBe(1);
  });
});
