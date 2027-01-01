import { PageSkeleton } from "@/components/ui/PageSkeleton";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Eye, Pencil, Settings, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import {
  useContracts,
  isContractCancelled,
  normalizeContractStatus as normalizeContractListStatus,
} from "../../hooks/useContracts";
import { useContractPartCoverFallback } from "../../hooks/useContractPartCoverFallback";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { contractService } from "../../api/contractService";
import { calculateTrendData } from "../../lib/trendUtils";
import { exportToCsv } from "../../lib/exportCsv";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { Contract } from "../../types/contract.types";
import { ContractStatusProgressDropdown } from "../../components/contracts/ContractStatusProgressDropdown";
import { ContractPartNoCell } from "../../components/contracts/ContractPartNoCell";

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
  { label: "Cancelled", value: "cancelled" },
];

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

export const ContractList: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, error, contracts, stats, refetch } = useContracts();
  const partCoverFallback = useContractPartCoverFallback(contracts);
  const { user } = useCurrentUser();
  const [activeFilter, setActiveFilter] = useState("all");
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    if (!switching) return;
    const timer = window.setTimeout(() => setSwitching(false), 550);
    return () => window.clearTimeout(timer);
  }, [switching, activeFilter]);

  const changeFilter = (id: string) => {
    if (id !== activeFilter) setSwitching(true);
    setActiveFilter(id);
  };

  useEffect(() => {
    if (location.pathname === "/contracts" || location.pathname === "/contracts/") {
      refetch();
    }
  }, [location.pathname, refetch]);

  const handleDelete = useCallback(
    (id: number) => {
      showConfirmModal({
        title: "Delete this contract review?",
        message: "This action cannot be undone.",
        confirmText: "Yes, delete",
        cancelText: "Cancel",
        type: "danger",
        onConfirm: async () => {
          try {
            await contractService.remove(id);
            showSuccessToast("Contract deleted successfully");
            refetch();
          } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to delete contract");
          }
        },
      });
    },
    [refetch]
  );

  const sortedContracts = useMemo(
    () => [...contracts].sort((a, b) => (b.id || 0) - (a.id || 0)),
    [contracts]
  );

  const searchPredicate = useCallback((c: Contract, term: string) => {
    const s = term.toLowerCase();
    return [c.contractNo, c.customerName, c.partNo, c.orderNo, c.status].some((f) =>
      f?.toLowerCase().includes(s)
    );
  }, []);

  const statusPredicate = useCallback((c: Contract, val: string) => {
    if (!val || val === "all") return true;
    if (val === "cancelled") return isContractCancelled(c);
    if (isContractCancelled(c)) return false;
    return normalizeContractListStatus(c) === val;
  }, []);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex flex-col items-center justify-center h-full min-h-[60vh] p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">
            Could not load contracts
          </p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 bg-[#9E0000] text-white rounded-lg text-sm font-semibold hover:bg-[#820000] cursor-pointer"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const rejectedCount = contracts.filter(
    (c) => !isContractCancelled(c) && normalizeContractListStatus(c) === "rejected"
  ).length;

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
  const rejectedTrend = calculateTrendData(
    contracts,
    "createdAt",
    undefined,
    (c) => !isContractCancelled(c) && normalizeContractListStatus(c) === "rejected"
  );
  const cancelledTrend = calculateTrendData(
    contracts,
    "createdAt",
    undefined,
    (c) => isContractCancelled(c)
  );

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Reviews",
      count: stats.total,
      amount: `${stats.approved} approved`,
      changePercent: allTrend.percentage,
      sparklineData: allTrend.sparklineData,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "pending",
      label: "Pending",
      count: stats.pending,
      amount: "Awaiting approval",
      changePercent: pendingTrend.percentage,
      sparklineData: pendingTrend.sparklineData,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "approved",
      label: "Approved",
      count: stats.approved,
      amount: "Completed reviews",
      changePercent: approvedTrend.percentage,
      sparklineData: approvedTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "rejected",
      label: "Rejected",
      count: rejectedCount,
      amount: "Quote rejected",
      changePercent: rejectedTrend.percentage,
      sparklineData: rejectedTrend.sparklineData,
      accentColor: "#8B2CF5",
      activeBackground: "linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)",
    },
    {
      id: "cancelled",
      label: "Cancelled",
      count: stats.cancelled,
      amount: "Marked cancelled",
      changePercent: cancelledTrend.percentage,
      sparklineData: cancelledTrend.sparklineData,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
  ];

  const columns: ManagementTableColumn<Contract>[] = [
    {
      header: "Contract No",
      className: "w-[140px] whitespace-nowrap",
      cell: (row) => (
        <span className="font-semibold text-[#9E0000] text-[13px]">
          {row.contractNo || `CR-${row.id}`}
        </span>
      ),
    },
    {
      header: "Customer",
      className: "min-w-[200px]",
      cell: (row) => {
        const name = row.customerName || "—";
        return (
          <div className="flex items-center gap-2.5 min-w-0 max-w-[260px]">
            <span
              className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px] tracking-tight"
              style={{ background: getAvatarColor(name) }}
            >
              {initialsOf(name)}
            </span>
            <span className="font-semibold text-[#111827] text-[13px] truncate">
              {name}
            </span>
          </div>
        );
      },
    },
    {
      header: "Part No",
      className: "w-[150px] whitespace-nowrap",
      cell: (row) => {
        const partKey = String(row.partNo || "").trim().toLowerCase();
        const coverPath =
          row.partCoverPath || (partKey ? partCoverFallback[partKey] : undefined);
        return <ContractPartNoCell partNo={row.partNo} partCoverPath={coverPath} />;
      },
    },
    {
      header: "Order No",
      className: "w-[130px] whitespace-nowrap",
      cell: (row) => (
        <span className="text-[13px] font-medium text-gray-700">
          {row.orderNo || "—"}
        </span>
      ),
    },
    {
      header: "Promise Delivery Date",
      className: "w-[165px] whitespace-nowrap",
      cell: (row) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(row.date)}
        </span>
      ),
    },
    {
      header: "Status",
      className: "w-[175px] whitespace-nowrap",
      cell: (row) => (
        <div onClick={(e) => e.stopPropagation()}>
          <ContractStatusProgressDropdown contract={row} />
        </div>
      ),
    },
    {
      header: "Action",
      className: "w-[110px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (row) => (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            title="View"
            aria-label="View contract review"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/contracts/view/${row.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Delete"
            aria-label="Delete contract review"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(row.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Edit"
            aria-label="Edit contract review"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/contracts/edit/${row.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const customizeButton =
    user && ["admin", "director"].includes(user.role) ? (
      <button
        type="button"
        onClick={() => navigate("/settings/contract-review-template")}
        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-gray-200 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.02)] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
      >
        <Settings className="w-4 h-4 text-gray-500" />
        Customize CR
      </button>
    ) : undefined;

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title="Contract Review Management"
        headerExtra={customizeButton}
        primaryActionLabel="New Review"
        onPrimaryAction={() => navigate("/contracts/add")}
        getExportDate={(c) => c.date || c.createdAt}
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
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={changeFilter}
        searchPlaceholder="Search contract, customer, part..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={changeFilter}
        tableLoading={switching}
        statusPredicate={statusPredicate}
        data={sortedContracts}
        columns={columns}
        getRowKey={(c) => c.id}
        getRowLink={(c) => `/contracts/view/${c.id}`}
        pageSize={12}
        emptyTitle="No contract reviews found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />
    </DashboardLayout>
  );
};
