import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { purchaseOrderService } from "../api/purchaseOrderService";
import type { PurchaseOrder } from "../types/purchaseOrder.types";

export interface PurchaseOrderTrendPoint {
  name: string;
  created: number;
  ordered: number;
  received: number;
}

export interface FunnelStage {
  label: string;
  value: number;
  pct: number;
  color: string;
}

export interface PurchaseOrderDashboardStats {
  kpis: {
    total: number;
    draft: number;
    pending: number;
    received: number;
    cancelled: number;
    totalValue: number;
    draftValue: number;
    pendingValue: number;
    receivedValue: number;
  };
  performance: {
    fulfillmentRate: number;
    avgPoValue: number;
    grnCoverage: number;
  };
  trend: PurchaseOrderTrendPoint[];
  funnel: FunnelStage[];
  recentActivity: { action: string; details: string; time: string; purchaseOrderId?: number }[];
}

const bucketOf = (status?: string | null) => (status || "draft").toLowerCase();
const amountOf = (o: PurchaseOrder) => Number(o.total ?? o.itemsTotal) || 0;

const relativeTime = (iso?: string | null): string => {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

export function computePurchaseOrderStats(orders: PurchaseOrder[], notifications: any[] = []): PurchaseOrderDashboardStats {
  const total = orders.length;
  const counts = { draft: 0, pending: 0, received: 0, cancelled: 0 };
  const values = { draft: 0, pending: 0, received: 0, cancelled: 0 };

  for (const o of orders) {
    const s = bucketOf(o.status);
    if (s === "draft") { counts.draft++; values.draft += amountOf(o); }
    else if (["received", "partially received"].includes(s) || o.receivingStatus?.toLowerCase() === "received") {
      counts.received++; values.received += amountOf(o);
    } else if (s === "cancelled") { counts.cancelled++; }
    else { counts.pending++; values.pending += amountOf(o); }
  }

  const totalValue = orders.reduce((s, o) => s + amountOf(o), 0);
  const now = new Date();
  const trend: PurchaseOrderTrendPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const inMonth = orders.filter((o) => {
      const t = new Date(o.createdDate || o.createdAt || 0);
      return t.getFullYear() === d.getFullYear() && t.getMonth() === d.getMonth();
    });
    trend.push({
      name: d.toLocaleDateString("en-US", { month: "short" }),
      created: inMonth.length,
      ordered: inMonth.filter((o) => !["draft"].includes(bucketOf(o.status))).length,
      received: inMonth.filter((o) => ["received", "partially received"].includes(bucketOf(o.status))).length,
    });
  }

  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const funnel: FunnelStage[] = [
    { label: "PO created", value: total, pct: 100, color: "#A00000" },
    { label: "Draft", value: counts.draft, pct: pct(counts.draft), color: "#64748b" },
    { label: "Pending", value: counts.pending, pct: pct(counts.pending), color: "#f59e0b" },
    { label: "Received", value: counts.received, pct: pct(counts.received), color: "#10b981" },
    { label: "Cancelled", value: counts.cancelled, pct: pct(counts.cancelled), color: "#ef4444" },
  ];

  const notifActivities: any[] = (notifications || [])
    .filter((n: any) => {
      const msg = (n.message || "").toLowerCase();
      const type = (n.type || "").toLowerCase();
      const action = String(n.meta?.action || "").toLowerCase();
      if (!(type === "purchase_order" || msg.includes("purchase order"))) return false;
      return (
        action === "deleted" ||
        action === "created" ||
        action === "updated" ||
        msg.includes("deleted") ||
        msg.includes("created") ||
        msg.includes("updated")
      );
    })
    .map((n: any) => {
      const parts = (n.message || "").split(": ");
      const details =
        n.meta?.identifier ||
        n.meta?.poNumber ||
        (parts.length > 1 ? parts.slice(1).join(": ") : "Purchase Order");
      const action = String(n.meta?.action || "").toLowerCase();
      const msg = (n.message || "").toLowerCase();
      let label = "Purchase Order Updated";
      if (action === "deleted" || msg.includes("deleted")) label = "Purchase Order Deleted";
      else if (action === "created" || msg.includes("created")) label = "Purchase Order Created";
      return {
        action: label,
        details,
        time: relativeTime(n.createdAt),
        purchaseOrderId: n.meta?.purchaseOrderId,
        rawTime: new Date(n.createdAt).getTime(),
      };
    });

  const activeActivities: any[] = [...orders].map((o: any) => {
    const createdMs = new Date(o.createdAt || o.created_at || o.createdDate || 0).getTime();
    const updatedMs = new Date(o.updatedAt || o.updated_at || 0).getTime();
    const isNew = createdMs > 0 && (updatedMs === 0 || Math.abs(updatedMs - createdMs) < 60_000);
    return {
      action: isNew ? "Purchase Order Created" : "Purchase Order Updated",
      details: o.poNumber || `PO-${o.id}`,
      time: relativeTime(o.updatedAt || o.updated_at || o.createdAt || o.created_at || o.createdDate),
      purchaseOrderId: o.id,
      rawTime: Math.max(updatedMs || 0, createdMs || 0),
    };
  });

  const rawList = [...activeActivities, ...notifActivities].sort((a, b) => b.rawTime - a.rawTime);
  const seen = new Set<string>();
  const recentActivity = rawList
    .filter((item) => {
      const key = `${item.action.toLowerCase()}:${String(item.details || "").toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 8)
    .map(({ rawTime, ...rest }) => rest);

  return {
    kpis: {
      total,
      draft: counts.draft,
      pending: counts.pending,
      received: counts.received,
      cancelled: counts.cancelled,
      totalValue,
      draftValue: values.draft,
      pendingValue: values.pending,
      receivedValue: values.received,
    },
    performance: {
      fulfillmentRate: total > 0 ? Math.round((counts.received / total) * 100) : 0,
      avgPoValue: total > 0 ? Math.round(totalValue / total) : 0,
      grnCoverage: 0,
    },
    trend,
    funnel,
    recentActivity,
  };
}

export function usePurchaseOrders() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [stats, setStats] = useState<PurchaseOrderDashboardStats | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setError(null);
        const [list, notifRes] = await Promise.all([
          purchaseOrderService.getAll(),
          api.get("/api/notifications").catch(() => ({ data: { notifications: [] } })),
        ]);
        if (cancelled) return;
        setOrders(list);
        const notifs = notifRes.data?.notifications || [];
        setStats(computePurchaseOrderStats(list, notifs));
      } catch (err: any) {
        if (cancelled) return;
        setError(
          err?.response?.status === 401
            ? "Session expired. Please log in again from the main dashboard."
            : err?.response?.data?.message || err?.message || "Failed to load purchase orders"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [reloadKey]);

  return { loading, error, orders, stats, refetch };
}
