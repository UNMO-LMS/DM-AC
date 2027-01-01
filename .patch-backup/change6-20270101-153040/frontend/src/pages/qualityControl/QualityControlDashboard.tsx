import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ClipboardList, Pencil, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { useQualityInspections } from "../../hooks/useQualityInspections";
import { qualityService } from "../../api/qualityService";
import { exportToCsv } from "../../lib/exportCsv";
import { calculateTrendData } from "../../lib/trendUtils";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { QualityInspection } from "../../types/quality.types";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  passed: { bg: "#DCFCE7", text: "#15803D", dot: "#16A34A" },
  "in progress": { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  pending: { bg: "#FFF7ED", text: "#C26D1F", dot: "#EA580C" },
  failed: { bg: "#FEE2E2", text: "#DC2626", dot: "#EF4444" },
};

const TYPE_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  Incoming: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  Final: { bg: "#FEF2F2", text: "#9E0000", dot: "#DC2626" },
  "In-Process": { bg: "#F3E8FF", text: "#9333EA", dot: "#A855F7" },
  Outgoing: { bg: "#FFF7ED", text: "#C26D1F", dot: "#EA580C" },
};

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Passed", value: "passed" },
  { label: "In Progress", value: "in progress" },
  { label: "Pending", value: "pending" },
  { label: "Failed", value: "failed" },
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

export const QualityControlDashboard: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, inspections, summary, refetch } = useQualityInspections();
  const [activeFilter, setActiveFilter] = useState("all");

  useEffect(() => {
    if (
      location.pathname === "/quality-control" ||
      location.pathname === "/quality-control/"
    ) {
      refetch();
    }
  }, [location.pathname, refetch]);

  const handleDelete = useCallback(
    (id: number) => {
      showConfirmModal({
        title: "Delete this inspection?",
        message: "This action cannot be undone.",
        confirmText: "Yes, delete",
        cancelText: "Cancel",
        type: "danger",
        onConfirm: async () => {
          try {
            await qualityService.remove(id);
            showSuccessToast("Inspection deleted successfully");
            refetch();
          } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to delete inspection");
          }
        },
      });
    },
    [refetch]
  );

  const sortedInspections = useMemo(
    () =>
      [...inspections].sort(
        (a, b) =>
          new Date(b.createdAt || b.inspectionDate || 0).getTime() -
          new Date(a.createdAt || a.inspectionDate || 0).getTime()
      ),
    [inspections]
  );

  const searchPredicate = useCallback((q: QualityInspection, term: string) => {
    const s = term.toLowerCase();
    return (
      (q.inspectionNumber?.toLowerCase().includes(s) ?? false) ||
      (q.itemNumber?.toLowerCase().includes(s) ?? false) ||
      (q.inspectorName?.toLowerCase().includes(s) ?? false) ||
      (q.inspected_by_user_name?.toLowerCase().includes(s) ?? false) ||
      (q.inspectionType?.toLowerCase().includes(s) ?? false) ||
      (q.status?.toLowerCase().includes(s) ?? false)
    );
  }, []);

  const statusPredicate = useCallback(
    (q: QualityInspection, filterValue: string) => {
      if (!filterValue || filterValue === "all") return true;
      return (q.status || "Passed").toLowerCase() === filterValue.toLowerCase();
    },
    []
  );

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full min-h-[60vh] p-12">
          <div className="animate-spin rounded-full h-11 w-11 border-b-2 border-[#9E0000]" />
        </div>
      </DashboardLayout>
    );
  }

  const s = summary || { total: 0, pending: 0, inProgress: 0, passed: 0, failed: 0 };
  const passRate = s.total > 0 ? Math.round((s.passed / s.total) * 100) : 0;

  const allTrend = calculateTrendData(inspections, "inspectionDate");
  const inProgressTrend = calculateTrendData(
    inspections,
    "inspectionDate",
    undefined,
    (i) => (i.status || "").toLowerCase() === "in progress"
  );
  const passedTrend = calculateTrendData(
    inspections,
    "inspectionDate",
    undefined,
    (i) => (i.status || "").toLowerCase() === "passed"
  );
  const pendingTrend = calculateTrendData(
    inspections,
    "inspectionDate",
    undefined,
    (i) => (i.status || "").toLowerCase() === "pending"
  );
  const failedTrend = calculateTrendData(
    inspections,
    "inspectionDate",
    undefined,
    (i) => (i.status || "").toLowerCase() === "failed"
  );

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Inspections",
      count: s.total,
      amount: `${passRate}% pass rate`,
      changePercent: allTrend.percentage,
      sparklineData: allTrend.sparklineData,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "in progress",
      label: "In Progress",
      count: s.inProgress,
      amount: "Active workload",
      changePercent: inProgressTrend.percentage,
      sparklineData: inProgressTrend.sparklineData,
      accentColor: "#8B2CF5",
      activeBackground: "linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)",
    },
    {
      id: "passed",
      label: "Passed",
      count: s.passed,
      amount: "Approved",
      changePercent: passedTrend.percentage,
      sparklineData: passedTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "pending",
      label: "Pending",
      count: s.pending,
      amount: "Action required",
      changePercent: pendingTrend.percentage,
      sparklineData: pendingTrend.sparklineData,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "failed",
      label: "Failed",
      count: s.failed,
      amount: "Defects / NCR",
      changePercent: failedTrend.percentage,
      sparklineData: failedTrend.sparklineData,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
  ];

  const columns: ManagementTableColumn<QualityInspection>[] = [
    {
      header: "Inspection ID",
      className: "w-[140px] whitespace-nowrap",
      cell: (row) => (
        <span className="font-semibold text-[#9E0000] text-[13px]">
          {row.inspectionNumber || `QI-${row.id}`}
        </span>
      ),
    },
    {
      header: "Inspector",
      className: "min-w-[190px]",
      cell: (row) => {
        const name = row.inspectorName || row.inspected_by_user_name || "Unknown";
        return (
          <div className="flex items-center gap-2.5 min-w-0">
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
      header: "Item",
      className: "w-[150px] whitespace-nowrap",
      cell: (row) => (
        <span className="text-[13px] font-medium text-gray-700">
          {row.itemNumber || "—"}
        </span>
      ),
    },
    {
      header: "Type",
      className: "w-[130px] whitespace-nowrap",
      cell: (row) => {
        const type = row.inspectionType || "Final";
        const style = TYPE_STYLE[type] ?? TYPE_STYLE.Final;
        return (
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
            style={{ background: style.bg, color: style.text }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
              style={{ background: style.dot }}
            />
            {type}
          </span>
        );
      },
    },
    {
      header: "Date",
      className: "w-[125px] whitespace-nowrap",
      cell: (row) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(row.inspectionDate || row.createdAt)}
        </span>
      ),
    },
    {
      header: "Status",
      className: "w-[135px] whitespace-nowrap",
      cell: (row) => {
        const status = row.status || "Passed";
        const style = STATUS_STYLE[status.toLowerCase()] ?? STATUS_STYLE.pending;
        return (
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
            style={{ background: style.bg, color: style.text }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
              style={{ background: style.dot }}
            />
            {status}
          </span>
        );
      },
    },
    {
      header: "Action",
      className: "w-[92px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (row) => (
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(row.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            title="Delete"
            aria-label="Delete inspection"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/quality-control/edit/${row.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Edit"
            aria-label="Edit inspection"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const reportsLinkButton = (
    <button
      type="button"
      onClick={() => navigate("/quality-control/reports")}
      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-gray-200 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.02)] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
    >
      <ClipboardList className="w-4 h-4 text-gray-500" />
      Quality Reports
    </button>
  );

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title="Quality Control Management"
        headerExtra={reportsLinkButton}
        primaryActionLabel="New Inspection"
        onPrimaryAction={() => navigate("/quality-control/create")}
        getExportDate={(q) => q.inspectionDate || q.createdAt}
        onExport={(rows) =>
          exportToCsv(`inspections-${new Date().toISOString().slice(0, 10)}`, rows, [
            { header: "Inspection No", value: (q) => q.inspectionNumber },
            {
              header: "Inspector",
              value: (q) => q.inspectorName || q.inspected_by_user_name || "",
            },
            { header: "Item Number", value: (q) => q.itemNumber || "" },
            { header: "Type", value: (q) => q.inspectionType || "" },
            { header: "Status", value: (q) => q.status || "" },
            {
              header: "Date",
              value: (q) => fmtDate(q.inspectionDate || q.createdAt),
            },
          ])
        }
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => setActiveFilter(id)}
        searchPlaceholder="Search Inspection, Item, Inspector..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedInspections}
        columns={columns}
        getRowKey={(q) => q.id}
        getRowLink={(q) => `/quality-control/view/${q.id}`}
        pageSize={12}
        emptyTitle="No inspections found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />
    </DashboardLayout>
  );
};
