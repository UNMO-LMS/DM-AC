import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { CheckCircle2, ClipboardList, Edit, Eye, FileText, Settings, Trash2, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { DashboardSidebar } from "../../components/dashboard/DashboardSidebar";
import { DashboardInsightsDrawer } from "../../components/dashboard/DashboardInsightsDrawer";
import { DashboardInsightsTriggerRow } from "../../components/dashboard/DashboardInsightsTriggerRow";
import { calculateTrendData } from "../../lib/trendUtils";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { useContracts, isContractCancelled, normalizeContractStatus as normalizeContractListStatus } from "../../hooks/useContracts";
import { useContractPartCoverFallback } from "../../hooks/useContractPartCoverFallback";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { contractService } from "../../api/contractService";
import { exportToCsv } from "../../lib/exportCsv";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { Contract } from "../../types/contract.types";
import { ContractStatusProgressDropdown } from "../../components/contracts/ContractStatusProgressDropdown";
import { ContractPartNoCell } from "../../components/contracts/ContractPartNoCell";

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";



export const ContractList: React.FC = () => {
  const navigate = useNavigate();
  const { loading, error, contracts, stats, refetch } = useContracts();
  const partCoverFallback = useContractPartCoverFallback(contracts);
  const { user } = useCurrentUser();
  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("recent");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  useEffect(() => {
    api.get("/api/notifications").then((res) => {
      if (res.data?.notifications) setNotifications(res.data.notifications);
    }).catch(() => {});
  }, []);

  const handleDelete = (id: number) => {
    showConfirmModal({
      title: "Delete this contract review?",
      message: "This action cannot be undone.",
      confirmText: "Yes, delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await contractService.remove(id);
          showSuccessToast("Contract deleted");
          refetch();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete contract");
        }
      },
    });
  };

  const sortedContracts = useMemo(() => {
    const list = [...contracts];
    if (activeSort === "customer") {
      list.sort((a, b) => (a.customerName || "").localeCompare(b.customerName || ""));
    } else {
      list.sort((a, b) => (b.id || 0) - (a.id || 0));
    }
    return list;
  }, [contracts, activeSort]);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-full p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load contracts</p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-5 py-2.5 bg-[#A00000] text-white rounded-full text-sm font-semibold hover:bg-[#8A0E1A] transition-colors"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const allTrend = calculateTrendData(contracts, "createdAt");
  const pendingTrend = calculateTrendData(
    contracts,
    "createdAt",
    undefined,
    (c) => !isContractCancelled(c) && normalizeContractListStatus(c) === "pending"
  );
  const approvedTrend = calculateTrendData(
    contracts,
    "createdAt",
    undefined,
    (c) => !isContractCancelled(c) && normalizeContractListStatus(c) === "approved"
  );
  const cancelledTrend = calculateTrendData(contracts, "createdAt", undefined, (c) => isContractCancelled(c));

  const statCards: StatCardData[] = [
    {
      title: "Total Reviews",
      value: stats.total,
      subtitle: "All contract reviews",
      percentage: allTrend.percentage,
      icon: <FileText className="text-[#A00000] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: allTrend.sparklineData,
      sparklineColor: "#A00000",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
    },
    {
      title: "Pending",
      value: stats.pending,
      subtitle: "Awaiting approval",
      percentage: pendingTrend.percentage,
      icon: <ClipboardList className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: pendingTrend.sparklineData,
      sparklineColor: "#D97706",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
    },
    {
      title: "Approved",
      value: stats.approved,
      subtitle: "Completed reviews",
      percentage: approvedTrend.percentage,
      icon: <CheckCircle2 className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#ECFDF5]",
      sparklineData: approvedTrend.sparklineData,
      sparklineColor: "#059669",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#d1fae5_0%,_transparent_60%)]",
    },
    {
      title: "Cancelled",
      value: stats.cancelled,
      subtitle: "Marked cancelled",
      percentage: cancelledTrend.percentage,
      icon: <XCircle className="text-[#DC2626] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FEF2F2]",
      sparklineData: cancelledTrend.sparklineData,
      sparklineColor: "#DC2626",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fee2e2_0%,_transparent_60%)]",
    },
  ];

  const columns: ColumnDef<Contract>[] = [
    {
      header: "Contract No",
      className: "whitespace-nowrap min-w-[140px] px-6",
      cell: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/contracts/view/${row.id}`);
          }}
          className="font-bold text-[#A00000] hover:underline whitespace-nowrap"
        >
          {row.contractNo || `CR-${row.id}`}
        </button>
      ),
    },
    {
      header: "Customer",
      className: "whitespace-nowrap min-w-[180px] px-6",
      cell: (row) => (
        <span className="font-semibold text-gray-900 whitespace-nowrap">{row.customerName || "—"}</span>
      ),
    },
    {
      header: "Part No",
      className: "whitespace-nowrap min-w-[120px] px-6",
      cell: (row) => {
        const partKey = String(row.partNo || "").trim().toLowerCase();
        const coverPath = row.partCoverPath || (partKey ? partCoverFallback[partKey] : undefined);
        return <ContractPartNoCell partNo={row.partNo} partCoverPath={coverPath} />;
      },
    },
    {
      header: "Order No",
      className: "whitespace-nowrap min-w-[120px] px-6",
      cell: (row) => <span className="text-gray-600 whitespace-nowrap">{row.orderNo || "—"}</span>,
    },
    {
      header: "Promise Delivery Date",
      className: "whitespace-nowrap min-w-[180px] px-6",
      cell: (row) => <span className="text-gray-600 whitespace-nowrap">{fmtDate(row.date)}</span>,
    },
    {
      header: "Status",
      className: "whitespace-nowrap min-w-[175px] px-6",
      linkable: false,
      cell: (row) => <ContractStatusProgressDropdown contract={row} />,
    },
    {
      header: "Action",
      className: "w-[130px] whitespace-nowrap px-6",
      linkable: false,
      cell: (row) => (
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="View"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/contracts/view/${row.id}`);
            }}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Edit"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/contracts/edit/${row.id}`);
            }}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Delete"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(row.id);
            }}
            className="p-1.5 rounded-lg hover:bg-red-50 text-red-600"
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
          label: "Pending",
          value: stats.pending,
          icon: <ClipboardList className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#FFFBEB]",
          iconColor: "text-[#D97706]",
        },
        {
          label: "Approved",
          value: stats.approved,
          icon: <CheckCircle2 className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#ECFDF5]",
          iconColor: "text-[#059669]",
        },
        {
          label: "Total",
          value: stats.total,
          icon: <FileText className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#FDF4F6]",
          iconColor: "text-[#A00000]",
        },
      ]}
      recentActivity={[
        ...contracts.map((c) => ({
          id: c.id,
          action: "Contract Review",
          company: c.customerName || "—",
          time: fmtDate(c.date || c.createdAt),
          type: "contract",
          rawTime: new Date(c.date || c.createdAt || 0).getTime(),
          href: `/contracts/view/${c.id}`,
        })),
        ...(notifications || [])
          .filter((n: any) => {
            const msg = (n.message || "").toLowerCase();
            const type = (n.type || "").toLowerCase();
            return (type === "contract" || msg.includes("contract")) && (msg.includes("deleted") || n.meta?.action === "deleted");
          })
          .map((n: any) => {
            const parts = (n.message || "").split(": ");
            const details = n.meta?.identifier || (parts.length > 1 ? parts.slice(1).join(": ") : "Contract");
            return {
              id: n.id,
              action: "Contract Deleted",
              company: details,
              time: fmtDate(n.createdAt),
              type: "contract",
              rawTime: new Date(n.createdAt).getTime(),
            };
          }),
      ]
        .sort((a, b) => b.rawTime - a.rawTime)
        .filter((item, index, self) => index === self.findIndex((t) => t.action.toLowerCase() === item.action.toLowerCase() && t.company.toLowerCase() === item.company.toLowerCase()))
        .slice(0, 5)
        .map(({ rawTime, ...rest }) => rest)}
      topEntitiesTitle="Recent Reviews"
      topEntities={contracts.slice(0, 3).map((c) => ({
        id: c.id,
        name: c.contractNo || `CR-${c.id}`,
        subtitle: c.customerName || "—",
        value: c.partNo || "—",
        subvalue: c.status || "Pending",
        href: `/contracts/view/${c.id}`,
      }))}
    />
  );

  return (
    <DashboardLayout>
      <DashboardInsightsDrawer title="Contract Insights & Activity" panel={insightsPanel}>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
        <div className="w-full min-w-0 flex flex-col gap-6 pb-8">
            <DashboardInsightsTriggerRow />
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5 lg:gap-6 w-full min-w-0">
              {statCards.map((card, idx) => (
                <StatCard key={card.title} {...card} index={idx} />
              ))}
            </div>

            <DataTable
              title="Contract Reviews"
              headerActions={
                user && ["admin", "director"].includes(user.role) ? (
                  <button
                    type="button"
                    onClick={() => navigate("/settings/contract-review-template")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-gray-200 text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 bg-white shadow-2xs transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-gray-500" />
                    Customize CR
                  </button>
                ) : undefined
              }
              description="All commercial and production contract reviews"
              data={sortedContracts}
              columns={columns}
              tableMinWidth={1100}
              getRowLink={(c) => `/contracts/view/${c.id}`}
              searchPlaceholder="Search contract, customer, part..."
              searchPredicate={(c, term) => {
                const s = term.toLowerCase();
                return [c.contractNo, c.customerName, c.partNo, c.orderNo, c.status].some((f) =>
                  f?.toLowerCase().includes(s)
                );
              }}
              filterOptions={[
                { label: "All", value: "all" },
                { label: "Pending", value: "pending" },
                { label: "Approved", value: "approved" },
                { label: "Cancelled", value: "cancelled" },
              ]}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              filterPredicate={(c, val) => {
                if (val === "all") return true;
                if (val === "cancelled") return isContractCancelled(c);
                if (isContractCancelled(c)) return false;
                return normalizeContractListStatus(c) === val;
              }}
              sortOptions={[
                { label: "Most Recent", value: "recent" },
                { label: "Customer A–Z", value: "customer" },
              ]}
              activeSort={activeSort}
              onSortChange={setActiveSort}
              selectable
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              getItemId={(c) => c.id}
              renderBulkActions={(ids, clearSelection) => (
                <>
                  <button
                    onClick={() => {
                      toast.success(`Updated ${ids.length} Contract(s) to Approved`);
                      clearSelection();
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors"
                  >
                    Move to Approved
                  </button>
                  <button
                    onClick={() => {
                      toast.success(`Exported ${ids.length} Contract(s)`);
                      clearSelection();
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700 transition-colors"
                  >
                    Export Selected ({ids.length})
                  </button>
                </>
              )}
              onExport={(rows) =>
                exportToCsv(`contracts-${new Date().toISOString().slice(0, 10)}`, rows, [
                  { header: "Contract No", value: (c) => c.contractNo || "" },
                  { header: "Customer", value: (c) => c.customerName || "" },
                  { header: "Part No", value: (c) => c.partNo || "" },
                  { header: "Order No", value: (c) => c.orderNo || "" },
                  { header: "Status", value: (c) => c.status || "" },
                  { header: "Promise Delivery Date", value: (c) => fmtDate(c.date) },
                ])
              }
            />
        </div>
      </div>
      </DashboardInsightsDrawer>
    </DashboardLayout>
  );
};
