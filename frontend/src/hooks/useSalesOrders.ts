import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { salesOrderService } from "../api/salesOrderService";
import type { SalesOrder } from "../types/salesOrder.types";

export interface SalesOrderTrendPoint {
  name: string;
  created: number;
  inProgress: number;
  completed: number;
}

export interface FunnelStage {
  label: string;
  value: number;
  pct: number;
  color: string;
}

export interface SalesOrderRecentActivity {
  action: string;
  details: string;
  time: string;
  salesOrderId?: number;
}

export interface SalesOrderDashboardStats {
  kpis: {
    total: number;
    draft: number;
    pending: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    totalValue: number;
    draftValue: number;
    pendingValue: number;
    inProgressValue: number;
    completedValue: number;
  };
  performance: {
    fulfillmentRate: number;
    avgOrderValue: number;
    paidRate: number;
    shippedRate: number;
  };
  trend: SalesOrderTrendPoint[];
  funnel: FunnelStage[];
  recentActivity: SalesOrderRecentActivity[];
}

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

const amountOf = (o: SalesOrder): number => Number(o.total_amount) || 0;
const createdAt = (o: SalesOrder): number => new Date(o.created_at || 0).getTime();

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

export function computeSalesOrderStats(orders: SalesOrder[], notifications: any[] = []): SalesOrderDashboardStats {
  const total = orders.length;
  const counts: Record<string, number> = {
    draft: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  };
  const values: Record<string, number> = { ...counts };

  let paid = 0;
  let shipped = 0;

  for (const o of orders) {
    const b = bucketOf(o.status);
    counts[b] = (counts[b] ?? 0) + 1;
    values[b] = (values[b] ?? 0) + amountOf(o);
    if ((o.payment_status || "").toLowerCase() === "paid") paid++;
    if ((o.shipped_status || "").toLowerCase() === "shipped") shipped++;
  }

  const totalValue = orders.reduce((s, o) => s + amountOf(o), 0);
  const fulfilled = counts.completed;

  const now = new Date();
  const trend: SalesOrderTrendPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleDateString("en-US", { month: "short" });
    const inMonth = orders.filter((o) => {
      const t = new Date(o.created_at || 0);
      return t.getFullYear() === d.getFullYear() && t.getMonth() === d.getMonth();
    });
    trend.push({
      name: label,
      created: inMonth.length,
      inProgress: inMonth.filter((o) => bucketOf(o.status) === "inProgress").length,
      completed: inMonth.filter((o) => bucketOf(o.status) === "completed").length,
    });
  }

  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const activeTotal = counts.draft + counts.pending + counts.inProgress + counts.completed;
  const pendingTotal = counts.pending + counts.inProgress + counts.completed;
  const inProgressTotal = counts.inProgress + counts.completed;

  const funnel: FunnelStage[] = [
    { label: "Draft", value: activeTotal, pct: pct(activeTotal), color: "#64748b" },
    { label: "Pending", value: pendingTotal, pct: pct(pendingTotal), color: "#f59e0b" },
    { label: "In Progress", value: inProgressTotal, pct: pct(inProgressTotal), color: "#3b82f6" },
    { label: "Completed", value: counts.completed, pct: pct(counts.completed), color: "#10b981" },
    { label: "Cancelled", value: counts.cancelled, pct: pct(counts.cancelled), color: "#ef4444" },
  ];

  const notifActivities: (SalesOrderRecentActivity & { rawTime: number })[] = (notifications || [])
    .filter((n: any) => {
      const msg = (n.message || "").toLowerCase();
      const type = (n.type || "").toLowerCase();
      const action = String(n.meta?.action || "").toLowerCase();
      if (!(type === "sales_order" || msg.includes("sales order"))) return false;
      return (
        action === "deleted" ||
        action === "completed" ||
        action === "cancelled" ||
        action === "canceled" ||
        action === "created" ||
        msg.includes("deleted") ||
        msg.includes("completed") ||
        msg.includes("cancelled") ||
        msg.includes("canceled") ||
        msg.includes("created")
      );
    })
    .map((n: any) => {
      const parts = (n.message || "").split(": ");
      const details = n.meta?.identifier || (parts.length > 1 ? parts.slice(1).join(": ") : "Sales Order");
      const action = String(n.meta?.action || "").toLowerCase();
      const msg = (n.message || "").toLowerCase();
      let label = "Sales Order Updated";
      if (action === "deleted" || msg.includes("deleted")) label = "Sales Order Deleted";
      else if (action === "cancelled" || action === "canceled" || msg.includes("cancelled") || msg.includes("canceled")) label = "Sales Order Cancelled";
      else if (action === "completed" || msg.includes("completed")) label = "Sales Order Completed";
      // Extract salesOrderId
      const explicitId = n.meta?.salesOrderId || n.meta?.id || n.entityId;
      let matchedId = explicitId ? Number(explicitId) : undefined;
      if (!matchedId) {
        const orderMatch = orders.find(
          (o) =>
            o.sales_order_number === details ||
            details.includes(o.sales_order_number || "") ||
            n.message?.includes(o.sales_order_number || "") ||
            n.message?.includes(`SO-${o.id}`) ||
            details === `SO-${o.id}`
        );
        if (orderMatch) matchedId = orderMatch.id;
      }
      if (!matchedId) {
        const numMatch = (n.message + " " + details).match(/SO-(\d+)/i);
        if (numMatch) matchedId = Number(numMatch[1]);
      }

      return {
        action: label,
        details,
        time: relativeTime(n.createdAt),
        salesOrderId: matchedId,
        rawTime: new Date(n.createdAt).getTime(),
      };
    });

  const activeActivities: (SalesOrderRecentActivity & { rawTime: number })[] = [...orders]
    .map((o) => {
      const created = o.created_at ? new Date(o.created_at).getTime() : 0;
      const updated = o.updated_at ? new Date(o.updated_at).getTime() : created;
      const statusKey = String(o.status || "").toLowerCase().replace(/[\s_]+/g, "");
      const isCancelled = statusKey === "cancelled" || statusKey === "canceled";
      const isCompleted =
        statusKey === "completed" || statusKey === "deliver" || statusKey === "delivered";
      const isFreshCreate = created > 0 && Math.abs(updated - created) < 60_000 && !isCompleted && !isCancelled;

      let action = "Sales Order Updated";
      if (isCancelled) action = "Sales Order Cancelled";
      else if (isCompleted) action = "Sales Order Completed";
      else if (isFreshCreate) action = "Sales Order Created";

      return {
        action,
        details: o.sales_order_number || `SO-${o.id}`,
        time: relativeTime(o.updated_at || o.created_at),
        salesOrderId: o.id,
        rawTime: Math.max(updated, created) || createdAt(o),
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

  return {
    kpis: {
      total,
      draft: counts.draft,
      pending: counts.pending,
      inProgress: counts.inProgress,
      completed: counts.completed,
      cancelled: counts.cancelled,
      totalValue,
      draftValue: values.draft,
      pendingValue: values.pending,
      inProgressValue: values.inProgress,
      completedValue: values.completed,
    },
    performance: {
      fulfillmentRate: total > 0 ? Math.round((fulfilled / total) * 100) : 0,
      avgOrderValue: total > 0 ? Math.round(totalValue / total) : 0,
      paidRate: total > 0 ? Math.round((paid / total) * 100) : 0,
      shippedRate: total > 0 ? Math.round((shipped / total) * 100) : 0,
    },
    trend,
    funnel,
    recentActivity,
  };
}

interface UseSalesOrdersResult {
  loading: boolean;
  error: string | null;
  orders: SalesOrder[];
  stats: SalesOrderDashboardStats | null;
  user: any;
  refetch: () => void;
}

export function useSalesOrders(): UseSalesOrdersResult {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [stats, setStats] = useState<SalesOrderDashboardStats | null>(null);
  const [user, setUser] = useState<any>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setError(null);
        const [list, userRes, notifRes] = await Promise.all([
          salesOrderService.getAll(),
          api.get("/api/dashboard-data").catch(() => ({ data: {} })),
          api.get("/api/notifications").catch(() => ({ data: { notifications: [] } })),
        ]);
        if (cancelled) return;
        setOrders(list);
        const notifs = notifRes.data?.notifications || [];
        setStats(computeSalesOrderStats(list, notifs));
        if (userRes.data?.user) setUser(userRes.data.user);
      } catch (err: any) {
        if (cancelled) return;
        setError(
          err?.response?.status === 401
            ? "Session expired. Please log in again from the main dashboard."
            : err?.response?.data?.message || err?.message || "Failed to load sales orders"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return { loading, error, orders, stats, user, refetch };
}
