/**
 * Send one test email using the Ampracore Clock-in email template (Figma redesign).
 * Fetches REAL data from DB when possible; falls back to dummy rows.
 *
 * Usage:
 *   node scripts/send-weekly-email-test.js you@example.com
 *   node scripts/send-weekly-email-test.js --preview
 *
 * Prefers RESEND_API_KEY (same as production mailer). Falls back to real SMTP_*.
 * Placeholder hosts like smtp.example.com are rejected with a clear error.
 */

const nodemailer = require("nodemailer");
const path = require("path");
const fs = require("fs");
const mysql = require("mysql2/promise");

const projectRoot = path.join(__dirname, "..");
const templateDir = path.join(projectRoot, "public", "assets", "AmpraCore Clock-in email");
const templatePath = path.join(templateDir, "email.html");
const imagesDir = path.join(templateDir, "images");

const envLocal = path.join(projectRoot, ".env.local");
if (fs.existsSync(envLocal)) {
  require("dotenv").config({ path: envLocal });
}
require("dotenv").config({ path: path.join(projectRoot, ".env") });

const CONTRACTUAL_MINUTES = 39 * 60;

function fmtHours(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  if (m === 0) return `${h}h`;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

function fmtOvertime(minutes) {
  if (minutes <= 0) return "—";
  return `+${fmtHours(minutes)}`;
}

function fmtOvertimeTotal(minutes) {
  if (minutes <= 0) return "0h";
  const hours = minutes / 60;
  if (Number.isInteger(hours)) return `${hours}h`;
  return `${hours.toFixed(1).replace(/\.0$/, "")}h`;
}

function getLastWeekDateRange() {
  const now = new Date();
  const lastSunday = new Date(now);
  lastSunday.setDate(lastSunday.getDate() - 7);
  const lastMonday = new Date(lastSunday);
  lastMonday.setDate(lastMonday.getDate() - 6);
  const weekStart = lastMonday.toISOString().slice(0, 10);
  const weekEnd = lastSunday.toISOString().slice(0, 10);
  const fmt = (d) =>
    d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const startParts = fmt(lastMonday).split(" ");
  const endParts = fmt(lastSunday).split(" ");
  const dateRangeLabel = `${startParts[0]} ${startParts[1]} - ${endParts[0]} ${endParts[1]}, ${endParts[2]}`;
  const revDate = now.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" });
  return { weekStart, weekEnd, dateRangeLabel, revDate };
}

async function fetchReportData() {
  let conn;
  try {
    conn = await mysql.createConnection({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASS || "",
      database: process.env.DB_NAME || "mrp_db",
    });
  } catch (e) {
    console.warn("DB connection failed, using dummy data:", e.message);
    return null;
  }

  try {
    const { weekStart, weekEnd, dateRangeLabel, revDate } = getLastWeekDateRange();

    let userRows;
    try {
      [userRows] = await conn.query(
        `SELECT id, role, full_name AS fullName FROM users WHERE role IN ('director','admin','machinist') ORDER BY full_name ASC`
      );
    } catch (_) {
      [userRows] = await conn.query(
        `SELECT id, role, fullName FROM users WHERE role IN ('director','admin','machinist') ORDER BY fullName ASC`
      );
    }

    const totalEmployees = userRows?.length ?? 0;
    const userList = userRows || [];

    const [records] = await conn.query(
      `SELECT cr.user_id AS userId, cr.date, cr.total_minutes AS totalMinutes
       FROM clock_records cr
       WHERE cr.date >= ? AND cr.date <= ? AND cr.total_minutes IS NOT NULL
       ORDER BY cr.user_id, cr.date`,
      [weekStart, weekEnd]
    );

    const byUser = new Map();
    for (const r of records) {
      const id = r.userId;
      if (!byUser.has(id)) byUser.set(id, { totalMinutes: 0 });
      byUser.get(id).totalMinutes += Number(r.totalMinutes) || 0;
    }

    let employeesWithOvertime = 0;
    let employeesWithAbsences = 0;
    let totalOvertimeMinutes = 0;
    const rows = [];

    for (const u of userList) {
      const clockData = byUser.get(u.id) || { totalMinutes: 0 };
      const name = u.fullName || `User ${u.id}`;
      const contractual = CONTRACTUAL_MINUTES;
      const worked = clockData.totalMinutes;
      const overtime = Math.max(0, worked - contractual);
      if (overtime > 0) {
        employeesWithOvertime++;
        totalOvertimeMinutes += overtime;
      }
      if (worked <= 0) employeesWithAbsences++;

      rows.push({
        name,
        contractualHours: fmtHours(contractual),
        workedHours: fmtHours(worked),
        overtimeHours: fmtOvertime(overtime),
      });
    }
    rows.sort((a, b) => a.name.localeCompare(b.name));

    return {
      dateRangeLabel,
      revDate,
      totalEmployees,
      employeesWithOvertime,
      employeesWithAbsences,
      totalOvertimeHours: fmtOvertimeTotal(totalOvertimeMinutes),
      rows,
    };
  } catch (e) {
    console.warn("Fetch report data failed, using dummy data:", e.message);
    return null;
  } finally {
    if (conn) await conn.end();
  }
}

function getDummyData() {
  const { dateRangeLabel, revDate } = getLastWeekDateRange();
  return {
    dateRangeLabel,
    revDate,
    totalEmployees: 8,
    employeesWithOvertime: 3,
    employeesWithAbsences: 2,
    totalOvertimeHours: "12.5h",
    rows: [
      { name: "Ali Parvaiz", contractualHours: "39h", workedHours: "39h", overtimeHours: "—" },
      { name: "Jane Smith", contractualHours: "39h", workedHours: "42h 30m", overtimeHours: "+3h 30m" },
      { name: "John Doe", contractualHours: "39h", workedHours: "0h", overtimeHours: "—" },
      { name: "Sarah Lee", contractualHours: "39h", workedHours: "45h 15m", overtimeHours: "+6h 15m" },
      { name: "Mike Brown", contractualHours: "39h", workedHours: "38h", overtimeHours: "—" },
    ],
  };
}

function escapeHtml(s) {
  if (s == null) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildBreakdownRowsHtml(rows) {
  if (!rows.length) {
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
      const cellPad =
        "padding:12px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:500;line-height:1.3;";
      return `<tr>
        <td style="border:1px solid rgba(0,0,0,0.35);border-top:none;${radius}background-color:rgba(253,253,253,0.7);padding:0;">
          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td width="28%" style="${cellPad}color:#000000;">${escapeHtml(r.name)}</td>
              <td width="26%" align="center" style="${cellPad}color:#000000;">${escapeHtml(r.contractualHours)}</td>
              <td width="24%" align="center" style="${cellPad}color:#000000;">${escapeHtml(r.workedHours)}</td>
              <td width="22%" align="center" style="${cellPad}color:#a00000;">${escapeHtml(r.overtimeHours)}</td>
            </tr>
          </table>
        </td>
      </tr>`;
    })
    .join("");
}

function injectData(html, data) {
  const appBase = (process.env.PUBLIC_APP_URL || process.env.APP_URL || "").replace(/\/$/, "");
  const unsubscribeUrl = appBase ? `${appBase}/app/login` : "#";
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
  return html
    .replace(/\{\{DATE_RANGE\}\}/g, escapeHtml(data.dateRangeLabel))
    .replace(/\{\{TOTAL_EMPLOYEES\}\}/g, String(data.totalEmployees))
    .replace(/\{\{EMPLOYEES_WITH_OVERTIME\}\}/g, String(data.employeesWithOvertime))
    .replace(/\{\{EMPLOYEES_WITH_ABSENCES\}\}/g, String(data.employeesWithAbsences))
    .replace(/\{\{TOTAL_OVERTIME_HOURS\}\}/g, escapeHtml(data.totalOvertimeHours))
    .replace(/\{\{REV_DATE\}\}/g, escapeHtml(data.revDate))
    .replace(/\{\{UNSUBSCRIBE_URL\}\}/g, escapeHtml(unsubscribeUrl))
    .replace(/\{\{HELP_URL\}\}/g, escapeHtml(helpUrl))
    .replace(/\{\{LINKEDIN_URL\}\}/g, escapeHtml(linkedinUrl))
    .replace(/\{\{EMAIL_CONTACT_URL\}\}/g, escapeHtml(emailContact))
    .replace(/\{\{WEBSITE_URL\}\}/g, escapeHtml(websiteUrl))
    .replace(/<!--\s*\{\{BREAKDOWN_ROWS\}\}\s*-->/g, buildBreakdownRowsHtml(data.rows));
}

function extractImageRefs(html) {
  const refs = [];
  const re = /src=["']images\/([^"']+)["']/g;
  let m;
  while ((m = re.exec(html)) !== null) refs.push(m[1]);
  return [...new Set(refs)];
}

function isPlaceholderSmtpHost(host) {
  const h = String(host || "").trim().toLowerCase();
  return !h || h === "smtp.example.com" || h.endsWith(".example.com") || h === "localhost";
}

function resolveFromAddress() {
  const raw = (
    process.env.MAIL_FROM ||
    process.env.RESEND_FROM ||
    process.env.SMTP_FROM ||
    process.env.SMTP_USER ||
    ""
  ).trim();
  if (!raw) return `"Ampracore" <noreply@example.com>`;
  if (raw.includes("<") && raw.includes(">")) return raw;
  if (raw.includes("@")) return `"Ampracore" <${raw}>`;
  return `"Ampracore" <${raw}>`;
}

async function sendViaResend({ from, to, subject, html, attachments }) {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const resendAttachments = attachments.map((att) => {
    const entry = {
      filename: att.filename,
      content: Buffer.isBuffer(att.content) ? att.content.toString("base64") : Buffer.from(att.content).toString("base64"),
    };
    if (att.cid) entry.content_id = String(att.cid).replace(/^cid:/i, "");
    if (att.contentDisposition) entry.content_disposition = att.contentDisposition;
    else if (att.cid) entry.content_disposition = "inline";
    const ext = att.filename.split(".").pop()?.toLowerCase();
    if (att.contentType) entry.content_type = att.contentType;
    else if (ext === "png") entry.content_type = "image/png";
    else if (ext === "jpg" || ext === "jpeg") entry.content_type = "image/jpeg";
    return entry;
  });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      attachments: resendAttachments,
    }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Resend API ${res.status}: ${payload.message || payload.name || res.statusText}`);
  }
  return payload.id || "n/a";
}

async function run() {
  const args = process.argv.slice(2);
  const previewOnly = args.includes("--preview");
  const toEmail = args.find((a) => !a.startsWith("--")) || "hamzaparvaiz200227@gmail.com";

  if (!fs.existsSync(templatePath)) {
    console.error("Template not found:", templatePath);
    process.exit(1);
  }

  let data = await fetchReportData();
  if (!data) data = getDummyData();

  let html = fs.readFileSync(templatePath, "utf8");
  html = injectData(html, data);
  const imageFiles = extractImageRefs(html);
  const attachments = [];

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
    html = html.replace(/src=["']images\/([^"']+)["']/g, (_m, file) => {
      return `src="${imagesBase}/${encodeURIComponent(file).replace(/%2F/gi, "/")}"`;
    });
    console.log("Using hosted image URLs from", imagesBase);
  } else {
    for (const file of imageFiles) {
      const filePath = path.join(imagesDir, file);
      if (!fs.existsSync(filePath)) {
        console.warn("Image not found:", filePath);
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
      const srcPattern = new RegExp(
        'src=["\']images/' + file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '["\']',
        "g"
      );
      html = html.replace(srcPattern, `src="cid:${cid}"`);
    }
  }

  if (previewOnly) {
    // Local preview: use file:// image paths so you can open in a browser
    let previewHtml = fs.readFileSync(templatePath, "utf8");
    previewHtml = injectData(previewHtml, data);
    const absImages = path.resolve(imagesDir);
    previewHtml = previewHtml.replace(/src=["']images\//g, `src="file://${absImages}/`);
    const outPath = path.join(templateDir, "preview-local.html");
    fs.writeFileSync(outPath, previewHtml, "utf8");
    console.log("Preview written (no email sent):", outPath);
    console.log("Week:", data.dateRangeLabel, "| Rows:", data.rows.length);
    return;
  }

  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  const smtpHost = (process.env.SMTP_HOST || "").trim();
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const subject = `Weekly Team Hours — ${data.dateRangeLabel} (Test)`;
  const from = resolveFromAddress();

  try {
    if (resendKey) {
      const id = await sendViaResend({ from, to: toEmail, subject, html, attachments });
      console.log("Test email sent via Resend to:", toEmail, "| id:", id, "| Week:", data.dateRangeLabel);
      return;
    }

    if (!smtpHost || !smtpUser || isPlaceholderSmtpHost(smtpHost)) {
      console.error(`
SMTP is not usable (host="${smtpHost || "(empty)"}").

Fix one of these in backend/.env (see backend/.env.email.example):

  1) Recommended — Resend:
       RESEND_API_KEY=re_xxxxx
       RESEND_FROM="Strategic Innovations <enquiries@strategic-innovations.co.uk>"

  2) Or real SMTP (not smtp.example.com):
       SMTP_HOST=smtp.gmail.com   # or smtp.office365.com
       SMTP_PORT=587
       SMTP_USER=your_real_email
       SMTP_PASS=your_app_password

Meanwhile you can preview the design without sending:
  node scripts/send-weekly-email-test.js --preview
`);
      process.exit(1);
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: smtpUser, pass: process.env.SMTP_PASS },
      tls: { rejectUnauthorized: false },
    });

    await transporter.sendMail({
      from,
      to: toEmail,
      subject,
      html,
      attachments,
    });
    console.log(
      "Test email sent via SMTP to:",
      toEmail,
      "| Week:",
      data.dateRangeLabel,
      "| Employees in table:",
      data.rows.length
    );
  } catch (err) {
    console.error("Send failed:", err.message);
    process.exit(1);
  }
}

run();
