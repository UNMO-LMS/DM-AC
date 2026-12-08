import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import { schedulingToastSuccess } from "../../lib/schedulingToast";
import type { ScheduleAssignment, ScheduleMachine, SchedulingCategory } from "../../types/scheduling.types";
import { filterMachinesByCategory, sortAssignmentsInColumn, sortMachines } from "../../lib/schedulingUtils";
import {
  buildReorderedIds,
  getReorderableAssignments,
  isAssignmentDraggable,
  machineAssignmentsFor,
  SCHEDULING_DRAG_MIME,
  wouldRequireBreakSetup,
  breakSetupPromptMessage,
  assignmentsRequiringBreak,
  breakProducedQtyLimit,
} from "../../lib/schedulingDragUtils";
import { schedulingService } from "../../api/schedulingService";
import { SchedulingMachineColumn } from "./SchedulingMachineColumn";
import { showSchedulingError } from "../../lib/schedulingErrors";
import { DragGhost } from "./DragGhost";
import { useDragDrop } from "./useDragDrop";
import { playSchedulingJobMovedSound } from "../../hooks/useSchedulingEventSounds";

interface Props {
  machines: ScheduleMachine[];
  assignments: ScheduleAssignment[];
  allAssignments?: ScheduleAssignment[];
  category: SchedulingCategory;
  onUnassign?: (id: number) => void;
  onMachineUpdated?: (machine: ScheduleMachine) => void;
  onAssignmentsChanged?: () => Promise<void>;
  onOptimisticReorder?: (machineId: number, orderedIds: number[]) => void;
  onOptimisticMoveToMachine?: (assignmentId: number, targetMachineId: number, beforeId: number | null) => void;
  onDragStateChange?: (dragging: boolean) => void;
  /** Live board / display mode — no drag, drop, or unassign. */
  readOnly?: boolean;
  /** When true, play move sound after successful drag/drop schedule change. */
  playMoveSoundOnDrop?: boolean;
  allJobsExpanded?: boolean | null;
}

export const SchedulingKanbanBoard: React.FC<Props> = ({
  machines,
  assignments,
  allAssignments = [],
  category,
  onUnassign,
  onMachineUpdated,
  onAssignmentsChanged,
  onOptimisticReorder,
  onOptimisticMoveToMachine,
  onDragStateChange,
  readOnly = false,
  playMoveSoundOnDrop = false,
  allJobsExpanded: propAllJobsExpanded,
}) => {
  const [internalExpanded] = useState<boolean | null>(null);
  const allJobsExpanded = propAllJobsExpanded !== undefined ? propAllJobsExpanded : internalExpanded;
  const [dropFlashId, setDropFlashId] = useState<number | null>(null);
  const [breakConfirming, setBreakConfirming] = useState(false);
  const dropFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (dropFlashTimerRef.current) clearTimeout(dropFlashTimerRef.current);
    };
  }, []);

  const flashDroppedCard = useCallback((assignmentId: number) => {
    setDropFlashId(assignmentId);
    if (dropFlashTimerRef.current) clearTimeout(dropFlashTimerRef.current);
    dropFlashTimerRef.current = setTimeout(() => setDropFlashId(null), 1600);
  }, []);

  // State for break-job confirm when placing above paused/in-progress
  const [breakSetupModalState, setBreakSetupModalState] = useState<{
    isOpen: boolean;
    assignmentId?: number;
    targetMachineId?: number;
    beforeId?: number | null;
    message?: string;
    producedQty: string;
    scrappedQty: string;
    totalQty?: number;
    /** Setup-only (no labor yet) — confirm only, no produced/scrapped fields. */
    setupOnly?: boolean;
  }>({ isOpen: false, producedQty: "", scrappedQty: "" });

  const openBreakSetupModal = useCallback(
    (opts: {
      assignmentId: number;
      targetMachineId: number;
      beforeId: number | null;
      message?: string;
      totalQty?: number;
      setupOnly?: boolean;
    }) => {
      const row = assignments.find((a) => a.id === opts.assignmentId);
      const baseline = Number(
        (row as any)?.baseline_produced_qty ??
          (row as any)?.produced_qty ??
          row?.job?.produced_qty ??
          0
      );
      setBreakSetupModalState({
        isOpen: true,
        assignmentId: opts.assignmentId,
        targetMachineId: opts.targetMachineId,
        beforeId: opts.beforeId,
        message: opts.message,
        producedQty: opts.setupOnly ? "" : baseline > 0 ? String(baseline) : "",
        scrappedQty: "",
        totalQty: opts.setupOnly ? 0 : opts.totalQty || 0,
        setupOnly: Boolean(opts.setupOnly),
      });
    },
    [assignments]
  );

  const visibleMachines = useMemo(() => {
    const byCategory = filterMachinesByCategory(machines, category).filter(
      (m) => m.isActive !== false && m.status !== "retired" && m.status !== "inactive"
    );
    // For subcontractors, only show vendors that actually have assignments on the board.
    // Empty machine/process columns are intentional (available capacity); empty
    // subcontractor columns are just noise.
    if (category === "subcontractor") {
      const assignedMachineIds = new Set(allAssignments.map((a) => a.machine_id));
      return sortMachines(byCategory.filter((m) => assignedMachineIds.has(m.id)));
    }
    return sortMachines(byCategory);
  }, [machines, category, allAssignments]);

  const handleDrop = useCallback(
    async (assignmentId: number, targetMachineId: number, beforeId: number | null) => {
      const dragged = assignments.find((a) => a.id === assignmentId);
      if (!dragged) return;

      if (!isAssignmentDraggable(dragged)) {
        toast.error("Completed or in-progress jobs cannot be moved");
        return;
      }

      const sourceMachineId = dragged.machine_id;
      const sourceAssignments = machineAssignmentsFor(assignments, sourceMachineId);
      const targetAssignments = machineAssignmentsFor(assignments, targetMachineId);

      const openBreakForOrder = (
        rows: typeof sourceAssignments,
        orderedIds: number[],
        hasInProgress: boolean,
        setupOnly: boolean
      ) => {
        openBreakSetupModal({
          assignmentId,
          targetMachineId,
          beforeId,
          message: breakSetupPromptMessage(hasInProgress, setupOnly),
          totalQty: setupOnly
            ? 0
            : breakProducedQtyLimit(assignmentsRequiringBreak(rows, orderedIds)),
          setupOnly,
        });
      };

      // Same-machine: if drop places pending above in-progress/paused, open Break Job immediately.
      if (sourceMachineId === targetMachineId) {
        const currentIds = getReorderableAssignments(sourceAssignments).map((a) => a.id);
        const orderedIds = buildReorderedIds(sourceAssignments, assignmentId, beforeId);
        if (currentIds.join(",") === orderedIds.join(",")) {
          return;
        }
        const breakCheck = wouldRequireBreakSetup(sourceAssignments, orderedIds);
        if (breakCheck.needsBreak) {
          openBreakForOrder(
            sourceAssignments,
            orderedIds,
            breakCheck.hasInProgress,
            breakCheck.setupOnly
          );
          return;
        }
      } else {
        // Cross-machine: preview insert on target queue for Break Job prompt.
        const previewIds = buildReorderedIds(targetAssignments, assignmentId, beforeId);
        // Dragged isn't on target yet — inject it into preview with its pending-like status.
        const previewRows = [
          ...targetAssignments.filter((a) => a.id !== assignmentId),
          { ...dragged, machine_id: targetMachineId },
        ];
        const breakCheck = wouldRequireBreakSetup(previewRows, previewIds);
        if (breakCheck.needsBreak) {
          openBreakForOrder(previewRows, previewIds, breakCheck.hasInProgress, breakCheck.setupOnly);
          return;
        }
      }

      const performDrop = async (overrideBreakSetup = false) => {
        try {
          if (sourceMachineId === targetMachineId) {
            const orderedIds = buildReorderedIds(sourceAssignments, assignmentId, beforeId);
            onOptimisticReorder?.(targetMachineId, orderedIds);
            flashDroppedCard(assignmentId);
            await schedulingService.reorderQueue(targetMachineId, orderedIds, overrideBreakSetup, 0, 0, assignmentId);
            schedulingToastSuccess("Queue priority updated");
          } else {
            onOptimisticMoveToMachine?.(assignmentId, targetMachineId, beforeId);
            flashDroppedCard(assignmentId);
            await schedulingService.updateAssignment(assignmentId, {
              machine_id: targetMachineId,
              scheduling_status: dragged.scheduling_status,
              insert_before_assignment_id: beforeId,
              override_break_setup: overrideBreakSetup,
            });
            schedulingToastSuccess("Job moved — ETA recalculated");
          }
          await onAssignmentsChanged?.();
          if (playMoveSoundOnDrop) playSchedulingJobMovedSound();
        } catch (err: unknown) {
          await onAssignmentsChanged?.();

          const errorData = (err as any)?.response?.data;
          if (errorData?.needs_break_setup) {
            const rows =
              sourceMachineId === targetMachineId ? sourceAssignments : targetAssignments;
            const orderedIds = buildReorderedIds(rows, assignmentId, beforeId);
            openBreakSetupModal({
              assignmentId,
              targetMachineId,
              beforeId,
              message: errorData.message,
              totalQty: breakProducedQtyLimit(assignmentsRequiringBreak(rows, orderedIds)),
            });
            return;
          }

          const message = errorData?.message;
          if (message?.includes("in progress")) {
            toast.error(message, { duration: 6000 });
          } else {
            showSchedulingError(err, "Failed to update schedule");
          }
        }
      };

      await performDrop();
    },
    [assignments, flashDroppedCard, onAssignmentsChanged, onOptimisticReorder, onOptimisticMoveToMachine, openBreakSetupModal, playMoveSoundOnDrop]
  );

  const confirmBreakSetupDrop = async () => {
    if (breakConfirming) return;
    const {
      assignmentId,
      targetMachineId,
      beforeId,
      producedQty,
      scrappedQty,
      totalQty,
      setupOnly,
    } = breakSetupModalState;
    if (!assignmentId || !targetMachineId) {
      toast.error("Could not find the job to move. Close this dialog and try the drop again.");
      return;
    }

    const dragged = assignments.find((a) => a.id === assignmentId);
    if (!dragged) {
      toast.error("That job is no longer on the board. Refresh and try again.");
      return;
    }

    const baseline = Number(
      (dragged as any)?.baseline_produced_qty ??
        (dragged as any)?.produced_qty ??
        dragged?.job?.produced_qty ??
        0
    );
    const pQty = setupOnly ? 0 : producedQty.trim() === "" ? baseline : Number(producedQty);
    const sQty = setupOnly ? 0 : scrappedQty.trim() === "" ? 0 : Number(scrappedQty);

    if (!setupOnly) {
      if (!Number.isFinite(pQty) || !Number.isFinite(sQty) || pQty < 0 || sQty < 0) {
        toast.error("Enter a produced and scrapped quantity of 0 or more.");
        return;
      }

      if (totalQty && pQty >= totalQty) {
        toast.error(
          `Produced quantity must be less than ${totalQty} for the job being paused. Mark that job completed instead.`
        );
        return;
      }
    }

    setBreakConfirming(true);

    const sourceMachineId = dragged.machine_id;
    const sourceAssignments = machineAssignmentsFor(assignments, sourceMachineId);

    try {
      if (sourceMachineId === targetMachineId) {
        const orderedIds = buildReorderedIds(sourceAssignments, assignmentId, beforeId || null);
        await schedulingService.reorderQueue(targetMachineId, orderedIds, true, pQty, sQty, assignmentId);
        schedulingToastSuccess("Queue priority updated");
      } else {
        await schedulingService.updateAssignment(assignmentId, {
          machine_id: targetMachineId,
          scheduling_status: dragged.scheduling_status,
          insert_before_assignment_id: beforeId || null,
          override_break_setup: true,
          producedQty: pQty,
          scrappedQty: sQty
        });
        toast.success("Job moved to new machine — ETA recalculated");
      }
      setBreakSetupModalState(prev => ({ ...prev, isOpen: false }));
      await onAssignmentsChanged?.();
      if (playMoveSoundOnDrop) playSchedulingJobMovedSound();
    } catch (err: unknown) {
      showSchedulingError(err, "Failed to break setup and update schedule");
      await onAssignmentsChanged?.();
    } finally {
      setBreakConfirming(false);
    }
  };

  const { dragState, dropTarget, beginDrag, draggingId } = useDragDrop({
    onDrop: readOnly ? async () => {} : handleDrop,
    onDragStateChange: readOnly ? undefined : onDragStateChange,
  });

  // Find assignment being dragged (for ghost label)
  const draggingAssignment = draggingId != null
    ? assignments.find((a) => a.id === draggingId)
    : null;

  if (!visibleMachines.length) {
    return (
      <div className="bg-white rounded-[24px] border border-gray-100 p-12 text-center text-gray-500">
        <p className="font-semibold text-gray-800 mb-1">No {category}s found</p>
        <p className="text-sm">Add resources from machine management or switch category.</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col min-h-0" style={{ userSelect: draggingId != null ? "none" : undefined }}>
      {draggingId != null && (
        <div className="px-1 pb-1 shrink-0">
          <p className="text-[11px] text-gray-500 animate-pulse">
            Drop in a column to move · hold near screen edges to scroll to more machines
          </p>
        </div>
      )}

      <div className="overflow-x-auto flex-1 min-h-0 pb-2 [scrollbar-width:thin] [scrollbar-color:rgba(156,163,175,0.4)_transparent] [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-gray-50/50 [&::-webkit-scrollbar-thumb]:bg-gray-300 hover:[&::-webkit-scrollbar-thumb]:bg-gray-400 [&::-webkit-scrollbar-thumb]:rounded-full">
        <div className="flex gap-3.5 min-w-min items-stretch h-full">
          {visibleMachines.map((machine) => (
            <SchedulingMachineColumn
              key={machine.id}
              machine={machine}
              assignments={sortAssignmentsInColumn(assignments.filter((a) => a.machine_id === machine.id))}
              allAssignments={allAssignments.length > 0 ? allAssignments : assignments}
              onUnassign={readOnly ? undefined : onUnassign}
              onMachineUpdated={readOnly ? undefined : onMachineUpdated}
              draggingId={readOnly ? null : draggingId}
              dropBeforeId={readOnly ? undefined : dropTarget?.machineId === machine.id ? dropTarget.beforeId : undefined}
              isDropColumnActive={!readOnly && dropTarget?.machineId === machine.id}
              machineId={machine.id}
              onPointerDownCard={readOnly ? undefined : beginDrag}
              onAssignmentsChanged={readOnly ? undefined : onAssignmentsChanged}
              onOptimisticReorder={readOnly ? undefined : onOptimisticReorder}
              onBreakSetupRequired={readOnly ? undefined : openBreakSetupModal}
              allJobsExpanded={allJobsExpanded}
              dropFlashId={dropFlashId}
            />
          ))}
        </div>
      </div>

      {/* Drag ghost — follows cursor via fixed positioning */}
      {dragState && (
        <DragGhost
          x={dragState.ghostX}
          y={dragState.ghostY}
          label={
            draggingAssignment?.item?.item_title ||
            draggingAssignment?.operation_name ||
            `Job #${draggingAssignment?.job_id ?? draggingId}`
          }
          jobId={draggingAssignment?.job_id}
          parentJobId={draggingAssignment?.parent_job_id}
          scheduleColorIndex={
            draggingAssignment?.schedule_color_index ??
            draggingAssignment?.job?.schedule_color_index
          }
        />
      )}

      {/* Break Job Modal — place above paused or in-progress */}
      {breakSetupModalState.isOpen && (() => {
        const targetMachine = machines.find((m) => m.id === breakSetupModalState.targetMachineId);
        const movingJob = assignments.find((a) => a.id === breakSetupModalState.assignmentId);
        const occupyingJob = assignments.find((a) =>
          breakSetupModalState.targetMachineId
            ? a.machine_id === breakSetupModalState.targetMachineId &&
              (a.scheduling_status === "running" ||
                a.scheduling_status === "setup_ready" ||
                a.scheduling_status === "paused")
            : false
        );

        return (
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs z-[9999] flex items-center justify-center p-4"
            onClick={() => {
              if (!breakConfirming) setBreakSetupModalState((prev) => ({ ...prev, isOpen: false }));
            }}
          >
            <div
              className="bg-white rounded-3xl shadow-2xl w-full max-w-md border border-gray-100 p-6 flex flex-col animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Warning Icon & Close */}
              <div className="flex items-start justify-between mb-2">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600 shadow-2xs">
                  <AlertTriangle className="w-6 h-6 text-amber-600" />
                </div>
                <button
                  type="button"
                  disabled={breakConfirming}
                  onClick={() => setBreakSetupModalState((prev) => ({ ...prev, isOpen: false }))}
                  className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Title & Message */}
              <div className="text-left mb-3">
                <h3 className="text-lg font-bold text-gray-900 tracking-tight">Break Job & Reprioritize</h3>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  {breakSetupModalState.message ||
                    (breakSetupModalState.setupOnly
                      ? "This will break the active setup on this machine so the incoming job can run ahead in the queue."
                      : "Pauses the currently occupying job and frees the machine so the incoming job can run above it.")}
                </p>
              </div>

              {/* Machine & Job Context Pill Box */}
              <div className="rounded-xl bg-gray-50/80 border border-gray-200/80 p-3 mb-4 space-y-1.5 text-xs text-left">
                {targetMachine && (
                  <div className="flex items-center justify-between text-gray-600">
                    <span className="font-medium">Target Machine:</span>
                    <strong className="text-gray-900 font-bold">{targetMachine.name}</strong>
                  </div>
                )}
                {movingJob && (
                  <div className="flex items-center justify-between text-gray-600">
                    <span className="font-medium">Job moving ahead:</span>
                    <span className="font-bold text-blue-700">
                      {movingJob.job?.job_number || `Job #${movingJob.job_id}`}
                    </span>
                  </div>
                )}
                {occupyingJob && occupyingJob.id !== movingJob?.id && (
                  <div className="flex items-center justify-between text-gray-600">
                    <span className="font-medium">Job to be broken/paused:</span>
                    <span className="font-bold text-[#A00000]">
                      {occupyingJob.job?.job_number || `Job #${occupyingJob.job_id}`}
                    </span>
                  </div>
                )}
              </div>

              {/* Produced / Scrapped Quantities (if not setup-only) */}
              {!breakSetupModalState.setupOnly && (
                <div className="space-y-3 mb-5 text-left">
                  {breakSetupModalState.totalQty ? (
                    <p className="text-[11px] text-gray-500">
                      Enter finished quantities for the job being paused (Max:{" "}
                      <strong>{breakSetupModalState.totalQty}</strong>).
                    </p>
                  ) : null}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wide mb-1">
                        Produced Qty
                      </label>
                      <input
                        type="number"
                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
                        value={breakSetupModalState.producedQty}
                        onChange={(e) =>
                          setBreakSetupModalState((prev) => ({ ...prev, producedQty: e.target.value }))
                        }
                        placeholder="0"
                        min="0"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wide mb-1">
                        Scrapped Qty
                      </label>
                      <input
                        type="number"
                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]"
                        value={breakSetupModalState.scrappedQty}
                        onChange={(e) =>
                          setBreakSetupModalState((prev) => ({ ...prev, scrappedQty: e.target.value }))
                        }
                        placeholder="0"
                        min="0"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  className="px-4 py-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                  onClick={() => setBreakSetupModalState((prev) => ({ ...prev, isOpen: false }))}
                  disabled={breakConfirming}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="px-5 py-2 bg-[#A00000] hover:bg-[#8B0000] text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm disabled:opacity-60 inline-flex items-center gap-1.5"
                  onClick={confirmBreakSetupDrop}
                  disabled={breakConfirming}
                  autoFocus={Boolean(breakSetupModalState.setupOnly)}
                >
                  {breakConfirming ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Breaking Job…</span>
                    </>
                  ) : (
                    <span>Confirm Break Job</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export { SCHEDULING_DRAG_MIME, isAssignmentDraggable };
