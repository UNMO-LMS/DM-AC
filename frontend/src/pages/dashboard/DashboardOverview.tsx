import React, { useCallback, useEffect, useMemo, useState } from "react";
import { PeelRevealCard } from "../../components/dashboard/PeelRevealCard";
import { ReorderGateCard } from "../../components/dashboard/ReorderGateCard";
import { ActivityHeatmapCard } from "../../components/dashboard/ActivityHeatmapCard";
import { InsightCard } from "../../components/dashboard/InsightCard";
import { AttentionCards } from "../../components/dashboard/AttentionCards";
import { CurrencyCard } from "../../components/dashboard/CurrencyCard";
import { StockRingCard } from "../../components/dashboard/StockRingCard";
import { ShopFloorCard } from "../../components/dashboard/ShopFloorCard";
import { ExpandableBox } from "../../components/dashboard/ExpandableBox";
import { DashboardHero } from "../../components/dashboard/DashboardHero";
import { CalendarCard, SliderCard } from "../../components/dashboard/BoardCards";
import { SegmentBreakdown } from "../../components/dashboard/SegmentBreakdown";
import { Link, useNavigate } from "react-router-dom";
import {
  Users,
  FileText,
  ShoppingCart,
  Package,
  Briefcase,
  Boxes,
  CheckCircle2,
  ClipboardList,
  AlertTriangle,
  Clock,
  FileQuestion,
  X,
} from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { KpiCard, type KpiCardProps } from "../../components/dashboard/KpiCard";
import { TrendChart } from "../../components/dashboard/TrendChart";
import { RecentActivity } from "../../components/dashboard/RecentActivity";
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
import { setDashboardMode } from "../../components/layout/sidebarMotion";
import { DashboardSkeleton } from "../../components/dashboard/DashboardSkeleton";
import { DashboardBoard, DashWidget } from "../../components/dashboard/DashboardBoard";

import { SalesPurchaseCard } from "../../components/dashboard/SalesPurchaseCard";

import { JobsCard, EmployeesCard, MessagesCard, ClockCard } from "../../components/dashboard/TeamCards";

import { InvoicesCard } from "../../components/dashboard/SystemCards";

import { RevenueCard, WavesCard, CustomerMapCard, RadarCard, StatusCard, DueSoonCard } from "../../components/dashboard/BentoCards";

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
  const [stockItems, setStockItems] = useState<CatalogItem[] | null>(null);
  const [stockFailed, setStockFailed] = useState(false);
  const [showLowStockModal, setShowLowStockModal] = useState(false);
  const [taskTab, setTaskTab] = useState<"approvals" | "schedule">("approvals");
  const [poRange, setPoRange] = useState<"week" | "month" | "year">("month");
  const [feedbackPeriod, setFeedbackPeriod] = useState<string>("all");
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const [refreshState, setRefreshState] = useState<"idle" | "working" | "done" | "error">("idle");

  // change5: Dashboard par hi sidebar ke extra CSS fast-paths on hotay hain (index.css smooth5)
  useEffect(() => {
    setDashboardMode(true);
    return () => setDashboardMode(false);
  }, []);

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

  const refreshDashboard = () => {
    setRefreshState("working");
    loadWorkflowTasks();
    dashboardService
      .overview(feedbackPeriod)
      .then((d) => {
        setData(d);
        setUpdatedAt(new Date());
        setRefreshState("done");
      })
      .catch(() => setRefreshState("error"));
  };

  const resetRefresh = useCallback(() => setRefreshState("idle"), []);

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
      setStockItems(allItems);
    }).catch((err: any) => {
      setStockFailed(true);
      console.error("Failed to load low stock items for dashboard warning:", err);
    });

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

  const kpiCards: KpiCardProps[] = useMemo(() => {
    if (!data) return [];
    const k = data.kpis;
    const trend = (key: string) => {
      const points = k.sparks?.[key] ?? [];
      const months = (data.monthly ?? []).slice(-points.length);
      return points.map((p, i) => ({ month: months[i]?.name ?? "", value: p.value }));
    };
    const card = (title: string, value: number, icon: React.ElementType, color: string, href: string, key: string): KpiCardProps => ({
      title, value, icon, color, href, delta: k.deltas?.[key], trend: trend(key),
    });
    return [
      card("Total Customers", k.totalCustomers, Users, "#A00000", "/customers", "customers"),
      card("Total Quotations", k.totalQuotations, FileText, "#DB2777", "/quotations", "quotations"),
      card("Sales Orders", k.totalSalesOrders, ShoppingCart, "#059669", "/sales-orders", "salesOrders"),
      card("Purchase Orders", k.totalPurchaseOrders, Package, "#D97706", "/purchase-orders", "purchaseOrders"),
      card("Open Jobs", k.activeJobs, Briefcase, "#7C3AED", "/jobs", "jobs"),
      // inventory ki history backend nahi deta, is liye koi graph ya % nahi
      { title: "Inventory Value", value: Number(k.inventoryValue) || 0, prefix: "\u00a3", icon: Boxes, color: "#2563EB", href: "/inventory", note: "Current stock value" },
    ];
  }, [data]);


  if (loading) {
    return (
      <DashboardLayout showHeader hideHeaderDesktop>
        <DashboardSkeleton />

      </DashboardLayout>
    );
  }

  if (error || !data) {
    return (
      <DashboardLayout showHeader hideHeaderDesktop>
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

  const pendingPills = [
    { value: data.pending.quotations, label: "Pending Quotations", sub: "Awaiting Approval", to: "/quotations", color: "#A00000", icon: FileText },
    { value: data.pending.rfqs, label: "Pending RFQs", sub: "Open Request", to: "/rfqs", color: "#F59E0B", icon: FileQuestion },
    { value: data.pending.pos, label: "Pending POs", sub: "Require Action", to: "/purchase-orders", color: "#2563EB", icon: ClipboardList },
    { value: data.pending.so, label: "Pending Sales Orders", sub: "Awaiting Confirmation", to: "/sales-orders", color: "#059669", icon: ShoppingCart },
    { value: lowStockItems.length || data.pending.lowStock, label: "Low Stock Alert", sub: "Below Reorder threshold", to: "/inventory", color: "#F59E0B", icon: AlertTriangle },
    { value: data.pending.overdueJobs, label: "Overdue Jobs", sub: "Past Deadline", to: "/jobs", color: "#A00000", icon: Clock },
  ];

  const openLowStock = (p: { label: string }, e: React.MouseEvent) => {
    if (p.label === "Low Stock Alert" && lowStockItems.length) {
      e.preventDefault();
      setShowLowStockModal(true);
    }
  };

  return (
    <DashboardLayout showHeader hideHeaderDesktop>
      <div className="dash-page-root dash-soft p-4 sm:p-6 max-w-[1600px] mx-auto space-y-6">
        {/* Greeting */}
        <DashboardBoard>
<DashWidget id="hello" span={12}
  free={
        <DashboardHero
          name={userName}
          today={today}
          updatedAt={updatedAt}
          refreshState={refreshState}
          onRefresh={refreshDashboard}
          onRefreshReset={resetRefresh}
          pebbles={{
            pills: pendingPills,
            onPill: openLowStock,
            shop: {
              openJobs: data.kpis.activeJobs,
              overdueJobs: data.pending.overdueJobs,
              machines: data.machineStatus.total || 0,
              running: data.machineStatus.runningCount ?? 0,
              idle: data.machineStatus.idleCount ?? 0,
            },
            kpis: kpiCards,
          }}
        />
  }
>
        <DashboardHero
          name={userName}
          today={today}
          updatedAt={updatedAt}
          refreshState={refreshState}
          onRefresh={refreshDashboard}
          onRefreshReset={resetRefresh}
        />
</DashWidget>
<DashWidget id="calendar" span={4}>
  <CalendarCard />
</DashWidget>
<DashWidget id="slider" span={6}>
  <SliderCard pills={pendingPills} onPill={openLowStock} kpis={kpiCards} />
</DashWidget>
<DashWidget id="shop" span={12}>
        <ShopFloorCard
          openJobs={data.kpis.activeJobs}
          overdueJobs={data.pending.overdueJobs}
          machines={data.machineStatus.total || 0}
          running={data.machineStatus.runningCount ?? 0}
          idle={data.machineStatus.idleCount ?? 0}
        />
</DashWidget>
<DashWidget id="kpis" span={12}>
        {/* Stat cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {kpiCards.map((c) => (
            <KpiCard key={c.title} {...c} />
          ))}
        </div>

</DashWidget>
        <div className="contents">
<DashWidget id="stock" span={12}>
          <StockRingCard items={stockItems} failed={stockFailed} />
</DashWidget>
<DashWidget id="currency" span={12}>
          <CurrencyCard />
</DashWidget>
<DashWidget id="gate" span={12}>
          <ReorderGateCard items={stockItems} failed={stockFailed} />
</DashWidget>
<DashWidget id="revenue" span={6}>
          <TrendChart data={data.monthly ?? []} />
</DashWidget>
<DashWidget id="po" span={3}>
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
              <SegmentBreakdown
                headline={data.poReviewByRange?.[poRange].totalCount ?? 0}
                caption={`Purchase orders, ${money(data.poReviewByRange?.[poRange].totalValue ?? 0)} total`}
                segments={(data.poReviewByRange?.[poRange].rows ?? []).map((row) => ({
                  label: row.label,
                  value: row.value,
                  color: PO_COLORS[row.label] || BRAND,
                  href: `/purchase-orders?status=${encodeURIComponent(row.label.toLowerCase())}`,
                }))}
              />
            </div>
          </DashboardCard>

</DashWidget>
<DashWidget id="machines" span={3}>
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
            <div className="flex-1 flex flex-col">
              <SegmentBreakdown
                headline={machineTotal}
                caption={`Machines, ${data.machineStatus.runningCount ?? (data.machineStatus.rows.find((r) => r.name === "Running")?.value || 0)} running`}
                segments={data.machineStatus.rows.filter((r) => r.name !== "Total").map((r, i) => ({
                  label: r.name,
                  value: r.value,
                  color: r.color || MACHINE_COLORS[i % MACHINE_COLORS.length],
                  href: "/scheduling",
                }))}
              />
            </div>
          </DashboardCard>
</DashWidget>
        </div>

        {/* Row 2: Recent Activities + Quick Action + Today's Task */}
        <div className="contents">
<DashWidget id="flow" span={12}>
          <SalesPurchaseCard data={data.monthly ?? []} />
</DashWidget>
<DashWidget id="jobs" span={6}>
          <JobsCard />
</DashWidget>
<DashWidget id="team" span={6}>
          <EmployeesCard />
</DashWidget>
<DashWidget id="messages" span={6}>
          <MessagesCard />
</DashWidget>
<DashWidget id="clock" span={6}>
          <ClockCard />
</DashWidget>
<DashWidget id="customers" span={6}>
          <CustomerMapCard />
</DashWidget>
<DashWidget id="season" span={6}>
          <RadarCard />
</DashWidget>
<DashWidget id="invoices" span={6}>
          <InvoicesCard />
</DashWidget>
<DashWidget id="quotes" span={6}>
          <StatusCard />
</DashWidget>
<DashWidget id="ordervalue" span={6}>
          <RevenueCard />
</DashWidget>
<DashWidget id="waves" span={6}>
          <WavesCard />
</DashWidget>
<DashWidget id="due" span={6}>
          <DueSoonCard />
</DashWidget>
<DashWidget id="activity" span={6}>
          <DashboardCard
            title="Recent Activities"
            isEmpty={data.activities.length === 0}
            emptyState={<EmptyState message="No recent activity" subtext="Actions across the system will show up here" />}
            bodyClassName="!items-stretch !justify-between flex-col h-full"
          >
            <ExpandableBox collapsed={300}>
            <RecentActivity items={data.activities} timeLabel={relativeTime} />
            </ExpandableBox>
          </DashboardCard>

</DashWidget>
<DashWidget id="tasks" span={6}>
          <DashboardCard
            title="Today's Tasks & Schedule"
            subtitle={
              `Workflow & scheduled items${lateTaskCount > 0 ? ` · ${lateTaskCount} late` : ""}`
            }
            action={
              <div role="group" aria-label="Task view" className="inline-flex shrink-0 rounded-full bg-gray-100 p-1">
                {([["approvals", "Approvals", workflowTasks.length], ["schedule", "Schedule", data.todayTasks.length]] as const).map(([key, label, count]) => (
                  <button key={key} type="button" aria-pressed={taskTab === key} onClick={() => setTaskTab(key)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${taskTab === key ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"}`}>
                    {label} {count}
                  </button>
                ))}
              </div>
            }
            isEmpty={!workflowLoading && workflowTasks.length === 0 && data.todayTasks.length === 0}
            emptyState={<EmptyState message="No tasks or schedule items right now." subtext="Assigned tasks will appear here" />}
            bodyClassName="!items-stretch !justify-start"
          >
            <div className="flex-1 flex flex-col w-full max-h-[26rem] overflow-y-auto">
              <div hidden={taskTab !== "approvals"}>
              {!workflowLoading && workflowTasks.length === 0 && (
                <p className="py-8 text-center text-sm text-gray-500">No approvals waiting.</p>
              )}
              <WorkflowTaskList
                tasks={workflowTasks.slice(0, 5)}
                loading={workflowLoading}
                canUpdate
                onRefresh={loadWorkflowTasks}
                compact
                emptyMessage=""
              />
              </div>
              {taskTab === "schedule" && data.todayTasks.length === 0 && (
                <p className="py-8 text-center text-sm text-gray-500">Nothing scheduled today.</p>
              )}
              {taskTab === "schedule" && data.todayTasks.length > 0 && (
                <div>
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
                          href = "/invoices";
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
                        href = "/calendar";
                      } else if (titleLower.includes("customer")) {
                        href = entityId ? `/customers/edit/${entityId}` : "/customers";
                      } else if (titleLower.includes("vendor")) {
                        href = entityId ? `/vendors/edit/${entityId}` : "/vendors";
                      }
                      return (
                        <Link
                          key={t.id ?? i}
                          to={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 p-2.5 rounded-xl bg-gray-50 hover:bg-[#FDF4F6] transition-colors"
                        >
                          <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${done ? "text-[#10B981]" : "text-gray-300"}`} />
                          <div className="flex-1 min-w-0">
                            <p className={`text-[13px] font-medium truncate ${done ? "line-through text-gray-400" : "text-gray-800"}`}>{t.title}</p>
                          </div>
                          {t.time && <span className="text-xs text-gray-500 shrink-0">{t.time}</span>}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </DashboardCard>
</DashWidget>
        </div>

        {/* Row 3: Items Arriving to Warehouse + Recent Sale Orders (50% / 50% split) */}
        <div className="contents">
<DashWidget id="heatmap" span={12}>
          <ActivityHeatmapCard />
</DashWidget>
<DashWidget id="reveal" span={12}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { theme: "green" as const, brand: "Latest sale", order: data.recentSalesOrders[0] },
              { theme: "red" as const, brand: "Top recent sale", order: [...data.recentSalesOrders].sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0))[0] },
            ].map(({ theme, brand, order }) => order && (
              <PeelRevealCard
                key={theme}
                theme={theme}
                brand={brand}
                amount={money(order.amount)}
                label={order.customer || "-"}
                code={order.po || "-"}
                href={order.id ? `/sales-orders/edit/${order.id}` : "/sales-orders"}
                hint="Peel for SO number"
              />
            ))}
            {data.arrivingItems[0] && (
              <PeelRevealCard
                theme="blue"
                brand="Incoming stock"
                amount={`${(Number(data.arrivingItems[0].qty) || 0).toLocaleString("en-GB")} qty`}
                label={`${data.arrivingItems[0].vendor} - ${data.arrivingItems[0].item}`}
                code={data.arrivingItems[0].po || "-"}
                href={data.arrivingItems[0].poId ? `/purchase-orders/edit/${data.arrivingItems[0].poId}` : "/purchase-orders"}
                hint="Peel for PO number"
              />
            )}
          </div>
</DashWidget>
<DashWidget id="arriving" span={6}>
          <InsightCard
            title="Items Arriving to Warehouse"
            viewAll="/goods-received"
            unit="qty"
            emptyMessage="No upcoming shipments"
            format={(n) => n.toLocaleString("en-GB")}
            rows={data.arrivingItems.map((r, i) => ({
              key: `${r.poId ?? r.po}-${r.itemId ?? r.item}-${i}`,
              name: r.vendor || "-",
              onNameClick: () => handleOpenVendorPreview(r.vendorId, r.vendor),
              detail: r.item,
              detailHref: r.itemId ? `/items/view/${r.itemId}` : `/items?search=${encodeURIComponent(r.item)}`,
              refNo: r.po || "-",
              refHref: r.poId ? `/purchase-orders/edit/${r.poId}` : `/purchase-orders?search=${encodeURIComponent(r.po)}`,
              date: r.date || "-",
              value: Number(r.qty) || 0,
              status: r.status || "-",
            }))}
          />

</DashWidget>
<DashWidget id="sales" span={6}>
          <InsightCard
            title="Recent Sale Orders"
            viewAll="/sales-orders"
            unit=""
            emptyMessage="No sales orders yet"
            format={(n) => money(n)}
            rows={data.recentSalesOrders.map((r, i) => ({
              key: `${r.id ?? r.po}-${i}`,
              name: r.customer || "-",
              onNameClick: () => handleOpenCustomerPreview(r.customerId, r.customer),
              refNo: r.po || "-",
              refHref: r.id ? `/sales-orders/edit/${r.id}` : `/sales-orders?search=${encodeURIComponent(r.po)}`,
              date: r.date || "-",
              value: Number(String(r.amount).replace(/[^0-9.-]/g, "")) || 0,
              status: r.status || "-",
            }))}
          />
</DashWidget>
        </div>

        {/* Customer Feedback Overview (Figma layout + filters + CSV export + submissions viewer) */}
        {data.feedbackSummary && (
<DashWidget id="feedback" span={12}>
          <CustomerFeedbackOverview
            summary={data.feedbackSummary}
            period={feedbackPeriod}
            onPeriodChange={handleFeedbackPeriodChange}
          />
</DashWidget>
        )}

        <DashWidget id="attention" span={12}>
        {/* Pending pills */}
        <section aria-label="Needs attention">
          <h2 className="mb-2 text-sm font-semibold text-gray-900">Needs attention</h2>
          <AttentionCards
            items={pendingPills}
            onSelect={openLowStock}
          />
        </section>

</DashWidget>
</DashboardBoard>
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