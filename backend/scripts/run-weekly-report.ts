/**
 * Manually send the Weekly Team Hours report for the previous week.
 * Use this to resend the report if the Sunday cron failed or to send for a specific week.
 *
 * Usage:
 *   npm run send-weekly-report
 *   npx ts-node scripts/run-weekly-report.ts              # Send for last week (default)
 *   npx ts-node scripts/run-weekly-report.ts 2026-03-09   # Week ending 2 Mar (24 Feb – 2 Mar)
 *   npx ts-node scripts/run-weekly-report.ts 2026-03-16   # Week ending 9 Mar (3 Mar – 9 Mar)
 *   npx ts-node scripts/run-weekly-report.ts test@email.com  # Send to test email instead of directors
 *
 * For "week ending 2 March" (24 Feb – 2 Mar): run with 2026-03-09
 * For "week from 2 March onwards" (2 Mar – 8 Mar): run with 2026-03-15
 *
 * Requires: SMTP configured in .env or .env.local
 */

import { loadEnv } from "../src/config/loadEnv";
import { isOutboundEmailConfigured } from "../src/config/mailer";

loadEnv();

import { AppDataSource } from "../src/config/data-source";
import { sendWeeklyTeamHoursReport } from "../src/cron/weeklyTeamHoursReport.cron";

async function main() {
  const targetDateArg = process.argv[2];
  const testEmailArg = process.argv[3];

  let targetDate = new Date();
  let testToEmail: string | undefined;

  if (targetDateArg) {
    if (targetDateArg.includes("@")) {
      testToEmail = targetDateArg;
    } else {
      const parsed = new Date(targetDateArg);
      if (isNaN(parsed.getTime())) {
        console.error("Invalid date. Use YYYY-MM-DD format.");
        process.exit(1);
      }
      targetDate = parsed;
    }
  }
  if (testEmailArg && testEmailArg.includes("@")) {
    testToEmail = testEmailArg;
  }

  if (!isOutboundEmailConfigured()) {
    console.error("Email not configured. Set RESEND_API_KEY + MAIL_FROM, or SMTP_HOST + SMTP_USER.");
    process.exit(1);
  }

  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    await sendWeeklyTeamHoursReport(targetDate, testToEmail);
    console.log("Done.");
  } catch (err: any) {
    console.error("Error:", err?.message || err);
    process.exit(1);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

main();
