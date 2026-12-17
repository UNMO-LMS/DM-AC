import { formatInTimeZone } from "date-fns-tz";
import { isEmailTypeEnabled } from "./emailPolicy.service";
import { writeSecurityAudit } from "./securityAuditService";
import { sendDailyAdminBrief } from "../cron/dailyAdminBrief.cron";
import {
  sendDailyCalendarSummary,
  sendEndOfDayReminder,
} from "../cron/dailyCalendarSummary.cron";
import { sendWeeklyOverviewReportCron } from "../cron/weeklyOverviewReport.cron";
import { sendWeeklyTeamHoursReport } from "../cron/weeklyTeamHoursReport.cron";

export interface EmailCronScheduleInfo {
  cronExpression: string;
  timezone: string;
  nextRunAt: string | null;
}

interface CronDescriptor {
  cronExpression: () => string;
  timezone: string;
  runner: () => Promise<unknown>;
}

const CRON_DESCRIPTORS: Record<string, CronDescriptor> = {
  daily_admin_brief: {
    cronExpression: () => (process.env.DAILY_ADMIN_BRIEF_CRON || "0 6 * * *").trim(),
    timezone: "Europe/London",
    runner: () => sendDailyAdminBrief(),
  },
  daily_calendar_summary: {
    cronExpression: () => (process.env.DAILY_CALENDAR_SUMMARY_CRON || "0 6 * * *").trim(),
    timezone: "Europe/London",
    runner: () => sendDailyCalendarSummary(),
  },
  end_of_day_reminder: {
    cronExpression: () => (process.env.END_OF_DAY_REMINDER_CRON || "0 17 * * *").trim(),
    timezone: "Europe/London",
    runner: () => sendEndOfDayReminder(),
  },
  weekly_overview: {
    cronExpression: () => (process.env.WEEKLY_OVERVIEW_CRON || "0 7 * * 1").trim(),
    timezone: "Europe/London",
    runner: () => sendWeeklyOverviewReportCron(),
  },
  weekly_team_hours: {
    cronExpression: () => (process.env.WEEKLY_REPORT_CRON || "0 0 * * 1").trim(),
    timezone: "Europe/London",
    runner: () => sendWeeklyTeamHoursReport(),
  },
};

function matchesCronField(field: string, value: number, min: number, max: number): boolean {
  if (field === "*") return true;
  for (const part of field.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [rangePart, stepStr] = trimmed.split("/");
    const step = stepStr ? Math.max(1, Number(stepStr)) : 1;
    if (rangePart === "*") {
      if ((value - min) % step === 0) return true;
      continue;
    }
    if (rangePart.includes("-")) {
      const [aStr, bStr] = rangePart.split("-");
      const a = Number(aStr);
      const b = Number(bStr);
      if (!Number.isNaN(a) && !Number.isNaN(b) && value >= a && value <= b && (value - a) % step === 0) {
        return true;
      }
      continue;
    }
    const exact = Number(rangePart);
    if (!Number.isNaN(exact)) {
      // Cron allows Sunday as 0 or 7
      if (min === 0 && max === 6 && exact === 7 && value === 0) return true;
      if (value === exact) return true;
    }
  }
  return false;
}

export function computeNextCronRun(
  cronExpression: string,
  timezone = "Europe/London",
  fromDate = new Date()
): string | null {
  const parts = cronExpression.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [minExpr, hourExpr, domExpr, monthExpr, dowExpr] = parts;

  // Start from next whole minute, scan up to 8 days (11,520 minutes)
  const startMs = Math.ceil((fromDate.getTime() + 1000) / 60_000) * 60_000;
  for (let i = 0; i < 11_520; i++) {
    const candidate = new Date(startMs + i * 60_000);
    const formatted = formatInTimeZone(candidate, timezone, "m H d M i");
    const [mStr, hStr, dStr, moStr, isoDowStr] = formatted.split(" ");
    const minute = Number(mStr);
    const hour = Number(hStr);
    const dom = Number(dStr);
    const month = Number(moStr);
    const dow = Number(isoDowStr) % 7; // 0=Sun..6=Sat

    if (
      matchesCronField(minExpr, minute, 0, 59) &&
      matchesCronField(hourExpr, hour, 0, 23) &&
      matchesCronField(domExpr, dom, 1, 31) &&
      matchesCronField(monthExpr, month, 1, 12) &&
      matchesCronField(dowExpr, dow, 0, 6)
    ) {
      return candidate.toISOString();
    }
  }
  return null;
}

export function getScheduleForEmailType(typeKey: string): EmailCronScheduleInfo | null {
  const desc = CRON_DESCRIPTORS[typeKey];
  if (!desc) return null;
  const cronExpression = desc.cronExpression();
  return {
    cronExpression,
    timezone: desc.timezone,
    nextRunAt: computeNextCronRun(cronExpression, desc.timezone),
  };
}

export async function runDigestNow(
  typeKey: string,
  actorUserId: number | null
): Promise<{ ok: boolean; message: string }> {
  const desc = CRON_DESCRIPTORS[typeKey];
  if (!desc) {
    return { ok: false, message: `Email type "${typeKey}" is not a runnable digest.` };
  }

  const gate = await isEmailTypeEnabled(typeKey);
  if (!gate.enabled) {
    return {
      ok: false,
      message: `Cannot run "${typeKey}" because it is currently disabled (${gate.reason || "disabled"}).`,
    };
  }

  await desc.runner();
  await writeSecurityAudit({
    action: "email_digest_manual_run",
    message: `Manually triggered digest ${typeKey}`.slice(0, 512),
    actorUserId,
    meta: { typeKey },
  });

  return {
    ok: true,
    message: `Digest "${typeKey}" executed (check Activity Log for sent or deduplicated status).`,
  };
}
