const cron = require("node-cron");
import { sendMailSafe } from "../config/mailer";
import { fetchDailyAdminBriefData, buildReactDailyAdminBriefEmail } from "../services/adminBriefData.service";
import {
  isEmailTypeEnabled,
  resolveListRecipients,
  writeEmailLog,
} from "../services/emailPolicy.service";

export async function sendDailyAdminBrief(targetDate = new Date(), testToEmail?: string) {
  if (!(process.env.RESEND_API_KEY || "").trim() && (!process.env.SMTP_HOST || !process.env.SMTP_USER)) {
    console.log("ℹ Daily Admin Brief skipped: SMTP not configured.");
    return;
  }

  const data = await fetchDailyAdminBriefData(targetDate);

  let toEmails: string[] = [];
  if (testToEmail) {
    toEmails = [testToEmail];
  } else {
    const resolved = await resolveListRecipients("daily_admin_brief");
    toEmails = resolved.to;
  }

  if (toEmails.length === 0) {
    console.log("ℹ Daily Admin Brief skipped: no_recipients.");
    await writeEmailLog({
      typeKey: "daily_admin_brief",
      to: [],
      status: "skipped",
      skipReason: "no_recipients",
      subject: `Daily Admin Brief — ${data.dateRangeLabel}`,
    });
    return;
  }

  const subject = `📊 Daily Admin Brief — ${data.dateRangeLabel}`;

  for (const recipientEmail of toEmails) {
    const { html, attachments } = await buildReactDailyAdminBriefEmail(data, recipientEmail);

    const ok = await sendMailSafe(
      {
        to: recipientEmail,
        subject,
        html,
        attachments: attachments.length > 0 ? attachments : undefined,
      },
      "daily_admin_brief"
    );

    if (ok) {
      console.log(`✔ Daily Admin Brief report sent to ${recipientEmail}.`);
    } else {
      console.error(`✖ Daily Admin Brief report send failed for ${recipientEmail}.`);
    }
  }
}

export function startDailyAdminBriefCron() {
  const schedule = (process.env.DAILY_ADMIN_BRIEF_CRON || "0 6 * * *").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        const gate = await isEmailTypeEnabled("daily_admin_brief");
        if (!gate.enabled) {
          console.log(`ℹ Daily Admin Brief skipped (${gate.reason})`);
          return;
        }
        await sendDailyAdminBrief();
      } catch (error) {
        console.error("Daily Admin Brief cron error:", error);
      }
    },
    { timezone: "Europe/London" }
  );

  console.log("✔ Daily Admin Brief Cron Job Started (Daily 06:00 UK, policy-gated)");
}
