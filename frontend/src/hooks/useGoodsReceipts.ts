import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { goodsReceiptService } from "../api/goodsReceiptService";
import {
  computeVendorPerformance,
  type GoodsReceipt,
  type VendorPerformanceRow,
} from "../types/goodsReceipt.types";

export interface GrnTrendPoint {
  name: string;
  received: number;
  accepted: number;
  rejected: number;
}

export interface GrnDashboardStats {
  kpis: {
    total: number;
    qualityScore: number;
    issues: number;
    volume: number;
    accepted: number;
    rejected: number;
  };
  trend: GrnTrendPoint[];
  vendorTop5: { name: string; qty: number }[];
  vendorPerformance: VendorPerformanceRow[];
  recentActivity: { action: string; details: string; time: string; grnId?: number; poId?: number }[];
}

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

export function computeGrnStats(grns: GoodsReceipt[], summary: any, notifications: any[] = []): GrnDashboardStats {
  const received = grns.reduce((s, g) => s + Number(g.totalReceivedQty || 0), 0);
  const accepted = grns.reduce((s, g) => s + Number(g.totalAcceptedQty || 0), 0);
  const rejected = grns.reduce((s, g) => s + Number(g.totalRejectedQty || 0), 0);
  const pending = Math.max(0, received - (accepted + rejected));
  const qualityScore = received > 0 ? Math.round((accepted / received) * 100) : 100;

  const now = new Date();
  const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const trend: any[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = MONTH_NAMES[d.getMonth()];
    const inMonth = grns.filter((g) => {
      const date = new Date(g.receivedDate || g.createdAt || 0);
      return date.getFullYear() === d.getFullYear() && date.getMonth() === d.getMonth();
    });
    trend.push({
      month: label,
      accepted: inMonth.reduce((s, g) => s + Number(g.totalAcceptedQty || 0), 0),
      rejected: inMonth.reduce((s, g) => s + Number(g.totalRejectedQty || 0), 0),
    });
  }

  const vendorPerformance = computeVendorPerformance(grns);
  const vendorTop5 = vendorPerformance.slice(0, 5).map((v) => ({
    name: v.vendorName,
    qty: v.receivedQty,
  }));

  const notifActivities: any[] = (notifications || [])
    .filter((n: any) => {
      const msg = (n.message || "").toLowerCase();
      const type = (n.type || "").toLowerCase();
      return (type === "grn" || type === "goods_receipt" || msg.includes("goods receipt") || msg.includes("grn")) && (msg.includes("deleted") || n.meta?.action === "deleted");
    })
    .map((n: any) => {
      const parts = (n.message || "").split(": ");
      const details = n.meta?.identifier || (parts.length > 1 ? parts.slice(1).join(": ") : "Goods Receipt");
      return {
        action: "Goods Receipt Deleted",
        details,
        time: relativeTime(n.createdAt),
        rawTime: new Date(n.createdAt).getTime(),
      };
    });

  const activeActivities: any[] = [...grns]
    .map((g) => ({
      action: g.status || "Submitted",
      details: g.grnNumber || `GRN#${g.id}`,
      time: relativeTime(g.updatedAt || g.receivedDate || g.createdAt),
      grnId: g.id,
      poId: g.poId,
      rawTime: new Date(g.updatedAt || g.receivedDate || g.createdAt || 0).getTime(),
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
    kpis: {
      total: Number(summary?.total || grns.length),
      qualityScore,
      issues: rejected + (pending > 0 ? pending : 0),
      volume: received,
      accepted,
      rejected,
    },
    trend: trend as any,
    vendorTop5,
    vendorPerformance,
    recentActivity,
  };
}

export function useGoodsReceipts() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<GoodsReceipt[]>([]);
  const [stats, setStats] = useState<GrnDashboardStats | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, summary, notifRes] = await Promise.all([
        goodsReceiptService.getAll(),
        goodsReceiptService.getSummary(),
        api.get("/api/notifications").catch(() => ({ data: { notifications: [] } })),
      ]);
      setReceipts(list);
      const notifs = notifRes.data?.notifications || [];
      setStats(computeGrnStats(list, summary, notifs));
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load goods receipts");
      setReceipts([]);
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { loading, error, receipts, stats, refetch };
}
