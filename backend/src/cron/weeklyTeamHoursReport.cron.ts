const cron = require("node-cron");
import path from "path";
import fs from "fs";
import { AppDataSource } from "../config/data-source";
import { ClockSession } from "../entity/ClockSession";
import { ClockRecord } from "../entity/ClockRecord";
import { sendMailSafe } from "../config/mailer";
import {
  isEmailTypeEnabled,
  resolveListRecipients,
  writeEmailLog,
} from "../services/emailPolicy.service";
import { subDays } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

const TEMPLATE_DIR = path.join(__dirname, "..", "..", "public", "assets", "clock-in-email");
const TEMPLATE_PATH = path.join(TEMPLATE_DIR, "email.html");

const UK_TZ = "Europe/London";

/** Standard working week in minutes: all roles = 39h. Above = overtime. */
const REGULAR_WEEK_MINUTES = 39 * 60;

function buildWeeklyReportCsv(
  rows: { name: string; contractualMinutes: number; totalMinutes: number; overtimeMinutes: number }[],
  label: string
): string {
  const fmtMins = (m: number) => {
    const h = Math.floor(m / 60);
    const min = Math.floor(m % 60);
    return `${h}h ${String(min).padStart(2, "0")}m`;
  };
  const header = "Name,Contractual hours,Worked hours,Overtime";
  const csvRows = rows.map((r) => {
    const name = r.name.includes(",") ? `"${r.name.replace(/"/g, '""')}"` : r.name;
    return `${name},${fmtMins(r.contractualMinutes)},${fmtMins(r.totalMinutes)},${fmtMins(r.overtimeMinutes)}`;
  });
  return [header, ...csvRows].join("\n");
}

function escapeHtml(value: any): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Previous Mon–Sun in Europe/London relative to `now` (works for Monday 00:00 send). */
function getLastWeekDateRange(now: Date): { weekStart: string; weekEnd: string; label: string } {
  const ukDateStr = formatInTimeZone(now, UK_TZ, "yyyy-MM-dd");
  const ukNoon = fromZonedTime(`${ukDateStr}T12:00:00`, UK_TZ);
  const isoDay = Number(formatInTimeZone(ukNoon, UK_TZ, "i")); // 1=Mon … 7=Sun
  const daysSinceMonday = isoDay - 1;
  const thisMonday = subDays(ukNoon, daysSinceMonday);
  const prevMonday = subDays(thisMonday, 7);
  const prevSunday = subDays(thisMonday, 1);
  const weekStart = formatInTimeZone(prevMonday, UK_TZ, "yyyy-MM-dd");
  const weekEnd = formatInTimeZone(prevSunday, UK_TZ, "yyyy-MM-dd");
  const label = `${weekStart} to ${weekEnd}`;
  return { weekStart, weekEnd, label };
}

import { fetchWeeklyAttendanceData, buildReactAttendanceEmail } from "../services/attendanceEmailData.service";

export async function sendWeeklyTeamHoursReport(targetDate = new Date(), testToEmail?: string) {
  if (!(process.env.RESEND_API_KEY || "").trim() && (!process.env.SMTP_HOST || !process.env.SMTP_USER)) {
    console.log("ℹ Weekly Team Hours report skipped: SMTP not configured.");
    return;
  }

  const data = await fetchWeeklyAttendanceData(targetDate);
  const { weekStart, weekEnd, rows, totalEmployees, employeesWithOvertime, employeesWithAbsences, totalOvertimeHours } = data;
  const label = `${weekStart} to ${weekEnd}`;

  let toEmails: string[] = [];
  let ccEmails: string[] = [];
  if (testToEmail) {
    toEmails = [testToEmail];
  } else {
    const resolved = await resolveListRecipients("weekly_team_hours");
    toEmails = resolved.to;
    ccEmails = resolved.cc;
  }

  if (toEmails.length === 0) {
    console.log("ℹ Weekly Team Hours report skipped: no_recipients.");
    await writeEmailLog({
      typeKey: "weekly_team_hours",
      to: [],
      cc: ccEmails,
      status: "skipped",
      skipReason: "no_recipients",
      subject: `Weekly Team Hours — ${label}`,
    });
    return;
  }

  const subject = `Weekly Team Hours — ${label}`;

  // Send personalized email to each recipient so their unsubscribe URL is uniquely signed
  for (const recipientEmail of toEmails) {
    const { html, attachments } = await buildReactAttendanceEmail(data, recipientEmail);

    const csvContent = buildWeeklyReportCsv(rows, label);
    const csvFilename = `weekly-team-hours-${label.replace(/\s/g, "-")}.csv`;
    attachments.push({
      filename: csvFilename,
      content: Buffer.from(csvContent, "utf-8"),
    });

    const mailOptions: Parameters<typeof sendMailSafe>[0] = {
      to: recipientEmail,
      subject,
      html,
      attachments: attachments.length > 0 ? attachments : undefined,
      text: `Weekly Team Hours (${label}). Total Employees: ${totalEmployees}. Employees with Overtime: ${employeesWithOvertime}. Employees with Absences: ${employeesWithAbsences}. Total Overtime Hours: ${totalOvertimeHours}.`,
    };
    if (ccEmails.length > 0) {
      mailOptions.cc = ccEmails.join(", ");
    }

    const ok = await sendMailSafe(mailOptions, "weekly_team_hours");
    if (ok) {
      console.log(`✔ Weekly Team Hours report sent to ${recipientEmail}.`);
    } else {
      console.error(`✖ Weekly Team Hours report send failed for ${recipientEmail}.`);
    }
  }
}

function formatHoursLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const min = Math.floor(minutes % 60);
  if (min === 0) return `${h}h`;
  return `${h}h ${String(min).padStart(2, "0")}m`;
}

function formatOvertimeCell(minutes: number): string {
  if (minutes <= 0) return "—";
  return `+${formatHoursLabel(minutes)}`;
}

function formatOvertimeHoursLabel(minutes: number): string {
  if (minutes <= 0) return "0h";
  const hours = minutes / 60;
  if (Number.isInteger(hours)) return `${hours}h`;
  return `${hours.toFixed(1).replace(/\.0$/, "")}h`;
}

function formatWeekRangeLabel(weekStart: string, weekEnd: string): string {
  const startDay = formatInTimeZone(new Date(weekStart + "T12:00:00Z"), UK_TZ, "d");
  const startMonth = formatInTimeZone(new Date(weekStart + "T12:00:00Z"), UK_TZ, "MMMM");
  const endDay = formatInTimeZone(new Date(weekEnd + "T12:00:00Z"), UK_TZ, "d");
  const endMonth = formatInTimeZone(new Date(weekEnd + "T12:00:00Z"), UK_TZ, "MMMM");
  const year = formatInTimeZone(new Date(weekEnd + "T12:00:00Z"), UK_TZ, "yyyy");
  if (startMonth === endMonth) {
    return `${startDay} ${startMonth} - ${endDay} ${endMonth}, ${year}`;
  }
  return `${startDay} ${startMonth} - ${endDay} ${endMonth}, ${year}`;
}

function buildBreakdownRowsHtml(
  rows: { name: string; contractualMinutes: number; totalMinutes: number; overtimeMinutes: number }[]
): string {
  if (rows.length === 0) {
    return `<tr>
      <td style="border:1px solid rgba(0,0,0,0.35);border-top:none;border-radius:0 0 9px 9px;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#666666;text-align:center;background-color:rgba(253,253,253,0.7);">
        No clock records for this week.
      </td>
    </tr>`;
  }

  return rows
    .map((r, index) => {
      const isLast = index === rows.length - 1;
      const radius = isLast ? "border-radius:0 0 9px 9px;" : "";
      const borderTop = "border-top:none;";
      const cellPad = "padding:12px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:500;line-height:1.3;";
      return `<tr>
        <td style="border:1px solid rgba(0,0,0,0.35);${borderTop}${radius}background-color:rgba(253,253,253,0.7);padding:0;">
          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td width="28%" style="${cellPad}color:#000000;">${escapeHtml(r.name)}</td>
              <td width="26%" align="center" style="${cellPad}color:#000000;">${formatHoursLabel(r.contractualMinutes)}</td>
              <td width="24%" align="center" style="${cellPad}color:#000000;">${formatHoursLabel(r.totalMinutes)}</td>
              <td width="22%" align="center" style="${cellPad}color:#a00000;">${formatOvertimeCell(r.overtimeMinutes)}</td>
            </tr>
          </table>
        </td>
      </tr>`;
    })
    .join("");
}

function buildBrandedEmailFromTemplate(opts: {
  dateRangeLabel: string;
  revDate: string;
  totalEmployees: number;
  employeesWithOvertime: number;
  employeesWithAbsences: number;
  totalOvertimeHours: string;
  rows: { name: string; contractualMinutes: number; totalMinutes: number; overtimeMinutes: number }[];
}): { html: string; attachments: Array<{ filename: string; content: Buffer; cid?: string }> } {
  const appBase = (process.env.PUBLIC_APP_URL || process.env.APP_URL || "").replace(/\/$/, "");
  const unsubscribeUrl = appBase ? `${appBase}/app/login` : "#";

  let html = fs.readFileSync(TEMPLATE_PATH, "utf8");
  const websiteUrl =
    process.env.COMPANY_WEBSITE_URL ||
    process.env.PUBLIC_APP_URL ||
    process.env.APP_URL ||
    "https://strategic-innovations.co.uk";
  const linkedinUrl = process.env.COMPANY_LINKEDIN_URL || "https://www.linkedin.com/";
  const emailContact = process.env.COMPANY_CONTACT_EMAIL
    ? `mailto:${process.env.COMPANY_CONTACT_EMAIL}`
    : "mailto:enquiries@strategic-innovations.co.uk";
  const helpUrl = appBase ? `${appBase}/app/login` : websiteUrl;

  html = html
    .replace(/\{\{DATE_RANGE\}\}/g, escapeHtml(opts.dateRangeLabel))
    .replace(/\{\{TOTAL_EMPLOYEES\}\}/g, String(opts.totalEmployees))
    .replace(/\{\{EMPLOYEES_WITH_OVERTIME\}\}/g, String(opts.employeesWithOvertime))
    .replace(/\{\{EMPLOYEES_WITH_ABSENCES\}\}/g, String(opts.employeesWithAbsences))
    .replace(/\{\{TOTAL_OVERTIME_HOURS\}\}/g, escapeHtml(opts.totalOvertimeHours))
    .replace(/\{\{REV_DATE\}\}/g, escapeHtml(opts.revDate))
    .replace(/\{\{UNSUBSCRIBE_URL\}\}/g, escapeHtml(unsubscribeUrl))
    .replace(/\{\{HELP_URL\}\}/g, escapeHtml(helpUrl))
    .replace(/\{\{LINKEDIN_URL\}\}/g, escapeHtml(linkedinUrl))
    .replace(/\{\{EMAIL_CONTACT_URL\}\}/g, escapeHtml(emailContact))
    .replace(/\{\{WEBSITE_URL\}\}/g, escapeHtml(websiteUrl))
    .replace(/<!--\s*\{\{BREAKDOWN_ROWS\}\}\s*-->/g, buildBreakdownRowsHtml(opts.rows));

  const attachments: Array<{
    filename: string;
    content: Buffer;
    cid?: string;
    contentDisposition?: string;
    contentType?: string;
  }> = [];
  const imagesDir = path.join(TEMPLATE_DIR, "images");

  // Prefer public HTTPS URLs so Gmail does not show header/footer as download chips.
  // Set EMAIL_ASSETS_BASE_URL or PUBLIC_APP_URL (must be reachable by recipients).
  const assetBase = (
    process.env.EMAIL_ASSETS_BASE_URL ||
    process.env.PUBLIC_APP_URL ||
    process.env.APP_URL ||
    ""
  )
    .trim()
    .replace(/\/$/, "");
  const useHostedAssets = /^https?:\/\//i.test(assetBase);

  if (useHostedAssets) {
    const imagesBase = `${assetBase}/assets/AmpraCore%20Clock-in%20email/images`;
    html = html.replace(/src=["']images\/([^"']+)["']/g, (_m, file: string) => {
      return `src="${imagesBase}/${encodeURIComponent(file).replace(/%2F/gi, "/")}"`;
    });
  } else {
    const imageRe = /src=["']images\/([^"']+)["']/g;
    const imageRefs: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = imageRe.exec(html)) !== null) imageRefs.push(m[1]);
    const uniqueRefs = [...new Set(imageRefs)];

    for (const file of uniqueRefs) {
      const filePath = path.join(imagesDir, file);
      if (!fs.existsSync(filePath)) {
        console.warn(`⚠ Weekly Team Hours template image missing: ${file}`);
        continue;
      }
      const cid = "img_" + file.replace(/\.[a-z]+$/i, "").replace(/[^a-z0-9]/gi, "_");
      const ext = file.split(".").pop()?.toLowerCase();
      attachments.push({
        filename: file,
        content: fs.readFileSync(filePath),
        cid,
        contentDisposition: "inline",
        contentType: ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png",
      });
      const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      html = html.replace(new RegExp('src=["\']images/' + escaped + '["\']', "g"), `src="cid:${cid}"`);
    }
  }

  return { html, attachments };
}

function buildWeeklyReportHtml(
  dateLabel: string,
  totalEmployees: number,
  employeesWithOvertime: number,
  employeesWithAbsences: number,
  totalOvertimeHours: string,
  rows: { name: string; contractualMinutes: number; totalMinutes: number; overtimeMinutes: number }[]
): string {
  const tableRows = rows
    .map(
      (r) =>
        `<tr>
          <td style="padding:10px 12px;border-bottom:1px solid #eee;">${escapeHtml(r.name)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #eee;">${formatHoursLabel(r.contractualMinutes)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #eee;">${formatHoursLabel(r.totalMinutes)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #eee;color:#a00000;">${formatOvertimeCell(r.overtimeMinutes)}</td>
        </tr>`
    )
    .join("");

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Weekly Team Hours</title></head>
<body style="margin:0;font-family:Arial,sans-serif;background:#f5f6f8;">
  <div style="max-width:720px;margin:0 auto;background:#fff;padding:32px;border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
    <h1 style="margin:0 0 8px;font-size:24px;color:#111;">Weekly <span style="color:#a00000;">Team Hours</span></h1>
    <p style="margin:0 0 24px;font-size:14px;color:#666;">(${escapeHtml(dateLabel)})</p>
    <p style="margin:0 0 16px;color:#333;">Dear Accounts,</p>
    <p style="margin:0 0 24px;color:#333;">Please take note of the following data collected through the clock-in and clock-out system.</p>

    <div style="background:#f9fafb;border-radius:8px;padding:16px;margin-bottom:24px;border:1px solid #e5e7eb;">
      <p style="margin:0 0 8px;"><strong>Total Employees:</strong> ${totalEmployees}</p>
      <p style="margin:0 0 8px;"><strong>Employees with Overtime:</strong> ${employeesWithOvertime}</p>
      <p style="margin:0 0 8px;"><strong>Employees with Absences:</strong> ${employeesWithAbsences}</p>
      <p style="margin:0;"><strong>Total Overtime Hours:</strong> ${escapeHtml(totalOvertimeHours)}</p>
    </div>

    <h2 style="margin:24px 0 12px;font-size:16px;color:#111;">Employee Breakdown</h2>
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <thead>
        <tr style="background:#000;color:#fff;">
          <th style="text-align:left;padding:10px 12px;">Name</th>
          <th style="text-align:center;padding:10px 12px;">Contractual Hours</th>
          <th style="text-align:center;padding:10px 12px;">Worked Hours</th>
          <th style="text-align:center;padding:10px 12px;">Over-Time</th>
        </tr>
      </thead>
      <tbody>${tableRows || "<tr><td colspan='4' style='padding:16px;text-align:center;color:#888;'>No clock records for this week.</td></tr>"}</tbody>
    </table>

    <p style="margin:24px 0 0;color:#666;font-size:12px;">Ampracore Clock-in / out — Weekly Report</p>
  </div>
</body>
</html>`;
}

export function startWeeklyTeamHoursReportCron() {
  // Monday 00:00 UK = end of Sunday night / start of the new week (previous Mon–Sun report)
  const schedule = (process.env.WEEKLY_REPORT_CRON || "0 0 * * 1").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        const gate = await isEmailTypeEnabled("weekly_team_hours");
        if (!gate.enabled) {
          console.log(`ℹ Weekly Team Hours skipped (${gate.reason})`);
          return;
        }
        await sendWeeklyTeamHoursReport();
      } catch (err) {
        console.error("Weekly Team Hours report cron error:", err);
      }
    },
    { timezone: "Europe/London" }
  );
  console.log("✔ Weekly Team Hours report cron started (Monday 00:00 UK, env-gated)");
}
