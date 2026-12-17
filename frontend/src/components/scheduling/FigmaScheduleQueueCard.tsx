import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, ChevronUp, ExternalLink, Eye, Layers } from "lucide-react";
import type { ScheduleAssignment } from "../../types/scheduling.types";
import type { JobColorTheme } from "../../lib/entityColor";
import type { NextQueuedOpInfo } from "../../lib/schedulingBoardFilters";
import { formatPlannedDurationHours, foPlanAssumesApprovedLabel } from "../../lib/operationTimePlanDisplay";
import { OperationDetailModal } from "../shared/OperationDetailModal";
import { JobRoutingFlowModal } from "./JobRoutingFlowModal";

type Props = {
  assignment: ScheduleAssignment;
  jobTheme?: JobColorTheme;
  nextQueuedOperation?: NextQueuedOpInfo | null;
  progress?: number;
  displayStatus?: string;
  queueLocked?: boolean;
  canDrag?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onGripPointerDown?: (e: React.PointerEvent) => void;
  className?: string;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  isMachineBroken?: boolean;
  machineIssueTitle?: string | null;
  isFirstInColumn?: boolean;
  jobStatusIconSrc?: string;
  jobStatusIconLabel?: string;
};

export const FigmaScheduleQueueCard: React.FC<Props> = ({
  assignment,
  className = "",
  isExpanded = true,
  onToggleExpand,
  nextQueuedOperation,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
  isMachineBroken = false,
  machineIssueTitle: _machineIssueTitle,
  isFirstInColumn = false,
  jobStatusIconSrc,
  jobStatusIconLabel,
}) => {
  const navigate = useNavigate();
  const [detailAssignmentId, setDetailAssignmentId] = useState<number | null>(null);
  const [flowModalOpen, setFlowModalOpen] = useState(false);

  const totalOpCount = nextQueuedOperation?.totalOpCount ?? 1;
  const hasMultipleOps = totalOpCount > 1;

  // Job Label: e.g. "Job 456.2" or "Job 667.1"
  const rawJobNum =
    assignment.job?.job_number ||
    (assignment.parent_job_id != null ? `${assignment.parent_job_id}.${assignment.job_id}` : null) ||
    (assignment.job_id != null ? String(assignment.job_id) : "—");
  const jobLabel = rawJobNum.toLowerCase().startsWith("job") ? rawJobNum : `Job ${rawJobNum}`;

  // Status banner styling & text:
  const rawStatus = String(assignment.scheduling_status || "").toLowerCase();
  const isPaused = rawStatus.includes("paused");
  const isRunning = rawStatus === "running";
  const isSetupReady = rawStatus.includes("ready") || rawStatus === "setup_ready";
  const isCompleted = rawStatus === "completed";
  const isSetupPending =
    rawStatus.includes("pending") || rawStatus === "scheduled" || rawStatus === "setup_pending";

  // Tool Breakage Block detection
  const metaNotes = useMemo(() => {
    try {
      return assignment.notes ? JSON.parse(assignment.notes) : {};
    } catch {
      return {};
    }
  }, [assignment.notes]);

  const effectiveToolBlock =
    assignment.active_tool_breakage_block ||
    (assignment as any)?.activeToolBreakageBlock ||
    metaNotes._toolBreakageBlock ||
    (Array.isArray(metaNotes._toolBreakageBlocks)
      ? metaNotes._toolBreakageBlocks.find((b: any) => b?.isBlocked)
      : null) ||
    (metaNotes._toolBreakageAlert?.continuedRunning === false
      ? { ...metaNotes._toolBreakageAlert, isBlocked: true }
      : null);

  const isToolBlocked = Boolean(
    effectiveToolBlock?.isBlocked ||
      (assignment as any)?.is_tool_blocked ||
      String(assignment.display_status || "").toLowerCase().includes("halted · tool") ||
      String(assignment.display_status || "").toLowerCase().includes("tool breakage") ||
      (assignment as any)?.pause_reason === "tool_breakage"
  );

  // Machine Breakage Block detection (operation halted due to machine)
  const isAssignmentStoppedByMachine = Boolean(
    isMachineBroken &&
      (isRunning || isPaused || isSetupReady || isFirstInColumn)
  ) || Boolean(
    (assignment as any)?.pause_reason === "machine_breakdown" ||
      String(assignment.display_status || "").toLowerCase().includes("machine down") ||
      String(assignment.display_status || "").toLowerCase().includes("machine broken")
  );

  const isStoppedByBreakage = !isCompleted && (isToolBlocked || isAssignmentStoppedByMachine);

  let statusBg = "bg-[#94A3B8]";
  let statusText = "Setup Pending";

  if (isStoppedByBreakage) {
    statusBg = "bg-red-600";
    statusText = isToolBlocked ? "Halted · Tool Breakage" : "Halted · Machine Down";
  } else if (isPaused) {
    statusBg = "bg-[#F97316]";
    statusText = "Run Paused";
  } else if (isSetupReady) {
    statusBg = "bg-[#2563EB]";
    statusText = "Setup Ready";
  } else if (isRunning) {
    statusBg = "bg-[#22C55E]";
    statusText = "Running";
  } else if (isCompleted) {
    statusBg = "bg-[#16A34A]";
    statusText = "Completed";
  } else if (isSetupPending) {
    statusBg = "bg-[#94A3B8]";
    statusText = "Setup Pending";
  } else if (assignment.display_status) {
    statusText = assignment.display_status;
  }

  // Live status detail label (e.g. Active, Running, Paused, Pending, Halted)
  const liveStatusText = (() => {
    if (isStoppedByBreakage) return isToolBlocked ? "Halted (Tool Breakage)" : "Halted (Machine Down)";
    if (assignment.job?.status) {
      const s = String(assignment.job.status).trim();
      return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
    }
    if (isPaused) return "Paused";
    if (isRunning) return "Running";
    if (isSetupReady) return "Setup Ready";
    if (isCompleted) return "Completed";
    if (isSetupPending) return "Pending";
    if (assignment.display_status) return assignment.display_status;
    const s = String(assignment.scheduling_status || "").trim();
    if (!s) return "Active";
    return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ");
  })();

  // Elapsed time format (e.g. "00:07:30" or "00:00:00")
  const elapsedSecs = (assignment.runtime_elapsed_seconds || 0) + (assignment.setup_elapsed_seconds || 0);
  const formattedElapsed = `${String(Math.floor(elapsedSecs / 3600)).padStart(2, "0")}:${String(
    Math.floor((elapsedSecs % 3600) / 60)
  ).padStart(2, "0")}:${String(elapsedSecs % 60).padStart(2, "0")}`;

  const foPlanLabel = foPlanAssumesApprovedLabel(assignment);
  const formattedDuration = formatPlannedDurationHours(assignment);

  // Due Date (e.g. "25/10/2026")
  const rawDue = assignment.production_due_date || assignment.job?.latest_completion_date;
  let formattedDueDate = "—";
  if (rawDue) {
    const d = new Date(rawDue);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      formattedDueDate = `${day}/${month}/${year}`;
    }
  }

  // Sales Order (e.g. "667.1" or "SO-11085")
  const salesOrderNum =
    assignment.sales_order?.sales_order_number ||
    (assignment.sales_order?.id ? `SO-${assignment.sales_order.id}` : null) ||
    ((assignment.job as any)?.sales_order_number ? String((assignment.job as any).sales_order_number) : null) ||
    (assignment.job?.job_number ? assignment.job.job_number : null) ||
    (assignment.job_id != null ? `${assignment.job_id}` : "—");

  // Assigned Machinist
  const machinistName =
    assignment.active_operator_name ||
    assignment.responsible_user_name ||
    (assignment as any).activeOperatorName ||
    (assignment as any).responsibleUser?.fullName ||
    (assignment as any).operator_name ||
    (assignment as any).handoff_to_name ||
    (assignment as any).handoff_from_name ||
    "Unassigned";

  // Item Code and Subtitle/Description
  const rawItem = assignment.item || assignment.job?.item;
  const itemCode =
    rawItem?.item_title ||
    (rawItem as any)?.item_code ||
    (assignment as any).item_code ||
    assignment.machine_code ||
    "";
  const itemSubtitle =
    rawItem?.item_subtitle ||
    (rawItem as any)?.item_name ||
    assignment.operation_name ||
    "";

  return (
    <>
      <div
        onClick={() => setDetailAssignmentId(assignment.id)}
        className={`bg-white rounded-lg transition-all p-3 cursor-pointer select-none ${
          isStoppedByBreakage
            ? "border-2 border-red-500 animate-pulse"
            : "border border-gray-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:border-gray-300 hover:shadow-xs"
        } ${className}`}
      >
        {/* Line 1: Job Number, Flow button & Expand Toggle */}
        <div className="flex items-center justify-between gap-1.5 mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {jobStatusIconSrc ? (
              <img
                src={jobStatusIconSrc}
                alt=""
                title={jobStatusIconLabel || "Job status"}
                className="w-[18px] h-[18px] shrink-0 object-contain"
                draggable={false}
              />
            ) : null}
            <h4 className="text-[13px] font-bold text-gray-900 tracking-tight leading-tight truncate">
              {jobLabel}
            </h4>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {hasMultipleOps && (
              <button
                type="button"
                data-no-drag
                onClick={(e) => {
                  e.stopPropagation();
                  setFlowModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/90 transition-colors cursor-pointer select-none"
                title={`View full routing sequence (${totalOpCount} operations)`}
              >
                <Layers className="w-3 h-3 text-blue-600" />
                <span>Flow ({totalOpCount})</span>
              </button>
            )}

            {onToggleExpand && (
              <button
                type="button"
                data-no-drag
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand();
                }}
                className="p-0.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors cursor-pointer"
                title={isExpanded ? "Collapse job details" : "Expand job details"}
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Line 2: Status Banner (Exact Figma left-aligned bar) */}
        <div
          className={`w-full py-1 px-2.5 rounded-[3px] text-left text-[11px] font-bold text-white tracking-wide leading-tight mb-2 ${statusBg}`}
        >
          {statusText}
        </div>

        {/* Line 3: Time and Duration Row (Elapsed left, Duration bold right) */}
        <div className={`flex items-center justify-between text-[11px] leading-tight ${isExpanded ? "mb-2" : ""}`}>
          <span className="text-gray-400 font-normal tracking-wide">{formattedElapsed}</span>
          <span className="text-gray-900 font-bold">{formattedDuration}</span>
        </div>

        {/* Line 4-8: Details List (Visible when expanded) */}
        {isExpanded && (
          <div className="text-[11px] space-y-1 leading-snug pt-1 border-t border-gray-100/80">
            <div>
              <span className="text-gray-500 font-normal">Status: </span>
              <span className="text-gray-900 font-normal">{liveStatusText}</span>
            </div>

            {foPlanLabel ? (
              <div className="text-[10px] font-semibold text-amber-800 bg-amber-50/90 border border-amber-200/80 rounded px-2 py-1">
                {foPlanLabel}
              </div>
            ) : null}

            <div>
              <span className="text-gray-500 font-normal">Due </span>
              <span className="text-gray-900 font-normal">{formattedDueDate}</span>
            </div>

            <div>
              <span className="text-gray-500 font-normal">Sales Order: </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (assignment.sales_order?.id) {
                    navigate(`/sales-orders/edit/${assignment.sales_order.id}`);
                  } else {
                    navigate(`/sales-orders`);
                  }
                }}
                className="text-[#2563EB] hover:underline font-normal cursor-pointer"
              >
                {salesOrderNum}
              </button>
            </div>

            <div>
              <span className="text-gray-500 font-normal">Assigned Machinist: </span>
              <span className="text-gray-900 font-normal">{machinistName}</span>
            </div>

            <div className="truncate" title={itemCode && itemSubtitle ? `${itemCode}: ${itemSubtitle}` : itemCode || itemSubtitle}>
              <span className="text-gray-500 font-normal">Item </span>
              {itemCode ? (
                <span className="font-bold text-gray-900">{itemCode}</span>
              ) : null}
              {itemSubtitle ? (
                <span className="text-gray-700 font-normal">
                  {itemCode ? `: ${itemSubtitle}` : itemSubtitle}
                </span>
              ) : !itemCode ? (
                <span className="text-gray-400 font-normal">—</span>
              ) : null}
            </div>
          </div>
        )}

        {/* Bottom Action Row: Up/Down arrows to move upward and downward like in old design */}
        <div className="flex items-center justify-between pt-1.5 mt-1.5 border-t border-gray-100/90 text-gray-400 select-none">
          <div className="inline-flex items-center rounded border border-gray-200/90 bg-gray-50/70 overflow-hidden shadow-2xs">
            <button
              type="button"
              data-no-drag
              disabled={!canMoveUp}
              onClick={(e) => {
                e.stopPropagation();
                onMoveUp?.();
              }}
              className="p-1 text-gray-600 hover:text-gray-900 hover:bg-white disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors cursor-pointer"
              title={canMoveUp ? "Move upward in queue" : "Top of queue"}
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <div className="w-[1px] h-3 bg-gray-200" />
            <button
              type="button"
              data-no-drag
              disabled={!canMoveDown}
              onClick={(e) => {
                e.stopPropagation();
                onMoveDown?.();
              }}
              className="p-1 text-gray-600 hover:text-gray-900 hover:bg-white disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors cursor-pointer"
              title={canMoveDown ? "Move downward in queue" : "Bottom of queue"}
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-no-drag
              onClick={(e) => {
                e.stopPropagation();
                setDetailAssignmentId(assignment.id);
              }}
              className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
              title="View Operation Details"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-no-drag
              onClick={(e) => {
                e.stopPropagation();
                const targetJobId = assignment.parent_job_id || assignment.job_id;
                if (targetJobId) {
                  navigate(`/jobs/edit/${targetJobId}`);
                }
              }}
              className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
              title="Open Job"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {detailAssignmentId != null && (
        <OperationDetailModal
          assignmentId={detailAssignmentId}
          initialData={assignment}
          onClose={() => setDetailAssignmentId(null)}
        />
      )}

      {hasMultipleOps && nextQueuedOperation && (
        <JobRoutingFlowModal
          isOpen={flowModalOpen}
          onClose={() => setFlowModalOpen(false)}
          jobId={assignment.job_id ?? assignment.parent_job_id ?? rawJobNum}
          title={itemCode || assignment.operation_name || jobLabel}
          subtitle={itemSubtitle}
          qty={assignment.job?.ordered_qty || assignment.job?.produced_qty || (assignment as any).quantity}
          nextQueuedOperation={nextQueuedOperation}
          onSelectAssignment={(selectedId) => {
            setDetailAssignmentId(selectedId);
            setFlowModalOpen(false);
          }}
        />
      )}
    </>
  );
};
