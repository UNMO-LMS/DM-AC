import {
  bucketOf,
  buildSalesOrderReportAggregation,
  buildTrendPoints,
  filterOrdersByLondonCreatedRange,
  orderAmount,
  resolveTrendMode,
  type ReportSalesOrderRow,
} from "./salesOrderReportAggregation.service";
import { aggregateSalesOrderReport } from "./salesOrderReport.service";
import {
  formatComparisonPeriodLabel,
  previousPeriodDates,
} from "./salesOrderReportDateRange";

describe("salesOrderReport bucketOf", () => {
  it("matches frontend useSalesOrders buckets", () => {
    expect(bucketOf("Draft")).toBe("draft");
    expect(bucketOf("in progress")).toBe("inProgress");
    expect(bucketOf("Cancelled")).toBe("cancelled");
    expect(bucketOf("open")).toBe("pending");
  });
});

describe("salesOrderReport aggregation", () => {
  const base: ReportSalesOrderRow[] = [
    {
      id: 1,
      sales_order_number: "SO-100",
      customer_name: "Acme",
      created_at: "2026-10-20T12:00:00.000Z",
      total_amount: 1000,
      status: "completed",
      payment_status: "paid",
      shipped_status: "shipped",
    },
    {
      id: 2,
      sales_order_number: "SO-101",
      customer_name: "Acme",
      created_at: "2026-10-21T12:00:00.000Z",
      total_amount: 500,
      status: "draft",
      payment_status: "unpaid",
      shipped_status: "not_shipped",
    },
    {
      id: 3,
      sales_order_number: "SO-102",
      customer_name: "Beta Ltd",
      created_at: "2026-10-22T12:00:00.000Z",
      total_amount: 2000,
      status: "cancelled",
      payment_status: "unpaid",
      shipped_status: "not_shipped",
    },
  ];

  it("excludes cancelled from value totals but includes in counts and list", () => {
    const start = "2026-10-20";
    const end = "2026-10-22";
    const { prevStart, prevEnd } = previousPeriodDates(start, end);
    const mode = resolveTrendMode(start, end);
    const filtered = filterOrdersByLondonCreatedRange(base, start, end);
    const trend = buildTrendPoints(filtered, start, end, mode);
    const agg = buildSalesOrderReportAggregation(base, start, end, prevStart, prevEnd, mode, trend);

    expect(agg.orderCount).toBe(3);
    expect(agg.totalValue).toBe(1500);
    expect(agg.nonCancelledCount).toBe(2);
    expect(agg.avgOrderValue).toBe(750);
    expect(agg.listRows).toHaveLength(3);
    expect(agg.statusRows.find((r) => r.label === "Cancelled")?.count).toBe(1);
    expect(agg.topCustomers[0].name).toBe("Acme");
    expect(agg.topCustomers[0].value).toBe(1500);
  });

  it("previous period label and counts for a 7-day window", () => {
    const start = "2026-10-19";
    const end = "2026-10-25";
    const { prevStart, prevEnd } = previousPeriodDates(start, end);
    expect(formatComparisonPeriodLabel(prevStart, prevEnd)).toBe("vs 12-18 Oct");
    const agg = aggregateSalesOrderReport(base, start, end);
    expect(agg.trend).toHaveLength(7);
    expect(agg.trend[0].dateKey).toBe("2026-10-19");
    expect(agg.trend[6].dateKey).toBe("2026-10-25");
    expect(agg.previous.orderCount).toBe(0);
    expect(agg.previous.totalValue).toBe(0);
  });

  it("reconciles with manual filter for count and status totals", () => {
    const start = "2026-10-20";
    const end = "2026-10-22";
    const manual = filterOrdersByLondonCreatedRange(base, start, end);
    const agg = aggregateSalesOrderReport(base, start, end);

    expect(agg.orderCount).toBe(manual.length);
    expect(agg.totalValue).toBe(
      manual.reduce((s, o) => (bucketOf(o.status) === "cancelled" ? s : s + orderAmount(o)), 0)
    );
    const draftManual = manual.filter((o) => bucketOf(o.status) === "draft").length;
    expect(agg.draftCount).toBe(draftManual);
    expect(agg.listRows.length).toBe(agg.orderCount);
  });
});
