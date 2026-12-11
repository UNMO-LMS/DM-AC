import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, Mail, Pencil, Phone, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { calculateTrendData } from "../../lib/trendUtils";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { EntityPreviewModal } from "../../components/modals/EntityPreviewModal";
import { CustomerLinkedItemsDirectory } from "../../components/customers/CustomerLinkedItemsDirectory";
import { useCustomers } from "../../hooks/useCustomers";
import type { Customer } from "../../types/customer.types";
import { exportToCsv } from "../../lib/exportCsv";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { MiniProgressRecorder } from "../../components/ui/MiniProgressRecorder";
import { calculateCustomerProgress } from "../../utils/progress";
import { getAvatarColor, customerEmblemOf } from "../../lib/tableConfig";

/* Kept for Status column (currently hidden)
const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  active: { bg: "#DCFCE7", text: "#15803D", dot: "#16A34A" },
  pending: { bg: "#FEF3C7", text: "#B45309", dot: "#D97706" },
  draft: { bg: "#F3E8FF", text: "#9333EA", dot: "#A855F7" },
  inactive: { bg: "#FEE2E2", text: "#DC2626", dot: "#EF4444" },
};
*/

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Active", value: "active" },
  { label: "Pending", value: "pending" },
  { label: "Inactive", value: "inactive" },
  { label: "New This Month", value: "new_this_month" },
];

function exportCustomersCsv(rows: Customer[]) {
  exportToCsv(`customers-${new Date().toISOString().slice(0, 10)}`, rows, [
    { header: "Customer Name", value: (c) => c.customerName },
    { header: "Contact Number", value: (c) => c.phoneNo },
    { header: "Payment Details", value: (c) => c.paymentTerms },
    { header: "Shipping Details", value: (c) => c.shippingMethod },
    { header: "Address", value: (c) => c.billingAddress || c.address },
    { header: "Email", value: (c) => c.emailAddress },
    { header: "Keyword", value: (c) => c.industry },
    { header: "Status", value: (c) => c.status },
    { header: "Shipping Address", value: (c) => c.shippingAddress },
  ]);
}

const isCreatedThisMonth = (iso?: string | null) => {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
};

export const CustomerDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { loading, error, stats: statsData, customers, refetch } = useCustomers();
  const [previewCustomerId, setPreviewCustomerId] = useState<number | null>(null);
  const [activeFilter, setActiveFilter] = useState("all");
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const previewId = searchParams.get("preview");
    if (previewId) setPreviewCustomerId(Number(previewId));
  }, [searchParams]);

  const openCard = (id: number) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setHoveredId(id);
  };
  const scheduleCloseCard = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHoveredId(null), 120);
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
        title: "Are you sure you want to delete this customer?",
        confirmText: "Yes, delete",
        cancelText: "Cancel",
        type: "danger",
        onConfirm: async () => {
          try {
            const res = await fetch("/api/customers/bulk-action", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ids: [id], action: "delete" }),
            });
            const data = await res.json();
            if (res.ok) {
              if (data.skippedDetails && data.skippedDetails.length > 0) {
                const details = data.skippedDetails[0];
                const soCount = details.salesOrders?.length || 0;
                const qCount = details.quotations?.length || 0;
                const poCount = details.purchaseOrders?.length || 0;

                const parts: string[] = [];
                if (soCount > 0) parts.push(`${soCount} Sales Order${soCount === 1 ? "" : "s"}`);
                if (qCount > 0) parts.push(`${qCount} Quotation${qCount === 1 ? "" : "s"}`);
                if (poCount > 0) {
                  parts.push(`${poCount} Purchase Order${poCount === 1 ? "" : "s"}`);
                }

                const reason =
                  parts.length === 0
                    ? "linked records"
                    : parts.length === 1
                      ? parts[0]
                      : parts.length === 2
                        ? `${parts[0]} and ${parts[1]}`
                        : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;

                showConfirmModal({
                  title: "Cannot Delete Customer",
                  message: `${details.customerName} cannot be deleted because it is linked to ${reason}. Please remove these links first.`,
                  type: "warning",
                  hideCancel: true,
                  confirmText: "Okay",
                  onConfirm: () => {},
                });
              } else {
                showSuccessToast(data.message || "Customer deleted successfully!");
              }
              refetch();
            } else {
              toast.error(data.message || "Failed to delete customer");
            }
          } catch (err) {
            console.error(err);
            toast.error("Failed to delete customer");
          }
        },
      });
    },
    [refetch]
  );

  const sortedCustomers = useMemo(
    () =>
      [...customers].sort((a, b) =>
        (a.customerName || "").localeCompare(b.customerName || "")
      ),
    [customers]
  );

  const searchPredicate = useCallback((c: Customer, term: string) => {
    const s = term.toLowerCase().trim();
    const cleanS = s.replace(/^#|^cust-?/i, "");
    const idMatch =
      String(c.id).includes(s) ||
      (cleanS !== "" && String(c.id).includes(cleanS)) ||
      `cust-${c.id}`.toLowerCase().includes(s) ||
      `#${c.id}`.includes(s) ||
      (c.customerCode && String(c.customerCode).toLowerCase().includes(s));
    return (
      Boolean(idMatch) ||
      (c.customerName?.toLowerCase().includes(s) ?? false) ||
      (c.emailAddress?.toLowerCase().includes(s) ?? false) ||
      (c.phoneNo?.toLowerCase().includes(s) ?? false) ||
      (c.industry?.toLowerCase().includes(s) ?? false) ||
      (c.billingAddress?.toLowerCase().includes(s) ?? false) ||
      (c.shippingAddress?.toLowerCase().includes(s) ?? false) ||
      (c.address?.toLowerCase().includes(s) ?? false)
    );
  }, []);

  const statusPredicate = useCallback((c: Customer, filterValue: string) => {
    if (!filterValue || filterValue === "all") return true;
    if (filterValue === "new_this_month") return isCreatedThisMonth(c.createdAt);
    return (c.status || "").toLowerCase() === filterValue.toLowerCase();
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

  if (error || !statsData) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex flex-col items-center justify-center h-full min-h-[60vh] p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">
            Could not load customers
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

  const totalCount = customers.length || statsData.kpis.totalCustomers;
  const activeCount = customers.filter(
    (c) => (c.status || "").toLowerCase() === "active"
  ).length;
  const pendingCount = customers.filter(
    (c) => (c.status || "").toLowerCase() === "pending"
  ).length;
  const inactiveCount = customers.filter(
    (c) => (c.status || "").toLowerCase() === "inactive"
  ).length;

  const pendingTrend = calculateTrendData(customers, "createdAt", undefined, (c) =>
    (c.status || "").toLowerCase() === "pending"
  );
  const inactiveTrend = calculateTrendData(customers, "createdAt", undefined, (c) =>
    (c.status || "").toLowerCase() === "inactive"
  );

  const revenueDisplay =
    Number(statsData.kpis.totalRevenue) > 0
      ? `£${(Number(statsData.kpis.totalRevenue) / 1000).toLocaleString("en-GB", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })}k`
      : "£0";

  const pctOfTotal = (n: number) =>
    totalCount > 0 ? `${Math.round((n / totalCount) * 100)}% of total` : "0% of total";

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Customers",
      count: statsData.kpis.totalCustomers,
      amount: revenueDisplay,
      changePercent: statsData.kpiChanges?.totalCustomers || "0%",
      sparklineData: statsData.sparklines?.totalCustomers || [],
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "new_this_month",
      label: "New This Month",
      count: statsData.kpis.newThisMonth,
      amount: "vs last month",
      changePercent: statsData.kpiChanges?.newThisMonth || "0%",
      sparklineData: statsData.sparklines?.newThisMonth || [],
      accentColor: "#8B2CF5",
      activeBackground: "linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)",
    },
    {
      id: "pending",
      label: "Pending",
      count: pendingCount,
      amount: pctOfTotal(pendingCount),
      changePercent: pendingTrend.percentage,
      sparklineData: pendingTrend.sparklineData,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "inactive",
      label: "Inactive",
      count: inactiveCount,
      amount: pctOfTotal(inactiveCount),
      changePercent: inactiveTrend.percentage,
      sparklineData: inactiveTrend.sparklineData,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
    {
      id: "active",
      label: "Active",
      count: activeCount,
      amount: pctOfTotal(activeCount),
      changePercent: statsData.kpiChanges?.activeMembers || "0%",
      sparklineData: statsData.sparklines?.activeMembers || [],
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
  ];

  const columns: ManagementTableColumn<Customer>[] = [
    {
      header: "Customer",
      className: "min-w-[230px]",
      cell: (c) => {
        const pp = c.profilePicture;
        const ppSrc = pp
          ? pp.startsWith("http") || pp.startsWith("/")
            ? pp
            : `/${pp}`
          : null;
        return (
          <div
            className="relative inline-block max-w-[270px]"
            onMouseEnter={() => openCard(c.id)}
            onMouseLeave={scheduleCloseCard}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {ppSrc ? (
                <img
                  src={ppSrc}
                  alt={c.customerName}
                  className="shrink-0 w-7 h-7 rounded-full object-cover border border-gray-100"
                />
              ) : (
                <span
                  className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px] tracking-tight"
                  style={{ background: getAvatarColor(c.customerName) }}
                >
                  {customerEmblemOf(c)}
                </span>
              )}
              <div className="min-w-0 leading-tight">
                <div
                  className="font-semibold text-[#111827] text-[13px] truncate"
                  title={c.customerName}
                >
                  {c.customerName}
                </div>
                <div
                  className="text-[11px] text-gray-400 truncate mt-0.5"
                  title={c.emailAddress || c.phoneNo || "—"}
                >
                  {c.emailAddress || c.phoneNo || "—"}
                </div>
              </div>
            </div>

            {hoveredId === c.id && (
              <HoverProfileCard
                name={c.customerName}
                initials={customerEmblemOf(c)}
                avatarColor={getAvatarColor(c.customerName)}
                profilePicture={c.profilePicture}
                status={c.status ?? undefined}
                viewPath={`/customers/?preview=${c.id}`}
                onMouseEnter={() => openCard(c.id)}
                onMouseLeave={scheduleCloseCard}
                fields={[
                  { label: "Phone", value: c.phoneNo, icon: <Phone size={12} /> },
                  { label: "Email", value: c.emailAddress, icon: <Mail size={12} /> },
                ]}
              />
            )}
          </div>
        );
      },
    },
    {
      header: "Contact",
      className: "w-[190px]",
      cell: (c) => (
        <div className="min-w-0 max-w-[180px] leading-tight">
          <div className="font-semibold text-[#111827] text-[13px] truncate">
            {c.phoneNo || "N/A"}
          </div>
          <div className="text-[11px] text-gray-400 truncate mt-0.5">
            {c.emailAddress || "N/A"}
          </div>
        </div>
      ),
    },
    {
      header: "Payment",
      className: "w-[125px] whitespace-nowrap",
      cell: (c) => (
        <span className="text-[13px] text-gray-700">{c.paymentTerms || "N/A"}</span>
      ),
    },
    {
      header: "Shipping",
      className: "w-[135px]",
      cell: (c) => (
        <div className="text-[13px] text-gray-600 truncate max-w-[130px]" title={c.shippingMethod || "N/A"}>
          {c.shippingMethod || "N/A"}
        </div>
      ),
    },
    {
      header: "Address",
      className: "w-[185px]",
      cell: (c) => {
        const addr = c.billingAddress || c.shippingAddress || c.address || "N/A";
        return (
          <div className="text-[13px] text-gray-600 truncate max-w-[175px]" title={addr}>
            {addr}
          </div>
        );
      },
    },
    {
      header: "Profile Completion",
      className: "w-[155px]",
      cell: (c) => {
        const progress = calculateCustomerProgress(c);
        return (
          <MiniProgressRecorder
            percentage={progress.percentage}
            missingFields={progress.missingFields}
          />
        );
      },
    },
    /* Status column hidden per request — uncomment to restore
    {
      header: "Status",
      className: "w-[120px] whitespace-nowrap",
      cell: (c) => {
        const key = (c.status || "inactive").toLowerCase();
        const s = STATUS_STYLE[key] ?? STATUS_STYLE.inactive;
        return (
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
            style={{ background: s.bg, color: s.text }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
              style={{ background: s.dot }}
            />
            {c.status || "Inactive"}
          </span>
        );
      },
    },
    */
    {
      header: "Action",
      className: "w-[116px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (c) => (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPreviewCustomerId(c.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Preview"
            aria-label="Preview customer"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(c.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            title="Delete"
            aria-label="Delete customer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/customers/edit/${c.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Edit"
            aria-label="Edit customer"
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
        title="Customer Management"
        primaryActionLabel="New Customer"
        onPrimaryAction={() => navigate("/customers/add")}
        onExport={(rows) => exportCustomersCsv(rows)}
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => setActiveFilter(id)}
        searchPlaceholder="Search Customer..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedCustomers}
        columns={columns}
        getRowKey={(c) => c.id}
        onRowClick={(c) => setPreviewCustomerId(c.id)}
        pageSize={12}
        emptyTitle="No customers found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />

      {previewCustomerId && (
        <EntityPreviewModal
          entityId={previewCustomerId}
          entityName="Customer"
          onClose={() => {
            setPreviewCustomerId(null);
            searchParams.delete("preview");
            setSearchParams(searchParams);
          }}
          onEdit={() => {
            setPreviewCustomerId(null);
            searchParams.delete("preview");
            setSearchParams(searchParams);
            navigate(`/customers/edit/${previewCustomerId}`);
          }}
          editUrl={`/customers/edit/${previewCustomerId}`}
          fetchUrl={`/api/customers/${previewCustomerId}`}
          dataKey="customer"
          topFields={[
            { label: "Customer Name", key: "customerName" },
            { label: "Phone Number", key: "phoneNo" },
            { label: "Email", key: "emailAddress" },
            { label: "Shipping Method", key: "shippingMethod" },
            { label: "Customer Keyword", key: "industry" },
          ]}
          bottomFields={[
            { label: "Billing Address", key: "billingAddress" },
            { label: "Shipping Address", key: "shippingAddress" },
            { label: "Payment Terms", key: "paymentTerms" },
            { label: "Notes", key: "notes" },
          ]}
          extraContent={
            <CustomerLinkedItemsDirectory customerId={previewCustomerId} compact />
          }
        />
      )}
    </DashboardLayout>
  );
};
