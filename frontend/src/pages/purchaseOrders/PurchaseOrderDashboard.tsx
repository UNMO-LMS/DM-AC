import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  CloudDownload,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { calculateTrendData } from "../../lib/trendUtils";
import { usePurchaseOrders } from "../../hooks/usePurchaseOrders";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { exportToCsv } from "../../lib/exportCsv";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { PurchaseOrder } from "../../types/purchaseOrder.types";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { computePoPendingSummary } from "../../lib/purchaseOrderReceiving";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../../components/employees/EmployeeHoverCard";
import { XeroLinkedBadge } from "../../components/ui/XeroLinkedBadge";
import { runFetchAllXeroPurchaseOrders } from "../../lib/xeroFetchAll";
import { integrationService } from "../../api/integrationService";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  draft: { bg: "#F3E8FF", text: "#9333EA", dot: "#A855F7" },
  pending: { bg: "#FEF3C7", text: "#B45309", dot: "#D97706" },
  ordered: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  sent: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  "partially received": { bg: "#E0E7FF", text: "#4338CA", dot: "#6366F1" },
  received: { bg: "#DCFCE7", text: "#15803D", dot: "#16A34A" },
  cancelled: { bg: "#FEE2E2", text: "#DC2626", dot: "#EF4444" },
};

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Draft", value: "draft" },
  { label: "Pending", value: "pending" },
  { label: "Ordered", value: "ordered" },
  { label: "Partially Received", value: "partially received" },
  { label: "Received", value: "received" },
  { label: "Cancelled", value: "cancelled" },
];

const fmtDate = (d?: string | null) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

const fmtK = (n: number) =>
  n >= 1000
    ? `£${(n / 1000).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}k`
    : `£${Math.round(n).toLocaleString("en-GB")}`;

const fmtAmount = (val?: number | string | null) => {
  if (val == null || val === "") return "—";
  const n = Number(val);
  if (!Number.isFinite(n)) return "—";
  return `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const PurchaseOrderDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialStatusParam = searchParams.get("status")?.toLowerCase() || "all";
  const { loading, error, orders, stats, refetch } = usePurchaseOrders();
  const [activeFilter, setActiveFilter] = useState(initialStatusParam);
  const [hoveredRowId, setHoveredRowId] = useState<number | null>(null);
  const [fetchingXero, setFetchingXero] = useState(false);
  const [syncingXero, setSyncingXero] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const statusParam = searchParams.get("status")?.toLowerCase();
    if (statusParam) setActiveFilter(statusParam);
  }, [searchParams]);

  const openCard = (id: number) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setHoveredRowId(id);
  };
  const scheduleCloseCard = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHoveredRowId(null), 120);
  };
  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    []
  );

  const handleDelete = useCallback(
    (id: number) => {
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
    },
    [refetch]
  );

  const sortedOrders = useMemo(
    () =>
      [...orders].sort(
        (a, b) =>
          new Date(b.createdDate || b.createdAt || 0).getTime() -
          new Date(a.createdDate || a.createdAt || 0).getTime()
      ),
    [orders]
  );

  const searchPredicate = useCallback((po: PurchaseOrder, term: string) => {
    const s = term.toLowerCase();
    return (
      (po.poNumber?.toLowerCase().includes(s) ?? false) ||
      (po.vendor?.vendorName?.toLowerCase().includes(s) ?? false) ||
      (po.customer_name?.toLowerCase().includes(s) ?? false) ||
      ((po.created_by_user_name || po.createdByUserName)?.toLowerCase().includes(s) ?? false)
    );
  }, []);

  const statusPredicate = useCallback((po: PurchaseOrder, f: string) => {
    if (!f || f === "all") return true;
    const target = f.toLowerCase().trim();
    const s = (po.status || "draft").toLowerCase().trim();
    if (target === "draft") return s === "draft" || s === "";
    if (target === "pending") return ["pending", "open", "approved"].includes(s);
    if (target === "ordered") return s === "ordered" || s === "sent";
    if (target === "partially received" || target === "partially_received") {
      return s === "partially received" || s === "partially_received" || s.includes("partial");
    }
    if (target === "received") {
      return s === "received" || s === "completed" || s === "done" || s === "closed";
    }
    if (target === "cancelled" || target === "canceled") {
      return s === "cancelled" || s === "canceled";
    }
    return s === target;
  }, []);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full min-h-[60vh] p-12">
          <div className="animate-spin rounded-full h-11 w-11 border-b-2 border-[#9E0000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !stats) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex flex-col items-center justify-center h-full min-h-[60vh] p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">
            Could not load purchase orders
          </p>
          <p className="text-sm text-gray-500 mb-6">{error || "Unknown error"}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-[#9E0000] text-white rounded-lg text-sm font-semibold hover:bg-[#820000] cursor-pointer"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const k = stats.kpis;
  const allTrend = calculateTrendData(orders, "createdAt");
  const draftTrend = calculateTrendData(orders, "createdAt", undefined, (o) =>
    ["draft", ""].includes((o.status || "").toLowerCase())
  );
  const pendingTrend = calculateTrendData(orders, "createdAt", undefined, (o) =>
    ["pending", "open", "approved"].includes((o.status || "").toLowerCase())
  );
  const receivedTrend = calculateTrendData(orders, "createdAt", undefined, (o) =>
    ["received", "completed", "done"].includes((o.status || "").toLowerCase())
  );
  const cancelledTrend = calculateTrendData(orders, "createdAt", undefined, (o) =>
    ["cancelled", "canceled"].includes((o.status || "").toLowerCase())
  );

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Purchase Orders",
      count: k.total,
      amount: fmtK(k.totalValue),
      changePercent: allTrend.percentage,
      sparklineData: allTrend.sparklineData,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "draft",
      label: "Draft",
      count: k.draft,
      amount: fmtK(k.draftValue),
      changePercent: draftTrend.percentage,
      sparklineData: draftTrend.sparklineData,
      accentColor: "#8B2CF5",
      activeBackground: "linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)",
    },
    {
      id: "pending",
      label: "Pending",
      count: k.pending,
      amount: fmtK(k.pendingValue),
      changePercent: pendingTrend.percentage,
      sparklineData: pendingTrend.sparklineData,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "cancelled",
      label: "Cancelled",
      count: k.cancelled,
      amount: "—",
      changePercent: cancelledTrend.percentage,
      sparklineData: cancelledTrend.sparklineData,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
    {
      id: "received",
      label: "Received",
      count: k.received,
      amount: fmtK(k.receivedValue),
      changePercent: receivedTrend.percentage,
      sparklineData: receivedTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
  ];

  const columns: ManagementTableColumn<PurchaseOrder>[] = [
    {
      header: "PO Number",
      className: "w-[145px] whitespace-nowrap",
      cell: (po) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-semibold text-[#9E0000] text-[13px]">
            {po.poNumber || `PO-${po.id}`}
          </span>
          {(po.is_blank_po || (!!po.customerId && !po.vendorId)) && (
            <span className="inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#fdecec] text-[#9E0000] border border-[#f5c6c6]">
              Blank PO
            </span>
          )}
          {po.xeroPoId ? <XeroLinkedBadge /> : null}
        </div>
      ),
    },
    {
      header: "Vendor / Customer",
      className: "min-w-[220px]",
      cell: (po) => {
        const isBlankPo = po.is_blank_po || (!!po.customerId && !po.vendorId);
        if (isBlankPo) {
          const name = po.customer_name || `Customer #${po.customerId}`;
          return (
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px]"
                style={{ background: "#9E0000" }}
              >
                {initialsOf(name)}
              </span>
              <div className="min-w-0 leading-tight">
                <div className="font-semibold text-[#111827] text-[13px] truncate">
                  {name}
                </div>
                <div className="text-[11px] text-gray-400 truncate mt-0.5">
                  Customer free-issue replacement
                </div>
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
        const ppSrc = pp
          ? pp.startsWith("http") || pp.startsWith("/")
            ? pp
            : `/${pp}`
          : null;

        return (
          <div
            className="relative inline-block max-w-[260px]"
            onMouseEnter={() => vendorId && openCard(po.id)}
            onMouseLeave={scheduleCloseCard}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {ppSrc ? (
                <img
                  src={ppSrc}
                  alt={name}
                  className="shrink-0 w-7 h-7 rounded-full object-cover"
                />
              ) : (
                <span
                  className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px]"
                  style={{ background: getAvatarColor(name) }}
                >
                  {initialsOf(name)}
                </span>
              )}
              <div className="min-w-0 leading-tight">
                <div className="font-semibold text-[#111827] text-[13px] truncate">
                  {name}
                </div>
                <div className="text-[11px] text-gray-400 truncate mt-0.5">{email}</div>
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
      header: "Raised By",
      className: "w-[170px]",
      cell: (po) => {
        const name = po.created_by_user_name || po.createdByUserName || "";
        const userId = po.createdByUserId;
        if (!name || name === "—") return <span className="text-[13px] text-gray-400">—</span>;
        return (
          <EmployeeHoverCard
            employee={{
              id: userId && userId > 0 ? userId : undefined,
              name,
              avatarUrl: po.createdByUserAvatarUrl ?? undefined,
              avatarPresetId: po.createdByUserAvatarPresetId ?? undefined,
            }}
          >
            {(display) => {
              const label = display.name || name;
              return (
                <div className="flex items-center gap-2.5 min-w-0">
                  <EmployeeAvatar
                    name={label}
                    avatarUrl={display.avatarUrl}
                    avatarPresetId={display.avatarPresetId}
                    size="sm"
                  />
                  <span
                    className="text-[13px] font-semibold text-[#111827] truncate"
                    title={label}
                  >
                    {label}
                  </span>
                </div>
              );
            }}
          </EmployeeHoverCard>
        );
      },
    },
    {
      header: "Amount",
      className: "w-[120px] whitespace-nowrap",
      cell: (po) => (
        <span className="text-[13px] font-medium text-gray-700 tabular-nums">
          {fmtAmount(po.total)}
        </span>
      ),
    },
    {
      header: "Receiving",
      className: "w-[130px] whitespace-nowrap",
      cell: (po) => {
        const summary = computePoPendingSummary(po);
        if (!summary || summary.totalPendingQty <= 0) {
          return <span className="text-[12.5px] text-gray-400">—</span>;
        }
        return (
          <div className="leading-tight">
            <div className="text-[12px] font-semibold text-amber-700">
              {summary.totalPendingQty} pending
            </div>
            <div className="text-[11px] text-gray-400">
              {summary.linesWithPending} line{summary.linesWithPending === 1 ? "" : "s"} left
            </div>
          </div>
        );
      },
    },
    {
      header: "Created",
      className: "w-[120px] whitespace-nowrap",
      cell: (po) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(po.createdDate || po.createdAt)}
        </span>
      ),
    },
    {
      header: "Status",
      className: "w-[155px] whitespace-nowrap",
      cell: (po) => {
        const key = (po.status || "draft").toLowerCase();
        const s = STATUS_STYLE[key] ?? STATUS_STYLE.draft;
        return (
          <div>
            <span
              className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold whitespace-nowrap"
              style={{ background: s.bg, color: s.text }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
                style={{ background: s.dot }}
              />
              {po.status || "Draft"}
            </span>
            {key === "received" && !po.grnId ? (
              <div className="text-[10px] font-semibold text-amber-600 mt-0.5">
                GRN not filled
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      header: "Action",
      className: "w-[92px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (po) => (
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(po.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            title="Delete"
            aria-label="Delete purchase order"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/purchase-orders/edit/${po.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Edit"
            aria-label="Edit purchase order"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const xeroActions = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={syncingXero || fetchingXero}
        onClick={async () => {
          setSyncingXero(true);
          const toastId = toast.loading("Running Xero PO sync…");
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
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-gray-200 text-[12.5px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 disabled:opacity-50 transition-colors cursor-pointer"
        title="Run inbound Xero PO sync"
      >
        <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${syncingXero ? "animate-spin" : ""}`} />
        <span className="hidden sm:inline">{syncingXero ? "Syncing…" : "Sync Now"}</span>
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
              `Xero POs: ${result.imported} imported, ${result.skipped} skipped, ${result.errors} errors`,
              { id: toastId }
            );
            refetch();
          } catch (err: any) {
            toast.error(
              err?.response?.data?.error || err?.message || "Fetch All POs failed",
              { id: toastId }
            );
          } finally {
            setFetchingXero(false);
          }
        }}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-gray-200 text-[12.5px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 disabled:opacity-50 transition-colors cursor-pointer"
      >
        <CloudDownload className="w-3.5 h-3.5 text-gray-500" />
        <span className="hidden md:inline">{fetchingXero ? "Fetching…" : "Fetch All POs"}</span>
      </button>
    </div>
  );

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title="Purchase Order Management"
        primaryActionLabel="New PO"
        onPrimaryAction={() => navigate("/purchase-orders/add")}
        headerExtra={xeroActions}
        onExport={(rows) =>
          exportToCsv(`purchase-orders-${new Date().toISOString().slice(0, 10)}`, rows, [
            { header: "PO Number", value: (po) => po.poNumber || `PO-${po.id}` },
            {
              header: "Vendor / Customer",
              value: (po) => po.vendor?.vendorName || po.customer_name || "",
            },
            {
              header: "Raised By",
              value: (po) => po.created_by_user_name || po.createdByUserName || "",
            },
            { header: "Status", value: (po) => po.status || "" },
            { header: "Created", value: (po) => fmtDate(po.createdDate || po.createdAt) },
            { header: "Total", value: (po) => String(po.total ?? "") },
          ])
        }
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => setActiveFilter(id)}
        searchPlaceholder="Search Purchase Order..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedOrders}
        columns={columns}
        getRowKey={(po) => po.id}
        getRowLink={(po) => `/purchase-orders/edit/${po.id}`}
        pageSize={12}
        emptyTitle="No purchase orders found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />
    </DashboardLayout>
  );
};
