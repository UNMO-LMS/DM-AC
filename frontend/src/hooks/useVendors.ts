import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { vendorService } from "../api/vendorService";
import type { Vendor, VendorDashboardStats, RecentActivity as VendorRecentActivity } from "../types/vendor.types";
import type { DashboardUser } from "../types/customer.types";

/** Canonical vendor status buckets — drives segmentation + colours (mirrors
 *  customers: Active / Pending / Inactive, plus Draft for newly-created vendors). */
export const VENDOR_STATUSES = ["Active", "Pending"];

/** Status filter options shown in the toolbar (matches the Customers screen). */
export const VENDOR_STATUS_FILTERS = ["Active", "Pending"];

/** Status pill/segment colours, aligned with HoverProfileCard + PageEditHeader. */
export const VENDOR_STATUS_COLORS: Record<string, string> = {
  Active: "#059669",
  Pending: "#D97706",
};

const leadTimeOf = (v: Vendor): number | null =>
  v.leadTimeDays ?? v.lead_time_days ?? null;

function relativeTime(iso?: string): string {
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
}

/**
 * Derive the same dashboard shape the Customers dashboard expects, but from the
 * raw vendor list (no backend stats endpoint exists for vendors yet).
 */
export function computeVendorStats(vendors: Vendor[], notifications: any[] = []): VendorDashboardStats {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const created = (v: Vendor) => (v.createdAt ? new Date(v.createdAt).getTime() : 0);
  const updated = (v: Vendor) => (v.updatedAt ? new Date(v.updatedAt).getTime() : created(v));

  const newThisMonth = vendors.filter((v) => created(v) >= startOfMonth).length;

  const leadTimes = vendors.map(leadTimeOf).filter((n): n is number => n != null && n > 0);
  const avgLeadTime = leadTimes.length
    ? Math.round(leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length)
    : 0;

  // Distinct specialities still power the KPI card.
  const specSet = new Set<string>();
  for (const v of vendors) {
    const s = (v.speciality || "").trim();
    if (s) specSet.add(s);
  }
  const specialities = specSet.size;

  // KPI comparison against last calendar month.
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999).getTime();

  const vendorsLastMonth = vendors.filter((v) => created(v) <= lastMonthEnd);
  const totalVendorsLastMonth = vendorsLastMonth.length;
  
  const newLastMonth = vendors.filter((v) => created(v) >= lastMonthStart && created(v) <= lastMonthEnd).length;
  
  const specLastMonthSet = new Set<string>();
  vendorsLastMonth.forEach((v) => {
    const s = (v.speciality || "").trim();
    if (s) specLastMonthSet.add(s);
  });
  const specialitiesLastMonth = specLastMonthSet.size;

  const leadTimesLastMonth = vendorsLastMonth.map(leadTimeOf).filter((n): n is number => n != null && n > 0);
  const avgLeadTimeLastMonth = leadTimesLastMonth.length
    ? Math.round(leadTimesLastMonth.reduce((a, b) => a + b, 0) / leadTimesLastMonth.length)
    : 0;

  const calcChange = (current: number, previous: number) => {
    if (previous === 0) return current > 0 ? "+100.0%" : "0.0%";
    const pct = ((current - previous) / previous) * 100;
    return (pct >= 0 ? "+" : "") + pct.toFixed(1) + "%";
  };

  const kpiChanges = {
    totalVendors: calcChange(vendors.length, totalVendorsLastMonth),
    newThisMonth: calcChange(newThisMonth, newLastMonth),
    specialities: calcChange(specialities, specialitiesLastMonth),
    avgLeadTime: calcChange(avgLeadTime, avgLeadTimeLastMonth),
  };

  // Sparklines: 6 trailing months
  const sparkTotal: { value: number }[] = [];
  const sparkNew: { value: number }[] = [];
  const sparkSpec: { value: number }[] = [];
  const sparkLead: { value: number }[] = [];

  for (let i = 5; i >= 0; i--) {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1).getTime();
    const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999).getTime();
    
    const vEnd = vendors.filter(v => created(v) <= monthEnd);
    sparkTotal.push({ value: vEnd.length });
    
    const vNew = vendors.filter(v => created(v) >= monthStart && created(v) <= monthEnd);
    sparkNew.push({ value: vNew.length });
    
    const sSet = new Set<string>();
    vEnd.forEach(v => {
      const s = (v.speciality || "").trim();
      if (s) sSet.add(s);
    });
    sparkSpec.push({ value: sSet.size });
    
    const lTimes = vEnd.map(leadTimeOf).filter((n): n is number => n != null && n > 0);
    const avg = lTimes.length ? Math.round(lTimes.reduce((a,b) => a+b, 0) / lTimes.length) : 0;
    sparkLead.push({ value: avg });
  }

  const sparklines = {
    totalVendors: sparkTotal,
    newThisMonth: sparkNew,
    specialities: sparkSpec,
    avgLeadTime: sparkLead,
  };

  // Segmentation (distribution across status buckets).
  const statusCounts: Record<string, number> = { Active: 0, Pending: 0, Inactive: 0, Draft: 0 };
  for (const v of vendors) {
    const s = v.status || "Pending";
    statusCounts[s] = (statusCounts[s] ?? 0) + 1;
  }
  const segmentation = VENDOR_STATUSES.map((name) => ({
    name,
    value: statusCounts[name] ?? 0,
  }));

  // Growth chart (last 12 months vendor additions).
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    return {
      key: `${d.getFullYear()}-${d.getMonth()}`,
      name: d.toLocaleDateString("en-US", { month: "short" }),
      added: 0,
    };
  });
  const monthIndex = new Map(months.map((m, i) => [m.key, i]));
  for (const v of vendors) {
    if (!v.createdAt) continue;
    const d = new Date(v.createdAt);
    const idx = monthIndex.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (idx != null) months[idx].added += 1;
  }
  const growthChart = months.map(({ name, added }) => ({ name, added }));

  // Top vendors by fastest lead time (fallback: alphabetical).
  const withLead = vendors.filter((v) => leadTimeOf(v) != null);
  const topVendors = (withLead.length ? withLead : [...vendors])
    .sort((a, b) => {
      const la = leadTimeOf(a);
      const lb = leadTimeOf(b);
      if (la != null && lb != null) return la - lb;
      return (a.vendorName || "").localeCompare(b.vendorName || "");
    })
    .slice(0, 5)
    .map((v) => {
      const lead = leadTimeOf(v);
      return {
        id: v.id,
        name: v.vendorName,
        subtitle: v.speciality || "—",
        value: lead != null ? `${lead}d lead` : v.vendorCode || "—",
      };
    });

  const notifActivities: (VendorRecentActivity & { rawTime: number })[] = (notifications || [])
    .filter((n: any) => {
      const msg = (n.message || "").toLowerCase();
      const type = (n.type || "").toLowerCase();
      return (type === "vendor" || msg.includes("vendor")) && (msg.includes("deleted") || n.meta?.action === "deleted");
    })
    .map((n: any) => {
      const parts = (n.message || "").split(": ");
      const details = n.meta?.identifier || (parts.length > 1 ? parts.slice(1).join(": ") : "Vendor");
      return {
        action: "Vendor Deleted",
        details,
        time: relativeTime(n.createdAt),
        type: "vendor",
        rawTime: new Date(n.createdAt).getTime(),
      };
    });

  const activeActivities: (VendorRecentActivity & { rawTime: number })[] = [...vendors]
    .map((v) => {
      const isNew = Math.abs(updated(v) - created(v)) < 60_000;
      return {
        action: isNew ? "New vendor added" : "Vendor updated",
        details: v.vendorName,
        time: relativeTime(v.updatedAt || v.createdAt),
        type: "vendor",
        vendorId: v.id,
        rawTime: updated(v),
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
      totalVendors: vendors.length,
      newThisMonth,
      specialities,
      avgLeadTime,
    },
    kpiChanges,
    sparklines,
    segmentation,
    topVendors,
    growthChart,
    recentActivity,
    todayStats: {
      newVendors: vendors.filter((v) => created(v) >= startOfDay).length,
      updatedToday: vendors.filter((v) => updated(v) >= startOfDay).length,
      totalSpecialities: specialities,
    },
  };
}

interface UseVendorsResult {
  loading: boolean;
  error: string | null;
  stats: VendorDashboardStats | null;
  vendors: Vendor[];
  user: DashboardUser | null;
  refetch: () => void;
}

/** Loads vendors + current user, and derives the dashboard stats client-side. */
export function useVendors(): UseVendorsResult {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setError(null);
        const [userRes, vendorRes, notifRes] = await Promise.all([
          api.get("/api/dashboard-data"),
          vendorService.getAllVendors(),
          api.get("/api/notifications").catch(() => ({ data: { notifications: [] } })),
        ]);
        if (cancelled) return;
        if (userRes.data?.user) setUser(userRes.data.user);
        if (vendorRes.ok) setVendors(vendorRes.vendors ?? []);
        else throw new Error(vendorRes.message || "Vendors unavailable");
        if (notifRes.data?.notifications) setNotifications(notifRes.data.notifications);
      } catch (err: any) {
        if (cancelled) return;
        console.error("Failed to fetch vendor data:", err);
        setError(
          err?.response?.status === 401
            ? "Session expired. Please log in again from the main dashboard."
            : err?.response?.data?.message || err?.message || "Failed to load vendor page"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const stats = useMemo(
    () => (vendors.length || !loading ? computeVendorStats(vendors, notifications) : null),
    [vendors, notifications, loading]
  );

  return { loading, error, stats, vendors, user, refetch };
}

/** Lightweight hook for the vendor list page. */
export function useVendorList() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setError(null);
        const res = await vendorService.getAllVendors();
        if (cancelled) return;
        if (res.ok) setVendors(res.vendors ?? []);
        else throw new Error(res.message || "Could not load vendors");
      } catch (err: any) {
        if (cancelled) return;
        setError(err?.response?.data?.message || err?.message || "Could not load vendors");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return { loading, error, vendors, refetch };
}
