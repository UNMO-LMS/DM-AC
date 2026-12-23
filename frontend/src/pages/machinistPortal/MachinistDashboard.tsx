import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Loader2,
  Boxes,
  PlayCircle,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  PauseCircle,
  Gauge,
  Plus,
  ArrowUp,
  ArrowDown,
  ChevronsUpDown,
  Lock,
  Search,
  ChevronDown,
  ChevronRight,
  Building2,
  Package,
  ExternalLink,
  Layers,
} from "lucide-react";
import { MachinistLayout } from "../../components/machinist/MachinistLayout";
import { MachinistAddMachineModal } from "../../components/machinist/MachinistAddMachineModal";
import { AttachmentPreview } from "../../components/shared/AttachmentPreview";
import { useMachinistPortal } from "../../hooks/useMachinistPortal";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { formatOperationCode, formatProductionJobId } from "../../lib/jobUtils";
import { readTerminalSession } from "./shopFloor/terminalSession";
import { classifyOpJobStatusIcon, jobStatusIconFromKey } from "../../lib/jobStatusIcon";
import "./machinistDashboard.css";
import type { MachinistAssignment } from "../../types/machinist.types";
import {
  formatMachinistRuntimeDisplay,
  plannedSetupMinutesTotal,
} from "../../lib/operationTimePlanDisplay";


type Bucket = "ready" | "running" | "pending" | "complete";

function isMachineBusyWithOtherJob(a: {
  is_queue_locked?: boolean;
  queue_locked_reason?: string | null;
}): boolean {
  return Boolean(
    a.is_queue_locked &&
      String(a.queue_locked_reason || "")
        .toLowerCase()
        .includes("machine is busy")
  );
}

function isSetupLockedToOther(a: MachinistAssignment): boolean {
  return Boolean(
    a.is_setup_locked_to_other ||
      String(a.locked_reason || "")
        .toLowerCase()
        .includes("setup pending")
  );
}

function setupAssigneeDisplay(a: MachinistAssignment): {
  name: string;
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
  hasNamedOperator: boolean;
} {
  const name =
    a.setup_responsible_user_name ||
    a.responsible_user_name ||
    a.operator_name ||
    a.active_operator_name ||
    null;
  return {
    name: name || "No assigned operator",
    avatarUrl: a.setup_responsible_avatar_url || a.operator_avatar_url || a.active_operator_avatar_url,
    avatarPresetId:
      a.setup_responsible_avatar_preset_id || a.operator_avatar_preset_id || a.active_operator_avatar_preset_id,
    hasNamedOperator: Boolean(name),
  };
}

function queueStatusLabel(a: MachinistAssignment): {
  text: string;
  tone: "ready" | "locked" | "waiting" | "queued" | "setup_other";
} {
  if (isMachineBusyWithOtherJob(a)) {
    return { text: "Locked", tone: "locked" };
  }
  if (isSetupLockedToOther(a)) {
    const assignee = setupAssigneeDisplay(a);
    if (!assignee.hasNamedOperator) {
      return { text: "No assigned operator", tone: "setup_other" };
    }
    const who = assignee.name.split(" ")[0] || assignee.name;
    return { text: `Setup by ${who}`, tone: "setup_other" };
  }
  if (a.can_start) {
    return { text: "Ready", tone: "ready" };
  }
  if (a.is_head_of_queue) {
    const reason = String(a.locked_reason || a.queue_locked_reason || "").trim();
    return { text: reason ? reason.replace(/^Locked\s*[–-]\s*/i, "") : "Waiting", tone: "waiting" };
  }
  if (a.queue_position != null) {
    return { text: `#${a.queue_position}`, tone: "queued" };
  }
  return { text: "Queued", tone: "queued" };
}

function bucketOf(a: any): Bucket {
  if (!a) return "pending";
  const status = typeof a === "string" ? a : a?.scheduling_status || a?.status;
  const s = (status || "").toLowerCase();
  if (s === "completed" || s === "done" || s === "finished") return "complete";
  if (typeof a === "object" && a !== null && a.can_start) {
    if (a.awaiting_labor_start) return "ready";
    if (["pending", "scheduled", "setup_pending", "setup_ready", "ready", "runnable"].includes(s)) {
      return "ready";
    }
  }
  if (s === "running") return "running";
  if (s === "paused") {
    if (typeof a === "object" && a !== null && a.awaiting_labor_start && a.can_start) return "ready";
    if (typeof a === "object" && a !== null && isMachineBusyWithOtherJob(a)) return "pending";
    return "running";
  }
  if (["ready", "runnable", "setup_ready", "scheduled"].includes(s) && typeof a === "object" && a?.can_start) {
    return "ready";
  }
  if (s === "setup_pending" || s === "pending") {
    return "pending";
  }
  return "pending";
}

function statusPill(statusOrObj?: any) {
  const isSubcon = Boolean(
    statusOrObj?.is_subcontracted ||
    statusOrObj?.display_status === "Subcontracted" ||
    (typeof statusOrObj?.notes === "string" && (
      statusOrObj.notes.includes("_subcontractedWhileInProgress") ||
      statusOrObj.notes.includes("_subcontractStopNote")
    ))
  );
  if (isSubcon) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">
        Subcontracted
      </span>
    );
  }
  const s = String(typeof statusOrObj === "string" ? statusOrObj : statusOrObj?.scheduling_status || statusOrObj?.status || "").toLowerCase();
  if (s === "completed" || s === "done" || s === "finished") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
        Completed
      </span>
    );
  }
  if (s === "running") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 border border-sky-200 animate-pulse">
        Running
      </span>
    );
  }
  if (s === "paused") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
        Paused
      </span>
    );
  }
  if (s === "setup_ready") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
        Setup Ready
      </span>
    );
  }
  if (typeof statusOrObj === "object" && statusOrObj !== null && statusOrObj?.can_start && !statusOrObj?.is_locked) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        Ready
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
      Pending
    </span>
  );
}

const StatCard: React.FC<{
  icon: React.ElementType;
  color: string;
  bg: string;
  value: string | number;
  label: string;
  sub: string;
}> = ({ icon: Icon, color, bg, value, label, sub }) => (
  <div className="mp-stat">
    <span className="mp-stat__icon" style={{ background: bg }}>
      <Icon className="w-4 h-4" style={{ color }} />
    </span>
    <p className="mp-stat__value">{value}</p>
    <p className="mp-stat__label">{label}</p>
    <p className="mp-stat__sub">{sub}</p>
  </div>
);

const ItemThumbnail: React.FC<{
  imageUrl?: string | null;
  alt?: string;
  size?: "sm" | "lg";
}> = ({ imageUrl, alt, size = "sm" }) => {
  const cleanUrl = useMemo(() => {
    if (!imageUrl) return null;
    const url = String(imageUrl).trim();
    if (!url) return null;
    return url.startsWith("/") || url.startsWith("http") ? url : `/${url}`;
  }, [imageUrl]);

  if (size === "sm") {
    if (cleanUrl) {
      return (
        <div onClick={(e) => e.stopPropagation()}>
          <AttachmentPreview
            path={cleanUrl}
            name={alt || "Item Drawing"}
            showName={false}
            compact
            thumbnailClassName="w-8 h-8 rounded-lg shrink-0"
            showHoverPreview={true}
          />
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-lg bg-gray-100 border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center text-gray-400">
        <Package className="w-4 h-4 text-gray-400" />
      </div>
    );
  }

  if (cleanUrl) {
    return (
      <div onClick={(e) => e.stopPropagation()}>
        <AttachmentPreview
          path={cleanUrl}
          name={alt || "Item Drawing"}
          showName={false}
          thumbnailClassName="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-gray-200 bg-white"
          showHoverPreview={true}
        />
      </div>
    );
  }

  return (
    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-gray-200 bg-white overflow-hidden flex flex-col items-center justify-center shadow-xs text-gray-400 p-2">
      <Package className="w-8 h-8 text-gray-300 mb-1" />
      <span className="text-[10px] font-bold text-gray-400">No Image</span>
    </div>
  );
};

const PAGE_SIZE = 7;

export const MachinistDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlStatus = searchParams.get("status") as Bucket | null;
  const urlMachineId = Number(searchParams.get("machineId") || 0) || null;
  const terminalMachineId = readTerminalSession()?.machineId ?? null;
  const scopedMachineId = urlMachineId || terminalMachineId;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: "job" | "machine" | "progress" | "eta"; dir: 1 | -1 } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [actorRole, setActorRole] = useState<string | null>(null);
  const [addMachineOpen, setAddMachineOpen] = useState(false);
  const canDirectAssignMachine =
    actorRole === "director" || actorRole === "admin";
  const [dropdownMode, setDropdownMode] = useState<"next_runnable" | "all_queue" | number>("all_queue");
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [tableFilter, setTableFilter] = useState<"all" | "runnable" | "running" | "pending" | "complete" | "late">(
    urlStatus === "ready" ? "runnable" : urlStatus ? (urlStatus as any) : "all"
  );

  const toggleExpand = (id: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  useEffect(() => {
    if (urlStatus === "ready") {
      setTableFilter("runnable");
    } else if (urlStatus) {
      setTableFilter(urlStatus as any);
    } else {
      setTableFilter("all");
    }
  }, [urlStatus]);

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const role = data?.user?.role;
        if (!data?.ok || !(role === "machinist" || data.user?.alsoMachinistApproved || role === "admin" || role === "director")) {
          navigate("/machinist-portal");
        } else {
          setActorRole(role || null);
          setAuthChecked(true);
        }
      })
      .catch(() => navigate("/machinist-portal"));
  }, [navigate]);

  const machineIdParam = scopedMachineId
    ? scopedMachineId
    : typeof dropdownMode === "number"
      ? dropdownMode
      : undefined;
  const runnableOnlyParam = dropdownMode === "next_runnable";

  const { loading, error, assignments, machines, statusCounts, refetch } = useMachinistPortal(
    "all",
    search,
    machineIdParam,
    runnableOnlyParam
  );

  useEffect(() => {
    if (scopedMachineId && typeof dropdownMode !== "number") {
      setDropdownMode(scopedMachineId);
    }
  }, [scopedMachineId]);

  useEffect(() => {
    const id = setInterval(() => {
      void refetch({ quiet: true });
    }, 15000);
    return () => clearInterval(id);
  }, [refetch]);

  const total = statusCounts.ready + statusCounts.running + statusCounts.pending + statusCounts.complete;

  const lateJobs = useMemo(
    () =>
      assignments.filter((a) => {
        if (bucketOf(a) === "complete") return false;
        return a.production_due_date ? new Date(a.production_due_date).getTime() < Date.now() : false;
      }).length,
    [assignments]
  );

  const runnableCount = useMemo(
    () => assignments.filter((a) => bucketOf(a) === "ready").length,
    [assignments]
  );

  const runningMachineIds = new Set(
    assignments.filter((a) => bucketOf(a) === "running").map((a) => a.machine_id)
  );
  const activeMachines = machines.length;
  const idleMachines = Math.max(0, machines.length - runningMachineIds.size);
  const efficiency = total > 0 ? Math.round((statusCounts.complete / total) * 100) : 0;

  const filtered = useMemo(() => {
    let list = assignments;
    if (tableFilter === "runnable") {
      list = list.filter((a) => bucketOf(a) === "ready");
    } else if (tableFilter === "running") {
      list = list.filter((a) => bucketOf(a) === "running");
    } else if (tableFilter === "pending") {
      list = list.filter((a) => bucketOf(a) === "pending");
    } else if (tableFilter === "complete") {
      list = list.filter((a) => bucketOf(a) === "complete");
    } else if (tableFilter === "late") {
      list = list.filter(
        (a) => bucketOf(a) !== "complete" && a.production_due_date && new Date(a.production_due_date).getTime() < Date.now()
      );
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const jobMatch = q.match(/^(?:job\s*#?|#)?\s*(\d+)(?:\.(\d+))?$/i);
      const parsedJobNum = jobMatch ? parseInt(jobMatch[1], 10) : NaN;
      const opSearchMatch = q.match(/^op\s*(\d+)$/i);
      const opSearchSeq = opSearchMatch ? parseInt(opSearchMatch[1], 10) : null;

      list = list.filter((a) => {
        const jobId = a.job?.id ?? a.job_id;
        const parentJobId = a.parent_job_id;
        const formattedJobId = formatProductionJobId({
          id: jobId,
          jobNumber: a.job?.job_number,
          parentJobId,
        }).toLowerCase();
        const jobNumber = (a.job?.job_number || a.job_number || "").toLowerCase();
        const itemTitle = (a.item?.item_title || a.item_title || "").toLowerCase();
        const itemNumber = (a.item?.item_number || "").toLowerCase();
        const customer = (a.customer_name || a.sales_order?.customer_name || "").toLowerCase();
        const soNum = (a.sales_order_number || a.sales_order?.sales_order_number || "").toLowerCase();
        const machine = (a.machine_name || "").toLowerCase();
        const opCode = (formatOperationCode(a.operation_sequence, a.job?.job_number) || "").toLowerCase();
        const operationName = (a.operation_name || "").toLowerCase();
        const operator = (
          a.operator_name ||
          a.active_operator_name ||
          a.responsible_user_name ||
          a.setup_responsible_user_name ||
          setupAssigneeDisplay(a).name ||
          ""
        ).toLowerCase();

        // Exact numeric match for job ID or parent job ID
        if (!isNaN(parsedJobNum)) {
          if (parentJobId === parsedJobNum || jobId === parsedJobNum) {
            return true;
          }
          if (jobNumber === String(parsedJobNum) || jobNumber.startsWith(`${parsedJobNum}.`)) {
            return true;
          }
          if (formattedJobId === `job ${parsedJobNum}`) {
            return true;
          }
        }

        // Operation code match (e.g. "op2" or "op 2")
        if (opSearchSeq !== null) {
          if (a.operation_sequence === opSearchSeq || opCode === `op${opSearchSeq}`) {
            return true;
          }
        }

        return (
          formattedJobId.includes(q) ||
          jobNumber.includes(q) ||
          itemTitle.includes(q) ||
          itemNumber.includes(q) ||
          customer.includes(q) ||
          soNum.includes(q) ||
          machine.includes(q) ||
          opCode.includes(q) ||
          operationName.includes(q) ||
          operator.includes(q)
        );
      });
    }

    return list.sort((a, b) => {
      // Prioritize running jobs first
      const aRun = bucketOf(a) === "running" ? 1 : 0;
      const bRun = bucketOf(b) === "running" ? 1 : 0;
      if (aRun !== bRun) return bRun - aRun;
      
      // Secondary: Due date (earliest first)
      const aDate = a.production_due_date ? new Date(a.production_due_date).getTime() : Infinity;
      const bDate = b.production_due_date ? new Date(b.production_due_date).getTime() : Infinity;
      if (aDate !== bDate) return aDate - bDate;
      
      // Tertiary: Job ID ascending
      const aJobId = a.job?.id ?? a.job_id ?? a.id;
      const bJobId = b.job?.id ?? b.job_id ?? b.id;
      return aJobId - bJobId;
    });
  }, [assignments, tableFilter, search]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const value = (a: (typeof filtered)[number]): string | number => {
      if (sort.key === "job") return String(a.job?.job_number || a.job_number || a.job_id);
      if (sort.key === "machine") return a.machine_name || "";
      if (sort.key === "progress") return bucketOf(a) === "complete" ? 100 : (a.operation_progress ?? 0);
      return a.production_due_date ? new Date(a.production_due_date).getTime() : Number.MAX_SAFE_INTEGER;
    };
    return [...filtered].sort(
      (a, b) => sort.dir * String(value(a)).localeCompare(String(value(b)), undefined, { numeric: true }),
    );
  }, [filtered, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const setupLockedHintJob = useMemo(
    () => filtered.find((a) => isSetupLockedToOther(a)),
    [filtered]
  );

  useEffect(() => setPage(1), [tableFilter, search, dropdownMode, sort]);

  // Click: ascending, phir descending, phir default order
  const sortTh = (key: NonNullable<typeof sort>["key"], label: string) => {
    const on = sort?.key === key ? sort.dir : 0;
    const Icon = on === 1 ? ArrowUp : on === -1 ? ArrowDown : ChevronsUpDown;
    return (
      <th className="px-3 py-3 font-semibold" aria-sort={on === 1 ? "ascending" : on === -1 ? "descending" : "none"}>
        <button
          type="button"
          className="mp-sort"
          onClick={() => setSort(on === 0 ? { key, dir: 1 } : on === 1 ? { key, dir: -1 } : null)}
        >
          {label}
          <Icon className="w-3 h-3" />
        </button>
      </th>
    );
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  const subtitle = `${statusCounts.pending} pending jobs · ${statusCounts.complete} complete · ${statusCounts.running} running`;

  return (
    <MachinistLayout
      title="Executive Dashboard"
      subtitle={subtitle}
      counts={statusCounts}
      countsPending={loading}
      search={search}
      onSearchChange={setSearch}
      actions={
        scopedMachineId ? undefined : (
          <button
            type="button"
            onClick={() => setAddMachineOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A00000] text-white text-sm font-semibold hover:bg-[#800000]"
          >
            <Plus className="w-4 h-4" />
            {canDirectAssignMachine ? "Add Machine" : "Request Machine"}
          </button>
        )
      }
    >
      <div className="mp-dash p-5 space-y-5">
        <div className="mp-machinebar bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">
                {scopedMachineId ? "Machine View" : "My Machines"}
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                {scopedMachineId
                  ? "Jobs and timers for the workcenter you signed into"
                  : "Jobs are scoped to these machines only"}
              </p>
            </div>
            {scopedMachineId ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-900">
                <Cpu className="w-4 h-4 text-[#A00000] shrink-0" />
                <span className="truncate max-w-[16rem]">
                  {machines.find((m) => m.id === scopedMachineId)?.name ||
                    `Machine #${scopedMachineId}`}
                </span>
              </div>
            ) : (
              machines.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={typeof dropdownMode === "number" ? String(dropdownMode) : dropdownMode}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "next_runnable") setDropdownMode("next_runnable");
                      else if (val === "all_queue") setDropdownMode("all_queue");
                      else setDropdownMode(Number(val));
                    }}
                    className="h-9 w-full max-w-full sm:max-w-xs rounded-lg border border-gray-200 px-3 text-sm focus:outline-none focus:border-[#A00000] truncate font-medium bg-white"
                  >
                    <option value="all_queue">All machines — full queue ({assignments.length} jobs)</option>
                    <option value="next_runnable">All machines — next runnable job each</option>
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} — machine queue
                      </option>
                    ))}
                  </select>
                </div>
              )
            )}
          </div>
          {!scopedMachineId && machines.length === 0 && (
            <p className="text-sm text-gray-500">
              {canDirectAssignMachine
                ? "No machines assigned yet — use Add Machine to assign shop-floor machines to yourself."
                : "No machines assigned yet — use Request Machine to ask your line manager."}
            </p>
          )}
        </div>

        {/* Stat cards - Clickable filters */}
        <div className="mp-kpis">
          <div role="button" tabIndex={0} onClick={() => setTableFilter("all")} onKeyDown={(e) => e.key === "Enter" && setTableFilter("all")} className={`mp-kpi${tableFilter === "all" ? " is-active" : ""}`}>
            <StatCard icon={Boxes} color="#2563EB" bg="#EFF6FF" value={total} label="Total Jobs" sub="In this queue" />
          </div>
          <div role="button" tabIndex={0} onClick={() => setTableFilter("running")} onKeyDown={(e) => e.key === "Enter" && setTableFilter("running")} className={`mp-kpi${tableFilter === "running" ? " is-active" : ""}`}>
            <StatCard icon={PlayCircle} color="#059669" bg="#ECFDF5" value={statusCounts.running} label="Running Jobs" sub={`Across ${activeMachines} Machines`} />
          </div>
          <div role="button" tabIndex={0} onClick={() => setTableFilter("pending")} onKeyDown={(e) => e.key === "Enter" && setTableFilter("pending")} className={`mp-kpi${tableFilter === "pending" ? " is-active" : ""}`}>
            <StatCard icon={Clock} color="#F59E0B" bg="#FFFBEB" value={statusCounts.pending} label="Pending Jobs" sub="Awaiting Assignment" />
          </div>
          <div role="button" tabIndex={0} onClick={() => setTableFilter("complete")} onKeyDown={(e) => e.key === "Enter" && setTableFilter("complete")} className={`mp-kpi${tableFilter === "complete" ? " is-active" : ""}`}>
            <StatCard icon={CheckCircle2} color="#059669" bg="#ECFDF5" value={statusCounts.complete} label="Completed Jobs" sub="Total Completed" />
          </div>
          <div role="button" tabIndex={0} onClick={() => setTableFilter("late")} onKeyDown={(e) => e.key === "Enter" && setTableFilter("late")} className={`mp-kpi${tableFilter === "late" ? " is-active" : ""}`}>
            <StatCard icon={AlertTriangle} color="#DC2626" bg="#FEF2F2" value={lateJobs} label="Late Jobs" sub="Past Due Date" />
          </div>
          <StatCard icon={Cpu} color="#7C3AED" bg="#F3E8FF" value={activeMachines} label="Active Machines" sub={`Of ${activeMachines} Total`} />
          <StatCard icon={PauseCircle} color="#64748B" bg="#F1F5F9" value={idleMachines} label="Idle Machine" sub="Awaiting Jobs" />
          <StatCard icon={Gauge} color="#DB2777" bg="#FCE7F3" value={`${efficiency}%`} label="Prod. Efficiency" sub="Completed of total" />
        </div>

        {/* Production Jobs table with Filter Tabs */}
        <div className="mp-table bg-white rounded-2xl border-2 border-gray-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between px-5 py-4 border-b border-gray-100 gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-gray-900">Production Jobs</h2>
                <span className="text-xs font-semibold text-gray-400 bg-gray-100 rounded-full px-2 py-0.5">{filtered.length}</span>
              </div>
              <div className="relative w-full sm:w-64">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search job #, part, machine..."
                  className="w-full pl-8 pr-7 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000] focus:border-transparent transition-all"
                />
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-bold px-1"
                  >
                    ×
                  </button>
                )}
              </div>
              {setupLockedHintJob ? (
                <span
                  className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 max-w-full"
                  title={setupLockedHintJob.locked_reason || undefined}
                >
                  {setupAssigneeDisplay(setupLockedHintJob).hasNamedOperator ? (
                    <>
                      <EmployeeAvatar
                        name={setupAssigneeDisplay(setupLockedHintJob).name}
                        avatarUrl={setupAssigneeDisplay(setupLockedHintJob).avatarUrl}
                        avatarPresetId={setupAssigneeDisplay(setupLockedHintJob).avatarPresetId}
                        size="xs"
                      />
                      Setup by {setupAssigneeDisplay(setupLockedHintJob).name.split(" ")[0]}
                    </>
                  ) : (
                    "No assigned operator"
                  )}
                </span>
              ) : null}
            </div>

            {/* Table Filter Tabs */}
            <div className="mp-tabs flex items-center gap-1.5 flex-wrap bg-gray-50 p-1 rounded-xl border border-gray-200 text-xs">
              <button
                type="button"
                onClick={() => setTableFilter("all")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  tableFilter === "all" ? "bg-white text-gray-900 shadow-2xs" : "text-gray-500 hover:text-gray-900"
                }`}
              >
                All ({assignments.length})
              </button>
              <button
                type="button"
                onClick={() => setTableFilter("runnable")}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold transition-all ${
                  tableFilter === "runnable" ? "bg-[#059669] text-white shadow-2xs" : "text-emerald-700 hover:bg-emerald-100/50"
                }`}
              >
                ⚡ Runnable ({runnableCount})
              </button>
              <button
                type="button"
                onClick={() => setTableFilter("running")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  tableFilter === "running" ? "bg-sky-600 text-white shadow-2xs" : "text-sky-700 hover:bg-sky-50"
                }`}
              >
                Running ({statusCounts.running})
              </button>
              <button
                type="button"
                onClick={() => setTableFilter("pending")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  tableFilter === "pending" ? "bg-amber-600 text-white shadow-2xs" : "text-amber-800 hover:bg-amber-50"
                }`}
              >
                Pending ({statusCounts.pending})
              </button>
              <button
                type="button"
                onClick={() => setTableFilter("complete")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  tableFilter === "complete" ? "bg-emerald-700 text-white shadow-2xs" : "text-emerald-800 hover:bg-emerald-50"
                }`}
              >
                Completed ({statusCounts.complete})
              </button>
              <button
                type="button"
                onClick={() => setTableFilter("late")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  tableFilter === "late" ? "bg-red-600 text-white shadow-2xs" : "text-red-700 hover:bg-red-50"
                }`}
              >
                Late ({lateJobs})
              </button>
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 text-[#A00000] animate-spin" /></div>
          ) : error ? (
            <div className="p-6 text-sm text-red-600">
              {error}
              <button onClick={() => refetch()} className="ml-2 underline font-semibold">Retry</button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-gray-400 text-sm">No production jobs found.</div>
          ) : (
            <div className="overflow-x-auto min-w-0 max-w-full">
              <table className="w-full text-left min-w-[900px]">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-gray-400 border-b border-gray-100 bg-gray-50/50">
                    <th className="w-8 px-3 py-3"></th>
                    {sortTh("job", "Job ID")}
                    <th className="px-3 py-3 font-semibold">Part & Item</th>
                    {sortTh("machine", "Machine")}
                    <th className="px-3 py-3 font-semibold">Operator</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-3 py-3 font-semibold">Queue</th>
                    <th className="px-3 py-3 font-semibold">Setup</th>
                    <th className="px-3 py-3 font-semibold">Runtime</th>
                    {sortTh("progress", "Progress")}
                    {sortTh("eta", "ETA")}
                    <th className="w-8 px-3 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((a) => {
                    const aAny = a as any;
                    const isSubconJob = Boolean(
                      aAny.is_subcontracted ||
                      aAny.display_status === "Subcontracted" ||
                      (typeof aAny.notes === "string" && aAny.notes.includes("_subcontractedWhileInProgress"))
                    );
                    const isCompletedJob = !isSubconJob && (a.scheduling_status === "completed" || bucketOf(a) === "complete");
                    const progress = isSubconJob ? 0 : isCompletedJob ? 100 : Math.round(a.operation_progress ?? 0);
                    const overdue = a.production_due_date && new Date(a.production_due_date).getTime() < Date.now() && bucketOf(a) !== "complete";
                    const machineQueueBusy = isMachineBusyWithOtherJob(a);
                    const eta = isSubconJob
                      ? "Outsourced"
                      : bucketOf(a) === "complete"
                        ? "Done"
                        : overdue
                          ? "Overdue"
                          : a.production_due_date
                            ? new Date(a.production_due_date).toLocaleDateString("en-GB")
                            : "—";
                    const isExpanded = expandedIds.has(a.id);
                    const itemImgUrl = a.item_image || a.item?.item_image || a.routing_image_url;
                    const runtimeDisp = formatMachinistRuntimeDisplay(a);

                    return (
                      <React.Fragment key={a.id}>
                        <tr
                          onClick={() => toggleExpand(a.id)}
                          className={`text-sm text-gray-700 border-b transition-colors cursor-pointer ${
                            isExpanded ? "bg-red-50/25 border-gray-200" : "border-gray-50 hover:bg-gray-50"
                          }`}
                        >
                          <td className="px-3 py-3 text-center">
                            <button
                              type="button"
                              onClick={(e) => toggleExpand(a.id, e)}
                              className="p-1 rounded-md text-gray-400 hover:text-gray-900 hover:bg-gray-200/60 transition-transform"
                              title={isExpanded ? "Collapse details" : "Expand details"}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-[#A00000]" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="px-3 py-3 font-semibold text-[#A00000]">
                            <span className="inline-flex items-center gap-1.5">
                              {machineQueueBusy ? <Lock className="w-3.5 h-3.5 text-gray-400" /> : null}
                              {formatProductionJobId({
                                id: a.job?.id ?? a.job_id,
                                jobNumber: a.job?.job_number,
                                parentJobId: a.parent_job_id,
                              })}
                              {formatOperationCode(a.operation_sequence, a.job?.job_number) ? (
                                <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded">
                                  {formatOperationCode(a.operation_sequence, a.job?.job_number)}
                                </span>
                              ) : null}
                              {a.is_switched_part || a.switched_part_label ? (
                                <span
                                  className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded"
                                  title={
                                    a.switched_part_label === "Remaining"
                                      ? "Remaining quantity after a partial switch"
                                      : "Quantity switched from a prior operation"
                                  }
                                >
                                  {a.switched_part_label === "Remaining"
                                    ? "Remaining"
                                    : a.switched_part_label
                                      ? `Switched · ${a.switched_part_label}`
                                      : "Switched"}
                                </span>
                              ) : null}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2.5 max-w-[220px]">
                              <ItemThumbnail
                                imageUrl={itemImgUrl}
                                alt={a.item?.item_title || a.item_title || "Item"}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-gray-900 truncate">
                                  {a.item?.item_title || a.item_title || "—"}
                                </p>
                                <p className="text-[11px] text-gray-500 truncate">
                                  {a.customer_name || a.sales_order?.customer_name || a.item?.item_number || "—"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 font-medium text-gray-800">{a.machine_name || "—"}</td>
                          <td className="px-3 py-3">
                            <span className="inline-flex items-center gap-2">
                              {a.operator_name || a.active_operator_name ? (
                                <>
                                  <EmployeeAvatar
                                    name={a.operator_name || a.active_operator_name || "Unassigned"}
                                    avatarUrl={a.operator_avatar_url || a.active_operator_avatar_url}
                                    avatarPresetId={
                                      a.operator_avatar_preset_id || a.active_operator_avatar_preset_id
                                    }
                                    size="xs"
                                  />
                                  <span className="text-xs font-medium text-gray-800">
                                    {(a.operator_name || a.active_operator_name || "").split(" ")[0]}
                                  </span>
                                </>
                              ) : (
                                <span className="text-xs font-medium text-gray-400">Unassigned</span>
                              )}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-col gap-1 items-start">
                              <span className="mp-status">
                                {(() => {
                                  const key = classifyOpJobStatusIcon(a as Parameters<typeof classifyOpJobStatusIcon>[0]);
                                  return key ? <img src={jobStatusIconFromKey(key).src} alt="" width={16} height={16} /> : null;
                                })()}
                                {statusPill(a)}
                              </span>
                              {(() => {
                                const issues = (a as any).active_machine_issues || (a.active_machine_issue ? [a.active_machine_issue] : []);
                                const openCount = Array.isArray(issues) ? issues.filter((i: any) => i && i.status === "open").length : (a.active_machine_issue ? 1 : 0);
                                if (openCount === 0) return null;
                                return (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-200"
                                    title={`${openCount} Active Machine Issue(s)`}
                                  >
                                    ⚠️ {openCount > 1 ? `${openCount} Issues Active` : "Issue Active"}
                                  </span>
                                );
                              })()}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-gray-500 max-w-[160px]" title={a.locked_reason || a.queue_locked_reason || undefined}>
                            {(() => {
                              const q = queueStatusLabel(a);
                              if (q.tone === "setup_other") {
                                const assignee = setupAssigneeDisplay(a);
                                if (!assignee.hasNamedOperator) {
                                  return (
                                    <span
                                      className="text-[11px] font-semibold text-amber-900"
                                      title={a.locked_reason || q.text}
                                    >
                                      No assigned operator
                                    </span>
                                  );
                                }
                                return (
                                  <span className="inline-flex items-center gap-1.5 min-w-0">
                                    <EmployeeAvatar
                                      name={assignee.name}
                                      avatarUrl={assignee.avatarUrl}
                                      avatarPresetId={assignee.avatarPresetId}
                                      size="xs"
                                    />
                                    <span className="text-[11px] font-semibold text-amber-900 line-clamp-2" title={a.locked_reason || q.text}>
                                      {q.text}
                                    </span>
                                  </span>
                                );
                              }
                              if (q.tone === "ready") {
                                return <span className="text-xs font-semibold text-emerald-700">{q.text}</span>;
                              }
                              if (q.tone === "locked") {
                                return <span className="text-[11px] font-semibold text-gray-700">{q.text}</span>;
                              }
                              if (q.tone === "waiting") {
                                return (
                                  <span className="text-[11px] text-amber-800 line-clamp-2" title={q.text}>
                                    {q.text}
                                  </span>
                                );
                              }
                              return <span className="text-[11px] text-gray-500">{q.text}</span>;
                            })()}
                          </td>
                          <td className="px-3 py-3 text-gray-500 font-medium">
                            {plannedSetupMinutesTotal(a)}m
                          </td>
                          <td className="px-3 py-3 text-gray-500 font-medium" title={runtimeDisp.title}>
                            <span>{runtimeDisp.primary}</span>
                            {runtimeDisp.secondary ? (
                              <span className="block text-[10px] text-gray-400 font-normal leading-tight">
                                {runtimeDisp.secondary}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2 min-w-[110px]">
                              <div className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${progress}%`, background: progress >= 100 ? "#059669" : overdue ? "#DC2626" : "#059669" }} />
                              </div>
                              <span className="text-[11px] font-semibold text-gray-500 w-8">{progress}%</span>
                            </div>
                          </td>
                          <td className={`px-3 py-3 ${overdue ? "text-[#DC2626] font-semibold" : "text-gray-500"}`}>{eta}</td>
                          <td className="px-3 py-3 text-gray-300">
                            <button
                                type="button"
                                onClick={() => navigate(`/machinist-portal/operations/${a.job_number || a.id}`)}
                                className="p-1 rounded text-gray-400 hover:text-[#A00000] hover:bg-gray-100 transition-all"
                                title="Open Operation"
                              >
                              <ExternalLink className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>

                        {/* EXPANDABLE DETAILS ACCORDION ROW */}
                        {isExpanded && (
                          <tr className="bg-slate-50/80 border-b border-gray-200">
                            <td colSpan={12} className="p-4 sm:p-5">
                              <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm p-4 sm:p-5 flex flex-col md:flex-row gap-5 items-start">
                                {/* Shared Item Cover Image (Same for OP1, OP2, OP3...) */}
                                <div className="shrink-0 flex flex-col items-center gap-2">
                                  <ItemThumbnail
                                    imageUrl={itemImgUrl}
                                    alt={a.item?.item_title || a.item_title || "Item"}
                                    size="lg"
                                  />
                                  <span className="text-[10px] font-bold text-gray-600 bg-gray-100 px-2 py-0.5 rounded border border-gray-200 text-center leading-tight">
                                    Shared Part Image
                                  </span>
                                </div>

                                {/* Details Grid */}
                                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                                  {/* Item / Part Details */}
                                  <div className="bg-gray-50/80 rounded-xl p-3.5 border border-gray-200/70 space-y-1.5">
                                    <div className="flex items-center gap-1.5 text-gray-500 font-bold uppercase tracking-wider text-[10px]">
                                      <Package className="w-3.5 h-3.5 text-indigo-600" />
                                      Item & Part Details
                                    </div>
                                    <p className="text-sm font-black text-gray-900 leading-tight">
                                      {a.item?.item_title || a.item_title || a.item?.item_subtitle || "Standard Part"}
                                    </p>
                                    {a.item?.item_subtitle && a.item?.item_title && (
                                      <p className="text-xs text-gray-600 font-medium">{a.item.item_subtitle}</p>
                                    )}
                                    <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                                      {a.item?.item_number && (
                                        <span className="font-semibold text-gray-800 bg-white px-2 py-0.5 rounded border border-gray-200">
                                          Code: {a.item.item_number}
                                        </span>
                                      )}
                                      {a.item?.material && (
                                        <span className="font-semibold text-gray-800 bg-white px-2 py-0.5 rounded border border-gray-200">
                                          Mat: {a.item.material}
                                        </span>
                                      )}
                                      <span className="font-semibold text-gray-800 bg-white px-2 py-0.5 rounded border border-gray-200">
                                        Qty: {a.assigned_quantity ?? a.job?.ordered_qty ?? "—"} pcs
                                        {a.is_switched_part || a.switched_part_label
                                          ? a.switched_part_label === "Remaining"
                                            ? " (remaining)"
                                            : " (switched)"
                                          : ""}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Customer & Sales Order Details */}
                                  <div className="bg-gray-50/80 rounded-xl p-3.5 border border-gray-200/70 space-y-1.5">
                                    <div className="flex items-center gap-1.5 text-gray-500 font-bold uppercase tracking-wider text-[10px]">
                                      <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                                      Customer & Order Details
                                    </div>
                                    <p className="text-sm font-black text-gray-900 leading-tight">
                                      {a.customer_name || a.sales_order?.customer_name || "Internal Stock / Standard"}
                                    </p>
                                    <div className="space-y-1 pt-1 text-[11px] text-gray-600">
                                      <p>
                                        <span className="font-bold text-gray-500">Sales Order:</span>{" "}
                                        <span className="font-bold text-gray-900">{a.sales_order_number || a.sales_order?.sales_order_number || "—"}</span>
                                      </p>
                                      {a.customer_po && (
                                        <p>
                                          <span className="font-bold text-gray-500">Customer PO:</span>{" "}
                                          <span className="font-semibold text-gray-800">{a.customer_po}</span>
                                        </p>
                                      )}
                                      <p>
                                        <span className="font-bold text-gray-500">Due Date:</span>{" "}
                                        <span className="font-semibold text-gray-800">
                                          {a.production_due_date ? new Date(a.production_due_date).toLocaleDateString("en-GB") : "—"}
                                        </span>
                                      </p>
                                    </div>
                                  </div>

                                  {/* Operation & Routing Summary */}
                                  <div className="bg-gray-50/80 rounded-xl p-3.5 border border-gray-200/70 flex flex-col justify-between space-y-2">
                                    <div>
                                      <div className="flex items-center gap-1.5 text-gray-500 font-bold uppercase tracking-wider text-[10px]">
                                        <Layers className="w-3.5 h-3.5 text-[#A00000]" />
                                        Operation Routing
                                      </div>
                                      <p className="text-sm font-black text-gray-900 leading-tight mt-1">
                                        {a.operation_name || "Production Operation"}
                                      </p>
                                      <p className="text-xs text-gray-600 font-medium mt-0.5">
                                        Machine: <span className="font-bold text-gray-900">{a.machine_name || "—"}</span>
                                      </p>
                                      <p className="text-[11px] text-gray-500 mt-1">
                                        Setup: {a.setup_time_minutes ?? 0}m · Runtime:{" "}
                                        {runtimeDisp.secondary
                                          ? `${runtimeDisp.primary} (${runtimeDisp.secondary})`
                                          : runtimeDisp.primary}
                                      </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        navigate(`/machinist-portal/operations/${a.job_number || a.id}`);
                                      }}
                                      className="w-full mt-2 py-2 px-3 rounded-xl bg-[#A00000] hover:bg-[#850000] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
                                    >
                                      Open Operation Console <ExternalLink className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {filtered.length > PAGE_SIZE && (
            <div className="flex flex-col sm:flex-row items-center justify-between px-5 py-3 border-t border-gray-100 text-sm gap-3 relative z-10 sm:pr-20">
              <div className="text-gray-500 text-xs flex items-center gap-3">
                <span>Showing {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} Jobs</span>
                {pageCount > 1 && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-gray-400 border-l border-gray-200 pl-3">
                    <span>Page</span>
                    <input
                      type="number"
                      min={1}
                      max={pageCount}
                      value={page}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val) && val >= 1 && val <= pageCount) {
                          setPage(val);
                        }
                      }}
                      className="w-12 px-1 py-0.5 text-center text-xs font-bold text-gray-800 bg-gray-50 border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-[#A00000]"
                    />
                    <span>of {pageCount}</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Previous
                </button>

                {(() => {
                  const pages: Array<{ label: string | number; isEllipsis?: boolean; targetPage: number }> = [];
                  if (pageCount <= 10) {
                    for (let i = 1; i <= pageCount; i++) pages.push({ label: i, targetPage: i });
                  } else {
                    const start = Math.max(2, page - 2);
                    const end = Math.min(pageCount - 1, page + 2);
                    pages.push({ label: 1, targetPage: 1 });
                    if (start > 2) {
                      pages.push({ label: "...", isEllipsis: true, targetPage: Math.max(1, page - 3) });
                    } else if (start === 2) {
                      pages.push({ label: 2, targetPage: 2 });
                    }
                    for (let i = start; i <= end; i++) {
                      if (!pages.some(p => p.label === i)) pages.push({ label: i, targetPage: i });
                    }
                    if (end < pageCount - 1) {
                      pages.push({ label: "...", isEllipsis: true, targetPage: Math.min(pageCount, page + 3) });
                    } else if (end === pageCount - 1 && !pages.some(p => p.label === pageCount - 1)) {
                      pages.push({ label: pageCount - 1, targetPage: pageCount - 1 });
                    }
                    if (!pages.some(p => p.label === pageCount)) pages.push({ label: pageCount, targetPage: pageCount });
                  }

                  return pages.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPage(item.targetPage)}
                      title={item.isEllipsis ? `Jump to page ${item.targetPage}` : `Page ${item.label}`}
                      className={`h-7 min-w-[28px] px-1.5 rounded-md text-xs font-semibold transition-colors ${
                        item.label === page
                          ? "bg-[#A00000] text-white font-bold"
                          : item.isEllipsis
                          ? "text-gray-500 hover:bg-gray-100 hover:text-[#A00000] font-bold"
                          : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      {item.label}
                    </button>
                  ));
                })()}

                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                  disabled={page === pageCount}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <MachinistAddMachineModal
        open={addMachineOpen}
        onClose={() => setAddMachineOpen(false)}
        onAdded={() => refetch()}
        directAssign={canDirectAssignMachine}
      />
    </MachinistLayout>
  );
};
