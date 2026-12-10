import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";

import { Users, Building2, Activity, TrendingUp, Eye, Trash2, Edit, UserPlus, ShoppingBag, MoreHorizontal, Phone, Mail, Clock } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCardGrid, type StatCardData } from "../../components/dashboard/StatCards";
import { DashboardCharts } from "../../components/dashboard/DashboardCharts";
import { DashboardSidebar } from "../../components/dashboard/DashboardSidebar";
import { DashboardInsightsDrawer } from "../../components/dashboard/DashboardInsightsDrawer";
import { DashboardInsightsTriggerRow } from "../../components/dashboard/DashboardInsightsTriggerRow";
import toast from "react-hot-toast";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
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

const StatusBadge = ({ status, fallbackLabel }: { status: string | undefined; fallbackLabel: string }) => {
  const st = (status || fallbackLabel || "Pending").toLowerCase();
  const isActive = st === "active";
  const isPending = st === "pending";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
        isActive
          ? "bg-[#EAF5F0] text-[#059669]"
          : isPending
          ? "bg-amber-50 text-amber-700 border border-amber-200"
          : "bg-gray-100 text-gray-600"
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
          isActive ? "bg-[#059669]" : isPending ? "bg-amber-500" : "bg-gray-500"
        }`}
      />
      {status || fallbackLabel}
    </span>
  );
};

const CustomerRowActions = ({ customer, onPreview, onDelete }: { customer: any; onPreview: (id: number) => void; onDelete: (id: number) => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="flex items-center justify-end space-x-2 relative" ref={dropdownRef}>
      <button
        onClick={() => onPreview(customer.id)}
        className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors"
      >
        <Eye className="w-4 h-4" />
      </button>
      <button
        onClick={() => onDelete(customer.id)}
        className="p-1.5 text-gray-400 hover:text-red-600 transition-colors"
      >
        <Trash2 className="w-4 h-4" />
      </button>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="p-1.5 text-gray-400 hover:text-gray-900 transition-colors"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1 w-36 bg-white rounded-xl shadow-lg border border-gray-100 z-50 py-1 flex flex-col">
          <Link
            to={`/customers/edit/${customer.id}`}
            className="px-4 py-2 text-[13px] font-medium text-gray-700 hover:bg-gray-50 text-left flex items-center"
            onClick={() => setIsOpen(false)}
          >
            <Edit className="w-3.5 h-3.5 mr-2" /> Edit Details
          </Link>
        </div>
      )}
    </div>
  );
};

export const CustomerDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { loading, error, stats: statsData, customers, refetch } = useCustomers();
  const [previewCustomerId, setPreviewCustomerId] = useState<number | null>(null);

  useEffect(() => {
    const previewId = searchParams.get('preview');
    if (previewId) {
      setPreviewCustomerId(Number(previewId));
    }
  }, [searchParams]);

  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("alphabetical");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openCard = (id: number) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setHoveredId(id);
  };
  const scheduleCloseCard = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHoveredId(null), 120);
  };
  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  const handleBulkAction = async (action: string, clearSelection: () => void) => {
    try {
      const res = await fetch("/api/customers/bulk-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, action })
      });
      const data = await res.json();
      if (res.ok) {
        if (data.message && data.message.includes("Skipped")) {
          toast.error(data.message, { duration: 4000 });
        } else if (action === "delete" && data.message) {
          toast.success(data.message);
        } else if (data.message) {
          toast.success(data.message);
        } else {
          toast.success(`Action '${action}' applied successfully`);
        }
        clearSelection();
        refetch();
      } else {
        toast.error(data.message || "Bulk action failed");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: number) => {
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
            body: JSON.stringify({ ids: [id], action: "delete" })
          });
          const data = await res.json();
          if (res.ok) {
            if (data.skippedDetails && data.skippedDetails.length > 0) {
              const details = data.skippedDetails[0];
              const soCount = details.salesOrders?.length || 0;
              const qCount = details.quotations?.length || 0;

              let reason = "";
              if (soCount > 0 && qCount > 0) reason = `${soCount} Sales Orders and ${qCount} Quotations`;
              else if (soCount > 0) reason = `${soCount} Sales Orders`;
              else if (qCount > 0) reason = `${qCount} Quotations`;

              showConfirmModal({
                title: "Cannot Delete Customer",
                message: `${details.customerName} cannot be deleted because it is linked to ${reason}. Please remove these links first.`,
                type: "warning",
                hideCancel: true,
                confirmText: "Okay",
                onConfirm: () => { }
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
      }
    });
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]"></div>
        </div>
      </DashboardLayout>
    );
  }

  if (error || !statsData) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-full p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load customers</p>
          <p className="text-sm text-gray-500 mb-6">{error || "Unknown error"}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-[#A00000] text-white rounded-lg text-sm font-semibold hover:bg-[#800000]"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }


  const statCards: StatCardData[] = [
    {
      title: "Total Customers",
      value: statsData.kpis.totalCustomers,
      subtitle: "Overall Trend",
      percentage: statsData.kpiChanges?.totalCustomers || "0%",
      icon: <Users className="text-[#D93F3C] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: statsData.sparklines?.totalCustomers || [],
      sparklineColor: "#D93F3C",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
    },
    {
      title: "New this month",
      value: statsData.kpis.newThisMonth,
      subtitle: "vs last month",
      percentage: statsData.kpiChanges?.newThisMonth || "0%",
      icon: <Building2 className="text-[#6B46C1] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F5F3FA]",
      sparklineData: statsData.sparklines?.newThisMonth || [],
      sparklineColor: "#6B46C1",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#f3e8ff_0%,_transparent_60%)]",
    },
    {
      title: "Active Members",
      value: statsData.kpis.activeMembers,
      subtitle: `${statsData.kpis.activePercentage > 0 ? statsData.kpis.activePercentage : 100}% of total`,
      percentage: statsData.kpiChanges?.activeMembers || "0%",
      icon: <Activity className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F0FDF4]",
      sparklineData: statsData.sparklines?.activeMembers || [],
      sparklineColor: "#059669",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#dcfce7_0%,_transparent_60%)]",
    },
    {
      title: "Revenue from customer",
      value: Number(statsData.kpis.totalRevenue) > 0 ? `£${(Number(statsData.kpis.totalRevenue) / 1000).toFixed(1)}k` : "£0",
      subtitle: "Above forecast",
      percentage: statsData.kpiChanges?.totalRevenue || "0%",
      icon: <TrendingUp className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: statsData.sparklines?.totalRevenue || [],
      sparklineColor: "#F59E0B",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
    }
  ];

  const columns: ColumnDef<Customer>[] = [
    {
      header: "Customer Name",
      className: "w-[250px]",
      cell: (c: any) => (
        <div
          className="relative inline-block"
          onMouseEnter={() => openCard(c.id)}
          onMouseLeave={scheduleCloseCard}
        >
          <div className="flex items-center space-x-3">
            {c.profilePicture ? (
              <img src={c.profilePicture} alt={c.customerName} className="shrink-0 w-10 h-10 rounded-full object-cover border border-gray-100" />
            ) : (
              <div
                className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-xs tracking-tight"
                style={{ background: getAvatarColor(c.customerName) }}
              >
                {customerEmblemOf(c)}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-gray-900 line-clamp-1" title={c.customerName}>{c.customerName}</span>
              </div>
              <div className="text-xs text-gray-500 mt-0.5 truncate" title={c.emailAddress || c.phoneNo || "—"}>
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
      )
    },
    {
      header: "Contact",
      className: "w-[200px]",
      cell: (c: any) => (
        <div className="min-w-0 max-w-[180px]">
          <div className="font-semibold text-gray-900 truncate" title={c.phoneNo || "N/A"}>{c.phoneNo || "N/A"}</div>
          <div className="text-xs text-gray-500 mt-0.5 truncate" title={c.emailAddress || "N/A"}>{c.emailAddress || "N/A"}</div>
        </div>
      )
    },
    {
      header: "Payment",
      className: "w-[120px]",
      cell: (c: any) => (
        <div className="font-semibold text-gray-900 truncate max-w-[110px]" title={c.paymentTerms || "N/A"}>
          {c.paymentTerms || "N/A"}
        </div>
      )
    },
    {
      header: "Shipping",
      className: "w-[150px]",
      cell: (c: any) => (
        <div className="text-gray-600 truncate max-w-[140px]" title={c.shippingMethod || "N/A"}>
          {c.shippingMethod || "N/A"}
        </div>
      )
    },
    {
      header: "Address",
      className: "w-[200px]",
      cell: (c: any) => {
        const addr = c.billingAddress || c.shippingAddress || c.address || "N/A";
        return (
          <div className="text-gray-600 truncate max-w-[180px]" title={addr}>{addr}</div>
        );
      }
    },
    {
      header: "Status",
      className: "w-[120px]",
      cell: (c: any) => <StatusBadge status={c.status} fallbackLabel="Inactive" />
    },
    {
      header: "Profile Completion",
      className: "w-[150px]",
      cell: (c: any) => {
        const progress = calculateCustomerProgress(c);
        return <MiniProgressRecorder percentage={progress.percentage} missingFields={progress.missingFields} />;
      }
    },
    {
      header: "Action",
      className: "w-[100px]",
      cell: (c: any) => <CustomerRowActions customer={c} onPreview={setPreviewCustomerId} onDelete={handleDelete} />
    }
  ];

  const insightsPanel = (
    <DashboardSidebar
      embedInDrawer
      className="!w-full !max-w-full !static !top-auto shrink-0"
      todayStats={[
        { label: "New Customer", value: statsData.todayStats?.newCustomers || 0, icon: <UserPlus className="w-[22px] h-[22px]" />, iconBg: "bg-[#EBF4FF]", iconColor: "text-[#000080]" },
        { label: "Active now", value: statsData.todayStats?.activeNow || 0, icon: <Clock className="w-[22px] h-[22px]" />, iconBg: "bg-[#FFF0E0]", iconColor: "text-[#B86B00]" },
        { label: "Orders Placed", value: statsData.todayStats?.ordersPlaced || 0, icon: <ShoppingBag className="w-[22px] h-[22px]" />, iconBg: "bg-[#FEEBF6]", iconColor: "text-[#8B008B]" },
      ]}
      recentActivity={(statsData.recentActivity ?? []).map((a, i) => {
        const canPreview = !a.action?.toLowerCase().includes("deleted") && !a.action?.toLowerCase().includes("remove") && !!a.customerId;
        return {
          id: i,
          action: a.action,
          company: a.details,
          time: a.time,
          type: a.type,
          customerId: canPreview ? a.customerId : undefined,
          onClick: canPreview ? () => setPreviewCustomerId(a.customerId!) : undefined,
        };
      })}
      topEntitiesTitle="Top Customers"
      topEntities={(statsData.topCustomers || []).map((c: any, index: number) => ({
        id: c.id || index.toString(),
        name: c.name,
        subtitle: c.industry || c.company || "N/A",
        value: c.amount || "£0",
        subvalue: "",
        rankChange: c.rankChange,
        href: c.id != null ? `/customers/edit/${c.id}` : undefined,
      }))}
    />
  );

  return (
    <DashboardLayout>
      <DashboardInsightsDrawer title="Customer Insights & Activity" panel={insightsPanel}>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
        <div className="w-full min-w-0 flex flex-col gap-6 pb-8">
            <DashboardInsightsTriggerRow />
            <StatCardGrid cards={statCards} />
            <DashboardCharts
              growthTitle="Customer Growth"
              growthSubtitle="12-month acquisition trend"
              growthLines={[
                { key: 'new', name: 'New', color: '#A00000' },
                { key: 'returning', name: 'Returning', color: '#1D2398' }
              ]}
              growthData={statsData.growthChart ?? []}
              segmentationTitle="Segmentation"
              segmentationSubtitle="By customer tier"
              segmentationColors={{ VIP: "#A00000", Platinum: "#1D2398", Gold: "#D97706", Silver: "#64748B", Bronze: "#B45309" }}
              segmentationOrder={["VIP", "Platinum", "Gold", "Silver", "Bronze"]}
              segmentationData={statsData.segmentation ?? []}
            />

            <DataTable
              title="Customer Directory"
              description="View customer details and easily manage, edit, or remove records."
              data={customers}
              columns={columns}
              getRowLink={(c: any) => `/customers/?preview=${c.id}`}
              searchPlaceholder="Quick Search"
              searchPredicate={(c, term) => {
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
                  (c.address?.toLowerCase().includes(s) ?? false)
                );
              }}
              filterOptions={[
                { label: "All Statuses", value: "all" },
                { label: "Active", value: "active" },
                { label: "Pending", value: "pending" }
              ]}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              filterPredicate={(c, filterValue) => {
                if (!filterValue || filterValue === "all") return true;
                return c.status?.toLowerCase() === filterValue.toLowerCase();
              }}
              sortOptions={[
                { label: "Name A → Z", value: "alphabetical" },
                { label: "Name Z → A", value: "name_desc" },
                { label: "High → Low", value: "high_low" },
                { label: "Low → High", value: "low_high" },
                { label: "Most Recent", value: "recent" },
                { label: "Oldest", value: "oldest" }
              ]}
              activeSort={activeSort}
              onSortChange={setActiveSort}
              sortPredicate={(a, b, sortValue) => {
                if (sortValue === "alphabetical" || sortValue === "name_asc") return (a.customerName || "").localeCompare(b.customerName || "");
                if (sortValue === "name_desc") return (b.customerName || "").localeCompare(a.customerName || "");
                if (sortValue === "high_low") {
                  const diff = (Number(b.totalPurchaseAmount) || 0) - (Number(a.totalPurchaseAmount) || 0);
                  if (diff !== 0) return diff;
                  return (b.id || 0) - (a.id || 0);
                }
                if (sortValue === "low_high") {
                  const diff = (Number(a.totalPurchaseAmount) || 0) - (Number(b.totalPurchaseAmount) || 0);
                  if (diff !== 0) return diff;
                  return (a.id || 0) - (b.id || 0);
                }
                if (sortValue === "recent") return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
                if (sortValue === "oldest") return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
                return 0;
              }}
              onExport={(rows) => exportCustomersCsv(rows)}
              selectable
              selectedIds={selectedIds}
              onSelectionChange={(ids) => setSelectedIds(ids)}
              getItemId={(c) => c.id}
              renderBulkActions={(_, clearSelection) => (
                <>
                  <button onClick={() => handleBulkAction("Pending", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Pending</button>
                  <button onClick={() => handleBulkAction("Active", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Active</button>
                  <button onClick={() => {
                    showConfirmModal({
                      title: "Are you sure you want to delete these selected customers?",
                      confirmText: "Yes, delete",
                      cancelText: "Cancel",
                      type: "danger",
                      onConfirm: () => handleBulkAction("delete", clearSelection)
                    });
                  }} className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-red-600 font-medium transition-colors">Delete</button>
                </>
              )}
            />
        </div>
      </div>
      </DashboardInsightsDrawer>
      {previewCustomerId && (
        <EntityPreviewModal
          entityId={previewCustomerId}
          entityName="Customer"
          onClose={() => {
            setPreviewCustomerId(null);
            searchParams.delete('preview');
            setSearchParams(searchParams);
          }}
          onEdit={() => {
            setPreviewCustomerId(null);
            searchParams.delete('preview');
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
            { label: "Notes", key: "notes" }
          ]}
          extraContent={
            <CustomerLinkedItemsDirectory customerId={previewCustomerId} compact />
          }
        />
      )}
    </DashboardLayout>
  );
};
