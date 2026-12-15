import React, { useMemo, useState } from "react";
import { ClipboardCheck, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { useQualityReports } from "../../hooks/useQualityReports";
import { qualityReportService } from "../../api/qualityReportService";
import type { QualityReport, QualityReportFilters, QualityReportResult } from "../../types/qualityReport.types";
import { QualityResultPill } from "../../components/quality/QualityResultPill";

const fmtDate = (d: string) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

const RESULT_FILTERS: { key: QualityReportResult | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pass", label: "Pass" },
  { key: "fail", label: "Fail" },
  { key: "conditional", label: "Conditional" },
];

export const QualityReportsPage: React.FC = () => {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [resultFilter, setResultFilter] = useState<QualityReportResult | "all">("all");

  const filters: QualityReportFilters = useMemo(
    () => ({
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      result: resultFilter,
    }),
    [dateFrom, dateTo, resultFilter]
  );

  const { reports, loading, error } = useQualityReports(filters);

  const stats: StatCardData[] = useMemo(() => {
    const pass = reports.filter((r) => r.result === "pass").length;
    const fail = reports.filter((r) => r.result === "fail").length;
    const conditional = reports.filter((r) => r.result === "conditional").length;
    const passRate = reports.length ? Math.round((pass / reports.length) * 100) : 0;
    return [
      {
        title: "Total Reports",
        value: reports.length,
        subtitle: "Filtered inspections",
        percentage: "",
        icon: <ClipboardCheck className="text-[#A00000] w-[26px] h-[26px]" />,
        iconBgColor: "bg-[#FDF4F6]",
        sparklineData: [],
        sparklineColor: "#A00000",
        gradientClass: "",
      },
      {
        title: "Pass Rate",
        value: `${passRate}%`,
        subtitle: `${pass} passed`,
        percentage: "",
        icon: <CheckCircle2 className="text-[#047857] w-[26px] h-[26px]" />,
        iconBgColor: "bg-[#ECFDF5]",
        sparklineData: [],
        sparklineColor: "#047857",
        gradientClass: "",
      },
      {
        title: "Failed",
        value: fail,
        subtitle: "Requires action",
        percentage: "",
        icon: <XCircle className="text-[#B91C1C] w-[26px] h-[26px]" />,
        iconBgColor: "bg-[#FEF2F2]",
        sparklineData: [],
        sparklineColor: "#B91C1C",
        gradientClass: "",
      },
      {
        title: "Conditional",
        value: conditional,
        subtitle: "Partial acceptance",
        percentage: "",
        icon: <AlertTriangle className="text-[#B45309] w-[26px] h-[26px]" />,
        iconBgColor: "bg-[#FFFBEB]",
        sparklineData: [],
        sparklineColor: "#B45309",
        gradientClass: "",
      },
    ];
  }, [reports]);

  const columns: ColumnDef<QualityReport>[] = [
    {
      header: "Inspection",
      cell: (row) => <span className="font-semibold text-gray-900">{row.jobNumber}</span>,
    },
    {
      header: "Job ID",
      cell: (row) => row.jobId,
    },
    {
      header: "Date",
      cell: (row) => fmtDate(row.inspectionDate),
    },
    {
      header: "Inspector",
      cell: (row) => row.inspector,
    },
    {
      header: "Result",
      cell: (row) => <QualityResultPill result={row.result} />,
    },
    {
      header: "Defects",
      cell: (row) => <span className="font-mono">{row.defectCount}</span>,
    },
    {
      header: "Notes",
      cell: (row) => (
        <span className="text-gray-500 text-sm truncate max-w-[200px] block">{row.notes || "—"}</span>
      ),
    },
  ];

  const handleExport = async () => {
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
  };

  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
  const [activeSort, setActiveSort] = useState("recent");

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto flex flex-col gap-6 pb-12">

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5 w-full min-w-0">
        {stats.map((card, idx) => (
          <StatCard key={card.title} {...card} index={idx} />
        ))}
      </div>

      <div className="flex flex-wrap gap-3 items-end bg-white rounded-[24px] border border-gray-100 p-4">
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">From</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-full border border-gray-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">To</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-full border border-gray-200 px-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {RESULT_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setResultFilter(f.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
                resultFilter === f.key ? "bg-[#A00000] text-white" : "bg-gray-100 text-gray-600"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#A00000]" />
        </div>
      ) : error ? (
        <div className="text-red-600 text-sm">{error}</div>
      ) : (
        <DataTable
          data={reports}
          columns={columns}
          title="Quality Reports"
          searchPlaceholder="Search inspection / job…"
          description="Quality inspection report rollup"
          onExport={() => handleExport()}
          disableCsvDatePrompt
          searchPredicate={(row, term) => {
            const q = term.toLowerCase();
            return (
              row.jobNumber.toLowerCase().includes(q) ||
              row.jobId.toLowerCase().includes(q) ||
              row.inspector.toLowerCase().includes(q)
            );
          }}
          filterOptions={[
            { label: "All Results", value: "all" },
            { label: "Pass", value: "pass" },
            { label: "Fail", value: "fail" },
            { label: "Conditional", value: "conditional" },
            { label: "Pending", value: "pending" },
            { label: "Quarantined", value: "quarantined" },
          ]}
          activeFilter={resultFilter}
          onFilterChange={(v) => setResultFilter(v as any)}
          filterPredicate={(row, f) => {
            if (!f || f === "all") return true;
            const res = (row.result || "").toLowerCase();
            return res === f.toLowerCase() || res.includes(f.toLowerCase());
          }}
          sortOptions={[
            { label: "Most Recent", value: "recent" },
            { label: "Oldest", value: "oldest" },
            { label: "Defects High → Low", value: "defects_high" },
          ]}
          activeSort={activeSort}
          onSortChange={setActiveSort}
          sortPredicate={(a, b, sortValue) => {
            if (sortValue === "recent") return new Date(b.inspectionDate || 0).getTime() - new Date(a.inspectionDate || 0).getTime();
            if (sortValue === "oldest") return new Date(a.inspectionDate || 0).getTime() - new Date(b.inspectionDate || 0).getTime();
            if (sortValue === "defects_high") return (b.defectCount || 0) - (a.defectCount || 0);
            return 0;
          }}
          selectable
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          getItemId={(row) => row.id}
          renderBulkActions={(ids, clearSelection) => (
            <>
              <button
                onClick={() => {
                  toast.success(`Exported ${ids.length} Quality Report(s)`);
                  clearSelection();
                }}
                className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700 transition-colors border-b border-gray-50"
              >
                Export Selected ({ids.length})
              </button>
              <button
                onClick={() => {
                  toast.success(`Marked ${ids.length} Report(s) as Passed`);
                  clearSelection();
                }}
                className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700 transition-colors"
              >
                Mark as Passed
              </button>
            </>
          )}
        />
      )}
    </div>
    </DashboardLayout>
  );
};
