import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { TaskQueueService } from "./taskQueueService";
import { TaskTimerService } from "./taskTimerService";
import { plannedSetupMinutesTotal } from "./foRunPieceCreditService";

const ACTIVE_STATUSES = new Set(["running", "setup_ready", "paused"]);
const QUEUED_STATUSES = new Set(["pending", "scheduled", "setup_pending"]);

/**
 * Recalculate scheduled start/end and estimated completion for a machine queue.
 * Running tasks keep live timer-based ETAs; pending tasks chain after the cursor.
 */
export class ScheduleEtaService {
  static async recalculateMachineQueueEtas(machineId: number): Promise<void> {
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const queue = await TaskQueueService.buildMachineQueue(machineId);
    let cursor = new Date();

    for (const assignment of queue) {
      const status = String(assignment.schedulingStatus || "").toLowerCase();
      if (status === "completed" || status === "cancelled") continue;

      if (ACTIVE_STATUSES.has(status)) {
        const eta = TaskTimerService.calculateTaskCompletionTime(assignment);
        if (eta) {
          assignment.estimatedCompletionTime = eta;
          await repo.save(assignment);
          if (eta.getTime() > cursor.getTime()) cursor = new Date(eta);
        }
        continue;
      }

      if (!QUEUED_STATUSES.has(status)) continue;

      const setupMin = plannedSetupMinutesTotal(assignment);
      const runtimeMin = assignment.estimatedRuntimeMinutes || 0;
      const totalMin = setupMin + runtimeMin;

      assignment.scheduledStartTime = new Date(cursor);
      const end = new Date(cursor.getTime() + totalMin * 60_000);
      assignment.scheduledEndTime = end;
      assignment.estimatedCompletionTime = end;
      await repo.save(assignment);
      cursor = end;
    }
  }
}
