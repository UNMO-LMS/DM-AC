import { sendMailSafe } from "../config/mailer";
import { EmailTemplateService, NewTaskCreatedData } from "./emailTemplateService";
import { resolveListRecipients, writeEmailLog } from "./emailPolicy.service";

export interface ToolBreakageAlertData {
  jobId: number | string;
  jobNumber?: string;
  machineName?: string;
  operationName?: string;
  toolName: string;
  brokenQuantity: number;
  reporterName: string;
  reason?: string;
  userDecision: "stop" | "continue";
  isOutOfStock?: boolean;
}

export interface MachineProblemAlertData {
  jobId?: number | string;
  jobNumber?: string;
  machineName: string;
  operationName?: string;
  issueTitle: string;
  reporterName: string;
  notes?: string;
}

export interface ResolutionRequestAlertData {
  jobId: number | string;
  jobNumber?: string;
  machineName?: string;
  toolName?: string;
  reporterName: string;
  resolutionNotes?: string;
}

export class ShopFloorAlertNotificationService {
  /**
   * Broadcast shop floor alert email to admins & directors using the standard MRP email template.
   */
  private static async dispatchAlert(data: NewTaskCreatedData, subject: string) {
    try {
      const resolved = await resolveListRecipients("new_task");
      const recipients = resolved.to;
      if (recipients.length === 0) {
        await writeEmailLog({
          typeKey: "new_task",
          to: [],
          status: "skipped",
          skipReason: "no_recipients",
          subject,
        });
        return;
      }

      console.log(`[ShopFloorAlert] Sending "${subject}" to ${recipients.length} recipients.`);

      const emailPromises = recipients.map((email) => {
        const { html, attachments } = EmailTemplateService.buildNewTaskCreated({
          ...data,
          recipientEmail: email,
        });

        return sendMailSafe(
          {
            to: email,
            subject,
            html,
            attachments,
          },
          "new_task"
        );
      });

      await Promise.allSettled(emailPromises);
    } catch (err) {
      console.error("[ShopFloorAlert] Error dispatching alert email:", err);
    }
  }

  /**
   * Send Tool Breakage Notification
   */
  public static async sendToolBreakageNotification(info: ToolBreakageAlertData): Promise<void> {
    const jobRef = info.jobNumber ? `#${info.jobNumber}` : `#${info.jobId}`;
    const isStopped = info.userDecision === "stop";
    const statusText = isStopped ? "Halted & Paused" : "Continued with Backup";
    const subject = `[Shop Floor Alert] Tool Breakage on Job ${jobRef} – ${info.toolName} (${statusText})`;

    const descriptionParts: string[] = [
      `A tool breakage was recorded on the shop floor for Job ${jobRef}.`,
      `Tool: ${info.toolName} (Quantity: ${info.brokenQuantity})`,
      `Machine: ${info.machineName || "Assigned Machine"}`,
      `Operation: ${info.operationName || "Operation"}`,
      `Action Taken: ${isStopped ? "Process was stopped and paused" : "Process continued with backup tool"}`,
    ];

    if (info.reason) {
      descriptionParts.push(`Notes/Reason: "${info.reason}"`);
    }

    const payload: NewTaskCreatedData = {
      headerTitleLine1: "TOOL BREAKAGE",
      headerTitleLine2: isStopped ? "HALTED" : "REPORTED",
      headerSubtitle: isStopped
        ? "Operation halted and locked on shop floor awaiting replacement tool."
        : "Tool breakage reported. Operation continuing with backup tooling.",
      taskTitle: `Tool Breakage: ${info.toolName} (Qty ${info.brokenQuantity})`,
      assignedTo: info.machineName || "Shop Floor",
      department: "Manufacturing / Machining",
      priority: isStopped ? "Urgent" : "High",
      createdBy: info.reporterName || "Machinist",
      status: statusText,
      description: descriptionParts.join("\n"),
      relatedReferences: [
        {
          type: "Job",
          label: `Job ${jobRef}`,
          url: `/jobs/edit/${info.jobId}`,
        },
      ],
    };

    void this.dispatchAlert(payload, subject);
  }

  /**
   * Send Machine Problem Notification
   */
  public static async sendMachineProblemNotification(info: MachineProblemAlertData): Promise<void> {
    const jobRef = info.jobNumber ? `#${info.jobNumber}` : (info.jobId ? `#${info.jobId}` : "—");
    const subject = `[Shop Floor Alert] Machine Problem Reported – ${info.machineName}: ${info.issueTitle}`;

    const descriptionParts: string[] = [
      `A machine problem alert was reported on the shop floor.`,
      `Machine: ${info.machineName}`,
      `Issue: ${info.issueTitle}`,
    ];

    if (info.jobId) descriptionParts.push(`Active Job: ${jobRef}`);
    if (info.operationName) descriptionParts.push(`Operation: ${info.operationName}`);
    if (info.notes) descriptionParts.push(`Details: "${info.notes}"`);

    const payload: NewTaskCreatedData = {
      headerTitleLine1: "MACHINE PROBLEM",
      headerTitleLine2: "REPORTED",
      headerSubtitle: "Immediate attention required on machine equipment.",
      taskTitle: `Machine Problem: ${info.machineName} - ${info.issueTitle}`,
      assignedTo: info.machineName,
      department: "Maintenance & Machining",
      priority: "Urgent",
      createdBy: info.reporterName || "Machinist",
      status: "Problem Active",
      description: descriptionParts.join("\n"),
      relatedReferences: info.jobId
        ? [
            {
              type: "Job",
              label: `Job ${jobRef}`,
              url: `/jobs/edit/${info.jobId}`,
            },
          ]
        : [],
    };

    void this.dispatchAlert(payload, subject);
  }

  /**
   * Send Tool Resolution Approval Request
   */
  public static async sendResolutionRequestNotification(info: ResolutionRequestAlertData): Promise<void> {
    const jobRef = info.jobNumber ? `#${info.jobNumber}` : `#${info.jobId}`;
    const subject = `[Approval Required] Tool Breakage Resolution on Job ${jobRef}`;

    const descriptionParts: string[] = [
      `The machinist has marked the tool breakage issue as resolved on Job ${jobRef} (${info.machineName || "Machine"}).`,
      `Machinist: ${info.reporterName}`,
    ];
    if (info.toolName) descriptionParts.push(`Tool: ${info.toolName}`);
    if (info.resolutionNotes) descriptionParts.push(`Resolution Action: "${info.resolutionNotes}"`);
    descriptionParts.push(`An Admin approval is required to unlock and resume the operation.`);

    const payload: NewTaskCreatedData = {
      headerTitleLine1: "RESOLUTION APPROVAL",
      headerTitleLine2: "REQUIRED",
      headerSubtitle: "Machinist reported tool issue resolved. Admin approval required to unlock.",
      taskTitle: `Unlock Approval: Job ${jobRef} (${info.toolName || "Tool"})`,
      assignedTo: "Directors / Administrators",
      department: "Management / Approvals",
      priority: "High",
      createdBy: info.reporterName,
      status: "Pending Approval",
      description: descriptionParts.join("\n"),
      relatedReferences: [
        {
          type: "Job",
          label: `Job ${jobRef}`,
          url: `/jobs/edit/${info.jobId}`,
        },
      ],
    };

    void this.dispatchAlert(payload, subject);
  }

  /**
   * Send Setup Broken Notification
   */
  public static async sendSetupBrokenEmail(assignment: import("../entity/JobScheduleAssignment").JobScheduleAssignment): Promise<void> {
    const jobRef = assignment.job?.job_number ? `#${assignment.job.job_number}` : `#${assignment.job?.id || assignment.id}`;
    const subject = `[Shop Floor Alert] Setup Broken on Job ${jobRef}`;

    const descriptionParts: string[] = [
      `A machine setup was broken to accommodate a new priority job in the queue.`,
      `Machine: ${assignment.machine?.name || "Assigned Machine"}`,
      `The setup and estimated runtime costs for this job have been automatically doubled, as the setup must be completely rebuilt when the job resumes.`,
    ];

    const payload: NewTaskCreatedData = {
      headerTitleLine1: "SETUP",
      headerTitleLine2: "BROKEN",
      headerSubtitle: "Machinist tore down the setup for a paused job to start another.",
      taskTitle: `Setup Broken: Job ${jobRef}`,
      assignedTo: assignment.machine?.name || "Shop Floor",
      department: "Manufacturing / Machining",
      priority: "Medium",
      createdBy: "System / Admin Reorder",
      status: "Setup Broken",
      description: descriptionParts.join("\n"),
      relatedReferences: assignment.job?.id
        ? [
            {
              type: "Job",
              label: `Job ${jobRef}`,
              url: `/jobs/edit/${assignment.job.id}`,
            },
          ]
        : [],
    };

    void this.dispatchAlert(payload, subject);
  }
}
