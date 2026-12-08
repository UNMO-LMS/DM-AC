const cron = require("node-cron");
import {
  fetchWeeklyOverviewData,
  buildReactWeeklyOverviewEmail,
} from "../services/weeklyOverviewData.service";
import { sendMailSafe } from "../config/mailer";
import {
  isEmailTypeEnabled,
  resolveListRecipients,
  writeEmailLog,
} from "../services/emailPolicy.service";

export async function sendWeeklyOverviewReportCron(targetDate = new Date(), testToEmail?: string) {
  if (!(process.env.RESEND_API_KEY || "").trim() && (!process.env.SMTP_HOST || !process.env.SMTP_USER)) {
    console.log("ℹ Weekly Overview Report skipped: SMTP not configured.");
    return;
  }

  const data = await fetchWeeklyOverviewData(targetDate);

  let toEmails: string[] = [];
  if (testToEmail) {
    toEmails = [testToEmail];
  } else {
    const resolved = await resolveListRecipients("weekly_overview");
    toEmails = resolved.to;
  }

  if (toEmails.length === 0) {
    console.log("ℹ Weekly Overview Report skipped: no_recipients.");
    await writeEmailLog({
      typeKey: "weekly_overview",
      to: [],
      status: "skipped",
      skipReason: "no_recipients",
      subject: `MRP Weekly Overview Report (${data.dateRangeLabel})`,
    });
    return;
  }

  const subject = `📈 MRP Weekly Overview Report (${data.dateRangeLabel})`;

  for (const recipientEmail of toEmails) {
    const { html, attachments } = await buildReactWeeklyOverviewEmail(data, recipientEmail);

    const ok = await sendMailSafe(
      {
        to: recipientEmail,
        subject,
        html,
        attachments: attachments.length > 0 ? attachments : undefined,
      },
      "weekly_overview"
    );

    if (ok) {
      console.log(`✔ Weekly Overview Report sent to ${recipientEmail}.`);
    } else {
      console.error(`✖ Weekly Overview Report send failed for ${recipientEmail}.`);
    }
  }
}

export function startWeeklyOverviewCron() {
  const schedule = (process.env.WEEKLY_OVERVIEW_CRON || "0 7 * * 1").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        const gate = await isEmailTypeEnabled("weekly_overview");
        if (!gate.enabled) {
          console.log(`ℹ Weekly Overview Report skipped (${gate.reason})`);
          return;
        }
        await sendWeeklyOverviewReportCron();
      } catch (error) {
        console.error("Weekly Overview Report cron error:", error);
      }
    },
    { timezone: "Europe/London" }
  );
  console.log("✔ Weekly Overview Report Cron Job Started (policy-gated)");
}
