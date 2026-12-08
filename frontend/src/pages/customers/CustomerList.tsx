import React, { useEffect, useRef, useState } from "react";
import { Phone, Mail } from "lucide-react";
import { MiniProgressRecorder } from "../../components/ui/MiniProgressRecorder";
import { calculateCustomerProgress } from "../../utils/progress";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { RowActions } from "../../components/ui/RowActions";
import { getAvatarColor, customerEmblemOf } from "../../lib/tableConfig";
import { useCustomerList } from "../../hooks/useCustomers";
import type { Customer } from "../../types/customer.types";
import { exportToCsv } from "../../lib/exportCsv";

export const CustomerList: React.FC = () => {
  const { loading, error, customers, refetch } = useCustomerList();

  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("alphabetical");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  // The hover card renders in a portal (outside the row), so we need a short
  // grace period when leaving the row to let the cursor travel onto the card
  // before it closes — otherwise the "View Profile" button is unclickable.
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
    if (window.confirm("Are you sure you want to delete this customer?")) {
      try {
        const res = await fetch("/api/customers/bulk-action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: [id], action: "delete" })
        });
        const data = await res.json();
        if (res.ok) {
          if (data.message && data.message.includes("Skipped")) {
            toast.error(data.message, { duration: 4000 });
          } else {
            toast.success(data.message || "Customer deleted successfully");
          }
          refetch();
        } else {
          toast.error(data.message || "Failed to delete customer");
        }
      } catch (err) {
        console.error(err);
      }
    }
  };

  const columns: ColumnDef<Customer>[] = [
    {
      header: "Customer Name",
      className: "w-[250px]",
      cell: (c) => (
        <div
          className="relative inline-block"
          onMouseEnter={() => openCard(c.id)}
          onMouseLeave={scheduleCloseCard}
        >
          <div className="flex items-center space-x-3 cursor-pointer">
            {c.profilePicture ? (
              <img src={c.profilePicture} alt={c.customerName} className="w-10 h-10 rounded-full object-cover" />
            ) : (
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-xs tracking-tight"
                style={{ background: getAvatarColor(c.customerName) }}
              >
                {customerEmblemOf(c)}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-gray-900">{c.customerName}</span>
              </div>
              <div className="text-xs text-gray-500 mt-0.5">{c.emailAddress || c.phoneNo || "—"}</div>
            </div>
          </div>

          {hoveredId === c.id && (
            <HoverProfileCard
              name={c.customerName}
              initials={customerEmblemOf(c)}
              avatarColor={getAvatarColor(c.customerName)}
              profilePicture={c.profilePicture}
              status={c.status ?? undefined}
              viewPath={`/customers/edit/${c.id}`}
              onMouseEnter={() => openCard(c.id)}
              onMouseLeave={scheduleCloseCard}
              fields={[
                { label: "Phone", value: c.phoneNo, icon: <Phone size={12} /> },
                { label: "Email", value: c.emailAddress, icon: <Mail size={12} /> },
              ]}
            />
          )}
        </div>
      ),
    },
    {
      header: "Contact",
      className: "w-[200px]",
      cell: (c) => (
        <div>
          <div className="font-semibold text-gray-900">{c.phoneNo || "N/A"}</div>
          <div className="text-xs text-gray-500 mt-0.5">{c.emailAddress || "N/A"}</div>
        </div>
      ),
    },
    {
      header: "Keyword",
      className: "w-[150px]",
      cell: (c) => <div className="text-gray-600 font-semibold tracking-tight">{c.industry || "—"}</div>,
    },
    {
      header: "Payment",
      className: "w-[120px]",
      cell: (c) => <div className="font-semibold text-gray-900">{c.paymentTerms || "N/A"}</div>,
    },
    {
      header: "Status",
      className: "w-[100px]",
      cell: (c) => <StatusBadge status={c.status} fallbackLabel="Inactive" />,
    },
    {
      header: "Profile Completion",
      cell: (c) => {
        const progress = calculateCustomerProgress(c);
        return <MiniProgressRecorder percentage={progress.percentage} missingFields={progress.missingFields} />;
      },
    },
    {
      header: "Action",
      className: "w-[120px]",
      cell: (c) => (
        <div className="flex items-center justify-end opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <RowActions
            viewPath={`/customers/edit/${c.id}`}
            editPath={`/customers/edit/${c.id}`}
            onDelete={() => handleDelete(c.id)}
          />
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout>
      <div className="p-6 md:p-8 max-w-[1600px] mx-auto">
        <div className="mb-8">
          <h2 className="text-[28px] font-bold text-gray-900 tracking-tight">Customer List</h2>
          <p className="text-[15px] text-gray-500 mt-1">View and manage all your customers.</p>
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
            data={customers}
            columns={columns}
            searchPlaceholder="Search Customers..."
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
            onExport={(rows) =>
              exportToCsv(`customers-${new Date().toISOString().slice(0, 10)}`, rows, [
                { header: "Customer Name", value: (c) => c.customerName },
                { header: "Contact Number", value: (c) => c.phoneNo },
                { header: "Payment Details", value: (c) => c.paymentTerms },
                { header: "Shipping Details", value: (c) => c.shippingMethod },
                { header: "Address", value: (c) => c.billingAddress || (c as any).address },
                { header: "Email", value: (c) => c.emailAddress },
                { header: "Keyword", value: (c) => c.industry },
                { header: "Status", value: (c) => c.status },
              ])
            }
            selectable
            selectedIds={selectedIds}
            onSelectionChange={(ids) => setSelectedIds(ids)}
            getItemId={(c) => c.id}
            renderBulkActions={(_, clearSelection) => (
              <>
                <button onClick={() => handleBulkAction("Pending", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Pending</button>
                <button onClick={() => handleBulkAction("Active", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Move to Active</button>
                <button onClick={() => {
                  if (window.confirm("Are you sure you want to delete these selected customers?")) {
                    handleBulkAction("delete", clearSelection);
                  }
                }} className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-red-600 font-medium transition-colors">Delete</button>
              </>
            )}
          />
        )}
      </div>
    </DashboardLayout>
  );
};
