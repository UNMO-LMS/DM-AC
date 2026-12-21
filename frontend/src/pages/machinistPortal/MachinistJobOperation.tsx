import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Loader2,
  Pause,
  Play,
  MessageSquare,
  FileText,
  Clock,
  Timer,
  Gauge,
  Cpu,
  Activity,
  Lock,
  ArrowRightLeft,
  AlertTriangle,
  UserCheck,
  CheckCircle2,
  X,
  ShieldCheck,
  Check,
  RefreshCw,
  Wrench,
  AlertOctagon,
  Hammer,
  Calendar,
  ArrowRight,
  Truck,
} from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { machinistPortalService } from "../../api/machinistPortalService";
import { schedulingService } from "../../api/schedulingService";
import {
  formatRuntimePlanSub,
  formatTimer,
  formatTimerPlanSub,
  laborUnitsCompletedFromElapsed,
  plannedRunPieceDivisor,
  resolveRuntimePerUnitMinutes,
} from "../../lib/schedulingUtils";
import {
  foPlanAssumesApprovedLabel,
  foReworkBannerTitle,
  isFoRunPieceRuleEnabledOnAssignment,
  isFoReworkAwaitingSetup,
  isLegacyFoRejectedSetupReady,
  isZeroRunLaborPlan,
  plannedRuntimeMinutesTotal,
  plannedSetupMinutesTotal,
  ZERO_RUN_LABOR_SUBLABEL,
} from "../../lib/operationTimePlanDisplay";
import { formatAssignmentJobReference, formatOperationCode, formatProductionJobId } from "../../lib/jobUtils";
import type { MachinistAssignment, MachinistTimerInfo } from "../../types/machinist.types";
import { hasHaltingMachineIssue } from "../../types/machinist.types";
import { MachinistLayout } from "../../components/machinist/MachinistLayout";
import { MachinistItemPreview } from "../../components/machinist/MachinistItemPreview";
import type { CatalogLike } from "../../lib/catalogItemDisplay";
import firstOffIcon from "../../assets/machine/firstoff.svg";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { JobChatPanel } from "../../components/chat/JobChatPanel";
import { ConfirmTimeAndAppealModal } from "../../components/machinist/ConfirmTimeAndAppealModal";
import { SwitchToNextOperationModal } from "../../components/machinist/SwitchToNextOperationModal";
import { ReportMachineIssueModal } from "../../components/shared/ReportMachineIssueModal";
import { ReportToolBreakageModal } from "../../components/shared/ReportToolBreakageModal";
import { ResolveMachineIssueConfirmModal } from "../../components/shared/ResolveMachineIssueConfirmModal";

function machinistPreviewCatalog(assignment: MachinistAssignment): CatalogLike {
  const it = assignment.item;
  const rawSo = (assignment as { job?: { item?: { itemTitle?: string; itemSubtitle?: string } } }).job?.item;
  return {
    itemName: it?.item_name ?? null,
    itemTitle: it?.item_title ?? rawSo?.itemTitle ?? assignment.item_title ?? null,
    itemSubtitle: it?.item_subtitle ?? rawSo?.itemSubtitle ?? assignment.item_subtitle ?? null,
    description: it?.description ?? null,
  };
}

const DetailRow: React.FC<{ label: string; value: React.ReactNode; accent?: boolean }> = ({
  label,
  value,
  accent,
}) => (
  <div className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
    <span className="text-xs font-semibold text-gray-500">{label}</span>
    <span className={`text-xs font-bold ${accent ? "text-[#A00000]" : "text-gray-900"}`}>{value}</span>
  </div>
);

const TopMetricCard: React.FC<{
  icon: React.ElementType;
  color: string;
  borderColor: string;
  label: string;
  value: string;
  sub?: string;
  priorLabel?: string;
  priorCaption?: string;
  footer?: React.ReactNode;
}> = ({ icon: Icon, color, borderColor, label, value, sub, priorLabel, priorCaption, footer }) => (
  <div
    className="bg-white rounded-3xl border-2 border-gray-200/90 shadow-sm p-6 sm:p-7 flex items-center gap-5 transition-all hover:shadow-md hover:border-gray-300"
    style={{ borderTop: `6px solid ${borderColor}` }}
  >
    <div
      className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl flex items-center justify-center shrink-0 shadow-xs"
      style={{ background: `${color}18`, border: `1.5px solid ${color}35` }}
    >
      <Icon className="w-8 h-8 sm:w-10 sm:h-10" style={{ color }} />
    </div>
    <div className="min-w-0 flex-1 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs sm:text-sm font-black uppercase tracking-wider text-gray-500">{label}</p>
        <p className="text-3xl sm:text-4xl xl:text-5xl font-black text-gray-950 leading-none tracking-tight my-1.5 whitespace-nowrap tabular-nums">
          {value}
        </p>
        {sub && (
          <div className="mt-2">
            <span className="inline-block px-3 py-1 rounded-xl bg-gray-100/90 text-xs sm:text-sm font-black text-gray-800 border border-gray-200/80 shadow-2xs leading-tight tracking-tight">
              {sub}
            </span>
          </div>
        )}
        {footer ? <div className="mt-3">{footer}</div> : null}
      </div>
      {priorLabel ? (
        <div className="text-right shrink-0 pt-1" title="Time from earlier sessions before this job was broken">
          <p className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-gray-400">
            {priorCaption || "Before break"}
          </p>
          <p className="text-xs sm:text-sm font-black text-gray-500 tabular-nums whitespace-nowrap">{priorLabel}</p>
        </div>
      ) : null}
    </div>
  </div>
);

const RoutingTimeExceededBanner: React.FC<{
  phase: "setup" | "labor";
  exceededSeconds: number;
  plannedSeconds: number;
  machineLabel: string;
}> = ({ phase, exceededSeconds, plannedSeconds, machineLabel }) => {
  const title = phase === "setup" ? "Setup Time Exceeded" : "Labor Time Exceeded";
  const message =
    phase === "setup"
      ? "Setup has exceeded the planned routing time. Review production details and mark setup complete when finished — the timer keeps running until you confirm."
      : "Labor has exceeded the planned routing time. Review production progress and complete the job when finished — the timer keeps running until you confirm.";
  const plannedLabel =
    plannedSeconds >= 3600
      ? formatTimer(plannedSeconds)
      : plannedSeconds >= 60
        ? `${Math.round(plannedSeconds / 60)} min planned`
        : `${plannedSeconds}s planned`;
  const whenLabel = new Date().toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div
      className="rounded-2xl border border-red-200/90 bg-gradient-to-r from-red-50 via-rose-50/90 to-white p-4 sm:p-5 shadow-sm border-l-[5px] border-l-[#A00000] animate-in fade-in duration-300"
      role="alert"
    >
      <div className="flex items-start gap-3.5 sm:gap-4">
        <div className="relative shrink-0">
          <span className="absolute inset-0 rounded-full bg-[#A00000]/25 animate-ping" />
          <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-red-100 border-2 border-red-200 flex items-center justify-center">
            <Clock className="w-5 h-5 sm:w-6 sm:h-6 text-[#A00000]" strokeWidth={2.25} />
          </div>
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <h4 className="text-sm sm:text-base font-black text-[#A00000] tracking-tight">{title}</h4>
          <p className="text-xs sm:text-sm text-red-950/90 leading-relaxed font-medium m-0">{message}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-[11px] sm:text-xs font-semibold text-gray-700">
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-gray-500 shrink-0" />
              <span className="text-gray-500 font-bold uppercase tracking-wide text-[10px]">Machine</span>
              {machineLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#A00000]">
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span className="text-gray-500 font-bold uppercase tracking-wide text-[10px]">Exceeded by</span>
              {formatTimer(exceededSeconds)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-gray-500 shrink-0" />
              <span className="text-gray-500 font-bold uppercase tracking-wide text-[10px]">Plan</span>
              {plannedLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-gray-500 shrink-0" />
              <span className="text-gray-500 font-bold uppercase tracking-wide text-[10px]">Time</span>
              {whenLabel}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const MachinistJobOperation: React.FC = () => {
  const { id: routeId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const [loading, setLoading] = useState(true);
  const [assignment, setAssignment] = useState<MachinistAssignment | null>(null);
  const assignmentId = assignment?.id as number;

  const [timer, setTimer] = useState<MachinistTimerInfo | null>(null);
  const [timerSyncedAt, setTimerSyncedAt] = useState(() => Date.now());
  const [clockMs, setClockMs] = useState(() => Date.now());
  const [acting, setActing] = useState(false);
  const prevSetupCompletedRef = useRef(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const routeIdRef = useRef(routeId);
  routeIdRef.current = routeId;
  const fetchSeq = useRef(0);

  const [activePhaseTab, setActivePhaseTab] = useState<"setup" | "labor">("setup");
  const [confirmAppealModalOpen, setConfirmAppealModalOpen] = useState(false);
  const [switchNextOpModalOpen, setSwitchNextOpModalOpen] = useState(false);
  const [confirmPhase, setConfirmPhase] = useState<"setup" | "labor">("labor");
  const [showMaterialWarning, setShowMaterialWarning] = useState(false);

  // First-Off inspection states & modals
  const [firstOffModal, setFirstOffModal] = useState<"approve" | "reject" | null>(null);
  const [firstOffNotes, setFirstOffNotes] = useState("");
  const [firstOffSubmitting, setFirstOffSubmitting] = useState(false);

  // Machine Problem / Fault reporting states
  const [issueModalOpen, setIssueModalOpen] = useState(false);



  const [resolveModalOpen, setResolveModalOpen] = useState(false);
  const [selectedIssueToResolve, setSelectedIssueToResolve] = useState<any | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [resolveSubmitting, setResolveSubmitting] = useState(false);

  // Tool Breakage reporting & decision states
  const [toolBreakageModalOpen, setToolBreakageModalOpen] = useState(false);

  // Resolve Tool Block states
  const keepCompletedAssignment = (
    prev: MachinistAssignment | null,
    next: MachinistAssignment | null
  ): MachinistAssignment | null => {
    if (!next) return prev;
    if (
      prev &&
      Number(prev.id) === Number(next.id) &&
      prev.scheduling_status === "completed" &&
      next.scheduling_status !== "completed"
    ) {
      return prev;
    }
    return next;
  };

  const load = async () => {
    const forId = routeIdRef.current;
    if (!forId) return;
    const seq = ++fetchSeq.current;
    try {
      const data = await machinistPortalService.getAssignment(forId);
      if (seq !== fetchSeq.current || String(routeIdRef.current) !== String(forId)) return;
      setAssignment((prev) => keepCompletedAssignment(prev, data));
    } catch (err: any) {
      if (seq !== fetchSeq.current || String(routeIdRef.current) !== String(forId)) return;
      toast.error(err?.response?.data?.message || "Failed to load assignment");
      navigate("/machinist-portal/dashboard");
    } finally {
      if (seq === fetchSeq.current && String(routeIdRef.current) === String(forId)) {
        setLoading(false);
      }
    }
  };


  const [isBreakSetupModalOpen, setBreakSetupModalOpen] = useState(false);
  const [breakProducedQty, setBreakProducedQty] = useState("");
  const [breakScrappedQty, setBreakScrappedQty] = useState("");

  const handleApproveFirstOff = async () => {
    if (!assignmentId) return;
    setFirstOffSubmitting(true);
    try {
      await api.post(`/api/first-off/${assignmentId}/approve`, { notes: firstOffNotes });
      toast.success("First-Off inspection approved! Labor runtime unlocked.");
      setFirstOffModal(null);
      setFirstOffNotes("");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to approve First-Off");
    } finally {
      setFirstOffSubmitting(false);
    }
  };

  const handleRejectFirstOff = async () => {
    if (!assignmentId) return;
    if (!firstOffNotes.trim()) {
      toast.error("Please enter a reason for rejection");
      return;
    }
    setFirstOffSubmitting(true);
    try {
      await api.post(`/api/first-off/${assignmentId}/reject`, { reason: firstOffNotes });
      toast.success("First-Off rejected. Machinist notified to adjust setup.");
      setFirstOffModal(null);
      setFirstOffNotes("");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to reject First-Off");
    } finally {
      setFirstOffSubmitting(false);
    }
  };

  const handleRequestFirstOffInspection = async () => {
    if (!assignmentId) return;
    setFirstOffSubmitting(true);
    try {
      await api.post(`/api/first-off/${assignmentId}/request`, {});
      toast.success("First-Off inspection requested. An Admin or Director will inspect the setup.");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to request inspection");
    } finally {
      setFirstOffSubmitting(false);
    }
  };



  const handleResolveIssue = async () => {
    if (!assignmentId) return;
    setResolveSubmitting(true);
    try {
      const machineId = assignment?.machine_id != null ? Number(assignment.machine_id) : null;
      const hasMachineIssue = Boolean((assignment as any)?.machine_active_breakdown);
      if ((hasMachineIssue || selectedIssueToResolve) && machineId) {
        const { machineService } = await import("../../api/machineService");
        await machineService.resolveBreakdown(machineId, {
          resolutionNotes: resolutionNotes.trim() || "Resolved from Machinist Portal.",
        });
        toast.success(
          (assignment as any)?.machine_active_breakdown?.operationHalted
            ? "Machine break resolved — machine unlocked."
            : "Machine issue marked as resolved."
        );
      } else {
        await machinistPortalService.resolveIssue(assignmentId, {
          issueId: selectedIssueToResolve?.id,
          resolutionNotes: resolutionNotes.trim(),
        });
        toast.success("Machine issue marked as resolved. Alerts cleared.");
      }
      setResolveModalOpen(false);
      setSelectedIssueToResolve(null);
      setResolutionNotes("");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to resolve machine issue");
    } finally {
      setResolveSubmitting(false);
    }
  };

  const handleInitiateToolBreakageReport = () => {
    setToolBreakageModalOpen(true);
  };





  const pollTimer = async (opts?: { redirectOnError?: boolean }) => {
    const forId = routeIdRef.current;
    const assignmentIdNum = Number(forId);
    if (!forId || !Number.isFinite(assignmentIdNum)) return;
    const seq = ++fetchSeq.current;
    const stillCurrent = () =>
      seq === fetchSeq.current && String(routeIdRef.current) === String(forId);

    // Apply the timer as soon as it returns. Waiting on assignment detail made the
    // setup clock snap back to a stale elapsed value (e.g. 17s → 13s).
    const timerTask = schedulingService
      .getTimer(assignmentIdNum)
      .then((timerValue) => {
        if (!stillCurrent()) return;
        setTimer(timerValue);
        setTimerSyncedAt(Date.now());
      })
      .catch(() => {
        /* keep the last good timer snapshot */
      });

    const assignmentTask = machinistPortalService
      .getAssignment(assignmentIdNum)
      .then((a) => {
        if (!stillCurrent()) return;
        // Refresh assignment so auto-stopped setup/runtime is reflected.
        // Drop late responses so a running snapshot cannot overwrite Completed.
        setAssignment((prev) => {
          if (
            prev &&
            a &&
            Number(prev.id) === Number(a.id) &&
            prev.scheduling_status !== a.scheduling_status &&
            a.scheduling_status === "completed"
          ) {
            toast.success("Operation marked complete.");
          }
          return keepCompletedAssignment(prev, a);
        });
        setLoading(false);
      })
      .catch((err: any) => {
        if (!stillCurrent()) return;
        if (opts?.redirectOnError) {
          toast.error(err?.response?.data?.message || err?.message || "Failed to load assignment");
          navigate("/machinist-portal/dashboard");
          return;
        }
        setLoading(false);
      });

    await Promise.allSettled([timerTask, assignmentTask]);
  };

  useEffect(() => {
    if (!routeId) return;
    setLoading(true);
    void pollTimer({ redirectOnError: true });
    pollRef.current = setInterval(() => {
      void pollTimer();
    }, 5000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [routeId]);

  useEffect(() => {
    const id = setInterval(() => setClockMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const runAction = async (
    fn: () => Promise<unknown>,
    msg: string,
    optimistic?: Record<string, any>
  ) => {
    setActing(true);
    if (optimistic) {
      setAssignment((prev: any) => (prev ? { ...prev, ...optimistic } : prev));
      if (optimistic.scheduling_status) {
        setTimer((prev: any) => (prev ? { ...prev, scheduling_status: optimistic.scheduling_status, is_paused: optimistic.scheduling_status === "paused" } : prev));
      }
    }
    try {
      await fn();
      toast.success(msg);
      await pollTimer({ redirectOnError: true });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Action failed");
      await pollTimer({ redirectOnError: true });
    } finally {
      setActing(false);
    }
  };

  const status = assignment?.scheduling_status || timer?.scheduling_status || "pending";
  const phase = timer?.phase || (status === "running" ? "runtime" : "setup");
  const operationHaltedByTool = Boolean(
    assignment?.active_tool_breakage_block?.isBlocked ||
    (assignment?.active_tool_breakage_alert && !assignment.active_tool_breakage_alert.continuedRunning)
  );
  const isPaused =
    status === "paused" ||
    (status !== "running" && status !== "setup_ready" && Boolean(timer?.is_paused)) ||
    operationHaltedByTool;
  const setupPlanMinTotal = plannedSetupMinutesTotal(assignment);
  const runtimePlanMinTotal = plannedRuntimeMinutesTotal(assignment);
  const useTimerSetupPlan =
    assignment &&
    !isFoRunPieceRuleEnabledOnAssignment(assignment) &&
    timer?.setup_total_seconds != null &&
    Number(timer.setup_total_seconds) > 0;
  const setupPlanSec = Math.max(
    0,
    useTimerSetupPlan
      ? Number(timer!.setup_total_seconds)
      : Math.round(setupPlanMinTotal * 60)
  );
  const runtimePlanSec = Math.max(
    0,
    Number(timer?.runtime_total_seconds ?? runtimePlanMinTotal * 60)
  );
  const zeroRunLabor = isZeroRunLaborPlan(assignment);
  const runQty = Math.max(
    1,
    Number(assignment?.assigned_quantity ?? assignment?.job?.ordered_qty ?? 1) || 1
  );
  const producedSoFar = Math.min(
    runQty,
    Math.max(
      0,
      Number(
        (assignment as any)?.baseline_produced_qty ??
          (assignment as any)?.produced_qty_baseline ??
          (timer as any)?.produced_qty ??
          0
      )
    )
  );
  const remainingRunQty = Math.max(0, runQty - producedSoFar);
  const fullRuntimePlanMin =
    Number(assignment?.estimated_runtime_minutes ?? 0) || Math.max(0, Math.round(runtimePlanSec / 60));
  const configuredRuntimePerUnit =
    Number(assignment?.runtime_per_unit_minutes ?? 0) > 0
      ? Number(assignment!.runtime_per_unit_minutes)
      : null;
  const runtimePerUnitMin =
    configuredRuntimePerUnit ??
    resolveRuntimePerUnitMinutes(
      fullRuntimePlanMin,
      plannedRunPieceDivisor(runQty, isFoRunPieceRuleEnabledOnAssignment(assignment))
    );
  const effectiveRuntimePlanSec =
    producedSoFar > 0 && remainingRunQty > 0 && status !== "completed"
      ? Math.round(runtimePerUnitMin * 60 * remainingRunQty)
      : runtimePlanSec;
  const runtimePlanQtyLabel =
    producedSoFar > 0 && remainingRunQty > 0 && status !== "completed" ? remainingRunQty : runQty;
  const timeApproval = (assignment as any)?.time_approval as
    | {
      setup_pending?: boolean;
      labor_pending?: boolean;
      pending_setup?: { plannedSeconds?: number; requestedSeconds?: number; clockSeconds?: number };
      pending_labor?: { plannedSeconds?: number; requestedSeconds?: number; clockSeconds?: number };
    }
    | undefined;
  const setupTimePendingLm = Boolean(timeApproval?.setup_pending);
  const laborTimePendingLm = Boolean(timeApproval?.labor_pending);
  const timeApprovalLocked = setupTimePendingLm || laborTimePendingLm;

  const frozenSetupFromAppeal =
    setupTimePendingLm && typeof timeApproval?.pending_setup?.clockSeconds === "number"
      ? Math.max(0, Math.floor(Number(timeApproval.pending_setup.clockSeconds)))
      : null;
  const frozenLaborFromAppeal =
    laborTimePendingLm && typeof timeApproval?.pending_labor?.clockSeconds === "number"
      ? Math.max(0, Math.floor(Number(timeApproval.pending_labor.clockSeconds)))
      : null;

  const serverSetupElapsed =
    frozenSetupFromAppeal != null ? frozenSetupFromAppeal : timer?.setup_elapsed_seconds ?? 0;
  const serverRuntimeElapsed =
    frozenLaborFromAppeal != null ? frozenLaborFromAppeal : timer?.runtime_elapsed_seconds ?? 0;
  const priorSetupSec = Math.max(0, Number(timer?.prior_setup_elapsed_seconds ?? 0));
  const priorRuntimeSec = Math.max(0, Number(timer?.prior_runtime_elapsed_seconds ?? 0));

  const hasValidStartTime =
    phase === "runtime"
      ? Boolean(assignment?.actual_operation_start_time || serverRuntimeElapsed > 0)
      : Boolean(
        assignment?.actual_setup_start_time ||
        (assignment as any)?.actualStartTime ||
        serverSetupElapsed > 0
      );

  const driftSec =
    !timer ||
      isPaused ||
      timeApprovalLocked ||
      !hasValidStartTime ||
      status === "completed" ||
      status === "pending" ||
      status === "scheduled" ||
      status === "setup_pending"
      ? 0
      : Math.max(0, Math.floor((clockMs - timerSyncedAt) / 1000));

  const setupElapsedRaw =
    operationHaltedByTool || isPaused || setupTimePendingLm || (assignment?.is_setup_broken && status === "pending")
      ? serverSetupElapsed
      : status === "setup_ready" && !assignment?.setup_completed
        ? serverSetupElapsed + driftSec
        : status === "pending" || status === "scheduled" || status === "setup_pending"
          ? 0
          : serverSetupElapsed;

  const canStart = ["pending", "scheduled", "setup_pending"].includes(status);
  const isSetup = status === "setup_ready";
  const isRunning = status === "running";
  const canOperate = assignment?.can_start === true && !assignment?.is_routing_locked;
  const queueBlocked = Boolean(
    assignment?.is_queue_locked && !assignment?.can_start && assignment?.queue_locked_reason
  );
  const queueBlockingDetail = (assignment as { queue_blocking_detail?: {
    job_label: string;
    scheduling_status: string;
    machine_busy: boolean;
    setup_timer_running: boolean;
    run_timer_running: boolean;
    active_operator_name: string | null;
  } | null })?.queue_blocking_detail;
  const machineSetupActivity = (assignment as { machine_setup_activity?: typeof queueBlockingDetail })
    ?.machine_setup_activity;
  const setupCompleted =
    !assignment?.is_setup_broken &&
    (!!assignment?.setup_completed ||
      !!assignment?.actual_operation_start_time ||
      isRunning ||
      (isPaused && phase === "runtime") ||
      status === "completed");

  const foReworkAwaitingSetup = isFoReworkAwaitingSetup({
    fo_run_piece_rule_enabled: assignment?.fo_run_piece_rule_enabled,
    fo_attempt_count: assignment?.fo_attempt_count,
    scheduling_status: status,
    first_off_required: assignment?.first_off_required,
  });
  const legacyFoRejectedSetupReady = isLegacyFoRejectedSetupReady({
    first_off_status: assignment?.first_off_status,
    scheduling_status: status,
  });
  const setupAttemptCount = Math.max(1, Number(assignment?.setup_attempt_count ?? 1) || 1);
  const setupCompletedUi = foReworkAwaitingSetup ? false : setupCompleted;
  const foPlanLabel = foPlanAssumesApprovedLabel(assignment);

  const isFirstOffRequired = Boolean(
    assignment?.first_off_required ??
    (assignment as any)?.firstOffRequired
  );
  const firstOffStatus = String(
    assignment?.first_off_status ||
    (assignment as any)?.firstOffStatus ||
    (isFirstOffRequired ? "pending" : "not_required")
  ).toLowerCase();
  const isFirstOffApproved = !isFirstOffRequired || firstOffStatus === "approved";
  const isFirstOffPending = isFirstOffRequired && firstOffStatus === "pending";
  const isFirstOffRejectedLegacy =
    isFirstOffRequired && legacyFoRejectedSetupReady && firstOffStatus === "rejected";
  const isAwaitingFirstOff = Boolean(
    setupCompletedUi && isFirstOffRequired && firstOffStatus !== "approved" && !foReworkAwaitingSetup
  );
  const firstOffWaitingForSignOff =
    isAwaitingFirstOff && firstOffStatus !== "rejected" && !foReworkAwaitingSetup;
  const canPerformFirstOff = Boolean((assignment as any)?.can_perform_first_off);
  const firstOffControlsSoft = firstOffWaitingForSignOff;
  const firstOffBlockReason = String((assignment as any)?.first_off_block_reason || "");

  const laborUnlocked =
    (setupCompletedUi ||
      isRunning ||
      (isPaused && !!assignment?.actual_operation_start_time) ||
      (isPaused && setupCompletedUi)) &&
    isFirstOffApproved;

  const recordedSetupSec = (() => {
    const mins =
      (assignment as any)?.actual_setup_minutes ?? (assignment as any)?.actualSetupMinutes;
    if (mins == null || !Number.isFinite(Number(mins))) return null;
    const sec = Math.max(0, Math.round(Number(mins) * 60));
    // Prefer live/frozen seconds when minute rounding collapsed a real duration to 0.
    if (sec <= 0 && serverSetupElapsed > 0) return null;
    return sec;
  })();
  const recordedRuntimeSec = (() => {
    const mins =
      (assignment as any)?.actual_runtime_minutes ?? (assignment as any)?.actualRuntimeMinutes;
    if (mins == null || !Number.isFinite(Number(mins))) return null;
    const sec = Math.max(0, Math.round(Number(mins) * 60));
    if (sec <= 0 && serverRuntimeElapsed > 0) return null;
    return sec;
  })();

  // Prefer exact seconds from the timer API. Minute-derived values are legacy fallback only —
  // Math.max(minutes×60, seconds) inflated short runs (e.g. 5s) to 1 minute.
  const setupElapsed =
    setupCompleted || status === "completed"
      ? serverSetupElapsed > 0
        ? serverSetupElapsed
        : recordedSetupSec != null && recordedSetupSec > 0
          ? recordedSetupSec
          : setupElapsedRaw
      : setupElapsedRaw;

  const runtimeElapsedRaw =
    operationHaltedByTool || isPaused || laborTimePendingLm
      ? serverRuntimeElapsed
      : status === "running"
        ? serverRuntimeElapsed + driftSec
        : serverRuntimeElapsed;
  const runtimeElapsed =
    status === "completed"
      ? serverRuntimeElapsed > 0
        ? serverRuntimeElapsed
        : recordedRuntimeSec != null && recordedRuntimeSec > 0
          ? recordedRuntimeSec
          : runtimeElapsedRaw
      : runtimeElapsedRaw;

  const totalElapsed = priorSetupSec + setupElapsed + priorRuntimeSec + runtimeElapsed;
  const setupElapsedCombined = priorSetupSec + setupElapsed;
  const runtimeElapsedCombined = priorRuntimeSec + runtimeElapsed;
  const totalQty =
    timer?.assigned_quantity ?? assignment?.assigned_quantity ?? assignment?.job?.ordered_qty ?? 0;
  const switchedOutQty = Math.max(0, Number((assignment as any)?.switched_out_qty ?? 0) || 0);
  const originalAssignedQty = Math.max(
    Number(totalQty) || 0,
    Number((assignment as any)?.original_assigned_quantity ?? 0) || 0,
    (Number(totalQty) || 0) + switchedOutQty
  );
  const baselineProduced = Math.min(
    Math.max(0, Number(totalQty) || 0),
    Number(
      (assignment as any)?.baseline_produced_qty ??
        (assignment as any)?.produced_qty_baseline ??
        (switchedOutQty > 0 ? 0 : assignment?.job?.produced_qty) ??
        timer?.produced_qty ??
        0
    )
  );
  const rawNotes = (assignment as any)?.notes;
  let notesMeta: any = {};
  if (rawNotes) {
    try {
      notesMeta = typeof rawNotes === "string" ? JSON.parse(rawNotes) : rawNotes;
    } catch {
      notesMeta = {};
    }
  }
  const wasSubcontractedInProgress = Boolean(
    notesMeta?._subcontractedWhileInProgress ||
    notesMeta?._subcontractStopNote
  );

  const isSubcontracted = Boolean(
    wasSubcontractedInProgress ||
    (assignment as any)?.is_subcontracted ||
    (assignment as any)?.display_status === "Subcontracted" ||
    (assignment as any)?.is_fully_subcontracted ||
    (assignment?.job as any)?.is_fully_subcontracted ||
    (assignment?.job as any)?.sourceType === "subcontract_full" ||
    /subcontract/i.test(String((assignment?.job as any)?.status || "")) ||
    /subcontract/i.test(String((assignment as any)?.display_status || ""))
  ) && !Boolean((assignment as any)?.is_completed_in_house);

  const isAssignmentAlreadyCompleted = Boolean(
    !isSubcontracted && (
      (assignment as any)?.is_completed_in_house ||
      String(status || "").toLowerCase() === "completed" ||
      (assignment as any)?.completed_at ||
      ((assignment as any)?.actual_end_time && !wasSubcontractedInProgress)
    )
  );

  const isPartiallySubcontracted = Boolean(
    (assignment as any)?.is_partially_subcontracted ||
    (Number((assignment as any)?.job_in_house_produced || 0) > 0 &&
      Boolean(
        (assignment as any)?.is_subcontracted ||
        (assignment as any)?.is_fully_subcontracted ||
        (assignment?.job as any)?.is_fully_subcontracted ||
        (assignment?.job as any)?.sourceType === "subcontract_full"
      ))
  );

  // Completed card finished its assigned qty (switched parts share an op job whose
  // produced_qty may lag or be shared with Remaining — don't show "0 of 1 paused").
  // If an assignment was completed in-house, it produced its assigned units.
  const producedForUi =
    isAssignmentAlreadyCompleted || (status === "completed" && !isSubcontracted)
      ? Math.max(baselineProduced, Math.max(0, Number(totalQty) || 0))
      : baselineProduced;
  const liveQty =
    status === "running" || status === "paused"
      ? Math.max(producedForUi, Number(timer?.estimated_produced ?? producedForUi))
      : producedForUi;
  const cardQty = Math.max(0, Number(totalQty) || 0);
  // Qty=1 / zero planned run still credits the setup piece in produced_qty, but that must not
  // look "done" or unlock Complete Job until labor/runtime has actually been started.
  const runtimeHasStarted = Boolean(
    assignment?.actual_operation_start_time ||
      isRunning ||
      (isPaused && phase === "runtime")
  );
  const producedForProgress =
    zeroRunLabor && !runtimeHasStarted && !isAssignmentAlreadyCompleted && status !== "completed"
      ? Math.max(0, producedForUi - 1)
      : producedForUi;
  const alreadyOnCard = Math.min(cardQty, Math.max(0, producedForProgress));
  const zeroRunReadyToComplete =
    zeroRunLabor &&
    laborUnlocked &&
    runtimeHasStarted &&
    !isSubcontracted &&
    status !== "completed" &&
    cardQty > 0 &&
    alreadyOnCard >= cardQty;
  const stillToMake = Math.max(0, cardQty - alreadyOnCard);
  const perUnitSec = Math.max(1, runtimePerUnitMin * 60);
  const liveQtyDisplay =
    (status === "running" || isPaused) && !laborTimePendingLm && runtimePerUnitMin > 0 && runQty > 0
      ? Math.max(
          producedForProgress,
          laborUnitsCompletedFromElapsed({
            elapsedSec: runtimeElapsed,
            perUnitSec,
            alreadyOnCard,
            cardQty,
          })
        )
      : producedForProgress;
  const operationFullyComplete = !isSubcontracted && status === "completed" && Number(liveQty) >= Number(totalQty);
  const progressSub =
    switchedOutQty > 0
      ? `of ${originalAssignedQty} · ${switchedOutQty} switched to next op`
      : "Units Produced";
  const priorCaptionLabel =
    switchedOutQty > 0 || (assignment as any)?.segment_switched_at
      ? "Before switch"
      : "Before break";
  const liveProgressLabel =
    switchedOutQty > 0
      ? `${liveQtyDisplay} / ${totalQty} on this op · ${switchedOutQty} switched`
      : `${liveQtyDisplay} / ${totalQty}`;

  useEffect(() => {
    if (
      isRunning ||
      (isPaused && !!assignment?.actual_operation_start_time) ||
      (isPaused && setupCompleted) ||
      status === "completed"
    ) {
      setActivePhaseTab("labor");
    } else if (canStart || ((isSetup || isPaused) && !setupCompleted)) {
      setActivePhaseTab("setup");
    } else if (setupCompleted && isSetup) {
      if (laborUnlocked) {
        setActivePhaseTab("labor");
      }
    }
  }, [
    isRunning,
    isPaused,
    status,
    canStart,
    isSetup,
    setupCompleted,
    laborUnlocked,
    assignment?.actual_operation_start_time,
  ]);

  // When setup auto-completes (planned time elapsed), unlock labor and notify
  useEffect(() => {
    if (setupCompleted && !prevSetupCompletedRef.current && isSetup) {
      if (isFirstOffRequired && !isFirstOffApproved) {
        toast("Setup time finished — awaiting First-Off inspection sign-off from Admin or Director.", {
          icon: "🛡️",
        });
      } else {
        toast.success("Setup time finished — switch to Labor and start runtime when ready.");
        setActivePhaseTab("labor");
      }
    }
    prevSetupCompletedRef.current = setupCompleted;
  }, [setupCompleted, isSetup, isFirstOffRequired, isFirstOffApproved]);

  const leaveRerouteNotice = useMemo(() => {
    if (!assignment || !user) return null;
    const currentUserId = user?.id ? Number(user.id) : null;
    const currentUserName = user?.fullName ? user.fullName.trim().toLowerCase() : "";

    if ((assignment as any).notes) {
      try {
        const notes = (assignment as any).notes;
        const parsed = typeof notes === "string" ? JSON.parse(notes) : notes;
        if (parsed?._leaveReroute) {
          const lr = parsed._leaveReroute;
          if (lr.fromUserId && lr.toUserId && lr.fromUserId === lr.toUserId) return null;
          if (
            lr.fromName &&
            lr.toName &&
            lr.fromName.trim().toLowerCase() === lr.toName.trim().toLowerCase()
          )
            return null;
          if (lr.isHighestPriority === true) return null;
          if (!lr.fromUserId || lr.fromName?.toLowerCase() === "a teammate") return null;

          const isRecipient =
            (lr.toUserId != null &&
              currentUserId != null &&
              Number(lr.toUserId) === currentUserId) ||
            (currentUserName && lr.toName && currentUserName === lr.toName.trim().toLowerCase());

          const targetName = isRecipient ? "You" : lr.toName || "the assigned machinist";
          const num = assignment.job_number || assignment.job?.job_number;
          const jobLabel = num ? `Job ${num}` : `Job #${assignment.job_id || assignment.id}`;

          let msg = lr.message;
          if (msg && !msg.includes("a teammate")) {
            if (isRecipient && lr.toName && msg.includes(lr.toName)) {
              msg = msg.replace(lr.toName, "You");
            }
            return msg;
          }

          if (lr.fromName && lr.fromName.toLowerCase() !== "a teammate") {
            return `${lr.fromName} is on leave, so ${jobLabel} has been automatically assigned to ${targetName} based on the machinist priority hierarchy.`;
          }
        }
      } catch {
        /* ignore */
      }
    }
    const legacyMsg = (assignment as any).leave_reroute_message;
    if (legacyMsg && !legacyMsg.includes("a teammate")) return legacyMsg;
    if ((assignment as any).handoff_from_name) {
      const isRecipient =
        (assignment as any).responsible_user_id != null &&
        currentUserId != null &&
        Number((assignment as any).responsible_user_id) === currentUserId;
      const recipientName = isRecipient
        ? "you"
        : (assignment as any).responsible_user_name || "the assigned machinist";
      return `This job was assigned to ${recipientName} by ${(assignment as any).handoff_from_name}.`;
    }
    return null;
  }, [assignment, user]);

  if (loading || !assignment) {
    return (
      <MachinistLayout title={`Operation Details (Job ${assignment?.job?.job_number || `#${assignment?.job?.id || assignment?.job_id}`})`} hideTopBar>
        <div className="flex items-center justify-center h-full p-16">
          <Loader2 className="w-10 h-10 text-[#A00000] animate-spin" />
        </div>
      </MachinistLayout>
    );
  }

  const previewImage = assignment.item_image || assignment.routing_image_url;
  const previewCatalogDisplay = machinistPreviewCatalog(assignment);
  const inSetupPhase = !assignment.actual_operation_start_time && !isRunning;
  const setupTimerActive = (isSetup || (isPaused && inSetupPhase)) && !setupCompleted && !setupTimePendingLm;
  const laborTimerActive = isRunning || (isPaused && !!assignment.actual_operation_start_time);

  const setupRoutingExceeded =
    setupTimerActive && setupPlanSec > 0 && setupElapsedCombined > setupPlanSec;
  const laborRoutingExceeded =
    laborTimerActive && runtimePlanSec > 0 && runtimeElapsed > runtimePlanSec;
  const machineDisplayLabel =
    String((assignment as any)?.machine?.code || (assignment as any)?.machine_code || "").trim() ||
    (assignment?.machine_id ? `M-${assignment.machine_id}` : "") ||
    assignment.machine?.name ||
    assignment.machine_name ||
    "Machine";

  const openJobGrnForAdmin = () => {
    const jobId = assignment?.parent_job_id || assignment?.job_id;
    if (!jobId) return;
    window.open(`/app/jobs/edit/${jobId}?openGrn=1`, "_blank", "noopener,noreferrer");
  };

  const isFreeIssueJob = Boolean(
    (assignment.job as any)?.item?.free_issue || (assignment.job as any)?.sourceType === "free_issue"
  );

  const isToolBlocked = Boolean(
    assignment.active_tool_breakage_block?.isBlocked ||
    assignment.active_tool_breakage_block?.reason === "material_shortage" ||
    (assignment.active_tool_breakage_alert && !assignment.active_tool_breakage_alert.continuedRunning)
  );

  /** Machine Down + Halt blocks ops. Warning / Quality show on machine but don't halt. */
  const machineActiveIssue = (assignment as any).machine_active_breakdown || null;
  const isMachineHalted =
    Boolean(machineActiveIssue?.operationHalted) ||
    hasHaltingMachineIssue(
      assignment.active_machine_issues,
      assignment.active_machine_issue || null
    );
  const isOpHalted = isToolBlocked || isMachineHalted;

  const setupStillInProgress = !assignment.actual_operation_start_time && !setupCompleted;
  const namedSetupOperator =
    (assignment as any).active_operator_name ||
    (assignment as any).setup_responsible_user_name ||
    (assignment as any).responsible_user_name ||
    null;
  const setupAssigneeName = namedSetupOperator || "No assigned operator";
  // API allows any assigned operator (or any machinist if machine has none); lock when someone else is actively running setup/runtime.
  const setupLockedToAssignee = Boolean((assignment as any).is_setup_locked_to_other);
  const activeOperatorId = (assignment as any).active_operator_id
    ? Number((assignment as any).active_operator_id)
    : null;
  const setupLockedToActiveOperator = Boolean(
    setupStillInProgress &&
      activeOperatorId &&
      user?.id &&
      activeOperatorId !== Number(user.id)
  );
  const laborLockedToActiveOperator = Boolean(
    !setupStillInProgress &&
      (isRunning || status === "paused") &&
      activeOperatorId &&
      user?.id &&
      activeOperatorId !== Number(user.id)
  );
  const cannotControlSetup = setupLockedToAssignee || setupLockedToActiveOperator;
  const cannotControlLabor =
    laborLockedToActiveOperator || (setupLockedToAssignee && !setupStillInProgress);
  const showSetupLockedUi =
    cannotControlSetup && !setupCompleted && !isRunning && (canStart || isSetup) && !isAwaitingFirstOff;
  const showLaborLockedUi =
    laborLockedToActiveOperator && (isRunning || status === "paused");

  const isBrokenPending = Boolean(assignment.is_setup_broken && status === "pending");
  const staleBroken = Boolean(
    assignment.is_setup_broken &&
      status !== "pending" &&
      status !== "completed" &&
      status !== "cancelled"
  );

  /** Break: only the operator currently running setup or labor. */
  const canBreakOperation =
    (staleBroken ||
      (!assignment.is_setup_broken &&
        (status === "running" ||
          status === "paused" ||
          (status === "setup_ready" &&
            Boolean(
              assignment.actual_setup_start_time ||
                (assignment as any).actualSetupStartTime ||
                setupCompleted
            ))))) &&
    !isBrokenPending &&
    !timeApprovalLocked &&
    !isOpHalted &&
    status !== "completed" &&
    status !== "cancelled" &&
    !(inSetupPhase && cannotControlSetup && !staleBroken) &&
    !(cannotControlLabor && !inSetupPhase && !staleBroken);
  const breakShowsProducedQty = !inSetupPhase || Boolean(assignment.actual_operation_start_time);

  const handlePrimaryTransport = () => {
    if (timeApprovalLocked) {
      toast.error("Operation is locked while a time adjustment appeal awaits line manager approval.");
      return;
    }
    if (isMachineHalted) {
      toast.error(
        "Operation is halted due to Machine Down. Mark the open machine issue as resolved before starting or resuming."
      );
      return;
    }
    if (isToolBlocked) {
      const toolName =
        assignment.active_tool_breakage_block?.toolName ||
        assignment.active_tool_breakage_alert?.toolName ||
        "Tool";
      toast.error(
        `Operation is locked due to broken tool (${toolName}). A replacement tool must be provided and unlocked by Admin before resuming.`
      );
      return;
    }
    if (assignment.is_locked || assignment.locked_reason) {
      toast.error(
        assignment.locked_reason ||
        "Please finish the previous operation first before starting this operation."
      );
      return;
    }
    if (cannotControlSetup) {
      toast.error(
        setupLockedToActiveOperator
          ? `Only ${(assignment as any).active_operator_name || "the machinist running setup"} can control setup until it is marked complete.`
          : "Only an assigned operator on this machine can run setup."
      );
      return;
    }
    if (cannotControlLabor && activePhaseTab === "labor") {
      toast.error(
        laborLockedToActiveOperator
          ? `Only ${(assignment as any).active_operator_name || "the machinist running labor"} can pause or complete this runtime.`
          : "Only an assigned operator on this machine can run labor."
      );
      return;
    }
    if (!canOperate) return;

    if (activePhaseTab === "setup") {
      if (isBrokenPending && canStart) {
        const isDownstreamOp = Number(assignment.operation_sequence ?? 1) > 1;
        const hasMaterialShortage =
          !isDownstreamOp &&
          assignment.component_availability &&
          (!assignment.component_availability.allComponentsAvailable ||
            assignment.component_availability.components?.some(
              (c: any) => c.shortage > 0 || !c.isAvailable
            ));

        if (hasMaterialShortage) {
          if (isFreeIssueJob || isToolBlocked) {
            toast.error(
              "Operation is locked until Admin allocates replacement customer material for the destroyed component."
            );
            return;
          }
          setShowMaterialWarning(true);
          return;
        }
        void runAction(
          () => schedulingService.startNext(assignmentId),
          "Setup started",
          { scheduling_status: "setup_ready", is_setup_broken: false }
        );
        return;
      }
      if (isPaused && inSetupPhase && !setupCompleted) {
        void runAction(
          () => schedulingService.resumeTask(assignmentId),
          "Setup resumed",
          { scheduling_status: "setup_ready" }
        );
        return;
      }
      if (isSetup && !isPaused) {
        void runAction(
          () => schedulingService.pauseTask(assignmentId),
          "Setup paused",
          { scheduling_status: "paused" }
        );
        return;
      }
      if (canStart) {
        const isDownstreamOp = Number(assignment.operation_sequence ?? 1) > 1;
        const hasMaterialShortage =
          !isDownstreamOp &&
          assignment.component_availability &&
          (!assignment.component_availability.allComponentsAvailable ||
            assignment.component_availability.components?.some(
              (c: any) => c.shortage > 0 || !c.isAvailable
            ));

        if (hasMaterialShortage) {
          if (isFreeIssueJob || isToolBlocked) {
            toast.error(
              "Operation is locked until Admin allocates replacement customer material for the destroyed component."
            );
            return;
          }
          setShowMaterialWarning(true);
          return;
        }
        void runAction(
          () => schedulingService.startNext(assignmentId),
          setupCompleted ? "Labor started" : "Setup started",
          setupCompleted
            ? { scheduling_status: "running", is_setup_broken: false }
            : { scheduling_status: "setup_ready", is_setup_broken: false }
        );
      }
      return;
    }

    // Labor tab
    if (isBrokenPending && canStart) {
      void runAction(
        () => schedulingService.startNext(assignmentId),
        "Labor started",
        { scheduling_status: "running", is_setup_broken: false }
      );
      return;
    }
    if (
      isPaused &&
      (assignment.actual_operation_start_time || setupCompleted)
    ) {
      void runAction(
        () => schedulingService.resumeTask(assignmentId),
        "Labor resumed",
        { scheduling_status: "running" }
      );
      return;
    }
    if (isRunning && !isPaused) {
      void runAction(
        () => schedulingService.pauseTask(assignmentId),
        "Labor paused",
        { scheduling_status: "paused" }
      );
      return;
    }
    if (canStart) {
      void runAction(
        () => schedulingService.startNext(assignmentId),
        "Labor started",
        { scheduling_status: "running", is_setup_broken: false }
      );
      return;
    }
    if (setupCompleted || isSetup) {
      void runAction(
        () => schedulingService.finishSetup(assignmentId),
        "Labor started",
        { scheduling_status: "running" }
      );
      return;
    }
    void runAction(
      () => schedulingService.finishSetup(assignmentId),
      "Labor started",
      { scheduling_status: "running" }
    );
  };

  const primaryTransportDisabled = (() => {
    if (acting || status === "completed" || isOpHalted || timeApprovalLocked) return true;
    if (!canOperate && activePhaseTab === "setup" && (canStart || isSetup)) return true;
    if (!canOperate && activePhaseTab === "labor") return true;
    if (activePhaseTab === "setup") {
      if (cannotControlSetup) return true;
      // Pending after a switch still has the previous segment's setup-complete
      // flag. That must not disable Play — it is how labor on the remainder starts.
      if (setupCompleted && !isPaused && !canStart) return true;
      return !(canStart || (isSetup && !isPaused) || (isPaused && inSetupPhase));
    }
    if (cannotControlLabor) return true;
    if (!laborUnlocked) return true;
    if (zeroRunReadyToComplete) return false;
    return !(
      (setupCompleted && isSetup) ||
      (isRunning && !isPaused) ||
      (isPaused && !!assignment.actual_operation_start_time) ||
      (isPaused && setupCompleted) ||
      canStart ||
      (setupCompleted && !isRunning)
    );
  })();

  const showPauseIcon =
    !isAwaitingFirstOff &&
    !timeApprovalLocked &&
    ((activePhaseTab === "setup" && isSetup && !isPaused && !setupCompleted) ||
      (activePhaseTab === "labor" && isRunning && !isPaused));

  const handleCompleteJob = () => {
    if (isOpHalted) {
      toast.error(
        isMachineHalted
          ? "Complete Job is locked until the Machine Down issue is resolved and the machine is operational again."
          : "Complete Job is locked until Admin provides a replacement tool."
      );
      return;
    }
    if (!laborTimerActive) {
      toast.error("Start Run Time before completing the job. Completing Setup alone is not enough.");
      return;
    }
    if (cannotControlLabor) {
      toast.error(
        laborLockedToActiveOperator
          ? `Only ${(assignment as any).active_operator_name || "the machinist running labor"} can complete this runtime.`
          : "Only an assigned operator on this machine can complete labor."
      );
      return;
    }
    setConfirmPhase("labor");
    setConfirmAppealModalOpen(true);
  };

  const handleRequestCompleteSetup = () => {
    if (isOpHalted) {
      handlePrimaryTransport();
      return;
    }
    setConfirmPhase("setup");
    setConfirmAppealModalOpen(true);
  };

  const handleDirectConfirmTime = async () => {
    if (confirmPhase === "labor" && isOpHalted) {
      toast.error(
        isMachineHalted
          ? "Complete Job is locked until the Machine Down issue is resolved and the machine is operational again."
          : "Complete Job is locked until Admin provides a replacement tool."
      );
      setConfirmAppealModalOpen(false);
      return;
    }
    setConfirmAppealModalOpen(false);
    setActing(true);
    try {
      if (confirmPhase === "labor") {
        const now = new Date();
        const start = assignment.actual_operation_start_time
          ? new Date(assignment.actual_operation_start_time)
          : new Date(now.getTime() - runtimeElapsed * 1000);
        const prodQty = assignment.assigned_quantity || assignment.job?.ordered_qty || 1;
        await schedulingService.completeManual(assignmentId, {
          actual_start_time: start.toISOString(),
          actual_end_time: now.toISOString(),
          pause_count: 0,
          actual_runtime_seconds: runtimeElapsed,
          produced_qty: prodQty,
          is_partial_completion: false,
        });
        const mins = Math.floor(runtimeElapsed / 60);
        const secs = runtimeElapsed % 60;
        const label = mins > 0 ? (secs > 0 ? `${mins}m ${secs}s` : `${mins} min`) : `${secs}s`;
        toast.success(`Operation completed (${label} labor recorded)`);
      } else {
        await schedulingService.markSetupComplete(
          assignmentId,
          setupElapsed
        );
        const mins = Math.floor(setupElapsed / 60);
        const secs = setupElapsed % 60;
        const label = mins > 0 ? (secs > 0 ? `${mins}m ${secs}s` : `${mins} min`) : `${secs}s`;
        toast.success(`Setup complete (${label} recorded)`);
        setActivePhaseTab("labor");
      }
      await load();
      await pollTimer();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to confirm time");
    } finally {
      setActing(false);
    }
  };

  const handleSubmitTimeAppeal = async (data: {
    reason: string;
    workDate: string;
    workStartTime: string;
    workEndTime: string;
    clockSeconds: number;
    requestedSeconds: number;
  }) => {
    setConfirmAppealModalOpen(false);
    setActing(true);
    // Optimistic freeze so the 1s client clock cannot drift before reload finishes.
    setAssignment((prev: any) => {
      if (!prev) return prev;
      const pendingKey = confirmPhase === "labor" ? "labor_pending" : "setup_pending";
      const detailKey = confirmPhase === "labor" ? "pending_labor" : "pending_setup";
      return {
        ...prev,
        scheduling_status: "paused",
        time_approval: {
          ...(prev.time_approval || {}),
          [pendingKey]: true,
          [detailKey]: {
            ...((prev.time_approval || {})[detailKey] || {}),
            clockSeconds: data.clockSeconds,
            requestedSeconds: data.requestedSeconds,
          },
        },
      };
    });
    try {
      const phase = confirmPhase === "labor" ? "Labor" : "Setup";
      const res = await schedulingService.submitTimeAppeal(assignmentId, {
        phase,
        clockSeconds: data.clockSeconds,
        requestedSeconds: data.requestedSeconds,
        note: data.reason,
        workDate: data.workDate,
        workStartTime: data.workStartTime,
        workEndTime: data.workEndTime,
      });
      toast.success(
        res?.message ||
          (res?.autoApproved
            ? "Time adjustment applied."
            : "Time adjustment appeal submitted to line manager. Waiting for approval.")
      );
      await load();
      await pollTimer();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to submit time appeal");
      await load();
      await pollTimer();
    } finally {
      setActing(false);
    }
  };

  const sumCompletedSessionSeconds = (
    phase: "setup" | "labor"
  ): number => {
    const log = assignment?.time_sessions_log;
    if (!log?.length) return 0;
    return log
      .filter((s) => s.phase === phase && s.status === "completed")
      .reduce((acc, s) => acc + (Number(s.durationSeconds) || 0), 0);
  };

  const handleBreakSetup = async () => {
    setBreakScrappedQty("0");
    if (breakShowsProducedQty) {
      const secPerUnit = Math.max(1, Math.round(runtimePerUnitMin * 60));
      const fromTimer =
        runtimeElapsed > 0 ? Math.min(stillToMake, Math.floor(runtimeElapsed / secPerUnit)) : 0;
      const fromProgress = Math.max(0, Math.min(stillToMake, liveQtyDisplay - baselineProduced));
      setBreakProducedQty(String(Math.max(fromTimer, fromProgress)));
    } else {
      setBreakProducedQty("0");
    }
    setBreakSetupModalOpen(true);
  };

  const submitBreakSetup = async () => {
    const sessionQty = Number(breakProducedQty) || 0;
    const sQty = Number(breakScrappedQty) || 0;

    if (sessionQty < 0 || sQty < 0) {
      toast.error("Quantities must be positive.");
      return;
    }

    const assignedQty = Math.max(
      1,
      Number(assignment?.assigned_quantity ?? assignment?.job?.ordered_qty ?? runQty) || 1
    );
    const totalCumulativeProduced = Math.min(assignedQty, baselineProduced + sessionQty);
    if (totalCumulativeProduced >= assignedQty) {
      toast.error(
        "Produced quantity cannot be equal or greater than the quantity for this operation. Please mark as completed instead."
      );
      return;
    }

    try {
      await runAction(
        () => schedulingService.breakSetup(assignmentId, totalCumulativeProduced, sQty),
        "Setup broken"
      );
      setBreakSetupModalOpen(false);
      navigate("/machinist-portal/dashboard");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to break setup");
    }
  };

  const handleHandoff = async () => {
    if (!assignmentId || acting) return;
    setActing(true);
    try {
      const res = await machinistPortalService.handoffAssignment(assignmentId);
      toast.success(
        res.message ||
        (res.tagName ? `Passed to next person in ${res.tagName}` : "Operation transferred")
      );
      navigate("/machinist-portal/dashboard");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not pass this operation");
    } finally {
      setActing(false);
    }
  };

  const actualEndRaw =
    (assignment as any).completed_at ||
    (assignment as any).actual_end_time ||
    (assignment as any).completedAt ||
    (assignment as any).actualEndTime;

  const opTitle = `${formatProductionJobId({ id: assignment?.job?.id || assignment?.job_id, jobNumber: assignment?.job?.job_number, parentJobId: assignment?.parent_job_id })}${formatOperationCode(assignment?.operation_sequence, assignment?.job?.job_number) ? ` ${formatOperationCode(assignment?.operation_sequence, assignment?.job?.job_number)}` : ""}${
    assignment?.switched_part_label === "Remaining"
      ? " · Remaining"
      : assignment?.is_switched_part || assignment?.switched_part_label
        ? ` · ${assignment.switched_part_label || "Switched"}`
        : ""
  }`;
  const machineLabel =
    assignment.machine?.name || assignment.machine_name || assignment.machine_type || null;
  const showFirstOffPanel = !isFirstOffRequired || setupCompletedUi || foReworkAwaitingSetup;
  return (
    <MachinistLayout
      title={`Operation Details (${opTitle})`}
      subtitle="Monitor production activities, resource allocation and operational progress"
      machineLabel={machineLabel}
      counts={{ ready: 0, running: 0, pending: 0, complete: 0 }}
      actions={
        <div className="flex items-center gap-2">
          {["pending", "scheduled", "setup_pending"].includes(status) && assignment.can_handoff ? (
            <button
              type="button"
              disabled={acting}
              onClick={() => void handleHandoff()}
              className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-gray-800 text-xs font-bold hover:bg-gray-50 inline-flex items-center gap-1.5 shadow-2xs transition-all disabled:opacity-50"
              title={
                assignment.handoff_next_name
                  ? `Pass to ${assignment.handoff_next_name}`
                  : "Pass this operation to the next priority person in your Machine tag"
              }
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-[#A00000]" />
              <span>Pass</span>
              {assignment.handoff_next_name ? (
                <span className="text-gray-500 font-normal">({assignment.handoff_next_name})</span>
              ) : null}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#A00000] text-white text-xs font-bold hover:bg-[#800000] inline-flex items-center gap-1.5 shadow-sm transition-all"
          >
            <FileText className="w-4 h-4" /> Details
          </button>
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#A00000] text-white text-xs font-bold hover:bg-[#800000] inline-flex items-center gap-1.5 shadow-sm transition-all"
          >
            <MessageSquare className="w-4 h-4" /> Chat
          </button>
        </div>
      }
    >
      <div className="p-4 sm:p-6 space-y-6 max-w-[1700px] mx-auto">
        {/* Assignment Notice if rerouted or handed off */}
        {leaveRerouteNotice && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/95 p-4 flex items-start gap-3 text-amber-900 shadow-sm animate-in fade-in">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-950">
                Job Assignment Notice
              </h4>
              <p className="text-xs font-medium text-amber-900 mt-0.5 leading-relaxed">
                {leaveRerouteNotice}
              </p>
            </div>
          </div>
        )}

        {/* ACTIVE TOOL BREAKAGE BLOCK BANNER (HALTED) */}
        {assignment.active_tool_breakage_block && (
          <div className="rounded-2xl border-2 border-red-400 bg-red-50 p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-red-950 shadow-md animate-in fade-in">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-red-600 text-white shrink-0 animate-pulse">
                <AlertOctagon className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm sm:text-base font-black uppercase tracking-wider text-red-950">
                    Operation Halted: Tool Breakage (Zero Warehouse Stock)
                  </h4>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-200 text-red-900 border border-red-300">
                    Admin Procurement Required
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-medium text-red-900 mt-1 leading-relaxed">
                  Tool <strong>"{assignment.active_tool_breakage_block.toolName}"</strong> broke (Qty: {assignment.active_tool_breakage_block.brokenQuantity}). No replacement inventory is available in the warehouse. The operation is <strong>locked</strong> until an Admin assigns or procures a replacement tool.
                </p>
                {assignment.active_tool_breakage_block.reason && (
                  <p className="text-xs italic bg-white/70 p-2 rounded-lg mt-2 border border-red-200 text-red-800">
                    Notes: "{assignment.active_tool_breakage_block.reason}"
                  </p>
                )}
                <p className="text-[11px] text-red-700 mt-1">
                  Reported by <strong>{assignment.active_tool_breakage_block.reportedByName || "Machinist"}</strong> on {new Date(assignment.active_tool_breakage_block.reportedAt).toLocaleString()}
                </p>
              </div>
            </div>

            {(user?.role === "admin" || user?.role === "director") && (
              <div className="flex items-center gap-2 shrink-0 flex-wrap">

                <button
                  type="button"
                  onClick={openJobGrnForAdmin}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-700/20 transition-all flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" /> View GRN / Assign replacement
                </button>
              </div>
            )}
          </div>
        )}

        {/* ACTIVE TOOL BREAKAGE ALERT BANNER (RUNNING / NON-BLOCKING) */}
        {!assignment.active_tool_breakage_block && assignment.active_tool_breakage_alert && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50/95 p-4 flex items-start gap-3 text-amber-950 shadow-xs animate-in fade-in">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-950 flex items-center gap-2">
                  Tool Breakage Alert
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300">
                    {assignment.active_tool_breakage_alert.continuedRunning ? "Continued with Backup" : "Paused"}
                  </span>
                </h4>
                <p className="text-xs font-medium text-amber-900 mt-0.5">
                  Tool <strong>"{assignment.active_tool_breakage_alert.toolName}"</strong> broke on this operation (Qty: {assignment.active_tool_breakage_alert.brokenQuantity}).
                  {assignment.active_tool_breakage_alert.continuedRunning
                    ? " The machinist elected to continue running with a backup tool."
                    : " Operation was paused to replace the tool."}
                </p>
              </div>
              <span className="text-[11px] font-semibold text-amber-800 shrink-0">
                {new Date(assignment.active_tool_breakage_alert.reportedAt).toLocaleTimeString()}
              </span>
            </div>
          </div>
        )}

        {showSetupLockedUi ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/95 p-4 flex items-start gap-3 text-amber-950 shadow-sm">
            {namedSetupOperator ? (
              <EmployeeAvatar
                name={setupAssigneeName}
                avatarUrl={(assignment as any).setup_responsible_avatar_url}
                avatarPresetId={(assignment as any).setup_responsible_avatar_preset_id}
                size="md"
              />
            ) : null}
            <div>
              <h4 className="text-sm font-black text-amber-950">
                {setupLockedToActiveOperator
                  ? `Setup in progress — ${setupAssigneeName}`
                  : namedSetupOperator
                    ? "Setup not available"
                    : "No assigned operator"}
              </h4>
              <p className="text-xs font-medium text-amber-900 mt-0.5 leading-relaxed">
                {setupLockedToActiveOperator
                  ? `You can view drawings and job details, but only ${setupAssigneeName} can control setup until it is marked complete.`
                  : namedSetupOperator
                    ? "Only assigned operators on this machine can start and run setup."
                    : "This machine has no assigned operators. Any machinist can start setup."}
              </p>
            </div>
          </div>
        ) : null}

        {showLaborLockedUi ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/95 p-4 flex items-start gap-3 text-amber-950 shadow-sm">
            {namedSetupOperator ? (
              <EmployeeAvatar
                name={setupAssigneeName}
                avatarUrl={(assignment as any).setup_responsible_avatar_url}
                avatarPresetId={(assignment as any).setup_responsible_avatar_preset_id}
                size="md"
              />
            ) : null}
            <div>
              <h4 className="text-sm font-black text-amber-950">
                Runtime in progress — {setupAssigneeName}
              </h4>
              <p className="text-xs font-medium text-amber-900 mt-0.5 leading-relaxed">
                Only {setupAssigneeName} can pause or complete this runtime.
              </p>
            </div>
          </div>
        ) : null}

        {setupRoutingExceeded && !isToolBlocked ? (
          <RoutingTimeExceededBanner
            phase="setup"
            exceededSeconds={setupElapsedCombined - setupPlanSec}
            plannedSeconds={setupPlanSec}
            machineLabel={machineDisplayLabel}
          />
        ) : laborRoutingExceeded ? (
          <RoutingTimeExceededBanner
            phase="labor"
            exceededSeconds={runtimeElapsed - runtimePlanSec}
            plannedSeconds={runtimePlanSec}
            machineLabel={machineDisplayLabel}
          />
        ) : null}

        {isSubcontracted ? (
          <div className="bg-gradient-to-r from-purple-50 via-white to-indigo-50 rounded-2xl border-2 border-purple-300 p-6 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center shrink-0 shadow-inner border border-purple-200">
                <Truck className="w-8 h-8" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3.5 py-1 rounded-full bg-purple-100 text-purple-800 font-black text-xs uppercase tracking-wider border border-purple-200">
                    {isPartiallySubcontracted ? "Job Partially Subcontracted" : "Job Fully Subcontracted"}
                  </span>
                  {(assignment as any).is_switched_part || (assignment as any).switched_part_label ? (
                    <span className="align-middle text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      {(assignment as any).switched_part_label === "Remaining"
                        ? "Remaining qty"
                        : (assignment as any).switched_part_label
                          ? `Switched · ${(assignment as any).switched_part_label}`
                          : "Switched batch"}
                    </span>
                  ) : null}
                </div>
                <h3 className="text-xl font-black text-gray-900 mt-1.5">
                  {assignment.operation_name || "Production Operation"}
                </h3>
                <p className="text-xs sm:text-sm text-gray-600 font-medium mt-1">
                  {isPartiallySubcontracted ? (
                    <>
                      This job has been partially subcontracted to an external vendor. In-house operations are stopped.
                      {Number((assignment as any)?.job_in_house_produced || 0) > 0
                        ? ` (${(assignment as any)?.job_in_house_produced} of ${(assignment as any)?.job_total_ordered || 0} units produced in-house before subcontracting).`
                        : Number(liveQtyDisplay) > 0
                          ? ` (${liveQtyDisplay} of ${totalQty} units produced on this op before subcontracting).`
                          : ` (0 of ${totalQty} units produced on this op).`}
                    </>
                  ) : (
                    <>
                      This job has been fully subcontracted to an external vendor. In-house operations are stopped.
                      {Number(liveQtyDisplay) > 0
                        ? ` (${liveQtyDisplay} of ${totalQty} units produced in-house before subcontracting).`
                        : ` (0 of ${totalQty} units produced in-house).`}
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setDetailsOpen(true)}
                className="px-5 py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-sm flex items-center gap-2 shadow-sm transition-all"
              >
                <FileText className="w-4 h-4" /> View Full Audit Log
              </button>
              <button
                type="button"
                onClick={() => navigate("/machinist-portal/dashboard")}
                className="px-5 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-sm flex items-center gap-2 transition-all"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        ) : operationFullyComplete ? (
          <div className="bg-gradient-to-r from-emerald-50 via-white to-teal-50 rounded-2xl border-2 border-emerald-300 p-6 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 shadow-inner border border-emerald-200">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div>
                <span className="px-3.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-black text-xs uppercase tracking-wider border border-emerald-200">
                  Operation Complete
                </span>
                <h3 className="text-xl font-black text-gray-900 mt-1.5">
                  {assignment.operation_name || "Production Operation"}
                  {(assignment as any).is_switched_part || (assignment as any).switched_part_label ? (
                    <span className="ml-2 align-middle text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      {(assignment as any).switched_part_label === "Remaining"
                        ? "Remaining qty"
                        : (assignment as any).switched_part_label
                          ? `Switched · ${(assignment as any).switched_part_label}`
                          : "Switched batch"}
                    </span>
                  ) : null}
                </h3>
                <p className="text-xs sm:text-sm text-gray-600 font-medium">
                  All {totalQty} units produced · Setup: {formatTimer(setupElapsed)} · Runtime:{" "}
                  {formatTimer(runtimeElapsed)} · Total: {formatTimer(totalElapsed)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setDetailsOpen(true)}
                className="px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center gap-2 shadow-sm transition-all"
              >
                <FileText className="w-4 h-4" /> View Full Audit Log
              </button>
              {assignment.next_operation ? (
                <button
                  type="button"
                  onClick={() => {
                    const next = assignment.next_operation!;
                    // Only navigate by schedule assignment id. Falling back to job_id is unsafe:
                    // assignment ids and job ids share one number space, so a job id can open
                    // a completely different job's assignment (e.g. 256 Op2 → unrelated card).
                    const targetId = next.assignment_id;
                    if (targetId && !next.is_subcontracted) {
                      const nextId = String(targetId);
                      if (nextId === String(routeId) || nextId === String(assignment.id)) {
                        toast("This operation is already open.", { icon: "ℹ️" });
                        return;
                      }
                      navigate(`/machinist-portal/operations/${targetId}`);
                      return;
                    }
                    if (next.is_subcontracted) {
                      toast(
                        `Next operation${next.operation_sequence != null ? ` OP${next.operation_sequence}` : ""}${
                          next.operation_name ? ` (${next.operation_name})` : ""
                        } is subcontracted — continue from the job / purchase order.`,
                        { icon: "ℹ️" }
                      );
                      navigate("/machinist-portal/dashboard");
                      return;
                    }
                    toast(
                      `Next operation${next.operation_sequence != null ? ` OP${next.operation_sequence}` : ""} is not on your machine queue yet.`,
                      { icon: "ℹ️" }
                    );
                    navigate("/machinist-portal/dashboard");
                  }}
                  className="px-5 py-3 rounded-xl bg-[#A00000] hover:bg-[#8A0000] text-white font-bold text-sm flex items-center gap-2 shadow-sm transition-all"
                >
                  Next Operation
                  {assignment.next_operation.operation_sequence != null
                    ? ` (OP${assignment.next_operation.operation_sequence})`
                    : ""}
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate("/machinist-portal/dashboard")}
                  className="px-5 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-sm flex items-center gap-2 transition-all"
                >
                  Back to Dashboard
                </button>
              )}
            </div>
          </div>
        ) : null}

        {/* Live Running Pulse Banner — keep at top of operational view */}
        {isRunning && !isPaused && !laborTimePendingLm && !setupTimePendingLm && (
          <div className="rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-r from-emerald-50 via-teal-50/40 to-white p-4 flex items-center gap-3 shadow-xs">
            <span className="relative flex h-3.5 w-3.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-600" />
            </span>
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
              <Activity className="w-4 h-4 animate-pulse" />
              LIVE — Machine operation running · units building live ({liveProgressLabel})
            </div>
            <div className="ml-auto hidden sm:block flex-1 max-w-[220px] h-2.5 rounded-full bg-emerald-100 overflow-hidden">
              <div className="h-full w-2/5 rounded-full bg-emerald-600 animate-[mrpflow_1.4s_ease-in-out_infinite]" />
            </div>
          </div>
        )}

        {/* Timer / progress cards — always first below alerts; Complete banner sits above only when finished */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4 sm:gap-6">
          <TopMetricCard
            icon={Clock}
            color="#A00000"
            borderColor="#A00000"
            label={setupAttemptCount > 1 ? `Setup Time · attempt ${setupAttemptCount}` : "Setup Time"}
            value={formatTimer(setupElapsed)}
            priorLabel={priorSetupSec > 0 ? formatTimer(priorSetupSec) : undefined}
            priorCaption={priorSetupSec > 0 ? priorCaptionLabel : undefined}
            sub={
              isMachineHalted
                ? "Halted — resolve Machine Down before starting (clock stopped)"
                : isToolBlocked
                ? "Paused — tool broken (clock stopped)"
                : formatTimerPlanSub(setupElapsedCombined, setupPlanSec, {
                  completed: status === "completed",
                  plannedMinutes: assignment.setup_time_minutes ?? 0,
                  emptyLabel: "Total",
                })
            }
          />
          <TopMetricCard
            icon={Timer}
            color="#059669"
            borderColor="#059669"
            label="Run Time"
            value={formatTimer(runtimeElapsed)}
            priorLabel={priorRuntimeSec > 0 ? formatTimer(priorRuntimeSec) : undefined}
            priorCaption={priorRuntimeSec > 0 ? priorCaptionLabel : undefined}
            sub={
              zeroRunLabor && configuredRuntimePerUnit != null
                ? zeroRunReadyToComplete
                  ? `${configuredRuntimePerUnit} min/pc (${ZERO_RUN_LABOR_SUBLABEL}) · ready to complete`
                  : `${configuredRuntimePerUnit} min/pc (${ZERO_RUN_LABOR_SUBLABEL})`
                : zeroRunLabor
                  ? zeroRunReadyToComplete
                    ? `${ZERO_RUN_LABOR_SUBLABEL} · ready to complete`
                    : ZERO_RUN_LABOR_SUBLABEL
                  : formatRuntimePlanSub(
                      runtimeElapsedCombined,
                      effectiveRuntimePlanSec,
                      runtimePerUnitMin,
                      runtimePlanQtyLabel,
                      { completed: operationFullyComplete || zeroRunLabor }
                    )
            }
          />
          <TopMetricCard
            icon={Clock}
            color="#F59E0B"
            borderColor="#F59E0B"
            label="Total Time"
            value={formatTimer(totalElapsed)}
            sub={
              foPlanLabel
                ? `${foPlanLabel} · Setup (${Math.round(setupElapsedCombined / 60)}m) + Run (${Math.round(runtimeElapsedCombined / 60)}m)`
                : isFirstOffRequired && !isFirstOffApproved && setupCompletedUi
                  ? `Setup (${Math.round(setupElapsedCombined / 60)}m) + Run (${Math.round(runtimeElapsedCombined / 60)}m) · awaiting First-Off sign-off`
                  : priorSetupSec + priorRuntimeSec > 0
                    ? `Setup + Run (incl. prior ${formatTimer(priorSetupSec + priorRuntimeSec)})`
                    : "Setup + Run Duration"
            }
          />
          <TopMetricCard
            icon={Gauge}
            color="#2563EB"
            borderColor="#2563EB"
            label="Progress"
            value={`${liveQtyDisplay} / ${totalQty}`}
            sub={progressSub}
            footer={
              !operationFullyComplete &&
              !isSubcontracted &&
              assignment.next_operation &&
              (laborUnlocked || baselineProduced > 0) &&
              Number(totalQty) > 0 ? (
                liveQtyDisplay > 0 && liveQtyDisplay < Number(totalQty) ? (
                  <button
                    type="button"
                    onClick={() => setSwitchNextOpModalOpen(true)}
                    className="inline-flex w-full sm:w-auto items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white bg-[#A00000] shadow-sm hover:bg-[#8A0000] active:scale-[0.98]"
                  >
                    <ArrowRightLeft className="w-4 h-4 shrink-0" />
                    Switch to next operation
                  </button>
                ) : liveQtyDisplay >= Number(totalQty) ? (
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    All units produced — click Complete Job below
                  </span>
                ) : undefined
              ) : undefined
            }
          />
        </div>

        {/* FULL-WIDTH PLAY/STOP & CONTROL CONSOLE */}
        {!operationFullyComplete && !isSubcontracted ? (
          <div
            className={`bg-white rounded-3xl border-2 shadow-md p-6 sm:p-8 ${firstOffWaitingForSignOff
                ? "border-amber-300/90 bg-gradient-to-br from-amber-50/30 via-white to-white"
                : "border-gray-200/90"
              }`}
          >
            {(assignment as { recommended_terminal_assignment_id?: number | null })
              .recommended_terminal_assignment_id ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm bg-[#A00000]/5 border border-[#A00000]/20 rounded-2xl p-4 mb-6">
                <p className="font-semibold text-gray-800 leading-relaxed">
                  This machine should work{" "}
                  <strong className="text-[#A00000]">
                    {(assignment as { recommended_terminal_job_label?: string | null })
                      .recommended_terminal_job_label || "the next job in queue"}
                  </strong>{" "}
                  first. The job you are viewing is not the one to start setup on.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/machinist-portal/operations/${(assignment as { recommended_terminal_assignment_id?: number }).recommended_terminal_assignment_id}`
                    )
                  }
                  className="shrink-0 px-4 py-2 rounded-xl bg-[#A00000] text-white text-xs font-black uppercase tracking-wide hover:bg-[#800000] transition-colors"
                >
                  Open recommended job
                </button>
              </div>
            ) : null}

            {/* Locked warning if dependencies not satisfied */}
            {(assignment.is_locked || !canOperate) && assignment.locked_reason ? (
              <div className="flex items-start gap-3 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6">
                <Lock className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
                <span className="font-semibold leading-relaxed">{assignment.locked_reason}</span>
              </div>
            ) : null}

            {staleBroken && (
              <div className="flex items-start gap-3 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
                <span className="font-semibold leading-relaxed">
                  Break was started but did not finish cleanly. Click <strong>Break Job</strong> once to stop timers and
                  move this operation to pending so other jobs can run above it.
                </span>
              </div>
            )}

            {isBrokenPending && (
              <div className="flex items-start gap-3 text-sm text-rose-900 bg-rose-50 border border-rose-200 rounded-2xl p-4 mb-6">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
                <span className="font-semibold leading-relaxed">
                  This job is <strong>broken</strong> ({liveQty} of {totalQty} units produced so far).
                  {canOperate ? (
                    <> Setup and run timers start at zero for the next segment; prior time appears in the cards above. Click the <strong>Start</strong> button to begin work.</>
                  ) : (
                    <> Waiting in the machine queue. When it reaches the front of the queue, click Start to resume.</>
                  )}
                </span>
              </div>
            )}

            {(setupTimePendingLm || laborTimePendingLm) && (
              <div className="flex items-start gap-3 text-sm text-slate-700 bg-slate-100 border border-slate-200 rounded-2xl p-4 mb-6">
                <Clock className="w-5 h-5 shrink-0 mt-0.5 text-slate-500" />
                <span className="font-semibold leading-relaxed">
                  {setupTimePendingLm && laborTimePendingLm
                    ? "Waiting for line manager approval for setup and labor time."
                    : setupTimePendingLm
                      ? "Waiting for line manager approval for setup time."
                      : "Waiting for line manager approval for labor time. The job will finish once approved."}
                </span>
              </div>
            )}

            {foReworkAwaitingSetup ? (
              <div className="flex items-start gap-3 text-sm text-rose-950 bg-rose-50 border-2 border-rose-200 rounded-2xl p-4 mb-6">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
                <div className="space-y-1.5 min-w-0">
                  <p className="font-black text-base text-rose-900">
                    {foReworkBannerTitle(setupAttemptCount)}
                  </p>
                  {assignment.first_off_rejected_by_name ? (
                    <p className="font-semibold text-rose-800">
                      Rejected by {assignment.first_off_rejected_by_name}
                      {assignment.first_off_rejected_at
                        ? ` · ${new Date(assignment.first_off_rejected_at).toLocaleString()}`
                        : ""}
                    </p>
                  ) : null}
                  {assignment.first_off_notes ? (
                    <p className="text-rose-900 bg-white/80 border border-rose-200 rounded-lg px-3 py-2 font-semibold">
                      {assignment.first_off_notes}
                    </p>
                  ) : null}
                  <p className="text-rose-800 font-semibold pt-0.5">
                    Run setup again from the Setup phase, then request First-Off inspection when complete.
                  </p>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
              {/* Transport Circle Button & Status (Cols 1-5) */}
              <div className="lg:col-span-5 flex items-center gap-6 justify-center lg:justify-start">
                {showPauseIcon ? (
                  <div className="relative shrink-0">
                    <span className="absolute inset-0 rounded-full bg-[#F59E0B] opacity-40 animate-ping" />
                    <button
                      type="button"
                      disabled={primaryTransportDisabled}
                      onClick={handlePrimaryTransport}
                      className="relative h-28 w-28 sm:h-32 sm:w-32 rounded-full bg-gradient-to-br from-[#F59E0B] to-[#D97706] text-white flex items-center justify-center shadow-xl shadow-amber-500/30 hover:scale-105 active:scale-95 transition-all disabled:opacity-40"
                      title="Pause Operation"
                    >
                      <Pause className="w-12 h-12 sm:w-14 sm:h-14" />
                    </button>
                  </div>
                ) : firstOffWaitingForSignOff ? (
                  <div
                    className="h-28 w-28 sm:h-32 sm:w-32 rounded-full flex items-center justify-center shrink-0 bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-200/90 shadow-xl shadow-amber-500/20"
                    title="Waiting for First-Off inspection sign-off"
                  >
                    <img
                      src={firstOffIcon}
                      alt=""
                      className="w-[78%] h-[78%] first-off-icon-spin select-none"
                      draggable={false}
                    />
                  </div>
                ) : setupTimePendingLm || laborTimePendingLm ? (
                  <div
                    className="h-28 w-28 sm:h-32 sm:w-32 rounded-full flex items-center justify-center shrink-0 bg-gradient-to-br from-sky-50 to-blue-100 border-2 border-sky-200 text-sky-800 shadow-inner"
                    title="Waiting for line manager time approval"
                  >
                    <Lock className="w-12 h-12 sm:w-14 sm:h-14" />
                  </div>
                ) : showSetupLockedUi ? (
                  <div
                    className="h-28 w-28 sm:h-32 sm:w-32 rounded-full flex items-center justify-center shrink-0 bg-gradient-to-br from-slate-100 to-slate-200 border-2 border-slate-300 text-slate-600 shadow-inner"
                    title={
                      setupLockedToActiveOperator
                        ? `${setupAssigneeName} is running setup`
                        : "Only assigned operators can run setup"
                    }
                  >
                    <Lock className="w-12 h-12 sm:w-14 sm:h-14" />
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={primaryTransportDisabled}
                    onClick={handlePrimaryTransport}
                    className={`h-28 w-28 sm:h-32 sm:w-32 rounded-full text-white flex items-center justify-center shadow-xl transition-all shrink-0 ${isOpHalted
                      ? "bg-gradient-to-br from-red-600 to-rose-700 opacity-60 cursor-not-allowed shadow-red-500/20"
                      : "bg-gradient-to-br from-[#059669] to-[#047857] shadow-emerald-600/30 hover:scale-105 active:scale-95 disabled:opacity-40"
                      }`}
                    title={
                      isMachineHalted
                        ? "Operation halted — resolve Machine Down issue first"
                        : isToolBlocked
                        ? "Operation locked due to broken tool"
                        : isPaused
                          ? "Resume Operation"
                          : isAwaitingFirstOff
                            ? "First-Off inspection must be approved before starting Labor runtime"
                            : "Start Operation"
                    }
                  >
                    {isOpHalted ? (
                      <Lock className="w-12 h-12 sm:w-14 sm:h-14" />
                    ) : (
                      <Play className="w-12 h-12 sm:w-14 sm:h-14 ml-1.5" />
                    )}
                  </button>
                )}
                <div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`text-2xl sm:text-3xl font-black tracking-wide ${isOpHalted
                        ? "text-red-600"
                        : showSetupLockedUi
                          ? "text-slate-600"
                          : isRunning
                            ? "text-emerald-600"
                            : isPaused
                              ? "text-amber-600"
                              : legacyFoRejectedSetupReady
                                ? "text-rose-600"
                                : isAwaitingFirstOff
                                  ? "text-amber-600"
                                  : foReworkAwaitingSetup
                                    ? "text-rose-700"
                                    : "text-gray-900"
                        }`}
                    >
                      {isMachineHalted
                        ? "MACHINE HALTED"
                        : isToolBlocked
                        ? "TOOL BROKEN (PAUSED)"
                        : setupTimePendingLm
                          ? "AWAITING TIME APPROVAL"
                          : laborTimePendingLm
                            ? "AWAITING TIME APPROVAL"
                            : showSetupLockedUi
                          ? "LOCKED"
                          : queueBlocked
                            ? "QUEUE LOCKED"
                          : showPauseIcon
                            ? "RUNNING"
                            : isPaused
                              ? "PAUSED"
                              : foReworkAwaitingSetup
                                ? "REDO SETUP"
                                : legacyFoRejectedSetupReady
                                  ? "FIRST-OFF REJECTED"
                                  : isAwaitingFirstOff
                                    ? "AWAITING FIRST-OFF"
                                    : canOperate
                                  ? "READY"
                                  : "NOT READY"}
                    </span>
                    {canBreakOperation && (
                      <button
                        type="button"
                        onClick={handleBreakSetup}
                        className="ml-3 px-3 py-1.5 rounded-lg bg-red-100 text-red-800 border border-red-300 hover:bg-red-200 text-xs font-bold transition-colors shrink-0"
                      >
                        Break Job
                      </button>
                    )}
                    <span
                      className={`px-3 py-1 rounded-xl text-xs font-black uppercase border ${isOpHalted
                        ? "bg-red-100 text-red-800 border-red-300"
                        : showSetupLockedUi
                          ? "bg-slate-200 text-slate-700 border-slate-300"
                          : foReworkAwaitingSetup || legacyFoRejectedSetupReady
                            ? "bg-rose-100 text-rose-800 border-rose-300"
                            : isAwaitingFirstOff
                              ? "bg-amber-100 text-amber-800 border-amber-300"
                              : "bg-gray-100 text-gray-800 border-gray-200"
                        }`}
                    >
                      {isMachineHalted
                        ? "Resolve Machine Issue"
                        : isToolBlocked
                        ? "Tool Replacement Required"
                        : showSetupLockedUi
                          ? "Setup assigned"
                          : foReworkAwaitingSetup
                            ? "Setup rework"
                            : isAwaitingFirstOff
                              ? "Quality Sign-Off"
                              : activePhaseTab}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-gray-500 mt-1">
                    {isMachineHalted
                      ? "Operation is halted due to Machine Down. Mark the open machine issue as resolved before starting or resuming setup."
                      : isToolBlocked
                      ? `Operation is locked due to broken tool (${assignment.active_tool_breakage_block?.toolName || assignment.active_tool_breakage_alert?.toolName || "Tool"}). Cannot resume until Admin provides a replacement tool.`
                      : showSetupLockedUi
                        ? setupLockedToActiveOperator
                          ? `${setupAssigneeName} is running setup on this operation.`
                          : "Only assigned operators on this machine can start setup."
                        : queueBlocked
                          ? (() => {
                              const detail = queueBlockingDetail || machineSetupActivity;
                              if (detail?.machine_busy) {
                                const who = detail.active_operator_name || "Another operator";
                                if (detail.run_timer_running) {
                                  return `${who} is running production on ${detail.job_label}. No setup timer is active on this job until that finishes or you open the job that is running.`;
                                }
                                if (detail.setup_timer_running) {
                                  return `${who} is running setup on ${detail.job_label}.`;
                                }
                                return `${detail.job_label} is holding this machine.`;
                              }
                              if (detail) {
                                return `No setup or run timer is active on this machine. ${detail.job_label} is first in line (${detail.scheduling_status.replace(/_/g, " ")}). Open that job to start setup — you are not blocked by another operator.`;
                              }
                              return (
                                String(assignment.queue_locked_reason || assignment.locked_reason || "")
                                  .replace(/^\s*Queue\s*#\d+\.\s*/i, "")
                                  .trim() ||
                                "This job is not first on the machine queue. Finish or move the job ahead of it on scheduling."
                              );
                            })()
                        : !canOperate && (canStart || isSetup)
                          ? String(
                              assignment.locked_reason ||
                                "You cannot start this operation yet (routing lock or machine queue)."
                            )
                        : showPauseIcon
                          ? "Tap circle to pause timer"
                          : isPaused
                            ? "Tap circle to resume"
                            : foReworkAwaitingSetup
                              ? "First-Off was rejected. Complete setup again, then wait for inspection."
                              : legacyFoRejectedSetupReady
                                ? "First-off was rejected. Please review notes and request re-inspection."
                                : isAwaitingFirstOff
                                  ? "Setup is complete. Waiting for Admin or Director sign-off."
                                  : isBrokenPending
                                ? activePhaseTab === "labor"
                                  ? "Tap circle to start labor"
                                  : "Tap circle to start setup"
                                : setupCompleted && canStart
                                  ? "Setup is already done. Tap circle to start labor on the remaining units."
                                  : activePhaseTab === "labor"
                                    ? "Tap circle to start labor timer"
                                    : "Tap circle to start setup timer"}
                  </p>
                  <p className="text-sm sm:text-base font-bold text-gray-700 mt-2">
                    Units Logged: <strong className="text-gray-950 font-black text-lg sm:text-xl">{liveProgressLabel}</strong>
                  </p>
                </div>
              </div>

              {/* Phase Tabs & Main Action Button (Cols 6-12) */}
              <div className="lg:col-span-7 space-y-3.5">
                <div
                  className={`grid grid-cols-2 gap-2.5 p-2 rounded-2xl border ${firstOffControlsSoft
                      ? "bg-gray-50 border-gray-200/90"
                      : "bg-gray-100 border-gray-200"
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => !firstOffControlsSoft && setActivePhaseTab("setup")}
                    disabled={firstOffControlsSoft}
                    className={`text-center py-3.5 px-4 rounded-xl text-sm sm:text-base transition-all ${firstOffControlsSoft
                        ? "bg-gray-100 text-gray-400 font-bold cursor-not-allowed border border-gray-200/80"
                        : activePhaseTab === "setup"
                          ? "bg-[#A00000] text-white shadow-md font-black"
                          : "text-gray-600 hover:text-gray-900 font-bold"
                      }`}
                  >
                    Setup Phase
                  </button>
                  <button
                    type="button"
                    disabled={!laborUnlocked && !(firstOffControlsSoft && canPerformFirstOff)}
                    onClick={() => {
                      if (laborUnlocked) setActivePhaseTab("labor");
                      else if (firstOffControlsSoft && canPerformFirstOff) setActivePhaseTab("labor");
                    }}
                    className={`text-center py-3.5 px-4 rounded-xl text-sm sm:text-base transition-all inline-flex items-center justify-center gap-2 ${firstOffControlsSoft && !canPerformFirstOff
                        ? "text-gray-400 cursor-not-allowed opacity-70 font-bold bg-gray-100 border border-gray-200/80"
                        : firstOffControlsSoft && canPerformFirstOff
                          ? activePhaseTab === "labor"
                            ? "bg-amber-100 text-amber-900 border border-amber-300 font-black shadow-xs"
                            : "text-gray-500 hover:text-gray-700 font-bold bg-white/80 border border-gray-200"
                          : !laborUnlocked
                            ? "text-gray-400 cursor-not-allowed opacity-60 font-bold"
                            : activePhaseTab === "labor"
                              ? "bg-[#A00000] text-white shadow-md font-black"
                              : "text-gray-600 hover:text-gray-900 font-bold"
                      }`}
                    title={
                      laborUnlocked
                        ? "Labor Phase"
                        : firstOffControlsSoft && canPerformFirstOff
                          ? "Open to sign off First-Off inspection"
                          : "Complete setup and first-off inspection first"
                    }
                  >
                    {!laborUnlocked && !(firstOffControlsSoft && canPerformFirstOff) && <Lock className="w-4 h-4" />}
                    Labor Phase
                  </button>
                </div>

                {activePhaseTab === "setup" && (
                  setupTimePendingLm ? (
                    <div className="w-full py-4 px-4 rounded-2xl bg-sky-50 border-2 border-sky-200 text-sky-900 text-sm font-bold flex items-center justify-center gap-2 text-center">
                      <Lock className="w-5 h-5 text-sky-600 shrink-0" />
                      Waiting for line manager approval
                    </div>
                  ) : setupCompletedUi ? (
                    <button
                      type="button"
                      disabled
                      className={`w-full py-4 sm:py-4.5 rounded-2xl text-base sm:text-lg cursor-default flex items-center justify-center gap-2 ${firstOffControlsSoft
                          ? "bg-gray-100 border-2 border-gray-200 text-gray-500 font-bold shadow-none"
                          : "bg-emerald-600 text-white font-black opacity-90 shadow-xs"
                        }`}
                    >
                      <CheckCircle2 className={`w-5 h-5 ${firstOffControlsSoft ? "text-gray-400" : ""}`} /> Setup
                      Complete
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        acting ||
                        !canOperate ||
                        !(isSetup || setupTimerActive) ||
                        isOpHalted
                      }
                      onClick={() => void handleRequestCompleteSetup()}
                      title={
                        isMachineHalted
                          ? "Complete Setup is locked until the Machine Down issue is resolved"
                          : isToolBlocked
                          ? "Complete Setup is locked until Admin provides a replacement tool"
                          : undefined
                      }
                      className="w-full py-4 sm:py-4.5 rounded-2xl bg-[#A00000] hover:bg-[#850000] text-white text-base sm:text-lg font-black shadow-lg shadow-red-950/25 transition-all active:scale-[0.99] disabled:opacity-40"
                    >
                      Complete Setup
                    </button>
                  )
                )}

                {activePhaseTab === "labor" && (
                  laborTimePendingLm ? (
                    <div className="w-full py-4 px-4 rounded-2xl bg-sky-50 border-2 border-sky-200 text-sky-900 text-sm font-bold flex items-center justify-center gap-2 text-center">
                      <Lock className="w-5 h-5 text-sky-600 shrink-0" />
                      Waiting for line manager approval
                    </div>
                  ) : laborUnlocked ? (
                    <button
                      type="button"
                      disabled={
                        acting ||
                        !canOperate ||
                        cannotControlLabor ||
                        !laborTimerActive ||
                        isOpHalted ||
                        status === "completed"
                      }
                      onClick={handleCompleteJob}
                      title={
                        !laborTimerActive && laborUnlocked
                          ? "Start Run Time (even briefly) before completing the job"
                          : isMachineHalted
                          ? "Complete Job is locked until the Machine Down issue is resolved and the machine is operational again"
                          : isToolBlocked
                          ? "Complete Job is locked until Admin provides a replacement tool"
                          : undefined
                      }
                      className="w-full py-4 sm:py-4.5 rounded-2xl bg-[#A00000] hover:bg-[#850000] text-white text-base sm:text-lg font-black shadow-lg shadow-red-950/25 transition-all active:scale-[0.99] disabled:opacity-40"
                    >
                      Complete Job
                    </button>
                  ) : isAwaitingFirstOff ? (
                    canPerformFirstOff ? (
                      <div className="w-full flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFirstOffModal("reject");
                            setFirstOffNotes("");
                          }}
                          className="flex-1 py-4 rounded-2xl border-2 border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-sm font-black transition-all shadow-xs"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFirstOffModal("approve");
                            setFirstOffNotes("");
                          }}
                          className="flex-[2] py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-black shadow-lg shadow-emerald-700/20 transition-all flex items-center justify-center gap-2"
                        >
                          <Check className="w-5 h-5" /> Approve First-Off
                        </button>
                      </div>
                    ) : (
                      <div className="w-full py-4 px-4 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-900 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-2xs text-center">
                        <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0 animate-pulse" />
                        <span>
                          {firstOffBlockReason ||
                            "First-Off inspection pending — another team member on this machine must sign off."}
                        </span>
                      </div>
                    )
                  ) : null
                )}

                {canBreakOperation && (
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void handleBreakSetup()}
                    className="w-full py-3 rounded-2xl border-2 border-red-300 bg-red-50 hover:bg-red-100 text-red-900 text-sm font-black transition-all disabled:opacity-40"
                  >
                    Break Job — pause for queue (0 produced OK)
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {status === "completed" && !operationFullyComplete && !isSubcontracted ? (
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 mb-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-amber-900 text-sm">Operation paused in queue — work not finished</p>
              <p className="text-xs text-amber-800 mt-1">
                {liveQty} of {totalQty} units produced. Refresh the page or open from the dashboard to restore controls.
              </p>
            </div>
          </div>
        ) : null}

        {/* BOTTOM WORKSPACE: Drawings Viewer (Left) + Dedicated First-Off Section (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Attachment & Drawings Viewer */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            <MachinistItemPreview
              imageUrl={previewImage}
              attachments={assignment.main_job_attachments || []}
              primaryKey={assignment.primary_attachment_key}
              catalogItemId={assignment.catalog_item_id}
              catalogDisplay={previewCatalogDisplay}
            />
          </div>

          {/* RIGHT COLUMN: Dedicated First-Off Inspection Section */}
          <div className="lg:col-span-5 xl:col-span-4 sticky top-5 self-start space-y-6">
            {showFirstOffPanel ? (
              <div className="bg-white rounded-2xl border-2 border-gray-200/90 shadow-sm p-6 space-y-5">
                {/* Section Header */}
                <div className="flex items-center justify-between border-b border-gray-100 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`p-2 rounded-xl text-white shadow-xs ${isFirstOffApproved
                        ? "bg-emerald-600 shadow-emerald-600/20"
                        : isFirstOffRejectedLegacy || foReworkAwaitingSetup
                          ? "bg-rose-600 shadow-rose-600/20"
                          : isFirstOffRequired
                            ? "bg-amber-500 shadow-amber-500/20"
                            : "bg-gray-400"
                        }`}
                    >
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-gray-900">First-Off Inspection</h3>
                      <p className="text-xs font-semibold text-gray-500">Quality Sign-Off & Verification</p>
                    </div>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border ${isFirstOffApproved
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : foReworkAwaitingSetup
                        ? "bg-rose-50 text-rose-800 border-rose-200"
                        : isFirstOffRejectedLegacy
                          ? "bg-rose-50 text-rose-800 border-rose-200"
                          : isFirstOffRequired
                            ? "bg-amber-50 text-amber-800 border-amber-200 animate-pulse"
                            : "bg-gray-100 text-gray-600 border-gray-200"
                      }`}
                  >
                    {isFirstOffApproved
                      ? "Approved"
                      : foReworkAwaitingSetup
                        ? "Redo setup"
                        : isFirstOffRejectedLegacy
                          ? "Rejected"
                          : isFirstOffRequired
                            ? "Pending Sign-Off"
                            : "Not Required"}
                  </span>
                </div>

                {/* Inspection Details & Audit */}
                {isFirstOffRequired ? (
                  <div className="space-y-4">
                    {/* Status Message Box */}
                    <div
                      className={`rounded-xl p-4 border text-xs leading-relaxed font-medium ${isFirstOffApproved
                        ? "bg-emerald-50/80 border-emerald-200 text-emerald-950"
                        : foReworkAwaitingSetup || isFirstOffRejectedLegacy
                          ? "bg-rose-50/80 border-rose-200 text-rose-950"
                          : "bg-amber-50/80 border-amber-200 text-amber-950"
                        }`}
                    >
                      {isFirstOffApproved ? (
                        <div className="space-y-1.5">
                          <div className="font-bold text-emerald-900 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <EmployeeAvatar
                              name={assignment.first_off_approved_by_name || "Admin"}
                              size="xs"
                            />
                            <span>Approved by {assignment.first_off_approved_by_name || "Admin"}</span>
                          </div>
                          {assignment.first_off_approved_at && (
                            <p className="text-emerald-800 text-[11px]">
                              Date: {new Date(assignment.first_off_approved_at).toLocaleString()}
                            </p>
                          )}
                          {assignment.first_off_notes && (
                            <p className="text-emerald-900 font-semibold bg-white/70 p-2 rounded-lg border border-emerald-200 mt-1">
                              "{assignment.first_off_notes}"
                            </p>
                          )}
                          <p className="text-emerald-700 font-bold pt-1">✓ Labor runtime phase is fully unlocked.</p>
                        </div>
                      ) : foReworkAwaitingSetup ? (
                        <div className="space-y-1.5">
                          <div className="font-bold text-rose-900 flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 text-rose-600" />
                            {foReworkBannerTitle(setupAttemptCount)}
                          </div>
                          {assignment.first_off_rejected_by_name ? (
                            <p className="text-rose-800 text-[11px]">
                              Rejected by {assignment.first_off_rejected_by_name}
                              {assignment.first_off_rejected_at
                                ? ` · ${new Date(assignment.first_off_rejected_at).toLocaleString()}`
                                : ""}
                            </p>
                          ) : null}
                          {assignment.first_off_notes ? (
                            <p className="text-rose-900 font-semibold bg-white/70 p-2 rounded-lg border border-rose-200 mt-1">
                              Reason: "{assignment.first_off_notes}"
                            </p>
                          ) : null}
                          <p className="text-rose-700 font-bold pt-1">
                            Use Setup phase and Start Setup — no re-inspection request until setup is complete again.
                          </p>
                        </div>
                      ) : isFirstOffRejectedLegacy ? (
                        <div className="space-y-1.5">
                          <div className="font-bold text-rose-900 flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 text-rose-600" />
                            Rejected by {assignment.first_off_rejected_by_name || "Admin"}
                          </div>
                          {assignment.first_off_rejected_at && (
                            <p className="text-rose-800 text-[11px]">
                              Date: {new Date(assignment.first_off_rejected_at).toLocaleString()}
                            </p>
                          )}
                          {assignment.first_off_notes && (
                            <p className="text-rose-900 font-semibold bg-white/70 p-2 rounded-lg border border-rose-200 mt-1">
                              Reason: "{assignment.first_off_notes}"
                            </p>
                          )}
                          <p className="text-rose-700 font-bold pt-1">
                            Please adjust machine tool offsets and click "Request Re-Inspection" below.
                          </p>
                        </div>
                      ) : setupCompletedUi ? (
                        <div className="space-y-1.5">
                          <div className="font-bold text-amber-900 flex items-center gap-1.5">
                            <img src={firstOffIcon} alt="" className="w-5 h-5 first-off-icon-spin shrink-0" draggable={false} />
                            Awaiting Admin Sign-Off
                          </div>
                          <p className="text-amber-800 text-xs">
                            Setup is completed. A <strong>different team member</strong> on this machine (who did not perform setup) must inspect the initial piece before labor can begin.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="font-bold text-amber-900 flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-amber-600" />
                            Awaiting Setup
                          </div>
                          <p className="text-amber-800 text-xs">
                            Machinist must complete setup before First-Off inspection can begin.
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons for Admins & Machinists */}
                    <div className="pt-1 flex flex-col gap-2.5">
                      {isFirstOffPending && canPerformFirstOff && (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setFirstOffModal("reject");
                                setFirstOffNotes("");
                              }}
                              className="py-2.5 rounded-xl border border-rose-300 bg-white text-rose-700 hover:bg-rose-50 text-xs font-bold transition-all shadow-xs"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={!setupCompleted || firstOffSubmitting}
                              title={!setupCompleted ? "Setup must be completed by machinist before First-Off inspection can be approved" : undefined}
                              onClick={() => {
                                setFirstOffModal("approve");
                                setFirstOffNotes("");
                              }}
                              className={`py-2.5 rounded-xl text-white text-xs font-bold shadow-md transition-all flex items-center justify-center gap-1 ${!setupCompleted
                                ? "bg-gray-400 opacity-60 cursor-not-allowed"
                                : "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-700/20"
                                }`}
                            >
                              <Check className="w-4 h-4" /> Approve
                            </button>
                          </div>
                        </>
                      )}

                      {isFirstOffRejectedLegacy && (
                        <button
                          type="button"
                          disabled={firstOffSubmitting}
                          onClick={handleRequestFirstOffInspection}
                          className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-md shadow-amber-600/20 transition-all flex items-center justify-center gap-1.5"
                        >
                          {firstOffSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                          Request Re-Inspection
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-gray-50 rounded-xl p-5 text-center text-xs text-gray-500 space-y-2 border border-gray-200">
                    <p className="font-semibold text-gray-700">No First-Off required for this operation.</p>
                    <p className="text-gray-400">The operator can proceed directly from Setup to Labor runtime.</p>
                  </div>
                )}
              </div>
            ) : null}

            {/* MACHINE ISSUE REPORTING & ALERT SECTION */}
            <div className="bg-white rounded-2xl border-2 border-gray-200/90 shadow-sm p-6 space-y-4">
              {(() => {
                const activeIssuesList: any[] = (() => {
                  const raw = (assignment as any).active_machine_issues;
                  if (Array.isArray(raw) && raw.length > 0) {
                    return raw.filter((i: any) => i && i.status === "open");
                  }
                  if (assignment.active_machine_issue && assignment.active_machine_issue.status === "open") {
                    return [assignment.active_machine_issue];
                  }
                  return [];
                })();
                const hasCritical = activeIssuesList.some((i: any) => i.severity === "critical");
                const hasQualityOnly =
                  !hasCritical && activeIssuesList.some((i: any) => i.severity === "quality");

                return (
                  <>
                    <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`p-2 rounded-xl text-white shadow-xs ${
                            activeIssuesList.length > 0
                              ? hasCritical
                                ? "bg-red-600 shadow-red-600/20 animate-pulse"
                                : hasQualityOnly
                                  ? "bg-blue-600 shadow-blue-600/20"
                                  : "bg-amber-600 shadow-amber-600/20"
                              : "bg-gray-800"
                          }`}
                        >
                          <Wrench className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-black text-gray-900">Machine Condition & Issues</h3>
                          <p className="text-xs font-semibold text-gray-500">Report machine faults, error codes & breakdown</p>
                        </div>
                      </div>

                      {activeIssuesList.length > 0 && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider border ${
                            hasCritical
                              ? "bg-red-100 text-red-800 border-red-300 animate-pulse"
                              : hasQualityOnly
                                ? "bg-blue-100 text-blue-800 border-blue-300"
                                : "bg-amber-100 text-amber-800 border-amber-300"
                          }`}
                        >
                          {hasCritical
                            ? "Critical / Down"
                            : hasQualityOnly
                              ? "Quality Alert"
                              : activeIssuesList.length > 1
                                ? `${activeIssuesList.length} Issues Active`
                                : "Warning Active"}
                        </span>
                      )}
                    </div>

                    {activeIssuesList.length > 0 ? (
                      <div className="space-y-3">
                        {activeIssuesList.map((iss: any, idx: number) => {
                          const isCrit = iss.severity === "critical";
                          const isQuality = iss.severity === "quality";
                          return (
                            <div
                              key={iss.id || idx}
                              className={`rounded-xl p-4 border text-xs leading-relaxed space-y-2.5 ${
                                isCrit
                                  ? "bg-red-50/90 border-red-200 text-red-950"
                                  : isQuality
                                    ? "bg-blue-50/90 border-blue-200 text-blue-950"
                                    : "bg-amber-50/90 border-amber-200 text-amber-950"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-black text-sm flex items-center gap-1.5">
                                  <AlertTriangle
                                    className={`w-4 h-4 shrink-0 ${
                                      isCrit
                                        ? "text-red-600"
                                        : isQuality
                                          ? "text-blue-600"
                                          : "text-amber-600"
                                    }`}
                                  />
                                  <span>{iss.title}</span>
                                </div>
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/80 border border-current">
                                  {isCrit
                                    ? iss.operationHalted
                                      ? "Machine Down · Halted"
                                      : "Machine Down"
                                    : isQuality
                                      ? "Quality Alert"
                                      : "Warning"}
                                </span>
                              </div>

                              {iss.description && (
                                <p className="text-xs font-medium bg-white/70 p-2.5 rounded-lg border border-black/5">
                                  "{iss.description}"
                                </p>
                              )}

                              <div className="pt-2 border-t border-black/10 flex flex-wrap items-center justify-between text-[11px] opacity-90">
                                <span>
                                  Reported by <strong>{iss.reportedByName || "Machinist"}</strong>
                                </span>
                                <span>{iss.reportedAt ? new Date(iss.reportedAt).toLocaleString() : "Recently"}</span>
                              </div>

                              <div className="pt-1 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedIssueToResolve(iss);
                                    setResolutionNotes("");
                                    setResolveModalOpen(true);
                                  }}
                                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Mark This Issue as Resolved
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        {!status.toLowerCase().includes("complet") && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setIssueModalOpen(true);
                              }}
                              className="w-full py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                            >
                              <Wrench className="w-3.5 h-3.5 text-gray-500" />
                              Report Another Machine Issue
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="bg-gray-50 rounded-xl p-3.5 border border-gray-200 text-xs text-gray-600 flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                            <Check className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="font-bold text-gray-800">No active machine issues reported</p>
                            <p className="text-[11px] text-gray-500">Machine is operating normally.</p>
                          </div>
                        </div>

                        {!status.toLowerCase().includes("complet") && (
                          <button
                            type="button"
                            onClick={() => {
                              setIssueModalOpen(true);
                            }}
                            className="w-full py-3 rounded-xl border-2 border-dashed border-red-300 hover:border-red-500 bg-red-50/50 hover:bg-red-50 text-red-700 text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-2xs"
                          >
                            <AlertTriangle className="w-4 h-4 text-red-600" />
                            Report Machine Problem / Error Code
                          </button>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* TOOLING CONDITION & BREAKAGE SECTION */}
            <div className="bg-white rounded-2xl border-2 border-gray-200/90 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-xl text-white shadow-xs ${assignment.active_tool_breakage_block
                      ? "bg-red-600 shadow-red-600/20 animate-pulse"
                      : assignment.active_tool_breakage_alert
                        ? "bg-amber-600 shadow-amber-600/20"
                        : "bg-gray-800"
                      }`}
                  >
                    <Hammer className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-gray-900">Tool Condition & Breakage</h3>
                    <p className="text-xs font-semibold text-gray-500">Monitor tool health & report breakage in real-time</p>
                  </div>
                </div>

                {assignment.active_tool_breakage_block ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-red-100 text-red-800 border border-red-300 animate-pulse">
                    Halted / Out of Stock
                  </span>
                ) : assignment.active_tool_breakage_alert ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                    {assignment.active_tool_breakage_alert.continuedRunning ? "Running (Backup)" : "Alert Logged"}
                  </span>
                ) : null}
              </div>

              {/* Tools List or Status */}
              <div className="space-y-3">
                {assignment.active_tool_breakage_block ? (
                  <div className="rounded-xl p-4 border bg-red-50/90 border-red-200 text-red-950 text-xs leading-relaxed">
                    <div className="flex items-start justify-between gap-2 font-black text-sm">
                      <span className="flex items-center gap-1.5 text-red-900">
                        <AlertOctagon className="w-4 h-4 text-red-600" />
                        Broken: {assignment.active_tool_breakage_block.toolName}
                      </span>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-red-200 text-red-900">
                        Zero Stock Lock
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-red-900 font-medium">
                      Operation is locked awaiting Admin tool replacement (Qty broken: {assignment.active_tool_breakage_block.brokenQuantity}).
                    </p>
                    {(user?.role === "admin" || user?.role === "director") && (
                      <button
                        type="button"
                        onClick={openJobGrnForAdmin}
                        className="mt-3 w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-700/20 transition-all flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-4 h-4" /> View GRN / Assign replacement
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {assignment.component_availability?.components && assignment.component_availability.components.length > 0 ? (
                      <div className="bg-gray-50 rounded-xl p-3.5 border border-gray-200 text-xs space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 block">
                          Assigned Job Tooling / Items ({assignment.component_availability.components.length})
                        </span>
                        <div className="space-y-1.5 max-h-32 overflow-y-auto">
                          {assignment.component_availability.components.map((comp) => (
                            <div
                              key={comp.componentItemId}
                              className="flex items-center justify-between text-xs py-1 border-b border-gray-100 last:border-0"
                            >
                              <span className="font-semibold text-gray-800 truncate pr-2">
                                {comp.componentItemName}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${comp.availableQuantity > 0
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                                  }`}
                              >
                                {comp.availableQuantity > 0 ? `Stock: ${comp.availableQuantity}` : "Allocated: 1"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-gray-50 rounded-xl p-3.5 border border-gray-200 text-xs text-gray-600 flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                          <Wrench className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-bold text-gray-800">Standard Machine Tooling</p>
                          <p className="text-[11px] text-gray-500">Machinist can report tool wear or breakage at any time.</p>
                        </div>
                      </div>
                    )}

                    {!status.toLowerCase().includes("complet") && (
                      <button
                        type="button"
                        onClick={handleInitiateToolBreakageReport}
                        className="w-full py-3 rounded-xl border-2 border-dashed border-red-400 hover:border-red-600 bg-red-50/50 hover:bg-red-100/60 text-red-700 text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-2xs"
                      >
                        <Hammer className="w-4 h-4 text-red-600" />
                        Report Tool Breakage / Wear
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SLIDE-OUT DETAILS DRAWER (Triggered by top "Details" button) */}
      {detailsOpen && (
        <div className="fixed inset-0 z-[80] flex justify-end animate-in fade-in duration-200">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => setDetailsOpen(false)}
          />
          <div className="relative w-full max-w-xl bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-250">
            {/* Header */}
            <div className="relative bg-gradient-to-r from-[#A00000] via-[#8B0018] to-[#1F192F] px-6 py-6 text-white shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white/70">
                    Full Operation Details & Audit
                  </span>
                  <h2 className="text-xl font-black mt-1">
                    {formatProductionJobId({
                      id: assignment.job?.id ?? assignment.job_id,
                      jobNumber: assignment.job?.job_number,
                      parentJobId: assignment.parent_job_id,
                    })}
                    {formatOperationCode(assignment.operation_sequence, assignment.job?.job_number) ? ` ${formatOperationCode(assignment.operation_sequence, assignment.job?.job_number)}` : ""}
                  </h2>
                  <p className="text-xs text-white/80 mt-0.5 font-medium">
                    {assignment.operation_name ||
                      formatOperationCode(assignment.operation_sequence, assignment.job?.job_number) ||
                      "Operation"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(false)}
                  className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25 transition-colors"
                  aria-label="Close drawer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold capitalize backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {status.replace(/_/g, " ")}
              </div>
            </div>

            {/* Scrollable details */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Job & Item Details */}
              <section className="bg-gray-50/80 border border-gray-200/80 rounded-2xl p-4 space-y-1 shadow-2xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#A00000]" /> Job & Part Specifications
                </h3>
                <DetailRow
                  label="Make Item"
                  value={assignment.item?.item_title || (assignment as any).item_name || "Standard Component"}
                  accent
                />
                <DetailRow
                  label="Description"
                  value={assignment.item?.item_subtitle || assignment.item?.item_title || "—"}
                />
                <DetailRow
                  label="Operation Code"
                  value={
                    formatOperationCode(assignment.operation_sequence, assignment.job?.job_number) ||
                    assignment.operation_name ||
                    "—"
                  }
                />
                <DetailRow label="Assigned Quantity" value={`${totalQty} units`} />
                {assignment.workflow_team_name && (
                  <DetailRow
                    label="Team"
                    value={`${assignment.workflow_team_name}${assignment.workflow_team_type ? ` (${assignment.workflow_team_type})` : ""
                      }`}
                    accent
                  />
                )}
                {assignment.sales_order?.sales_order_number && (
                  <DetailRow
                    label="Sales Order"
                    value={`${assignment.sales_order.sales_order_number}${assignment.sales_order.customer_name ? ` · ${assignment.sales_order.customer_name}` : ""
                      }`}
                  />
                )}
              </section>

              {/* Machine Resource */}
              <section className="bg-gray-50/80 border border-gray-200/80 rounded-2xl p-4 shadow-2xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#A00000]" /> Machine Resource
                </h3>
                <div className="flex items-center gap-3">
                  {assignment.machine_image_url ? (
                    <img
                      src={assignment.machine_image_url}
                      alt={assignment.machine_name || "Machine"}
                      className="h-12 w-12 rounded-xl object-cover border border-gray-200 shadow-2xs"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-xl bg-[#A00000]/10 flex items-center justify-center">
                      <Cpu className="w-6 h-6 text-[#A00000]" />
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-bold text-gray-900">{assignment.machine_name || "Machine Resource"}</p>
                    <p className="text-xs text-gray-500">{assignment.machine_type || "Shop Floor Tooling"}</p>
                  </div>
                </div>
              </section>

              {/* Session Log & Timing History */}
              <section className="bg-gray-50/80 border border-gray-200/80 rounded-2xl p-4 space-y-3 shadow-2xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5 text-[#A00000]" /> Timing & Session Audit Log
                </h3>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white p-3 rounded-xl border border-gray-200">
                    <span className="text-gray-400 text-[10px] uppercase font-bold block">Setup Elapsed</span>
                    <span className="text-sm font-bold text-gray-900 mt-0.5 block">{formatTimer(setupElapsed)}</span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-gray-200">
                    <span className="text-gray-400 text-[10px] uppercase font-bold block">Labor Elapsed</span>
                    <span className="text-sm font-bold text-gray-900 mt-0.5 block">{formatTimer(runtimeElapsed)}</span>
                  </div>
                </div>

                {/* Detailed time session list */}
                {assignment.time_sessions_log && assignment.time_sessions_log.length > 0 ? (
                  <div className="space-y-2 pt-1">
                    {assignment.time_sessions_log.map((sess: any, idx: number) => {
                      const isOpCompleted = status === "completed";
                      const isSessionActive = sess.status === "active" && !isOpCompleted;
                      const effectiveEnd = sess.endedAt || (isOpCompleted ? actualEndRaw : null);

                      const startStr = sess.startedAt
                        ? new Date(sess.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                        : "—";
                      const endStr = effectiveEnd
                        ? new Date(effectiveEnd).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                        : isSessionActive
                          ? "Active"
                          : "Paused";

                      return (
                        <div
                          key={sess.id || idx}
                          className="p-2.5 bg-white border border-gray-200 rounded-xl text-xs flex items-center justify-between"
                        >
                          <div>
                            <p className="font-bold text-gray-800 capitalize flex items-center gap-1.5">
                              <span
                                className={`w-2 h-2 rounded-full ${sess.phase === "setup" ? "bg-amber-500" : "bg-emerald-500"
                                  }`}
                              />
                              {sess.phase} Session #{idx + 1}
                              {sess.operatorName ? (
                                <span className="font-normal text-gray-500 text-[11px]">· {sess.operatorName}</span>
                              ) : null}
                            </p>
                            <p className="text-[11px] text-gray-400 mt-0.5">
                              {startStr} → {endStr}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${isSessionActive
                              ? "bg-emerald-100 text-emerald-800 animate-pulse"
                              : "bg-gray-100 text-gray-700"
                              }`}
                          >
                            {sess.durationSeconds ? `${Math.round(sess.durationSeconds / 60)} m` : "Active"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 text-center py-2">No past sessions logged yet.</p>
                )}
              </section>

              {/* Operator Attribution */}
              {assignment.operator_history && assignment.operator_history.length > 0 && (
                <section className="bg-gray-50/80 border border-gray-200/80 rounded-2xl p-4 shadow-2xs">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-[#A00000]" /> Operator Attribution
                  </h3>
                  <div className="space-y-2">
                    {assignment.operator_history.map((op: any, idx: number) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-xs p-2 bg-white rounded-xl border border-gray-200"
                      >
                        <span className="font-bold text-gray-900">{op.name}</span>
                        <span className="text-[11px] text-gray-500">
                          {op.startedAt ? new Date(op.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Active"}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Machine Issues History */}
              {(() => {
                const historyList: any[] = (assignment as any).machine_issue_history || [];
                if (!Array.isArray(historyList) || historyList.length === 0) return null;

                return (
                  <section className="bg-gray-50/80 border border-gray-200/80 rounded-2xl p-4 shadow-2xs space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#A00000]" /> Machine Issues History
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 bg-gray-200 text-gray-700 rounded">
                        {historyList.length}
                      </span>
                    </h3>
                    <div className="space-y-2">
                      {historyList.map((iss: any, idx: number) => (
                        <div key={iss.id || idx} className="p-2.5 bg-white border border-gray-200 rounded-xl text-xs space-y-1">
                          <div className="flex items-center justify-between font-bold text-gray-900">
                            <span>{iss.title}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] uppercase ${iss.status === "resolved" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                              {iss.status === "resolved" ? "Resolved" : iss.severity || "Open"}
                            </span>
                          </div>
                          {iss.description && <p className="text-[11px] text-gray-500 italic">"{iss.description}"</p>}
                          {iss.resolutionNotes && (
                            <p className="text-[10px] text-emerald-800 bg-emerald-50 p-1.5 rounded border border-emerald-100">
                              Resolved: {iss.resolutionNotes} ({iss.resolvedByName || "Admin"})
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })()}

              {/* Tool Breakage & Reassignment Audit Log */}
              {(() => {
                const toolHistory: any[] = (assignment as any).tool_breakage_history || [];
                if (!Array.isArray(toolHistory) || toolHistory.length === 0) return null;

                return (
                  <section className="bg-gray-50/80 border border-gray-200/80 rounded-2xl p-4 shadow-2xs space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Hammer className="w-3.5 h-3.5 text-[#A00000]" /> Tool Breakage History
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 bg-gray-200 text-gray-700 rounded">
                        {toolHistory.length}
                      </span>
                    </h3>
                    <div className="space-y-2">
                      {toolHistory.map((tb: any, idx: number) => {
                        const isResolved = Boolean(tb.resolvedAt) || tb.isBlocked === false;
                        return (
                          <div key={tb.id || idx} className="p-2.5 bg-white border border-gray-200 rounded-xl text-xs space-y-1">
                            <div className="flex items-center justify-between font-bold text-gray-900">
                              <span>{tb.toolName} (Qty: {tb.brokenQuantity || 1})</span>
                              <span className={`px-2 py-0.5 rounded text-[10px] uppercase ${isResolved ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                                {isResolved ? "Reassigned" : "Halted"}
                              </span>
                            </div>
                            {tb.reason && <p className="text-[11px] text-gray-500 italic">Reason: "{tb.reason}"</p>}
                            {tb.resolutionNotes && (
                              <p className="text-[10px] text-emerald-800 bg-emerald-50 p-1.5 rounded border border-emerald-100">
                                Replacement: {tb.resolutionNotes} ({tb.resolvedByName || "Admin"})
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}
            </div>

            {/* Bottom drawer close button */}
            <div className="p-4 border-t border-gray-200 bg-gray-50">
              <button
                type="button"
                onClick={() => setDetailsOpen(false)}
                className="w-full py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-bold text-xs transition-all"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Operation Chat Drawer */}
      {chatOpen && (
        <div className="fixed inset-0 z-[70] flex">
          <div className="flex-1 bg-black/30" onClick={() => setChatOpen(false)} />
          <div className="w-full max-w-md h-full shadow-2xl animate-in slide-in-from-right duration-200">
            <JobChatPanel
              jobId={assignment.parent_job_id ?? assignment.job_id ?? assignmentId}
              operationId={
                assignment.job_id != null &&
                assignment.parent_job_id != null &&
                Number(assignment.job_id) !== Number(assignment.parent_job_id)
                  ? assignment.job_id
                  : assignment.job_id && assignment.parent_job_id == null
                    ? assignment.job_id
                    : null
              }
              operationName={assignment.operation_name}
              title={`${assignment.operation_name || "Operation"} · Chat`}
              onClose={() => setChatOpen(false)}
            />
          </div>
        </div>
      )}


      {/* Figma-Matching Confirm Time & Appeal Modal */}
      <ConfirmTimeAndAppealModal
        open={confirmAppealModalOpen}
        jobOperationLabel={formatAssignmentJobReference({
          parent_job_id: assignment?.parent_job_id,
          job_id: assignment?.job_id,
          operation_sequence: assignment?.operation_sequence,
          job: assignment?.job,
        })}
        phase={confirmPhase}
        clockSeconds={confirmPhase === "labor" ? runtimeElapsed : setupElapsed}
        priorSetupSeconds={sumCompletedSessionSeconds("setup")}
        priorRuntimeSeconds={sumCompletedSessionSeconds("labor")}
        onClose={() => setConfirmAppealModalOpen(false)}
        onConfirmDirectTime={handleDirectConfirmTime}
        onSubmitAppeal={handleSubmitTimeAppeal}
      />

      {switchNextOpModalOpen && assignmentId && (
        <SwitchToNextOperationModal
          assignmentId={assignmentId}
          defaultQuantity={Math.max(1, Math.floor(liveQtyDisplay))}
          onClose={() => setSwitchNextOpModalOpen(false)}
          onSuccess={(result) => {
            setSwitchNextOpModalOpen(false);
            const nextLabel = result.next_operation_name ? ` (${result.next_operation_name})` : "";
            toast.success(
              `${result.moved_qty} unit(s) switched to the next operation${nextLabel}. ` +
                `${result.remaining_on_operation ?? "—"} unit(s) remain on this operation.`,
              { duration: 8000 }
            );
            void load();
            void pollTimer();
          }}
        />
      )}

      {/* Material Shortage Warning Modal */}
      {showMaterialWarning && (
        <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">Raw Material Shortage Warning</h3>
                <p className="text-xs text-gray-500 mt-0.5">Required stock items are short</p>
              </div>
            </div>

            <div className="px-6 py-4 space-y-3 max-h-[300px] overflow-y-auto">
              <p className="text-xs font-medium text-gray-600">
                The following components have shortages for this job:
              </p>
              <div className="space-y-2">
                {assignment.component_availability?.components
                  ?.filter((c: any) => c.shortage > 0 || !c.isAvailable)
                  .map((c: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs flex justify-between items-center"
                    >
                      <div>
                        <p className="font-bold text-gray-900">{c.componentItemName || "Component"}</p>
                        <p className="text-amber-800 text-[11px] mt-0.5">
                          Available: {c.availableQuantity ?? 0} / Required: {c.requiredQuantity ?? 0}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 bg-amber-200 text-amber-900 font-bold rounded-lg text-[11px]">
                        Shortage: {c.shortage || c.requiredQuantity - (c.availableQuantity || 0)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowMaterialWarning(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
              >
                {isFreeIssueJob || isToolBlocked ? "Close" : "Cancel"}
              </button>
              {!isFreeIssueJob && !isToolBlocked && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMaterialWarning(false);
                    void runAction(() => schedulingService.startNext(assignmentId), "Setup started");
                  }}
                  className="px-4 py-2 rounded-xl bg-[#A00000] text-white text-xs font-bold hover:bg-[#800000] shadow-sm transition-colors"
                >
                  Proceed with Setup Anyway
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* First-Off Approve / Reject Modal */}
      {firstOffModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 flex flex-col gap-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-xl text-white ${firstOffModal === "approve" ? "bg-emerald-600" : "bg-rose-600"
                    }`}
                >
                  {firstOffModal === "approve" ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">
                    {firstOffModal === "approve" ? "Approve First-Off Inspection" : "Reject First-Off Inspection"}
                  </h3>
                  <p className="text-xs text-gray-500">
                    Job #{assignment.job?.job_number || assignment.id} — {assignment.machine?.name || assignment.machine_name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setFirstOffModal(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                {firstOffModal === "approve" ? "Inspection Sign-Off Notes (Optional)" : "Reason for Rejection (Required)"}
              </label>
              <textarea
                rows={3}
                value={firstOffNotes}
                onChange={(e) => setFirstOffNotes(e.target.value)}
                placeholder={
                  firstOffModal === "approve"
                    ? "e.g. Dimensions verified within ±0.02mm tolerance. Surface finish clean."
                    : "e.g. Bore diameter undersized by 0.05mm. Please offset tool #3 and rerun test piece."
                }
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-medium"
              />
            </div>

            <div className="bg-gray-50 p-3 rounded-xl text-xs text-gray-600 space-y-1 border border-gray-200">
              <div>
                <strong>Inspector:</strong> {user?.fullName || "Admin"} ({user?.role})
              </div>
              <div>
                <strong>Action:</strong>{" "}
                {firstOffModal === "approve"
                  ? "Will unlock the labor phase so the machinist can begin runtime."
                  : "Will notify the machinist to make setup adjustments."}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                onClick={() => setFirstOffModal(null)}
                disabled={firstOffSubmitting}
                className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-100 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={firstOffModal === "approve" ? handleApproveFirstOff : handleRejectFirstOff}
                disabled={firstOffSubmitting}
                className={`px-5 py-2 rounded-xl text-white text-xs font-bold shadow-md transition-all flex items-center gap-1.5 ${firstOffModal === "approve"
                  ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-700/20"
                  : "bg-rose-600 hover:bg-rose-700 shadow-rose-700/20"
                  }`}
              >
                {firstOffSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {firstOffModal === "approve" ? "Sign-Off & Approve" : "Reject First-Off"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REPORT MACHINE ISSUE / PROBLEM MODAL */}
      {issueModalOpen && (
        <ReportMachineIssueModal
          assignmentId={assignmentId}
          assignment={assignment}
          isFreeIssue={Boolean(
            (assignment.job as any)?.item?.free_issue ||
              (assignment.job as any)?.sourceType === "free_issue"
          )}
          onClose={() => setIssueModalOpen(false)}
          onSuccess={() => { void load(); void pollTimer({ redirectOnError: false }); }}
        />
      )}

      <ResolveMachineIssueConfirmModal
        open={resolveModalOpen}
        submitting={resolveSubmitting}
        issueTitle={selectedIssueToResolve?.title || (assignment as any)?.machine_active_breakdown?.title}
        onNo={() => {
          setResolveModalOpen(false);
          setSelectedIssueToResolve(null);
          setResolutionNotes("");
        }}
        onYes={() => void handleResolveIssue()}
      />

      {/* MATERIAL SHORTAGE WARNING MODAL */}
      {showMaterialWarning && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-amber-200 flex flex-col gap-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
              <div className="p-2 rounded-xl bg-amber-500 text-white shadow-xs">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">Material Shortage Detected</h3>
                <p className="text-xs text-gray-500">Some components required for this job are not fully available.</p>
              </div>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(assignment?.component_availability?.components ?? []).filter((c: any) => !c.isAvailable || c.shortage > 0).map((c: any) => (
                <div key={c.componentItemId} className="flex items-center justify-between px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs">
                  <span className="font-semibold text-gray-800 truncate mr-2">{c.componentItemName}</span>
                  <span className="shrink-0 font-black text-red-700">
                    Short by {c.shortage} {c.shortage === 1 ? "unit" : "units"}
                  </span>
                </div>
              ))}
            </div>

            <div className="bg-amber-50 p-3 rounded-xl text-xs text-amber-800 border border-amber-200 leading-relaxed">
              {isFreeIssueJob || isToolBlocked
                ? "This operation is locked until an Admin allocates replacement customer material. Setup cannot start until then."
                : "Starting setup without the required materials may cause the job to stall mid-production. Confirm only if materials will be available before the machining phase begins."}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowMaterialWarning(false)}
                className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-100 transition-all"
              >
                {isFreeIssueJob || isToolBlocked ? "Close" : "Cancel — Wait for Materials"}
              </button>
              {!isFreeIssueJob && !isToolBlocked && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMaterialWarning(false);
                    void runAction(() => schedulingService.startNext(assignmentId), "Setup started");
                  }}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-md transition-all flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Proceed Anyway
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* REPORT TOOL BREAKAGE MODAL */}
      {toolBreakageModalOpen && (
        <ReportToolBreakageModal
          assignmentId={assignmentId}
          assignment={assignment}
          isFreeIssue={Boolean(
            (assignment.job as any)?.item?.free_issue ||
            (assignment.job as any)?.sourceType === "free_issue"
          )}
          onClose={() => setToolBreakageModalOpen(false)}
          onSuccess={() => load()}
        />
      )}


      {/* Break Setup Modal */}
      {isBreakSetupModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-gray-800 rounded-lg shadow-xl w-full max-w-md border border-gray-700 p-6 flex flex-col">
            <h2 className="text-lg font-bold text-gray-100 mb-2">Break Job</h2>
            <p className="text-gray-300 text-sm mb-4">
              {breakShowsProducedQty
                ? "Pause this operation and free the machine for queue reordering. Enter produced/scrapped qty (0 is OK if nothing finished yet)."
                : "Pause setup and return the job to pending so other work can run on this machine. No parts produced yet."}
            </p>

            {breakShowsProducedQty && (
              <div className="space-y-4 mb-6">
                <p className="text-xs text-gray-400">
                  {baselineProduced > 0 ? (
                    <>
                      Enter units completed during this work session (estimated from recorded runtime:{" "}
                      {formatTimer(runtimeElapsed)}
                      {runtimePerUnitMin > 0 ? ` at ~${runtimePerUnitMin} min/unit` : ""}).
                    </>
                  ) : (
                    <>
                      Produced quantity is estimated from recorded runtime (
                      {formatTimer(runtimeElapsed)}
                      {runtimePerUnitMin > 0 ? ` at ~${runtimePerUnitMin} min/unit` : ""}). Adjust if needed.
                    </>
                  )}
                </p>
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">
                    {baselineProduced > 0 ? "Produced This Session" : "Produced Quantity"}
                  </label>
                  <input
                    type="number"
                    className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-gray-100"
                    value={breakProducedQty}
                    onChange={(e) => setBreakProducedQty(e.target.value)}
                    placeholder="0"
                    min="0"
                    autoFocus
                  />
                </div>

                {baselineProduced > 0 && (
                  <div className="bg-gray-900/60 border border-gray-700/80 rounded-lg p-3 text-xs space-y-1.5">
                    <div className="flex justify-between text-gray-400">
                      <span>Previously completed on this card:</span>
                      <span className="font-medium text-gray-200">{baselineProduced}</span>
                    </div>
                    <div className="flex justify-between text-gray-400">
                      <span>Produced this session:</span>
                      <span className="font-medium text-blue-400">+{Math.max(0, Number(breakProducedQty) || 0)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-gray-700 text-gray-200 font-bold text-sm">
                      <span>Total completed after break:</span>
                      <span
                        className={
                          baselineProduced + (Number(breakProducedQty) || 0) >= Number(totalQty)
                            ? "text-amber-400"
                            : "text-emerald-400"
                        }
                      >
                        {baselineProduced + (Number(breakProducedQty) || 0)} / {totalQty}
                      </span>
                    </div>
                    {baselineProduced + (Number(breakProducedQty) || 0) >= Number(totalQty) && (
                      <p className="text-amber-300 text-xs mt-1">
                        All units are finished. Please close this dialog and mark the job as completed instead.
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">Scrapped Quantity</label>
                  <input
                    type="number"
                    className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-gray-100"
                    value={breakScrappedQty}
                    onChange={(e) => setBreakScrappedQty(e.target.value)}
                    placeholder="0"
                    min="0"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-3 justify-end mt-auto">
              <button
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded text-sm font-medium transition-colors"
                onClick={() => setBreakSetupModalOpen(false)}
              >
                Cancel
              </button>
              <button
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded text-sm font-medium transition-colors"
                onClick={submitBreakSetup}
              >
                Confirm Break Job
              </button>
            </div>
          </div>
        </div>
      )}

    </MachinistLayout>
  );
};
