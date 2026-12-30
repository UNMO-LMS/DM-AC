import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Pencil } from "lucide-react";
import toast from "react-hot-toast";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { useJobs } from "../../hooks/useJobs";
import { JobStatusPill } from "../../components/jobs/JobStatusPill";
import { JobTypePill } from "../../components/jobs/JobTypePill";
import { JobResourcePill } from "../../components/jobs/JobResourcePill";
import { exportToCsv } from "../../lib/exportCsv";
import { calculateTrendData } from "../../lib/trendUtils";
import { getAvatarColor } from "../../lib/tableConfig";
import {
  fmtJobCurrency,
  fmtJobDate,
  formatJobTableId,
  getExportStatus,
  getJobCategory,
  getJobListCustomerItemLabels,
  truncateJobListCaption,
  type JobCategoryKey,
  getJobStatusKey,
  matchesJobStatusFilter,
  matchesJobTypeFilter,
} from "../../lib/jobUtils";
import { getJobResourceAllocationStatus } from "../../lib/jobLifecycleRules";
import type {
  JobListItem,
  JobStatusFilter,
  JobTypeFilter,
} from "../../types/job.types";

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Active / In Progress", value: "in-progress" },
  { label: "Pending", value: "pending" },
  { label: "On Hold", value: "on-hold" },
  { label: "Completed", value: "completed" },
  { label: "Cancelled", value: "cancelled" },
];

function resourceAllocationExportLabel(job: JobListItem): string {
  const s = getJobResourceAllocationStatus(job);
  if (s === "allocated") return "Yes";
  if (s === "not_required") return "N/A";
  return "No";
}

export const JobList: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [typeFilter, setTypeFilter] = useState<JobTypeFilter>("production");
  const [categoryFilter, setCategoryFilter] = useState<JobCategoryKey | "all">("all");
  const originParam = categoryFilter === "stock" ? "stock" : undefined;
  const { loading, error, jobs, stats, refetch } = useJobs(typeFilter, originParam);
  const [statusFilter, setStatusFilter] = useState<JobStatusFilter>("all");

  useEffect(() => {
    if (searchParams.get("createStockJob") === "1") {
      navigate("/jobs/create-stock", { replace: true });
    }
  }, [searchParams, navigate]);

  // Refresh when coming back to /jobs (e.g. after closing a job). useJobs already loads on mount,
  // so skip the first run — otherwise every visit downloads the full job list twice.
  const lastJobsPathRef = useRef(location.pathname);
  useEffect(() => {
    if (lastJobsPathRef.current === location.pathname) return;
    lastJobsPathRef.current = location.pathname;
    if (location.pathname === "/jobs" || location.pathname === "/jobs/") {
      refetch();
    }
  }, [location.pathname, refetch]);

  const baseJobs = useMemo(() => {
    return [...jobs]
      .filter((job) => {
        if (!matchesJobTypeFilter(job, typeFilter)) return false;
        if (categoryFilter !== "all" && categoryFilter !== "stock") {
          if (getJobCategory(job).key !== categoryFilter) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.created_at || (b as any).createdAt || 0).getTime() -
          new Date(a.created_at || (a as any).createdAt || 0).getTime()
      );
  }, [jobs, typeFilter, categoryFilter]);

  const blockedJobsCount = useMemo(
    () =>
      jobs.filter(
        (j) =>
          !j.is_operation &&
          (j.operation_jobs || []).some((op: any) => op.active_tool_breakage_block)
      ).length,
    [jobs]
  );

  const searchPredicate = useCallback((job: JobListItem, term: string) => {
    const s = term.toLowerCase().replace(/^#/g, "");
    const assignIds = (job as any).assignment_ids
      ? (job as any).assignment_ids.map(String)
      : [];
    return [
      job.job_number,
      String(job.id),
      ...assignIds,
      job.customer_name,
      job.item_title,
      job.sales_order_number,
      job.operation_name,
    ].some((f) => f?.toLowerCase().includes(s));
  }, []);

  const statusPredicate = useCallback((job: JobListItem, f: string) => {
    if (!f || f === "all") return true;
    if (f === "cancelled") return getJobStatusKey(job.status) === "cancelled";
    if (f === "on-hold") return getJobStatusKey(job.status) === "on-hold";
    const exportStatus = getExportStatus(job);
    if (f === "pending")
      return exportStatus === "Pending" && getJobStatusKey(job.status) !== "cancelled";
    if (f === "in-progress") return exportStatus === "In Progress";
    if (f === "completed") return exportStatus === "Completed";
    return matchesJobStatusFilter(f as JobStatusFilter, job.status);
  }, []);

  const handleCsvExport = useCallback(
    (rows: JobListItem[]) => {
      if (typeFilter === "operations") {
        exportToCsv("operations-export", rows, [
          { header: "Job ID", value: (j) => formatJobTableId(j) },
          { header: "Operation", value: (j) => j.operation_name || "" },
          { header: "Sequence", value: (j) => j.operation_sequence ?? "" },
          { header: "Type", value: (j) => getJobCategory(j).label },
          { header: "Customer", value: (j) => j.customer_name || "" },
          { header: "Item", value: (j) => j.item_title || "" },
          { header: "Status", value: (j) => getExportStatus(j) },
          {
            header: "Due Date",
            value: (j) => j.due_date || j.production_due_date || "",
          },
          {
            header: "Resources Allocated",
            value: (j) => resourceAllocationExportLabel(j),
          },
        ]);
        toast.success(`Exported ${rows.length} operation(s)`);
        return;
      }

      exportToCsv("jobs-export", rows, [
        { header: "Job ID", value: (j) => formatJobTableId(j) },
        { header: "Customer", value: (j) => j.customer_name || "" },
        { header: "Item", value: (j) => j.item_title || "" },
        { header: "Status", value: (j) => getExportStatus(j) },
        { header: "Type", value: (j) => getJobCategory(j).label },
        { header: "Cost", value: (j) => j.item_cost ?? 0 },
        { header: "Due Date", value: (j) => j.due_date || "" },
        { header: "Produced", value: (j) => j.produced_qty ?? 0 },
        { header: "Ordered", value: (j) => j.ordered_qty ?? 0 },
      ]);
      toast.success(`Exported ${rows.length} job(s)`);
    },
    [typeFilter]
  );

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
            Could not load jobs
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

  const allTrend = calculateTrendData(jobs, "created_at");
  const pendingTrend = calculateTrendData(jobs, "created_at", undefined, (j) => {
    const s = String(j.status || "")
      .toLowerCase()
      .replace(/[\s_-]+/g, "");
    return s === "pending" || s === "open";
  });
  const inProgressTrend = calculateTrendData(jobs, "created_at", undefined, (j) => {
    const s = String(j.status || "")
      .toLowerCase()
      .replace(/[\s_-]+/g, "");
    return s === "inprogress" || s === "active" || s === "processing";
  });
  const completedTrend = calculateTrendData(jobs, "created_at", undefined, (j) => {
    const s = String(j.status || "")
      .toLowerCase()
      .replace(/[\s_-]+/g, "");
    return s === "completed" || s === "done" || s === "closed";
  });
  const cancelledTrend = calculateTrendData(jobs, "created_at", undefined, (j) => {
    const s = String(j.status || "")
      .toLowerCase()
      .replace(/[\s_-]+/g, "");
    return s === "cancelled" || s === "canceled";
  });

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Jobs",
      count: stats.all,
      amount: fmtJobCurrency(stats.allValue),
      changePercent: allTrend.percentage,
      sparklineData: allTrend.sparklineData,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "pending",
      label: "Pending",
      count: stats.pending,
      amount: fmtJobCurrency(stats.pendingValue),
      changePercent: pendingTrend.percentage,
      sparklineData: pendingTrend.sparklineData,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "in-progress",
      label: "In Progress",
      count: stats.inProgress,
      amount: fmtJobCurrency(stats.inProgressValue),
      changePercent: inProgressTrend.percentage,
      sparklineData: inProgressTrend.sparklineData,
      accentColor: "#2563EB",
      activeBackground: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
    },
    {
      id: "completed",
      label: "Completed",
      count: stats.completed,
      amount: fmtJobCurrency(stats.completedValue),
      changePercent: completedTrend.percentage,
      sparklineData: completedTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "cancelled",
      label: "Cancelled",
      count: stats.cancelled,
      amount: fmtJobCurrency(stats.cancelledValue),
      changePercent: cancelledTrend.percentage,
      sparklineData: cancelledTrend.sparklineData,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
  ];

  const baseColumns: ManagementTableColumn<JobListItem>[] = [
    {
      header: "Job ID",
      className: "w-[125px] whitespace-nowrap",
      cell: (row) => (
        <span className="font-semibold text-[#9E0000] text-[13px]">
          {formatJobTableId(row)}
        </span>
      ),
    },
    {
      header: "Customer / Item",
      className: "min-w-[210px]",
      cell: (row) => {
        const { primary, secondary, avatarSeed } =
          getJobListCustomerItemLabels(row);
        const showPhoto =
          row.customer_profile_picture &&
          !row.is_stock_job &&
          row.job_origin !== "stock";
        const src = showPhoto
          ? row.customer_profile_picture!.startsWith("http") ||
            row.customer_profile_picture!.startsWith("/")
            ? row.customer_profile_picture!
            : `/${row.customer_profile_picture}`
          : null;
        return (
          <div className="flex items-center gap-2.5 min-w-0 max-w-[270px]">
            {src ? (
              <img
                src={src}
                alt={row.customer_name || "Customer"}
                className="shrink-0 w-7 h-7 rounded-full object-cover"
              />
            ) : (
              <span
                className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px] tracking-tight"
                style={{ background: getAvatarColor(avatarSeed) }}
              >
                {avatarSeed.slice(0, 2).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 leading-tight">
              <div className="font-semibold text-[#111827] text-[13px] truncate">
                {primary}
              </div>
              <div className="text-[11px] text-gray-400 truncate mt-0.5">
                {secondary}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      header: "Type",
      className: "w-[130px] whitespace-nowrap",
      cell: (row) => <JobTypePill job={row} />,
    },
    {
      header: "Cost",
      className: "w-[115px] whitespace-nowrap",
      cell: (row) => (
        <span className="text-[13px] font-medium text-gray-700 tabular-nums">
          {fmtJobCurrency(row.item_cost)}
        </span>
      ),
    },
    {
      header: "Resources",
      className: "w-[125px] whitespace-nowrap",
      cell: (row) => (
        <JobResourcePill status={getJobResourceAllocationStatus(row)} />
      ),
    },
    {
      header: "Produced",
      className: "w-[105px] whitespace-nowrap",
      cell: (row) => {
        const produced = row.produced_qty ?? 0;
        const ordered = Number(row.ordered_qty ?? row.item_quantity ?? 0);
        const target =
          ordered === 0 && produced > 0
            ? produced
            : (row as any).total_order ||
              (row as any).display_ordered_qty ||
              ordered ||
              produced;
        return (
          <span className="text-[13px] font-medium text-gray-700 tabular-nums">
            {produced}
            <span className="text-gray-400"> / {target}</span>
          </span>
        );
      },
    },
    {
      header: "Due Date",
      className: "w-[120px] whitespace-nowrap",
      cell: (row) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtJobDate(row.due_date || row.production_due_date)}
        </span>
      ),
    },
    {
      header: "Status",
      className: "w-[130px] whitespace-nowrap",
      cell: (row) => <JobStatusPill job={row} />,
    },
    {
      header: "Action",
      className: "w-[72px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (row) => (
        <div className="flex items-center justify-center">
          <button
            type="button"
            title="Edit job"
            aria-label="Edit job"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/jobs/edit/${row.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const operationColumns: ManagementTableColumn<JobListItem>[] = [
    {
      header: "Job ID",
      className: "w-[125px] whitespace-nowrap",
      cell: (row) => (
        <span className="font-semibold text-[#9E0000] text-[13px]">
          {formatJobTableId(row)}
        </span>
      ),
    },
    {
      header: "Operation",
      className: "min-w-[200px]",
      cell: (row) => (
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-600 font-bold flex items-center justify-center text-[10px] shrink-0">
            {row.operation_sequence || "-"}
          </span>
          <span className="font-semibold text-[#111827] text-[13px] truncate">
            {row.operation_name || "Unknown Operation"}
          </span>
        </div>
      ),
    },
    {
      header: "Customer / Item",
      className: "min-w-[200px]",
      cell: (row) => (
        <div className="min-w-0 leading-tight max-w-[260px]">
          <div className="font-semibold text-[#111827] text-[13px] truncate">
            {row.customer_name || "—"}
          </div>
          <div
            className="text-[11px] text-gray-400 truncate mt-0.5"
            title={row.item_title || row.item_subtitle || undefined}
          >
            {truncateJobListCaption(row.item_title || row.item_subtitle || "")}
          </div>
        </div>
      ),
    },
    {
      header: "Resources",
      className: "w-[125px] whitespace-nowrap",
      cell: (row) => (
        <JobResourcePill status={getJobResourceAllocationStatus(row)} />
      ),
    },
    {
      header: "Due Date",
      className: "w-[120px] whitespace-nowrap",
      cell: (row) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtJobDate(row.due_date || row.production_due_date)}
        </span>
      ),
    },
    {
      header: "Status",
      className: "w-[130px] whitespace-nowrap",
      cell: (row) => <JobStatusPill job={row} />,
    },
    {
      header: "Action",
      className: "w-[72px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (row) => (
        <div className="flex items-center justify-center">
          <button
            type="button"
            title="View Parent Job"
            aria-label="Edit parent job"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/jobs/edit/${row.parent_job_id || row.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const headerControls = (
    <div className="flex flex-wrap items-center gap-2">
      {blockedJobsCount > 0 && typeFilter === "production" && (
        <span
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-amber-300 bg-amber-50 text-[12px] font-semibold text-amber-900"
          title="Tool breakage reported — check Teams → Approvals"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          {blockedJobsCount} blocked
        </span>
      )}

      {typeFilter === "production" && (
        <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-gray-100 p-0.5 border border-gray-200/80 max-w-full">
          {(
            [
              { key: "all" as const, label: "All types" },
              { key: "stock" as const, label: "Stock" },
              { key: "subcontract" as const, label: "Subcontract" },
              { key: "manual" as const, label: "Manual" },
              { key: "calculator" as const, label: "Calculator" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setCategoryFilter(chip.key)}
              className={`h-8 px-2.5 rounded-md text-[12px] font-semibold transition-all cursor-pointer ${
                categoryFilter === chip.key
                  ? "bg-white text-gray-900 shadow-xs"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      <div className="inline-flex items-center rounded-lg bg-gray-100 p-0.5 border border-gray-200/80">
        {(
          [
            { key: "production" as JobTypeFilter, label: "Jobs" },
            { key: "operations" as JobTypeFilter, label: "Operations" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setTypeFilter(tab.key)}
            className={`h-8 px-3 rounded-md text-[12.5px] font-semibold transition-all cursor-pointer ${
              typeFilter === tab.key
                ? "bg-white text-[#9E0000] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title="Job Management"
        subtitle={
          typeFilter === "operations"
            ? "Operations overview"
            : "Production jobs overview"
        }
        headerExtra={headerControls}
        primaryActionLabel={
          typeFilter === "production" ? "Create Stock Job" : undefined
        }
        onPrimaryAction={
          typeFilter === "production"
            ? () => navigate("/jobs/create-stock")
            : undefined
        }
        getExportDate={(j) => j.created_at || (j as any).createdAt}
        onExport={handleCsvExport}
        kpiCards={kpiCards}
        activeKpiId={statusFilter}
        onKpiSelect={(id) => setStatusFilter(id as JobStatusFilter)}
        searchPlaceholder="Search by job ID, customer or item..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={statusFilter}
        onStatusChange={(v) => setStatusFilter(v as JobStatusFilter)}
        statusPredicate={statusPredicate}
        data={baseJobs}
        columns={typeFilter === "operations" ? operationColumns : baseColumns}
        getRowKey={(row) => `${typeFilter}-${row.id}`}
        getRowLink={(row) => `/jobs/edit/${row.parent_job_id || row.id}`}
        pageSize={12}
        emptyTitle={
          typeFilter === "operations" ? "No operations found" : "No jobs found"
        }
        emptyDescription="Try clearing your search term or selecting a different status."
      />
    </DashboardLayout>
  );
};
