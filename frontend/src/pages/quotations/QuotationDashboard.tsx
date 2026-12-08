import React, { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Phone, Mail } from "lucide-react";
import {
  CheckCircle2,
  Clock,
  Edit,
  FileEdit,
  FileText,
  Percent,
  PoundSterling,
  Send,
  Trash2,
  TrendingUp,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { DashboardSidebar } from "../../components/dashboard/DashboardSidebar";
import { DashboardInsightsDrawer } from "../../components/dashboard/DashboardInsightsDrawer";
import { DashboardInsightsTriggerRow } from "../../components/dashboard/DashboardInsightsTriggerRow";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { useQuotations, bucketOfQuotationStatus } from "../../hooks/useQuotations";
import { quotationService } from "../../api/quotationService";
import { exportToCsv } from "../../lib/exportCsv";
import { getAvatarColor, customerEmblemOf } from "../../lib/tableConfig";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { Quotation } from "../../types/quotation.types";
import { QuotationCharts } from "./QuotationCharts";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../../components/employees/EmployeeHoverCard";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  draft: { bg: "#F3F4F6", text: "#6B7280", dot: "#9CA3AF" },
  ready: { bg: "#F0FDFA", text: "#0D9488", dot: "#14B8A6" },
  submitted: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  sent: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  approved: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  won: { bg: "#D1FAE5", text: "#047857", dot: "#059669" },
  completed: { bg: "#E0E7FF", text: "#4338CA", dot: "#6366F1" },
  pending: { bg: "#FFFBEB", text: "#D97706", dot: "#F59E0B" },
  rejected: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
  lost: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
  declined: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
};

const hasSalesOrder = (q: Quotation) =>
  Boolean(q.sales_order_id || q.salesOrder?.id);

const needsSalesOrderReminder = (q: Quotation) =>
  (q.status || "").toLowerCase() === "won" && !hasSalesOrder(q);

const quotationExpiryDate = (q: Quotation) =>
  q.expiration_date ||
  (q as Quotation & { expirationDate?: string | null }).expirationDate ||
  null;

const fmtDate = (d?: string | null) => {
  if (!d || !String(d).trim()) return "—";
  const normalized = String(d).trim().split("T")[0];
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(normalized)
    ? new Date(`${normalized}T12:00:00`)
    : new Date(d);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
const fmtK = (n: number) => (n >= 1000 ? `£${(n / 1000).toFixed(1)}k` : `£${n.toLocaleString("en-GB")}`);

export const QuotationDashboard: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, error, quotations, stats, refetch } = useQuotations();
  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("recent");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
  const [hoveredRowId, setHoveredRowId] = useState<number | null>(null);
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
    if (location.pathname === "/quotations" || location.pathname === "/quotations/") {
      refetch();
    }
  }, [location.pathname, refetch]);

  const handleDelete = (id: number) => {
    showConfirmModal({
      title: "Delete this quotation?",
      confirmText: "Yes, delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await quotationService.remove(id);
          showSuccessToast("Quotation deleted successfully");
          refetch();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete quotation");
        }
      },
    });
  };

  const handleBulkDelete = (clearSelection: () => void) => {
    showConfirmModal({
      title: `Delete ${selectedIds.length} selected quotation(s)?`,
      confirmText: "Yes, delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await Promise.all(selectedIds.map((id) => quotationService.remove(id)));
          showSuccessToast("Quotations deleted");
          clearSelection();
          refetch();
        } catch {
          toast.error("Some quotations could not be deleted");
        }
      },
    });
  };

  const handleBulkStatus = async (status: string, clearSelection: () => void) => {
    try {
      await Promise.all(selectedIds.map((id) => quotationService.update(id, { status: status.toLowerCase() })));
      showSuccessToast(`Moved to ${status}`);
      clearSelection();
      refetch();
    } catch {
      toast.error("Failed to update some quotations");
    }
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
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load quotations</p>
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
  const ch = stats.kpiChanges;
  const sp = stats.sparklines;
  const statCards: StatCardData[] = [
    {
      title: "All Quotations",
      value: k.total,
      subtitle: fmtK(k.totalValue),
      percentage: ch.total,
      icon: <FileText className="text-[#A00000] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: sp.total,
      sparklineColor: "#A00000",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
    },
    {
      title: "Draft",
      value: k.draft,
      subtitle: fmtK(k.draftValue),
      percentage: ch.draft,
      icon: <FileEdit className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: sp.draft,
      sparklineColor: "#D97706",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
    },
    {
      title: "Submitted",
      value: k.submitted,
      subtitle: fmtK(k.submittedValue),
      percentage: ch.submitted,
      icon: <Send className="text-[#2563EB] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#EFF6FF]",
      sparklineData: sp.submitted,
      sparklineColor: "#2563EB",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#dbeafe_0%,_transparent_60%)]",
    },
    {
      title: "Lost",
      value: k.lost,
      subtitle: fmtK(k.lostValue),
      percentage: ch.lost,
      icon: <XCircle className="text-[#DC2626] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FEF2F2]",
      sparklineData: sp.lost,
      sparklineColor: "#DC2626",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fee2e2_0%,_transparent_60%)]",
    },
    {
      title: "Pending",
      value: k.pending,
      subtitle: fmtK(k.pendingValue),
      percentage: ch.pending,
      icon: <Clock className="text-[#6B46C1] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F5F3FA]",
      sparklineData: sp.pending,
      sparklineColor: "#6B46C1",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#f3e8ff_0%,_transparent_60%)]",
    },
  ];

  const columns: ColumnDef<Quotation>[] = [
    {
      header: "Customer",
      className: "w-[230px]",
      cell: (q) => {
        const name = q.customer?.customerName || q.customer_name || "—";
        const pp = q.customer?.profilePicture;
        const ppSrc = pp ? (pp.startsWith("http") || pp.startsWith("/") ? pp : `/${pp}`) : null;
        const customerId = q.customer?.id ?? q.customer_id ?? null;
        const phone = q.customer_phone || q.customer?.phoneNo || "—";
        const email = q.customer_email || q.customer?.emailAddress || "—";
        const emblem = customerEmblemOf(
          q.customer ?? { customerName: name, industry: (q.customer as unknown as { industry?: string })?.industry }
        );

        return (
          <div
            className="relative inline-block"
            onMouseEnter={() => customerId && openCard(q.id)}
            onMouseLeave={scheduleCloseCard}
          >
            <div className="flex items-center space-x-3 cursor-pointer">
              {ppSrc ? (
                <img src={ppSrc} alt={name} className="shrink-0 w-10 h-10 rounded-full object-cover" />
              ) : (
                <div
                  className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-xs tracking-tight"
                  style={{ background: getAvatarColor(name) }}
                >
                  {emblem}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-semibold text-gray-900 truncate">{name}</div>
                <div className="text-xs text-gray-500 truncate">{email}</div>
              </div>
            </div>

            {customerId && hoveredRowId === q.id && (
              <HoverProfileCard
                name={name}
                initials={emblem}
                avatarColor={getAvatarColor(name)}
                profilePicture={pp ?? undefined}
                status={q.customer?.status ?? undefined}
                viewPath={`/customers/edit/${customerId}`}
                onMouseEnter={() => openCard(q.id)}
                onMouseLeave={scheduleCloseCard}
                fields={[
                  { label: "Phone", value: phone, icon: <Phone size={12} /> },
                  { label: "Email", value: email, icon: <Mail size={12} /> },
                ]}
              />
            )}
          </div>
        );
      },
    },
    {
      header: "Quotation No",
      className: "w-[130px] whitespace-nowrap",
      cell: (q) => <span className="font-semibold text-[#A00000]">{q.quotation_number || "—"}</span>,
    },
    {
      header: "Amount",
      className: "w-[110px] whitespace-nowrap",
      cell: (q) => (
        <span className="font-semibold text-gray-900">
          {q.total_amount != null ? `£${Number(q.total_amount).toLocaleString("en-GB", { minimumFractionDigits: 0 })}` : "—"}
        </span>
      ),
    },
    {
      header: "Owner",
      className: "w-[150px]",
      cell: (q) => {
        const name = q.sales_person;
        if (!name) return <span className="text-sm text-gray-400">—</span>;
        return (
          <EmployeeHoverCard employee={{ name, avatarUrl: q.salesPersonAvatarUrl ?? undefined, avatarPresetId: q.salesPersonAvatarPresetId ?? undefined }}>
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
      header: "Payment",
      className: "w-[110px] whitespace-nowrap",
      cell: (q) => <span className="text-gray-700">{q.payment_terms || "—"}</span>,
    },
    {
      header: "Created",
      className: "w-[110px] whitespace-nowrap",
      cell: (q) => <span className="text-gray-600">{fmtDate(q.createdAt || q.quoted_date)}</span>,
    },
    {
      header: "Expiry",
      className: "w-[110px] whitespace-nowrap",
      cell: (q) => <span className="text-gray-600">{fmtDate(quotationExpiryDate(q))}</span>,
    },
    {
      header: "Status",
      className: "w-[120px] whitespace-nowrap",
      cell: (q) => (
        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold"
            style={{ background: (STATUS_STYLE[(q.status || "draft").toLowerCase()] ?? STATUS_STYLE.draft).bg, color: (STATUS_STYLE[(q.status || "draft").toLowerCase()] ?? STATUS_STYLE.draft).text }}
          >
            <span className="w-1.5 h-1.5 rounded-full mr-1.5" style={{ background: (STATUS_STYLE[(q.status || "draft").toLowerCase()] ?? STATUS_STYLE.draft).dot }} />
            {q.status ? q.status.charAt(0).toUpperCase() + q.status.slice(1) : "Draft"}
          </span>
          {needsSalesOrderReminder(q) && (
            <span
              className="inline-flex text-amber-500"
              title="Sales Order has not yet been created for this quotation."
            >
              <AlertTriangle className="w-4 h-4" />
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Action",
      className: "w-[90px] whitespace-nowrap",
      cell: (q) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => { e.stopPropagation(); navigate(`/quotations/edit/${q.id}`); }}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            title="Edit"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleDelete(q.id); }}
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
          label: "Approval Rate",
          value: `${stats.performance.approvalRate}%`,
          icon: <CheckCircle2 className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#F0FDF4]",
          iconColor: "text-[#059669]",
        },
        {
          label: "Conversion Rate",
          value: `${stats.performance.conversionRate}%`,
          icon: <Percent className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#EBF4FF]",
          iconColor: "text-[#2563EB]",
        },
        {
          label: "Avg Quote Value",
          value: fmtK(stats.performance.avgQuoteValue),
          icon: <PoundSterling className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#FFFBEB]",
          iconColor: "text-[#D97706]",
        },
        {
          label: "Avg Close Time",
          value: `${stats.performance.avgCloseDays} Days`,
          icon: <TrendingUp className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#FEEBF6]",
          iconColor: "text-[#8B008B]",
        },
      ]}
      recentActivity={stats.recentActivity.map((a, i) => ({
        id: i,
        action: a.action,
        company: a.details,
        time: a.time,
        type: "quotation",
        href: (a.action?.includes("Deleted") || a.quotationId == null) ? undefined : `/quotations/edit/${a.quotationId}`,
      }))}
      topEntitiesTitle="Expiring Soon"
      topEntities={stats.expiringSoon.map((e) => ({
        id: e.id,
        name: e.number,
        subtitle: e.customer,
        value: e.amount,
        subvalue: e.daysLeft === 0 ? "Expires Today" : `${e.daysLeft} Days Left`,
        href: `/quotations/edit/${e.id}`,
      }))}
      hideTopEntitiesWhenEmpty
    />
  );

  return (
    <DashboardLayout>
      <DashboardInsightsDrawer title="Quotation Insights & Activity" panel={insightsPanel}>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto overflow-x-hidden">
        <div className="w-full min-w-0 flex flex-col gap-6 pb-8 max-w-full overflow-x-hidden">
            <DashboardInsightsTriggerRow />
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 sm:gap-4 lg:gap-5 w-full min-w-0">
              {statCards.map((card, idx) => (
                <StatCard key={idx} {...card} index={idx} />
              ))}
            </div>

            <QuotationCharts trend={stats.trend} funnel={stats.funnel} />

            <DataTable
              title="Business Manager"
              description="Manage quotations and sales orders"
              data={quotations}
              columns={columns}
              getRowLink={(q) => `/quotations/edit/${q.id}`}
              searchPlaceholder="Search Quotation..."
              searchPredicate={(q, term) => {
                const s = term.toLowerCase();
                return (
                  (q.quotation_number?.toLowerCase().includes(s) ?? false) ||
                  (q.customer?.customerName?.toLowerCase().includes(s) ?? false) ||
                  (q.customer_name?.toLowerCase().includes(s) ?? false) ||
                  (q.customer_email?.toLowerCase().includes(s) ?? false)
                );
              }}
              filterOptions={[
                { label: "All Statuses", value: "all" },
                { label: "Draft", value: "draft" },
                { label: "Ready", value: "ready" },
                { label: "Pending", value: "pending" },
                { label: "Sent", value: "sent" },
                { label: "Approved", value: "approved" },
                { label: "Won", value: "won" },
                { label: "Partially Won", value: "partially won" },
                { label: "Completed", value: "completed" },
                { label: "Rejected", value: "rejected" },
              ]}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              filterPredicate={(q, filterValue) => {
                if (!filterValue || filterValue === "all") return true;
                const st = (q.status || "draft").toLowerCase().replace(/_/g, " ");
                const target = filterValue.toLowerCase().replace(/_/g, " ");
                if (target === "rejected" || target === "lost") {
                  return ["lost", "declined", "rejected"].includes(st) || bucketOfQuotationStatus(st) === "lost";
                }
                if (target === "pending") {
                  return bucketOfQuotationStatus(st) === "pending";
                }
                if (target === "sent" || target === "submitted") {
                  return ["sent", "submitted", "issued"].includes(st) || bucketOfQuotationStatus(st) === "submitted";
                }
                return st === target || st.includes(target) || bucketOfQuotationStatus(st) === target;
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
                if (sortValue === "recent") return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
                if (sortValue === "oldest") return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
                if (sortValue === "high_low") return (Number(b.total_amount) || 0) - (Number(a.total_amount) || 0);
                if (sortValue === "low_high") return (Number(a.total_amount) || 0) - (Number(b.total_amount) || 0);
                return 0;
              }}
              onExport={(rows) =>
                exportToCsv(`quotations-${new Date().toISOString().slice(0, 10)}`, rows, [
                  { header: "Quotation No", value: (q) => q.quotation_number },
                  { header: "Customer", value: (q) => q.customer?.customerName || q.customer_name || "" },
                  { header: "Email", value: (q) => q.customer_email || "" },
                  { header: "Payment Terms", value: (q) => q.payment_terms || "" },
                  { header: "Status", value: (q) => q.status || "" },
                  { header: "Created", value: (q) => fmtDate(q.createdAt) },
                  { header: "Expiry", value: (q) => fmtDate(quotationExpiryDate(q)) },
                  { header: "Total", value: (q) => String(q.total_amount ?? "") },
                ])
              }
              selectable
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              getItemId={(q) => q.id}
              renderBulkActions={(_, clearSelection) => (
                <>
                  <button onClick={() => handleBulkStatus("Draft", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Draft</button>
                  <button onClick={() => handleBulkStatus("Sent", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Submitted</button>
                  <button onClick={() => handleBulkStatus("Approved", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Approved</button>
                  <button onClick={() => handleBulkDelete(clearSelection)} className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-red-600 font-medium transition-colors">Delete</button>
                </>
              )}
            />
        </div>
      </div>
      </DashboardInsightsDrawer>
    </DashboardLayout>
  );
};
