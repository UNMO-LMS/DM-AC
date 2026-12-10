import { sendMailSafe } from "../config/mailer";
import { EmailTemplateService, NewTaskCreatedData } from "./emailTemplateService";
import { resolveListRecipients, writeEmailLog } from "./emailPolicy.service";

export class NewTaskNotificationService {
  /**
   * Notify staff when a PO / SO / Job / Quotation / Contract is created.
   * Prefer {@link scheduleNewTaskNotification} from HTTP handlers so Save
   * is not blocked by SMTP/Resend latency or outages.
   */
  public static async sendNewTaskNotification(data: NewTaskCreatedData) {
    try {
      const resolved = await resolveListRecipients("new_task");
      const recipients = resolved.to;

      if (recipients.length === 0) {
        console.log("[NewTaskNotification] no_recipients — skipped.");
        await writeEmailLog({
          typeKey: "new_task",
          to: [],
          status: "skipped",
          skipReason: "no_recipients",
          subject: `New Task Created – ${data.taskTitle}`,
        });
        return;
      }

      const dueDateDisplay = data.dueDate && String(data.dueDate).trim() ? data.dueDate : "—";
      const subject = `New Task Created – ${data.taskTitle} – ${dueDateDisplay}`;

      console.log(`[NewTaskNotification] Sending "${subject}" to ${recipients.length} recipients.`);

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

      const results = await Promise.allSettled(emailPromises);
      const failed = results.filter((r) => r.status === "rejected");
      const sendFailedIndexes = results
        .map((r, i) =>
          r.status === "fulfilled" && r.value === false ? i : r.status === "rejected" ? i : -1
        )
        .filter((i) => i >= 0);
      if (failed.length > 0 || sendFailedIndexes.length > 0) {
        console.error(
          `[NewTaskNotification] ${failed.length + sendFailedIndexes.length} emails failed to send.`
        );
        for (const i of sendFailedIndexes) {
          const r = results[i];
          const detail =
            r.status === "rejected"
              ? String((r as PromiseRejectedResult).reason?.message ?? (r as PromiseRejectedResult).reason)
              : "sendMailSafe returned false (see SMTP log above)";
          console.error(`[NewTaskNotification] Failed: ${recipients[i]} — ${detail}`);
        }
      } else {
        console.log(`[NewTaskNotification] Successfully sent ${recipients.length} emails.`);
      }
    } catch (err) {
      console.error("[NewTaskNotification] Error:", err);
    }
  }

  public static scheduleNewTaskNotification(data: NewTaskCreatedData): void {
    void NewTaskNotificationService.sendNewTaskNotification(data).catch((err) => {
      console.error("[NewTaskNotification] background send failed:", err);
    });
  }
}

export function scheduleNewTaskNotification(data: NewTaskCreatedData): void {
  NewTaskNotificationService.scheduleNewTaskNotification(data);
}
