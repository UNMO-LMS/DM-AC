import React, { useEffect, useRef, useState } from "react";
import { Phone, Mail } from "lucide-react";
import { MiniProgressRecorder } from "../../components/ui/MiniProgressRecorder";
import { calculateVendorProgress } from "../../utils/progress";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { RowActions } from "../../components/ui/RowActions";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import { useVendorList, VENDOR_STATUS_FILTERS } from "../../hooks/useVendors";
import { vendorService } from "../../api/vendorService";
import type { Vendor } from "../../types/vendor.types";
import { exportToCsv } from "../../lib/exportCsv";

const leadTimeOf = (v: Vendor) => v.leadTimeDays ?? v.lead_time_days ?? null;

export const VendorList: React.FC = () => {
  const { loading, error, vendors, refetch } = useVendorList();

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

  const handleDelete = async (id: number) => {
    if (!window.confirm("Are you sure you want to delete this vendor?")) return;
    try {
      const res = await vendorService.deleteVendor(id);
      if (res.ok) {
        toast.success(res.message || "Vendor deleted successfully");
        refetch();
      } else {
        toast.error(res.message || "Failed to delete vendor");
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Failed to delete vendor");
    }
  };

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

  const handleBulkDelete = async (clearSelection: () => void) => {
    if (!window.confirm("Are you sure you want to delete the selected vendors?")) return;
    try {
      const results = await Promise.allSettled(
        selectedIds.map((id) => vendorService.deleteVendor(id))
      );
      const succeeded = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
      const firstError = failed[0]?.reason?.response?.data?.message;

      if (succeeded > 0) {
        clearSelection();
        refetch();
      }

      if (failed.length === 0) {
        toast.success("Selected vendors deleted");
      } else if (succeeded === 0) {
        toast.error(firstError || "Selected vendors could not be deleted");
      } else {
        toast.error(
          firstError ||
            `Deleted ${succeeded} vendor${succeeded === 1 ? "" : "s"}; ${failed.length} could not be deleted`
        );
      }
    } catch (err: any) {
      console.error(err);
      refetch();
      toast.error(err?.response?.data?.message || "Some vendors could not be deleted");
    }
  };

  const columns: ColumnDef<Vendor>[] = [
    {
      header: "Vendor Name",
      className: "w-[250px]",
      cell: (v) => (
        <div
          className="relative inline-block"
          onMouseEnter={() => openCard(v.id)}
          onMouseLeave={scheduleCloseCard}
        >
          <div className="flex items-center space-x-3 cursor-pointer">
            {v.profilePicture ? (
              <img src={v.profilePicture} alt={v.vendorName} className="w-10 h-10 rounded-full object-cover" />
            ) : (
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm"
                style={{ background: getAvatarColor(v.vendorName) }}
              >
                {initialsOf(v.vendorName)}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-gray-900">{v.vendorName}</span>
              </div>
              <div className="text-xs text-gray-500 mt-0.5">{v.speciality || "N/A"}</div>
            </div>
          </div>

          {hoveredId === v.id && (
            <HoverProfileCard
              name={v.vendorName}
              initials={initialsOf(v.vendorName)}
              avatarColor={getAvatarColor(v.vendorName)}
              profilePicture={v.profilePicture}
              status={v.status ?? undefined}
              viewPath={`/vendors/edit/${v.id}`}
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
        <div>
          <div className="font-semibold text-gray-900">{v.phoneNo || "N/A"}</div>
          <div className="text-xs text-gray-500 mt-0.5">{v.emailAddress || "N/A"}</div>
        </div>
      ),
    },
    {
      header: "Speciality",
      className: "w-[160px]",
      cell: (v) => <div className="text-gray-600 truncate max-w-[150px]">{v.speciality || "N/A"}</div>,
    },
    {
      header: "Payment",
      className: "w-[120px]",
      cell: (v) => <div className="font-semibold text-gray-900">{v.paymentTerms || "N/A"}</div>,
    },
    {
      header: "Lead Time",
      className: "w-[110px]",
      cell: (v) => {
        const lt = leadTimeOf(v);
        return <div className="text-gray-600">{lt != null ? `${lt} days` : "N/A"}</div>;
      },
    },
    {
      header: "Status",
      className: "w-[100px]",
      cell: (v) => <StatusBadge status={v.status} fallbackLabel="Pending" />,
    },
    {
      header: "Profile Completion",
      className: "w-[150px]",
      cell: (v) => {
        const progress = calculateVendorProgress(v);
        return <MiniProgressRecorder percentage={progress.percentage} missingFields={progress.missingFields} />;
      },
    },
    {
      header: "Action",
      className: "w-[120px]",
      cell: (v) => (
        <div className="flex items-center justify-end opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <RowActions
            viewPath={`/vendors/edit/${v.id}`}
            editPath={`/vendors/edit/${v.id}`}
            onDelete={() => handleDelete(v.id)}
          />
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout>
      <div className="p-6 md:p-8 max-w-[1600px] mx-auto">
        <div className="mb-8">
          <h2 className="text-[28px] font-bold text-gray-900 tracking-tight">Vendor List</h2>
          <p className="text-[15px] text-gray-500 mt-1">View and manage all your vendors.</p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#A00000]" />
          </div>
        ) : error ? (
          <div className="bg-white rounded-lg shadow-[0px_4px_24px_rgba(0,0,0,0.06)] p-12 text-center">
            <p className="text-sm text-gray-500">{error}</p>
          </div>
        ) : (
          <DataTable
            data={vendors}
            columns={columns}
            searchPlaceholder="Quick Search"
            searchPredicate={(v, term) => {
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
            onExport={(rows) =>
              exportToCsv(`vendors-${new Date().toISOString().slice(0, 10)}`, rows, [
                { header: "Vendor Name", value: (v) => v.vendorName },
                { header: "Vendor Code", value: (v) => v.vendorCode },
                { header: "Speciality", value: (v) => v.speciality },
                { header: "Phone", value: (v) => v.phoneNo },
                { header: "Email", value: (v) => v.emailAddress },
                { header: "Payment Terms", value: (v) => v.paymentTerms },
                { header: "Lead Time (days)", value: (v) => leadTimeOf(v) },
              ])
            }
            selectable
            selectedIds={selectedIds}
            onSelectionChange={(ids) => setSelectedIds(ids)}
            getItemId={(v) => v.id}
            renderBulkActions={(_, clearSelection) => (
              <>
                <button onClick={() => handleBulkStatus("Pending", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Pending</button>
                <button onClick={() => handleBulkStatus("Active", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Active</button>
                <button
                  onClick={() => handleBulkDelete(clearSelection)}
                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-red-600 font-medium transition-colors"
                >
                  Delete
                </button>
              </>
            )}
          />
        )}
      </div>
    </DashboardLayout>
  );
};
