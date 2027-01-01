import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Phone, Mail, Pencil, Trash2, AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementTableColumn,
  type ManagementStatusOption,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { useQuotations, bucketOfQuotationStatus } from "../../hooks/useQuotations";
import { quotationService } from "../../api/quotationService";
import { exportToCsv } from "../../lib/exportCsv";
import { getAvatarColor, customerEmblemOf } from "../../lib/tableConfig";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { Quotation } from "../../types/quotation.types";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../../components/employees/EmployeeHoverCard";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  draft: { bg: "#F3E8FF", text: "#9333EA", dot: "#A855F7" },
  ready: { bg: "#F0FDFA", text: "#0D9488", dot: "#14B8A6" },
  submitted: { bg: "#FFF7ED", text: "#C26D1F", dot: "#EA580C" },
  sent: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  approved: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  won: { bg: "#DCFCE7", text: "#15803D", dot: "#16A34A" },
  "partially won": { bg: "#E0F2FE", text: "#0369A1", dot: "#0284C7" },
  completed: { bg: "#E0E7FF", text: "#4338CA", dot: "#6366F1" },
  pending: { bg: "#FEF9C3", text: "#A16207", dot: "#CA8A04" },
  rejected: { bg: "#FEE2E2", text: "#DC2626", dot: "#EF4444" },
  lost: { bg: "#FEE2E2", text: "#DC2626", dot: "#EF4444" },
  declined: { bg: "#FEE2E2", text: "#DC2626", dot: "#EF4444" },
};

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Draft", value: "draft" },
  { label: "Submitted", value: "submitted" },
  { label: "Pending", value: "pending" },
  { label: "Won", value: "won" },
  { label: "Partially Won", value: "partially won" },
  { label: "Approved", value: "approved" },
  { label: "Ready", value: "ready" },
  { label: "Completed", value: "completed" },
  { label: "Lost", value: "lost" },
];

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
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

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

const formatPriorityLabel = (raw?: string | null) => {
  const p = String(raw || "").trim();
  if (!p) return "Moderate";
  if (p.toLowerCase() === "medium") return "Moderate";
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
};

const formatStatusLabel = (raw?: string | null) => {
  const s = String(raw || "Draft").trim().replace(/_/g, " ");
  return s
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
};

export const QuotationDashboard: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, error, quotations, stats, refetch } = useQuotations();
  const [activeFilter, setActiveFilter] = useState("all");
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

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    []
  );

  useEffect(() => {
    if (location.pathname === "/quotations" || location.pathname === "/quotations/") {
      refetch();
    }
  }, [location.pathname, refetch]);

  const handleDelete = useCallback(
    (id: number) => {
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
    },
    [refetch]
  );

  const sortedQuotations = useMemo(
    () =>
      [...quotations].sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      ),
    [quotations]
  );

  const searchPredicate = useCallback((q: Quotation, term: string) => {
    const s = term.toLowerCase();
    return (
      (q.quotation_number?.toLowerCase().includes(s) ?? false) ||
      (q.customer?.customerName?.toLowerCase().includes(s) ?? false) ||
      (q.customer_name?.toLowerCase().includes(s) ?? false) ||
      (q.customer_email?.toLowerCase().includes(s) ?? false) ||
      (q.sales_person?.toLowerCase().includes(s) ?? false) ||
      (q.payment_terms?.toLowerCase().includes(s) ?? false)
    );
  }, []);

  const statusPredicate = useCallback((q: Quotation, filterValue: string) => {
    if (!filterValue || filterValue === "all") return true;
    const st = (q.status || "draft").toLowerCase().replace(/_/g, " ");
    const target = filterValue.toLowerCase().replace(/_/g, " ");
    if (target === "rejected" || target === "lost") {
      return (
        ["lost", "declined", "rejected"].includes(st) ||
        bucketOfQuotationStatus(st) === "lost"
      );
    }
    if (target === "pending") {
      return bucketOfQuotationStatus(st) === "pending";
    }
    if (target === "sent" || target === "submitted") {
      return (
        ["sent", "submitted", "issued"].includes(st) ||
        bucketOfQuotationStatus(st) === "submitted"
      );
    }
    return st === target || st.includes(target) || bucketOfQuotationStatus(st) === target;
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
            Could not load quotations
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
  const ch = stats.kpiChanges;
  const sp = stats.sparklines;

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Quotations",
      count: k.total,
      amount: fmtK(k.totalValue),
      changePercent: ch.total,
      sparklineData: sp.total,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "draft",
      label: "Draft",
      count: k.draft,
      amount: fmtK(k.draftValue),
      changePercent: ch.draft,
      sparklineData: sp.draft,
      accentColor: "#8B2CF5",
      activeBackground: "linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)",
    },
    {
      id: "submitted",
      label: "Submitted",
      count: k.submitted,
      amount: fmtK(k.submittedValue),
      changePercent: ch.submitted,
      sparklineData: sp.submitted,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "lost",
      label: "Lost",
      count: k.lost,
      amount: fmtK(k.lostValue),
      changePercent: ch.lost,
      sparklineData: sp.lost,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
    {
      id: "pending",
      label: "Pending",
      count: k.pending,
      amount: fmtK(k.pendingValue),
      changePercent: ch.pending,
      sparklineData: sp.pending,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
  ];

  const columns: ManagementTableColumn<Quotation>[] = [
    {
      header: "Quotation No",
      className: "w-[130px] whitespace-nowrap",
      cell: (q) => (
        <div className="leading-tight">
          <div className="font-semibold text-[#9E0000] text-[13px]">
            {q.quotation_number || "—"}
          </div>
          <div className="text-[11px] text-gray-400 mt-0.5">
            {formatPriorityLabel(q.priority)}
          </div>
        </div>
      ),
    },
    {
      header: "Customer",
      className: "min-w-[210px]",
      cell: (q) => {
        const name = q.customer?.customerName || q.customer_name || "—";
        const pp = q.customer?.profilePicture;
        const ppSrc = pp ? (pp.startsWith("http") || pp.startsWith("/") ? pp : `/${pp}`) : null;
        const customerId = q.customer?.id ?? q.customer_id ?? null;
        const phone = q.customer_phone || q.customer?.phoneNo || "—";
        const email = q.customer_email || q.customer?.emailAddress || "—";
        const emblem = customerEmblemOf(
          q.customer ?? {
            customerName: name,
            industry: (q.customer as unknown as { industry?: string })?.industry,
          }
        );

        return (
          <div
            className="relative inline-block max-w-[260px]"
            onMouseEnter={() => customerId && openCard(q.id)}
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
                  {emblem}
                </span>
              )}
              <div className="min-w-0 leading-tight">
                <div className="font-semibold text-[#111827] text-[13px] truncate">
                  {name}
                </div>
                <div className="text-[11px] text-gray-400 truncate mt-0.5">{email}</div>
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
      header: "Owner",
      className: "w-[170px]",
      cell: (q) => {
        const name = q.sales_person;
        if (!name) return <span className="text-[13px] text-gray-400">—</span>;
        return (
          <EmployeeHoverCard
            employee={{
              name,
              avatarUrl: q.salesPersonAvatarUrl ?? undefined,
              avatarPresetId: q.salesPersonAvatarPresetId ?? undefined,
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
      className: "w-[125px] whitespace-nowrap",
      cell: (q) => (
        <span className="text-[13px] font-medium text-gray-700 tabular-nums">
          {fmtAmount(q.total_amount)}
        </span>
      ),
    },
    {
      header: "Payment",
      className: "w-[125px] whitespace-nowrap",
      cell: (q) => (
        <span className="text-[13px] text-gray-600">{q.payment_terms || "—"}</span>
      ),
    },
    {
      header: "Created",
      className: "w-[120px] whitespace-nowrap",
      cell: (q) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(q.createdAt || q.quoted_date)}
        </span>
      ),
    },
    {
      header: "Expiry",
      className: "w-[120px] whitespace-nowrap",
      cell: (q) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(quotationExpiryDate(q))}
        </span>
      ),
    },
    {
      header: "Status",
      className: "w-[130px] whitespace-nowrap",
      cell: (q) => {
        const key = (q.status || "draft").toLowerCase().replace(/_/g, " ");
        const style = STATUS_STYLE[key] ?? STATUS_STYLE.draft;
        return (
          <div className="flex items-center gap-1.5">
            <span
              className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
              style={{ background: style.bg, color: style.text }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
                style={{ background: style.dot }}
              />
              {formatStatusLabel(q.status)}
            </span>
            {needsSalesOrderReminder(q) && (
              <span
                className="inline-flex text-amber-500"
                title="Sales Order has not yet been created for this quotation."
              >
                <AlertTriangle className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
        );
      },
    },
    {
      header: "Action",
      className: "w-[92px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (q) => (
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(q.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            title="Delete"
            aria-label="Delete quotation"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/quotations/edit/${q.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Edit"
            aria-label="Edit quotation"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title="Quotation Management"
        primaryActionLabel="New Quote"
        onPrimaryAction={() => navigate("/quotations/add")}
        onExport={(rows) =>
          exportToCsv(`quotations-${new Date().toISOString().slice(0, 10)}`, rows, [
            { header: "Quotation No", value: (q) => q.quotation_number },
            {
              header: "Customer",
              value: (q) => q.customer?.customerName || q.customer_name || "",
            },
            { header: "Email", value: (q) => q.customer_email || "" },
            { header: "Owner", value: (q) => q.sales_person || "" },
            { header: "Payment Terms", value: (q) => q.payment_terms || "" },
            { header: "Status", value: (q) => q.status || "" },
            { header: "Created", value: (q) => fmtDate(q.createdAt || q.quoted_date) },
            { header: "Expiry", value: (q) => fmtDate(quotationExpiryDate(q)) },
            { header: "Total", value: (q) => String(q.total_amount ?? "") },
          ])
        }
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => setActiveFilter(id)}
        searchPlaceholder="Search Quotation..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedQuotations}
        columns={columns}
        getRowKey={(q) => q.id}
        getRowLink={(q) => `/quotations/edit/${q.id}`}
        pageSize={12}
        emptyTitle="No quotations found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />
    </DashboardLayout>
  );
};
