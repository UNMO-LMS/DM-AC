import type { DashboardReportLoader } from "./types";
import { buildCalendarAnalyticsReport } from "./calendarReport";
import { buildSchedulingAnalyticsReport } from "./schedulingReport";
import { buildCustomerAnalyticsReport } from "./customerReport";
import { buildVendorAnalyticsReport } from "./vendorReport";
import { buildRfqAnalyticsReport } from "./rfqReport";
import { buildClockInAnalyticsReport } from "./clockInReport";
import { buildContractAnalyticsReport } from "./contractReport";
import { buildInvoiceAnalyticsReport } from "./invoiceReport";
import { buildGoodsReceiptAnalyticsReport } from "./goodsReceiptReport";
/**
 * One entry per dashboard. Later pages reuse the same PDF sheet and only supply a loader.
 * Match react-router paths (basename /app is not included).
 */
const LOADERS: Array<{ match: (pathname: string) => boolean; load: DashboardReportLoader }> = [
  {
    match: (pathname) => {
      const p = pathname.replace(/\/+$/, "") || "/";
      return (
        p === "/goods-received" ||
        p === "/goods-receipt" ||
        p === "/goods-receipts" ||
        p.startsWith("/goods-received") ||
        p.startsWith("/goods-receipt")
      );
    },
    load: buildGoodsReceiptAnalyticsReport,
  },
  {
    match: (pathname) => {
      const p = pathname.replace(/\/+$/, "") || "/";
      return p === "/invoices" || p === "/invoices/list" || p.startsWith("/invoices");
    },
    load: buildInvoiceAnalyticsReport,
  },
  {
    match: (pathname) => {
      const p = pathname.replace(/\/+$/, "") || "/";
      return p === "/contracts" || p === "/contracts/add" || p.startsWith("/contracts");
    },
    load: buildContractAnalyticsReport,
  },
  {
    match: (pathname) => {
      const p = pathname.replace(/\/+$/, "") || "/";
      return p === "/clock-in" || p === "/clock-in/list" || p.startsWith("/clock-in") || p === "/employees/attendance";
    },
    load: buildClockInAnalyticsReport,
  },
  {
    match: (pathname) => {
      const p = pathname.replace(/\/+$/, "") || "/";
      return p === "/rfqs" || p === "/rfqs/list" || p.startsWith("/rfqs");
    },
    load: buildRfqAnalyticsReport,
  },
  {
    match: (pathname) => {
      const p = pathname.replace(/\/+$/, "") || "/";
      return p === "/vendors" || p === "/vendors/list";
    },
    load: buildVendorAnalyticsReport,
  },
  {
    match: (pathname) => {
      const p = pathname.replace(/\/+$/, "") || "/";
      return p === "/customers" || p === "/customers/list";
    },
    load: buildCustomerAnalyticsReport,
  },
  {
    match: (pathname) => {
      const p = pathname.replace(/\/+$/, "") || "/";
      return p === "/scheduling" || p.startsWith("/scheduling");
    },
    load: buildSchedulingAnalyticsReport,
  },
  {
    match: (pathname) => {
      const p = pathname.replace(/\/+$/, "") || "/";
      return p === "/calendar" || p.startsWith("/calendar");
    },
    load: buildCalendarAnalyticsReport,
  },
];

/** Dashboard landing routes that will each get this report. Add a loader above when the figures are ready. */
export const DASHBOARD_LANDING_PATHS = [
  "/dashboard",
  "/customers",
  "/vendors",
  "/quotations",
  "/sales-orders",
  "/rfqs",
  "/invoices",
  "/purchase-orders",
  "/scheduling",
  "/quality-control",
  "/employees",
  "/clock-in",
  "/jobs",
  "/contracts",
  "/goods-received",
];

export function normalizeDashboardPath(pathname: string): string {
  let p = pathname.trim().replace(/\/+$/, "") || "/";
  if (p.startsWith("/app/")) {
    p = p.slice(4);
  } else if (p === "/app") {
    p = "/dashboard";
  }
  return p;
}

export function findDashboardReportLoader(pathname: string): DashboardReportLoader | null {
  const normalized = normalizeDashboardPath(pathname);
  return LOADERS.find((entry) => entry.match(normalized) || entry.match(pathname))?.load ?? null;
}

export function isDashboardLanding(pathname: string) {
  const normalized = normalizeDashboardPath(pathname);
  return DASHBOARD_LANDING_PATHS.includes(normalized);
}
