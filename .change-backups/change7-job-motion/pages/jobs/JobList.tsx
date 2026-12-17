import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Edit,
  Loader2,
  PlayCircle,
  AlertTriangle,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { DashboardSidebar } from "../../components/dashboard/DashboardSidebar";
import { DashboardInsightsDrawer } from "../../components/dashboard/DashboardInsightsDrawer";
import { DashboardInsightsTriggerRow } from "../../components/dashboard/DashboardInsightsTriggerRow";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { useJobs } from "../../hooks/useJobs";
import { jobService } from "../../api/jobService";
import { JobStatusPill } from "../../components/jobs/JobStatusPill";
import { JobTypePill } from "../../components/jobs/JobTypePill";
import { JobResourcePill } from "../../components/jobs/JobResourcePill";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { JobRowOperationsPreview } from "../../components/jobs/detail/JobRowOperationsPreview";
import { exportToCsv } from "../../lib/exportCsv";
import { calculateTrendData } from "../../lib/trendUtils";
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
  isProductionJob,
  matchesJobStatusFilter,
  matchesJobTypeFilter,
  timeAgo,
} from "../../lib/jobUtils";
import { getJobResourceAllocationStatus } from "../../lib/jobLifecycleRules";
import type { JobListItem, JobStatusFilter, JobTypeFilter } from "../../types/job.types";
import { useSearchParams } from "react-router-dom";

function resourceAllocationExportLabel(job: JobListItem): string {
  const s = getJobResourceAllocationStatus(job);
  if (s === "allocated") return "Yes";
  if (s === "not_required") return "N/A";
  return "No";
}





export const JobList: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [typeFilter, setTypeFilter] = useState<JobTypeFilter>("production");
  const [categoryFilter, setCategoryFilter] = useState<JobCategoryKey | "all">("all");
  const originParam = categoryFilter === "stock" ? "stock" : undefined;
  const { loading, error, jobs, stats, refetch } = useJobs(typeFilter, originParam);
  const [statusFilter, setStatusFilter] = useState<JobStatusFilter>("all");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
  const [activeSort, setActiveSort] = useState("recent");
  const [notifications, setNotifications] = useState<any[]>([]);

  useEffect(() => {
    api.get("/api/notifications").then((res) => {
      if (res.data?.notifications) setNotifications(res.data.notifications);
    }).catch(() => { });
  }, []);

  useEffect(() => {
    if (searchParams.get("createStockJob") === "1") {
      navigate("/jobs/create-stock", { replace: true });
    }
  }, [searchParams, navigate]);

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (!matchesJobTypeFilter(job, typeFilter)) return false;
      if (categoryFilter !== "all" && categoryFilter !== "stock") {
        if (getJobCategory(job).key !== categoryFilter) return false;
      }
      if (statusFilter === "all") return true;
      if (statusFilter === "cancelled") return getJobStatusKey(job.status) === "cancelled";
      if (statusFilter === "on-hold") return getJobStatusKey(job.status) === "on-hold";
      // Active / pending / completed use export lifecycle (ops-aware).
      const exportStatus = getExportStatus(job);
      if (statusFilter === "pending") return exportStatus === "Pending" && getJobStatusKey(job.status) !== "cancelled";
      if (statusFilter === "in-progress") return exportStatus === "In Progress";
      if (statusFilter === "completed") return exportStatus === "Completed";
      return matchesJobStatusFilter(statusFilter, job.status);
    });
  }, [jobs, typeFilter, statusFilter, categoryFilter]);

  const blockedJobsCount = useMemo(() =>
    jobs.filter(
      (j) =>
        !j.is_operation &&
        (j.operation_jobs || []).some((op: any) => op.active_tool_breakage_block)
    ).length,
    [jobs]
  );

  const handleCsvExport = (rows: JobListItem[] = filteredJobs) => {
    if (typeFilter === "operations") {
      exportToCsv("operations-export", rows, [
        { header: "Job ID", value: (j) => formatJobTableId(j) },
        { header: "Operation", value: (j) => j.operation_name || "" },
        { header: "Sequence", value: (j) => j.operation_sequence ?? "" },
        { header: "Type", value: (j) => getJobCategory(j).label },
        { header: "Customer", value: (j) => j.customer_name || "" },
        { header: "Item", value: (j) => j.item_title || "" },
        { header: "Status", value: (j) => getExportStatus(j) },
        { header: "Due Date", value: (j) => j.due_date || j.production_due_date || "" },
        { header: "Resources Allocated", value: (j) => resourceAllocationExportLabel(j) },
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
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <Loader2 className="w-10 h-10 text-[#A00000] animate-spin" />
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-full p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load jobs</p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-5 py-2.5 bg-[#A00000] text-white rounded-full text-sm font-semibold hover:bg-[#8A0E1A]"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const allTrend = calculateTrendData(jobs, "created_at");
  const pendingTrend = calculateTrendData(jobs, "created_at", undefined, (j) => {
    const s = String(j.status || "").toLowerCase().replace(/[\s_-]+/g, "");
    return s === "pending" || s === "open";
  });
  const completedTrend = calculateTrendData(jobs, "created_at", undefined, (j) => {
    const s = String(j.status || "").toLowerCase().replace(/[\s_-]+/g, "");
    return s === "completed" || s === "done" || s === "closed";
  });
  const cancelledTrend = calculateTrendData(jobs, "created_at", undefined, (j) => {
    const s = String(j.status || "").toLowerCase().replace(/[\s_-]+/g, "");
    return s === "cancelled" || s === "canceled";
  });
  const inProgressTrend = calculateTrendData(jobs, "created_at", undefined, (j) => {
    const s = String(j.status || "").toLowerCase().replace(/[\s_-]+/g, "");
    return s === "inprogress" || s === "active" || s === "processing";
  });

  const statCards: StatCardData[] = [
    {
      title: "All Jobs",
      value: stats.all,
      subtitle: fmtJobCurrency(stats.allValue),
      percentage: allTrend.percentage,
      icon: <Briefcase className="text-[#A00000] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: allTrend.sparklineData,
      sparklineColor: "#A00000",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
      compact: true,
    },
    {
      title: "Pending",
      value: stats.pending,
      subtitle: fmtJobCurrency(stats.pendingValue),
      percentage: pendingTrend.percentage,
      icon: <Clock className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: pendingTrend.sparklineData,
      sparklineColor: "#D97706",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
      compact: true,
    },
    {
      title: "Completed",
      value: stats.completed,
      subtitle: fmtJobCurrency(stats.completedValue),
      percentage: completedTrend.percentage,
      icon: <CheckCircle2 className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#ECFDF5]",
      sparklineData: completedTrend.sparklineData,
      sparklineColor: "#059669",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#d1fae5_0%,_transparent_60%)]",
      compact: true,
    },
    {
      title: "Cancelled",
      value: stats.cancelled,
      subtitle: fmtJobCurrency(stats.cancelledValue),
      percentage: cancelledTrend.percentage,
      icon: <AlertTriangle className="text-[#EA580C] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFEDD5]",
      sparklineData: cancelledTrend.sparklineData,
      sparklineColor: "#EA580C",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffedd5_0%,_transparent_60%)]",
      compact: true,
    },
    {
      title: "In Progress",
      value: stats.inProgress,
      subtitle: fmtJobCurrency(stats.inProgressValue),
      percentage: inProgressTrend.percentage,
      icon: <PlayCircle className="text-[#2563EB] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#EFF6FF]",
      sparklineData: inProgressTrend.sparklineData,
      sparklineColor: "#2563EB",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#dbeafe_0%,_transparent_60%)]",
      compact: true,
    },
  ];

  const baseColumns: ColumnDef<JobListItem>[] = [
    {
      header: "Customer / Item",
      cell: (row) => {
        const { primary, secondary, avatarSeed } = getJobListCustomerItemLabels(row);
        return (
          <div className="flex items-center gap-3 min-w-[180px]">
            <div className="w-9 h-9 rounded-full bg-gray-200 overflow-hidden flex items-center justify-center text-xs font-bold text-gray-600 shrink-0">
              {row.customer_profile_picture && !row.is_stock_job && row.job_origin !== "stock" ? (
                <img
                  src={
                    row.customer_profile_picture.startsWith("http") ||
                    row.customer_profile_picture.startsWith("/")
                      ? row.customer_profile_picture
                      : `/${row.customer_profile_picture}`
                  }
                  alt={row.customer_name || "Customer"}
                  className="w-full h-full object-cover"
                />
              ) : (
                avatarSeed.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 truncate">{primary}</p>
              <p className="text-xs text-gray-500 truncate">{secondary}</p>
            </div>
          </div>
        );
      },
    },
    {
      header: "Job ID",
      cell: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/jobs/edit/${row.id}`);
          }}
          className="font-bold text-[#A00000] hover:underline"
        >
          {formatJobTableId(row)}
        </button>
      ),
    },
    {
      header: "Type",
      className: "w-[130px]",
      cell: (row) => <JobTypePill job={row} />,
    },
    {
      header: "Cost",
      cell: (row) => <span className="text-gray-700 font-medium">{fmtJobCurrency(row.item_cost)}</span>,
    },
    {
      header: "Resources",
      cell: (row) => <JobResourcePill status={getJobResourceAllocationStatus(row)} />,
    },
    {
      header: "Produced",
      cell: (row) => {
        const produced = row.produced_qty ?? 0;
        const ordered = Number(row.ordered_qty ?? row.item_quantity ?? 0);
        const target = (ordered === 0 && produced > 0) ? produced : ((row as any).total_order || (row as any).display_ordered_qty || ordered || produced);
        return (
          <span className="text-gray-700">
            {produced}
            <span className="text-gray-400"> / {target}</span>
          </span>
        );
      },
    },
    {
      header: "Expiry",
      cell: (row) => <span className="text-gray-600">{fmtJobDate(row.due_date || row.production_due_date)}</span>,
    },
    {
      header: "Status",
      cell: (row) => <JobStatusPill job={row} />,
    },
    {
      header: "Action",
      className: "w-[80px]",
      cell: (row) => (
        <button
          type="button"
          title="Edit job"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/jobs/edit/${row.id}`);
          }}
          className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600"
        >
          <Edit className="w-4 h-4" />
        </button>
      ),
    },
  ];

  const columns = typeFilter === "operations" ? [
    {
      header: "Job ID",
      cell: (row: JobListItem) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/jobs/edit/${row.parent_job_id || row.id}`);
          }}
          className="font-bold text-[#A00000] hover:underline"
        >
          {formatJobTableId(row)}
        </button>
      ),
    },
    {
      header: "Operation",
      cell: (row: JobListItem) => (
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-600 font-bold flex items-center justify-center text-[10px]">
            {row.operation_sequence || "-"}
          </span>
          <span className="font-medium text-gray-900">{row.operation_name || "Unknown Operation"}</span>
        </div>
      ),
    },

    {
      header: "Customer / Item",
      cell: (row: JobListItem) => (
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 truncate">{row.customer_name || "—"}</p>
          <p className="text-xs text-gray-500 truncate" title={row.item_title || row.item_subtitle || undefined}>
            {truncateJobListCaption(row.item_title || row.item_subtitle || "")}
          </p>
        </div>
      ),
    },
    {
      header: "Resources",
      cell: (row: JobListItem) => (
        <JobResourcePill status={getJobResourceAllocationStatus(row)} />
      ),
    },
    {
      header: "Expiry",
      cell: (row: JobListItem) => <span className="text-gray-600">{fmtJobDate(row.due_date || row.production_due_date)}</span>,
    },
    {
      header: "Status",
      cell: (row: JobListItem) => <JobStatusPill job={row} />,
    },
    {
      header: "Action",
      className: "w-[80px]",
      cell: (row: JobListItem) => (
        <button
          type="button"
          title="View Parent Job"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/jobs/edit/${row.parent_job_id || row.id}`);
          }}
          className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600"
        >
          <Edit className="w-4 h-4" />
        </button>
      ),
    },
  ] : baseColumns;

  const recentJobs = [...jobs]
    .filter(isProductionJob)
    .sort((a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime())
    .slice(0, 5);

  const todayNew = jobs.filter((j) => {
    if (!j.created_at) return false;
    const d = new Date(j.created_at);
    const now = new Date();
    return d.toDateString() === now.toDateString() && isProductionJob(j);
  }).length;

  const insightsSidebar = (
    <DashboardSidebar
      embedInDrawer
      className="!w-full !max-w-full !static !top-auto shrink-0"
      todayStats={[
        {
          label: "New Jobs",
          value: todayNew,
          icon: <Briefcase className="w-[22px] h-[22px]" />,
          iconBg: "bg-blue-50",
          iconColor: "text-blue-600",
        },
        {
          label: "Pending Approvals",
          value: stats.pending,
          icon: <Clock className="w-[22px] h-[22px]" />,
          iconBg: "bg-amber-50",
          iconColor: "text-amber-600",
        },
        {
          label: "In Progress",
          value: stats.inProgress,
          icon: <PlayCircle className="w-[22px] h-[22px]" />,
          iconBg: "bg-pink-50",
          iconColor: "text-pink-600",
        },
      ]}
      recentActivity={[
        ...recentJobs.map((j) => {
          const created = j.created_at ? new Date(j.created_at).getTime() : 0;
          const updated = j.updated_at ? new Date(j.updated_at).getTime() : created;
          const statusKey = String(j.status || "").toLowerCase().replace(/[\s_]+/g, "");

          const isCancelled = statusKey === "cancelled" || statusKey === "canceled";
          const isCompleted = statusKey === "completed" || statusKey === "done" || statusKey === "closed";
          const isFreshCreate = created > 0 && (!updated || Math.abs(updated - created) < 120_000) && !isCompleted && !isCancelled;

          let actionLabel = "Job Updated";
          if (isCancelled) actionLabel = "Job Cancelled";
          else if (isCompleted) actionLabel = "Job Completed";
          else if (isFreshCreate) actionLabel = "Job Created";

          const jId = formatJobTableId(j);
          const itemInfo = j.item_title || j.customer_name || "";
          const companyLabel = itemInfo ? `${jId} - ${itemInfo}` : jId;

          return {
            id: j.id,
            action: actionLabel,
            company: companyLabel,
            time: timeAgo(j.updated_at || j.created_at),
            rawTime: new Date(j.updated_at || j.created_at || 0).getTime(),
            href: `/jobs/edit/${j.id}`,
          };
        }),
        ...(notifications || [])
          .filter((n: any) => {
            const msg = (n.message || "").toLowerCase();
            const type = (n.type || "").toLowerCase();
            const action = String(n.meta?.action || "").toLowerCase();
            if (!(type === "job" || msg.includes("job"))) return false;
            return (
              action === "deleted" ||
              action === "created" ||
              action === "completed" ||
              action === "cancelled" ||
              msg.includes("deleted") ||
              msg.includes("created") ||
              msg.includes("completed") ||
              msg.includes("cancelled")
            );
          })
          .map((n: any) => {
            const parts = (n.message || "").split(": ");
            const details = n.meta?.identifier || (parts.length > 1 ? parts.slice(1).join(": ") : "Job");
            const action = String(n.meta?.action || "").toLowerCase();
            const msg = (n.message || "").toLowerCase();
            let label = "Job Updated";
            if (action === "deleted" || msg.includes("deleted")) label = "Job Deleted";
            else if (action === "created" || msg.includes("created")) label = "Job Created";
            else if (action === "completed" || msg.includes("completed")) label = "Job Completed";
            else if (action === "cancelled" || msg.includes("cancelled")) label = "Job Cancelled";

            const isDeleted = label === "Job Deleted";
            const extractedJobId = n.meta?.jobId || n.meta?.job_id || n.entityId || (n.message?.match(/Job #?(\d+)/i)?.[1]);
            let jobPrefix = extractedJobId ? `Job #${extractedJobId}` : "";

            let displayDetails = details;
            if (extractedJobId && !/^Job\s*#?\d+/i.test(displayDetails)) {
              displayDetails = displayDetails && displayDetails !== "Job" ? `${jobPrefix} - ${displayDetails}` : jobPrefix;
            } else if (!extractedJobId) {
              const match = jobs.find((j) => (j.item_title && details.includes(j.item_title)) || (j.customer_name && details.includes(j.customer_name)));
              if (match) {
                jobPrefix = formatJobTableId(match);
                displayDetails = `${jobPrefix} - ${displayDetails}`;
              }
            }

            if (!displayDetails || displayDetails === "Job") {
              displayDetails = jobPrefix || "Job";
            }

            const targetJobId = extractedJobId || (jobPrefix.match(/\d+/) ? jobPrefix.match(/\d+/)![0] : undefined);

            return {
              id: n.id,
              action: label,
              company: displayDetails,
              time: timeAgo(n.createdAt),
              rawTime: new Date(n.createdAt).getTime(),
              href: (!isDeleted && targetJobId) ? `/jobs/edit/${targetJobId}` : undefined,
            };
          }),
      ]
        .sort((a, b) => b.rawTime - a.rawTime)
        .filter((item, index, self) => index === self.findIndex((t) => t.action.toLowerCase() === item.action.toLowerCase() && t.company.toLowerCase() === item.company.toLowerCase()))
        .slice(0, 5)
        .map(({ rawTime, ...rest }) => rest)}
      topEntitiesTitle="Top Jobs by Value"
      topEntities={[...jobs]
        .filter(isProductionJob)
        .sort((a, b) => (Number(b.item_cost) || 0) - (Number(a.item_cost) || 0))
        .slice(0, 5)
        .map((j, i) => ({
          id: j.id,
          name: j.item_title || `Job #${j.id}`,
          subtitle: j.customer_name || "—",
          value: fmtJobCurrency(j.item_cost),
          subvalue: getExportStatus(j),
          rankChange: i % 2 === 0 ? 1 : -1,
          href: `/jobs/edit/${j.id}`,
        }))}
    />
  );

  return (
    <DashboardLayout>
      <DashboardInsightsDrawer title="Job Insights & Activity" panel={insightsSidebar}>
      <div className="p-4 sm:p-5 md:p-6 w-full min-w-0 max-w-[1600px] mx-auto">
        <div className="w-full min-w-0 space-y-4 pb-4">
            <DashboardInsightsTriggerRow />
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 w-full min-w-0">
              {statCards.map((card) => (
                <StatCard key={card.title} {...card} />
              ))}
            </div>

            {/* Attention Required: Tool Breakage Alert Banner */}
            {blockedJobsCount > 0 && typeFilter === "production" && (
              <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 shadow-sm">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-amber-900">
                    {blockedJobsCount} job{blockedJobsCount !== 1 ? "s" : ""} blocked — tool breakage reported
                  </p>
                  <p className="text-xs text-amber-700 mt-0.5">
                    Expand job rows below to see affected operations. Go to <strong>Teams → Approvals</strong> to confirm replacements.
                  </p>
                </div>
              </div>
            )}

            <DataTable
              title="Job Workspace"
              description={`${typeFilter === "operations" ? "Operations" : "Jobs"} overview`}
              headerActions={
                <div className="flex flex-wrap items-center gap-2">
                {typeFilter === "production" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => navigate("/jobs/create-stock")}
                      className="px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold bg-[#A00000] text-white hover:bg-[#8A0E1A]"
                    >
                      Create stock job
                    </button>
                    <div className="flex items-center gap-1 p-1 bg-white rounded-full border border-gray-200">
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
                          className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                            categoryFilter === chip.key
                              ? "bg-gray-900 text-white"
                              : "text-gray-600 hover:bg-gray-50"
                          }`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
                <div className="flex items-center gap-1.5 p-1 bg-[#F0F0F0] rounded-full border border-gray-100 shadow-2xs">
                  {(
                    [
                      { key: "production" as JobTypeFilter, label: "Jobs" },
                      { key: "operations" as JobTypeFilter, label: "Operations" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setTypeFilter(tab.key);
                        setSelectedIds([]);
                      }}
                      className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                        typeFilter === tab.key
                          ? "bg-white text-gray-900 shadow-xs"
                          : "text-gray-500 hover:text-gray-700"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                </div>
              }
              data={filteredJobs}
              columns={columns}
              onRowClick={(row) => navigate(`/jobs/edit/${row.parent_job_id || row.id}`)}
              renderExpandedRow={typeFilter === "production" ? ((row) => <JobRowOperationsPreview job={row} />) : undefined}
              searchPlaceholder="Search by job ID, customer or item..."
              searchPredicate={(job, term) => {
                const s = term.toLowerCase().replace(/^#/g, "");
                const assignIds = (job as any).assignment_ids ? (job as any).assignment_ids.map(String) : [];
                return [
                  job.job_number,
                  String(job.id),
                  ...assignIds,
                  job.customer_name,
                  job.item_title,
                  job.sales_order_number,
                  job.operation_name,
                ].some((f) => f?.toLowerCase().includes(s));
              }}
              onExport={handleCsvExport}
              filterOptions={[
                { label: "All Statuses", value: "all" },
                { label: "Active / In Progress", value: "in-progress" },
                { label: "Pending", value: "pending" },
                { label: "On Hold", value: "on-hold" },
                { label: "Completed", value: "completed" },
                { label: "Cancelled", value: "cancelled" },
              ]}
              activeFilter={statusFilter}
              onFilterChange={(v) => setStatusFilter(v as JobStatusFilter)}
              filterPredicate={(job, f) => {
                if (!f || f === "all") return true;
                if (f === "cancelled") return getJobStatusKey(job.status) === "cancelled";
                if (f === "on-hold") return getJobStatusKey(job.status) === "on-hold";
                const exportStatus = getExportStatus(job);
                if (f === "pending") return exportStatus === "Pending" && getJobStatusKey(job.status) !== "cancelled";
                if (f === "in-progress") return exportStatus === "In Progress";
                if (f === "completed") return exportStatus === "Completed";
                return getJobStatusKey(job.status) === f;
              }}
              sortOptions={[
                { label: "Most Recent", value: "recent" },
                { label: "Oldest", value: "oldest" },
                { label: "Cost High → Low", value: "high_low" },
                { label: "Cost Low → High", value: "low_high" },
              ]}
              activeSort={activeSort}
              onSortChange={setActiveSort}
              sortPredicate={(a, b, sortValue) => {
                if (sortValue === "recent") return new Date(b.created_at || (b as any).createdAt || 0).getTime() - new Date(a.created_at || (a as any).createdAt || 0).getTime();
                if (sortValue === "oldest") return new Date(a.created_at || (a as any).createdAt || 0).getTime() - new Date(b.created_at || (b as any).createdAt || 0).getTime();
                if (sortValue === "high_low") return (Number(b.item_cost) || 0) - (Number(a.item_cost) || 0);
                if (sortValue === "low_high") return (Number(a.item_cost) || 0) - (Number(b.item_cost) || 0);
                return 0;
              }}
              allowDelete={false}
              selectable
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              getItemId={(job) => job.id}
              renderBulkActions={(ids, clearSelection) => (
                <>
                  <button
                    onClick={async () => {
                      const toastId = toast.loading(`Updating ${ids.length} job(s)...`);
                      try {
                        await Promise.all(ids.map((id) => jobService.update(id, { status: "In Progress" })));
                        toast.success(`Updated ${ids.length} Job(s) to In Progress`, { id: toastId });
                        clearSelection();
                        refetch();
                      } catch (err: any) {
                        toast.error(err?.response?.data?.message || err?.message || "Failed to update jobs", { id: toastId });
                      }
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors"
                  >
                    Move to In Progress
                  </button>
                  <button
                    onClick={() => {
                      showConfirmModal({
                        title: "Mark jobs as completed?",
                        message: `Mark ${ids.length} job(s) as completed and skip all remaining operations? Finished goods will be posted to inventory where a catalog item exists. Scheduling tasks will be closed.`,
                        confirmText: "Yes, complete all",
                        cancelText: "Cancel",
                        type: "warning",
                        onConfirm: async () => {
                          const toastId = toast.loading(`Completing ${ids.length} job(s)...`);
                          try {
                            const results = await Promise.allSettled(
                              ids.map((id) => jobService.forceCompleteWithSkippedOperations(id))
                            );
                            const failed = results.filter((r) => r.status === "rejected");
                            if (failed.length) {
                              toast.error(
                                `${failed.length} of ${ids.length} job(s) could not be completed. Open each job for details.`,
                                { id: toastId }
                              );
                            } else {
                              toast.success(`Completed ${ids.length} job(s) — operations skipped`, { id: toastId });
                            }
                            clearSelection();
                            refetch();
                          } catch (err: any) {
                            toast.error(err?.response?.data?.message || err?.message || "Failed to update jobs", {
                              id: toastId,
                            });
                          }
                        },
                      });
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700 transition-colors"
                  >
                    Move to Completed
                  </button>
                </>
              )}
            />
        </div>
      </div>
      </DashboardInsightsDrawer>
    </DashboardLayout>
  );
};
