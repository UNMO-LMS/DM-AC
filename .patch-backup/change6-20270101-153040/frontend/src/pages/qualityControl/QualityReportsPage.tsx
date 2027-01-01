import React, { useCallback, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { useQualityReports } from "../../hooks/useQualityReports";
import { qualityReportService } from "../../api/qualityReportService";
import { calculateTrendData } from "../../lib/trendUtils";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import type {
  QualityReport,
  QualityReportFilters,
  QualityReportResult,
} from "../../types/qualityReport.types";
import { QualityResultPill } from "../../components/quality/QualityResultPill";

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

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Results", value: "all" },
  { label: "Pass", value: "pass" },
  { label: "Fail", value: "fail" },
  { label: "Conditional", value: "conditional" },
  { label: "Pending", value: "pending" },
  { label: "Quarantined", value: "quarantined" },
];

export const QualityReportsPage: React.FC = () => {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("all");

  const filters: QualityReportFilters = useMemo(
    () => ({
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      result: (activeFilter === "all" ? "all" : activeFilter) as
        | QualityReportResult
        | "all",
    }),
    [dateFrom, dateTo, activeFilter]
  );

  const { reports, loading, error } = useQualityReports(filters);

  const sortedReports = useMemo(
    () =>
      [...reports].sort(
        (a, b) =>
          new Date(b.inspectionDate || 0).getTime() -
          new Date(a.inspectionDate || 0).getTime()
      ),
    [reports]
  );

  const searchPredicate = useCallback((row: QualityReport, term: string) => {
    const q = term.toLowerCase();
    return (
      row.jobNumber.toLowerCase().includes(q) ||
      row.jobId.toLowerCase().includes(q) ||
      row.inspector.toLowerCase().includes(q) ||
      (row.notes?.toLowerCase().includes(q) ?? false)
    );
  }, []);

  const statusPredicate = useCallback((row: QualityReport, filterValue: string) => {
    if (!filterValue || filterValue === "all") return true;
    const res = (row.result || "").toLowerCase();
    return res === filterValue.toLowerCase() || res.includes(filterValue.toLowerCase());
  }, []);

  const handleExport = useCallback(async () => {
    try {
      const blob = await qualityReportService.exportCsv(filters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `quality-reports-${dateFrom || "all"}-to-${dateTo || "all"}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("CSV exported");
    } catch {
      toast.error("Export failed");
    }
  }, [filters, dateFrom, dateTo]);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full min-h-[60vh] p-12">
          <div className="animate-spin rounded-full h-11 w-11 border-b-2 border-[#9E0000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex flex-col items-center justify-center h-full min-h-[60vh] p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">
            Could not load quality reports
          </p>
          <p className="text-sm text-gray-500">{error}</p>
        </div>
      </DashboardLayout>
    );
  }

  const pass = reports.filter((r) => r.result === "pass").length;
  const fail = reports.filter((r) => r.result === "fail").length;
  const conditional = reports.filter((r) => r.result === "conditional").length;
  const pendingOrOther = reports.filter(
    (r) => !["pass", "fail", "conditional"].includes((r.result || "").toLowerCase())
  ).length;
  const passRate = reports.length ? Math.round((pass / reports.length) * 100) : 0;

  const allTrend = calculateTrendData(reports, "inspectionDate");
  const passTrend = calculateTrendData(
    reports,
    "inspectionDate",
    undefined,
    (r) => r.result === "pass"
  );
  const failTrend = calculateTrendData(
    reports,
    "inspectionDate",
    undefined,
    (r) => r.result === "fail"
  );
  const condTrend = calculateTrendData(
    reports,
    "inspectionDate",
    undefined,
    (r) => r.result === "conditional"
  );
  const pendingTrend = calculateTrendData(
    reports,
    "inspectionDate",
    undefined,
    (r) => !["pass", "fail", "conditional"].includes((r.result || "").toLowerCase())
  );

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Reports",
      count: reports.length,
      amount: `${passRate}% pass rate`,
      changePercent: allTrend.percentage,
      sparklineData: allTrend.sparklineData,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "pass",
      label: "Passed",
      count: pass,
      amount: "Approved",
      changePercent: passTrend.percentage,
      sparklineData: passTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "fail",
      label: "Failed",
      count: fail,
      amount: "Requires action",
      changePercent: failTrend.percentage,
      sparklineData: failTrend.sparklineData,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
    {
      id: "conditional",
      label: "Conditional",
      count: conditional,
      amount: "Partial acceptance",
      changePercent: condTrend.percentage,
      sparklineData: condTrend.sparklineData,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "pending",
      label: "Pending / Other",
      count: pendingOrOther,
      amount: "In review",
      changePercent: pendingTrend.percentage,
      sparklineData: pendingTrend.sparklineData,
      accentColor: "#8B2CF5",
      activeBackground: "linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)",
    },
  ];

  const columns: ManagementTableColumn<QualityReport>[] = [
    {
      header: "Inspection",
      className: "w-[150px] whitespace-nowrap",
      cell: (row) => (
        <span className="font-semibold text-[#9E0000] text-[13px]">
          {row.jobNumber}
        </span>
      ),
    },
    {
      header: "Job ID",
      className: "w-[120px] whitespace-nowrap",
      cell: (row) => (
        <span className="text-[13px] font-medium text-gray-700">
          {row.jobId}
        </span>
      ),
    },
    {
      header: "Inspector",
      className: "min-w-[180px]",
      cell: (row) => {
        const name = row.inspector || "Unknown";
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
      header: "Defects",
      className: "w-[95px] text-right whitespace-nowrap",
      headerClassName: "text-right",
      cell: (row) => (
        <span className="text-[13px] font-semibold text-gray-800 tabular-nums">
          {row.defectCount}
        </span>
      ),
    },
    {
      header: "Notes",
      className: "min-w-[200px]",
      cell: (row) => (
        <span className="text-[13px] text-gray-500 truncate max-w-[240px] block">
          {row.notes || "—"}
        </span>
      ),
    },
    {
      header: "Date",
      className: "w-[125px] whitespace-nowrap",
      cell: (row) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(row.inspectionDate)}
        </span>
      ),
    },
    {
      header: "Result",
      className: "w-[130px] whitespace-nowrap",
      cell: (row) => <QualityResultPill result={row.result} />,
    },
  ];

  const dateFilterControls = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-gray-200 bg-white text-[12px] text-gray-600">
        <span className="font-medium text-gray-400">From</span>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="Filter from date"
          className="bg-transparent text-gray-800 font-medium focus:outline-none cursor-pointer"
        />
      </div>
      <div className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-gray-200 bg-white text-[12px] text-gray-600">
        <span className="font-medium text-gray-400">To</span>
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="Filter to date"
          className="bg-transparent text-gray-800 font-medium focus:outline-none cursor-pointer"
        />
      </div>
      {(dateFrom || dateTo) && (
        <button
          type="button"
          onClick={() => {
            setDateFrom("");
            setDateTo("");
          }}
          className="h-9 px-2.5 rounded-lg border border-gray-200 bg-white text-[12px] font-semibold text-gray-600 hover:text-gray-900 hover:bg-gray-50 cursor-pointer"
        >
          Clear
        </button>
      )}
    </div>
  );

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title="Quality Reports"
        subtitle="Quality inspection report rollup"
        headerExtra={dateFilterControls}
        onExport={() => handleExport()}
        disableCsvDatePrompt
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => setActiveFilter(id)}
        searchPlaceholder="Search inspection, job, inspector..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedReports}
        columns={columns}
        getRowKey={(row) => row.id}
        pageSize={12}
        emptyTitle="No quality reports found"
        emptyDescription="Try adjusting your date range, search term, or result filter."
      />
    </DashboardLayout>
  );
};
