import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import type { ScheduleAssignment, ScheduleMachine } from "../../types/scheduling.types";
import { ResolveMachineIssueConfirmModal } from "../shared/ResolveMachineIssueConfirmModal";
import { getMachineAvailability } from "../../lib/schedulingUtils";
import {
  canMoveQueueItem,
  getReorderableAssignments,
  isMachineQueueLocked,
  machineQueueLockedReason,
  wouldRequireBreakSetup,
  assignmentsRequiringBreak,
  breakProducedQtyLimit,
} from "../../lib/schedulingDragUtils";
import { machineService } from "../../api/machineService";
import { schedulingService } from "../../api/schedulingService";
import { SchedulingAssignmentCard } from "./SchedulingAssignmentCard";
import { registerDropZone } from "./useDragDrop";

interface Props {
  machine: ScheduleMachine;
  assignments: ScheduleAssignment[];
  allAssignments?: ScheduleAssignment[];
  onUnassign?: (id: number) => void;
  onMachineUpdated?: (machine: ScheduleMachine) => void;
  onAssignmentsChanged?: () => Promise<void>;
  onOptimisticReorder?: (machineId: number, orderedIds: number[]) => void;
  onBreakSetupRequired?: (opts: {
    assignmentId: number;
    targetMachineId: number;
    beforeId: number | null;
    message?: string;
    totalQty?: number;
    setupOnly?: boolean;
  }) => void;
  draggingId?: number | null;
  dropBeforeId?: number | null;
  isDropColumnActive?: boolean;
  machineId: number;
  onPointerDownCard?: (assignmentId: number, startX: number, startY: number) => void;
  allJobsExpanded?: boolean | null;
  dropFlashId?: number | null;
}

export const SchedulingMachineColumn: React.FC<Props> = ({
  machine,
  assignments,
  allAssignments = [],
  onUnassign,
  onMachineUpdated,
  onAssignmentsChanged,
  onOptimisticReorder,
  onBreakSetupRequired,
  draggingId = null,
  dropBeforeId,
  isDropColumnActive = false,
  machineId,
  onPointerDownCard,
  allJobsExpanded = null,
  dropFlashId = null,
}) => {
  const availability = getMachineAvailability(machine, assignments);
  const [jobExpandedState, setJobExpandedState] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (allJobsExpanded !== null) {
      setJobExpandedState({});
    }
  }, [allJobsExpanded]);
  const [resolvingBreak, setResolvingBreak] = useState(false);
  const [resolveConfirmOpen, setResolveConfirmOpen] = useState(false);
  const columnBodyRef = useRef<HTMLDivElement>(null);

  const activeIssue = machine.activeBreakdown || null;
  const isBroken = Boolean(activeIssue?.operationHalted) || availability.status === "broken";
  const hasMachineIssue = Boolean(activeIssue) || availability.status === "issue" || isBroken;
  const issueSeverity = activeIssue?.severity || (isBroken ? "critical" : "warning");
  const issueLabel =
    issueSeverity === "quality"
      ? "Quality Alert"
      : issueSeverity === "critical"
        ? activeIssue?.operationHalted
          ? "Machine Broken"
          : "Machine Down"
        : "Warning";

  // Register column body dropzone (drop at end of queue)
  useEffect(() => {
    if (!columnBodyRef.current) return;
    return registerDropZone(columnBodyRef.current, machineId, null);
  }, [machineId]);

  const handleResolveMachineBreak = async () => {
    setResolvingBreak(true);
    try {
      const title = activeIssue?.title || issueLabel;
      const res = await machineService.resolveBreakdown(machine.id, {
        resolutionNotes: `Machine issue "${title}" resolved from Scheduling board.`,
      });
      onMachineUpdated?.({
        ...machine,
        ...(res.machine || {}),
        activeBreakdown: null,
        availabilityStatus: "available",
        availabilityText: "Available",
      });
      toast.success(
        isBroken ? "Machine break resolved — machine unlocked." : "Machine issue marked as resolved."
      );
      setResolveConfirmOpen(false);
      await onAssignmentsChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to resolve machine issue");
    } finally {
      setResolvingBreak(false);
    }
  };

  const handleMoveQueueItem = async (assignmentId: number, direction: "up" | "down") => {
    const sorted = getReorderableAssignments(assignments);
    const idx = sorted.findIndex((a) => a.id === assignmentId);
    if (idx === -1) return;
    const newIdx = direction === "up" ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= sorted.length) return;

    const nextList = [...sorted];
    const [moved] = nextList.splice(idx, 1);
    nextList.splice(newIdx, 0, moved);
    const orderedIds = nextList.map((a) => a.id);

    const beforeId = newIdx + 1 < nextList.length ? nextList[newIdx + 1].id : null;

    const breakCheck = wouldRequireBreakSetup(assignments, orderedIds);
    if (breakCheck.needsBreak) {
      const targets = assignmentsRequiringBreak(assignments, orderedIds);
      onBreakSetupRequired?.({
        assignmentId,
        targetMachineId: machineId,
        beforeId,
        message: breakCheck.setupOnly
          ? "This will break the active setup on this machine so the incoming job can run ahead in the queue."
          : "Pauses the currently occupying job and frees the machine so the incoming job can run above it.",
        totalQty: breakProducedQtyLimit(targets),
        setupOnly: breakCheck.setupOnly,
      });
      return;
    }

    try {
      onOptimisticReorder?.(machineId, orderedIds);
      await schedulingService.reorderQueue(machineId, orderedIds, false, 0, 0, assignmentId);
      toast.success(direction === "up" ? "Moved up in queue" : "Moved down in queue");
      await onAssignmentsChanged?.();
    } catch (err: any) {
      await onAssignmentsChanged?.();
      const errorData = err?.response?.data;
      if (errorData?.needs_break_setup) {
        onBreakSetupRequired?.({
          assignmentId,
          targetMachineId: machineId,
          beforeId,
          message: errorData.message,
          totalQty: breakProducedQtyLimit(assignmentsRequiringBreak(assignments, orderedIds)),
        });
        return;
      }
      toast.error(errorData?.message || "Failed to update queue order");
    }
  };

  // Date line under machine name: e.g. "Tuesday, Oct 29, 2026"
  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date());
    } catch {
      return "Tuesday, Oct 29, 2026";
    }
  }, []);

  return (
    <div className="flex flex-col w-[245px] min-w-[230px] flex-1 max-w-[285px] shrink-0 h-full">
      {/* Column Header matching replica design */}
      <div className="pb-1 mb-2.5 border-b border-gray-900 shrink-0">
        <a
          href={`/app/scheduling/machines/${machine.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="block font-bold text-[13.5px] text-gray-900 truncate tracking-tight hover:text-[#A00000] hover:underline cursor-pointer min-w-0"
          title={`${machine.name} — machine details & assigned operators (opens in new tab)`}
        >
          {machine.name}
        </a>
        <div className="flex items-center justify-between text-[11.5px] text-gray-900 mt-0.5 font-bold select-none">
          <span>{formattedDate}</span>
          <span className="text-gray-900 text-xs font-bold">↓</span>
        </div>

        {/* Breakdown Alert (if any active machine issue) */}
        {hasMachineIssue && (
          <div className="mt-1 px-2 py-1 rounded border border-red-200 bg-red-50/90 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1 text-red-700 font-medium truncate">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-600" />
              <span className="truncate font-semibold">{issueLabel}</span>
            </div>
            <button
              type="button"
              disabled={resolvingBreak}
              onClick={() => setResolveConfirmOpen(true)}
              className="ml-1.5 px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold shrink-0 transition-colors cursor-pointer"
            >
              Resolve
            </button>
          </div>
        )}

        {/* Drop Indicator */}
        {isDropColumnActive && draggingId != null && (
          <div className="mt-1.5 h-1 rounded-full bg-[#A00000]/30 overflow-hidden">
            <div className="h-full bg-[#A00000] animate-pulse rounded-full" />
          </div>
        )}
      </div>

      <ResolveMachineIssueConfirmModal
        open={resolveConfirmOpen}
        submitting={resolvingBreak}
        issueTitle={activeIssue?.title}
        onNo={() => setResolveConfirmOpen(false)}
        onYes={() => void handleResolveMachineBreak()}
      />

      {/* Direct card stream */}
      <div
        ref={columnBodyRef}
        className="space-y-2.5 flex-1 overflow-y-auto pr-0.5 min-h-0 [scrollbar-width:thin] [scrollbar-color:rgba(156,163,175,0.3)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gray-200 hover:[&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full"
      >
        {assignments.length === 0 ? (
          <div
            className={`h-[185px] rounded-lg transition-all flex flex-col items-center justify-center ${
              isDropColumnActive && draggingId != null
                ? "border-2 border-dashed border-[#A00000]/40 bg-[#A00000]/5"
                : "border border-dashed border-gray-200/90 bg-gray-50/50"
            }`}
          >
            <p className="text-[11.5px] text-gray-400 font-medium">
              {isDropColumnActive && draggingId != null ? "Drop here to assign" : "No jobs scheduled"}
            </p>
          </div>
        ) : (
          assignments.map((a, idx) => {
            const queueLocked = isMachineQueueLocked(a, assignments);
            const isCardExpanded =
              jobExpandedState[a.id] !== undefined
                ? jobExpandedState[a.id]
                : allJobsExpanded !== false;

            return (
              <SchedulingAssignmentCard
                key={a.id}
                assignment={a}
                allAssignments={allAssignments.length > 0 ? allAssignments : assignments}
                queueLocked={queueLocked}
                queueLockedReason={machineQueueLockedReason(a, assignments)}
                onUnassign={onUnassign}
                isDragging={draggingId === a.id}
                justDropped={dropFlashId === a.id}
                isDropBefore={dropBeforeId === a.id}
                canMoveUp={canMoveQueueItem(assignments, a.id, "up")}
                canMoveDown={canMoveQueueItem(assignments, a.id, "down")}
                onMoveUp={() => void handleMoveQueueItem(a.id, "up")}
                onMoveDown={() => void handleMoveQueueItem(a.id, "down")}
                onPointerDown={onPointerDownCard}
                machineId={machineId}
                isExpanded={isCardExpanded}
                onToggleExpand={() =>
                  setJobExpandedState((prev) => ({
                    ...prev,
                    [a.id]: !isCardExpanded,
                  }))
                }
                isMachineBroken={isBroken}
                machineIssueTitle={activeIssue?.title || issueLabel}
                isFirstInColumn={idx === 0}
              />
            );
          })
        )}
      </div>
    </div>
  );
};
