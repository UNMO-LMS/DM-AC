import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { X, Clock, AlertTriangle, Edit3 } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import {
  buildJobGrnDetailsPath,
  resolveSchedulingMaterialJobId,
} from "../../lib/freeIssueSchedulingNavigation";
import { EmployeeAvatar } from "./EmployeeAvatar";
import {
  formatTimer,
  resolveAssignmentActualSeconds,
  resolveAssignmentPlanSeconds,
} from "../../lib/schedulingUtils";
import { formatAssignmentJobReference } from "../../lib/jobUtils";

import { machinistPortalService } from "../../api/machinistPortalService";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { ReportMachineIssueModal } from "./ReportMachineIssueModal";
import { ReportToolBreakageModal } from "./ReportToolBreakageModal";
import { ResolveToolBreakageModal } from "./ResolveToolBreakageModal";
import { ResolveMachineIssueConfirmModal } from "./ResolveMachineIssueConfirmModal";

export interface OperationDetailModalProps {
  assignmentId?: number | string | null;
  initialData?: any;
  onClose: () => void;
}

export const OperationDetailModal: React.FC<OperationDetailModalProps> = ({
  assignmentId,
  initialData,
  onClose,
}) => {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const [loading, setLoading] = useState<boolean>(!initialData && !!assignmentId);
  const [data, setData] = useState<any>(initialData || null);
  const [error, setError] = useState<string | null>(null);
  const [resolvingIssue, setResolvingIssue] = useState(false);
  const [resolveConfirmIssueId, setResolveConfirmIssueId] = useState<string | null | undefined>(undefined);
  const [resolveConfirmOpen, setResolveConfirmOpen] = useState(false);
  const [resolvingToolBlock, setResolvingToolBlock] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"session_audit" | "tool_breakage">("session_audit");

  const assignment = { ...initialData, ...data };
  const isFreeIssueJob = Boolean(
    assignment?.job?.item?.free_issue ||
    assignment?.item?.free_issue ||
    assignment?.job?.sourceType === "free_issue" ||
    assignment?.free_issue
  );

  const [showAdminMachineIssueModal, setShowAdminMachineIssueModal] = useState(false);
  const [showAdminToolBreakageModal, setShowAdminToolBreakageModal] = useState(false);

  const openMaterialReplacementOnJob = () => {
    const materialJobId = resolveSchedulingMaterialJobId(assignment as Record<string, unknown>);
    if (!materialJobId) {
      toast.error("Could not find the production job for this operation.");
      return;
    }
    onClose();
    navigate(buildJobGrnDetailsPath(materialJobId));
  };

  const [syncedAt, setSyncedAt] = useState<number>(() => Date.now());
  const [clockMs, setClockMs] = useState<number>(() => Date.now());

  const fetchAssignment = () => {
    if (assignmentId) {
      setLoading(true);
      setError(null);
      api
        .get(`/api/machinist-portal/assignments/${assignmentId}`)
        .then((res) => {
          const fetched = res.data?.assignment || res.data;
          if (fetched && typeof fetched === "object") {
            setData((prev: any) => ({ ...initialData, ...prev, ...fetched }));
            setSyncedAt(Date.now());
          }
        })
        .catch(() => {
          // Keep initialData on fetch error
        })
        .finally(() => setLoading(false));
    }
  };

  useEffect(() => {
    fetchAssignment();
    setSyncedAt(Date.now());
    setClockMs(Date.now());
  }, [assignmentId]);

  const handleResolveIssue = async (issueId?: string) => {
    const idNum = Number(assignment?.assignment_id || assignment?.assignmentId || assignmentId || data?.id || initialData?.id || initialData?.jobId);
    if (!idNum) return;
    setResolvingIssue(true);
    const userName = user?.fullName || (user as any)?.name || "Admin";
    try {
      const mid =
        Number(assignment?.machine_id || assignment?.machineId || assignment?.machine?.id) || null;
      const issues =
        assignment?.active_machine_issues ||
        (assignment as any)?.activeMachineIssues ||
        [];
      const primary =
        assignment?.active_machine_issue ||
        (assignment as any)?.activeMachineIssue ||
        null;
      const target =
        (Array.isArray(issues) ? issues.find((i: any) => i?.id === issueId) : null) ||
        primary ||
        (assignment as any)?.machine_active_breakdown;
      const isHalt =
        Boolean((assignment as any)?.machine_active_breakdown) ||
        (target && target.severity === "critical" && Boolean(target.operationHalted));

      if (isHalt && mid) {
        const { machineService } = await import("../../api/machineService");
        await machineService.resolveBreakdown(mid, {
          resolutionNotes: `Machine break resolved by ${userName} from Operation Details modal.`,
        });
        toast.success("Machine break resolved — machine unlocked.");
      } else {
        await machinistPortalService.resolveIssue(idNum, {
          resolutionNotes: `Issue inspected and resolved by ${userName} from Operation Details modal.`,
          issueId,
        });
        toast.success("Machine issue marked as resolved.");
      }
      fetchAssignment();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to resolve machine issue");
    } finally {
      setResolvingIssue(false);
    }
  };

  const status = String(
    assignment.scheduling_status || assignment.schedulingStatus || assignment.status || ""
  ).toLowerCase();
  const displayStatus = assignment.display_status || assignment.displayStatus || assignment.original_status_label || (status ? status : "Pending");
  const displayStatusStr = String(displayStatus).toLowerCase();

  const jobLabel =
    assignment.jobIdLabel ||
    formatAssignmentJobReference({
      parent_job_id: assignment.parent_job_id ?? assignment.parentJobId,
      job_id: assignment.job_id ?? assignment.jobId ?? assignment.job?.id,
      operation_sequence: assignment.operation_sequence ?? assignment.operationSequence,
      job: assignment.job,
    }) ||
    (assignment.job_number ? `Job ${assignment.job_number}` : "—");

  const rawJobNum = String(
    assignment.job_number ||
    assignment.job?.job_number ||
    (assignment.parent_job_id != null ? `${assignment.parent_job_id}.${assignment.job_id}` : null) ||
    assignment.job_id ||
    "—"
  );
  const jobBadge = rawJobNum.replace(/^Job\s+/i, "").trim() || "—";

  const machineName =
    assignment.machine_name ||
    assignment.machineName ||
    assignment.machine?.name ||
    assignment.subtitle ||
    "—";
  const machineSubtitle =
    [
      assignment.machine_type || assignment.machine?.type || assignment.machine_work_category_name,
      (assignment.machine_id || assignment.machine?.id) ? `#${assignment.machine_id || assignment.machine?.id}` : null,
    ].filter(Boolean).join(" · ") || "—";

  const operatorName =
    assignment.active_operator_name ||
    assignment.responsible_user_name ||
    assignment.activeOperatorName ||
    assignment.responsibleUser?.fullName ||
    "Unassigned";

  const operatorAvatarUrl =
    assignment.active_operator_avatar_url ||
    assignment.activeOperatorAvatarUrl ||
    assignment.setup_responsible_avatar_url ||
    assignment.responsibleUser?.profileImage ||
    assignment.responsibleUser?.avatarUrl ||
    (assignment.activeOperator as any)?.avatar_url ||
    null;

  const operatorPresetId =
    assignment.active_operator_avatar_preset_id ||
    assignment.activeOperatorAvatarPresetId ||
    assignment.setup_responsible_avatar_preset_id ||
    assignment.responsibleUser?.avatarPresetId ||
    (assignment.activeOperator as any)?.avatar_preset_id ||
    null;

  const rawItem = assignment.item || assignment.job?.item;
  const itemCode =
    rawItem?.item_title ||
    (rawItem as any)?.item_code ||
    (assignment as any)?.item_code ||
    rawItem?.item_subtitle ||
    assignment.machine_code ||
    (assignment.job_id != null ? `IT#${assignment.job_id}` : "—");

  const salesOrderJobDisplay =
    assignment.sales_order?.sales_order_number ||
    (assignment.sales_order?.id ? `SO-${assignment.sales_order.id}` : null) ||
    ((assignment.job as any)?.sales_order_number ? String((assignment.job as any).sales_order_number) : null) ||
    (assignment.job_number ? `Job ${assignment.job_number}` : null) ||
    (assignment.job?.job_number ? `Job ${assignment.job.job_number}` : null) ||
    (assignment.job_id != null ? `Job ${assignment.job_id}` : "—");

  const handoffTimeStr = useMemo(() => {
    try {
      const d = assignment.actualStartTime || assignment.actualSetupStartTime || assignment.scheduledStartTime || assignment.assigned_date || assignment.created_at;
      if (!d) return "Today";
      return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(d));
    } catch {
      return "Today";
    }
  }, [assignment]);

  const isPending =
    status === "pending" ||
    status === "scheduled" ||
    status === "setup_pending" ||
    displayStatusStr.includes("pending") ||
    displayStatusStr.includes("queue");

  const isCompleted =
    status === "completed" ||
    displayStatusStr === "completed" ||
    Boolean(assignment.completed);

  const metaNotes = (() => {
    try {
      return assignment.notes ? JSON.parse(assignment.notes) : {};
    } catch { return {}; }
  })();

  const rawBlocks = metaNotes._toolBreakageBlocks || (metaNotes._toolBreakageBlock ? [metaNotes._toolBreakageBlock] : []);
  const singleBlock =
    assignment.active_tool_breakage_block ||
    (assignment as any).activeToolBreakageBlock ||
    metaNotes._toolBreakageBlock ||
    (metaNotes._toolBreakageAlert?.continuedRunning === false ? { ...metaNotes._toolBreakageAlert, isBlocked: true } : null);
  const activeToolBreakageBlock =
    (Array.isArray(rawBlocks) ? rawBlocks.find((b: any) => b && b.isBlocked) : null) ||
    singleBlock ||
    null;
  const isToolBlocked = Boolean(activeToolBreakageBlock?.isBlocked);

  const activeToolBreakageAlert =
    assignment.active_tool_breakage_alert ||
    (assignment as any).activeToolBreakageAlert ||
    (metaNotes._toolBreakageAlert ? metaNotes._toolBreakageAlert : null);

  const hasToolBreakage = Boolean(activeToolBreakageBlock || activeToolBreakageAlert);
  const brokenTool = activeToolBreakageBlock || activeToolBreakageAlert;
  const brokenToolName = brokenTool?.toolName || "Tool Item";
  const brokenToolQty = Number(brokenTool?.brokenQuantity || 1);
  const continuedWithBackup = brokenTool?.continuedRunning !== false;

  const isPaused = status === "paused" || displayStatusStr === "paused" || isToolBlocked;

  const isSetupActive =
    !isPending &&
    !isCompleted &&
    !isPaused &&
    status === "setup_ready";

  const isLaborActive =
    !isPending &&
    !isCompleted &&
    !isPaused &&
    !isSetupActive &&
    status === "running";

  const isLive = isSetupActive || isLaborActive;

  useEffect(() => {
    if (!isLive) return;

    const interval = setInterval(() => {
      setClockMs(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, [isLive]);

  const liveDriftSec = isLive ? Math.max(0, Math.floor((clockMs - syncedAt) / 1000)) : 0;

  const assignmentRecord = assignment as Record<string, unknown>;
  const { setupPlanSec, runtimePlanSec } = resolveAssignmentPlanSeconds(assignmentRecord);
  const { setupSec: baseSetupSec, runtimeSec: baseRuntimeSec } =
    resolveAssignmentActualSeconds(assignmentRecord);

  const setupElapsed = baseSetupSec + (isSetupActive ? liveDriftSec : 0);
  const runtimeElapsed = baseRuntimeSec + (isLaborActive ? liveDriftSec : 0);
  const totalElapsed = setupElapsed + runtimeElapsed;

  // Dynamic status & timer banner text
  let timerBannerDot = "bg-[#F59E0B]";
  let timerBannerTitle = "Clock Frozen · Timers paused at accrued time";
  let timerBannerBadge = `Accrued: ${formatTimer(totalElapsed)}`;
  let setupBoxLabel = "SETUP (FROZEN)";
  let runtimeBoxLabel = "RUNTIME (FROZEN)";

  if (isLaborActive) {
    timerBannerDot = "bg-emerald-500 animate-pulse";
    timerBannerTitle = "Clock Active · Real-time shop floor execution";
    timerBannerBadge = `Active: ${formatTimer(totalElapsed)}`;
    setupBoxLabel = "SETUP (COMPLETED)";
    runtimeBoxLabel = "RUNTIME (ACTIVE)";
  } else if (isSetupActive) {
    timerBannerDot = "bg-sky-500 animate-pulse";
    timerBannerTitle = "Setup Active · In-progress machine configuration";
    timerBannerBadge = `Active: ${formatTimer(totalElapsed)}`;
    setupBoxLabel = "SETUP (ACTIVE)";
    runtimeBoxLabel = "RUNTIME (PENDING)";
  } else if (isCompleted) {
    timerBannerDot = "bg-emerald-600";
    timerBannerTitle = "Operation Completed · Final logged duration";
    timerBannerBadge = `Total: ${formatTimer(totalElapsed)}`;
    setupBoxLabel = "SETUP";
    runtimeBoxLabel = "RUNTIME";
  } else if (isPending) {
    timerBannerDot = "bg-slate-400";
    timerBannerTitle = "Operation Queued · Clocks ready upon start";
    timerBannerBadge = `Queued: ${formatTimer(totalElapsed)}`;
    setupBoxLabel = "SETUP (PLAN)";
    runtimeBoxLabel = "RUNTIME (PLAN)";
  }

  const toolHistory: any[] = assignment.tool_breakage_history || metaNotes._toolBreakageHistory || [];

  const rawSessions = Array.isArray(assignment.time_sessions_log) ? assignment.time_sessions_log : [];
  const auditSessions = useMemo(() => {
    return rawSessions.map((sess: any, idx: number) => {
      const typeStr =
        sess.sessionType ||
        (sess.type === "setup"
          ? `Setup Session #${idx + 1}`
          : `Runtime Session #${idx + 1}`);
      const opStr = sess.operatorName || operatorName || "Operator";
      const start = sess.startedAt
        ? new Intl.DateTimeFormat("en-US", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date(sess.startedAt))
        : "—";
      const end = sess.endedAt
        ? new Intl.DateTimeFormat("en-US", {
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date(sess.endedAt))
        : sess.status === "active"
        ? "Active now"
        : "In progress";

      const durSec =
        sess.durationSeconds != null
          ? Number(sess.durationSeconds)
          : sess.endedAt && sess.startedAt
          ? Math.round(
              (new Date(sess.endedAt).getTime() - new Date(sess.startedAt).getTime()) /
                1000
            )
          : 0;
      const durMin = Math.max(0, Math.round(durSec / 60));

      return {
        type: typeStr,
        operator: opStr,
        window: `${start} → ${end}`,
        duration: `${durMin} min`,
      };
    });
  }, [rawSessions, operatorName]);

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-[#F8FAFC] rounded-[24px] shadow-2xl w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col border border-gray-200">
        {/* Header Bar matching Replica Design */}
        <div className="bg-[#881313] text-white px-5 py-3.5 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="px-3 py-1 rounded-full bg-[#701010] border border-[#A52A2A] text-white font-bold text-xs flex items-center gap-1.5 shrink-0 select-none">
              <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
              <span>{jobBadge}</span>
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white tracking-tight truncate leading-tight">
                {machineName}
              </h2>
              <p className="text-[11px] text-white/80 truncate mt-0.5 font-normal">
                {jobLabel.startsWith("Job") ? jobLabel : `Job ${jobLabel}`} · {itemCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Scroll */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 flex-1 min-h-0 bg-[#F8FAFC] [scrollbar-width:thin] [scrollbar-color:rgba(156,163,175,0.4)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gray-300 hover:[&::-webkit-scrollbar-thumb]:bg-gray-400 [&::-webkit-scrollbar-thumb]:rounded-full">
          {loading && !initialData ? (
            <div className="py-12 text-center text-gray-500 flex flex-col items-center gap-2">
              <Clock className="w-8 h-8 animate-spin text-[#881313]" />
              <p className="text-sm font-medium">Loading operation details…</p>
            </div>
          ) : error && !initialData ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {error}
            </div>
          ) : (
            <>
              {/* Row 1: Item & Sales Order / Job */}
              <div className="rounded-2xl border border-gray-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#F8FAFC] border border-gray-150 p-3">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">ITEM</p>
                    <p className="text-sm font-bold text-gray-900 mt-0.5">{itemCode}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-gray-150 p-3">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">SALES ORDER/JOB:</p>
                    <p className="text-sm font-bold text-gray-900 mt-0.5">{salesOrderJobDisplay}</p>
                  </div>
                </div>
              </div>

              {/* Row 2: Tool Breakage Alert Banner (Only when genuine tool breakage exists) */}
              {hasToolBreakage && (
                <div className="rounded-2xl border border-amber-200/90 bg-[#FFFBEB] p-3 flex items-center justify-between gap-3 shadow-2xs">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#F59E0B] mt-1 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-900 truncate">
                        Tool Breakage: {brokenToolName} {brokenToolQty > 1 ? `(Qty: ${brokenToolQty})` : ""}
                      </p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {continuedWithBackup ? "Machinist continued with backup tool." : "Operation halted for tool replacement."}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeToolBreakageBlock) setResolvingToolBlock(activeToolBreakageBlock);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-[10px] font-bold uppercase tracking-wider text-amber-800 hover:bg-amber-100 transition-colors shrink-0 shadow-2xs cursor-pointer"
                  >
                    {continuedWithBackup ? "CONTINUED WITH BACKUP" : "RESOLVE TOOL BLOCK"}
                  </button>
                </div>
              )}

              {/* Row 3: Machine Resource & Assigned Machinist */}
              <div className="rounded-2xl border border-gray-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">MACHINE RESOURCE</p>
                    <p className="text-sm font-bold text-gray-900 mt-1">{machineName}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{machineSubtitle}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">ASSIGNED MACHINIST</p>
                    <div className="flex items-center gap-2 mt-1">
                      <EmployeeAvatar
                        name={operatorName}
                        avatarUrl={operatorAvatarUrl}
                        avatarPresetId={operatorPresetId}
                        size="xs"
                        className="w-6 h-6 rounded-full shrink-0 text-[10px] font-bold shadow-2xs"
                      />
                      <span className="text-xs font-bold text-gray-900">{operatorName}</span>
                    </div>
                    <p className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-medium mt-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Active Operator
                    </p>
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-gray-150 px-3 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs text-gray-600">
                    <Clock className="w-3.5 h-3.5 text-gray-400" />
                    <span>Handoff: <strong className="text-gray-900 font-semibold">{operatorName}</strong> · {handoffTimeStr}</span>
                  </div>
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                    Active
                  </span>
                </div>
              </div>

              {/* Row 4: Timers & Execution Section */}
              <div className="rounded-2xl border border-gray-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                <div className="rounded-xl border border-amber-200/90 bg-[#FFFBEB] px-3 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${timerBannerDot}`} />
                    <span className="text-xs font-semibold text-gray-800">
                      {timerBannerTitle}
                    </span>
                  </div>
                  <span className="bg-amber-100 text-amber-900 border border-amber-200 px-2.5 py-0.5 rounded-md text-[11px] font-semibold font-mono">
                    {timerBannerBadge}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/20 p-2.5 text-center space-y-0.5">
                    <p className="text-[10px] font-bold text-amber-700 tracking-wider uppercase">
                      {setupBoxLabel}
                    </p>
                    <p className="text-xl font-bold text-gray-900 font-mono">
                      {formatTimer(setupElapsed)}
                    </p>
                    <p className="text-[10px] text-gray-400">
                      Plan: {formatTimer(setupPlanSec)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/20 p-2.5 text-center space-y-0.5">
                    <p className="text-[10px] font-bold text-emerald-700 tracking-wider uppercase">
                      {runtimeBoxLabel}
                    </p>
                    <p className="text-xl font-bold text-gray-900 font-mono">
                      {formatTimer(runtimeElapsed)}
                    </p>
                    <p className="text-[10px] text-gray-400">
                      Plan: {formatTimer(runtimePlanSec)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-gray-200 bg-[#F8FAFC] p-2.5 text-center space-y-0.5">
                    <p className="text-[10px] font-bold text-gray-600 tracking-wider uppercase">
                      TOTAL DURATION
                    </p>
                    <p className="text-xl font-bold text-gray-900 font-mono">
                      {formatTimer(totalElapsed)}
                    </p>
                    <p className="text-[10px] text-gray-400">
                      Setup + Labor
                    </p>
                  </div>
                </div>
              </div>

              {/* Row 5: Session Audit & Table */}
              <div className="rounded-2xl border border-gray-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                <div className="flex items-center justify-between border-b border-gray-150 pb-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab("session_audit")}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        activeTab === "session_audit"
                          ? "bg-white text-gray-900 border border-gray-200 shadow-2xs"
                          : "text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      <span>Session Audit</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-gray-100 text-[10px] text-gray-600 font-semibold">
                        {auditSessions.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("tool_breakage")}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        activeTab === "tool_breakage"
                          ? "bg-white text-gray-900 border border-gray-200 shadow-2xs"
                          : "text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      <span>Tool Breakage & Reassignment</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-red-50 text-[10px] text-red-600 font-semibold">
                        {toolHistory.length}
                      </span>
                    </button>
                  </div>

                  <span className="text-[11px] text-gray-400">Latest logged records</span>
                </div>

                {activeTab === "session_audit" ? (
                  auditSessions.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="text-[10px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100">
                            <th className="pb-2 font-bold">TYPE / SESSION</th>
                            <th className="pb-2 font-bold">OPERATOR</th>
                            <th className="pb-2 font-bold">TIMESTAMP WINDOW</th>
                            <th className="pb-2 font-bold text-right">DURATION</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 text-xs">
                          {auditSessions.map((row: any, idx: number) => (
                            <tr key={idx} className="hover:bg-gray-50/50 transition-colors">
                              <td className="py-2.5 font-semibold text-gray-900">{row.type}</td>
                              <td className="py-2.5 text-gray-600">{row.operator}</td>
                              <td className="py-2.5 text-gray-500 text-[11px]">{row.window}</td>
                              <td className="py-2.5 text-right">
                                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold">
                                  {row.duration}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="py-6 text-center text-gray-400 text-xs">
                      No session audit records logged yet for this operation.
                    </div>
                  )
                ) : (
                  <div className="space-y-2 py-1">
                    {toolHistory.length > 0 ? (
                      toolHistory.map((tb: any, idx: number) => (
                        <div key={idx} className="p-2.5 rounded-xl border border-gray-100 bg-[#F8FAFC] flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-gray-900">{tb.toolName || "Tool"}</p>
                            <p className="text-[11px] text-gray-500">{tb.reason || "Tool breakage recorded"}</p>
                          </div>
                          <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                            {tb.isBlocked ? "Halted" : "Reassigned"}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="py-6 text-center text-gray-400 text-xs">
                        No tool breakage records for this operation.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer Buttons matching Replica Design (Pinned cleanly at bottom) */}
        <div className="px-5 py-3.5 bg-white border-t border-gray-200/80 flex items-center justify-start gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowAdminMachineIssueModal(true)}
            className="px-4 py-2 border border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4 text-red-600" />
            <span>Report Issue</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (isFreeIssueJob) {
                openMaterialReplacementOnJob();
                return;
              }
              setShowAdminToolBreakageModal(true);
            }}
            className="px-4 py-2 border border-amber-300 bg-amber-50/70 text-amber-800 hover:bg-amber-100 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Edit3 className="w-4 h-4 text-amber-700" />
            <span>Record Component Condition</span>
          </button>
        </div>

        {showAdminMachineIssueModal && (
          <ReportMachineIssueModal
            assignmentId={Number(assignment?.assignment_id || assignment?.assignmentId || assignmentId || data?.id || initialData?.id || initialData?.jobId)}
            assignment={assignment}
            isFreeIssue={isFreeIssueJob}
            onClose={() => setShowAdminMachineIssueModal(false)}
            onSuccess={() => fetchAssignment()}
          />
        )}
        {showAdminToolBreakageModal && (
          <ReportToolBreakageModal
            assignmentId={Number(assignment?.assignment_id || assignment?.assignmentId || assignmentId || data?.id || initialData?.id || initialData?.jobId)}
            assignment={assignment}
            onClose={() => setShowAdminToolBreakageModal(false)}
            onSuccess={() => fetchAssignment()}
          />
        )}

        {resolvingToolBlock && (
          <ResolveToolBreakageModal
            assignmentId={Number(assignment?.assignment_id || assignment?.assignmentId || assignmentId || data?.id || initialData?.id || initialData?.jobId)}
            jobId={assignment.job?.id || assignment.job_id || assignment.jobId || assignment.parent_job_id || assignment.id}
            jobNumber={String(assignment.job_number || assignment.job?.job_number || "").split(' - ')[0]}
            toolBreakageBlock={resolvingToolBlock}
            isFreeIssue={Boolean(
              assignment?.job?.item?.free_issue ||
              assignment?.item?.free_issue ||
              assignment?.job?.sourceType === "free_issue" ||
              assignment?.free_issue
            )}
            customerId={
              assignment?.job?.item?.salesOrder?.customer_id ??
              assignment?.sales_order?.customer_id ??
              undefined
            }
            customerName={
              assignment?.customer_name ||
              assignment?.job?.item?.salesOrder?.customer_name ||
              assignment?.sales_order?.customer_name
            }
            salesOrderId={
              assignment?.sales_order?.id ??
              assignment?.job?.item?.salesOrder?.id
            }
            componentBreakdown={assignment?.component_availability?.components}
            onClose={() => setResolvingToolBlock(null)}
            onSuccess={() => {
              setResolvingToolBlock(null);
              fetchAssignment();
            }}
          />
        )}

        <ResolveMachineIssueConfirmModal
          open={resolveConfirmOpen}
          submitting={resolvingIssue}
          onNo={() => {
            setResolveConfirmOpen(false);
            setResolveConfirmIssueId(undefined);
          }}
          onYes={() => {
            void handleResolveIssue(resolveConfirmIssueId || undefined).finally(() => {
              setResolveConfirmOpen(false);
              setResolveConfirmIssueId(undefined);
            });
          }}
        />
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
