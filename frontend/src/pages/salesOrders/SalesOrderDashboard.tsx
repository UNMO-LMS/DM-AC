import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, FileText, Pencil, Trash2, Phone, Mail } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementTableColumn,
  type ManagementStatusOption,
} from "../../components/dashboard/ManagementListShell";
import {
  OrderAnalyticsOverview,
  type MonthlyTrendPoint,
} from "../../components/dashboard/OrderAnalyticsOverview";
import { calculateTrendData } from "../../lib/trendUtils";
import { useSalesOrders, bucketOf } from "../../hooks/useSalesOrders";
import { salesOrderService } from "../../api/salesOrderService";
// Revert Export to order-level CSV: use exportSalesOrdersOrderLevelCsv from "./salesOrderLegacyOrderLevelExport"
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { SalesOrder } from "../../types/salesOrder.types";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../../components/employees/EmployeeHoverCard";
import {
  createInvoiceFromPaidSalesOrder,
  isSalesOrderInvoiceEligible,
  resolveSalesOrderInvoices,
} from "../../lib/salesOrderInvoiceActions";
import { InvoicePreviewModal } from "../invoices/InvoicePreviewModal";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  draft: { bg: "#F1F5F9", text: "#64748B", dot: "#94A3B8" },
  pending: { bg: "#FEF3C7", text: "#B45309", dot: "#D97706" },
  "in progress": { bg: "#FEE2E2", text: "#B91C1C", dot: "#DC2626" },
  in_progress: { bg: "#FEE2E2", text: "#B91C1C", dot: "#DC2626" },
  completed: { bg: "#DCFCE7", text: "#15803D", dot: "#16A34A" },
  cancelled: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
};

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Draft", value: "draft" },
  { label: "Pending", value: "pending" },
  { label: "In Progress", value: "in progress" },
  { label: "Completed", value: "completed" },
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
  return `£${n.toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function buildMonthlyOrderTrend(orders: SalesOrder[]): MonthlyTrendPoint[] {
  const now = new Date();
  const points: MonthlyTrendPoint[] = [];
  for (let offset = 11; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const count = orders.filter((o) => {
      if (!o.created_at) return false;
      const t = new Date(o.created_at);
      return !Number.isNaN(t.getTime()) && t.getFullYear() === y && t.getMonth() === m;
    }).length;
    points.push({ month: MONTH_NAMES[m], count });
  }
  return points;
}

const formatLabel = (raw?: string | null, fallback = "—") => {
  if (!raw) return fallback;
  return String(raw)
    .replace(/_/g, " ")
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
};

export const SalesOrderDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { loading, error, orders, stats, refetch } = useSalesOrders();
  const [activeFilter, setActiveFilter] = useState("all");
  const [hoveredRowId, setHoveredRowId] = useState<number | null>(null);
  const [invoicePreview, setInvoicePreview] = useState<{ id: number; number: string | null } | null>(null);
  const [invoiceBusyId, setInvoiceBusyId] = useState<number | null>(null);
  const [soHasInvoice, setSoHasInvoice] = useState<Record<number, boolean>>({});
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => {
    const orderIds = orders.map((o) => o.id);
    if (!orderIds.length) return;
    let cancelled = false;
    (async () => {
      try {
        const { invoiceService } = await import("../../api/invoiceService");
        const all = await invoiceService.list({});
        if (cancelled) return;
        const map: Record<number, boolean> = {};
        for (const id of orderIds) map[id] = false;
        for (const inv of all) {
          if (inv.sales_order_id && orderIds.includes(inv.sales_order_id)) {
            map[inv.sales_order_id] = true;
          }
        }
        setSoHasInvoice(map);
      } catch {
        /* optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orders]);

  const handleDelete = useCallback(
    (id: number) => {
      showConfirmModal({
        title: "Delete this sales order?",
        confirmText: "Yes, delete",
        cancelText: "Cancel",
        type: "danger",
        onConfirm: async () => {
          try {
            await salesOrderService.remove(id);
            showSuccessToast("Sales order deleted successfully");
            refetch();
          } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to delete sales order");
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
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      ),
    [orders]
  );

  const monthlyTrend = useMemo(() => buildMonthlyOrderTrend(orders), [orders]);

  const searchPredicate = useCallback((o: SalesOrder, term: string) => {
    const s = term.toLowerCase();
    return (
      (o.sales_order_number?.toLowerCase().includes(s) ?? false) ||
      (o.customer?.customerName?.toLowerCase().includes(s) ?? false) ||
      (o.customer_name?.toLowerCase().includes(s) ?? false) ||
      (o.customer_email?.toLowerCase().includes(s) ?? false) ||
      (o.customer_po?.toLowerCase().includes(s) ?? false) ||
      (o.sales_person?.toLowerCase().includes(s) ?? false)
    );
  }, []);

  const statusPredicate = useCallback((o: SalesOrder, filterValue: string) => {
    if (!filterValue || filterValue === "all") return true;
    return bucketOf(o.status) === bucketOf(filterValue);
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
            Could not load sales orders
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
  const allTrend = calculateTrendData(orders, "created_at");
  const pendingTrend = calculateTrendData(orders, "created_at", undefined, (o) =>
    ["pending", "open"].includes((o.status || "").toLowerCase())
  );

  const columns: ManagementTableColumn<SalesOrder>[] = [
    {
      header: "SO Number",
      sortValue: (o) => o.sales_order_number || `SO-${o.id}`,
      className: "w-[130px] whitespace-nowrap",
      cell: (o) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-semibold text-[#9E0000] text-[13px]">
            {o.sales_order_number || `SO-${o.id}`}
          </span>
          {o.is_blank_so && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-purple-100 text-purple-700 border border-purple-200">
              Blank SO
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Customer",
      sortValue: (o) => o.customer?.customerName || o.customer_name || "",
      className: "min-w-[220px]",
      cell: (o) => {
        const name =
          o.customer?.customerName ||
          o.customer_name ||
          (o.is_blank_so ? "Internal Sub-Assembly" : "—");
        const pp = o.customer?.profilePicture;
        const ppSrc = pp ? (pp.startsWith("http") || pp.startsWith("/") ? pp : `/${pp}`) : null;
        const customerId = o.customer?.id ?? o.customer_id ?? null;
        const phone = o.customer_phone || o.customer?.phoneNo || "—";
        const email = o.customer_email || o.customer?.emailAddress || "—";
        const company = o.customer?.company || "N/A";

        return (
          <div
            className="relative inline-block max-w-[260px]"
            onMouseEnter={() => customerId && openCard(o.id)}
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
                  className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px] tracking-tight"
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

            {customerId && hoveredRowId === o.id && (
              <HoverProfileCard
                name={name}
                initials={initialsOf(name)}
                avatarColor={getAvatarColor(name)}
                profilePicture={pp ?? undefined}
                status={o.customer?.status ?? undefined}
                viewPath={`/customers/edit/${customerId}`}
                onMouseEnter={() => openCard(o.id)}
                onMouseLeave={scheduleCloseCard}
                fields={[
                  { label: "Phone", value: phone, icon: <Phone size={12} /> },
                  { label: "Email", value: email, icon: <Mail size={12} /> },
                  { label: "Company", value: company },
                ]}
              />
            )}
          </div>
        );
      },
    },
    {
      header: "Amount",
      sortValue: (o) => Number(o.total_amount ?? 0),
      className: "w-[115px] whitespace-nowrap",
      cell: (o) => (
        <span className="text-[13px] font-medium text-gray-800 tabular-nums">
          {fmtAmount(o.total_amount)}
        </span>
      ),
    },
    {
      header: "Payment",
      sortValue: (o) => String(o.payment_status || "unpaid"),
      className: "w-[135px] whitespace-nowrap",
      cell: (o) => {
        const hasInv = soHasInvoice[o.id] === true;
        const eligible = isSalesOrderInvoiceEligible(o.payment_status);
        const busy = invoiceBusyId === o.id;
        const formattedPayment = formatLabel(o.payment_status, "Unpaid");

        if (!hasInv && !eligible) {
          return <span className="text-[13px] text-gray-600">{formattedPayment}</span>;
        }

        return (
          <div className="flex flex-col leading-tight" onClick={(e) => e.stopPropagation()}>
            <span className="text-[12.5px] font-semibold text-gray-800">
              {formattedPayment}
            </span>
            <button
              type="button"
              disabled={busy}
              className="text-[11px] font-semibold text-[#9E0000] hover:underline disabled:opacity-50 text-left mt-0.5 cursor-pointer"
              onClick={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                setInvoiceBusyId(o.id);
                try {
                  const { invoices, none } = await resolveSalesOrderInvoices(o.id);
                  if (!none && invoices[0]) {
                    setSoHasInvoice((m) => ({ ...m, [o.id]: true }));
                    setInvoicePreview({
                      id: invoices[0].id,
                      number: invoices[0].invoice_number,
                    });
                    return;
                  }
                  if (hasInv) {
                    toast.error("Invoice not found for this sales order");
                    return;
                  }
                  const inv = await createInvoiceFromPaidSalesOrder(o.id);
                  if (inv) {
                    setSoHasInvoice((m) => ({ ...m, [o.id]: true }));
                    setInvoicePreview({ id: inv.id, number: inv.invoice_number });
                  }
                } catch (err: any) {
                  toast.error(err?.message || "Failed to open invoice");
                } finally {
                  setInvoiceBusyId(null);
                }
              }}
            >
              {busy ? "…" : hasInv ? "View Invoice" : "Create Invoice"}
            </button>
          </div>
        );
      },
    },
    {
      header: "Shipped",
      sortValue: (o) => String(o.shipped_status || "not shipped"),
      className: "w-[125px] whitespace-nowrap",
      cell: (o) => (
        <span className="text-[13px] text-gray-600">
          {formatLabel(o.shipped_status, "Not Shipped")}
        </span>
      ),
    },
    {
      header: "Invoice",
      className: "w-[120px] whitespace-nowrap",
      cell: (o) => {
        const payLower = String(o.payment_status || "").toLowerCase();
        const invoiced =
          soHasInvoice[o.id] === true ||
          payLower.includes("invoice") ||
          payLower === "paid" ||
          payLower.includes("partially_raised") ||
          payLower.includes("partially raised");
        const partial =
          payLower.includes("partial") && !payLower.includes("paid");
        return (
          <span className="text-[13px] text-gray-600">
            {partial ? "Partially Invoiced" : invoiced ? "Invoiced" : "Not Invoiced"}
          </span>
        );
      },
    },
    {
      header: "Owner",
      sortValue: (o) => o.sales_person || "",
      className: "w-[165px]",
      cell: (o) => {
        const name = o.sales_person;
        if (!name) return <span className="text-[13px] text-gray-400">—</span>;
        return (
          <EmployeeHoverCard
            employee={{
              name,
              avatarUrl: o.salesPersonAvatarUrl ?? undefined,
              avatarPresetId: o.salesPersonAvatarPresetId ?? undefined,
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
                    className="text-[13px] font-medium text-[#111827] truncate"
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
      header: "Created",
      sortValue: (o) => new Date(o.created_at || 0).getTime(),
      className: "w-[115px] whitespace-nowrap",
      cell: (o) => (
        <span className="text-[13px] text-gray-700">{fmtDate(o.created_at)}</span>
      ),
    },
    {
      header: "Status",
      sortValue: (o) => String(o.status || "draft"),
      className: "w-[130px] whitespace-nowrap",
      cell: (o) => {
        const key = (o.status || "draft").toLowerCase().replace(/_/g, " ");
        const s = STATUS_STYLE[key] ?? STATUS_STYLE.draft;
        return (
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
            style={{ background: s.bg, color: s.text }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
              style={{ background: s.dot }}
            />
            {formatLabel(o.status, "Draft")}
          </span>
        );
      },
    },
    {
      header: "Action",
      className: "w-[90px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (o) => (
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/sales-orders/edit/${o.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Edit"
            aria-label="Edit sales order"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(o.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            title="Delete"
            aria-label="Delete sales order"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title="Sales Orders"
        subtitle="Manage customer sales orders"
        primaryActionLabel="+ Sales Order"
        onPrimaryAction={() => navigate("/sales-orders/add")}
        onExport={async (rows) => {
          if (!rows.length) {
            toast.error("No sales orders to export");
            return;
          }
          try {
            const orderIds = rows.map((o) => o.id);
            await salesOrderService.downloadJobMonitoringExport(orderIds);
            showSuccessToast("Export downloaded");
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Export failed");
          }
        }}
        customTopSection={
          <OrderAnalyticsOverview
            activeFilter={activeFilter}
            onSelectFilter={(id) => setActiveFilter(id)}
            leftCards={[
              {
                id: "all",
                label: "All Orders",
                count: k.total,
                amount: fmtK(k.totalValue),
                changePercent: allTrend.percentage,
                icon: <FileText className="w-5 h-5" />,
                accentColor: "#15803D",
                activeBg: "#15803D",
              },
              {
                id: "pending",
                label: "Pending",
                count: k.pending,
                amount: fmtK(k.pendingValue),
                changePercent: pendingTrend.percentage,
                icon: <Clock className="w-5 h-5" />,
                accentColor: "#9E0000",
                activeBg: "#9E0000",
              },
            ]}
            funnelTitle="Fulfillment Funnel"
            funnelTotalCount={k.total}
            funnelTotalValueLabel="Total Value"
            funnelTotalValue={fmtK(k.totalValue)}
            funnelStages={[
              { id: "draft", label: "Draft", count: k.draft, color: "#D1D5DB" },
              { id: "pending", label: "Pending", count: k.pending, color: "#C15200" },
              {
                id: "in progress",
                label: "In Progress",
                count: k.inProgress,
                color: "#9E0000",
              },
              {
                id: "completed",
                label: "Completed",
                count: k.completed,
                color: "#27AE60",
              },
            ]}
            trendTitle="Sales Order Trend"
            trendSubtitle="Monthly order activity"
            trendPoints={monthlyTrend}
          />
        }
        searchPlaceholder="Search sales orders..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedOrders}
        columns={columns}
        getRowKey={(o) => o.id}
        getRowLink={(o) => `/sales-orders/edit/${o.id}`}
        ledgerStyle
        emptyTitle="No sales orders found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />

      {invoicePreview && (
        <InvoicePreviewModal
          invoiceId={invoicePreview.id}
          invoiceNumber={invoicePreview.number}
          onClose={() => setInvoicePreview(null)}
        />
      )}
    </DashboardLayout>
  );
};
