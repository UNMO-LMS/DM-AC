import React, { useEffect, useMemo, useRef } from "react";
import type { ScheduleAssignment } from "../../types/scheduling.types";
import { getJobThemeForAssignment, type JobColorTheme } from "../../lib/entityColor";
import { isSetupAwaitingLaborAssignment } from "../../lib/schedulingUtils";
import { computeScheduleLaborProgressPercent } from "../../lib/schedulingCardProgress";
import { isAssignmentDraggable, isAssignmentQueuePinned } from "../../lib/schedulingDragUtils";
import { findNextQueuedOperation } from "../../lib/schedulingBoardFilters";
import { resolveJobStatusIcon } from "../../lib/jobStatusIcon";
import { FigmaScheduleQueueCard } from "./FigmaScheduleQueueCard";
import { registerDropZone } from "./useDragDrop";

interface Props {
  assignment: ScheduleAssignment;
  allAssignments?: ScheduleAssignment[];
  onUnassign?: (id: number) => void;
  queueLocked?: boolean;
  queueLockedReason?: string | null;
  isDragging?: boolean;
  justDropped?: boolean;
  isDropBefore?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /** Called with (assignmentId, startX, startY) when user starts dragging */
  onPointerDown?: (assignmentId: number, startX: number, startY: number) => void;
  machineId: number;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  jobTheme?: JobColorTheme;
  isMachineBroken?: boolean;
  machineIssueTitle?: string | null;
  isFirstInColumn?: boolean;
}

function resolveAssignmentTheme(assignment: ScheduleAssignment, override?: JobColorTheme) {
  return override ?? getJobThemeForAssignment(assignment);
}

function dropRequiresBreakJob(assignment: ScheduleAssignment): boolean {
  if (assignment.is_setup_broken) return false;
  const status = String(assignment.scheduling_status || "").toLowerCase();
  if (status === "paused") return true;
  return isAssignmentQueuePinned(assignment);
}

export const SchedulingAssignmentCard: React.FC<Props> = ({
  assignment,
  allAssignments = [],
  queueLocked = false,
  isDragging = false,
  justDropped = false,
  isDropBefore = false,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
  onPointerDown,
  machineId,
  isExpanded,
  onToggleExpand,
  jobTheme,
  isMachineBroken = false,
  machineIssueTitle,
  isFirstInColumn = false,
}) => {
  const completed = String(assignment.scheduling_status || "").toLowerCase() === "completed";
  const canDrag = isAssignmentDraggable(assignment);
  const awaitingLabor = isSetupAwaitingLaborAssignment(assignment);
  const displayStatus = awaitingLabor ? "Setup Complete" : assignment.display_status;
  const progress = computeScheduleLaborProgressPercent(assignment);
  const showBreakDropHint = isDropBefore && !isDragging && dropRequiresBreakJob(assignment);

  const nextQueuedOperation = useMemo(() => {
    if (!allAssignments || allAssignments.length === 0) return null;
    return findNextQueuedOperation(assignment, allAssignments);
  }, [assignment, allAssignments]);

  const jobStatusIcon = useMemo(() => {
    if (!allAssignments?.length) return resolveJobStatusIcon([assignment], assignment);
    return resolveJobStatusIcon(allAssignments, assignment);
  }, [allAssignments, assignment]);

  // Register this card as a drop zone (drop BEFORE this card)
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!cardRef.current) return;
    return registerDropZone(cardRef.current, machineId, assignment.id);
  }, [machineId, assignment.id]);

  const handleGripPointerDown = (e: React.PointerEvent) => {
    if (!canDrag || !onPointerDown) return;
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onPointerDown(assignment.id, e.clientX, e.clientY);
  };

  const handleCardPointerDown = (e: React.PointerEvent) => {
    if (!canDrag || !onPointerDown) return;
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    // Don't drag if clicking buttons, links, or form controls
    if (target?.closest("button, a, input, textarea, select, [data-no-drag]")) return;
    onPointerDown(assignment.id, e.clientX, e.clientY);
  };

  return (
    <div
      ref={cardRef}
      onPointerDown={handleCardPointerDown}
      className={`relative transition-all duration-150 touch-none ${
        isDragging ? "opacity-30 scale-95 pointer-events-none" : ""
      }`}
    >
      {/* Drop-before indicator — Break Job when targeting in-progress/paused */}
      {isDropBefore && !isDragging && (
        <div className="absolute -top-1.5 left-2 right-2 z-10 flex items-center gap-2">
          <div
            className={`h-0.5 flex-1 rounded-full ${
              showBreakDropHint
                ? "bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.7)]"
                : "bg-[#A00000] shadow-[0_0_6px_#A00000]"
            }`}
          />
          {showBreakDropHint && (
            <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-amber-500 text-white shadow-sm">
              Break Job
            </span>
          )}
        </div>
      )}

      <FigmaScheduleQueueCard
        assignment={assignment}
        jobTheme={resolveAssignmentTheme(assignment, jobTheme)}
        className={justDropped ? "ring-2 ring-emerald-400 ring-offset-1 shadow-md animate-pulse" : ""}
        nextQueuedOperation={nextQueuedOperation}
        progress={progress}
        displayStatus={displayStatus}
        queueLocked={queueLocked}
        canDrag={canDrag}
        canMoveUp={canMoveUp && !completed}
        canMoveDown={canMoveDown && !completed}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
        onGripPointerDown={handleGripPointerDown}
        isExpanded={isExpanded}
        onToggleExpand={onToggleExpand}
        isMachineBroken={isMachineBroken}
        machineIssueTitle={machineIssueTitle}
        isFirstInColumn={isFirstInColumn}
        jobStatusIconSrc={jobStatusIcon.src}
        jobStatusIconLabel={jobStatusIcon.label}
      />
    </div>
  );
};
