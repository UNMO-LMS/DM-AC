import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Archive,
  CheckCircle2,
  Edit,
  FileEdit,
  FileText,
  Layers,
  Package,
  Percent,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { calculateTrendData } from "../../lib/trendUtils";
import { DashboardSidebar } from "../../components/dashboard/DashboardSidebar";
import { DashboardInsightsDrawer } from "../../components/dashboard/DashboardInsightsDrawer";
import { DashboardInsightsTriggerRow } from "../../components/dashboard/DashboardInsightsTriggerRow";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { useRfqs } from "../../hooks/useRfqs";
import { rfqService } from "../../api/rfqService";
import { exportToCsv } from "../../lib/exportCsv";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { Rfq } from "../../types/rfq.types";
import { normalizeRfqStatus, parseRfqJson, rfqScopeLabel } from "../../types/rfq.types";
import { RfqCharts } from "./RfqCharts";
import { RfqStatusPill } from "../../components/rfqs/RfqStatusPill";

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";


export const RfqList: React.FC = () => {
  const navigate = useNavigate();
  const { loading, error, rfqs, stats, refetch } = useRfqs();
  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("recent");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);

  const handleDelete = (id: number) => {
    showConfirmModal({
      title: "Delete this RFQ?",
      message: "You won't be able to revert this RFQ.",
      confirmText: "Yes, delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await rfqService.remove(id);
          showSuccessToast("RFQ deleted");
          refetch();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete RFQ");
        }
      },
    });
  };

  const handleBulkDelete = (clearSelection: () => void) => {
    showConfirmModal({
      title: `Delete ${selectedIds.length} selected RFQ(s)?`,
      confirmText: "Yes, delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await Promise.all(selectedIds.map((id) => rfqService.remove(id)));
          showSuccessToast("RFQs deleted");
          clearSelection();
          refetch();
        } catch {
          toast.error("Failed to delete some RFQs");
        }
      },
    });
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !stats) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-full p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load RFQs</p>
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

  const k = stats.kpis;
  const allTrend = calculateTrendData(rfqs, "createdAt");
  const draftTrend = calculateTrendData(rfqs, "createdAt", undefined, (r) => r.status === "draft");
  const sentTrend = calculateTrendData(rfqs, "createdAt", undefined, (r) => r.status === "sent");
  const answeredTrend = calculateTrendData(rfqs, "createdAt", undefined, (r) => r.status === "answered");
  const closedTrend = calculateTrendData(rfqs, "createdAt", undefined, (r) => r.status === "closed");

  const statCards: StatCardData[] = [
    {
      title: "All RFQs",
      value: k.total,
      subtitle: `${stats.performance.avgItems} avg items`,
      percentage: allTrend.percentage,
      icon: <FileText className="text-[#A00000] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: allTrend.sparklineData,
      sparklineColor: "#A00000",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
    },
    {
      title: "Draft",
      value: k.draft,
      subtitle: "In progress",
      percentage: draftTrend.percentage,
      icon: <FileEdit className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: draftTrend.sparklineData,
      sparklineColor: "#D97706",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
    },
    {
      title: "Sent",
      value: k.sent,
      subtitle: "Awaiting response",
      percentage: sentTrend.percentage,
      icon: <Send className="text-[#2563EB] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#EFF6FF]",
      sparklineData: sentTrend.sparklineData,
      sparklineColor: "#2563EB",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#dbeafe_0%,_transparent_60%)]",
    },
    {
      title: "Answered",
      value: k.answered,
      subtitle: `${stats.performance.responseRate}% response rate`,
      percentage: answeredTrend.percentage,
      icon: <CheckCircle2 className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#ECFDF5]",
      sparklineData: answeredTrend.sparklineData,
      sparklineColor: "#059669",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#d1fae5_0%,_transparent_60%)]",
    },
    {
      title: "Closed",
      value: k.closed,
      subtitle: "Completed",
      percentage: closedTrend.percentage,
      icon: <Archive className="text-[#6B7280] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F3F4F6]",
      sparklineData: closedTrend.sparklineData,
      sparklineColor: "#6B7280",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#f3f4f6_0%,_transparent_60%)]",
    },
  ];

  const columns: ColumnDef<Rfq>[] = [
    {
      header: "RFQ Reference",
      className: "w-[160px]",
      cell: (r) => (
        <span className="font-bold text-gray-900">{r.rfqNumber || `RFQ#${r.id}`}</span>
      ),
    },
    {
      header: "Scope",
      className: "w-[150px]",
      cell: (r) => (
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#F5F3FA] flex items-center justify-center shrink-0">
            {r.scope === "item" ? (
              <Layers className="w-4 h-4 text-[#6B46C1]" />
            ) : (
              <Package className="w-4 h-4 text-[#2563EB]" />
            )}
          </div>
          <span className="font-semibold text-gray-800 text-sm">{rfqScopeLabel(r.scope)}</span>
        </div>
      ),
    },
    {
      header: "Status",
      className: "w-[130px]",
      cell: (r) => <RfqStatusPill status={r.status} />,
    },
    {
      header: "Date Created",
      className: "w-[120px]",
      cell: (r) => <span className="text-gray-600">{fmtDate(r.createdAt)}</span>,
    },
    {
      header: "Components",
      className: "w-[110px]",
      cell: (r) => {
        const count = parseRfqJson(r.items).length;
        return (
          <span className="text-sm font-semibold text-gray-700">
            {count} {count === 1 ? "item" : "items"}
          </span>
        );
      },
    },
    {
      header: "Vendors Contacted",
      className: "w-[140px]",
      cell: (r) => {
        const count = parseRfqJson(r.vendors).length;
        return (
          <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-700">
            <Users className="w-4 h-4 text-gray-400" />
            {count} {count === 1 ? "vendor" : "vendors"}
          </div>
        );
      },
    },
    {
      header: "Action",
      className: "w-[100px]",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/rfqs/edit/${r.id}`);
            }}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
            title="View / Resume"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(r.id);
            }}
            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
            title="Delete"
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
          label: "Response Rate",
          value: `${stats.performance.responseRate}%`,
          icon: <CheckCircle2 className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#F0FDF4]",
          iconColor: "text-[#059669]",
        },
        {
          label: "Avg Items / RFQ",
          value: String(stats.performance.avgItems),
          icon: <Layers className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#FFFBEB]",
          iconColor: "text-[#D97706]",
        },
        {
          label: "Total RFQs",
          value: String(k.total),
          icon: <Percent className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#EBF4FF]",
          iconColor: "text-[#2563EB]",
        },
      ]}
      recentActivity={stats.recentActivity.map((a, i) => ({
        id: i,
        action: a.action,
        company: a.details,
        time: a.time,
        type: "rfq",
        href: (a.action?.includes("Deleted") || a.rfqId == null) ? undefined : `/rfqs/edit/${a.rfqId}`,
      }))}
      topEntitiesTitle="Recent RFQs"
      topEntities={rfqs.slice(0, 3).map((r) => ({
        id: r.id,
        name: r.rfqNumber || `RFQ#${r.id}`,
        subtitle: rfqScopeLabel(r.scope),
        value: `${parseRfqJson(r.vendors).length} vendors`,
        subvalue: r.status || "Draft",
        href: `/rfqs/edit/${r.id}`,
      }))}
    />
  );

  return (
    <DashboardLayout>
      <DashboardInsightsDrawer title="RFQ Insights & Activity" panel={insightsPanel}>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
        <div className="w-full min-w-0 flex flex-col gap-6 pb-8">
            <DashboardInsightsTriggerRow />
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 sm:gap-4 lg:gap-5 w-full min-w-0">
              {statCards.map((card, idx) => (
                <StatCard key={idx} {...card} index={idx} />
              ))}
            </div>
            <RfqCharts trend={stats.trend} funnel={stats.funnel} />
            <DataTable
              title="All Requests for Quotation"
              description="Overview of vendor RFQs"
              data={rfqs}
              columns={columns}
              getRowLink={(r) => `/rfqs/edit/${r.id}`}
              searchPlaceholder="Search RFQs, scope, status..."
              searchPredicate={(r, term) => {
                const s = term.toLowerCase();
                return (
                  (r.rfqNumber?.toLowerCase().includes(s) ?? false) ||
                  (r.scope?.toLowerCase().includes(s) ?? false) ||
                  (r.status?.toLowerCase().includes(s) ?? false) ||
                  (r.subject?.toLowerCase().includes(s) ?? false)
                );
              }}
              filterOptions={[
                { label: "All Statuses", value: "all" },
                { label: "Draft", value: "draft" },
                { label: "Sent", value: "sent" },
                { label: "Answered", value: "answered" },
                { label: "Closed", value: "closed" },
              ]}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              filterPredicate={(r, f) =>
                !f || f === "all" || normalizeRfqStatus(r.status) === f
              }
              sortOptions={[
                { label: "Most Recent", value: "recent" },
                { label: "Oldest", value: "oldest" },
                { label: "RFQ ID High → Low", value: "id_desc" },
                { label: "RFQ ID Low → High", value: "id_asc" },
              ]}
              activeSort={activeSort}
              onSortChange={setActiveSort}
              sortPredicate={(a, b, sortValue) => {
                if (sortValue === "recent")
                  return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
                if (sortValue === "oldest")
                  return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
                if (sortValue === "id_desc") return b.id - a.id;
                if (sortValue === "id_asc") return a.id - b.id;
                return 0;
              }}
              onExport={(rows) =>
                exportToCsv(`rfqs-${new Date().toISOString().slice(0, 10)}`, rows, [
                  { header: "RFQ Reference", value: (r) => r.rfqNumber || `RFQ#${r.id}` },
                  { header: "Scope", value: (r) => rfqScopeLabel(r.scope) },
                  { header: "Status", value: (r) => r.status || "" },
                  { header: "Created", value: (r) => fmtDate(r.createdAt) },
                  { header: "Items", value: (r) => String(parseRfqJson(r.items).length) },
                  { header: "Vendors", value: (r) => String(parseRfqJson(r.vendors).length) },
                ])
              }
              selectable
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              getItemId={(r) => r.id}
              renderBulkActions={(ids, clear) =>
                ids.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => handleBulkDelete(clear)}
                    className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    Delete ({ids.length})
                  </button>
                ) : null
              }
            />
        </div>
      </div>
      </DashboardInsightsDrawer>
    </DashboardLayout>
  );
};
