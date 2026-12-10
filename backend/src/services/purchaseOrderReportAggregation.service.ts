import { addDays } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import type { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import {
  eachLondonDateInclusive,
  londonDateAnchor,
  londonDateKeyFromInstant,
  orderCreatedInLondonRange,
  periodDayCount,
  UK_TZ,
} from "./salesOrderReportDateRange";

/** Mirror of frontend/src/hooks/usePurchaseOrders.ts `bucketOf` — keep in sync manually. */
export const bucketOf = (status?: string | null, receivingStatus?: string | null): string => {
  const s = (status || "draft").trim().toLowerCase();
  if (s === "draft") return "draft";
  if (s === "cancelled") return "cancelled";
  if (s === "received" || s === "partially received") return "received";
  if ((receivingStatus || "").trim().toLowerCase() === "received") return "received";
  return "pending";
};

export type ReportPurchaseOrderRow = {
  id: number;
  poNumber?: string | null;
  status?: string | null;
  receivingStatus?: string | null;
  createdDate?: Date | string | null;
  createdAt?: Date | string | null;
  discount?: string | number | null;
  tax?: string | number | null;
  shippingCost?: number | string | null;
  vendor?: { vendorName?: string | null } | null;
  customer?: { customerName?: string | null } | null;
  items?: Pick<PurchaseOrderItem, "subtotal">[] | null;
};

export function poCreatedAt(o: ReportPurchaseOrderRow): Date | string | null {
  return o.createdDate || o.createdAt || null;
}

export function orderAmount(o: ReportPurchaseOrderRow): number {
  const itemsTotal =
    o.items?.reduce((sum, item) => sum + parseFloat(String(item.subtotal || 0)), 0) || 0;
  const discount = parseFloat(String(o.discount || 0));
  const tax = parseFloat(String(o.tax || 0));
  const shippingCost = parseFloat(String(o.shippingCost || 0));
  return itemsTotal - discount + tax + shippingCost;
}

export const formatPoNumber = (o: ReportPurchaseOrderRow): string =>
  (o.poNumber && String(o.poNumber).trim()) || `PO-${o.id}`;

export const vendorDisplayName = (o: ReportPurchaseOrderRow): string =>
  o.vendor?.vendorName || o.customer?.customerName || "—";

export const isCancelledBucket = (bucket: string): boolean => bucket === "cancelled";

export function statusDisplayLabel(status: string | null | undefined, receivingStatus?: string | null): string {
  const b = bucketOf(status, receivingStatus);
  if (b === "draft") return "Draft";
  if (b === "cancelled") return "Cancelled";
  if (b === "received") return "Received";
  if (b === "pending") {
    const s = (status || "").trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "Pending";
  }
  return "Pending";
}

export function formatReceivingLabel(
  status: string | null | undefined,
  receivingStatus: string | null | undefined
): string {
  const b = bucketOf(status, receivingStatus);
  if (b === "received") {
    if ((status || "").toLowerCase() === "partially received") return "Partial";
    return "Received";
  }
  if ((receivingStatus || "").trim()) {
    const s = String(receivingStatus).replace(/_/g, " ");
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  return "Not received";
}

export type TrendPoint = { label: string; value: number; count: number; dateKey: string };

export type PurchaseOrderReportAggregation = {
  orderCount: number;
  totalValue: number;
  avgOrderValue: number;
  receivedCount: number;
  draftCount: number;
  draftValue: number;
  topVendors: Array<{ name: string; orders: number; value: number; pct: number }>;
  topVendorCallout: string | null;
  trend: TrendPoint[];
  trendMode: "table" | "daily" | "weekly";
  listRows: Array<{
    poNumber: string;
    vendor: string;
    created: string;
    amount: number;
    status: string;
    receiving: string;
  }>;
  previous: {
    orderCount: number;
    totalValue: number;
    avgOrderValue: number;
    receivedCount: number;
    draftCount: number;
    draftValue: number;
  };
};

function valueExcludingCancelled(orders: ReportPurchaseOrderRow[]): number {
  return orders.reduce((sum, o) => {
    if (isCancelledBucket(bucketOf(o.status, o.receivingStatus))) return sum;
    return sum + orderAmount(o);
  }, 0);
}

function nonCancelledOrders(orders: ReportPurchaseOrderRow[]): ReportPurchaseOrderRow[] {
  return orders.filter((o) => !isCancelledBucket(bucketOf(o.status, o.receivingStatus)));
}

function aggregateCore(orders: ReportPurchaseOrderRow[]): Omit<
  PurchaseOrderReportAggregation,
  "trend" | "trendMode" | "listRows" | "previous"
> {
  const orderCount = orders.length;
  const totalValue = valueExcludingCancelled(orders);
  const active = nonCancelledOrders(orders);
  const nonCancelledCount = active.length;
  const avgOrderValue = nonCancelledCount > 0 ? totalValue / nonCancelledCount : 0;

  let receivedCount = 0;
  let draftCount = 0;
  let draftValue = 0;
  const vendorMap = new Map<string, { orders: number; value: number }>();

  for (const o of orders) {
    const b = bucketOf(o.status, o.receivingStatus);
    const amt = orderAmount(o);
    if (b === "received") receivedCount++;
    if (b === "draft") {
      draftCount++;
      draftValue += amt;
    }
    if (!isCancelledBucket(b)) {
      const name = vendorDisplayName(o);
      const cur = vendorMap.get(name) || { orders: 0, value: 0 };
      cur.orders += 1;
      cur.value += amt;
      vendorMap.set(name, cur);
    }
  }

  const topVendors = [...vendorMap.entries()]
    .map(([name, v]) => ({
      name,
      orders: v.orders,
      value: v.value,
      pct: totalValue > 0 ? Math.round((v.value / totalValue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const top = topVendors[0];
  const topVendorCallout = top
    ? `Highest vendor: ${top.name} - £${top.value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${top.orders} POs)`
    : null;

  return {
    orderCount,
    totalValue,
    avgOrderValue,
    receivedCount,
    draftCount,
    draftValue,
    topVendors,
    topVendorCallout,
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
  orders: ReportPurchaseOrderRow[],
  startDate: string,
  endDate: string,
  mode: "table" | "daily" | "weekly"
): TrendPoint[] {
  const valueByKey = new Map<string, number>();
  const countByKey = new Map<string, number>();

  for (const o of orders) {
    const created = poCreatedAt(o);
    if (!created) continue;
    const dayKey = londonDateKeyFromInstant(created);
    countByKey.set(dayKey, (countByKey.get(dayKey) || 0) + 1);
    if (isCancelledBucket(bucketOf(o.status, o.receivingStatus))) continue;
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
  all: ReportPurchaseOrderRow[],
  startDate: string,
  endDate: string
): ReportPurchaseOrderRow[] {
  return all.filter((o) => {
    const created = poCreatedAt(o);
    return created && orderCreatedInLondonRange(created, startDate, endDate);
  });
}

export function buildPurchaseOrderReportAggregation(
  allOrders: ReportPurchaseOrderRow[],
  startDate: string,
  endDate: string,
  prevStart: string,
  prevEnd: string,
  trendMode: "table" | "daily" | "weekly",
  trendPoints: TrendPoint[]
): PurchaseOrderReportAggregation {
  const orders = filterOrdersByLondonCreatedRange(allOrders, startDate, endDate);
  const prevOrders = filterOrdersByLondonCreatedRange(allOrders, prevStart, prevEnd);

  const core = aggregateCore(orders);
  const prevCore = aggregateCore(prevOrders);

  const listRows = [...orders]
    .sort((a, b) => new Date(poCreatedAt(b) || 0).getTime() - new Date(poCreatedAt(a) || 0).getTime())
    .map((o) => ({
      poNumber: formatPoNumber(o),
      vendor: vendorDisplayName(o),
      created: poCreatedAt(o) ? new Date(poCreatedAt(o)!).toLocaleDateString("en-GB") : "—",
      amount: orderAmount(o),
      status: statusDisplayLabel(o.status, o.receivingStatus),
      receiving: formatReceivingLabel(o.status, o.receivingStatus),
    }));

  return {
    ...core,
    trend: trendPoints,
    trendMode,
    listRows,
    previous: {
      orderCount: prevCore.orderCount,
      totalValue: prevCore.totalValue,
      avgOrderValue: prevCore.avgOrderValue,
      receivedCount: prevCore.receivedCount,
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
