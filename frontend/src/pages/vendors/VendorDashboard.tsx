import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Eye, Trash2, Edit, UserPlus, Package, MoreHorizontal, Phone, Mail, Clock, Truck, Tag, CloudDownload, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCardGrid, type StatCardData } from "../../components/dashboard/StatCards";
import { DashboardCharts } from "../../components/dashboard/DashboardCharts";
import { DashboardSidebar } from "../../components/dashboard/DashboardSidebar";
import { DashboardInsightsDrawer } from "../../components/dashboard/DashboardInsightsDrawer";
import { DashboardInsightsTriggerRow } from "../../components/dashboard/DashboardInsightsTriggerRow";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { EntityPreviewModal } from "../../components/modals/EntityPreviewModal";
import { DropdownPortal } from "../../components/shared/DropdownPortal";
import { useVendors, VENDOR_STATUSES, VENDOR_STATUS_FILTERS, VENDOR_STATUS_COLORS } from "../../hooks/useVendors";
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

const leadTimeOf = (v: Vendor) => v.leadTimeDays ?? v.lead_time_days ?? null;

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

const VendorRowActions = ({ vendor, onPreview, onDelete }: { vendor: Vendor; onPreview: (id: number) => void; onDelete: (id: number) => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const t = event.target as Node;
      if (dropdownRef.current?.contains(t)) return;
      if (menuBtnRef.current?.contains(t)) return;
      // Portal menu is outside dropdownRef — close if click is not in portal menus
      const portalMenus = Array.from(document.querySelectorAll("[data-vendor-row-menu]"));
      for (const el of portalMenus) {
        if (el.contains(t)) return;
      }
      setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  return (
    <div className="flex items-center justify-end space-x-2 relative" ref={dropdownRef}>
      <button onClick={() => onPreview(vendor.id)} className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors">
        <Eye className="w-4 h-4" />
      </button>
      <button onClick={() => onDelete(vendor.id)} className="p-1.5 text-gray-400 hover:text-red-600 transition-colors">
        <Trash2 className="w-4 h-4" />
      </button>
      <button
        ref={menuBtnRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="p-1.5 text-gray-400 hover:text-gray-900 transition-colors"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      <DropdownPortal anchorRef={menuBtnRef} isOpen={isOpen} align="right">
        <div
          data-vendor-row-menu
          className="w-36 bg-white rounded-xl shadow-lg border border-gray-100 py-1 flex flex-col"
        >
          <Link
            to={`/vendors/edit/${vendor.id}`}
            className="px-4 py-2 text-[13px] font-medium text-gray-700 hover:bg-gray-50 text-left flex items-center"
            onClick={() => setIsOpen(false)}
          >
            <Edit className="w-3.5 h-3.5 mr-2" /> Edit Details
          </Link>
        </div>
      </DropdownPortal>
    </div>
  );
};

export const VendorDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { loading, error, stats: statsData, vendors, refetch } = useVendors();
  const [previewVendorId, setPreviewVendorId] = useState<number | null>(null);

  useEffect(() => {
    const previewId = searchParams.get("preview");
    if (previewId) setPreviewVendorId(Number(previewId));
  }, [searchParams]);

  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("alphabetical");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [fetchingXero, setFetchingXero] = useState(false);
  const [syncingXero, setSyncingXero] = useState(false);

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

  const handleDelete = (id: number) => {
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
        } catch (err) {
          console.error(err);
          toast.error("Failed to delete vendor");
        }
      },
    });
  };

  const handleBulkDelete = async (clearSelection: () => void) => {
    try {
      await Promise.all(selectedIds.map((id) => vendorService.deleteVendor(id)));
      toast.success("Selected vendors deleted");
      clearSelection();
      refetch();
    } catch (err) {
      console.error(err);
      toast.error("Some vendors could not be deleted");
    }
  };

  // Vendors have no bulk endpoint, so fan out per-row status updates.
  const handleBulkStatus = async (status: string, clearSelection: () => void) => {
    try {
      await Promise.all(selectedIds.map((id) => vendorService.updateVendorStatus(id, status)));
      toast.success(`Moved ${selectedIds.length} vendor(s) to ${status}`);
      clearSelection();
      refetch();
    } catch (err) {
      console.error(err);
      toast.error("Some vendors could not be updated");
    }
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
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load vendors</p>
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
      title: "Total Vendors",
      value: statsData.kpis.totalVendors,
      subtitle: "Overall Trend",
      percentage: statsData.kpiChanges.totalVendors,
      icon: <Truck className="text-[#D93F3C] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: statsData.sparklines.totalVendors,
      sparklineColor: "#D93F3C",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
    },
    {
      title: "New this month",
      value: statsData.kpis.newThisMonth,
      subtitle: "vs last month",
      percentage: statsData.kpiChanges.newThisMonth,
      icon: <UserPlus className="text-[#6B46C1] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F5F3FA]",
      sparklineData: statsData.sparklines.newThisMonth,
      sparklineColor: "#6B46C1",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#f3e8ff_0%,_transparent_60%)]",
    },
    {
      title: "Specialities",
      value: statsData.kpis.specialities,
      subtitle: "distinct categories",
      percentage: statsData.kpiChanges.specialities,
      icon: <Tag className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F0FDF4]",
      sparklineData: statsData.sparklines.specialities,
      sparklineColor: "#059669",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#dcfce7_0%,_transparent_60%)]",
    },
    {
      title: "Avg Lead Time",
      value: statsData.kpis.avgLeadTime > 0 ? `${statsData.kpis.avgLeadTime} days` : "—",
      subtitle: "across vendors",
      percentage: statsData.kpiChanges.avgLeadTime,
      icon: <Clock className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: statsData.sparklines.avgLeadTime,
      sparklineColor: "#F59E0B",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
    },
  ];

  // Segmentation is by status now, with fixed, status-semantic colours.
  const segmentationOrder = VENDOR_STATUSES;
  const segmentationColors = VENDOR_STATUS_COLORS;

  const columns: ColumnDef<Vendor>[] = [
    {
      header: "Vendor Name",
      className: "w-[250px]",
      cell: (v) => (
        <div className="relative inline-block" onMouseEnter={() => openCard(v.id)} onMouseLeave={scheduleCloseCard}>
          <div className="flex items-center space-x-3">
            <EntityAvatar
              name={v.vendorName || "Vendor"}
              imageUrl={v.profilePicture}
              size="md"
              accentColor={getAvatarColor(v.vendorName || "Vendor")}
              className="shrink-0 !w-10 !h-10 !text-sm"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span className="font-semibold text-gray-900 line-clamp-1" title={v.vendorName}>{v.vendorName}</span>
                {v.xeroLinked ? <XeroLinkedBadge className="shrink-0" /> : null}
              </div>
              <div className="text-xs text-gray-500 mt-0.5 truncate" title={v.speciality || "N/A"}>{v.speciality || "N/A"}</div>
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
      className: "w-[200px]",
      cell: (v) => (
        <div className="min-w-0 max-w-[180px]">
          <div className="font-semibold text-gray-900 truncate" title={v.phoneNo || "N/A"}>{v.phoneNo || "N/A"}</div>
          <div className="text-xs text-gray-500 mt-0.5 truncate" title={v.emailAddress || "N/A"}>{v.emailAddress || "N/A"}</div>
        </div>
      ),
    },
    {
      header: "Speciality",
      className: "w-[160px]",
      cell: (v) => (
        <div className="text-gray-600 truncate max-w-[150px]" title={v.speciality || "N/A"}>
          {v.speciality || "N/A"}
        </div>
      ),
    },
    {
      header: "Payment",
      className: "w-[120px]",
      cell: (v) => (
        <div className="font-semibold text-gray-900 truncate max-w-[110px]" title={v.paymentTerms || "N/A"}>
          {v.paymentTerms || "N/A"}
        </div>
      ),
    },
    {
      header: "Lead Time",
      className: "w-[110px]",
      cell: (v) => {
        const lt = leadTimeOf(v);
        return <div className="flex items-center text-gray-600">{lt != null ? `${lt} days` : "N/A"}</div>;
      },
    },
    {
      header: "Status",
      className: "w-[100px]",
      cell: (v) => {
        const isActive = v.status?.toLowerCase() === "active";
        return (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
              isActive ? "bg-[#EAF5F0] text-[#059669]" : "bg-gray-100 text-gray-600"
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${isActive ? "bg-[#059669]" : "bg-gray-500"}`} />
            {v.status || "Pending"}
          </span>
        );
      },
    },
    {
      header: "Profile Completion",
      className: "w-[150px]",
      cell: (v: any) => {
        const progress = calculateVendorProgress(v);
        return <MiniProgressRecorder percentage={progress.percentage} missingFields={progress.missingFields} />;
      }
    },
    {
      header: "Action",
      className: "w-[100px]",
      cell: (v) => <VendorRowActions vendor={v} onPreview={setPreviewVendorId} onDelete={handleDelete} />,
    },
  ];

  const insightsPanel = (
    <DashboardSidebar
      embedInDrawer
      className="!w-full !max-w-full !static !top-auto shrink-0"
      todayStats={[
        { label: "New Vendor", value: statsData.todayStats?.newVendors || 0, icon: <UserPlus className="w-[22px] h-[22px]" />, iconBg: "bg-[#EBF4FF]", iconColor: "text-[#000080]" },
        { label: "Updated Today", value: statsData.todayStats?.updatedToday || 0, icon: <Clock className="w-[22px] h-[22px]" />, iconBg: "bg-[#FFF0E0]", iconColor: "text-[#B86B00]" },
        { label: "Specialities", value: statsData.todayStats?.totalSpecialities || 0, icon: <Package className="w-[22px] h-[22px]" />, iconBg: "bg-[#FEEBF6]", iconColor: "text-[#8B008B]" },
      ]}
      recentActivity={(statsData.recentActivity ?? []).map((a, i) => ({
        id: i,
        action: a.action,
        company: a.details,
        time: a.time,
        type: a.type,
        href: (a.action?.includes("Deleted") || a.vendorId == null) ? undefined : `/vendors/edit/${a.vendorId}`,
      }))}
      topEntitiesTitle="Top Vendors"
      topEntities={(statsData.topVendors || []).map((v, index) => ({
        id: v.id || index.toString(),
        name: v.name,
        subtitle: v.subtitle || "N/A",
        value: v.value || "—",
        subvalue: "",
        rankChange: v.rankChange,
        href: v.id != null ? `/vendors/edit/${v.id}` : undefined,
      }))}
    />
  );

  return (
    <DashboardLayout>
      <DashboardInsightsDrawer title="Vendor Insights & Activity" panel={insightsPanel}>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
        <div className="w-full min-w-0 flex flex-col gap-6 pb-8">
            <DashboardInsightsTriggerRow />
            <StatCardGrid cards={statCards} />
            <DashboardCharts
              growthTitle="Vendor Growth"
              growthSubtitle="12-month onboarding trend"
              growthLines={[{ key: "added", name: "Vendors Added", color: "#A00000" }]}
              growthData={statsData.growthChart ?? []}
              segmentationTitle="Segmentation"
              segmentationSubtitle="By status"
              segmentationColors={segmentationColors}
              segmentationOrder={segmentationOrder}
              segmentationData={statsData.segmentation ?? []}
            />

            <DataTable
              title="Vendor Directory"
              description="View vendor details and easily manage, edit, or remove records."
              data={vendors}
              headerActions={
                <div className="flex flex-wrap items-center gap-2">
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-gray-200 text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 shrink-0 whitespace-nowrap bg-white shadow-2xs"
                    title="Instantly pull Xero suppliers (no prompts)"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${syncingXero ? "animate-spin" : ""}`} />
                    {syncingXero ? "Syncing…" : "Sync Now"}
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
                        toast.error(err?.response?.data?.error || err?.message || "Fetch All Vendors failed", {
                          id: toastId,
                        });
                      } finally {
                        setFetchingXero(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-gray-200 text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 shrink-0 whitespace-nowrap bg-white shadow-2xs"
                  >
                    <CloudDownload className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span className="hidden sm:inline">{fetchingXero ? "Fetching…" : "Fetch All Vendors"}</span>
                    <span className="sm:hidden">{fetchingXero ? "Fetching…" : "Fetch All"}</span>
                  </button>
                </div>
              }
              columns={columns}
              getRowLink={(v) => `/vendors/?preview=${v.id}`}
              searchPlaceholder="Quick Search"
              searchPredicate={(v, term) => {
                const s = term.toLowerCase().trim();
                const cleanS = s.replace(/^#|^vend-?/i, "");
                const idMatch =
                  String(v.id).includes(s) ||
                  (cleanS !== "" && String(v.id).includes(cleanS)) ||
                  `vend-${v.id}`.toLowerCase().includes(s) ||
                  `#${v.id}`.includes(s);
                return (
                  Boolean(idMatch) ||
                  (v.vendorName?.toLowerCase().includes(s) ?? false) ||
                  (v.emailAddress?.toLowerCase().includes(s) ?? false) ||
                  (v.phoneNo?.toLowerCase().includes(s) ?? false) ||
                  (v.speciality?.toLowerCase().includes(s) ?? false)
                );
              }}
              filterOptions={[
                { label: "All Statuses", value: "all" },
                ...VENDOR_STATUS_FILTERS.map((s) => ({ label: s, value: s.toLowerCase() })),
              ]}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              filterPredicate={(v, filterValue) => {
                if (!filterValue || filterValue === "all") return true;
                return (v.status || "").toLowerCase() === filterValue.toLowerCase();
              }}
              sortOptions={[
                { label: "Name A → Z", value: "alphabetical" },
                { label: "Name Z → A", value: "name_desc" },
                { label: "Lead Time ↑", value: "lead_low" },
                { label: "Lead Time ↓", value: "lead_high" },
                { label: "Most Recent", value: "recent" },
                { label: "Oldest", value: "oldest" },
              ]}
              activeSort={activeSort}
              onSortChange={setActiveSort}
              sortPredicate={(a, b, sortValue) => {
                if (sortValue === "alphabetical" || sortValue === "name_asc") return (a.vendorName || "").localeCompare(b.vendorName || "");
                if (sortValue === "name_desc") return (b.vendorName || "").localeCompare(a.vendorName || "");
                if (sortValue === "lead_low") return (leadTimeOf(a) ?? Infinity) - (leadTimeOf(b) ?? Infinity);
                if (sortValue === "lead_high") return (leadTimeOf(b) ?? -Infinity) - (leadTimeOf(a) ?? -Infinity);
                if (sortValue === "recent") return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
                if (sortValue === "oldest") return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
                return 0;
              }}
              onExport={(rows) => exportVendorsCsv(rows)}
              selectable
              selectedIds={selectedIds}
              onSelectionChange={(ids) => setSelectedIds(ids)}
              getItemId={(v) => v.id}
              renderBulkActions={(_, clearSelection) => (
                <>
                  <button onClick={() => handleBulkStatus("Pending", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Pending</button>
                  <button onClick={() => handleBulkStatus("Active", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Active</button>
                  <button
                    onClick={() => {
                      showConfirmModal({
                        title: "Delete Selected Vendors?",
                        confirmText: "Yes, Delete",
                        cancelText: "Cancel",
                        type: "danger",
                        onConfirm: () => handleBulkDelete(clearSelection)
                      });
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-red-600 font-medium transition-colors"
                  >
                    Delete
                  </button>
                </>
              )}
            />
        </div>
      </div>
      </DashboardInsightsDrawer>

      {previewVendorId && (
        <EntityPreviewModal
          entityId={previewVendorId}
          entityName="Vendor"
          onClose={() => {
            setPreviewVendorId(null);
            searchParams.delete('preview');
            setSearchParams(searchParams);
          }}
          onEdit={() => {
            setPreviewVendorId(null);
            searchParams.delete('preview');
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
