import type { ScheduleAssignment } from "../types/scheduling.types";
import type { SchedulingSoundEvent } from "./schedulingSoundPreferences";

export type SchedulingAssignmentsSnapshot = {
  byId: Map<
    number,
    { status: string; jobKey: string; seq: number; machineId: number; queuePosition: number | null }
  >;
  ids: Set<number>;
};

export function buildSchedulingAssignmentsSnapshot(
  assignments: ScheduleAssignment[]
): SchedulingAssignmentsSnapshot {
  const byId = new Map<
    number,
    { status: string; jobKey: string; seq: number; machineId: number; queuePosition: number | null }
  >();
  const ids = new Set<number>();

  for (const a of assignments) {
    const status = String(a.scheduling_status || "").toLowerCase();
    if (status === "cancelled") continue;
    const jobKey = String(a.parent_job_id ?? a.job_id);
    const seq = Number(a.operation_sequence) || 0;
    byId.set(a.id, {
      status,
      jobKey,
      seq,
      machineId: a.machine_id,
      queuePosition: a.queue_position ?? null,
    });
    ids.add(a.id);
  }

  return { byId, ids };
}

/** Detect op created, op completed, and job moved between poll snapshots. */
export function detectSchedulingSoundEvents(
  prev: SchedulingAssignmentsSnapshot | null,
  next: SchedulingAssignmentsSnapshot
): SchedulingSoundEvent[] {
  if (!prev) return [];

  const out: SchedulingSoundEvent[] = [];

  for (const id of next.ids) {
    if (!prev.ids.has(id)) {
      out.push("op_created");
    }
  }

  for (const id of next.ids) {
    const prevRow = prev.byId.get(id);
    const nextRow = next.byId.get(id);
    if (!prevRow || !nextRow) continue;

    if (prevRow.status !== "completed" && nextRow.status === "completed") {
      out.push("op_completed");
    }

    if (prevRow.machineId !== nextRow.machineId) {
      out.push("job_moved");
      continue;
    }

    const prevQ = prevRow.queuePosition ?? -1;
    const nextQ = nextRow.queuePosition ?? -1;
    if (prevQ !== nextQ && prevQ >= 0 && nextQ >= 0) {
      out.push("job_moved");
    }
  }

  return out;
}
