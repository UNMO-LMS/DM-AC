import { addDays } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { normalizeSalesOrderPaymentStatus } from "./salesOrderPaymentStatus.service";
import {
  eachLondonDateInclusive,
  londonDateAnchor,
  londonDateKeyFromInstant,
  orderCreatedInLondonRange,
  periodDayCount,
  UK_TZ,
} from "./salesOrderReportDateRange";

/** Mirror of frontend/src/hooks/useSalesOrders.ts `bucketOf` — keep in sync manually. */
export const bucketOf = (status?: string | null): string => {
  const raw = (status || "").trim().toLowerCase();
  const s = raw.replace(/[\s-]+/g, "_");
  if (["draft", ""].includes(s)) return "draft";
  if (["pending", "open"].includes(s)) return "pending";
  if (["in_progress", "active", "processing"].includes(s)) return "inProgress";
  if (["completed", "closed", "done", "shipped"].includes(s)) return "completed";
  if (["cancelled", "canceled", "on_hold"].includes(s)) return "cancelled";
  return "pending";
};

export type ReportSalesOrderRow = {
  id: number;
  sales_order_number?: string | null;
  customer_name?: string | null;
  customer?: { customerName?: string | null } | null;
  created_at?: Date | string | null;
  total_amount?: number | string | null;
  status?: string | null;
  payment_status?: string | null;
  shipped_status?: string | null;
};

export const orderAmount = (o: ReportSalesOrderRow): number => Number(o.total_amount) || 0;

export const formatSoNumber = (o: ReportSalesOrderRow): string =>
  (o.sales_order_number && String(o.sales_order_number).trim()) || `SO-${o.id}`;

export const customerDisplayName = (o: ReportSalesOrderRow): string =>
  o.customer?.customerName || o.customer_name || "—";

export const isCancelledBucket = (bucket: string): boolean => bucket === "cancelled";

export type PaymentReportBucket = "paid" | "invoiced" | "unpaid";

export function paymentReportBucket(status: string | null | undefined): PaymentReportBucket {
  const n = normalizeSalesOrderPaymentStatus(status);
  if (n === "paid" || n === "partially_paid") return "paid";
  if (n === "invoice_raised" || n === "partially_raised") return "invoiced";
  return "unpaid";
}

export type ShipReportBucket = "shipped" | "partial" | "not_shipped";

export function shipReportBucket(status: string | null | undefined): ShipReportBucket {
  const s = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  if (s === "shipped") return "shipped";
  if (s === "partial" || s.includes("partial")) return "partial";
  return "not_shipped";
}

export const STATUS_TABLE_ORDER: Array<{ key: string; label: string }> = [
  { key: "draft", label: "Draft" },
  { key: "pending", label: "Pending" },
  { key: "inProgress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

export function statusDisplayLabel(status: string | null | undefined): string {
  const b = bucketOf(status);
  const found = STATUS_TABLE_ORDER.find((s) => s.key === b);
  return found?.label ?? "Pending";
}

export function formatPaymentLabel(status: string | null | undefined): string {
  const n = normalizeSalesOrderPaymentStatus(status);
  return n.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatShippedLabel(status: string | null | undefined): string {
  const s = String(status || "not_shipped").replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export type TrendPoint = { label: string; value: number; count: number; dateKey: string };

export type SalesOrderReportAggregation = {
  orders: ReportSalesOrderRow[];
  orderCount: number;
  totalValue: number;
  nonCancelledCount: number;
  avgOrderValue: number;
  completedCount: number;
  draftCount: number;
  draftValue: number;
  statusRows: Array<{ label: string; count: number; value: number; pct: number }>;
  topCustomers: Array<{ name: string; orders: number; value: number; pct: number }>;
  topCustomerCallout: string | null;
  paymentRows: Array<{ label: string; count: number; value: number }>;
  shipRows: Array<{ label: string; count: number; value: number }>;
  trend: TrendPoint[];
  trendMode: "table" | "daily" | "weekly";
  listRows: Array<{
    soNumber: string;
    customer: string;
    created: string;
    amount: number;
    status: string;
    payment: string;
    shipped: string;
  }>;
  previous: {
    orderCount: number;
    totalValue: number;
    nonCancelledCount: number;
    avgOrderValue: number;
    completedCount: number;
    draftCount: number;
    draftValue: number;
  };
};

function valueExcludingCancelled(orders: ReportSalesOrderRow[]): number {
  return orders.reduce((sum, o) => {
    const b = bucketOf(o.status);
    if (isCancelledBucket(b)) return sum;
    return sum + orderAmount(o);
  }, 0);
}

function nonCancelledOrders(orders: ReportSalesOrderRow[]): ReportSalesOrderRow[] {
  return orders.filter((o) => !isCancelledBucket(bucketOf(o.status)));
}

function aggregateCore(
  orders: ReportSalesOrderRow[]
): Omit<SalesOrderReportAggregation, "orders" | "previous" | "trend" | "trendMode" | "listRows"> {
  const orderCount = orders.length;
  const totalValue = valueExcludingCancelled(orders);
  const active = nonCancelledOrders(orders);
  const nonCancelledCount = active.length;
  const avgOrderValue = nonCancelledCount > 0 ? totalValue / nonCancelledCount : 0;

  let completedCount = 0;
  let draftCount = 0;
  let draftValue = 0;
  const statusCounts: Record<string, number> = {};
  const statusValues: Record<string, number> = {};
  for (const { key } of STATUS_TABLE_ORDER) {
    statusCounts[key] = 0;
    statusValues[key] = 0;
  }

  const paymentAgg: Record<PaymentReportBucket, { count: number; value: number }> = {
    paid: { count: 0, value: 0 },
    invoiced: { count: 0, value: 0 },
    unpaid: { count: 0, value: 0 },
  };
  const shipAgg: Record<ShipReportBucket, { count: number; value: number }> = {
    shipped: { count: 0, value: 0 },
    partial: { count: 0, value: 0 },
    not_shipped: { count: 0, value: 0 },
  };

  const customerMap = new Map<string, { orders: number; value: number }>();

  for (const o of orders) {
    const b = bucketOf(o.status);
    statusCounts[b] = (statusCounts[b] ?? 0) + 1;
    const amt = orderAmount(o);
    if (!isCancelledBucket(b)) {
      statusValues[b] = (statusValues[b] ?? 0) + amt;
    }
    if (b === "completed") completedCount++;
    if (b === "draft") {
      draftCount++;
      draftValue += amt;
    }

    const payB = paymentReportBucket(o.payment_status);
    paymentAgg[payB].count++;
    if (!isCancelledBucket(b)) paymentAgg[payB].value += amt;

    const shipB = shipReportBucket(o.shipped_status);
    shipAgg[shipB].count++;
    if (!isCancelledBucket(b)) shipAgg[shipB].value += amt;

    if (!isCancelledBucket(b)) {
      const name = customerDisplayName(o);
      const cur = customerMap.get(name) || { orders: 0, value: 0 };
      cur.orders += 1;
      cur.value += amt;
      customerMap.set(name, cur);
    }
  }

  const statusRows = STATUS_TABLE_ORDER.map(({ key, label }) => ({
    label,
    count: statusCounts[key] ?? 0,
    value: statusValues[key] ?? 0,
    pct: orderCount > 0 ? Math.round(((statusCounts[key] ?? 0) / orderCount) * 1000) / 10 : 0,
  }));

  const topCustomers = [...customerMap.entries()]
    .map(([name, v]) => ({
      name,
      orders: v.orders,
      value: v.value,
      pct: totalValue > 0 ? Math.round((v.value / totalValue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const top = topCustomers[0];
  const topCustomerCallout = top
    ? `Highest customer: ${top.name} - £${top.value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${top.orders} orders)`
    : null;

  return {
    orderCount,
    totalValue,
    nonCancelledCount,
    avgOrderValue,
    completedCount,
    draftCount,
    draftValue,
    statusRows,
    topCustomers,
    topCustomerCallout,
    paymentRows: [
      { label: "Paid", ...paymentAgg.paid },
      { label: "Invoiced", ...paymentAgg.invoiced },
      { label: "Unpaid", ...paymentAgg.unpaid },
    ],
    shipRows: [
      { label: "Shipped", ...shipAgg.shipped },
      { label: "Partial", ...shipAgg.partial },
      { label: "Not shipped", ...shipAgg.not_shipped },
    ],
  };
}

export function resolveTrendMode(startDate: string, endDate: string): "table" | "daily" | "weekly" {
  const days = periodDayCount(startDate, endDate);
  if (days <= 3) return "table";
  if (days <= 31) return "daily";
  return "weekly";
}

function weekStartKeyLondon(dateKey: string): string {
  const anchor = londonDateAnchor(dateKey);
  const day = Number(formatInTimeZone(anchor, UK_TZ, "i"));
  const offset = day - 1;
  return formatInTimeZone(addDays(anchor, -offset), UK_TZ, "yyyy-MM-dd");
}

export function buildTrendPoints(
  orders: ReportSalesOrderRow[],
  startDate: string,
  endDate: string,
  mode: "table" | "daily" | "weekly"
): TrendPoint[] {
  const valueByKey = new Map<string, number>();
  const countByKey = new Map<string, number>();

  for (const o of orders) {
    if (!o.created_at) continue;
    const dayKey = londonDateKeyFromInstant(o.created_at);
    countByKey.set(dayKey, (countByKey.get(dayKey) || 0) + 1);
    if (isCancelledBucket(bucketOf(o.status))) continue;
    const aggKey = mode === "weekly" ? weekStartKeyLondon(dayKey) : dayKey;
    valueByKey.set(aggKey, (valueByKey.get(aggKey) || 0) + orderAmount(o));
  }

  if (mode === "weekly") {
    const weekKeys = new Set<string>();
    for (const d of eachLondonDateInclusive(startDate, endDate)) {
      weekKeys.add(weekStartKeyLondon(d));
    }
    const sorted = [...weekKeys].sort();
    return sorted.map((key) => ({
      dateKey: key,
      label: `W/C ${formatInTimeZone(londonDateAnchor(key), UK_TZ, "d MMM")}`,
      value: valueByKey.get(key) || 0,
      count: eachLondonDateInclusive(startDate, endDate)
        .filter((d) => weekStartKeyLondon(d) === key)
        .reduce((s, d) => s + (countByKey.get(d) || 0), 0),
    }));
  }

  return eachLondonDateInclusive(startDate, endDate).map((dateKey) => {
    const anchor = londonDateAnchor(dateKey);
    const label =
      mode === "table"
        ? formatInTimeZone(anchor, UK_TZ, "d MMM yyyy")
        : formatInTimeZone(anchor, UK_TZ, "EEE d");
    return {
      dateKey,
      label,
      value: valueByKey.get(dateKey) || 0,
      count: countByKey.get(dateKey) || 0,
    };
  });
}

export function filterOrdersByLondonCreatedRange(
  all: ReportSalesOrderRow[],
  startDate: string,
  endDate: string
): ReportSalesOrderRow[] {
  return all.filter((o) => o.created_at && orderCreatedInLondonRange(o.created_at, startDate, endDate));
}

export function buildSalesOrderReportAggregation(
  allOrders: ReportSalesOrderRow[],
  startDate: string,
  endDate: string,
  prevStart: string,
  prevEnd: string,
  trendMode: "table" | "daily" | "weekly",
  trendPoints: TrendPoint[]
): SalesOrderReportAggregation {
  const orders = filterOrdersByLondonCreatedRange(allOrders, startDate, endDate);
  const prevOrders = filterOrdersByLondonCreatedRange(allOrders, prevStart, prevEnd);

  const core = aggregateCore(orders);
  const prevCore = aggregateCore(prevOrders);

  const listRows = [...orders]
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .map((o) => ({
      soNumber: formatSoNumber(o),
      customer: customerDisplayName(o),
      created: o.created_at ? new Date(o.created_at).toLocaleDateString("en-GB") : "—",
      amount: orderAmount(o),
      status: statusDisplayLabel(o.status),
      payment: formatPaymentLabel(o.payment_status),
      shipped: formatShippedLabel(o.shipped_status),
    }));

  if (listRows.length !== orders.length) {
    throw new Error(`Report list row count (${listRows.length}) does not match orders (${orders.length})`);
  }

  return {
    orders,
    ...core,
    trend: trendPoints,
    trendMode,
    listRows,
    previous: {
      orderCount: prevCore.orderCount,
      totalValue: prevCore.totalValue,
      nonCancelledCount: prevCore.nonCancelledCount,
      avgOrderValue: prevCore.avgOrderValue,
      completedCount: prevCore.completedCount,
      draftCount: prevCore.draftCount,
      draftValue: prevCore.draftValue,
    },
  };
}

export function pctChangeLabel(current: number, previous: number, comparisonLabel: string): string {
  if (previous === 0) return "n/a";
  const pct = Math.round(((current - previous) / previous) * 100);
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct}% ${comparisonLabel}`;
}
