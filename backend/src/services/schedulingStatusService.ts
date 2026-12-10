import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { User } from "../entity/User";
import { JobCompletionService } from "./jobCompletionService";
import { JobStatusSyncService } from "./jobStatusSyncService";
import { In } from "typeorm";

/**
 * Scheduling Status Service
 * Handles automatic status progression for job assignments based on elapsed time
 * Respects user preferences for auto vs manual status changes
 */
export class SchedulingStatusService {
  /**
   * Check all active assignments and update statuses automatically
   * Called by background worker every minute
   */
  static async checkAndUpdateStatuses(): Promise<{
    updated: number;
    notifications: Array<{ type: string; assignmentId: number; message: string }>;
  }> {
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const userRepo = AppDataSource.getRepository(User);

    const now = new Date();
    let updatedCount = 0;
    const notifications: Array<{ type: string; assignmentId: number; message: string }> = [];

    try {
      // Get all active assignments (not completed or cancelled)
      const activeAssignments = await assignmentRepo
        .createQueryBuilder("assignment")
        .leftJoinAndSelect("assignment.job", "job")
        .leftJoinAndSelect("assignment.machine", "machine")
        .where("assignment.scheduling_status NOT IN (:...statuses)", {
          statuses: ["completed", "cancelled"],
        })
        .getMany();

      console.log(`[SchedulingStatus] Checking ${activeAssignments.length} active assignments`);

      for (const assignment of activeAssignments) {
        try {
          // Get user preference for auto status change
          const assignedBy = assignment.assignedBy;
          let autoStatusEnabled = true; // Default to true

          if (assignedBy) {
            const user = await userRepo.findOne({ where: { id: assignedBy } });
            if (user) {
              autoStatusEnabled = user.autoStatusChange !== false; // Default to true if null
            }
          }

          // Skip if user has disabled auto status changes
          if (!autoStatusEnabled) {
            continue;
          }

          const statusUpdate = await this.checkAssignmentStatus(assignment, now);

          if (statusUpdate.shouldUpdate && statusUpdate.newStatus) {
            await this.updateStatus(
              assignment.id,
              statusUpdate.newStatus,
              statusUpdate.actualStartTime,
              statusUpdate.actualOperationStartTime
            );
            updatedCount++;

            // Add notification if status changed
            if (statusUpdate.notification) {
              notifications.push({
                type: statusUpdate.notificationType || "status-changed",
                assignmentId: assignment.id,
                message: statusUpdate.notification,
              });
            }

            console.log(
              `[SchedulingStatus] Updated assignment ${assignment.id}: ${assignment.schedulingStatus} → ${statusUpdate.newStatus}`
            );
          }
        } catch (err: any) {
          console.error(`[SchedulingStatus] Error processing assignment ${assignment.id}:`, err);
        }
      }

      console.log(`[SchedulingStatus] Updated ${updatedCount} assignment(s)`);
      return { updated: updatedCount, notifications };
    } catch (err: any) {
      console.error("[SchedulingStatus] Error checking statuses:", err);
      return { updated: 0, notifications: [] };
    }
  }

  /**
   * Check if an assignment's status should be updated based on elapsed time
   */
  private static async checkAssignmentStatus(
    assignment: JobScheduleAssignment,
    now: Date
  ): Promise<{
    shouldUpdate: boolean;
    newStatus?: string;
    actualStartTime?: Date;
    actualOperationStartTime?: Date;
    notification?: string;
    notificationType?: string;
  }> {
    const status = assignment.schedulingStatus;
    const setupTimeMinutes = assignment.setupTimeMinutes || 0;
    const runtimeMinutes = assignment.estimatedRuntimeMinutes || 0;

    // Status progression: pending → setup_ready → running → completed
    // IMPORTANT: Tasks do NOT auto-transition. Machinists must explicitly start setup and runtime.
    // - pending → setup_ready: Only when machinist clicks "Start" (handled by TaskCompletionService.startNextTask)
    // - setup_ready → running: Only when machinist confirms "Start Runtime" (handled by TaskCompletionService.finishSetupAndStartRuntime)
    // - running → completed: Auto when runtime elapses (below)

    // Case 1: REMOVED - pending → setup_ready. Tasks stay in pending until machinist starts.

    // Case 2: REMOVED - setup_ready → running. When setup time completes, machinist must confirm "Do you want to start runtime?"

    // Case 3: running → completed (when runtime completes)
    if (status === "running") {
      const operationStartTime =
        assignment.actualOperationStartTime || assignment.actualSetupStartTime || assignment.scheduledStartTime;
      if (operationStartTime && runtimeMinutes > 0) {
        const operationEndTime = new Date(operationStartTime.getTime() + runtimeMinutes * 60000);
        if (now >= operationEndTime) {
          return {
            shouldUpdate: true,
            newStatus: "completed",
            notification: `Operation completed for assignment ${assignment.id}`,
            notificationType: "operation-complete",
          };
        }
      } else if (runtimeMinutes === 0) {
        // No runtime - immediately complete (edge case)
        return {
          shouldUpdate: true,
          newStatus: "completed",
          notification: `Assignment ${assignment.id} completed`,
          notificationType: "assignment-complete",
        };
      }
    }

    return { shouldUpdate: false };
  }

  /**
   * Update assignment status and record actual start times
   */
  static async updateStatus(
    assignmentId: number,
    newStatus: string,
    actualSetupStartTime?: Date,
    actualOperationStartTime?: Date
  ): Promise<void> {
    const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

    const assignment = await assignmentRepo.findOne({ where: { id: assignmentId } });
    if (!assignment) {
      throw new Error(`Assignment ${assignmentId} not found`);
    }

    // Update status
    assignment.schedulingStatus = newStatus as any;

    // Record actual start times
    if (actualSetupStartTime && !assignment.actualSetupStartTime) {
      assignment.actualSetupStartTime = actualSetupStartTime;
    }

    if (actualOperationStartTime && !assignment.actualOperationStartTime) {
      assignment.actualOperationStartTime = actualOperationStartTime;
    }

    // Record actual end time if completing
    if (newStatus === "completed" && !assignment.actualEndTime) {
      assignment.actualEndTime = new Date();
    }

    await assignmentRepo.save(assignment);

    // Sync operation job status with assignment status
    await JobStatusSyncService.syncOperationStatus(assignment.job.id, newStatus);

    // If completed, check parent job completion
    if (newStatus === "completed") {
      await this.syncWithParentJob(assignment.job.id);
      
      // Check if all operations are complete and trigger alarm
      const syncResult = await this.checkParentJobCompletion(assignment.job.id);
      if (syncResult.allComplete && syncResult.parentJobId) {
        await JobCompletionService.checkAndTriggerCompletionAlarm(syncResult.parentJobId);
      }
    }
  }

  /**
   * Check parent job completion status
   */
  private static async checkParentJobCompletion(operationJobId: number): Promise<{
    allComplete: boolean;
    parentJobId: number | null;
  }> {
    try {
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

      const operationJob = await jobRepo.findOne({
        where: { id: operationJobId },
        relations: ["item"],
      });

      if (!operationJob || !operationJob.item?.id) {
        return { allComplete: false, parentJobId: null };
      }

      const allJobsForItem = await jobRepo.find({
        where: { item: { id: operationJob.item.id } },
      });

      const parentJob = allJobsForItem.find((j) => j.job_type === "Production" || !(j as any).parent_job_id);
      if (!parentJob) {
        return { allComplete: false, parentJobId: null };
      }

      const operationJobs = allJobsForItem.filter(
        (j) => j.job_type === "Scheduling" || !!(j as any).parent_job_id || j.job_notes?.includes("Operation:")
      );

      if (operationJobs.length === 0) {
        return { allComplete: false, parentJobId: parentJob.id };
      }

      const operationJobIds = operationJobs.map((j) => j.id);
      const allAssignments = await assignmentRepo.find({
        where: { job: { id: In(operationJobIds) } },
      });

      const allCompleted =
        allAssignments.length > 0 &&
        allAssignments.every((a) => a.schedulingStatus === "completed" || a.schedulingStatus === "cancelled");

      return { allComplete: allCompleted, parentJobId: parentJob.id };
    } catch (err: any) {
      console.error(`[SchedulingStatus] Error checking parent job completion:`, err);
      return { allComplete: false, parentJobId: null };
    }
  }

  /**
   * Sync assignment status with parent Production Job
   * When operation completes, check if all operations are done
   */
  private static async syncWithParentJob(operationJobId: number): Promise<void> {
    try {
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

      // Get the operation job
      const operationJob = await jobRepo.findOne({
        where: { id: operationJobId },
        relations: ["item"],
      });

      if (!operationJob || !operationJob.item?.id) {
        return;
      }

      // Check if this is an operation job
      const isOp = operationJob.job_type === "Scheduling" || !!(operationJob as any).parent_job_id || operationJob.job_notes?.includes("Operation:");
      if (!isOp) {
        return; // Not an operation job, skip sync
      }

      // Find parent Production Job
      const allJobsForItem = await jobRepo.find({
        where: { item: { id: operationJob.item.id } },
      });

      const parentJob = allJobsForItem.find((j) => j.job_type === "Production" || !(j as any).parent_job_id);

      if (!parentJob) {
        return; // No parent job found
      }

      // Check if all operations are completed
      const operationJobs = allJobsForItem.filter(
        (j) => j.job_type === "Scheduling" || !!(j as any).parent_job_id || j.job_notes?.includes("Operation:")
      );

      // Get assignments for all operation jobs
      const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
      const operationJobIds = operationJobs.map((j) => j.id);
      const allAssignments = await assignmentRepo.find({
        where: { job: { id: In(operationJobIds) } },
      });

      const allCompleted = allAssignments.every(
        (a) => a.schedulingStatus === "completed" || a.schedulingStatus === "cancelled"
      );

      if (allCompleted && operationJobs.length > 0) {
        console.log(
          `[SchedulingStatus] All operations completed for parent job ${parentJob.id}. Triggering completion check.`
        );
        // This will be handled by JobCompletionService
        // For now, just log it
      }
    } catch (err: any) {
      console.error(`[SchedulingStatus] Error syncing with parent job:`, err);
    }
  }

  /**
   * Calculate time remaining for setup phase
   */
  static calculateSetupTimeRemaining(assignment: JobScheduleAssignment): number | null {
    if (assignment.schedulingStatus !== "setup_ready") {
      return null;
    }

    const setupStartTime = assignment.actualSetupStartTime || assignment.scheduledStartTime;
    if (!setupStartTime || !assignment.setupTimeMinutes) {
      return null;
    }

    const setupEndTime = new Date(setupStartTime.getTime() + assignment.setupTimeMinutes * 60000);
    const now = new Date();
    const remaining = setupEndTime.getTime() - now.getTime();

    return Math.max(0, remaining);
  }

  /**
   * Calculate time remaining for operation phase
   */
  static calculateOperationTimeRemaining(assignment: JobScheduleAssignment): number | null {
    if (assignment.schedulingStatus !== "running") {
      return null;
    }

    const operationStartTime =
      assignment.actualOperationStartTime || assignment.actualSetupStartTime || assignment.scheduledStartTime;
    if (!operationStartTime || !assignment.estimatedRuntimeMinutes) {
      return null;
    }

    const operationEndTime = new Date(operationStartTime.getTime() + assignment.estimatedRuntimeMinutes * 60000);
    const now = new Date();
    const remaining = operationEndTime.getTime() - now.getTime();

    return Math.max(0, remaining);
  }

  /**
   * Check if task end warning should be shown (10 minutes before)
   */
  static shouldShowTaskEndWarning(assignment: JobScheduleAssignment): boolean {
    const timeRemaining = this.calculateOperationTimeRemaining(assignment);
    if (timeRemaining === null) return false;

    // 10 minutes = 600000 milliseconds
    return timeRemaining <= 600000 && timeRemaining > 120000; // Between 10 min and 2 min
  }

  /**
   * Check if task end alarm should be shown (2 minutes before)
   */
  static shouldShowTaskEndAlarm(assignment: JobScheduleAssignment): boolean {
    const timeRemaining = this.calculateOperationTimeRemaining(assignment);
    if (timeRemaining === null) return false;

    // 2 minutes = 120000 milliseconds
    return timeRemaining <= 120000 && timeRemaining > 0;
  }
}
