import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  CloudDownload,
  Eye,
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
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { EntityPreviewModal } from "../../components/modals/EntityPreviewModal";
import { useVendors, VENDOR_STATUS_FILTERS } from "../../hooks/useVendors";
import { vendorService } from "../../api/vendorService";
import type { Vendor } from "../../types/vendor.types";
import { exportToCsv } from "../../lib/exportCsv";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { MiniProgressRecorder } from "../../components/ui/MiniProgressRecorder";
import { calculateVendorProgress } from "../../utils/progress";
import { XeroLinkedBadge } from "../../components/ui/XeroLinkedBadge";
import { runFetchAllXeroVendors } from "../../lib/xeroFetchAll";
import { integrationService } from "../../api/integrationService";
import { EntityAvatar } from "../../components/shared/EntityAvatar";
import { getInitials } from "../../lib/entityColor";
import { getAvatarColor } from "../../lib/tableConfig";
import { VendorNdaBadge } from "../../components/vendors/VendorNdaBadge";
import { fetchVendorNdaEnabled } from "../../api/vendorNdaService";

const leadTimeOf = (v: Vendor) => v.leadTimeDays ?? v.lead_time_days ?? null;

/* Kept for Status column (currently hidden)
const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  active: { bg: "#DCFCE7", text: "#15803D", dot: "#16A34A" },
  pending: { bg: "#FEF3C7", text: "#B45309", dot: "#D97706" },
  draft: { bg: "#F3E8FF", text: "#9333EA", dot: "#A855F7" },
  inactive: { bg: "#FEE2E2", text: "#DC2626", dot: "#EF4444" },
};
*/

function exportVendorsCsv(rows: Vendor[]) {
  exportToCsv(`vendors-${new Date().toISOString().slice(0, 10)}`, rows, [
    { header: "Vendor Name", value: (v) => v.vendorName },
    { header: "Vendor Code", value: (v) => v.vendorCode },
    { header: "Speciality", value: (v) => v.speciality },
    { header: "Phone", value: (v) => v.phoneNo },
    { header: "Email", value: (v) => v.emailAddress },
    { header: "Payment Terms", value: (v) => v.paymentTerms },
    { header: "Shipping Method", value: (v) => v.shippingMethod },
    { header: "Lead Time (days)", value: (v) => leadTimeOf(v) },
    { header: "Billing Address", value: (v) => v.billingAddress },
  ]);
}

const isCreatedThisMonth = (iso?: string | null) => {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
};

export const VendorDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { loading, error, stats: statsData, vendors, refetch } = useVendors();
  const [previewVendorId, setPreviewVendorId] = useState<number | null>(null);
  const [activeFilter, setActiveFilter] = useState("all");
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [fetchingXero, setFetchingXero] = useState(false);
  const [syncingXero, setSyncingXero] = useState(false);
  const [vendorNdaEnabled, setVendorNdaEnabled] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetchVendorNdaEnabled()
      .then(setVendorNdaEnabled)
      .catch(() => setVendorNdaEnabled(false));
  }, []);

  useEffect(() => {
    const previewId = searchParams.get("preview");
    if (previewId) setPreviewVendorId(Number(previewId));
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
        title: "Are you sure you want to delete this vendor?",
        confirmText: "Yes, delete",
        cancelText: "Cancel",
        type: "danger",
        onConfirm: async () => {
          try {
            const res = await vendorService.deleteVendor(id);
            if (res.ok) {
              showSuccessToast(res.message || "Vendor deleted successfully!");
              refetch();
            } else {
              toast.error(res.message || "Failed to delete vendor");
            }
          } catch (err: any) {
            console.error(err);
            toast.error(err?.response?.data?.message || "Failed to delete vendor");
          }
        },
      });
    },
    [refetch]
  );

  const sortedVendors = useMemo(
    () =>
      [...vendors].sort((a, b) =>
        (a.vendorName || "").localeCompare(b.vendorName || "")
      ),
    [vendors]
  );

  const statusOptions: ManagementStatusOption[] = useMemo(
    () => [
      { label: "All Status", value: "all" },
      ...VENDOR_STATUS_FILTERS.map((s) => ({ label: s, value: s.toLowerCase() })),
      { label: "New This Month", value: "new_this_month" },
    ],
    []
  );

  const searchPredicate = useCallback((v: Vendor, term: string) => {
    const s = term.toLowerCase().trim();
    const cleanS = s.replace(/^#|^vend-?/i, "");
    const idMatch =
      String(v.id).includes(s) ||
      (cleanS !== "" && String(v.id).includes(cleanS)) ||
      `vend-${v.id}`.toLowerCase().includes(s) ||
      `#${v.id}`.includes(s) ||
      (v.vendorCode && String(v.vendorCode).toLowerCase().includes(s));
    return (
      Boolean(idMatch) ||
      (v.vendorName?.toLowerCase().includes(s) ?? false) ||
      (v.emailAddress?.toLowerCase().includes(s) ?? false) ||
      (v.phoneNo?.toLowerCase().includes(s) ?? false) ||
      (v.speciality?.toLowerCase().includes(s) ?? false) ||
      (v.billingAddress?.toLowerCase().includes(s) ?? false) ||
      (v.shippingAddress?.toLowerCase().includes(s) ?? false) ||
      (v.address?.toLowerCase().includes(s) ?? false)
    );
  }, []);

  const statusPredicate = useCallback((v: Vendor, filterValue: string) => {
    if (!filterValue || filterValue === "all") return true;
    if (filterValue === "new_this_month") return isCreatedThisMonth(v.createdAt);
    return (v.status || "").toLowerCase() === filterValue.toLowerCase();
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
            Could not load vendors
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

  const totalCount = vendors.length || statsData.kpis.totalVendors;
  const activeCount = vendors.filter(
    (v) => (v.status || "").toLowerCase() === "active"
  ).length;
  const pendingCount = vendors.filter(
    (v) => (v.status || "").toLowerCase() === "pending"
  ).length;
  const inactiveCount = vendors.filter(
    (v) => (v.status || "").toLowerCase() === "inactive"
  ).length;

  const activeTrend = calculateTrendData(vendors, "createdAt", undefined, (v) =>
    (v.status || "").toLowerCase() === "active"
  );
  const pendingTrend = calculateTrendData(vendors, "createdAt", undefined, (v) =>
    (v.status || "").toLowerCase() === "pending"
  );
  const inactiveTrend = calculateTrendData(vendors, "createdAt", undefined, (v) =>
    (v.status || "").toLowerCase() === "inactive"
  );

  const pctOfTotal = (n: number) =>
    totalCount > 0 ? `${Math.round((n / totalCount) * 100)}% of total` : "0% of total";

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Vendors",
      count: statsData.kpis.totalVendors,
      amount:
        statsData.kpis.avgLeadTime > 0
          ? `${statsData.kpis.avgLeadTime}d avg lead`
          : `${statsData.kpis.specialities} specialities`,
      changePercent: statsData.kpiChanges.totalVendors,
      sparklineData: statsData.sparklines.totalVendors,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "new_this_month",
      label: "New This Month",
      count: statsData.kpis.newThisMonth,
      amount: `${statsData.kpis.specialities} specialities`,
      changePercent: statsData.kpiChanges.newThisMonth,
      sparklineData: statsData.sparklines.newThisMonth,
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
      changePercent: activeTrend.percentage,
      sparklineData: activeTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
  ];

  const columns: ManagementTableColumn<Vendor>[] = [
    {
      header: "Vendor",
      className: "min-w-[230px]",
      cell: (v) => (
        <div
          className="relative inline-block max-w-[270px]"
          onMouseEnter={() => openCard(v.id)}
          onMouseLeave={scheduleCloseCard}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <EntityAvatar
              name={v.vendorName || "Vendor"}
              imageUrl={v.profilePicture}
              size="sm"
              accentColor={getAvatarColor(v.vendorName || "Vendor")}
              className="shrink-0 !w-7 !h-7 !text-[10.5px]"
            />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="font-semibold text-[#111827] text-[13px] truncate"
                  title={v.vendorName}
                >
                  {v.vendorName}
                </span>
                {v.xeroLinked ? <XeroLinkedBadge className="shrink-0" /> : null}
                {vendorNdaEnabled ? <VendorNdaBadge vendor={v} className="shrink-0" /> : null}
              </div>
              <div
                className="text-[11px] text-gray-400 truncate mt-0.5"
                title={v.vendorCode || v.speciality || "—"}
              >
                {v.vendorCode || v.speciality || "—"}
              </div>
            </div>
          </div>

          {hoveredId === v.id && (
            <HoverProfileCard
              name={v.vendorName}
              initials={getInitials(v.vendorName)}
              profilePicture={v.profilePicture}
              avatarColor={getAvatarColor(v.vendorName || "Vendor")}
              status={v.status ?? undefined}
              viewPath={`/vendors/?preview=${v.id}`}
              onMouseEnter={() => openCard(v.id)}
              onMouseLeave={scheduleCloseCard}
              fields={[
                { label: "Phone", value: v.phoneNo, icon: <Phone size={12} /> },
                { label: "Email", value: v.emailAddress, icon: <Mail size={12} /> },
              ]}
            />
          )}
        </div>
      ),
    },
    {
      header: "Contact",
      className: "w-[190px]",
      cell: (v) => (
        <div className="min-w-0 max-w-[180px] leading-tight">
          <div className="font-semibold text-[#111827] text-[13px] truncate">
            {v.phoneNo || "N/A"}
          </div>
          <div className="text-[11px] text-gray-400 truncate mt-0.5">
            {v.emailAddress || "N/A"}
          </div>
        </div>
      ),
    },
    {
      header: "Speciality",
      className: "w-[155px]",
      cell: (v) => (
        <div
          className="text-[13px] text-gray-600 truncate max-w-[145px]"
          title={v.speciality || "N/A"}
        >
          {v.speciality || "N/A"}
        </div>
      ),
    },
    {
      header: "Payment",
      className: "w-[120px] whitespace-nowrap",
      cell: (v) => (
        <span className="text-[13px] text-gray-700">{v.paymentTerms || "N/A"}</span>
      ),
    },
    {
      header: "Lead Time",
      className: "w-[105px] whitespace-nowrap",
      cell: (v) => {
        const lt = leadTimeOf(v);
        return (
          <span className="text-[13px] text-gray-600">
            {lt != null ? `${lt} days` : "N/A"}
          </span>
        );
      },
    },
    {
      header: "Profile Completion",
      className: "w-[155px]",
      cell: (v) => {
        const progress = calculateVendorProgress(v);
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
      className: "w-[115px] whitespace-nowrap",
      cell: (v) => {
        const key = (v.status || "pending").toLowerCase();
        const s = STATUS_STYLE[key] ?? STATUS_STYLE.pending;
        return (
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
            style={{ background: s.bg, color: s.text }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
              style={{ background: s.dot }}
            />
            {v.status || "Pending"}
          </span>
        );
      },
    },
    */
    {
      header: "Action",
      className: "w-[116px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (v) => (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPreviewVendorId(v.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Preview"
            aria-label="Preview vendor"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(v.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            title="Delete"
            aria-label="Delete vendor"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/vendors/edit/${v.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Edit"
            aria-label="Edit vendor"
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
          const toastId = toast.loading("Syncing vendors from Xero…");
          try {
            const result = await integrationService.syncXeroVendorsNow();
            if (!result?.ok) throw new Error(result?.error || "Sync failed");
            toast.success(
              `Synced: ${result.imported ?? 0} new, ${result.linked ?? 0} linked, ${result.skipped ?? 0} already linked`,
              { id: toastId }
            );
            refetch();
          } catch (err: any) {
            toast.error(err?.response?.data?.error || err?.message || "Vendor sync failed", {
              id: toastId,
            });
          } finally {
            setSyncingXero(false);
          }
        }}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-gray-200 text-[12.5px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 disabled:opacity-50 transition-colors cursor-pointer"
        title="Instantly pull Xero suppliers"
      >
        <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${syncingXero ? "animate-spin" : ""}`} />
        <span className="hidden sm:inline">{syncingXero ? "Syncing…" : "Sync Now"}</span>
      </button>
      <button
        type="button"
        disabled={fetchingXero || syncingXero}
        onClick={async () => {
          setFetchingXero(true);
          const toastId = toast.loading("Fetching vendors from Xero…");
          try {
            const result = await runFetchAllXeroVendors();
            toast.success(
              `Xero vendors: ${result.imported} imported, ${result.linked} linked, ${result.skipped} already linked`,
              { id: toastId }
            );
            refetch();
          } catch (err: any) {
            toast.error(
              err?.response?.data?.error || err?.message || "Fetch All Vendors failed",
              { id: toastId }
            );
          } finally {
            setFetchingXero(false);
          }
        }}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-gray-200 text-[12.5px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 disabled:opacity-50 transition-colors cursor-pointer"
      >
        <CloudDownload className="w-3.5 h-3.5 text-gray-500" />
        <span className="hidden md:inline">
          {fetchingXero ? "Fetching…" : "Fetch All Vendors"}
        </span>
      </button>
    </div>
  );

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title="Vendor Management"
        primaryActionLabel="New Vendor"
        onPrimaryAction={() => navigate("/vendors/add")}
        headerExtra={xeroActions}
        onExport={(rows) => exportVendorsCsv(rows)}
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => setActiveFilter(id)}
        searchPlaceholder="Search Vendor..."
        searchPredicate={searchPredicate}
        statusOptions={statusOptions}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedVendors}
        columns={columns}
        getRowKey={(v) => v.id}
        onRowClick={(v) => setPreviewVendorId(v.id)}
        pageSize={12}
        emptyTitle="No vendors found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />

      {previewVendorId && (
        <EntityPreviewModal
          entityId={previewVendorId}
          entityName="Vendor"
          onClose={() => {
            setPreviewVendorId(null);
            searchParams.delete("preview");
            setSearchParams(searchParams);
          }}
          onEdit={() => {
            setPreviewVendorId(null);
            searchParams.delete("preview");
            setSearchParams(searchParams);
            navigate(`/vendors/edit/${previewVendorId}`);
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
