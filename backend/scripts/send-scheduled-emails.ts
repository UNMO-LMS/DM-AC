/**
 * Manually send scheduled / cron email templates.
 *
 * Usage (from backend/):
 *   npm run send:emails check
 *   npm run send:emails weekly
 *   npm run send:emails daily-brief
 *   npm run send:emails calendar
 *   npm run send:emails eod
 *   npm run send:emails all
 *
 * Options:
 *   --to you@example.com     Send to one test address instead of production recipients
 *   --date 2026-03-16        Target date for the report (weekly = week containing this date)
 *   --force                  Temporarily enable opt-in email kinds (calendar, EOD)
 *
 * Examples:
 *   npm run send:emails weekly -- --to hamzaparvaiz200227@gmail.com
 *   npm run send:emails all -- --force
 *   npm run send:emails weekly -- --date 2026-03-16
 */

import { loadEnv } from "../src/config/loadEnv";
import {
  checkResendHealth,
  getLastMailError,
  isOutboundEmailConfigured,
  resolveMailFrom,
  usesResend,
} from "../src/config/mailer";
import {
  emailKindSkipReason,
  isEmailKindEnabled,
  isEmailsEnabled,
  type EmailKind,
} from "../src/config/emailConfig";
import { AppDataSource } from "../src/config/data-source";
import { sendDailyAdminBrief } from "../src/cron/dailyAdminBrief.cron";
import { sendWeeklyTeamHoursReport } from "../src/cron/weeklyTeamHoursReport.cron";
import {
  sendDailyCalendarSummary,
  sendEndOfDayReminder,
} from "../src/cron/dailyCalendarSummary.cron";

loadEnv();

type Command = "check" | "weekly" | "daily-brief" | "calendar" | "eod" | "all";

const KIND_LABELS: Record<string, EmailKind> = {
  weekly: "weekly_team_hours",
  "daily-brief": "daily_admin_brief",
  calendar: "daily_calendar_summary",
  eod: "end_of_day_reminder",
};

function parseArgs(argv: string[]) {
  const positional: string[] = [];
  let to: string | undefined;
  let date: Date | undefined;
  let force = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--to" && argv[i + 1]) {
      to = argv[++i];
    } else if (arg === "--date" && argv[i + 1]) {
      const parsed = new Date(argv[++i]);
      if (isNaN(parsed.getTime())) {
        console.error("Invalid --date. Use YYYY-MM-DD.");
        process.exit(1);
      }
      date = parsed;
    } else if (arg === "--force") {
      force = true;
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }
  }

  const command = (positional[0] || "check") as Command;
  return { command, to, date: date || new Date(), force };
}

function applyForceFlags(force: boolean) {
  if (!force) return;
  process.env.SEND_DAILY_CALENDAR_SUMMARY = "true";
  process.env.SEND_END_OF_DAY_REMINDER = "true";
  process.env.SEND_LOGIN_LOGOUT_EMAILS = "true";
}

function printCheck() {
  console.log("─── Email configuration ───");
  console.log("EMAILS_ENABLED:        ", isEmailsEnabled() ? "✅ on" : "❌ off");
  console.log("Transport:             ", usesResend() ? "Resend API" : "SMTP");
  console.log("Outbound configured:   ", isOutboundEmailConfigured() ? "✅ yes" : "❌ no");
  console.log("From address:          ", resolveMailFrom());
  console.log("");
  console.log("─── Per-template flags ───");

  const rows: [string, EmailKind][] = [
    ["Daily Admin Brief", "daily_admin_brief"],
    ["Weekly Team Hours (Sunday week report)", "weekly_team_hours"],
    ["Daily Calendar Summary", "daily_calendar_summary"],
    ["End-of-Day Reminder", "end_of_day_reminder"],
    ["New Task Created", "new_task"],
    ["Director Summary", "director_summary"],
    ["Calendar Event Reminder", "calendar_event"],
    ["Auth (password reset, etc.)", "auth"],
  ];

  for (const [label, kind] of rows) {
    const skip = emailKindSkipReason(kind);
    console.log(`${label.padEnd(38)} ${skip ? `❌ ${skip}` : "✅ enabled"}`);
  }

  console.log("");
  console.log("─── Cron schedules (Europe/London) ───");
  console.log("DAILY_ADMIN_BRIEF_CRON:     ", process.env.DAILY_ADMIN_BRIEF_CRON || "0 6 * * * (06:00 daily)");
  console.log(
    "WEEKLY_REPORT_CRON:         ",
    process.env.WEEKLY_REPORT_CRON || "0 0 * * 1 (Monday 00:00 — covers prior Mon–Sun)"
  );
  console.log(
    "DAILY_CALENDAR_SUMMARY_CRON: ",
    process.env.DAILY_CALENDAR_SUMMARY_CRON || "0 6 * * * (06:00 daily)"
  );
  console.log("END_OF_DAY_REMINDER_CRON:   ", process.env.END_OF_DAY_REMINDER_CRON || "0 17 * * * (17:00 daily)");
  console.log("");
  console.log("─── Recipients ───");
  console.log("WEEKLY_REPORT_MAIN_EMAIL: ", process.env.WEEKLY_REPORT_MAIN_EMAIL || "(directors in DB)");
  console.log("WEEKLY_REPORT_CC_EMAILS:    ", process.env.WEEKLY_REPORT_CC_EMAILS || "(none)");
  console.log(
    "DAILY_ADMIN_BRIEF_MAIN_EMAIL:",
    process.env.DAILY_ADMIN_BRIEF_MAIN_EMAIL || "(all approved directors + admins)"
  );
  console.log("TEST_EMAIL_TO:              ", process.env.TEST_EMAIL_TO || "(not set)");
  console.log("");
  console.log("Active templates (what you need):");
  console.log("  • Daily Admin Brief — 06:00 UK → directors + admins");
  console.log("  • Weekly Team Hours — Mon 00:00 UK → directors (WEEKLY_REPORT_* env)");
  console.log("  • New Task Created — instant on PO/SO/Job/Quote create → directors + admins");
  console.log("");
  console.log("Not needed: SEND_DAILY_CALENDAR_SUMMARY, SEND_END_OF_DAY_REMINDER (leave off).");
  console.log("Note: Crons only run while the Node server is running.");
}

async function runCommand(command: Command, targetDate: Date, testTo?: string) {
  switch (command) {
    case "weekly":
      console.log(`\n📧 Sending Weekly Team Hours report (week relative to ${targetDate.toISOString().slice(0, 10)})...`);
      await sendWeeklyTeamHoursReport(targetDate, testTo);
      break;
    case "daily-brief":
      console.log(`\n📧 Sending Daily Admin Brief for ${targetDate.toISOString().slice(0, 10)}...`);
      await sendDailyAdminBrief(targetDate, testTo);
      break;
    case "calendar":
      console.log(`\n📧 Sending Daily Calendar Summary for ${targetDate.toISOString().slice(0, 10)}...`);
      await sendDailyCalendarSummary(targetDate, testTo);
      break;
    case "eod":
      console.log(`\n📧 Sending End-of-Day Reminder for ${targetDate.toISOString().slice(0, 10)}...`);
      await sendEndOfDayReminder(targetDate);
      break;
    case "all":
      await runCommand("weekly", targetDate, testTo);
      await runCommand("daily-brief", targetDate, testTo);
      await runCommand("calendar", targetDate, testTo);
      await runCommand("eod", targetDate, testTo);
      break;
    default:
      printCheck();
      return;
  }

  const err = getLastMailError();
  if (err) {
    console.warn(`\n⚠️ Last mail error: ${err}`);
  }
}

async function main() {
  const { command, to, date, force } = parseArgs(process.argv.slice(2));

  if (!["check"].includes(command)) {
    if (!isOutboundEmailConfigured()) {
      console.error("❌ Email transport not configured.");
      console.error("   Set RESEND_API_KEY + MAIL_FROM, or SMTP_HOST + SMTP_USER + SMTP_PASS.");
      process.exit(1);
    }
    if (!isEmailsEnabled()) {
      console.error("❌ EMAILS_ENABLED=false — set EMAILS_ENABLED=true in .env");
      process.exit(1);
    }
  }

  if (force) {
    console.log("ℹ --force: enabling opt-in email kinds for this run.");
    applyForceFlags(true);
  }

  if (command !== "check" && command !== "all") {
    const kind = KIND_LABELS[command];
    if (kind && !isEmailKindEnabled(kind)) {
      const skip = emailKindSkipReason(kind);
      console.error(`❌ ${command} is disabled (${skip}). Add the env flag or pass --force.`);
      process.exit(1);
    }
  }

  const testTo = to?.trim() || undefined;

  if (command === "check") {
    printCheck();
    if (usesResend()) {
      console.log("─── Resend domain check ───");
      const health = await checkResendHealth();
      console.log(health.ok ? "✅" : "❌", health.message);
      if (health.domains?.length) {
        for (const d of health.domains) {
          const marker =
            d.name === health.fromDomain ? (d.status === "verified" ? " ← From domain" : " ← From domain (NOT verified)") : "";
          console.log(`   • ${d.name}: ${d.status}${marker}`);
        }
      }
      if (!health.ok) {
        console.log("\nFix: verify strategic-innovations.co.uk in Resend (DNS SPF/DKIM), then restart PM2.");
        console.log("Test send: npm run test:email:resend -- hamzaparvaiz200227@gmail.com");
      }
    }
    return;
  }

  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
      console.log("✔ Database connected.");
    }
    await runCommand(command, date, testTo || undefined);
    console.log("\n✅ Done.");
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("❌ Error:", message);
    process.exit(1);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

main();
