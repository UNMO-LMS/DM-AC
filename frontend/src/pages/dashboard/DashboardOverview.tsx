import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import {
  Users,
  FileText,
  ShoppingCart,
  Package,
  Briefcase,
  Boxes,
  CheckCircle2,
  UserPlus,
  FilePlus2,
  ClipboardList,
  PackagePlus,
  CalendarPlus,
  Truck,
  AlertTriangle,
  Clock,
  FileQuestion,
  X,
  Calendar,
  BarChart3,
  Sliders,
  ArrowRight,
} from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { RangeChart } from "../../components/dashboard/RangeChart";
import { dashboardService, type DashboardOverview as OverviewData } from "../../api/dashboardService";
import { workflowService, type WorkflowTask } from "../../api/workflowService";
import { WorkflowTaskList } from "../../components/workflow/WorkflowTaskList";
import { EmptyState } from "../../components/shared/EmptyState";
import { DashboardCard } from "../../components/dashboard/DashboardCard";
import { itemService } from "../../api/itemService";
import type { CatalogItem } from "../../types/item.types";
import { EntityPreviewModal } from "../../components/modals/EntityPreviewModal";
import { CustomerFeedbackOverview } from "../../components/dashboard/CustomerFeedbackOverview";
import { api } from "../../lib/api";
import { getTopVisitedPages } from "../../lib/pageVisitTracker";
import { setDashboardMode } from "../../components/layout/sidebarMotion";
import { DashboardSkeleton } from "../../components/dashboard/DashboardSkeleton";

const BRAND = "#A00000";
const MACHINE_COLORS = ["#A00000", "#2563EB", "#F59E0B", "#94A3B8", "#7C3AED", "#059669"];
const PO_COLORS: Record<string, string> = {
  Draft: "#64748b",
  Pending: "#D97706",
  Ordered: "#2563EB",
  "Partially Received": "#0D9488",
  Received: "#059669",
  Cancelled: "#DC2626",
};

function money(n: number | string): string {
  const num = Number(n) || 0;
  return `£${Math.round(num).toLocaleString()}`;
}

function relativeTime(value: string): string {
  const then = new Date(value).getTime();
  if (!Number.isFinite(then)) return "";
  const diff = Date.now() - then;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

const quickActions = [
  { label: "New Customer", to: "/customers/add", icon: UserPlus },
  { label: "New RFQ", to: "/rfqs/add", icon: FileQuestion },
  { label: "New Quotation", to: "/quotations/add", icon: FilePlus2 },
  { label: "New PO", to: "/purchase-orders/add", icon: PackagePlus },
  { label: "New Sales Order", to: "/sales-orders/add", icon: ShoppingCart },
  { label: "New Vendor", to: "/vendors/add", icon: Truck },
  { label: "New Event", to: "/calendar", icon: CalendarPlus },
  { label: "New Item", to: "/items?create=1", icon: Boxes },
  { label: "New Job", to: "/jobs", icon: Briefcase },
];

const formatStatusLabel = (status: string) => {
  if (!status || status === "—") return "—";
  const s = status.replace(/_/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const statusColor = (status: string) => {
  const s = (status || "").toLowerCase();
  if (s.includes("active") || s.includes("complet") || s.includes("receiv") || s.includes("approv") || s.includes("passed")) {
    return "text-[#059669]";
  }
  if (s.includes("pending") || s.includes("draft") || s.includes("sent") || s.includes("progress") || s.includes("ordered")) {
    return "text-[#D97706]";
  }
  if (s.includes("cancel") || s.includes("inactive")) {
    return "text-gray-400";
  }
  return "text-gray-600";
};

export const DashboardOverview: React.FC = () => {
  const navigate = useNavigate();
  const [userName, setUserName] = useState<string>("");
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workflowTasks, setWorkflowTasks] = useState<WorkflowTask[]>([]);
  const [lateTaskCount, setLateTaskCount] = useState(0);
  const [workflowLoading, setWorkflowLoading] = useState(true);
  const [lowStockItems, setLowStockItems] = useState<CatalogItem[]>([]);
  const [showLowStockModal, setShowLowStockModal] = useState(false);
  const [poRange, setPoRange] = useState<"week" | "month" | "year">("month");
  const [feedbackPeriod, setFeedbackPeriod] = useState<string>("all");

  // change5: Dashboard par hi sidebar ke extra CSS fast-paths on hotay hain (index.css smooth5)
  useEffect(() => {
    setDashboardMode(true);
    return () => setDashboardMode(false);
  }, []);

  const topVisitedPages = useMemo(() => getTopVisitedPages(4), []);

  const getShortcutIcon = (path: string) => {
    if (path.includes("quotation")) return FileText;
    if (path.includes("sales-order")) return ShoppingCart;
    if (path.includes("customer")) return UserPlus;
    if (path.includes("invoice")) return FileText;
    if (path.includes("job")) return Briefcase;
    if (path.includes("purchase-order")) return PackagePlus;
    if (path.includes("vendor")) return Truck;
    if (path.includes("inventory") || path.includes("item")) return Boxes;
    if (path.includes("attendance") || path.includes("calendar")) return Calendar;
    if (path.includes("quality")) return BarChart3;
    if (path.includes("rfq")) return FileQuestion;
    if (path.includes("integration")) return Sliders;
    return Briefcase;
  };

  // Entity preview modal states
  const [previewCustomerId, setPreviewCustomerId] = useState<number | null>(null);
  const [previewVendorId, setPreviewVendorId] = useState<number | null>(null);

  const handleOpenCustomerPreview = async (id?: number | null, name?: string) => {
    if (id) {
      setPreviewCustomerId(id);
      return;
    }
    if (!name || name === "—") return;
    try {
      const res = await api.get(`/api/customers/search?q=${encodeURIComponent(name)}`);
      const customers = Array.isArray(res.data) ? res.data : (res.data?.customers || []);
      const matched = customers.find((c: any) =>
        c.customerName?.toLowerCase() === name.toLowerCase() ||
        c.name?.toLowerCase() === name.toLowerCase()
      ) || customers[0];
      if (matched?.id) {
        setPreviewCustomerId(matched.id);
        return;
      }
    } catch {
      /* ignore */
    }

    try {
      const allRes = await api.get("/api/customers");
      const allCusts = Array.isArray(allRes.data) ? allRes.data : (allRes.data?.customers || []);
      const matched = allCusts.find((c: any) =>
        c.customerName?.toLowerCase().includes(name.toLowerCase()) ||
        c.name?.toLowerCase().includes(name.toLowerCase())
      );
      if (matched?.id) {
        setPreviewCustomerId(matched.id);
        return;
      }
    } catch {
      /* ignore */
    }
    navigate(`/customers?search=${encodeURIComponent(name)}`);
  };

  const handleOpenVendorPreview = async (id?: number | null, name?: string) => {
    if (id) {
      setPreviewVendorId(id);
      return;
    }
    if (!name || name === "—") return;
    try {
      const res = await api.get(`/api/vendors/search?q=${encodeURIComponent(name)}`);
      const vendors = Array.isArray(res.data) ? res.data : (res.data?.vendors || []);
      const matched = vendors.find((v: any) =>
        v.vendorName?.toLowerCase() === name.toLowerCase() ||
        v.name?.toLowerCase() === name.toLowerCase()
      ) || vendors[0];
      if (matched?.id) {
        setPreviewVendorId(matched.id);
        return;
      }
    } catch {
      /* ignore */
    }

    try {
      const allRes = await api.get("/api/vendors");
      const allVends = Array.isArray(allRes.data) ? allRes.data : (allRes.data?.vendors || []);
      const matched = allVends.find((v: any) =>
        v.vendorName?.toLowerCase().includes(name.toLowerCase()) ||
        v.name?.toLowerCase().includes(name.toLowerCase())
      );
      if (matched?.id) {
        setPreviewVendorId(matched.id);
        return;
      }
    } catch {
      /* ignore */
    }
    navigate(`/vendors?search=${encodeURIComponent(name)}`);
  };

  const loadWorkflowTasks = () => {
    setWorkflowLoading(true);
    workflowService
      .myTasks(false, true)
      .then((result) => {
        if (Array.isArray(result)) {
          setWorkflowTasks(result);
          setLateTaskCount(0);
        } else {
          setWorkflowTasks(result.today);
          setLateTaskCount(result.late.length);
        }
      })
      .catch(() => {
        setWorkflowTasks([]);
        setLateTaskCount(0);
      })
      .finally(() => setWorkflowLoading(false));
  };

  const loadDashboardData = (period?: string) => {
    dashboardService
      .overview(period)
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((e) => {
        setError(e?.message || "Failed to load dashboard");
        setLoading(false);
      });
  };

  const handleFeedbackPeriodChange = (newPeriod: string) => {
    setFeedbackPeriod(newPeriod);
    loadDashboardData(newPeriod);
  };

  useEffect(() => {
    fetch("/api/dashboard-data")
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (d?.user?.fullName) setUserName(String(d.user.fullName).split(/\s+/)[0]);
      })
      .catch(() => { });

    loadDashboardData(feedbackPeriod);

    itemService.getAllWithInventory().then((allItems: CatalogItem[]) => {
      const low = allItems.filter((item: CatalogItem) => {
        const onHand = item.inventory?.quantityOnHand ?? 0;
        const minStock = item.minStockOnHand ?? item.minimum_stock_level ?? 0;
        return minStock > 0 && onHand < minStock;
      });
      setLowStockItems(low);
    }).catch((err: any) => console.error("Failed to load low stock items for dashboard warning:", err));

    loadWorkflowTasks();
    window.addEventListener("focus", loadWorkflowTasks);
    return () => window.removeEventListener("focus", loadWorkflowTasks);
  }, []);

  const today = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    []
  );

  const statCards: StatCardData[] = useMemo(() => {
    if (!data) return [];
    const k = data.kpis;
    const mk = (
      title: string,
      value: string | number,
      Icon: React.ElementType,
      color: string,
      bgClass: string,
      deltaKey: string,
      sparkKey: string,
      href?: string
    ): StatCardData => ({
      title,
      value,
      subtitle: "Overall Trend",
      percentage: k.deltas?.[deltaKey] || "—",
      icon: <Icon className="w-[24px] h-[24px]" style={{ color }} strokeWidth={2} />,
      iconBgColor: bgClass,
      sparklineData: k.sparks?.[sparkKey]?.length ? k.sparks[sparkKey] : [{ value: 0 }, { value: 0 }],
      sparklineColor: color,
      gradientClass: "",
      href,
    });
    return [
      mk("Total Customers", k.totalCustomers, Users, "#A00000", "bg-[#FDF4F6]", "customers", "customers", "/customers"),
      mk("Total Quotations", k.totalQuotations, FileText, "#DB2777", "bg-[#FCE7F3]", "quotations", "quotations", "/quotations"),
      mk("Sales Orders", k.totalSalesOrders, ShoppingCart, "#059669", "bg-[#ECFDF5]", "salesOrders", "salesOrders", "/sales-orders"),
      mk("Purchase Orders", k.totalPurchaseOrders, Package, "#DC2626", "bg-[#FEF2F2]", "purchaseOrders", "purchaseOrders", "/purchase-orders"),
      mk("Open Jobs", k.activeJobs, Briefcase, "#7C3AED", "bg-[#F3E8FF]", "jobs", "jobs", "/jobs"),
      mk("Inventory Values", money(k.inventoryValue), Boxes, "#2563EB", "bg-[#EFF6FF]", "inventory", "inventory", "/inventory"),
    ];
  }, [data]);

  const monthly = data?.monthly ?? [];
  const salesTotals = useMemo(() => {
    const sales = monthly.reduce((a, m) => a + (m.sales || 0), 0);
    const purchase = monthly.reduce((a, m) => a + (m.purchase || 0), 0);
    const thisMonth = monthly[monthly.length - 1]?.sales || 0;
    return { sales, purchase, thisMonth, net: sales - purchase };
  }, [monthly]);

  if (loading) {
    return (
      <DashboardLayout showHeader>
        <DashboardSkeleton />

      </DashboardLayout>
    );
  }

  if (error || !data) {
    return (
      <DashboardLayout showHeader>
        <div className="flex flex-col items-center justify-center h-full p-12 text-center">
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load dashboard</p>
          <p className="text-sm text-gray-500 mb-6">{error || "Unknown error"}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-[#A00000] text-white rounded-lg text-sm font-semibold hover:bg-[#800000]"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const machineTotal = data.machineStatus.total || 0;
  const selectedPoReview = data.poReviewByRange?.[poRange] ?? data.poReview;
  const poMax = Math.max(1, ...selectedPoReview.rows.map((r) => r.value));

  const pendingPills = [
    { value: data.pending.quotations, label: "Pending Quotations", sub: "Awaiting Approval", to: "/quotations", color: "#A00000", icon: FileText },
    { value: data.pending.rfqs, label: "Pending RFQs", sub: "Open Request", to: "/rfqs", color: "#F59E0B", icon: FileQuestion },
    { value: data.pending.pos, label: "Pending POs", sub: "Require Action", to: "/purchase-orders", color: "#2563EB", icon: ClipboardList },
    { value: data.pending.so, label: "Pending Sales Orders", sub: "Awaiting Confirmation", to: "/sales-orders", color: "#059669", icon: ShoppingCart },
    { value: data.pending.lowStock, label: "Low Stock Alert", sub: "Below Reorder threshold", to: "/inventory", color: "#F59E0B", icon: AlertTriangle },
    { value: data.pending.overdueJobs, label: "Overdue Jobs", sub: "Past Deadline", to: "/jobs", color: "#A00000", icon: Clock },
  ];

  return (
    <DashboardLayout showHeader>
      <div className="dash-page-root p-4 sm:p-6 max-w-[1600px] mx-auto space-y-6">
        {/* Greeting */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-bold text-gray-900">Hello {userName || "there"}</h1>
              <span className="text-xs text-gray-400 font-medium">{today}</span>
            </div>
            <p className="text-sm text-gray-500 mt-1">Here's what happening across your portfolio today.</p>
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EAF5F0] text-[#10B981] text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-[#10B981]" />
            All Systems Operation
          </span>
        </div>

        {/* Low Stock Warning Alert Banner */}
        {lowStockItems.length > 0 && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3 shadow-sm animate-in fade-in slide-in-from-top-4 duration-300">
            <span className="text-xl">⚠️</span>
            <div className="flex-1">
              <h4 className="text-sm font-bold text-amber-950">Low Stock Alert</h4>
              <p className="text-xs text-amber-800 mt-0.5">
                The following {lowStockItems.length === 1 ? "item is" : "items are"} below the minimum stock limit:{" "}
                {lowStockItems.slice(0, 2).map((item, idx) => (
                  <span key={item.id}>
                    {idx > 0 ? ", " : ""}
                    <Link to={`/items/view/${item.id}?from=inventory`} className="font-bold underline hover:text-amber-950">
                      {item.itemName || item.itemTitle || (item.itemId && !/^IT#?\d+$/i.test(String(item.itemId).trim()) ? item.itemId : null) || "—"}
                    </Link>
                    {` (On Hand: ${item.inventory?.quantityOnHand ?? 0} / Min: ${item.minStockOnHand ?? item.minimum_stock_level ?? 0})`}
                  </span>
                ))}
                {lowStockItems.length > 2 && (
                  <>
                    <span> and </span>
                    <button
                      type="button"
                      onClick={() => setShowLowStockModal(true)}
                      className="font-bold text-[#A00000] underline hover:text-red-800 ml-1 text-xs"
                    >
                      {lowStockItems.length - 2} more...
                    </button>
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        {/* Stat cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {statCards.map((c, i) => (
            <StatCard key={i} {...c} index={i} />
          ))}
        </div>

        {/* Revenue + PO Review + Machine Status */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-2">
            <RangeChart
              title="Sales Revenue"
              subtitle="Sales orders vs quoted pipeline"
              data={monthly}
              series={[
                { key: "sales", name: "Sales", color: BRAND },
                { key: "quoted", name: "Quoted", color: "#2563EB" },
              ]}
              footer={
                <div className="flex flex-wrap justify-between gap-3">
                  <MiniStat label="This Month" value={money(salesTotals.thisMonth)} href="/sales-orders" />
                  <MiniStat label="This Year Sales" value={money(salesTotals.sales)} href="/sales-orders" />
                  <MiniStat label="Quoted (12M)" value={money(monthly.reduce((a, m) => a + m.quoted, 0))} align="right" href="/quotations" />
                </div>
              }
            />
          </div>

          {/* PO Review */}
          <DashboardCard
            title="PO Review"
            subtitle="Status breakdown"
            action={
              <select
                value={poRange}
                onChange={(e) => setPoRange(e.target.value as "week" | "month" | "year")}
                aria-label="PO review period"
                className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/20"
              >
                <option value="week">Week</option>
                <option value="month">Month</option>
                <option value="year">Year</option>
              </select>
            }
            isEmpty={data.poReviewByRange?.[poRange].rows.length === 0}
            emptyState={<EmptyState message="No purchase orders yet" subtext="New POs will appear here" />}
          >
            <div className="flex-1 flex flex-col">
              <div className="space-y-4">
                {data.poReviewByRange?.[poRange].rows.map((row) => (
                  <Link key={row.label} to={`/purchase-orders?status=${encodeURIComponent(row.label.toLowerCase())}`} className="block group">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-gray-600 font-medium group-hover:text-[#A00000] group-hover:underline">{row.label}</span>
                      <span className="text-gray-900 font-semibold">{row.value}</span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                      <div className="h-full rounded-full transition-all group-hover:opacity-80" style={{ width: `${(row.value / poMax) * 100}%`, background: PO_COLORS[row.label] || BRAND }} />
                    </div>
                  </Link>
                ))}
              </div>
              <div className="flex justify-between mt-auto pt-6 border-t border-gray-100">
                <MiniStat label="Total PO's" value={String(data.poReviewByRange?.[poRange].totalCount ?? 0)} href="/purchase-orders" />
                <MiniStat label="Total Value" value={money(data.poReviewByRange?.[poRange].totalValue ?? 0)} align="right" href="/purchase-orders" />
              </div>
            </div>
          </DashboardCard>

          {/* Machine Status */}
          <DashboardCard
            title="Machine Status"
            subtitle="Live utilization"
            action={
              <Link to="/scheduling" className="text-xs font-semibold text-[#A00000] hover:underline">
                View All
              </Link>
            }
            isEmpty={machineTotal === 0}
            emptyState={<EmptyState message="No machines configured" subtext="Add machines in Scheduling to see utilization" />}
          >
            <div className="flex-1 flex flex-col justify-between pt-1">
              <Link to="/scheduling" className="block group">
                <div className="h-[145px] relative my-1">
                  <ResponsiveContainer width="100%" height="100%" debounce={150}>
                    <PieChart>
                      <Pie
                        data={data.machineStatus.rows.filter((r: any) => r.name !== "Total")}
                        isAnimationActive={false}
                        innerRadius={46}
                        outerRadius={66}
                        paddingAngle={3}
                        dataKey="value"
                        stroke="none"
                      >
                        {data.machineStatus.rows.filter((r: any) => r.name !== "Total").map((entry: any, i: number) => (
                          <Cell key={entry.name || i} fill={entry.color || MACHINE_COLORS[i % MACHINE_COLORS.length]} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-bold text-gray-900 leading-none group-hover:text-[#A00000] transition-colors">
                      {machineTotal >= 1000 ? `${(machineTotal / 1000).toFixed(1)}k` : machineTotal}
                    </span>
                    <span className="text-xs text-gray-400 font-medium mt-0.5">Total</span>
                  </div>
                </div>
              </Link>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 my-2 px-1">
                {data.machineStatus.rows.map((e: any, i: number) => {
                  const isTotal = e.name === "Total";
                  const pct = isTotal ? 100 : (machineTotal ? Math.round((e.value / machineTotal) * 100) : 0);
                  const color = e.color || MACHINE_COLORS[i % MACHINE_COLORS.length];
                  return (
                    <div key={e.name} className="flex items-center justify-between text-xs text-gray-700">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <span className="truncate font-medium">{e.name}</span>
                      </div>
                      <span className="font-bold text-gray-900 ml-1">{isTotal ? `${e.value}` : `${pct}%`}</span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-gray-100/80 mt-auto flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <p className="text-sm font-bold text-gray-900 leading-tight">{machineTotal}</p>
                  <p className="text-[11px] text-gray-400 font-medium">Total</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-gray-900 leading-tight">
                    {data.machineStatus.runningCount ?? (data.machineStatus.rows.find((r: any) => r.name === "Running")?.value || 0)}
                  </p>
                  <p className="text-[11px] text-gray-400 font-medium">Running</p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100/80">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Live</span>
                </div>
              </div>
            </div>
          </DashboardCard>
        </div>

        {/* Row 2: Recent Activities + Quick Action + Today's Task */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          <DashboardCard
            title="Recent Activities"
            isEmpty={data.activities.length === 0}
            emptyState={<EmptyState message="No recent activity" subtext="Actions across the system will show up here" />}
            bodyClassName="!items-stretch !justify-between flex-col h-full"
          >
            <div className="w-full flex-1 flex flex-col justify-between">
              <div className="space-y-1 w-full">
                {data.activities.slice(0, 8).map((a, i) => {
                  const activityType = String(a.recordType || "").toLowerCase();
                  const ActivityIcon =
                    activityType === "purchase-order" || activityType === "purchase_order"
                      ? Package
                      : activityType === "sales-order" || activityType === "sales_order"
                        ? ShoppingCart
                        : activityType === "quotation"
                          ? FileText
                          : activityType === "customer" || activityType === "vendor"
                            ? Users
                            : activityType === "job"
                              ? Briefcase
                              : activityType === "item"
                                ? Boxes
                                : FileText;
                  const content = (
                    <>
                      <span className="w-8 h-8 rounded-full bg-[#FDF4F6] shrink-0 mt-0.5 flex items-center justify-center">
                        <ActivityIcon className="w-3.5 h-3.5 text-[#A00000]" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-gray-800 truncate">{a.title}</p>
                        <p className="text-[11px] text-gray-400 truncate">{a.detail}</p>
                      </div>
                      <span className="text-[11px] text-[#A00000] font-medium shrink-0">{relativeTime(a.time)}</span>
                    </>
                  );
                  if (a.href) {
                    return (
                      <Link
                        key={`${a.recordType}-${a.recordId}-${i}`}
                        to={a.href}
                        className="flex items-start gap-2.5 py-2 border-b border-gray-50 last:border-0 hover:bg-[#FDF4F6] rounded-lg px-1 -mx-1 transition-colors"
                      >
                        {content}
                      </Link>
                    );
                  }
                  return (
                    <div key={i} className="flex items-start gap-2.5 py-2 border-b border-gray-50 last:border-0">
                      {content}
                    </div>
                  );
                })}
              </div>

              {data.activities.length > 0 && (
                <div className="pt-3 border-t border-gray-100/80 text-right mt-3">
                  <Link
                    to="/notifications"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#A00000] hover:underline"
                  >
                    View all activities <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              )}
            </div>
          </DashboardCard>

          <DashboardCard title="Quick Action" bodyClassName="!items-stretch !justify-between flex-col h-full">
            <div className="w-full flex-1 flex flex-col justify-between">
              <div className="grid grid-cols-2 min-[520px]:grid-cols-3 gap-2.5 w-full">
                {quickActions.map((qa) => {
                  const Icon = qa.icon;
                  return (
                    <Link
                      key={qa.label}
                      to={qa.to}
                      className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border border-gray-100 hover:border-[#A00000]/30 hover:bg-[#FDF4F6] transition-colors text-center shadow-2xs"
                    >
                      <span className="h-9 w-9 rounded-full bg-[#FDF4F6] flex items-center justify-center">
                        <Icon className="w-4 h-4 text-[#A00000]" />
                      </span>
                      <span className="text-[11px] font-medium text-gray-600 leading-tight">{qa.label}</span>
                    </Link>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-gray-100/80 mt-3">
                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">
                  Frequently Visited
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {topVisitedPages.map((page) => {
                    const Icon = getShortcutIcon(page.path);
                    return (
                      <Link
                        key={page.path}
                        to={page.path}
                        className="flex items-center gap-2 p-2 rounded-lg bg-gray-50 hover:bg-[#FDF4F6] border border-gray-100 hover:border-[#A00000]/20 transition-colors text-xs text-gray-700 font-medium group"
                      >
                        <Icon className="w-3.5 h-3.5 text-[#A00000] shrink-0" />
                        <span className="truncate group-hover:text-[#A00000] transition-colors">{page.title}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </DashboardCard>

          <DashboardCard
            title="Today's Tasks & Schedule"
            subtitle={
              `Workflow & scheduled items${lateTaskCount > 0 ? ` · ${lateTaskCount} late` : ""}`
            }
            isEmpty={!workflowLoading && workflowTasks.length === 0 && data.todayTasks.length === 0}
            emptyState={<EmptyState message="No tasks or schedule items right now." subtext="Assigned tasks will appear here" />}
            bodyClassName="!items-stretch !justify-start"
          >
            <div className="flex-1 flex flex-col w-full">
              {workflowTasks.length > 0 && (
                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1.5">Workflow & Approvals</p>
              )}
              <WorkflowTaskList
                tasks={workflowTasks.slice(0, 5)}
                loading={workflowLoading}
                canUpdate
                onRefresh={loadWorkflowTasks}
                compact
                emptyMessage=""
              />
              {data.todayTasks.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1.5">Scheduled To-Dos & Events</p>
                  <div className="space-y-1.5">
                    {data.todayTasks.map((t, i) => {
                      const done = Boolean((t as any).isCompleted) || t.status?.toLowerCase().includes("complet") || t.status?.toLowerCase().includes("done");
                      const rawTitle = (t.title || "").trim();
                      const titleLower = rawTitle.toLowerCase();
                      const descLower = ((t as any).description || "").toLowerCase();
                      const entityType = String((t as any).linkedEntityType || t.type || "").toLowerCase();
                      const entityId = (t as any).linkedEntityId ?? (t as any).entityId ?? (t as any).quotationId ?? (t as any).salesOrderId ?? (t as any).purchaseOrderId ?? (t as any).jobId;

                      let href = t.id ? `/calendar?event=${t.id}` : "/calendar";

                      // 1. Direct entity type & ID resolution
                      if (entityType.includes("quote") || entityType.includes("quotation") || titleLower.includes("quotation") || titleLower.includes("quote")) {
                        if (entityId) {
                          href = `/quotations/edit/${entityId}`;
                        } else {
                          const quoteMatch = rawTitle.match(/QT-[\w-]+/i)?.[0];
                          href = quoteMatch ? `/quotations?search=${encodeURIComponent(quoteMatch)}` : "/quotations";
                        }
                      } else if (entityType.includes("sales") || entityType.includes("sales_order") || entityType === "so" || titleLower.includes("sales order") || titleLower.startsWith("so:") || titleLower.includes("production so:")) {
                        if (entityId) {
                          href = `/sales-orders/edit/${entityId}`;
                        } else {
                          const soMatch = rawTitle.match(/SO-[\w-]+/i)?.[0];
                          href = soMatch ? `/sales-orders?search=${encodeURIComponent(soMatch)}` : "/sales-orders";
                        }
                      } else if (entityType.includes("purchase") || entityType.includes("purchase_order") || entityType === "po" || titleLower.includes("purchase order") || titleLower.startsWith("po:") || titleLower.includes("po ")) {
                        if (entityId) {
                          href = `/purchase-orders/edit/${entityId}`;
                        } else {
                          const poMatch = rawTitle.match(/PO-[\w-]+/i)?.[0];
                          href = poMatch ? `/purchase-orders?search=${encodeURIComponent(poMatch)}` : "/purchase-orders";
                        }
                      } else if (entityType.includes("invoice") || titleLower.includes("invoice") || descLower.includes("invoice")) {
                        if (entityId) {
                          href = `/invoices/edit/${entityId}`;
                        } else {
                          const invMatch = rawTitle.match(/INV-[\w-]+/i)?.[0];
                          href = invMatch ? `/invoices?search=${encodeURIComponent(invMatch)}` : "/invoices";
                        }
                      } else if (entityType.includes("job") || titleLower.startsWith("job ") || titleLower.includes("job #") || descLower.includes("job")) {
                        if (entityId) {
                          href = `/jobs/edit/${entityId}`;
                        } else {
                          const jobMatch = rawTitle.match(/(?:Job\s*#?|JOB-)(\d+)/i)?.[1];
                          href = jobMatch ? `/jobs/edit/${jobMatch}` : "/jobs";
                        }
                      } else if (entityType.includes("absence") || entityType.includes("leave") || titleLower.includes("sickness") || titleLower.includes("leave") || titleLower.includes("absence")) {
                        href = "/absence-calendar";
                      } else if (titleLower.includes("customer")) {
                        href = entityId ? `/customers/${entityId}` : "/customers";
                      } else if (titleLower.includes("vendor")) {
                        href = entityId ? `/vendors/${entityId}` : "/vendors";
                      }
                      return (
                        <Link
                          key={t.id ?? i}
                          to={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 p-1.5 rounded-lg border border-gray-100 hover:border-[#A00000]/30 hover:bg-[#FDF4F6] transition-colors"
                        >
                          <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${done ? "text-[#10B981]" : "text-gray-300"}`} />
                          <div className="flex-1 min-w-0">
                            <p className={`text-[11px] font-medium truncate ${done ? "line-through text-gray-400" : "text-gray-800"}`}>{t.title}</p>
                          </div>
                          {t.time && <span className="text-[9px] text-gray-400 shrink-0">{t.time}</span>}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </DashboardCard>
        </div>

        {/* Row 3: Items Arriving to Warehouse + Recent Sale Orders (50% / 50% split) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <TableCard
            title="Items Arriving to Warehouse"
            subtitle="Expected inbound shipments"
            viewAll="/goods-received"
            isEmpty={data.arrivingItems.length === 0}
            emptyMessage="No upcoming shipments"
          >
            <MiniTable
              head={["Item", "Vendor", "PO", "Date", "QTY", "Status"]}
              rows={data.arrivingItems.map((r) => {
                const itemHref = r.itemId ? `/items/view/${r.itemId}` : (r.item && r.item !== "—") ? `/items?search=${encodeURIComponent(r.item)}` : undefined;
                const poHref = r.poId ? `/purchase-orders/edit/${r.poId}` : (r.po && r.po !== "—") ? `/purchase-orders?search=${encodeURIComponent(r.po)}` : undefined;

                return {
                  cells: [
                    { text: r.item || "—", href: itemHref, className: "font-semibold text-gray-900 hover:text-[#A00000] hover:underline whitespace-nowrap truncate max-w-[150px] lg:max-w-[200px] inline-block align-middle" },
                    {
                      text: r.vendor || "—",
                      onClick: () => handleOpenVendorPreview(r.vendorId, r.vendor),
                      className: "font-medium text-gray-800 hover:text-[#A00000] hover:underline cursor-pointer whitespace-nowrap truncate max-w-[140px] lg:max-w-[180px] inline-block align-middle",
                    },
                    { text: r.po || "—", href: poHref, className: "font-bold text-[#A00000] hover:underline whitespace-nowrap" },
                    { text: r.date || "—", className: "text-gray-500 font-medium whitespace-nowrap" },
                    { text: String(r.qty ?? "—"), className: "text-gray-700 font-semibold whitespace-nowrap" },
                    { text: r.status || "—", href: poHref || "/goods-received" },
                  ],
                };
              })}
            />
          </TableCard>

          <TableCard
            title="Recent Sale Orders"
            subtitle="Latest confirmed & in-progress"
            viewAll="/sales-orders"
            isEmpty={data.recentSalesOrders.length === 0}
            emptyMessage="No sales orders yet"
          >
            <MiniTable
              head={["PO", "Customer", "Date", "Amount", "Status"]}
              rows={data.recentSalesOrders.map((r) => {
                const soHref = r.id ? `/sales-orders/edit/${r.id}` : (r.po && r.po !== "—") ? `/sales-orders?search=${encodeURIComponent(r.po)}` : undefined;

                return {
                  cells: [
                    { text: r.po || "—", href: soHref, className: "font-bold text-[#A00000] hover:underline whitespace-nowrap" },
                    {
                      text: r.customer || "—",
                      onClick: () => handleOpenCustomerPreview(r.customerId, r.customer),
                      className: "font-medium text-gray-900 hover:text-[#A00000] hover:underline cursor-pointer whitespace-nowrap truncate max-w-[150px] lg:max-w-[200px] inline-block align-middle",
                    },
                    { text: r.date || "—", className: "text-gray-500 font-medium whitespace-nowrap" },
                    { text: money(r.amount), className: "font-bold text-gray-900 whitespace-nowrap" },
                    { text: r.status || "—", href: soHref || "/sales-orders" },
                  ],
                };
              })}
            />
          </TableCard>
        </div>

        {/* Customer Feedback Overview (Figma layout + filters + CSV export + submissions viewer) */}
        {data.feedbackSummary && (
          <CustomerFeedbackOverview
            summary={data.feedbackSummary}
            period={feedbackPeriod}
            onPeriodChange={handleFeedbackPeriodChange}
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <RangeChart
            title="Sales vs Purchase"
            subtitle="Full year comparison"
            data={monthly}
            series={[
              { key: "sales", name: "Sales", color: BRAND },
              { key: "purchase", name: "Purchase", color: "#2563EB" },
            ]}
            footer={
              <div className="flex flex-wrap justify-between gap-3">
                <MiniStat label="Total Sales" value={money(salesTotals.sales)} />
                <MiniStat label="Total Purchase" value={money(salesTotals.purchase)} />
                <MiniStat label="Net" value={money(salesTotals.net)} align="right" />
              </div>
            }
          />

          <RangeChart
            title="Monthly Business Overview"
            subtitle="Sales · Purchase · Quoted"
            data={monthly}
            variant="bar"
            series={[
              { key: "sales", name: "Sales", color: "#059669" },
              { key: "purchase", name: "Purchase", color: "#A00000" },
              { key: "quoted", name: "Quoted", color: "#F59E0B" },
            ]}
          />
        </div>

        {/* Pending pills */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {pendingPills.map((p) => {
            const Icon = p.icon;
            return (
              <Link
                key={p.label}
                to={p.to}
                className="bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-4 h-full flex flex-col hover:border-[#A00000]/40 hover:shadow-md transition-all no-underline text-inherit"
              >
                <div className="flex items-center justify-between">
                  <span className="h-9 w-9 rounded-full flex items-center justify-center" style={{ background: `${p.color}15` }}>
                    <Icon className="w-4 h-4" style={{ color: p.color }} />
                  </span>
                  <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
                </div>
                <p className="text-2xl font-bold text-gray-900 mt-3">{p.value}</p>
                <p className="text-sm font-medium text-gray-700">{p.label}</p>
                <p className="text-[11px] text-gray-400">{p.sub}</p>
                <span className="text-xs font-semibold text-[#A00000] mt-auto pt-2 inline-block">
                  View All →
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {showLowStockModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-gray-200 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <span>⚠️</span> Low Stock Items ({lowStockItems.length})
              </h3>
              <button
                onClick={() => setShowLowStockModal(false)}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* List */}
            <div className="p-6 max-h-[400px] overflow-y-auto space-y-3 custom-scrollbar">
              {lowStockItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
                  <div className="min-w-0">
                    <Link
                      to={`/items/view/${item.id}?from=inventory`}
                      onClick={() => setShowLowStockModal(false)}
                      className="font-bold text-gray-900 hover:underline block truncate text-sm"
                    >
                      {item.itemName || item.itemTitle || (item.itemId && !/^IT#?\d+$/i.test(String(item.itemId).trim()) ? item.itemId : null) || "—"}
                    </Link>
                    <span className="text-[10px] text-gray-500 font-mono">{item.itemId || "No ID"}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-red-600 bg-red-50 px-2.5 py-1 rounded-full border border-red-100 inline-block">
                      On Hand: {item.inventory?.quantityOnHand ?? 0} / Min: {item.minStockOnHand ?? item.minimum_stock_level ?? 0}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => setShowLowStockModal(false)}
                className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-semibold hover:bg-gray-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {previewCustomerId && (
        <EntityPreviewModal
          entityId={previewCustomerId}
          entityName="Customer"
          onClose={() => setPreviewCustomerId(null)}
          onEdit={() => {
            const cid = previewCustomerId;
            setPreviewCustomerId(null);
            navigate(`/customers/edit/${cid}`);
          }}
          editUrl={`/customers/edit/${previewCustomerId}`}
          fetchUrl={`/api/customers/${previewCustomerId}`}
          dataKey="customer"
          topFields={[
            { label: "Customer Name", key: "customerName" },
            { label: "Phone Number", key: "phoneNo" },
            { label: "Email", key: "emailAddress" },
            { label: "Shipping Method", key: "shippingMethod" },
          ]}
          bottomFields={[
            { label: "Billing Address", key: "billingAddress" },
            { label: "Shipping Address", key: "shippingAddress" },
            { label: "Payment Terms", key: "paymentTerms" },
            { label: "Notes", key: "notes" },
          ]}
        />
      )}

      {previewVendorId && (
        <EntityPreviewModal
          entityId={previewVendorId}
          entityName="Vendor"
          onClose={() => setPreviewVendorId(null)}
          onEdit={() => {
            const vid = previewVendorId;
            setPreviewVendorId(null);
            navigate(`/vendors/edit/${vid}`);
          }}
          editUrl={`/vendors/edit/${previewVendorId}`}
          fetchUrl={`/api/vendors/${previewVendorId}`}
          dataKey="vendor"
          topFields={[
            { label: "Vendor Name", key: "vendorName" },
            { label: "Phone Number", key: "phoneNo" },
            { label: "Email", key: "emailAddress" },
            { label: "Shipping Method", key: "shippingMethod" },
          ]}
          bottomFields={[
            { label: "Billing Address", key: "billingAddress" },
            { label: "Shipping Address", key: "shippingAddress" },
            { label: "Payment Terms", key: "paymentTerms" },
            { label: "Speciality", key: "speciality" },
          ]}
        />
      )}
    </DashboardLayout>
  );
};

/* ------------------------------- helpers ------------------------------- */

const MiniStat: React.FC<{ label: string; value: string; align?: "left" | "right"; href?: string }> = ({ label, value, align = "left", href }) => {
  const content = (
    <div className={`${align === "right" ? "text-right" : ""} ${href ? "hover:opacity-80 transition-opacity" : ""}`}>
      <p className="text-[11px] text-gray-400 font-medium">{label}</p>
      <p className="text-base font-bold text-gray-900">{value}</p>
    </div>
  );
  if (href) {
    return <Link to={href}>{content}</Link>;
  }
  return content;
};

const TableCard: React.FC<{
  title: string;
  subtitle: string;
  viewAll: string;
  isEmpty?: boolean;
  emptyMessage?: string;
  emptySubtext?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, viewAll, isEmpty = false, emptyMessage, emptySubtext, children }) => (
  <DashboardCard
    title={title}
    subtitle={subtitle}
    action={
      <Link to={viewAll} className="text-xs font-semibold text-[#A00000] hover:underline">
        View All
      </Link>
    }
    isEmpty={isEmpty}
    emptyState={<EmptyState message={emptyMessage || "No data"} subtext={emptySubtext} />}
    bodyClassName="!items-stretch !justify-start"
  >
    {children}
  </DashboardCard>
);

export interface MiniTableCellDef {
  text: string;
  href?: string;
  onClick?: (e: React.MouseEvent) => void;
  className?: string;
}

export interface MiniTableRowDef {
  cells: (string | MiniTableCellDef)[];
  href?: string;
}

const MiniTable: React.FC<{
  head: string[];
  rows: MiniTableRowDef[];
}> = ({ head, rows }) => {
  if (rows.length === 0) return null;
  return (
    <div className="w-full border border-gray-100 rounded-xl bg-white shadow-2xs overflow-hidden">
      <div className="max-h-[300px] overflow-y-auto overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse min-w-full">
          <thead className="sticky top-0 z-10 bg-[#F8FAFC]">
            <tr className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide border-b border-gray-200">
              {head.map((h, idx) => (
                <th
                  key={h}
                  className={`py-3 px-3.5 whitespace-nowrap bg-[#F8FAFC] ${
                    idx === head.length - 1 ? "text-right pr-4" : ""
                  }`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r, i) => (
              <tr
                key={i}
                className="text-[13px] text-gray-700 hover:bg-gray-50/70 transition-colors"
              >
                {r.cells.map((cell, j) => {
                  const isStatus = j === r.cells.length - 1;
                  const cellObj: MiniTableCellDef = typeof cell === "string" ? { text: cell } : cell;
                  const rawText = cellObj.text || "—";
                  const text = isStatus ? formatStatusLabel(rawText) : rawText;

                  return (
                    <td
                      key={j}
                      className={`py-3 px-3.5 whitespace-nowrap align-middle ${
                        isStatus ? `text-right pr-4 font-semibold ${statusColor(rawText)}` : ""
                      }`}
                    >
                      {cellObj.onClick ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cellObj.onClick!(e);
                          }}
                          className={`text-left transition-colors cursor-pointer outline-none whitespace-nowrap truncate max-w-[130px] inline-block align-middle ${
                            cellObj.className || "font-medium text-gray-900 hover:text-[#A00000] hover:underline"
                          }`}
                          title={rawText}
                        >
                          {text}
                        </button>
                      ) : cellObj.href ? (
                        <Link
                          to={cellObj.href}
                          className={`inline-block transition-colors whitespace-nowrap ${
                            cellObj.className ||
                            (j === 0
                              ? "font-bold text-[#A00000] hover:underline"
                              : isStatus
                                ? `font-semibold ${statusColor(rawText)} hover:underline`
                                : "font-medium text-gray-900 hover:text-[#A00000] hover:underline")
                          }`}
                          title={rawText}
                        >
                          {text}
                        </Link>
                      ) : (
                        <span className={`whitespace-nowrap ${cellObj.className || "text-gray-700"}`}>
                          {text}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
