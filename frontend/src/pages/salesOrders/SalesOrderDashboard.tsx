import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  Edit,
  FileEdit,
  FileText,
  Package,
  Percent,
  PoundSterling,
  Trash2,
  Truck,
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
import { useSalesOrders, bucketOf } from "../../hooks/useSalesOrders";
import { salesOrderService } from "../../api/salesOrderService";
import { exportToCsv } from "../../lib/exportCsv";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { SalesOrder } from "../../types/salesOrder.types";
import { SalesOrderCharts } from "./SalesOrderCharts";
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
  draft: { bg: "#F3F4F6", text: "#6B7280", dot: "#9CA3AF" },
  pending: { bg: "#FFFBEB", text: "#D97706", dot: "#F59E0B" },
  "in progress": { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  in_progress: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  completed: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  cancelled: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
};

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtK = (n: number) => (n >= 1000 ? `£${(n / 1000).toFixed(1)}k` : `£${n.toLocaleString("en-GB")}`);


export const SalesOrderDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { loading, error, orders, stats, refetch } = useSalesOrders();
  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("recent");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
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

  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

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

  const handleDelete = (id: number) => {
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
  };

  const handleBulkDelete = (clearSelection: () => void) => {
    showConfirmModal({
      title: `Delete ${selectedIds.length} selected sales order(s)?`,
      confirmText: "Yes, delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await Promise.all(selectedIds.map((id) => salesOrderService.remove(id)));
          showSuccessToast("Sales orders deleted");
          clearSelection();
          refetch();
        } catch {
          toast.error("Some sales orders could not be deleted");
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
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load sales orders</p>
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

  const k = stats.kpis;
  const allTrend = calculateTrendData(orders, "created_at");
  const draftTrend = calculateTrendData(orders, "created_at", undefined, (o) => ["draft", ""].includes((o.status || "").toLowerCase()));
  const pendingTrend = calculateTrendData(orders, "created_at", undefined, (o) => ["pending", "open"].includes((o.status || "").toLowerCase()));
  const inProgressTrend = calculateTrendData(orders, "created_at", undefined, (o) => ["in progress", "in_progress", "active", "processing"].includes((o.status || "").toLowerCase()));
  const completedTrend = calculateTrendData(orders, "created_at", undefined, (o) => ["completed", "closed", "done"].includes((o.status || "").toLowerCase()));

  const statCards: StatCardData[] = [
    {
      title: "All Orders",
      value: k.total,
      subtitle: fmtK(k.totalValue),
      percentage: allTrend.percentage,
      icon: <FileText className="text-[#A00000] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: allTrend.sparklineData,
      sparklineColor: "#A00000",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
    },
    {
      title: "Draft",
      value: k.draft,
      subtitle: fmtK(k.draftValue),
      percentage: draftTrend.percentage,
      icon: <FileEdit className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: draftTrend.sparklineData,
      sparklineColor: "#D97706",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
    },
    {
      title: "Pending",
      value: k.pending,
      subtitle: fmtK(k.pendingValue),
      percentage: pendingTrend.percentage,
      icon: <Clock className="text-[#6B46C1] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F5F3FA]",
      sparklineData: pendingTrend.sparklineData,
      sparklineColor: "#6B46C1",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#f3e8ff_0%,_transparent_60%)]",
    },
    {
      title: "In Progress",
      value: k.inProgress,
      subtitle: fmtK(k.inProgressValue),
      percentage: inProgressTrend.percentage,
      icon: <Package className="text-[#2563EB] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#EFF6FF]",
      sparklineData: inProgressTrend.sparklineData,
      sparklineColor: "#2563EB",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#dbeafe_0%,_transparent_60%)]",
    },
    {
      title: "Completed",
      value: k.completed,
      subtitle: fmtK(k.completedValue),
      percentage: completedTrend.percentage,
      icon: <CheckCircle2 className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#ECFDF5]",
      sparklineData: completedTrend.sparklineData,
      sparklineColor: "#059669",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#d1fae5_0%,_transparent_60%)]",
    },
  ];

  const columns: ColumnDef<SalesOrder>[] = [
    {
      header: "Customer",
      className: "w-[230px]",
      cell: (o) => {
        const name = o.customer?.customerName || o.customer_name || (o.is_blank_so ? "Internal Sub-Assembly" : "—");
        const pp = o.customer?.profilePicture;
        const ppSrc = pp ? (pp.startsWith("http") || pp.startsWith("/") ? pp : `/${pp}`) : null;
        const customerId = o.customer?.id ?? o.customer_id ?? null;
        const phone = o.customer_phone || o.customer?.phoneNo || "—";
        const email = o.customer_email || o.customer?.emailAddress || "—";
        const company = o.customer?.company || "N/A";

        return (
          <div
            className="relative inline-block"
            onMouseEnter={() => customerId && openCard(o.id)}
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
      header: "SO Number",
      className: "w-[130px] whitespace-nowrap",
      cell: (o) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-semibold text-[#A00000]">{o.sales_order_number || `SO-${o.id}`}</span>
          {o.is_blank_so && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-purple-100 text-purple-700 border border-purple-200">
              Blank SO
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Amount",
      className: "w-[110px] whitespace-nowrap",
      cell: (o) => (
        <span className="font-semibold text-gray-900">
          {o.total_amount != null ? `£${Number(o.total_amount).toLocaleString("en-GB", { minimumFractionDigits: 0 })}` : "—"}
        </span>
      ),
    },
    {
      header: "Payment",
      className: "w-[160px] whitespace-nowrap",
      linkable: false,
      cell: (o) => {
        const hasInv = soHasInvoice[o.id] === true;
        const eligible = isSalesOrderInvoiceEligible(o.payment_status);
        const busy = invoiceBusyId === o.id;
        const formattedPayment = (o.payment_status || "—").replace(/_/g, " ");

        if (!hasInv && !eligible) {
          return <span className="text-gray-700 capitalize">{formattedPayment}</span>;
        }

        return (
          <div className="flex flex-col gap-1" onClick={(e) => e.stopPropagation()}>
            <span className="text-gray-900 font-semibold capitalize text-xs">{formattedPayment}</span>
            <button
              type="button"
              disabled={busy}
              className="text-[11px] font-semibold text-[#A00000] hover:underline disabled:opacity-50 text-left"
              onClick={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                setInvoiceBusyId(o.id);
                try {
                  const { invoices, none } = await resolveSalesOrderInvoices(o.id);
                  if (!none && invoices[0]) {
                    setSoHasInvoice((m) => ({ ...m, [o.id]: true }));
                    setInvoicePreview({ id: invoices[0].id, number: invoices[0].invoice_number });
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
      className: "w-[100px] whitespace-nowrap",
      cell: (o) => <span className="text-gray-700 capitalize">{(o.shipped_status || "—").replace(/_/g, " ")}</span>,
    },
    {
      header: "Owner",
      className: "w-[160px]",
      cell: (o) => {
        const name = o.sales_person || "—";
        if (!o.sales_person) {
          return <span className="text-sm text-gray-400">—</span>;
        }
        return (
          <EmployeeHoverCard employee={{ name, avatarUrl: o.salesPersonAvatarUrl ?? undefined, avatarPresetId: o.salesPersonAvatarPresetId ?? undefined }}>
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
      className: "w-[110px] whitespace-nowrap",
      cell: (o) => <span className="text-gray-600">{fmtDate(o.created_at)}</span>,
    },
    {
      header: "Status",
      className: "w-[120px] whitespace-nowrap",
      cell: (o) => {
        const key = (o.status || "draft").toLowerCase();
        const s = STATUS_STYLE[key] ?? STATUS_STYLE.draft;
        const label = o.status ? o.status.charAt(0).toUpperCase() + o.status.slice(1) : "Draft";
        return (
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold"
            style={{ background: s.bg, color: s.text }}
          >
            <span className="w-1.5 h-1.5 rounded-full mr-1.5" style={{ background: s.dot }} />
            {label}
          </span>
        );
      },
    },
    {
      header: "Action",
      className: "w-[90px] whitespace-nowrap",
      cell: (o) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => { e.stopPropagation(); navigate(`/sales-orders/edit/${o.id}`); }}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            title="Edit"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleDelete(o.id); }}
            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
            title="Delete"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const insightsPanel = (
    <DashboardSidebar
      embedInDrawer
      className="!w-full !max-w-full !static !top-auto shrink-0"
      todayStats={[
        {
          label: "Fulfillment Rate",
          value: `${stats.performance.fulfillmentRate}%`,
          icon: <CheckCircle2 className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#F0FDF4]",
          iconColor: "text-[#059669]",
        },
        {
          label: "Paid Rate",
          value: `${stats.performance.paidRate}%`,
          icon: <Percent className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#EBF4FF]",
          iconColor: "text-[#2563EB]",
        },
        {
          label: "Avg Order Value",
          value: fmtK(stats.performance.avgOrderValue),
          icon: <PoundSterling className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#FFFBEB]",
          iconColor: "text-[#D97706]",
        },
        {
          label: "Shipped Rate",
          value: `${stats.performance.shippedRate}%`,
          icon: <Truck className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#FEEBF6]",
          iconColor: "text-[#8B008B]",
        },
      ]}
      recentActivity={stats.recentActivity.map((a, i) => {
        const isDeleted = a.action?.toLowerCase().includes("deleted") || a.action?.toLowerCase().includes("remove");
        let soId = a.salesOrderId;
        if (!soId && !isDeleted) {
          const found = orders.find(
            (o) =>
              o.sales_order_number === a.details ||
              `SO-${o.id}` === a.details ||
              a.details?.includes(o.sales_order_number || "")
          );
          if (found) soId = found.id;
        }
        return {
          id: i,
          action: a.action,
          company: a.details,
          time: a.time,
          type: "sales_order",
          href: !isDeleted && soId != null ? `/sales-orders/edit/${soId}` : undefined,
        };
      })}
      topEntitiesTitle="Recent Orders"
      topEntities={orders.slice(0, 3).map((o) => ({
        id: o.id,
        name: o.sales_order_number || `SO-${o.id}`,
        subtitle: o.customer?.customerName || o.customer_name || "—",
        value: o.total_amount != null ? `£${Number(o.total_amount).toLocaleString("en-GB")}` : "—",
        subvalue: o.status || "Draft",
        href: `/sales-orders/edit/${o.id}`,
      }))}
    />
  );

  return (
    <DashboardLayout>
      <DashboardInsightsDrawer title="Sales Order Insights & Activity" panel={insightsPanel}>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
        <div className="w-full min-w-0 flex flex-col gap-6 pb-8">
            <DashboardInsightsTriggerRow />
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 sm:gap-4 lg:gap-5 w-full min-w-0">
              {statCards.map((card, idx) => (
                <StatCard key={idx} {...card} index={idx} />
              ))}
            </div>

            <SalesOrderCharts trend={stats.trend} funnel={stats.funnel} orders={orders} />

            <DataTable
              title="Sales Orders"
              description="Manage customer sales orders"
              data={orders}
              columns={columns}
              getRowLink={(o) => `/sales-orders/edit/${o.id}`}
              searchPlaceholder="Search sales orders..."
              searchPredicate={(o, term) => {
                const s = term.toLowerCase();
                return (
                  (o.sales_order_number?.toLowerCase().includes(s) ?? false) ||
                  (o.customer?.customerName?.toLowerCase().includes(s) ?? false) ||
                  (o.customer_name?.toLowerCase().includes(s) ?? false) ||
                  (o.customer_email?.toLowerCase().includes(s) ?? false) ||
                  (o.customer_po?.toLowerCase().includes(s) ?? false)
                );
              }}
              filterOptions={[
                { label: "All Statuses", value: "all" },
                { label: "Draft", value: "draft" },
                { label: "Pending", value: "pending" },
                { label: "In Progress", value: "in progress" },
                { label: "Completed", value: "completed" },
                { label: "Cancelled", value: "cancelled" },
              ]}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              filterPredicate={(o, filterValue) => {
                if (!filterValue || filterValue === "all") return true;
                return bucketOf(o.status) === bucketOf(filterValue);
              }}
              sortOptions={[
                { label: "Most Recent", value: "recent" },
                { label: "Oldest", value: "oldest" },
                { label: "Value High → Low", value: "high_low" },
                { label: "Value Low → High", value: "low_high" },
              ]}
              activeSort={activeSort}
              onSortChange={setActiveSort}
              sortPredicate={(a, b, sortValue) => {
                if (sortValue === "recent") return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
                if (sortValue === "oldest") return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
                if (sortValue === "high_low") return (Number(b.total_amount) || 0) - (Number(a.total_amount) || 0);
                if (sortValue === "low_high") return (Number(a.total_amount) || 0) - (Number(b.total_amount) || 0);
                return 0;
              }}
              onExport={(rows) =>
                exportToCsv(`sales-orders-${new Date().toISOString().slice(0, 10)}`, rows, [
                  { header: "SO Number", value: (o) => o.sales_order_number },
                  { header: "Customer", value: (o) => o.customer?.customerName || o.customer_name || "" },
                  { header: "Email", value: (o) => o.customer_email || "" },
                  { header: "Payment", value: (o) => o.payment_status || "" },
                  { header: "Shipped", value: (o) => o.shipped_status || "" },
                  { header: "Status", value: (o) => o.status || "" },
                  { header: "Created", value: (o) => fmtDate(o.created_at) },
                  { header: "Total", value: (o) => String(o.total_amount ?? "") },
                ])
              }
              selectable
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              getItemId={(o) => o.id}
              renderBulkActions={(_, clearSelection) => (
                <button
                  onClick={() => handleBulkDelete(clearSelection)}
                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-red-600 font-medium transition-colors"
                >
                  Delete
                </button>
              )}
            />
        </div>
      </div>
      </DashboardInsightsDrawer>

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
