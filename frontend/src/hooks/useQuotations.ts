import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { quotationService } from "../api/quotationService";
import type { Quotation } from "../types/quotation.types";

export interface QuotationTrendPoint {
  name: string;
  created: number;
  approved: number;
  won: number;
}

export interface FunnelStage {
  label: string;
  value: number;
  pct: number;
  color: string;
}

export interface QuotationRecentActivity {
  action: string;
  details: string;
  time: string;
  quotationId?: number;
}

export interface QuotationExpiring {
  id: number;
  number: string;
  customer: string;
  amount: string;
  daysLeft: number;
}

export interface QuotationDashboardStats {
  kpis: {
    total: number;
    draft: number;
    submitted: number;
    pending: number;
    lost: number;
    approved: number;
    won: number;
    totalValue: number;
    draftValue: number;
    submittedValue: number;
    lostValue: number;
    pendingValue: number;
  };
  kpiChanges: {
    total: string;
    draft: string;
    submitted: string;
    pending: string;
    lost: string;
  };
  sparklines: {
    total: { value: number }[];
    draft: { value: number }[];
    submitted: { value: number }[];
    pending: { value: number }[];
    lost: { value: number }[];
  };
  performance: {
    approvalRate: number;
    conversionRate: number;
    avgQuoteValue: number;
    avgCloseDays: number;
  };
  trend: QuotationTrendPoint[];
  funnel: FunnelStage[];
  recentActivity: QuotationRecentActivity[];
  expiringSoon: QuotationExpiring[];
}

/** Status bucketing (mirrors the quotation filter equivalents). */
export const bucketOfQuotationStatus = (status?: string | null): string => {
  const s = (status || "").trim().toLowerCase().replace(/_/g, " ");
  if (["draft", "saved", ""].includes(s)) return "draft";
  if (["sent", "submitted", "issued"].includes(s)) return "submitted";
  if (["approved", "accepted"].includes(s)) return "approved";
  if (["won"].includes(s)) return "won";
  if (["completed", "closed"].includes(s)) return "completed";
  if (["lost", "declined", "rejected"].includes(s)) return "lost";
  if (["ready"].includes(s)) return "ready";
  if (["partially won"].includes(s)) return "partially_won";
  return "pending"; // pending, under review, review, in progress, open, active...
};

const bucketOf = bucketOfQuotationStatus;

const amountOf = (q: Quotation): number => Number(q.total_amount) || 0;


const relativeTime = (iso?: string | null): string => {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
};

export function computeQuotationStats(quotations: Quotation[], notifications: any[] = []): QuotationDashboardStats {
  const total = quotations.length;
  const counts: Record<string, number> = {
    draft: 0,
    submitted: 0,
    approved: 0,
    won: 0,
    completed: 0,
    lost: 0,
    pending: 0,
    ready: 0,
    partially_won: 0,
  };
  const values: Record<string, number> = { ...counts };

  for (const q of quotations) {
    const b = bucketOf(q.status);
    counts[b] = (counts[b] ?? 0) + 1;
    values[b] = (values[b] ?? 0) + amountOf(q);
  }

  const totalValue = quotations.reduce((s, q) => s + amountOf(q), 0);
  const approvedTotal = counts.approved + counts.won + counts.completed;
  const wonTotal = counts.won + counts.completed;

  const now = new Date();

  // Helper: count per-bucket in a given calendar month offset from now.
  const countInMonth = (monthOffset: number, bucket?: string) => {
    const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const nextD = new Date(now.getFullYear(), now.getMonth() + monthOffset + 1, 1);
    return quotations.filter((q) => {
      const t = new Date(q.createdAt || q.quoted_date || 0).getTime();
      if (t < d.getTime() || t >= nextD.getTime()) return false;
      if (bucket) return bucketOf(q.status) === bucket;
      return true;
    }).length;
  };

  // Real MoM % change
  const momChange = (current: number, prev: number): string => {
    if (prev === 0) return current > 0 ? "+100%" : "0%";
    const pct = Math.round(((current - prev) / prev) * 100);
    return pct >= 0 ? `+${pct}%` : `${pct}%`;
  };

  const thisMonth = 0;
  const lastMonth = -1;

  const kpiChanges = {
    total: momChange(countInMonth(thisMonth), countInMonth(lastMonth)),
    draft: momChange(countInMonth(thisMonth, "draft"), countInMonth(lastMonth, "draft")),
    submitted: momChange(countInMonth(thisMonth, "submitted"), countInMonth(lastMonth, "submitted")),
    pending: momChange(countInMonth(thisMonth, "pending"), countInMonth(lastMonth, "pending")),
    lost: momChange(countInMonth(thisMonth, "lost"), countInMonth(lastMonth, "lost")),
  };

  // Real 6-month sparklines
  const buildSparkline = (bucket?: string) =>
    Array.from({ length: 6 }, (_, i) => ({ value: countInMonth(i - 5, bucket) }));

  const sparklines = {
    total: buildSparkline(),
    draft: buildSparkline("draft"),
    submitted: buildSparkline("submitted"),
    pending: buildSparkline("pending"),
    lost: buildSparkline("lost"),
  };

  // 12-month trend.
  const trend: QuotationTrendPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleDateString("en-US", { month: "short" });
    const inMonth = quotations.filter((q) => {
      const t = new Date(q.createdAt || q.quoted_date || 0);
      return t.getFullYear() === d.getFullYear() && t.getMonth() === d.getMonth();
    });
    trend.push({
      name: label,
      created: inMonth.length,
      approved: inMonth.filter((q) => ["approved", "won", "completed"].includes(bucketOf(q.status))).length,
      won: inMonth.filter((q) => ["won", "completed"].includes(bucketOf(q.status))).length,
    });
  }

  // Conversion funnel.
  const createdN = total;
  const sentN = quotations.filter((q) => {
    const b = bucketOf(q.status);
    return ["submitted", "approved", "won", "completed", "lost"].includes(b) || (q as any).is_sent;
  }).length;
  const pct = (n: number) => (createdN > 0 ? Math.round((n / createdN) * 100) : 0);
  const funnel: FunnelStage[] = [
    { label: "Quotation created", value: createdN, pct: 100, color: "#A00000" },
    { label: "Sent", value: sentN, pct: pct(sentN), color: "#D97706" },
    { label: "Approved", value: approvedTotal, pct: pct(approvedTotal), color: "#1D2398" },
    { label: "Won", value: wonTotal, pct: pct(wonTotal), color: "#059669" },
  ];

  const notifActivities: (QuotationRecentActivity & { rawTime: number })[] = (notifications || [])
    .filter((n: any) => {
      const msg = (n.message || "").toLowerCase();
      const type = (n.type || "").toLowerCase();
      return (type === "quotation" || msg.includes("quotation")) && (msg.includes("deleted") || n.meta?.action === "deleted");
    })
    .map((n: any) => {
      const parts = (n.message || "").split(": ");
      const details = n.meta?.identifier || (parts.length > 1 ? parts.slice(1).join(": ") : "Quotation");
      return {
        action: "Quotation Deleted",
        details: details,
        time: relativeTime(n.createdAt),
        rawTime: new Date(n.createdAt).getTime(),
      };
    });

  const activeActivities: (QuotationRecentActivity & { rawTime: number })[] = [...quotations]
    .map((q) => {
      const createdMs = new Date(q.createdAt || q.quoted_date || 0).getTime();
      const updatedMs = new Date(q.updatedAt || 0).getTime();
      const isNew = !q.updatedAt || q.updatedAt === q.createdAt || Math.abs(updatedMs - createdMs) < 60_000;
      return {
        action: isNew ? "Quotation created" : "Quotation updated",
        details: q.quotation_number,
        time: relativeTime(q.updatedAt || q.createdAt),
        quotationId: q.id,
        rawTime: new Date(q.updatedAt || q.createdAt || 0).getTime(),
      };
    });

  const rawList = [...activeActivities, ...notifActivities].sort((a, b) => b.rawTime - a.rawTime);
  const seen = new Set<string>();
  const recentActivity = rawList
    .filter((item) => {
      const key = `${item.action.toLowerCase()}:${item.details.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 5)
    .map(({ rawTime, ...rest }) => rest);

  // Real avgCloseDays: average days from quoted_date to updatedAt for won/approved quotations.
  const closedQuotations = quotations.filter((q) =>
    ["won", "approved", "completed"].includes(bucketOf(q.status)) &&
    (q.quoted_date || q.createdAt) &&
    q.updatedAt
  );
  const avgCloseDays =
    closedQuotations.length > 0
      ? Math.round(
          closedQuotations.reduce((sum, q) => {
            const start = new Date(q.quoted_date || q.createdAt || 0).getTime();
            const end = new Date(q.updatedAt || 0).getTime();
            return sum + Math.max(0, (end - start) / 86_400_000);
          }, 0) / closedQuotations.length
        )
      : 0;

  // Expiring soon — ALL within 30 days, no artificial cap.
  const expiringSoon: QuotationExpiring[] = quotations
    .filter((q) => q.expiration_date)
    .map((q) => {
      const days = Math.ceil((new Date(q.expiration_date as string).getTime() - Date.now()) / 86_400_000);
      return {
        id: q.id,
        number: q.quotation_number,
        customer: q.customer?.customerName || q.customer_name || "—",
        amount: `£${amountOf(q).toLocaleString("en-GB")}`,
        daysLeft: days,
      };
    })
    .filter((e) => e.daysLeft >= 0 && e.daysLeft <= 30)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  return {
    kpis: {
      total,
      draft: counts.draft,
      submitted: counts.submitted,
      pending: counts.pending,
      lost: counts.lost,
      approved: approvedTotal,
      won: wonTotal,
      totalValue,
      draftValue: values.draft,
      submittedValue: values.submitted,
      lostValue: values.lost,
      pendingValue: values.pending,
    },
    kpiChanges,
    sparklines,
    performance: {
      approvalRate: total > 0 ? Math.round((approvedTotal / total) * 100) : 0,
      conversionRate: total > 0 ? Math.round((wonTotal / total) * 100) : 0,
      avgQuoteValue: total > 0 ? Math.round(totalValue / total) : 0,
      avgCloseDays,
    },
    trend,
    funnel,
    recentActivity,
    expiringSoon,
  };
}

interface UseQuotationsResult {
  loading: boolean;
  error: string | null;
  quotations: Quotation[];
  stats: QuotationDashboardStats | null;
  user: any;
  refetch: () => void;
}

export function useQuotations(): UseQuotationsResult {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [stats, setStats] = useState<QuotationDashboardStats | null>(null);
  const [user, setUser] = useState<any>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setError(null);
        const [list, userRes, notifRes] = await Promise.all([
          quotationService.getAll(),
          api.get("/api/dashboard-data").catch(() => ({ data: {} })),
          api.get("/api/notifications").catch(() => ({ data: { notifications: [] } })),
        ]);
        if (cancelled) return;
        setQuotations(list);
        const notifs = notifRes.data?.notifications || [];
        setStats(computeQuotationStats(list, notifs));
        if (userRes.data?.user) setUser(userRes.data.user);
      } catch (err: any) {
        if (cancelled) return;
        setError(
          err?.response?.status === 401
            ? "Session expired. Please log in again from the main dashboard."
            : err?.response?.data?.message || err?.message || "Failed to load quotations"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return { loading, error, quotations, stats, user, refetch };
}
