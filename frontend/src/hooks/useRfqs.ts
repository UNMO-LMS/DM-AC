import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { rfqService } from "../api/rfqService";
import { normalizeRfqStatus, parseRfqJson } from "../types/rfq.types";
import type { Rfq } from "../types/rfq.types";

export interface RfqTrendPoint {
  name: string;
  created: number;
  sent: number;
  answered: number;
}

export interface FunnelStage {
  label: string;
  value: number;
  pct: number;
  color: string;
}

export interface RfqDashboardStats {
  kpis: {
    total: number;
    draft: number;
    sent: number;
    answered: number;
    closed: number;
  };
  performance: {
    responseRate: number;
    avgItems: number;
    avgVendors: number;
  };
  trend: RfqTrendPoint[];
  funnel: FunnelStage[];
  recentActivity: { action: string; details: string; time: string; rfqId?: number }[];
}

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

export function computeRfqStats(rfqs: Rfq[], notifications: any[] = []): RfqDashboardStats {
  const total = rfqs.length;
  const counts = { draft: 0, sent: 0, answered: 0, closed: 0 };
  let answeredCount = 0;
  let totalItems = 0;
  let totalVendors = 0;

  for (const r of rfqs) {
    const s = normalizeRfqStatus(r.status);
    if (s === "draft") counts.draft += 1;
    else if (s === "sent") counts.sent += 1;
    else if (s === "answered") {
      counts.answered += 1;
      answeredCount += 1;
    } else if (s === "closed") counts.closed += 1;

    totalItems += parseRfqJson(r.items).length;
    totalVendors += parseRfqJson(r.vendors).length;
  }

  const responseRate = total > 0 ? Math.round((answeredCount / total) * 100) : 0;
  const avgItems = total > 0 ? Math.round((totalItems / total) * 10) / 10 : 0;
  const avgVendors = total > 0 ? Math.round((totalVendors / total) * 10) / 10 : 0;

  const now = new Date();
  const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const trend: RfqTrendPoint[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = MONTH_NAMES[d.getMonth()];
    const inMonth = rfqs.filter((r) => {
      const date = new Date(r.createdAt || 0);
      return date.getFullYear() === d.getFullYear() && date.getMonth() === d.getMonth();
    });
    trend.push({
      name: label,
      created: inMonth.length,
      sent: inMonth.filter((r) => normalizeRfqStatus(r.status) === "sent").length,
      answered: inMonth.filter((r) => normalizeRfqStatus(r.status) === "answered").length,
    });
  }

  const funnelStages = [
    { label: "Draft", value: counts.draft, color: "#D97706" },
    { label: "Sent", value: counts.sent, color: "#2563EB" },
    { label: "Answered", value: counts.answered, color: "#059669" },
    { label: "Closed", value: counts.closed, color: "#6B7280" },
  ];
  const funnel: FunnelStage[] = funnelStages.map((stage) => ({
    ...stage,
    pct: total > 0 ? Math.round((stage.value / total) * 100) : 0,
  }));

  const notifActivities: any[] = (notifications || [])
    .filter((n: any) => {
      const msg = (n.message || "").toLowerCase();
      const type = (n.type || "").toLowerCase();
      return (type === "rfq" || msg.includes("rfq")) && (msg.includes("deleted") || n.meta?.action === "deleted");
    })
    .map((n: any) => {
      const parts = (n.message || "").split(": ");
      const details = n.meta?.identifier || (parts.length > 1 ? parts.slice(1).join(": ") : "RFQ");
      return {
        action: "RFQ Deleted",
        details,
        time: relativeTime(n.createdAt),
        rawTime: new Date(n.createdAt).getTime(),
      };
    });

  const activeActivities: any[] = [...rfqs]
    .map((r) => ({
      action: r.status || "Draft",
      details: r.rfqNumber || `RFQ#${r.id}`,
      time: relativeTime(r.updatedAt || r.createdAt),
      rfqId: r.id,
      rawTime: new Date(r.updatedAt || r.createdAt || 0).getTime(),
    }));

  const rawList = [...activeActivities, ...notifActivities].sort((a, b) => b.rawTime - a.rawTime);
  const seen = new Set<string>();
  const recentActivity = rawList
    .filter((item) => {
      const key = `${item.action.toLowerCase()}:${item.details.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 8)
    .map(({ rawTime, ...rest }) => rest);

  return {
    kpis: { total, ...counts },
    performance: { responseRate, avgItems, avgVendors },
    trend,
    funnel,
    recentActivity,
  };
}

export function useRfqs() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [stats, setStats] = useState<RfqDashboardStats | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, notifRes] = await Promise.all([
        rfqService.getAll(),
        api.get("/api/notifications").catch(() => ({ data: { notifications: [] } })),
      ]);
      setRfqs(list);
      const notifs = notifRes.data?.notifications || [];
      setStats(computeRfqStats(list, notifs));
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load RFQs");
      setRfqs([]);
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { loading, error, rfqs, stats, refetch };
}
