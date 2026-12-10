import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  CloudDownload,
  RefreshCw,
  Edit,
  FileEdit,
  FileText,
  Package,
  Percent,
  PoundSterling,
  Trash2,
} from "lucide-react";
import { Phone, Mail } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { calculateTrendData } from "../../lib/trendUtils";
import { DashboardSidebar } from "../../components/dashboard/DashboardSidebar";
import { DashboardInsightsDrawer } from "../../components/dashboard/DashboardInsightsDrawer";
import { DashboardInsightsTriggerRow } from "../../components/dashboard/DashboardInsightsTriggerRow";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { usePurchaseOrders } from "../../hooks/usePurchaseOrders";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { exportToCsv } from "../../lib/exportCsv";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { PurchaseOrder } from "../../types/purchaseOrder.types";
import { PurchaseOrderCharts } from "./PurchaseOrderCharts";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { computePoPendingSummary } from "../../lib/purchaseOrderReceiving";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../../components/employees/EmployeeHoverCard";
import { XeroLinkedBadge } from "../../components/ui/XeroLinkedBadge";
import { runFetchAllXeroPurchaseOrders } from "../../lib/xeroFetchAll";
import { integrationService } from "../../api/integrationService";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  draft: { bg: "#F3F4F6", text: "#6B7280", dot: "#9CA3AF" },
  pending: { bg: "#FFFBEB", text: "#D97706", dot: "#F59E0B" },
  ordered: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  "partially received": { bg: "#EEF2FF", text: "#4338CA", dot: "#6366F1" },
  received: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  cancelled: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
};

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtK = (n: number) => (n >= 1000 ? `£${(n / 1000).toFixed(1)}k` : `£${n.toLocaleString("en-GB")}`);


export const PurchaseOrderDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialStatusParam = searchParams.get("status")?.toLowerCase() || "all";
  const { loading, error, orders, stats, refetch } = usePurchaseOrders();
  const [activeFilter, setActiveFilter] = useState(initialStatusParam);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const statusParam = searchParams.get("status")?.toLowerCase();
    if (statusParam) {
      setActiveFilter(statusParam);
    }
  }, [searchParams]);

  useEffect(() => {
    const statusParam = searchParams.get("status");
    if (!loading && statusParam) {
      const timer = setTimeout(() => {
        if (tableContainerRef.current) {
          tableContainerRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [loading, searchParams]);
  const [activeSort, setActiveSort] = useState("recent");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
  const [hoveredRowId, setHoveredRowId] = useState<number | null>(null);
  const [fetchingXero, setFetchingXero] = useState(false);
  const [syncingXero, setSyncingXero] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openCard = (id: number) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setHoveredRowId(id);
  };
  const scheduleCloseCard = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHoveredRowId(null), 120);
  };
  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  const handleDelete = (id: number) => {
    showConfirmModal({
      title: "Delete this purchase order?",
      confirmText: "Yes, delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await purchaseOrderService.remove(id);
          showSuccessToast("Purchase order deleted");
          refetch();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete");
        }
      },
    });
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !stats) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-full p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load purchase orders</p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
        </div>
      </DashboardLayout>
    );
  }

  const k = stats.kpis;
  const partialOrders = orders.filter((o) => (o.status || "").toLowerCase() === "partially received");
  const partialWithPending = partialOrders
    .map((po) => ({ po, summary: computePoPendingSummary(po) }))
    .filter((entry) => entry.summary && entry.summary.totalPendingQty > 0);
  const allTrend = calculateTrendData(orders, "createdAt");
  const draftTrend = calculateTrendData(orders, "createdAt", undefined, (o) => ["draft", ""].includes((o.status || "").toLowerCase()));
  const pendingTrend = calculateTrendData(orders, "createdAt", undefined, (o) => ["pending", "open"].includes((o.status || "").toLowerCase()));
  const receivedTrend = calculateTrendData(orders, "createdAt", undefined, (o) => ["received", "completed", "done"].includes((o.status || "").toLowerCase()));
  const cancelledTrend = calculateTrendData(orders, "createdAt", undefined, (o) => ["cancelled", "canceled"].includes((o.status || "").toLowerCase()));

  const statCards: StatCardData[] = [
    { title: "All POs", value: k.total, subtitle: fmtK(k.totalValue), percentage: allTrend.percentage, icon: <FileText className="text-[#A00000] w-[26px] h-[26px]" strokeWidth={2} />, iconBgColor: "bg-[#FDF4F6]", sparklineData: allTrend.sparklineData, sparklineColor: "#A00000", gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]" },
    { title: "Draft", value: k.draft, subtitle: fmtK(k.draftValue), percentage: draftTrend.percentage, icon: <FileEdit className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />, iconBgColor: "bg-[#FFFBEB]", sparklineData: draftTrend.sparklineData, sparklineColor: "#D97706", gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]" },
    { title: "Pending", value: k.pending, subtitle: fmtK(k.pendingValue), percentage: pendingTrend.percentage, icon: <Clock className="text-[#2563EB] w-[26px] h-[26px]" strokeWidth={2} />, iconBgColor: "bg-[#EFF6FF]", sparklineData: pendingTrend.sparklineData, sparklineColor: "#2563EB", gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#dbeafe_0%,_transparent_60%)]" },
    { title: "Received", value: k.received, subtitle: fmtK(k.receivedValue), percentage: receivedTrend.percentage, icon: <CheckCircle2 className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />, iconBgColor: "bg-[#ECFDF5]", sparklineData: receivedTrend.sparklineData, sparklineColor: "#059669", gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#d1fae5_0%,_transparent_60%)]" },
    { title: "Cancelled", value: k.cancelled, subtitle: "—", percentage: cancelledTrend.percentage, icon: <Package className="text-[#6B46C1] w-[26px] h-[26px]" strokeWidth={2} />, iconBgColor: "bg-[#F5F3FA]", sparklineData: cancelledTrend.sparklineData, sparklineColor: "#6B46C1", gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#f3e8ff_0%,_transparent_60%)]" },
  ];

  const columns: ColumnDef<PurchaseOrder>[] = [
    {
      header: "Vendor / Customer",
      className: "w-[230px]",
      cell: (po) => {
        const isBlankPo = po.is_blank_po || (!!po.customerId && !po.vendorId);
        if (isBlankPo) {
          const name = po.customer_name || `Customer #${po.customerId}`;
          const initials = initialsOf(name);
          return (
            <div className="flex items-center space-x-3">
              <div
                className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm"
                style={{ background: "#A00000" }}
              >
                {initials}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-gray-900 truncate">{name}</span>
                  <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#fdecec] text-[#A00000] border border-[#f5c6c6]">
                    Blank PO
                  </span>
                </div>
                <div className="text-xs text-gray-500 truncate">Customer free-issue replacement</div>
              </div>
            </div>
          );
        }

        const v = po.vendor;
        const name = v?.vendorName || "—";
        const vendorId = v?.id ?? po.vendorId ?? null;
        const phone = v?.phoneNo || "—";
        const email = v?.emailAddress || "—";
        const specialty = v?.speciality || "N/A";
        const pp = v?.profilePicture;
        const ppSrc = pp ? (pp.startsWith("http") || pp.startsWith("/") ? pp : `/${pp}`) : null;

        return (
          <div
            className="relative inline-block"
            onMouseEnter={() => vendorId && openCard(po.id)}
            onMouseLeave={scheduleCloseCard}
          >
            <div className="flex items-center space-x-3 cursor-pointer">
              {ppSrc ? (
                <img src={ppSrc} alt={name} className="shrink-0 w-10 h-10 rounded-full object-cover" />
              ) : (
                <div
                  className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm"
                  style={{ background: getAvatarColor(name) }}
                >
                  {initialsOf(name)}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-semibold text-gray-900 truncate">{name}</div>
                <div className="text-xs text-gray-500 truncate">{email}</div>
              </div>
            </div>
            {vendorId && hoveredRowId === po.id && (
              <HoverProfileCard
                name={name}
                initials={initialsOf(name)}
                avatarColor={getAvatarColor(name)}
                profilePicture={pp ?? undefined}
                status={v?.status ?? undefined}
                viewPath={`/vendors/edit/${vendorId}`}
                onMouseEnter={() => openCard(po.id)}
                onMouseLeave={scheduleCloseCard}
                fields={[
                  { label: "Phone", value: phone, icon: <Phone size={12} /> },
                  { label: "Email", value: email, icon: <Mail size={12} /> },
                  { label: "Specialty", value: specialty },
                ]}
              />
            )}
          </div>
        );
      },
    },
    {
      header: "PO Number",
      className: "w-[130px]",
      cell: (po) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-semibold text-[#A00000]">{po.poNumber || `PO-${po.id}`}</span>
          {(po.is_blank_po || (!!po.customerId && !po.vendorId)) && (
            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#fdecec] text-[#A00000] border border-[#f5c6c6]">
              Blank PO
            </span>
          )}
          {po.xeroPoId ? <XeroLinkedBadge /> : null}
        </div>
      ),
    },
    {
      header: "Amount",
      className: "w-[110px]",
      cell: (po) => (
        <span className="font-semibold text-gray-900">
          {po.total != null ? `£${Number(po.total).toLocaleString("en-GB", { minimumFractionDigits: 0 })}` : "—"}
        </span>
      ),
    },
    {
      header: "Status",
      className: "min-w-[170px] whitespace-nowrap",
      cell: (po) => {
        const key = (po.status || "draft").toLowerCase();
        const s = STATUS_STYLE[key] ?? STATUS_STYLE.draft;
        return (
          <div className="whitespace-nowrap">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap" style={{ background: s.bg, color: s.text }}>
              <span className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0" style={{ background: s.dot }} />
              {po.status || "Draft"}
            </span>
            {key === "received" && !po.grnId ? (
              <div className="text-[10px] font-semibold text-amber-600 mt-1 whitespace-nowrap">GRN not filled</div>
            ) : null}
          </div>
        );
      },
    },
    {
      header: "Receiving",
      className: "min-w-[130px] whitespace-nowrap",
      cell: (po) => {
        const summary = computePoPendingSummary(po);
        if (!summary || summary.totalPendingQty <= 0) {
          return <span className="text-xs text-gray-400">—</span>;
        }
        return (
          <div className="text-xs">
            <div className="font-bold text-amber-700">{summary.totalPendingQty} pending</div>
            <div className="text-gray-500">{summary.linesWithPending} line{summary.linesWithPending === 1 ? "" : "s"} left</div>
          </div>
        );
      },
    },
    {
      header: "Raised By",
      className: "w-[150px]",
      cell: (po) => {
        const name = po.created_by_user_name || po.createdByUserName || "";
        const userId = po.createdByUserId;
        if (!name || name === "—") return <span className="text-sm text-gray-400">—</span>;
        return (
          <EmployeeHoverCard
            employee={{
              id: userId && userId > 0 ? userId : undefined,
              name,
              avatarUrl: po.createdByUserAvatarUrl ?? undefined,
              avatarPresetId: po.createdByUserAvatarPresetId ?? undefined,
            }}
          >
            {(display) => (
              <div className="flex items-center gap-2 min-w-0">
                <EmployeeAvatar
                  name={display.name || name}
                  avatarUrl={display.avatarUrl}
                  avatarPresetId={display.avatarPresetId}
                  size="sm"
                />
                <span className="text-sm font-medium text-gray-800 truncate" title={display.name || name}>
                  {display.name || name}
                </span>
              </div>
            )}
          </EmployeeHoverCard>
        );
      },
    },
    {
      header: "Created",
      className: "w-[110px]",
      cell: (po) => <span className="text-gray-600">{fmtDate(po.createdDate || po.createdAt)}</span>,
    },
    {
      header: "Action",
      className: "w-[90px]",
      cell: (po) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={(e) => { e.stopPropagation(); navigate(`/purchase-orders/edit/${po.id}`); }} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"><Edit className="w-4 h-4" /></button>
          <button onClick={(e) => { e.stopPropagation(); handleDelete(po.id); }} className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
        </div>
      ),
    },
  ];

  const insightsPanel = (
    <DashboardSidebar
      embedInDrawer
      className="!w-full !max-w-full !static !top-auto shrink-0"
      todayStats={[
        { label: "Receiving Rate", value: `${stats.performance.fulfillmentRate}%`, icon: <CheckCircle2 className="w-[22px] h-[22px]" />, iconBg: "bg-[#F0FDF4]", iconColor: "text-[#059669]" },
        { label: "Avg PO Value", value: fmtK(stats.performance.avgPoValue), icon: <PoundSterling className="w-[22px] h-[22px]" />, iconBg: "bg-[#FFFBEB]", iconColor: "text-[#D97706]" },
        { label: "Total POs", value: String(k.total), icon: <Percent className="w-[22px] h-[22px]" />, iconBg: "bg-[#EBF4FF]", iconColor: "text-[#2563EB]" },
      ]}
      recentActivity={stats.recentActivity.map((a, i) => ({
        id: i,
        action: a.action,
        company: a.details,
        time: a.time,
        type: "purchase_order",
        href:
          /deleted/i.test(a.action || "") || a.purchaseOrderId == null
            ? undefined
            : `/purchase-orders/edit/${a.purchaseOrderId}`,
      }))}
      topEntitiesTitle="Recent POs"
      topEntities={orders.slice(0, 3).map((po) => ({
        id: po.id,
        name: po.poNumber || `PO-${po.id}`,
        subtitle: po.vendor?.vendorName || "—",
        value: po.total != null ? `£${Number(po.total).toLocaleString("en-GB")}` : "—",
        subvalue: po.status || "Draft",
        href: `/purchase-orders/edit/${po.id}`,
      }))}
    />
  );

  return (
    <DashboardLayout>
      <DashboardInsightsDrawer title="Purchase Order Insights & Activity" panel={insightsPanel}>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
        <div className="w-full min-w-0 flex flex-col gap-6 pb-8">
            <DashboardInsightsTriggerRow />
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 sm:gap-4 lg:gap-5 w-full min-w-0">
              {statCards.map((card, idx) => <StatCard key={idx} {...card} index={idx} />)}
            </div>
            {partialWithPending.length > 0 ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-amber-900">Partially Received — Pending Items</h3>
                    <p className="text-xs text-amber-800 mt-0.5">
                      {partialWithPending.length} purchase order{partialWithPending.length === 1 ? "" : "s"} still have quantities to receive
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 max-h-[560px] overflow-y-auto pr-1">
                  {partialWithPending.map(({ po, summary }) => (
                    <button
                      key={po.id}
                      type="button"
                      onClick={() => navigate(`/purchase-orders/edit/${po.id}`)}
                      className="text-left rounded-xl border border-amber-100 bg-white p-4 hover:border-amber-300 hover:shadow-sm transition-all"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-[#A00000] text-sm">{po.poNumber || `PO-${po.id}`}</div>
                          <div className="text-xs text-gray-500 mt-0.5">{po.vendor?.vendorName || "—"}</div>
                        </div>
                        <span className="shrink-0 text-xs font-bold text-amber-700 bg-amber-100 px-2 py-1 rounded-full">
                          {summary!.totalPendingQty} pending
                        </span>
                      </div>
                      <ul className="mt-3 space-y-1">
                        {summary!.lines.slice(0, 3).map((line) => (
                          <li key={line.poItemId} className="text-[11px] text-gray-600 flex justify-between gap-2">
                            <span className="truncate">{line.itemLabel}</span>
                            <span className="font-semibold text-amber-700 shrink-0">{line.pendingQty} left</span>
                          </li>
                        ))}
                        {summary!.lines.length > 3 ? (
                          <li className="text-[11px] text-gray-400">+{summary!.lines.length - 3} more line(s)</li>
                        ) : null}
                      </ul>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <PurchaseOrderCharts trend={stats.trend} funnel={stats.funnel} orders={orders} />
            <div ref={tableContainerRef} className="scroll-mt-6">
              <DataTable
                title="Purchase Orders"
                description="Manage vendor purchase orders"
                data={orders}
                headerActions={
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={syncingXero || fetchingXero}
                      onClick={async () => {
                        setSyncingXero(true);
                        const toastId = toast.loading("Running Xero PO sync (same as 30‑min cron)…");
                        try {
                          const result = await integrationService.syncXeroPurchaseOrdersNow(false);
                          if (!result?.ok && result?.skipped) {
                            toast.error(result.reason || "PO inbound sync is disabled", { id: toastId });
                            return;
                          }
                          const tenants = result.tenants || [];
                          const synced = tenants.reduce((n, t) => n + (t.synced || 0), 0);
                          const listed = tenants.reduce((n, t) => n + (t.listed || 0), 0);
                          const errors = tenants.reduce((n, t) => n + (t.errors || 0), 0);
                          toast.success(
                            `PO sync done: ${synced} synced of ${listed} listed${errors ? `, ${errors} errors` : ""}`,
                            { id: toastId }
                          );
                          refetch();
                        } catch (err: any) {
                          toast.error(err?.response?.data?.error || err?.message || "PO sync failed", {
                            id: toastId,
                          });
                        } finally {
                          setSyncingXero(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      title="Run the same inbound PO poll as the 30-minute cron, immediately"
                    >
                      <RefreshCw className={`w-4 h-4 ${syncingXero ? "animate-spin" : ""}`} />
                      {syncingXero ? "Syncing…" : "Sync Now"}
                    </button>
                    <button
                      type="button"
                      disabled={fetchingXero || syncingXero}
                      onClick={async () => {
                        setFetchingXero(true);
                        const toastId = toast.loading("Fetching purchase orders from Xero…");
                        try {
                          const result = await runFetchAllXeroPurchaseOrders();
                          toast.success(
                            `Xero POs: ${result.imported} imported, ${result.skipped} skipped (no duplicates), ${result.errors} errors`,
                            { id: toastId }
                          );
                          refetch();
                        } catch (err: any) {
                          toast.error(err?.response?.data?.error || err?.message || "Fetch All POs failed", {
                            id: toastId,
                          });
                        } finally {
                          setFetchingXero(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <CloudDownload className="w-4 h-4" />
                      {fetchingXero ? "Fetching…" : "Fetch All POs"}
                    </button>
                  </div>
                }
                tableMinWidth={1050}
                columns={columns}
                getRowLink={(po) => `/purchase-orders/edit/${po.id}`}
                searchPlaceholder="Search purchase orders..."
                searchPredicate={(po, term) => {
                  const s = term.toLowerCase();
                  return (
                    (po.poNumber?.toLowerCase().includes(s) ?? false) ||
                    (po.vendor?.vendorName?.toLowerCase().includes(s) ?? false)
                  );
                }}
                filterOptions={[
                  { label: "All Statuses", value: "all" },
                  { label: "Draft", value: "draft" },
                  { label: "Pending", value: "pending" },
                  { label: "Ordered", value: "ordered" },
                  { label: "Partially Received", value: "partially received" },
                  { label: "Received", value: "received" },
                  { label: "Cancelled", value: "cancelled" },
                ]}
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
                filterPredicate={(po, f) => {
                  if (!f || f === "all") return true;
                  const target = f.toLowerCase().trim();
                  const s = (po.status || "draft").toLowerCase().trim();
                  if (target === "draft") return s === "draft" || s === "";
                  if (target === "pending") return ["pending", "open", "approved"].includes(s);
                  if (target === "ordered") return s === "ordered" || s === "sent";
                  if (target === "partially received" || target === "partially_received") {
                    return s === "partially received" || s === "partially_received" || s.includes("partial");
                  }
                  if (target === "received") return s === "received" || s === "completed" || s === "done" || s === "closed";
                  if (target === "cancelled" || target === "canceled") return s === "cancelled" || s === "canceled";
                  return s === target;
                }}
                sortOptions={[
                  { label: "Most Recent", value: "recent" },
                  { label: "Oldest", value: "oldest" },
                  { label: "Value High → Low", value: "high_low" },
                ]}
                activeSort={activeSort}
                onSortChange={setActiveSort}
                sortPredicate={(a, b, sortValue) => {
                  if (sortValue === "recent") return new Date(b.createdDate || b.createdAt || 0).getTime() - new Date(a.createdDate || a.createdAt || 0).getTime();
                  if (sortValue === "oldest") return new Date(a.createdDate || a.createdAt || 0).getTime() - new Date(b.createdDate || b.createdAt || 0).getTime();
                  if (sortValue === "high_low") return (Number(b.total) || 0) - (Number(a.total) || 0);
                  return 0;
                }}
                onExport={(rows) =>
                  exportToCsv(`purchase-orders-${new Date().toISOString().slice(0, 10)}`, rows, [
                    { header: "PO Number", value: (po) => po.poNumber },
                    { header: "Vendor", value: (po) => po.vendor?.vendorName || "" },
                    { header: "Status", value: (po) => po.status || "" },
                    { header: "Total", value: (po) => String(po.total ?? "") },
                  ])
                }
                selectable
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                getItemId={(po) => po.id}
                renderBulkActions={(ids, clearSelection) => (
                  <>
                    <button
                      onClick={() => {
                        toast.success(`Moved ${ids.length} Purchase Order(s) to Draft`);
                        clearSelection();
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors"
                    >
                      Move to Draft
                    </button>
                    <button
                      onClick={() => {
                        toast.success(`Moved ${ids.length} Purchase Order(s) to Ordered`);
                        clearSelection();
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors"
                    >
                      Move to Ordered
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Are you sure you want to delete ${ids.length} purchase orders?`)) {
                          toast.success(`Deleted ${ids.length} Purchase Order(s)`);
                          clearSelection();
                        }
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-red-600 font-medium transition-colors"
                    >
                      Delete Selected ({ids.length})
                    </button>
                  </>
                )}
              />
            </div>
        </div>
      </div>
      </DashboardInsightsDrawer>
    </DashboardLayout>
  );
};
