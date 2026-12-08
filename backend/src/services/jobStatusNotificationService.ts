import { AppDataSource } from "../config/data-source";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { In } from "typeorm";
import { getResourceNotifyUserIds } from "./workflow/resourceTagAccess";
import { resolveJobDisplayRef } from "./workflow/jobDisplayRef";

/**
 * Job Status Notification Service
 * Sends notifications when job/assignment status changes.
 * Recipients: Admin, Director, and the responsible machinist (or machine resource owner).
 */
export class JobStatusNotificationService {
  /**
   * Get user IDs to notify for job status changes:
   * - All Admin and Director users (unless adminsOnly is false and we only want the machinist)
   * - The responsible machinist when set; otherwise the machine's notify recipient
   */
  static async getRecipientUserIds(
    machineId: number,
    options?: {
      responsibleUserId?: number | null;
      /** When true, only admin/director (used after machinist was already notified). */
      adminsOnly?: boolean;
    }
  ): Promise<number[]> {
    const userRepo = AppDataSource.getRepository(User);

    const adminDirector = await userRepo.find({
      where: { role: In(["admin", "director"]) },
      select: ["id"],
    });
    const adminDirectorIds = adminDirector.map((u) => u.id);
    if (options?.adminsOnly) {
      return adminDirectorIds;
    }

    const allIds = new Set<number>(adminDirectorIds);
    if (options?.responsibleUserId != null) {
      allIds.add(options.responsibleUserId);
    } else {
      const resourceIds = await getResourceNotifyUserIds(machineId);
      for (const id of resourceIds) allIds.add(id);
    }
    return Array.from(allIds);
  }

  /**
   * Broadcast job status change notification to relevant users
   */
  static async broadcastJobStatusChange(
    assignment: JobScheduleAssignment,
    newStatus: string,
    options?: {
      oldStatus?: string;
      message?: string;
      type?: string;
      icon?: string;
      /** Skip machinists — they were already notified elsewhere. */
      adminsOnly?: boolean;
    }
  ): Promise<void> {
    const machineId = assignment.machine?.id;
    if (!machineId) return;

    const displayRef = await resolveJobDisplayRef(assignment.job);
    const displayJobId =
      displayRef.productionJobId ||
      displayRef.operationJobId ||
      assignment.job?.parentJobId ||
      assignment.job?.id ||
      (assignment as any).job_id;
    const jobId = displayJobId;
    const machineName = assignment.machine?.name || "Machine";
    const itemTitle =
      assignment.job?.item?.itemTitle ??
      (assignment.job as any)?.job_notes?.match(/Operation:\s*(.+?)\s*\(/)?.[1] ??
      "Job";

    let message = options?.message;
    if (!message) {
      switch (newStatus) {
        case "setup_ready":
          message = `Job #${jobId} is ready for setup on ${machineName}.`;
          break;
        case "running":
          message = `Labor/runtime started for Job #${jobId} on ${machineName}.`;
          break;
        case "completed":
          message = `Operation finished for Job #${jobId} on ${machineName}. Please continue to the next operation.`;
          break;
        case "setup_complete":
          message = `Setup finished for Job #${jobId} on ${machineName}. Waiting for labor to start runtime.`;
          break;
        default:
          message = `Job #${jobId} status changed to ${newStatus} on ${machineName}.`;
      }
    } else {
      // If a message was provided with operation row ID, ensure it references the production job ID
      if (assignment.job?.id && assignment.job.id !== displayJobId) {
        message = message.replace(new RegExp(`Job #${assignment.job.id}\\b`, "g"), `Job #${displayJobId}`);
      }
      if (assignment.id && assignment.id !== displayJobId) {
        message = message.replace(new RegExp(`Job #${assignment.id}\\b`, "g"), `Job #${displayJobId}`);
      }
    }

    const type = options?.type || "job_status_change";
    const icon = options?.icon || "🔔";
    const responsibleUserId =
      assignment.responsibleUserId ??
      (assignment as any).responsible_user_id ??
      null;

    try {
      const userIds = await this.getRecipientUserIds(machineId, {
        responsibleUserId,
        adminsOnly: options?.adminsOnly,
      });
      if (userIds.length === 0) return;

      const notificationRepo = AppDataSource.getRepository(Notification);
      const notifications = userIds.map((userId) =>
        notificationRepo.create({
          userId,
          message,
          type,
          icon,
          meta: {
            assignmentId: assignment.id,
            jobId,
            operationJobId: assignment.job?.id || assignment.id,
            machineId,
            schedulingStatus: newStatus,
            machineName,
            itemTitle,
            actionUrl: `/app/jobs/edit/${jobId}?tab=routing`,
          },
        })
      );
      await notificationRepo.save(notifications);
      console.log(
        `[JobStatusNotification] Sent "${message}" to ${userIds.length} user(s)`
      );
    } catch (err: any) {
      console.error("[JobStatusNotification] Error:", err?.message);
    }
  }
}
