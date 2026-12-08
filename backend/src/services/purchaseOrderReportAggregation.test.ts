import {
  bucketOf,
  buildPurchaseOrderReportAggregation,
  buildTrendPoints,
  filterOrdersByLondonCreatedRange,
  orderAmount,
  resolveTrendMode,
  type ReportPurchaseOrderRow,
} from "./purchaseOrderReportAggregation.service";
import { previousPeriodDates } from "./salesOrderReportDateRange";

describe("purchaseOrderReport bucketOf", () => {
  it("matches frontend usePurchaseOrders buckets", () => {
    expect(bucketOf("Draft")).toBe("draft");
    expect(bucketOf("Received")).toBe("received");
    expect(bucketOf("Pending", "Received")).toBe("received");
    expect(bucketOf("Cancelled")).toBe("cancelled");
    expect(bucketOf("Ordered")).toBe("pending");
  });
});

describe("purchaseOrderReport aggregation", () => {
  const base: ReportPurchaseOrderRow[] = [
    {
      id: 1,
      poNumber: "PO-100",
      vendor: { vendorName: "Acme Supply" },
      createdDate: "2026-10-20T12:00:00.000Z",
      status: "Received",
      items: [{ subtotal: 1000 }],
    },
    {
      id: 2,
      poNumber: "PO-101",
      vendor: { vendorName: "Acme Supply" },
      createdDate: "2026-10-21T12:00:00.000Z",
      status: "Draft",
      items: [{ subtotal: 500 }],
    },
    {
      id: 3,
      poNumber: "PO-102",
      vendor: { vendorName: "Beta Ltd" },
      createdDate: "2026-10-22T12:00:00.000Z",
      status: "Cancelled",
      items: [{ subtotal: 2000 }],
    },
  ];

  it("excludes cancelled from value totals", () => {
    const start = "2026-10-20";
    const end = "2026-10-22";
    const { prevStart, prevEnd } = previousPeriodDates(start, end);
    const mode = resolveTrendMode(start, end);
    const filtered = filterOrdersByLondonCreatedRange(base, start, end);
    const trend = buildTrendPoints(filtered, start, end, mode);
    const agg = buildPurchaseOrderReportAggregation(base, start, end, prevStart, prevEnd, mode, trend);

    expect(agg.orderCount).toBe(3);
    expect(agg.totalValue).toBe(1500);
    expect(orderAmount(base[2])).toBe(2000);
    expect(agg.topVendors[0].name).toBe("Acme Supply");
    expect(agg.receivedCount).toBe(1);
  });
});
