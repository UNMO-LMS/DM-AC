import { useCallback, useEffect, useState } from "react";
import { machineService } from "../api/machineService";
import { schedulingService } from "../api/schedulingService";
import type { ScheduleAssignment, ScheduleMachine, SchedulingStats, UnassignedJob } from "../types/scheduling.types";

/** @param includeCompleted load completed cards too (Completed archive); live board skips them. */
export function useScheduling(includeCompleted = false) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [machines, setMachines] = useState<ScheduleMachine[]>([]);
  const [assignments, setAssignments] = useState<ScheduleAssignment[]>([]);
  const [subcontractAssignments, setSubcontractAssignments] = useState<ScheduleAssignment[]>([]);
  const [unassigned, setUnassigned] = useState<UnassignedJob[]>([]);

  const refetch = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    setError(null);
    try {
      const [m, a, sub, u] = await Promise.all([
        machineService.getAll(),
        schedulingService.getAssignments("machines", { activeOnly: !includeCompleted }),
        schedulingService.getAssignments("subcontractors"),
        schedulingService.getUnassignedJobs(),
      ]);
      setMachines(m);
      setAssignments(a.filter((x) => x.scheduling_status !== "cancelled"));
      setSubcontractAssignments(sub.filter((x) => x.scheduling_status !== "cancelled"));
      setUnassigned(u);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load scheduling data");
      if (!opts?.quiet) {
        setMachines([]);
        setAssignments([]);
        setSubcontractAssignments([]);
        setUnassigned([]);
      }
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  }, [includeCompleted]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const stats: SchedulingStats = {
    machines: machines.filter((m) => m.isActive !== false && m.status !== "retired" && m.status !== "inactive").length,
    assignments: assignments.length,
    running: assignments.filter((a) => a.scheduling_status === "running" || a.scheduling_status === "paused").length,
    unassigned: unassigned.length,
    overdue: assignments.filter((a) => a.is_overdue).length,
  };

  const patchMachine = useCallback((updated: ScheduleMachine) => {
    setMachines((prev) => prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
  }, []);

  const optimisticReorder = useCallback((_machineId: number, orderedIds: number[]) => {
    const idToPos = new Map<number, number>();
    orderedIds.forEach((id, idx) => idToPos.set(id, idx + 1));

    const reorderList = (list: ScheduleAssignment[]) => {
      const hasAny = list.some((a) => idToPos.has(a.id));
      if (!hasAny) return list;

      return list.map((a) => {
        const newPos = idToPos.get(a.id);
        if (newPos !== undefined) {
          return {
            ...a,
            queue_position: newPos,
            sequence_order: newPos,
          };
        }
        return a;
      });
    };

    setAssignments((prev) => reorderList(prev));
    setSubcontractAssignments((prev) => reorderList(prev));
  }, []);

  const optimisticMoveToMachine = useCallback((assignmentId: number, targetMachineId: number, beforeId: number | null) => {
    const moveInList = (list: ScheduleAssignment[]) => {
      const dragged = list.find((a) => a.id === assignmentId);
      if (!dragged) return list;

      const targetList = list.filter((a) => a.machine_id === targetMachineId && a.id !== assignmentId);
      targetList.sort((a, b) => {
        const aPos = a.queue_position ?? (a.sequence_order || 999999);
        const bPos = b.queue_position ?? (b.sequence_order || 999999);
        return aPos - bPos;
      });

      let insertIdx = beforeId == null ? targetList.length : targetList.findIndex((a) => a.id === beforeId);
      if (insertIdx === -1) insertIdx = targetList.length;

      const updatedDragged: ScheduleAssignment = {
        ...dragged,
        machine_id: targetMachineId,
      };

      targetList.splice(insertIdx, 0, updatedDragged);

      const targetPosMap = new Map<number, number>();
      targetList.forEach((a, idx) => targetPosMap.set(a.id, idx + 1));

      return list.map((a) => {
        if (a.id === assignmentId) {
          const pos = targetPosMap.get(a.id) ?? 1;
          return {
            ...updatedDragged,
            queue_position: pos,
            sequence_order: pos,
          };
        }
        if (a.machine_id === targetMachineId) {
          const pos = targetPosMap.get(a.id);
          if (pos !== undefined) {
            return {
              ...a,
              queue_position: pos,
              sequence_order: pos,
            };
          }
        }
        return a;
      });
    };

    setAssignments((prev) => moveInList(prev));
    setSubcontractAssignments((prev) => moveInList(prev));
  }, []);

  const optimisticUnassign = useCallback((assignmentId: number) => {
    setAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
    setSubcontractAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
  }, []);

  return {
    loading,
    error,
    machines,
    assignments,
    subcontractAssignments,
    unassigned,
    stats,
    refetch,
    patchMachine,
    optimisticReorder,
    optimisticMoveToMachine,
    optimisticUnassign,
  };
}
