import type { ScheduleAssignment, SchedulingCategory } from "../types/scheduling.types";
import { assignmentStatusSection } from "./schedulingUtils";

export interface SchedulingBoardFilterOptions {
  category: SchedulingCategory;
  showCompleted: boolean;
  /** Optional full combined pool (machine + subcontract) used to verify job-wide
   * completeness when checking across category boundaries. */
  allAssignments?: ScheduleAssignment[];
  /** When set, only completed jobs whose productionJobKey is in this set are returned.
   * Used to restrict the Completed archive to jobs that touched the active category. */
  categoryJobKeys?: Set<string>;
}

export function resolveOperationSequence(a: ScheduleAssignment): number {
  const fromField = Number(a.operation_sequence);
  if (Number.isFinite(fromField) && fromField > 0) return fromField;

  const notes = a.job?.job_notes || "";
  const seqMatch = notes.match(/Sequence:\s*(\d+)/i);
  if (seqMatch) return parseInt(seqMatch[1], 10);
  const opMatch = notes.match(/OP\s*(\d+)/i);
  if (opMatch) return parseInt(opMatch[1], 10);

  const jn = String(a.job?.job_number || "").trim();
  const dotted = jn.match(/^\d+\.([\d.]+)$/);
  if (dotted) return parseInt(dotted[1], 10);

  return 9999;
}

export function productionJobKey(a: ScheduleAssignment): string {
  return String(a.parent_job_id ?? a.item?.id ?? a.job_id);
}

function assignmentNotesMeta(a: ScheduleAssignment): Record<string, unknown> {
  const raw = a.notes;
  if (!raw) return {};
  try {
    return typeof raw === "string" ? JSON.parse(raw) : (raw as Record<string, unknown>);
  } catch {
    return {};
  }
}

/** Switched production batches get their own queue card (not folded into “one op per job”). */
export function isSwitchedProductionPartAssignment(a: ScheduleAssignment): boolean {
  if (a.production_part_id || a.is_switched_part) return true;
  const meta = assignmentNotesMeta(a);
  return Boolean(meta._switchedPart || meta._productionPartTag);
}

function boardCollapseGroupKey(a: ScheduleAssignment): string {
  if (isSwitchedProductionPartAssignment(a)) {
    return `switched_part_${a.production_part_id ?? a.id}`;
  }
  return productionJobKey(a);
}

export function isJobFullyCompleted(jobOps: ScheduleAssignment[]): boolean {
  if (!jobOps || jobOps.length === 0) return false;
  return jobOps.every((a) => isAssignmentArchiveComplete(a));
}

export function isAssignmentArchiveComplete(a: ScheduleAssignment): boolean {
  if (String(a.scheduling_status || "").toLowerCase() === "completed") return true;
  if (a.job?.is_fully_subcontracted || String(a.display_status || "").trim() === "Completed") {
    return String(a.display_status || "").trim() === "Completed";
  }
  return false;
}

function isRoutingLockedPending(a: ScheduleAssignment): boolean {
  if (!a.is_routing_locked) return false;
  const status = String(a.scheduling_status || "").toLowerCase();
  return ["pending", "scheduled", "setup_pending"].includes(status);
}

function pickCurrentOperationForGroup(group: ScheduleAssignment[]): ScheduleAssignment | null {
  if (group.length === 0) return null;
  if (group.length === 1) return group[0];

  const sorted = [...group].sort((a, b) => resolveOperationSequence(a) - resolveOperationSequence(b));
  const active = sorted.find((a) => assignmentStatusSection(a) === "in_progress");
  if (active) return active;

  const runnable = sorted.find(
    (a) => !isRoutingLockedPending(a) && assignmentStatusSection(a) !== "completed"
  );
  return runnable ?? sorted[0];
}

export interface JobOperationStepInfo {
  id: number;
  sequence: number;
  opCode: string;
  operationName: string;
  machineName: string;
  machineId?: number | null;
  schedulingStatus: string;
  displayStatus?: string;
  isCurrent: boolean;
  isCompleted: boolean;
  isToolBlocked?: boolean;
}

export interface NextQueuedOpInfo {
  totalOpCount: number;
  opSequenceIndex: number;
  opCode: string;
  nextOpCode?: string;
  nextOperationName?: string | null;
  targetMachineName?: string | null;
  targetMachineId?: number | null;
  isFinalOp: boolean;
  isAllCompleted: boolean;
  allJobOperations: JobOperationStepInfo[];
}

export function findNextQueuedOperation(
  current: ScheduleAssignment,
  allAssignments: ScheduleAssignment[]
): NextQueuedOpInfo {
  const jobKey = productionJobKey(current);
  const jobOps = allAssignments.filter((a) => productionJobKey(a) === jobKey);

  const sortedOps = [...jobOps].sort((a, b) => resolveOperationSequence(a) - resolveOperationSequence(b));
  const totalOpCount = Math.max(sortedOps.length, 1);
  const isAllCompleted = isJobFullyCompleted(jobOps);

  const currentIdx = sortedOps.findIndex((a) => a.id === current.id);
  const currentSeq = resolveOperationSequence(current);
  const opSequenceIndex = currentIdx >= 0 ? currentIdx + 1 : currentSeq < 9999 ? currentSeq : 1;

  const parentId = current.parent_job_id ?? current.job_id;
  const currentOpCode = `${parentId}.${opSequenceIndex}`;

  const allJobOperations: JobOperationStepInfo[] = sortedOps.map((op, idx) => {
    const seq = resolveOperationSequence(op);
    const seqIdx = seq < 9999 ? seq : idx + 1;
    const isCompleted = String(op.scheduling_status || "").toLowerCase() === "completed";
    const isToolBlocked = Boolean(op.active_tool_breakage_block?.isBlocked);
    return {
      id: op.id,
      sequence: seqIdx,
      opCode: `${parentId}.${seqIdx}`,
      operationName: op.operation_name || `OP ${seqIdx}`,
      machineName: op.machine_name || "Unassigned",
      machineId: op.machine_id,
      schedulingStatus: String(op.scheduling_status || "pending"),
      displayStatus: op.display_status,
      isCurrent: op.id === current.id,
      isCompleted,
      isToolBlocked,
    };
  });

  const nextAssignment = currentIdx >= 0 && currentIdx < sortedOps.length - 1 ? sortedOps[currentIdx + 1] : null;

  if (!nextAssignment || isAllCompleted) {
    return {
      totalOpCount,
      opSequenceIndex,
      opCode: currentOpCode,
      isFinalOp: true,
      isAllCompleted,
      allJobOperations,
    };
  }

  const nextSeq = resolveOperationSequence(nextAssignment);
  const nextIdx = currentIdx >= 0 ? currentIdx + 2 : nextSeq < 9999 ? nextSeq : opSequenceIndex + 1;
  const nextOpCode = `${parentId}.${nextIdx}`;

  return {
    totalOpCount,
    opSequenceIndex,
    opCode: currentOpCode,
    nextOpCode,
    nextOperationName: nextAssignment.operation_name || `OP ${nextIdx}`,
    targetMachineName: nextAssignment.machine_name || null,
    targetMachineId: nextAssignment.machine_id || null,
    isFinalOp: false,
    isAllCompleted: false,
    allJobOperations,
  };
}

/** Hide future routing-locked ops; one current active op per production job across machines on the main board. */
export function shouldShowOnSchedulingBoard(
  assignment: ScheduleAssignment,
  options: SchedulingBoardFilterOptions
): boolean {
  const filtered = filterAssignmentsForSchedulingBoard([assignment], options);
  return filtered.some((a) => a.id === assignment.id);
}

export function filterAssignmentsForSchedulingBoard(
  assignments: ScheduleAssignment[],
  options: SchedulingBoardFilterOptions
): ScheduleAssignment[] {
  const allJobGroups = new Map<string, ScheduleAssignment[]>();
  for (const a of assignments) {
    const key = productionJobKey(a);
    if (!allJobGroups.has(key)) allJobGroups.set(key, []);
    allJobGroups.get(key)!.push(a);
  }

  if (options.showCompleted) {
    // Show ONLY jobs whose operations are 100% completed as a single unified card.
    // Use the full combined pool (if provided) so mixed-category jobs (machine + subcontract
    // ops) are correctly identified as fully complete.
    const fullPool = options.allAssignments ?? assignments;
    const fullJobGroups = new Map<string, ScheduleAssignment[]>();
    for (const a of fullPool) {
      const key = productionJobKey(a);
      if (!fullJobGroups.has(key)) fullJobGroups.set(key, []);
      fullJobGroups.get(key)!.push(a);
    }

    const completedResults: ScheduleAssignment[] = [];
    for (const [key, group] of allJobGroups.entries()) {
      // Only include jobs that touched the active category (when restricted)
      if (options.categoryJobKeys && !options.categoryJobKeys.has(key)) continue;
      // Check completeness against the full routing chain, not just this category's ops
      const fullGroup = fullJobGroups.get(key) ?? group;
      if (fullGroup.some((a) => isAssignmentArchiveComplete(a))) {
        const sorted = [...group].sort((a, b) => resolveOperationSequence(b) - resolveOperationSequence(a));
        completedResults.push(sorted[0]);
      }
    }
    return completedResults;
  }

  const active = assignments.filter((a) => {
    if (assignmentStatusSection(a) === "completed") return false;
    if (
      options.category !== "subcontractor" &&
      isRoutingLockedPending(a) &&
      !isSwitchedProductionPartAssignment(a)
    ) {
      return false;
    }
    return true;
  });

  if (options.category === "subcontractor") {
    return active.filter((a) => {
      const ds = String(a.display_status || "").trim();
      return ds !== "Completed" && ds !== "Cancelled";
    });
  }

  const switchedPartCards = active.filter(isSwitchedProductionPartAssignment);
  const collapsible = active.filter((a) => !isSwitchedProductionPartAssignment(a));

  const activeGroups = new Map<string, ScheduleAssignment[]>();
  for (const a of collapsible) {
    const key = boardCollapseGroupKey(a);
    if (!activeGroups.has(key)) activeGroups.set(key, []);
    activeGroups.get(key)!.push(a);
  }

  const result: ScheduleAssignment[] = [];
  for (const group of activeGroups.values()) {
    const picked = pickCurrentOperationForGroup(group);
    if (picked) result.push(picked);
  }
  return [...result, ...switchedPartCards];
}
