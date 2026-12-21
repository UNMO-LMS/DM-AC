import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ChevronRight,
  Lock,
  Eye,
  AlertTriangle,
  AlertOctagon,
  Hammer,
  Check,
  ExternalLink,
  ArrowRight,
  CheckCircle2,
  Layers,
} from "lucide-react";
import {
  buildJobGrnDetailsPath,
  isMaterialReplacementBlock,
  resolveSchedulingMaterialJobId,
} from "../../lib/freeIssueSchedulingNavigation";
import { ScheduleJobStatusRow } from "./ScheduleJobStatusRow";
import {
  formatTimer,
  fmtScheduleDateTime,
  plannedRunPieceDivisor,
  resolveRuntimePerUnitMinutes,
} from "../../lib/schedulingUtils";
import {
  foPlanAssumesApprovedLabel,
  isFoReworkAwaitingSetup,
  isLegacyFoRejectedSetupReady,
  isZeroRunLaborPlan,
  plannedRuntimeMinutesTotal,
  plannedSetupMinutesTotal,
  ZERO_RUN_LABOR_SUBLABEL,
  type OperationPlanFields,
} from "../../lib/operationTimePlanDisplay";
import { OperationDetailModal } from "../shared/OperationDetailModal";
import { JobRoutingFlowModal } from "./JobRoutingFlowModal";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { isHaltingMachineIssue } from "../../types/machinist.types";
import { getJobLightColorTheme, getJobLightColorThemeByIndex, type JobColorTheme } from "../../lib/entityColor";
import type { NextQueuedOpInfo } from "../../lib/schedulingBoardFilters";
import type { MachineIssueReport, ToolBreakageReport } from "../../types/machinist.types";

export interface ScheduleOperationCardViewModel {
  jobId: number;
  parentJobId?: number | null;
  assignmentId?: number;
  jobIdLabel: string;
  title: string;
  subtitle?: string;
  operationName?: string | null;
  schedulingStatus?: string;
  displayStatus?: string;
  originalStatusLabel?: string | null;
  nextQueuedOperation?: NextQueuedOpInfo | null;
  activeOperatorName?: string | null;
  activeOperatorAvatarUrl?: string | null;
  activeOperatorAvatarPresetId?: string | null;
  responsibleName?: string;
  responsibleAvatarUrl?: string;
  responsibleAvatarPresetId?: string;
  machineId?: number;
  machineName?: string;
  machineType?: string;
  sequenceOrder?: number;
  queuePosition?: number | null;
  queueLocked?: boolean;
  queueLockedReason?: string | null;
  transferMessage?: string | null;
  handoffMessage?: string | null;
  qty?: number;
  setupMinutes?: number;
  runtimeMinutes?: number;
  runtimePerUnitMinutes?: number | null;
  setupElapsedSeconds?: number | null;
  runtimeElapsedSeconds?: number | null;
  setupCompleted?: boolean;
  timerPhase?: "setup" | "runtime" | null;
  firstOffRequired?: boolean;
  firstOffStatus?: "not_required" | "pending" | "approved" | "rejected" | string;
  firstOffApprovedByName?: string | null;
  firstOffApprovedAt?: string | null;
  firstOffNotes?: string | null;
  workflowTeamName?: string | null;
  workflowTeamMembers?: Array<{ userId: number; name: string; priorityOrder: number }>;
  responsibleUserName?: string | null;
  setupCompletedByName?: string | null;
  activeMachineIssue?: MachineIssueReport | null;
  activeMachineIssues?: MachineIssueReport[];
  activeToolBreakageBlock?: ToolBreakageReport | null;
  activeToolBreakageAlert?: ToolBreakageReport | null;
  estimatedCompletionTime?: string | null;
  scheduledStartTime?: string | null;
  scheduledEndTime?: string | null;
  progress?: number | null;
  completed?: boolean;
  notes?: string;
  latestComment?: string | null;
  hideTiming?: boolean;
  scheduleColorIndex?: number | null;
  isSwitchedPart?: boolean;
  switchedPartLabel?: string | null;
  foRunPieceRuleEnabled?: boolean;
  setupAttemptCount?: number;
  foAttemptCount?: number;
  foPlanAssumesApproved?: boolean;
}

export interface ScheduleOperationCardProps {
  data: ScheduleOperationCardViewModel;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  hideDragHandle?: boolean;
  isDragging?: boolean;
  dragHandleProps?: any;
  /** When set (e.g. per machine queue), overrides hash-based job colour. */
  jobTheme?: JobColorTheme;
  /**
   * When true, card chrome (bg / left border / job badge) follows status:
   * Pending = yellow, Halted = red, Completed = green — instead of job-hash blue.
   */
  statusCardTheme?: boolean;
}

function formatPlannedMinutes(mins?: number | null) {
  if (mins == null || Number.isNaN(Number(mins))) return null;
  const m = Math.round(Number(mins));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}h ${rem}m` : `${h}h`;
}

export const ScheduleOperationCard: React.FC<ScheduleOperationCardProps> = ({
  data,
  isExpanded: controlledExpanded,
  onToggleExpand,
  headerRight,
  footer,
  className = "",
  hideDragHandle: _hideDragHandle,
  isDragging: _isDragging,
  dragHandleProps: _dragHandleProps,
  jobTheme: jobThemeOverride,
  statusCardTheme = false,
}) => {
  const navigate = useNavigate();
  const [internalExpanded, setInternalExpanded] = useState(false);
  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;
  const toggle = () => (onToggleExpand ? onToggleExpand() : setInternalExpanded((p) => !p));

  const jobTheme =
    jobThemeOverride ??
    (data.scheduleColorIndex != null && data.scheduleColorIndex >= 0
      ? getJobLightColorThemeByIndex(data.scheduleColorIndex)
      : getJobLightColorTheme(data.parentJobId ?? data.jobId));
  const status = String(data.schedulingStatus || "").toLowerCase();
  const displayStatusStr = String(data.displayStatus || "").toLowerCase();

  const isSetupDone = Boolean(
    data.setupCompleted ||
    data.setupCompletedByName ||
    data.completed ||
    displayStatusStr === "setup complete" ||
    displayStatusStr === "completed" ||
    (displayStatusStr.includes("complete") && !displayStatusStr.includes("incomplete"))
  );

  const planFields: OperationPlanFields = {
    fo_run_piece_rule_enabled: data.foRunPieceRuleEnabled,
    setup_time_minutes: data.setupMinutes,
    setup_attempt_count: data.setupAttemptCount,
    estimated_runtime_minutes: data.runtimeMinutes,
    assigned_quantity: data.qty,
    fo_plan_assumes_approved: data.foPlanAssumesApproved,
  };
  const foReworkAwaitingSetup = isFoReworkAwaitingSetup({
    fo_run_piece_rule_enabled: data.foRunPieceRuleEnabled,
    fo_attempt_count: data.foAttemptCount,
    scheduling_status: status,
    first_off_required: data.firstOffRequired,
  });
  const legacyFoRejected = isLegacyFoRejectedSetupReady({
    first_off_status: data.firstOffStatus,
    scheduling_status: status,
  });
  const showFirstOff = Boolean(data.firstOffRequired && isSetupDone && !foReworkAwaitingSetup);
  const foPlanLabel = foPlanAssumesApprovedLabel(planFields);
  const setupPlanMin = plannedSetupMinutesTotal(planFields);
  const runtimePlanMin = plannedRuntimeMinutesTotal(planFields);
  const zeroRunLabor = isZeroRunLaborPlan(planFields);

  const isPending =
    status === "pending" ||
    status === "scheduled" ||
    status === "setup_pending" ||
    displayStatusStr.includes("pending") ||
    displayStatusStr.includes("queue");

  const metaNotes = (() => {
    try {
      return (data as any)?.notes ? JSON.parse((data as any).notes) : {};
    } catch { return {}; }
  })();
  const effectiveToolBlock =
    data.activeToolBreakageBlock ||
    (data as any)?.active_tool_breakage_block ||
    metaNotes._toolBreakageBlock ||
    (Array.isArray(metaNotes._toolBreakageBlocks) ? metaNotes._toolBreakageBlocks.find((b: any) => b?.isBlocked) : null) ||
    (metaNotes._toolBreakageAlert?.continuedRunning === false ? { ...metaNotes._toolBreakageAlert, isBlocked: true } : null);
  const effectiveToolAlert =
    data.activeToolBreakageAlert ||
    (data as any)?.active_tool_breakage_alert ||
    (metaNotes._toolBreakageAlert?.continuedRunning ? metaNotes._toolBreakageAlert : null);
  const isToolBlocked = Boolean(effectiveToolBlock?.isBlocked);

  const isCompleted = status === "completed" || Boolean(data.completed);
  // Machine Down (halt) is machine-level — do not paint the op card red for it.
  // Halted (red) = tool breakage block only.
  const isHalted =
    !isCompleted &&
    (isToolBlocked ||
      (displayStatusStr.includes("blocked") && isToolBlocked) ||
      (displayStatusStr.includes("paused") && isToolBlocked));
  const isPaused = status === "paused" || displayStatusStr === "paused" || isToolBlocked;

  // Machine issues are machine-level — op cards only show tool-breakage running chrome.
  const isIssueRunning =
    !isCompleted && !isHalted && Boolean(effectiveToolAlert?.continuedRunning);

  const statusTheme = statusCardTheme
    ? isHalted
      ? {
          bg: "bg-red-50",
          borderLeft: "border-l-[5px] border-l-red-500",
          badgeBg: "bg-red-100",
          badgeText: "text-red-800",
          badgeBorder: "border-red-300",
        }
      : isIssueRunning
        ? {
            bg: "bg-yellow-50",
            borderLeft: "border-l-[5px] border-l-yellow-400",
            badgeBg: "bg-yellow-100",
            badgeText: "text-yellow-900",
            badgeBorder: "border-yellow-400",
          }
      : isCompleted
        ? {
            bg: "bg-emerald-50",
            borderLeft: "border-l-[5px] border-l-emerald-500",
            badgeBg: "bg-emerald-100",
            badgeText: "text-emerald-800",
            badgeBorder: "border-emerald-300",
          }
        : isPending || displayStatusStr.includes("pending")
          ? {
              bg: "bg-yellow-50",
              borderLeft: "border-l-[5px] border-l-yellow-400",
              badgeBg: "bg-yellow-100",
              badgeText: "text-yellow-900",
              badgeBorder: "border-yellow-400",
            }
          : null
    : null;
  const cardTheme = statusTheme || jobTheme;

  const isSetupActive =
    !isPending &&
    !isCompleted &&
    !isSetupDone &&
    !isPaused &&
    status === "setup_ready";

  const isLaborActive =
    !isPending &&
    !isCompleted &&
    !isPaused &&
    !isSetupActive &&
    status === "running";

  const isLive = isSetupActive || isLaborActive;

  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showRoutingFlowModal, setShowRoutingFlowModal] = useState(false);
  const [selectedAuditAssignmentId, setSelectedAuditAssignmentId] = useState<number | null>(null);
  const [syncedAt, setSyncedAt] = useState<number>(() => Date.now());
  const [clockMs, setClockMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setSyncedAt(Date.now());
  }, [data.setupElapsedSeconds, data.runtimeElapsedSeconds, data.schedulingStatus]);

  useEffect(() => {
    if (!isLive) return;

    const interval = setInterval(() => {
      setClockMs(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, [isLive]);

  const liveDriftSec = isLive ? Math.max(0, Math.floor((clockMs - syncedAt) / 1000)) : 0;

  const displaySetupElapsed = (data.setupElapsedSeconds || 0) + (isSetupActive ? liveDriftSec : 0);
  const displayRuntimeElapsed = (data.runtimeElapsedSeconds || 0) + (isLaborActive ? liveDriftSec : 0);
  const setupPlanSec = Math.max(0, Math.round(setupPlanMin * 60));
  const runtimePlanSec = Math.max(0, Math.round(runtimePlanMin * 60));
  const runQty = Math.max(1, Number(data.qty ?? 1) || 1);
  const configuredPerUnit =
    data.runtimePerUnitMinutes != null && Number(data.runtimePerUnitMinutes) > 0
      ? Number(data.runtimePerUnitMinutes)
      : null;
  const runtimePerUnitMin =
    configuredPerUnit ??
    resolveRuntimePerUnitMinutes(
      runtimePlanMin,
      plannedRunPieceDivisor(runQty, Boolean(data.foRunPieceRuleEnabled))
    );
  const showTiming = !data.hideTiming;

  const hasTracked =
    (data.setupElapsedSeconds != null && data.setupElapsedSeconds > 0) ||
    (data.runtimeElapsedSeconds != null && data.runtimeElapsedSeconds > 0) ||
    ["setup_ready", "running", "paused", "completed"].includes(status);

  let shortageText = effectiveToolBlock ? `${effectiveToolBlock.toolName} (Qty: ${effectiveToolBlock.brokenQuantity || 1})` : "";
  if (effectiveToolBlock?.shortageItems?.length > 0) {
    shortageText = effectiveToolBlock.shortageItems.map((si: any) => `${si.quantity}x ${si.componentName}`).join(", ");
  }

  const openMaterialReplacementOnJob = () => {
    const materialJobId = resolveSchedulingMaterialJobId({
      parent_job_id: data.parentJobId,
      job_id: data.jobId,
    });
    if (!materialJobId) return;
    // Same Job GRN Allocation modal used on Job detail (Assign Material / Blank PO / Create PO)
    navigate(buildJobGrnDetailsPath(materialJobId));
  };

  const statusPillClass = isHalted
    ? "bg-red-50 text-red-700 border-red-300"
    : isCompleted || String(data.displayStatus || "").toLowerCase().includes("completed")
      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
      : String(data.displayStatus || "").toLowerCase().includes("running")
        ? "bg-sky-50 text-sky-700 border-sky-200 animate-pulse"
        : String(data.displayStatus || "").toLowerCase().includes("pending") ||
            String(data.displayStatus || "").toLowerCase().includes("queue") ||
            String(data.displayStatus || "").toLowerCase().includes("scheduled")
          ? "bg-yellow-50 text-yellow-800 border-yellow-300"
          : "bg-slate-50 text-slate-700 border-slate-200";

  const statusPillLabel =
    isHalted &&
    !String(data.displayStatus).toLowerCase().includes("halt") &&
    !String(data.displayStatus).toLowerCase().includes("block")
      ? "Halted"
      : data.displayStatus;

  const setupAttempt = Math.max(1, Number(data.setupAttemptCount) || 1);
  const setupPlanLabel =
    (formatPlannedMinutes(setupPlanMin) || "—") +
    (data.foRunPieceRuleEnabled && setupAttempt > 1 ? ` · ${setupAttempt} attempts` : "");
  const runPlanLabel = zeroRunLabor
    ? ZERO_RUN_LABOR_SUBLABEL
    : runtimePerUnitMin > 0 && runQty > 1
      ? `${runtimePerUnitMin} min/pc`
      : runtimePerUnitMin > 0
        ? `${runtimePerUnitMin} min/pc`
        : formatPlannedMinutes(runtimePlanMin) || "—";

  return (
    <>
      <div
        className={`${
          statusCardTheme
            ? "bg-white border border-[#e8e8ea] rounded-[14px] shadow-none hover:border-[#d4d4d8]"
            : `${cardTheme.bg} ${cardTheme.borderLeft} rounded-2xl border shadow-2xs hover:shadow-md ${
                data.completed ? "opacity-80 bg-gray-50/80 border-gray-200" : "border-gray-200/90 hover:border-gray-300"
              }`
        } transition-all duration-200 ${className}`}
      >
        {statusCardTheme ? (
          /* Flat Operation Jobs line (Job Detail Routing) */
          <div
            onClick={toggle}
            className="px-3.5 py-3 flex items-center gap-3 cursor-pointer select-none"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggle();
              }}
              className="p-0.5 text-[#a1a1aa] hover:text-[#52525b] rounded-md hover:bg-[#f4f4f5] shrink-0 transition-colors"
              title={isExpanded ? "Collapse details" : "Expand details"}
            >
              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[11px] font-bold tracking-wide font-mono px-2 py-0.5 rounded-md border ${cardTheme.badgeBg} ${cardTheme.badgeText} ${cardTheme.badgeBorder}`}
                >
                  {data.jobIdLabel}
                </span>
                {data.isSwitchedPart ? (
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-900 border border-violet-200 shrink-0 uppercase tracking-wide">
                    Switched part{data.switchedPartLabel ? ` · ${data.switchedPartLabel}` : ""}
                  </span>
                ) : null}
                {data.queueLocked ? (
                  <Lock className="w-3 h-3 text-gray-400 shrink-0" />
                ) : null}
              </div>
              <h4 className="text-[13px] font-bold text-[#1c1c1e] truncate tracking-tight mt-1">
                {data.title}
              </h4>
              <p className="text-[11px] text-[#8a8a90] mt-0.5">Qty {data.qty ?? 0}</p>
            </div>

            {showTiming ? (
              <div className="hidden sm:flex items-stretch gap-2 shrink-0">
                <div className="w-[88px] rounded-[10px] bg-[#fffbeb] border border-[#fde68a]/80 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#d97706] m-0">Setup</p>
                  <p className="text-sm font-bold text-[#1c1c1e] m-0 mt-0.5 tabular-nums leading-tight">
                    {displaySetupElapsed > 0 ? formatTimer(displaySetupElapsed) : setupPlanLabel}
                  </p>
                  <p className="text-[10px] text-[#8a8a90] m-0 mt-0.5">
                    {displaySetupElapsed > 0 ? `Plan ${setupPlanLabel}` : "Planned"}
                  </p>
                </div>
                <div className="w-[88px] rounded-[10px] bg-[#ecfdf5] border border-[#a7f3d0]/80 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#059669] m-0">Run</p>
                  <p className="text-sm font-bold text-[#1c1c1e] m-0 mt-0.5 tabular-nums leading-tight">
                    {displayRuntimeElapsed > 0
                      ? formatTimer(displayRuntimeElapsed)
                      : zeroRunLabor && configuredPerUnit != null
                        ? `${formatPlannedMinutes(configuredPerUnit)}/pc`
                        : runPlanLabel}
                  </p>
                  <p
                    className="text-[10px] text-[#8a8a90] m-0 mt-0.5 truncate"
                    title={zeroRunLabor ? ZERO_RUN_LABOR_SUBLABEL : undefined}
                  >
                    {displayRuntimeElapsed > 0
                      ? `Plan ${runPlanLabel}`
                      : zeroRunLabor && configuredPerUnit != null
                        ? "0m (qty 1)"
                        : "Planned"}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="shrink-0 flex items-center gap-2 flex-wrap justify-end">
              {effectiveToolBlock ? (
                <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full border flex items-center gap-1 bg-red-600 text-white border-red-700 animate-pulse">
                  <AlertOctagon className="w-3 h-3" />
                  Blocked
                </span>
              ) : null}
              {!effectiveToolBlock && effectiveToolAlert ? (
                <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full border flex items-center gap-1 bg-amber-500 text-white border-amber-600">
                  <Hammer className="w-3 h-3" />
                  Broke
                </span>
              ) : null}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDetailModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-white border border-[#f5c2c2] text-[#A00000] text-[12px] font-semibold hover:bg-[#fef2f2] transition-colors cursor-pointer shrink-0"
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                View Audit
              </button>
              {data.displayStatus ? (
                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 border ${statusPillClass}`}
                >
                  {statusPillLabel}
                </span>
              ) : null}
              {headerRight}
            </div>
          </div>
        ) : (
        /* Scheduling board card header */
        <div
          onClick={toggle}
          className="p-3.5 space-y-2 cursor-pointer select-none"
        >
          {/* Top Row: Job ID Badge, Op Badge, Status Pills & Drag Handle */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onToggleExpand) onToggleExpand();
                  else setInternalExpanded((p) => !p);
                }}
                className="p-0.5 text-gray-400 hover:text-gray-700 rounded-md hover:bg-gray-100 shrink-0 transition-colors"
                title={isExpanded ? "Collapse job details" : "Expand job details"}
              >
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>

              <span className={`text-[11px] font-bold tracking-wide font-mono px-2 py-0.5 rounded-md border shadow-2xs ${cardTheme.badgeBg} ${cardTheme.badgeText} ${cardTheme.badgeBorder}`}>
                {data.jobIdLabel}
              </span>

              {data.isSwitchedPart ? (
                <span
                  className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-900 border border-violet-200 shrink-0 uppercase tracking-wide"
                  title={
                    data.switchedPartLabel
                      ? `Switched batch: ${data.switchedPartLabel}`
                      : "Quantity switched from a prior operation"
                  }
                >
                  Switched part{data.switchedPartLabel ? ` · ${data.switchedPartLabel}` : ""}
                </span>
              ) : null}

              {data.nextQueuedOperation?.isAllCompleted ? (
                <span
                  className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0"
                  title={`All ${data.nextQueuedOperation.totalOpCount} operations completed for this job`}
                >
                  All {data.nextQueuedOperation.totalOpCount} Ops Completed ✓
                </span>
              ) : data.nextQueuedOperation?.totalOpCount && data.nextQueuedOperation.totalOpCount > 1 ? (
                <span
                  className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-indigo-50/90 text-indigo-700 border border-indigo-200 shrink-0"
                  title={`Operation ${data.nextQueuedOperation.opSequenceIndex} of ${data.nextQueuedOperation.totalOpCount} operations for this job`}
                >
                  Op {data.nextQueuedOperation.opSequenceIndex}/{data.nextQueuedOperation.totalOpCount}
                </span>
              ) : null}

              {data.queueLocked && (
                <span title="Locked - dependent job" className="shrink-0">
                  <Lock className="w-3 h-3 text-gray-400" />
                </span>
              )}
            </div>

            {/* Right Header Status Pills & Drag Handle */}
            <div className="shrink-0 flex items-center gap-1.5 flex-wrap justify-end">
              {effectiveToolBlock && (
                <span
                  className="text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 border flex items-center gap-1 shadow-xs bg-red-600 text-white border-red-700 animate-pulse"
                  title={`Tool Breakage Block: ${effectiveToolBlock.toolName}`}
                >
                  <AlertOctagon className="w-3 h-3" />
                  <span className="truncate max-w-[70px]">Blocked</span>
                </span>
              )}
              {!effectiveToolBlock && effectiveToolAlert && (
                <span
                  className="text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 border flex items-center gap-1 shadow-xs bg-amber-500 text-white border-amber-600"
                  title={`Tool Broke: ${effectiveToolAlert.toolName}`}
                >
                  <Hammer className="w-3 h-3" />
                  <span className="truncate max-w-[65px]">Broke</span>
                </span>
              )}
              {showFirstOff && (
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 border ${data.firstOffStatus === "approved"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : legacyFoRejected
                        ? "bg-red-50 text-red-800 border-red-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  title={`First-Off inspection — ${data.firstOffStatus || "pending"}`}
                >
                  FO{" "}
                  {data.firstOffStatus === "approved"
                    ? "✓"
                    : legacyFoRejected
                      ? "✗"
                      : "⏳"}
                </span>
              )}
              {data.displayStatus && (
                <span
                  className={`text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border shadow-2xs ${statusPillClass}`}
                >
                  {statusPillLabel}
                </span>
              )}
              {headerRight}
            </div>
          </div>

          {/* Job Title & Subtitle */}
          <div>
            <h4 className="text-xs font-bold text-gray-900 truncate tracking-tight">
              {data.title}
            </h4>
            <p className="text-[11px] text-gray-500 truncate mt-0.5">
              {data.operationName && data.operationName !== data.title ? (
                <span className="font-semibold text-gray-700">{data.operationName} · </span>
              ) : null}
              {data.subtitle ? `${data.subtitle} · ` : ""}
              <span className="font-medium text-gray-600">Qty {data.qty ?? 0}</span>
            </p>
          </div>

          {/* Active Operator / Status Row */}
          {(data.activeOperatorName || data.latestComment) && (
            <div className="pt-0.5">
              <ScheduleJobStatusRow
                schedulingStatus={data.schedulingStatus}
                displayStatus={data.displayStatus}
                originalStatusLabel={data.originalStatusLabel}
                activeOperatorName={data.activeOperatorName}
                activeOperatorAvatarUrl={data.activeOperatorAvatarUrl}
                activeOperatorAvatarPresetId={data.activeOperatorAvatarPresetId}
                latestComment={data.latestComment}
                hideStatusPill={true}
              />
            </div>
          )}

          {foPlanLabel ? (
            <p className="mt-2 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
              {foPlanLabel}
            </p>
          ) : null}

          {/* Sleek, Single-Line Next Operation & Routing Flow Banner */}
          {data.nextQueuedOperation?.isAllCompleted ? (
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] bg-emerald-50/90 border border-emerald-200 p-2 px-2.5 rounded-xl shrink-0 shadow-2xs">
              <div className="flex items-center gap-1.5 text-emerald-900 font-bold min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">Job Complete · All {data.nextQueuedOperation.totalOpCount} Ops Finished</span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowRoutingFlowModal(true);
                }}
                className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-100/80 hover:bg-emerald-200/80 px-2 py-0.5 rounded-md border border-emerald-300/80 shrink-0 transition-colors cursor-pointer flex items-center gap-1"
              >
                <Layers className="w-3 h-3" />
                Flow ({data.nextQueuedOperation.totalOpCount}) ↗
              </button>
            </div>
          ) : data.nextQueuedOperation && !data.nextQueuedOperation.isFinalOp ? (
            <div className="mt-2 text-[11px] bg-slate-50/90 border border-slate-200/90 p-2 px-2.5 rounded-xl flex items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-1.5 min-w-0 text-slate-700 font-medium">
                <ArrowRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="truncate">
                  Next: <strong className="font-bold text-slate-900">{data.nextQueuedOperation.nextOpCode}</strong> ➔ <strong className="font-semibold text-blue-700">{data.nextQueuedOperation.targetMachineName || "Next Machine"}</strong>
                </span>
              </div>
              {data.nextQueuedOperation.totalOpCount > 1 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowRoutingFlowModal(true);
                  }}
                  className="text-[10px] font-bold text-blue-600 hover:text-blue-800 bg-blue-50/80 hover:bg-blue-100/80 px-2 py-0.5 rounded-md border border-blue-200/80 shrink-0 transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Layers className="w-3 h-3" />
                  Flow ({data.nextQueuedOperation.totalOpCount}) ↗
                </button>
              ) : null}
            </div>
          ) : data.nextQueuedOperation?.isFinalOp && (data.nextQueuedOperation.totalOpCount ?? 0) > 1 ? (
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] bg-emerald-50/80 border border-emerald-200/80 p-2 px-2.5 rounded-xl shrink-0">
              <div className="flex items-center gap-1.5 text-emerald-900 font-semibold min-w-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">Final Op ({data.nextQueuedOperation.opSequenceIndex} of {data.nextQueuedOperation.totalOpCount})</span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowRoutingFlowModal(true);
                }}
                className="text-[10px] font-bold text-blue-600 hover:text-blue-800 bg-blue-50/80 hover:bg-blue-100/80 px-2 py-0.5 rounded-md border border-blue-200/80 shrink-0 transition-colors cursor-pointer flex items-center gap-1"
              >
                <Layers className="w-3 h-3" />
                Flow ({data.nextQueuedOperation.totalOpCount}) ↗
              </button>
            </div>
          ) : null}
        </div>
        )}

        {/* Mobile SETUP/RUN tiles for flat Operation Jobs line */}
        {statusCardTheme &&
          showTiming &&
          (data.setupMinutes != null || data.runtimeMinutes != null || hasTracked) && (
          <div className="sm:hidden px-3.5 pb-3 grid grid-cols-2 gap-2">
            <div className="rounded-[10px] bg-[#fffbeb] border border-[#fde68a]/80 px-2.5 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#d97706] m-0">Setup</p>
              <p className="text-sm font-bold text-[#1c1c1e] m-0 mt-0.5 tabular-nums">
                {displaySetupElapsed > 0 ? formatTimer(displaySetupElapsed) : setupPlanLabel}
              </p>
              <p className="text-[10px] text-[#8a8a90] m-0 mt-0.5">
                {displaySetupElapsed > 0 ? `Plan ${setupPlanLabel}` : "Planned"}
              </p>
            </div>
            <div className="rounded-[10px] bg-[#ecfdf5] border border-[#a7f3d0]/80 px-2.5 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#059669] m-0">Run</p>
              <p className="text-sm font-bold text-[#1c1c1e] m-0 mt-0.5 tabular-nums">
                {displayRuntimeElapsed > 0
                  ? formatTimer(displayRuntimeElapsed)
                  : zeroRunLabor && configuredPerUnit != null
                    ? `${formatPlannedMinutes(configuredPerUnit)}/pc`
                    : runPlanLabel}
              </p>
              <p
                className="text-[10px] text-[#8a8a90] m-0 mt-0.5 truncate"
                title={zeroRunLabor ? ZERO_RUN_LABOR_SUBLABEL : undefined}
              >
                {displayRuntimeElapsed > 0
                  ? `Plan ${runPlanLabel}`
                  : zeroRunLabor && configuredPerUnit != null
                    ? "0m (qty 1)"
                    : "Planned"}
              </p>
            </div>
          </div>
        )}

        {statusCardTheme &&
          isCompleted &&
          displaySetupElapsed <= 0 &&
          displayRuntimeElapsed <= 0 &&
          !data.hideTiming && (
          <div className="mx-3.5 mb-3 flex items-start gap-2 rounded-[10px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] text-[#92400e]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#d97706]" />
            <span>
              Completed without shop-floor operations — no setup or run time was recorded. Times shown are plan only.
            </span>
          </div>
        )}

        {/* Persistent Tool Breakage Alert Strip on Card (Hidden when expanded to avoid duplicates) */}
        {!isExpanded && effectiveToolBlock && (
          <div className="mx-3.5 mb-2 p-2.5 rounded-xl bg-red-50/95 border-2 border-red-300 text-red-950 text-xs flex items-center justify-between gap-2 shadow-2xs animate-in fade-in">
            <div className="flex items-center gap-2 min-w-0 font-bold text-red-900">
              <AlertOctagon className="w-4 h-4 text-red-600 shrink-0 animate-pulse" />
              <span className="truncate">Tool Blocked: {shortageText}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowDetailModal(true);
              }}
              className="px-2 py-1 bg-red-600 text-white font-bold text-[10px] rounded-lg hover:bg-red-700 transition-colors shrink-0 shadow-2xs"
            >
              Resolve
            </button>
          </div>
        )}

        {/* Expanded Detailed Section */}
        {isExpanded && (
          <div className="px-3.5 pb-3.5 pt-1 border-t border-gray-100 text-left">
            {data.nextQueuedOperation?.isAllCompleted ? (
              <div className="pt-1.5 space-y-3">
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Production History · All {data.nextQueuedOperation.totalOpCount} Operations Completed</span>
                  </div>
                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Job Finished
                  </span>
                </div>

                {/* Operations Sequence List */}
                <div className="space-y-2">
                  {data.nextQueuedOperation.allJobOperations.map((step) => (
                    <div
                      key={step.id}
                      className="p-2.5 rounded-xl bg-white border border-emerald-200/80 shadow-2xs hover:border-emerald-300 transition-all flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white font-mono text-[11px] font-black flex items-center justify-center shrink-0">
                          ✓
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-gray-900 truncate">
                              {step.opCode} — {step.operationName}
                            </span>
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200/70">
                              {step.machineName}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAuditAssignmentId(step.id);
                        }}
                        className="py-1 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white transition-all text-[10px] font-bold flex items-center gap-1 border border-emerald-200 hover:border-emerald-600 shrink-0 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View Op Details</span>
                      </button>
                    </div>
                  ))}
                </div>

                {footer ? (
                  <div className="w-full flex items-center justify-end gap-2 pt-2 border-t border-emerald-100/80">{footer}</div>
                ) : null}
              </div>
            ) : (
              <>
            {effectiveToolBlock && (
              <div className="mb-2 mt-2 p-3 rounded-xl bg-red-50/95 border-2 border-red-300 text-red-950 text-xs shadow-2xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-black text-xs flex items-center gap-1.5 text-red-900">
                    <AlertOctagon className="w-4 h-4 text-red-600 shrink-0" />
                    <span>🚨 Tool Breakage Block: {effectiveToolBlock.toolName}</span>
                  </div>
                  <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-200 text-red-900 border border-red-300">
                    Halted / Locked
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-red-900">
                  <strong>Shortage: {shortageText}.</strong> Operation is locked awaiting Admin tool replacement.
                </p>
                {effectiveToolBlock.reason && (
                  <p className="mt-1 text-[11px] text-red-800 bg-white/80 p-1.5 rounded-lg border border-red-200 italic font-medium">
                    "{effectiveToolBlock.reason}"
                  </p>
                )}
                <div className="mt-2 pt-1.5 border-t border-red-200 flex items-center justify-between text-[10px] text-red-700">
                  <span>
                    Reported by <strong>{effectiveToolBlock.reportedByName || "Machinist"}</strong>
                  </span>
                  {isMaterialReplacementBlock(effectiveToolBlock) ||
                  Boolean((data as any).free_issue || (data as any).job?.item?.free_issue || (data as any).job?.sourceType === "free_issue") ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openMaterialReplacementOnJob();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-xs flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open Job
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowDetailModal(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Assign Replacement Tool & Unlock
                    </button>
                  )}
                </div>
              </div>
            )}

            {!effectiveToolBlock && effectiveToolAlert && (
              <div className="mb-2 mt-2 p-2.5 rounded-xl bg-amber-50/95 border border-amber-300 text-amber-950 text-xs shadow-2xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-black text-xs flex items-center gap-1.5 text-amber-900">
                    <Hammer className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>⚠️ Tool Breakage Alert: {effectiveToolAlert.toolName}</span>
                  </div>
                  <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 border border-amber-300">
                    {effectiveToolAlert.continuedRunning ? "Running (Backup)" : "Paused"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-amber-900">
                  Tool broke on operation (Qty: {effectiveToolAlert.brokenQuantity || 1}). {effectiveToolAlert.continuedRunning ? "Machinist continued running with backup tool." : "Machinist paused process to replace tool."}
                </p>
                {effectiveToolAlert.reason && (
                  <p className="mt-1 text-[11px] text-amber-800 bg-white/80 p-1.5 rounded-lg border border-amber-200 italic font-medium">
                    "{effectiveToolAlert.reason}"
                  </p>
                )}
                <div className="mt-1.5 pt-1 border-t border-amber-200 flex items-center justify-between text-[10px] text-amber-700">
                  <span>
                    Reported by <strong>{effectiveToolAlert.reportedByName || "Machinist"}</strong>
                  </span>
                  <span>{effectiveToolAlert.reportedAt ? new Date(effectiveToolAlert.reportedAt).toLocaleString() : ""}</span>
                </div>
              </div>
            )}

            {data.activeMachineIssue && (
              <div
                className={`mb-2 mt-2 p-2.5 rounded-xl border text-xs shadow-2xs ${
                  data.activeMachineIssue.severity === "critical"
                    ? "bg-red-50/90 border-red-200 text-red-950"
                    : data.activeMachineIssue.severity === "quality"
                      ? "bg-blue-50/90 border-blue-200 text-blue-950"
                      : "bg-yellow-50/90 border-yellow-300 text-yellow-950"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`font-black text-xs flex items-center gap-1.5 ${
                      data.activeMachineIssue.severity === "critical"
                        ? "text-red-900"
                        : data.activeMachineIssue.severity === "quality"
                          ? "text-blue-900"
                          : "text-yellow-900"
                    }`}
                  >
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        data.activeMachineIssue.severity === "critical"
                          ? "text-red-600"
                          : data.activeMachineIssue.severity === "quality"
                            ? "text-blue-600"
                            : "text-yellow-600"
                      }`}
                    />
                    <span>
                      {data.activeMachineIssue.severity === "critical"
                        ? "Machine Down"
                        : data.activeMachineIssue.severity === "quality"
                          ? "Quality Alert"
                          : "Warning"}
                      : {data.activeMachineIssue.title}
                    </span>
                  </div>
                  <span
                    className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                      data.activeMachineIssue.severity === "critical"
                        ? "bg-red-200 text-red-900"
                        : data.activeMachineIssue.severity === "quality"
                          ? "bg-blue-200 text-blue-900"
                          : "bg-yellow-200 text-yellow-900"
                    }`}
                  >
                    {data.activeMachineIssue.severity === "critical"
                      ? data.activeMachineIssue.operationHalted
                        ? "halted"
                        : "running"
                      : data.activeMachineIssue.severity}
                  </span>
                </div>
                {data.activeMachineIssue.description && (
                  <p
                    className={`mt-1 text-[11px] p-2 rounded-lg border font-medium bg-white/70 ${
                      data.activeMachineIssue.severity === "critical"
                        ? "text-red-800 border-red-100"
                        : data.activeMachineIssue.severity === "quality"
                          ? "text-blue-800 border-blue-100"
                          : "text-yellow-800 border-yellow-100"
                    }`}
                  >
                    "{data.activeMachineIssue.description}"
                  </p>
                )}
                <div
                  className={`mt-1.5 pt-1 border-t flex items-center justify-between text-[10px] gap-2 ${
                    data.activeMachineIssue.severity === "critical"
                      ? "border-red-100 text-red-700"
                      : data.activeMachineIssue.severity === "quality"
                        ? "border-blue-100 text-blue-700"
                        : "border-yellow-100 text-yellow-800"
                  }`}
                >
                  <span>
                    Reported by <strong>{data.activeMachineIssue.reportedByName || "Machinist"}</strong>
                  </span>
                  <span className="shrink-0 flex items-center gap-2">
                    <span>{new Date(data.activeMachineIssue.reportedAt).toLocaleString()}</span>
                    {isHaltingMachineIssue(data.activeMachineIssue) ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowDetailModal(true);
                        }}
                        className="px-2 py-0.5 bg-red-600 text-white font-bold text-[10px] rounded-md hover:bg-red-700 transition-colors"
                      >
                        Resolve
                      </button>
                    ) : null}
                  </span>
                </div>
              </div>
            )}

            {data.workflowTeamName ? (
              <div className="mb-2 mt-2 p-2.5 rounded-xl bg-sky-50/90 border border-sky-200 text-sky-950 text-xs">
                <p className="font-black text-sky-900 mb-1">Workflow team: {data.workflowTeamName}</p>
                {data.responsibleUserName ? (
                  <p className="text-[11px]">
                    <span className="font-semibold">Responsible:</span> {data.responsibleUserName}
                  </p>
                ) : null}
                {data.setupCompletedByName ? (
                  <p className="text-[11px]">
                    <span className="font-semibold">Setup by:</span> {data.setupCompletedByName}
                  </p>
                ) : null}
                {data.workflowTeamMembers && data.workflowTeamMembers.length > 0 ? (
                  <p className="text-[10px] text-sky-800 mt-1">
                    Hierarchy:{" "}
                    {data.workflowTeamMembers
                      .map((m) => `#${m.priorityOrder} ${m.name}`)
                      .join(" → ")}
                  </p>
                ) : null}
                {data.firstOffRequired && data.setupCompletedByName ? (
                  <p className="text-[10px] text-sky-700 mt-1 italic">
                    First-Off must be signed by a team member who did not perform setup.
                  </p>
                ) : null}
              </div>
            ) : null}

            {data.queueLocked ? (
              <p className="flex items-center gap-1.5 text-[11px] text-gray-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mb-2 mt-2">
                <Lock className="w-3 h-3 shrink-0" />
                {data.queueLockedReason || "Waiting in machine queue."}
              </p>
            ) : null}

            {data.transferMessage ? (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5 mb-2">
                {data.transferMessage}
              </p>
            ) : null}
            {data.handoffMessage ? (
              <p className="text-[11px] text-sky-800 bg-sky-50 border border-sky-100 rounded-lg px-2 py-1.5 mb-2">
                {data.handoffMessage}
              </p>
            ) : null}

            {(() => {
              const rawIssues = data.activeMachineIssues || (data.activeMachineIssue ? [data.activeMachineIssue] : []);
              const openIssues = Array.isArray(rawIssues) ? rawIssues.filter((i: any) => i && i.status === "open") : [];
              if (openIssues.length === 0) return null;
              return (
                <div className="space-y-1 mb-2">
                  {openIssues.map((iss: any, idx: number) => (
                    <p key={iss.id || idx} className="flex items-center justify-between gap-1.5 text-[11px] text-red-900 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5 font-medium">
                      <span className="flex items-center gap-1.5 truncate">
                        <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                        <span className="font-bold">{iss.title}</span>
                      </span>
                      <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-red-200 text-red-900 shrink-0">
                        {iss.severity || "Issue"}
                      </span>
                    </p>
                  ))}
                </div>
              );
            })()}

            {data.activeToolBreakageBlock && (
              <p className="flex items-center justify-between gap-1.5 text-[11px] text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-2 py-1.5 mb-2 font-medium">
                <span className="flex items-center gap-1.5 truncate">
                  <Hammer className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="font-bold">Broken Tool: {data.activeToolBreakageBlock.toolName}</span>
                </span>
                <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 shrink-0">
                  Locked
                </span>
              </p>
            )}

            <div className="flex flex-wrap gap-2 text-[11px] text-gray-500 mb-2">
              {data.queuePosition != null ? <span>Queue #{data.queuePosition}</span> : null}
              {data.estimatedCompletionTime ? (
                <>
                  <span>·</span>
                  <span>ETA {fmtScheduleDateTime(data.estimatedCompletionTime)}</span>
                </>
              ) : null}
            </div>

            {!statusCardTheme &&
              showTiming &&
              (data.setupMinutes != null || data.runtimeMinutes != null || hasTracked) && (
              <div className={`grid ${showFirstOff ? "grid-cols-3" : "grid-cols-2"} gap-2 mb-2`}>
                <div className="rounded-lg bg-amber-50/80 border border-amber-100 px-2.5 py-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800 m-0">Setup</p>
                    {isToolBlocked ? (
                      <span className="text-[8px] font-black text-red-600 uppercase tracking-wider bg-red-100 px-1 py-0.2 rounded">Halted</span>
                    ) : isPaused ? (
                      <span className="text-[8px] font-black text-amber-700 uppercase tracking-wider bg-amber-100 px-1 py-0.2 rounded">Paused</span>
                    ) : null}
                  </div>
                  <p className="text-sm font-bold text-gray-900 m-0 mt-0.5 tabular-nums">
                    {hasTracked ? formatTimer(displaySetupElapsed) : "—"}
                  </p>
                  <p className="text-[10px] text-gray-500 m-0 mt-0.5">
                    Plan {setupPlanLabel}
                    {setupPlanSec > 0 && displaySetupElapsed > setupPlanSec ? (
                      <span className="text-amber-700 font-semibold">
                        {" "}
                        (+{formatTimer(displaySetupElapsed - setupPlanSec)} over)
                      </span>
                    ) : null}
                  </p>
                </div>
                {showFirstOff && (
                  <div
                    className={`rounded-lg px-2.5 py-2 border ${data.firstOffStatus === "approved"
                        ? "bg-emerald-50/80 border-emerald-200"
                        : data.firstOffStatus === "rejected"
                          ? "bg-red-50/80 border-red-200"
                          : "bg-amber-50/80 border-amber-200"
                      }`}
                  >
                    <div className="flex flex-col gap-0.5 mb-1">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-amber-900 m-0 leading-none">
                        1st Off
                      </p>
                      <span className="text-[8px] font-black uppercase text-amber-900 opacity-70 leading-none">
                        {data.firstOffStatus === "approved"
                          ? "Approved"
                          : legacyFoRejected
                            ? "Rejected"
                            : "Pending"}
                      </span>
                    </div>
                    {data.firstOffStatus === "approved" && data.firstOffApprovedByName ? (
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <EmployeeAvatar name={data.firstOffApprovedByName} size="xs" />
                        <span className="text-[11px] font-semibold text-emerald-900">
                          {data.firstOffApprovedByName}
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-gray-600 m-0 mt-1">Quality inspection required</p>
                    )}
                    {data.firstOffNotes ? (
                      <p className="text-[10px] text-gray-600 m-0 mt-1 italic leading-snug">"{data.firstOffNotes}"</p>
                    ) : null}
                  </div>
                )}
                <div className="rounded-lg bg-emerald-50/80 border border-emerald-100 px-2.5 py-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-800 m-0">Run</p>
                    {isToolBlocked ? (
                      <span className="text-[8px] font-black text-red-600 uppercase tracking-wider bg-red-100 px-1 py-0.2 rounded">Halted</span>
                    ) : isPaused ? (
                      <span className="text-[8px] font-black text-amber-700 uppercase tracking-wider bg-amber-100 px-1 py-0.2 rounded">Paused</span>
                    ) : null}
                  </div>
                  <p className="text-sm font-bold text-gray-900 m-0 mt-0.5 tabular-nums">
                    {hasTracked ? formatTimer(displayRuntimeElapsed) : "—"}
                  </p>
                  <p className="text-[10px] text-gray-500 m-0 mt-0.5">
                    Plan{" "}
                    {zeroRunLabor && configuredPerUnit != null
                      ? `${configuredPerUnit} min/pc (${ZERO_RUN_LABOR_SUBLABEL})`
                      : zeroRunLabor
                        ? ZERO_RUN_LABOR_SUBLABEL
                      : runtimePerUnitMin > 0 && runQty > 1
                        ? `${runtimePerUnitMin} min/pc (${formatPlannedMinutes(runtimePlanMin)} for ${runQty} pcs)`
                        : runtimePerUnitMin > 0
                          ? `${runtimePerUnitMin} min/pc`
                          : formatPlannedMinutes(runtimePlanMin) || "—"}
                    {runtimePlanSec > 0 && displayRuntimeElapsed > runtimePlanSec ? (
                      <span className="text-amber-700 font-semibold">
                        {" "}
                        (+{formatTimer(displayRuntimeElapsed - runtimePlanSec)} over)
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>
            )}

            {data.progress != null && data.progress > 0 ? (
              <div className="mb-2">
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-[#059669] rounded-full" style={{ width: `${Math.min(100, data.progress)}%` }} />
                </div>
              </div>
            ) : null}

            <div className="pt-2 border-t border-gray-100 mt-2 space-y-2 flex flex-col items-center">
              {!statusCardTheme ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDetailModal(true);
                  }}
                  className="py-2.5 px-6 rounded-xl bg-red-50/80 hover:bg-[#A00000] text-[#A00000] hover:text-white transition-all duration-200 text-[13px] font-bold flex items-center justify-center gap-2 border border-red-200 hover:border-[#A00000] shadow-xs hover:shadow-md active:scale-95 whitespace-nowrap cursor-pointer"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>View Full Audit Details</span>
                </button>
              ) : null}

              {footer ? <div className="w-full flex items-center justify-end gap-2 pt-1.5 border-t border-gray-100/80">{footer}</div> : null}
            </div>
          </>
        )}
      </div>
    )}
  </div>

      {showDetailModal && (
        <OperationDetailModal
          assignmentId={data.assignmentId ?? data.jobId}
          initialData={{
            ...data,
            parent_job_id: data.parentJobId,
            job_id: data.jobId,
            assignment_id: data.assignmentId,
            assignmentId: data.assignmentId,
            setup_elapsed_seconds: data.setupElapsedSeconds ?? 0,
            runtime_elapsed_seconds: data.runtimeElapsedSeconds ?? 0,
            setupElapsedSeconds: data.setupElapsedSeconds ?? 0,
            runtimeElapsedSeconds: data.runtimeElapsedSeconds ?? 0,
            machine_name: data.machineName,
            machineName: data.machineName,
            active_operator_name: data.activeOperatorName,
            responsible_user_name: data.responsibleUserName,
            actual_setup_minutes:
              data.setupElapsedSeconds != null
                ? Math.round(Number(data.setupElapsedSeconds) / 60)
                : undefined,
            actual_runtime_minutes:
              data.runtimeElapsedSeconds != null
                ? Math.round(Number(data.runtimeElapsedSeconds) / 60)
                : undefined,
          }}
          onClose={() => setShowDetailModal(false)}
        />
      )}

      {selectedAuditAssignmentId && (
        <OperationDetailModal
          assignmentId={selectedAuditAssignmentId}
          onClose={() => setSelectedAuditAssignmentId(null)}
        />
      )}

      {showRoutingFlowModal && data.nextQueuedOperation ? (
        <JobRoutingFlowModal
          isOpen={showRoutingFlowModal}
          onClose={() => setShowRoutingFlowModal(false)}
          jobId={data.parentJobId ?? data.jobId}
          title={data.title}
          subtitle={data.subtitle}
          qty={data.qty}
          nextQueuedOperation={data.nextQueuedOperation}
          onSelectAssignment={(assignmentId) => {
            setSelectedAuditAssignmentId(assignmentId);
          }}
        />
      ) : null}
    </>
  );
};
