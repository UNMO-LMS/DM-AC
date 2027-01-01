import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Layers, Package, Pencil, Trash2, Users } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { useRfqs } from "../../hooks/useRfqs";
import { rfqService } from "../../api/rfqService";
import { calculateTrendData } from "../../lib/trendUtils";
import { exportToCsv } from "../../lib/exportCsv";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import {
  normalizeRfqStatus,
  parseRfqJson,
  rfqScopeLabel,
  type Rfq,
} from "../../types/rfq.types";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  draft: { bg: "#F3E8FF", text: "#9333EA", dot: "#A855F7" },
  sent: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  answered: { bg: "#DCFCE7", text: "#15803D", dot: "#16A34A" },
  closed: { bg: "#F3F4F6", text: "#4B5563", dot: "#9CA3AF" },
};

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Draft", value: "draft" },
  { label: "Sent", value: "sent" },
  { label: "Answered", value: "answered" },
  { label: "Closed", value: "closed" },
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

const formatStatusLabel = (raw?: string | null) => {
  const s = String(raw || "Draft").trim().replace(/_/g, " ");
  return s
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
};

export const RfqList: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, error, rfqs, stats, refetch } = useRfqs();
  const [activeFilter, setActiveFilter] = useState("all");

  useEffect(() => {
    if (location.pathname === "/rfqs" || location.pathname === "/rfqs/") {
      refetch();
    }
  }, [location.pathname, refetch]);

  const handleDelete = useCallback(
    (id: number) => {
      showConfirmModal({
        title: "Delete this RFQ?",
        message: "You won't be able to revert this RFQ.",
        confirmText: "Yes, delete",
        cancelText: "Cancel",
        type: "danger",
        onConfirm: async () => {
          try {
            await rfqService.remove(id);
            showSuccessToast("RFQ deleted successfully");
            refetch();
          } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to delete RFQ");
          }
        },
      });
    },
    [refetch]
  );

  const sortedRfqs = useMemo(
    () =>
      [...rfqs].sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      ),
    [rfqs]
  );

  const searchPredicate = useCallback((r: Rfq, term: string) => {
    const s = term.toLowerCase();
    return (
      (r.rfqNumber?.toLowerCase().includes(s) ?? false) ||
      (r.scope?.toLowerCase().includes(s) ?? false) ||
      rfqScopeLabel(r.scope).toLowerCase().includes(s) ||
      (r.status?.toLowerCase().includes(s) ?? false) ||
      (r.subject?.toLowerCase().includes(s) ?? false) ||
      (r.internalNotes?.toLowerCase().includes(s) ?? false)
    );
  }, []);

  const statusPredicate = useCallback((r: Rfq, filterValue: string) => {
    if (!filterValue || filterValue === "all") return true;
    return normalizeRfqStatus(r.status) === filterValue.toLowerCase();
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
            Could not load RFQs
          </p>
          <p className="text-sm text-gray-500 mb-6">{error || "Unknown error"}</p>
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

  const k = stats.kpis;
  const allTrend = calculateTrendData(rfqs, "createdAt");
  const draftTrend = calculateTrendData(
    rfqs,
    "createdAt",
    undefined,
    (r) => normalizeRfqStatus(r.status) === "draft"
  );
  const sentTrend = calculateTrendData(
    rfqs,
    "createdAt",
    undefined,
    (r) => normalizeRfqStatus(r.status) === "sent"
  );
  const answeredTrend = calculateTrendData(
    rfqs,
    "createdAt",
    undefined,
    (r) => normalizeRfqStatus(r.status) === "answered"
  );
  const closedTrend = calculateTrendData(
    rfqs,
    "createdAt",
    undefined,
    (r) => normalizeRfqStatus(r.status) === "closed"
  );

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All RFQs",
      count: k.total,
      amount: `${stats.performance.avgItems} avg items`,
      changePercent: allTrend.percentage,
      sparklineData: allTrend.sparklineData,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "draft",
      label: "Draft",
      count: k.draft,
      amount: "In progress",
      changePercent: draftTrend.percentage,
      sparklineData: draftTrend.sparklineData,
      accentColor: "#8B2CF5",
      activeBackground: "linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)",
    },
    {
      id: "sent",
      label: "Sent",
      count: k.sent,
      amount: "Awaiting response",
      changePercent: sentTrend.percentage,
      sparklineData: sentTrend.sparklineData,
      accentColor: "#2563EB",
      activeBackground: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
    },
    {
      id: "answered",
      label: "Answered",
      count: k.answered,
      amount: `${stats.performance.responseRate}% response`,
      changePercent: answeredTrend.percentage,
      sparklineData: answeredTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "closed",
      label: "Closed",
      count: k.closed,
      amount: "Completed",
      changePercent: closedTrend.percentage,
      sparklineData: closedTrend.sparklineData,
      accentColor: "#4B5563",
      activeBackground: "linear-gradient(135deg, #4B5563 0%, #374151 100%)",
    },
  ];

  const columns: ManagementTableColumn<Rfq>[] = [
    {
      header: "RFQ Reference",
      className: "min-w-[170px]",
      cell: (r) => (
        <div className="leading-tight">
          <div className="font-semibold text-[#9E0000] text-[13px]">
            {r.rfqNumber || `RFQ#${r.id}`}
          </div>
          {r.subject ? (
            <div className="text-[11px] text-gray-400 mt-0.5 max-w-[220px] truncate">
              {r.subject}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      header: "Scope",
      className: "w-[170px] whitespace-nowrap",
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              r.scope === "item" ? "bg-[#F5F3FA]" : "bg-[#EFF6FF]"
            }`}
          >
            {r.scope === "item" ? (
              <Layers className="w-3.5 h-3.5 text-[#6B46C1]" />
            ) : (
              <Package className="w-3.5 h-3.5 text-[#2563EB]" />
            )}
          </div>
          <span className="font-semibold text-[#111827] text-[13px]">
            {rfqScopeLabel(r.scope)}
          </span>
        </div>
      ),
    },
    {
      header: "Components",
      className: "w-[130px] whitespace-nowrap",
      cell: (r) => {
        const count = parseRfqJson(r.items).length;
        return (
          <span className="text-[13px] font-medium text-gray-700 tabular-nums">
            {count} {count === 1 ? "item" : "items"}
          </span>
        );
      },
    },
    {
      header: "Vendors Contacted",
      className: "w-[160px] whitespace-nowrap",
      cell: (r) => {
        const count = parseRfqJson(r.vendors).length;
        return (
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-gray-700 tabular-nums">
            <Users className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            {count} {count === 1 ? "vendor" : "vendors"}
          </div>
        );
      },
    },
    {
      header: "Created",
      className: "w-[125px] whitespace-nowrap",
      cell: (r) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(r.createdAt)}
        </span>
      ),
    },
    {
      header: "Updated",
      className: "w-[125px] whitespace-nowrap",
      cell: (r) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(r.updatedAt || r.createdAt)}
        </span>
      ),
    },
    {
      header: "Status",
      className: "w-[130px] whitespace-nowrap",
      cell: (r) => {
        const key = normalizeRfqStatus(r.status);
        const style = STATUS_STYLE[key] ?? STATUS_STYLE.draft;
        return (
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
            style={{ background: style.bg, color: style.text }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
              style={{ background: style.dot }}
            />
            {formatStatusLabel(r.status)}
          </span>
        );
      },
    },
    {
      header: "Action",
      className: "w-[92px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (r) => (
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(r.id);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            title="Delete"
            aria-label="Delete RFQ"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/rfqs/edit/${r.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Edit"
            aria-label="Edit RFQ"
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
        title="RFQ Management"
        primaryActionLabel="New RFQ"
        onPrimaryAction={() => navigate("/rfqs/add")}
        getExportDate={(r) => r.createdAt}
        onExport={(rows) =>
          exportToCsv(`rfqs-${new Date().toISOString().slice(0, 10)}`, rows, [
            { header: "RFQ Reference", value: (r) => r.rfqNumber || `RFQ#${r.id}` },
            { header: "Scope", value: (r) => rfqScopeLabel(r.scope) },
            { header: "Subject", value: (r) => r.subject || "" },
            { header: "Status", value: (r) => r.status || "" },
            { header: "Created", value: (r) => fmtDate(r.createdAt) },
            { header: "Updated", value: (r) => fmtDate(r.updatedAt || r.createdAt) },
            { header: "Components", value: (r) => String(parseRfqJson(r.items).length) },
            { header: "Vendors Contacted", value: (r) => String(parseRfqJson(r.vendors).length) },
          ])
        }
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => setActiveFilter(id)}
        searchPlaceholder="Search RFQ..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedRfqs}
        columns={columns}
        getRowKey={(r) => r.id}
        getRowLink={(r) => `/rfqs/edit/${r.id}`}
        pageSize={12}
        emptyTitle="No RFQs found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />
    </DashboardLayout>
  );
};
