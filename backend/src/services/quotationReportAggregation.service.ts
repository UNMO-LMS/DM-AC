import { addDays } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import {
  eachLondonDateInclusive,
  londonDateAnchor,
  londonDateKeyFromInstant,
  orderCreatedInLondonRange,
  periodDayCount,
  UK_TZ,
} from "./salesOrderReportDateRange";

/** Mirror frontend bucketOfQuotationStatus — keep in sync manually. */
export function bucketOfQuotationStatus(status?: string | null): string {
  const s = (status || "").trim().toLowerCase().replace(/_/g, " ");
  if (["draft", "saved", ""].includes(s)) return "draft";
  if (["sent", "submitted", "issued"].includes(s)) return "submitted";
  if (["approved", "accepted"].includes(s)) return "approved";
  if (["won"].includes(s)) return "won";
  if (["completed", "closed"].includes(s)) return "completed";
  if (["lost", "declined", "rejected"].includes(s)) return "lost";
  if (["ready"].includes(s)) return "ready";
  if (["partially won"].includes(s)) return "partially_won";
  return "pending";
}

export type ReportQuotationRow = {
  id: number;
  quotation_number?: string | null;
  status?: string | null;
  createdAt?: Date | string | null;
  quoted_date?: string | null;
  total_amount?: number | string | null;
  customer_name?: string | null;
  customer?: { customerName?: string | null } | null;
};

export function quotationCreatedInstant(row: ReportQuotationRow): Date | string | null {
  return row.createdAt || row.quoted_date || null;
}

export function quotationAmount(o: ReportQuotationRow): number {
  return Number(o.total_amount) || 0;
}

export function formatQuotationLabel(o: ReportQuotationRow): string {
  const raw = String(o.quotation_number || "").trim();
  if (raw) return raw.startsWith("#") ? raw : raw;
  return `QT-${o.id}`;
}

export function customerDisplayName(o: ReportQuotationRow): string {
  return o.customer?.customerName || o.customer_name?.trim() || "—";
}

export function statusDisplayLabel(status?: string | null): string {
  const b = bucketOfQuotationStatus(status);
  const labels: Record<string, string> = {
    draft: "Draft",
    submitted: "Submitted",
    approved: "Approved",
    won: "Won",
    completed: "Completed",
    lost: "Lost",
    pending: "Pending",
    ready: "Ready",
    partially_won: "Partially won",
  };
  return labels[b] || "Pending";
}

export type TrendPoint = { label: string; value: number; count: number; dateKey: string };

export type QuotationReportAggregation = {
  quotationCount: number;
  totalValue: number;
  avgQuoteValue: number;
  submittedCount: number;
  pendingCount: number;
  pendingValue: number;
  wonCount: number;
  lostCount: number;
  topCustomers: Array<{ name: string; quotes: number; value: number; pct: number }>;
  topCustomerCallout: string | null;
  trend: TrendPoint[];
  trendMode: "table" | "daily" | "weekly";
  listRows: Array<{
    quoteLabel: string;
    customer: string;
    created: string;
    amount: number;
    status: string;
  }>;
  previous: {
    quotationCount: number;
    totalValue: number;
    avgQuoteValue: number;
    submittedCount: number;
    pendingCount: number;
    pendingValue: number;
  };
};

function isLost(row: ReportQuotationRow): boolean {
  return bucketOfQuotationStatus(row.status) === "lost";
}

function valueExcludingLost(quotes: ReportQuotationRow[]): number {
  return quotes.reduce((sum, q) => (isLost(q) ? sum : sum + quotationAmount(q)), 0);
}

function aggregateCore(quotes: ReportQuotationRow[]): Omit<
  QuotationReportAggregation,
  "trend" | "trendMode" | "listRows" | "previous"
> {
  const quotationCount = quotes.length;
  const totalValue = valueExcludingLost(quotes);
  const active = quotes.filter((q) => !isLost(q));
  const avgQuoteValue = active.length > 0 ? totalValue / active.length : 0;

  const submitted = quotes.filter((q) => bucketOfQuotationStatus(q.status) === "submitted");
  const pending = quotes.filter((q) => bucketOfQuotationStatus(q.status) === "pending");
  const won = quotes.filter((q) => ["won", "completed"].includes(bucketOfQuotationStatus(q.status)));
  const lost = quotes.filter((q) => isLost(q));

  const customerMap = new Map<string, { quotes: number; value: number }>();
  for (const q of quotes) {
    if (isLost(q)) continue;
    const name = customerDisplayName(q);
    const cur = customerMap.get(name) || { quotes: 0, value: 0 };
    cur.quotes += 1;
    cur.value += quotationAmount(q);
    customerMap.set(name, cur);
  }

  const topCustomers = [...customerMap.entries()]
    .map(([name, v]) => ({
      name,
      quotes: v.quotes,
      value: v.value,
      pct: totalValue > 0 ? Math.round((v.value / totalValue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const top = topCustomers[0];
  const topCustomerCallout = top
    ? `Highest customer: ${top.name} - £${top.value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${top.quotes} quotes)`
    : null;

  return {
    quotationCount,
    totalValue,
    avgQuoteValue,
    submittedCount: submitted.length,
    pendingCount: pending.length,
    pendingValue: pending.reduce((s, q) => s + quotationAmount(q), 0),
    wonCount: won.length,
    lostCount: lost.length,
    topCustomers,
    topCustomerCallout,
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
  quotes: ReportQuotationRow[],
  startDate: string,
  endDate: string,
  mode: "table" | "daily" | "weekly"
): TrendPoint[] {
  const valueByKey = new Map<string, number>();
  const countByKey = new Map<string, number>();

  for (const q of quotes) {
    const instant = quotationCreatedInstant(q);
    if (!instant) continue;
    const dayKey = londonDateKeyFromInstant(instant);
    countByKey.set(dayKey, (countByKey.get(dayKey) || 0) + 1);
    if (isLost(q)) continue;
    const aggKey = mode === "weekly" ? weekStartKeyLondon(dayKey) : dayKey;
    valueByKey.set(aggKey, (valueByKey.get(aggKey) || 0) + quotationAmount(q));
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

export function filterQuotationsByLondonCreatedRange(
  all: ReportQuotationRow[],
  startDate: string,
  endDate: string
): ReportQuotationRow[] {
  return all.filter((q) => {
    const instant = quotationCreatedInstant(q);
    return instant && orderCreatedInLondonRange(instant, startDate, endDate);
  });
}

export function buildQuotationReportAggregation(
  allQuotes: ReportQuotationRow[],
  startDate: string,
  endDate: string,
  prevStart: string,
  prevEnd: string,
  trendMode: "table" | "daily" | "weekly",
  trendPoints: TrendPoint[]
): QuotationReportAggregation {
  const quotes = filterQuotationsByLondonCreatedRange(allQuotes, startDate, endDate);
  const prevQuotes = filterQuotationsByLondonCreatedRange(allQuotes, prevStart, prevEnd);

  const core = aggregateCore(quotes);
  const prevCore = aggregateCore(prevQuotes);

  const listRows = [...quotes]
    .sort(
      (a, b) =>
        new Date(quotationCreatedInstant(b) || 0).getTime() -
        new Date(quotationCreatedInstant(a) || 0).getTime()
    )
    .map((q) => ({
      quoteLabel: formatQuotationLabel(q),
      customer: customerDisplayName(q),
      created: quotationCreatedInstant(q)
        ? new Date(quotationCreatedInstant(q)!).toLocaleDateString("en-GB")
        : "—",
      amount: quotationAmount(q),
      status: statusDisplayLabel(q.status),
    }));

  return {
    ...core,
    trend: trendPoints,
    trendMode,
    listRows,
    previous: {
      quotationCount: prevCore.quotationCount,
      totalValue: prevCore.totalValue,
      avgQuoteValue: prevCore.avgQuoteValue,
      submittedCount: prevCore.submittedCount,
      pendingCount: prevCore.pendingCount,
      pendingValue: prevCore.pendingValue,
    },
  };
}

export function pctChangeLabel(current: number, previous: number, comparisonLabel: string): string {
  if (previous === 0) return "n/a";
  const pct = Math.round(((current - previous) / previous) * 100);
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct}% ${comparisonLabel}`;
}
