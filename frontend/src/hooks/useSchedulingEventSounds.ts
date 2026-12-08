import { useEffect, useRef } from "react";
import type { ScheduleAssignment } from "../types/scheduling.types";
import { playSchedulingSound, refreshSchedulingSoundPrefs } from "../lib/schedulingAudio";
import {
  buildSchedulingAssignmentsSnapshot,
  detectSchedulingSoundEvents,
  type SchedulingAssignmentsSnapshot,
} from "../lib/schedulingEventDetection";

/**
 * Plays scheduling sounds when assignment data changes (30s poll or manual refresh).
 * When `enabled` is false, events are not played and the baseline snapshot still advances (no queue).
 */
export function useSchedulingEventSounds(
  enabled: boolean,
  assignments: ScheduleAssignment[],
  subcontractAssignments: ScheduleAssignment[]
): void {
  const prevRef = useRef<SchedulingAssignmentsSnapshot | null>(null);
  const skipFirstRef = useRef(true);

  useEffect(() => {
    const combined = [...assignments, ...subcontractAssignments];
    const next = buildSchedulingAssignmentsSnapshot(combined);

    if (skipFirstRef.current) {
      skipFirstRef.current = false;
      prevRef.current = next;
      return;
    }

    const prev = prevRef.current;
    if (enabled && prev) {
      refreshSchedulingSoundPrefs();
      const events = detectSchedulingSoundEvents(prev, next);
      for (const event of events) {
        playSchedulingSound(event);
      }
    }

    prevRef.current = next;
  }, [enabled, assignments, subcontractAssignments]);
}

/** Immediate feedback after a user moves a job on the board (same refresh cycle may coalesce). */
export function playSchedulingJobMovedSound(): void {
  refreshSchedulingSoundPrefs();
  playSchedulingSound("job_moved");
}

export function playSchedulingOpCreatedSound(): void {
  refreshSchedulingSoundPrefs();
  playSchedulingSound("op_created");
}
