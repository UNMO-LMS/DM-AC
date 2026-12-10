import path from "path";
import fs from "fs";
import puppeteer from "puppeteer";
import { subDays, addDays, format } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { Quotation } from "../entity/Quotation";
import { SalesOrder } from "../entity/SalesOrder";
import { ClockSession } from "../entity/ClockSession";
import { User } from "../entity/User";
import { MachinistAbsence } from "../entity/MachinistAbsence";
import {
  WeeklyOverviewEmailProps,
  BusinessOverviewKpi,
  DailyProfitMetric,
  EmployeeAttendanceRow,
  renderWeeklyOverviewEmailHtml,
} from "../templates/WeeklyOverviewEmail";
import {
  clockInImagesUrl,
  pruneUnusedCidAttachments,
  resolveEmailAssetBase,
  usesHostedEmailAssets,
} from "./emailAssetBase";
import { sendMailSafe } from "../config/mailer";
import { COMPANY_WEBSITE } from "../constants/company";

const UK_TZ = "Europe/London";
const CLOCK_IN_IMAGES_DIR = path.join(__dirname, "..", "..", "public", "assets", "clock-in-email", "images");
const WEEKLY_OVERVIEW_IMAGES_DIR = path.join(__dirname, "..", "..", "public", "assets", "emails", "weekly-overview");
const WEEKLY_OVERVIEW_ICONS_DIR = path.join(__dirname, "..", "..", "public", "assets", "emails", "weekly-overview", "icons");
const NEW_TASK_IMAGES_DIR = path.join(__dirname, "..", "..", "public", "assets", "emails", "new-task");

async function generateDynamicSparklinePng(
  values: number[],
  filename: string,
  strokeColor: string = "#b91c1c",
  fillColor: string = "#FEE2E2"
): Promise<void> {
  const width = 110;
  const height = 64;
  const padX = 8;
  const padY = 10;

  const vals = values && values.length === 7 ? values : [0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(...vals, 1);
  const min = Math.min(...vals, 0);
  const range = max - min || 1;

  const points = vals.map((val, i) => {
    const x = Math.round(padX + (i / 6) * (width - 2 * padX));
    const y = Math.round(height - padY - ((val - min) / range) * (height - 2 * padY));
    return { x, y };
  });

  const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaD = `${pathD} L ${points[6].x} ${height - 2} L ${points[0].x} ${height - 2} Z`;
  const lastPoint = points[6];

  const html = `<!DOCTYPE html>
<html>
<head><style>body { margin: 0; padding: 0; background: transparent; overflow: hidden; }</style></head>
<body>
  <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="${areaD}" fill="${fillColor}" opacity="0.65" />
    <path d="${pathD}" stroke="${strokeColor}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="${lastPoint.x}" cy="${lastPoint.y}" r="6" fill="${strokeColor}" />
  </svg>
</body>
</html>`;

  let browser;
  try {
    if (!fs.existsSync(WEEKLY_OVERVIEW_ICONS_DIR)) {
      fs.mkdirSync(WEEKLY_OVERVIEW_ICONS_DIR, { recursive: true });
    }
    browser = await puppeteer.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 110, height: 64, deviceScaleFactor: 2 });
    await page.setContent(html);
    const filePath = path.join(WEEKLY_OVERVIEW_ICONS_DIR, filename);
    await page.screenshot({ path: filePath, type: "png", omitBackground: true });
  } catch (err) {
    console.warn(`Failed to generate dynamic sparkline ${filename}:`, err);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

function formatDateRev(d: Date): string {
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = String(d.getFullYear()).slice(-2);
  return `${day}/${month}/${year}`;
}

function formatWeekRangeLabel(startDate: Date, endDate: Date): string {
  const startDay = formatInTimeZone(startDate, UK_TZ, "dd");
  const startMonth = formatInTimeZone(startDate, UK_TZ, "MMMM");
  const endDay = formatInTimeZone(endDate, UK_TZ, "dd");
  const endMonth = formatInTimeZone(endDate, UK_TZ, "MMMM");
  const year = formatInTimeZone(endDate, UK_TZ, "yyyy");
  return `${startDay} ${startMonth} - ${endDay} ${endMonth} ${year}`;
}

export interface WeeklyOverviewData {
  dateRangeLabel: string;
  revDate: string;
  purchaseOrdersKpi: BusinessOverviewKpi;
  quotationsKpi: BusinessOverviewKpi;
  salesOrdersKpi: BusinessOverviewKpi;
  profitOverview: DailyProfitMetric[];
  attendanceSummary: {
    clockInCount: number;
    clockOutCount: number;
    overtimeCount: number;
    onLeaveCount: number;
  };
  attendanceRows: EmployeeAttendanceRow[];
}

export async function fetchWeeklyOverviewData(targetDate: Date = new Date()): Promise<WeeklyOverviewData> {
  const ukDateStr = formatInTimeZone(targetDate, UK_TZ, "yyyy-MM-dd");
  const ukNoon = fromZonedTime(`${ukDateStr}T12:00:00`, UK_TZ);
  const isoDay = Number(formatInTimeZone(ukNoon, UK_TZ, "i")); // 1=Mon...7=Sun
  const daysSinceMonday = isoDay - 1;
  const thisMonday = subDays(ukNoon, daysSinceMonday);

  // Report on the previous completed week (Mon – Sun)
  const monday = subDays(thisMonday, 7);
  const sunday = addDays(monday, 6);

  // Comparison week (week prior to report week)
  const prevMonday = subDays(monday, 7);
  const prevSunday = addDays(prevMonday, 6);

  // ── Correct UTC boundaries ──────────────────────────────────────────────────
  // fromZonedTime converts "UK-date midnight" to the correct UTC instant,
  // handling BST (UTC+1) and GMT (UTC+0) automatically.
  const startUtc   = fromZonedTime(`${formatInTimeZone(monday,    UK_TZ, "yyyy-MM-dd")}T00:00:00`, UK_TZ);
  const endUtc     = fromZonedTime(`${formatInTimeZone(sunday,    UK_TZ, "yyyy-MM-dd")}T23:59:59`, UK_TZ);
  const prevStartUtc = fromZonedTime(`${formatInTimeZone(prevMonday, UK_TZ, "yyyy-MM-dd")}T00:00:00`, UK_TZ);
  const prevEndUtc   = fromZonedTime(`${formatInTimeZone(prevSunday, UK_TZ, "yyyy-MM-dd")}T23:59:59`, UK_TZ);

  // ISO strings for TypeORM queries
  const startIso     = startUtc.toISOString();
  const endIso       = endUtc.toISOString();
  const prevStartIso = prevStartUtc.toISOString();
  const prevEndIso   = prevEndUtc.toISOString();

  // UK date strings for `date`-type column comparisons (absence start/end)
  const startDateStr = formatInTimeZone(monday, UK_TZ, "yyyy-MM-dd");
  const endDateStr   = formatInTimeZone(sunday, UK_TZ, "yyyy-MM-dd");

  const dateRangeLabel = formatWeekRangeLabel(monday, sunday);
  const revDate = formatDateRev(new Date());

  const poRepo      = AppDataSource.getRepository(PurchaseOrder);
  const quoteRepo   = AppDataSource.getRepository(Quotation);
  const soRepo      = AppDataSource.getRepository(SalesOrder);
  const sessionRepo = AppDataSource.getRepository(ClockSession);
  const userRepo    = AppDataSource.getRepository(User);
  const absenceRepo = AppDataSource.getRepository(MachinistAbsence);

  // ── 1. Business Overview KPIs ─────────────────────────────────────────────
  let poCount = 0, prevPoCount = 0;
  let quoteCount = 0, prevQuoteCount = 0;
  let soCount = 0, prevSoCount = 0;

  try {
    poCount = await poRepo
      .createQueryBuilder("po")
      .where("po.createdDate >= :startIso AND po.createdDate <= :endIso", { startIso, endIso })
      .getCount();
    prevPoCount = await poRepo
      .createQueryBuilder("po")
      .where("po.createdDate >= :prevStartIso AND po.createdDate <= :prevEndIso", { prevStartIso, prevEndIso })
      .getCount();

    quoteCount = await quoteRepo
      .createQueryBuilder("q")
      .where("q.createdAt >= :startIso AND q.createdAt <= :endIso", { startIso, endIso })
      .getCount();
    prevQuoteCount = await quoteRepo
      .createQueryBuilder("q")
      .where("q.createdAt >= :prevStartIso AND q.createdAt <= :prevEndIso", { prevStartIso, prevEndIso })
      .getCount();

    soCount = await soRepo
      .createQueryBuilder("so")
      .where("so.created_at >= :startIso AND so.created_at <= :endIso", { startIso, endIso })
      .getCount();
    prevSoCount = await soRepo
      .createQueryBuilder("so")
      .where("so.created_at >= :prevStartIso AND so.created_at <= :prevEndIso", { prevStartIso, prevEndIso })
      .getCount();
  } catch (err) {
    console.warn("KPI query error:", err);
  }

  const calcChange = (curr: number, prev: number) => {
    if (curr === 0 && prev === 0) return { changePercent: "+0.0%", isPositive: true, count: 0 };
    if (prev === 0) return { changePercent: `+${curr > 0 ? "100.0%" : "0.0%"}`, isPositive: true, count: curr };
    const diff = ((curr - prev) / prev) * 100;
    const sign = diff >= 0 ? "+" : "";
    return { changePercent: `${sign}${diff.toFixed(1)}%`, isPositive: diff >= 0, count: curr };
  };

  const poRes    = calcChange(poCount, prevPoCount);
  const quoteRes = calcChange(quoteCount, prevQuoteCount);
  const soRes    = calcChange(soCount, prevSoCount);

  const purchaseOrdersKpi: BusinessOverviewKpi = { count: poRes.count, changePercent: poRes.changePercent, isPositive: poRes.isPositive };
  const quotationsKpi: BusinessOverviewKpi     = { count: quoteRes.count, changePercent: quoteRes.changePercent, isPositive: quoteRes.isPositive };
  const salesOrdersKpi: BusinessOverviewKpi    = { count: soRes.count, changePercent: soRes.changePercent, isPositive: soRes.isPositive };

  // ── 2. Profit Overview & Dynamic Sparklines (daily, Mon → Sun) ──────────────
  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const profitOverview: DailyProfitMetric[] = [];
  const poTrend: number[] = [];
  const quoteTrend: number[] = [];
  const soTrend: number[] = [];

  for (let i = 0; i < 7; i++) {
    const dayDate = addDays(monday, i);
    const dayStartUtc = fromZonedTime(`${formatInTimeZone(dayDate, UK_TZ, "yyyy-MM-dd")}T00:00:00`, UK_TZ);
    const dayEndUtc   = fromZonedTime(`${formatInTimeZone(dayDate, UK_TZ, "yyyy-MM-dd")}T23:59:59`, UK_TZ);
    const dayStartStr = dayStartUtc.toISOString();
    const dayEndStr   = dayEndUtc.toISOString();

    let daySales = 0;
    let dayPo = 0;
    let dayQuote = 0;
    let dayRev = 0;

    try {
      daySales = await soRepo
        .createQueryBuilder("so")
        .where("so.created_at >= :dayStartStr AND so.created_at <= :dayEndStr", { dayStartStr, dayEndStr })
        .getCount();

      // Actual revenue = sum of SO total_amount created this day
      const revResult = await soRepo
        .createQueryBuilder("so")
        .select("COALESCE(SUM(so.total_amount), 0)", "total")
        .where("so.created_at >= :dayStartStr AND so.created_at <= :dayEndStr", { dayStartStr, dayEndStr })
        .getRawOne();
      dayRev = parseFloat(revResult?.total ?? "0") || 0;

      dayPo = await poRepo
        .createQueryBuilder("po")
        .where("po.createdDate >= :dayStartStr AND po.createdDate <= :dayEndStr", { dayStartStr, dayEndStr })
        .getCount();

      dayQuote = await quoteRepo
        .createQueryBuilder("q")
        .where("q.createdAt >= :dayStartStr AND q.createdAt <= :dayEndStr", { dayStartStr, dayEndStr })
        .getCount();
    } catch {
      /* ignore */
    }

    poTrend.push(dayPo);
    quoteTrend.push(dayQuote);
    soTrend.push(daySales);

    profitOverview.push({
      day: dayNames[i],
      salesOrder: daySales,
      purchaseOrder: dayPo,
      revenue: Math.round(dayRev * 100) / 100,
    });
  }

  // Generate dynamic sparklines based on captured live data
  console.log("\n📊 7-Day Live Daily Counts (Monday → Sunday):");
  console.log("   • Purchase Orders :", poTrend);
  console.log("   • Quotations      :", quoteTrend);
  console.log("   • Sales Orders    :", soTrend);

  try {
    await Promise.all([
      generateDynamicSparklinePng(poTrend, "po-sparkline.png", "#b91c1c", "#FEE2E2"),
      generateDynamicSparklinePng(quoteTrend, "quote-sparkline.png", "#b91c1c", "#FEE2E2"),
      generateDynamicSparklinePng(soTrend, "so-sparkline.png", "#b91c1c", "#FEE2E2"),
    ]);
  } catch (sparkErr) {
    console.warn("Sparkline generation error:", sparkErr);
  }

  // ── 3. Employee Attendance Summary & Table ────────────────────────────────
  const users = await userRepo.find({ select: ["id", "fullName", "email", "role"], order: { fullName: "ASC" } });
  const attendanceRows: EmployeeAttendanceRow[] = [];
  const clockedInUserIds = new Set<number>();
  let totalClockOutSessions = 0;
  let totalOvertimeUsers = 0;
  const onLeaveUserIds = new Set<number>();

  for (const user of users) {
    const fullName = user.fullName || "Employee";

    const sessions = await sessionRepo
      .createQueryBuilder("session")
      .where("session.userId = :userId", { userId: user.id })
      .andWhere("session.clockInAt >= :startIso AND session.clockInAt <= :endIso", { startIso, endIso })
      .orderBy("session.clockInAt", "ASC")
      .getMany();

    let workedMinutes = 0;
    let latestClockInStr = "—";
    let latestClockOutStr = "—";

    if (sessions.length > 0) {
      clockedInUserIds.add(user.id);
      // Show the LAST session's clock-in/out for the week
      const lastSession = sessions[sessions.length - 1];
      if (lastSession.clockInAt) {
        latestClockInStr = formatInTimeZone(new Date(lastSession.clockInAt), UK_TZ, "hh:mm a");
      }
      if (lastSession.clockOutAt) {
        latestClockOutStr = formatInTimeZone(new Date(lastSession.clockOutAt), UK_TZ, "hh:mm a");
      }

      for (const s of sessions) {
        if (s.clockOutAt) totalClockOutSessions++;
        if (s.clockInAt && s.clockOutAt) {
          const diffMs = new Date(s.clockOutAt).getTime() - new Date(s.clockInAt).getTime();
          const raw = Math.max(0, Math.floor(diffMs / 60000));
          const applied = Number((s as any).breakMinutesApplied ?? 0) || 0;
          workedMinutes += Math.max(0, raw - applied);
        }
      }
    }

    const contractualMinutes = 39 * 60; // 39h/week
    const overtimeMins = Math.max(0, workedMinutes - contractualMinutes);
    let overtimeLabel = "—";
    if (overtimeMins > 0) {
      totalOvertimeUsers++;
      const otHours = Math.floor(overtimeMins / 60);
      const otMins  = Math.floor(overtimeMins % 60);
      overtimeLabel = otMins === 0 ? `+${otHours}h` : `+${otHours}h ${otMins}m`;
    }

    // Leave status — startDate/endDate are `date` columns ("yyyy-MM-dd"), compare as strings
    let leaveStatus = "—";
    try {
      const absences = await absenceRepo
        .createQueryBuilder("absence")
        .where("absence.machinistId = :userId", { userId: user.id })
        .andWhere("absence.startDate <= :endDateStr AND absence.endDate >= :startDateStr", { startDateStr, endDateStr })
        .getMany();
      if (absences.length > 0) {
        onLeaveUserIds.add(user.id);
        const absType = absences[0].absenceType || "leave";
        leaveStatus = absType.charAt(0).toUpperCase() + absType.slice(1);
      }
    } catch {
      /* ignore */
    }

    attendanceRows.push({ name: fullName, clockIn: latestClockInStr, clockOut: latestClockOutStr, overtime: overtimeLabel, leaveStatus });
  }

  const attendanceSummary = {
    clockInCount:  clockedInUserIds.size,
    clockOutCount: totalClockOutSessions,
    overtimeCount: totalOvertimeUsers,
    onLeaveCount:  onLeaveUserIds.size,
  };

  return {
    dateRangeLabel,
    revDate,
    purchaseOrdersKpi,
    quotationsKpi,
    salesOrdersKpi,
    profitOverview,
    attendanceSummary,
    attendanceRows,
  };
}


export async function buildReactWeeklyOverviewEmail(
  data: WeeklyOverviewData,
  recipientEmailOrUnsubscribeUrl: string = "#"
): Promise<{
  html: string;
  attachments: Array<{
    filename: string;
    content: Buffer;
    cid?: string;
    contentDisposition?: "inline" | "attachment";
    contentType?: string;
  }>;
}> {
  void recipientEmailOrUnsubscribeUrl;

  const assetBase = resolveEmailAssetBase();
  const useHostedAssets = usesHostedEmailAssets();

  // Image registry: key → { dir, filename }
  const imageMap: Record<string, { dir: string; filename: string }> = {
    "si-logo.png":            { dir: CLOCK_IN_IMAGES_DIR, filename: "emaillogo.png" },
    "header-calender.png":    { dir: CLOCK_IN_IMAGES_DIR, filename: "header-calender.png" },
    "hero-right.png":         { dir: WEEKLY_OVERVIEW_IMAGES_DIR, filename: "hero-right.png" },
    "bottom.png":             { dir: WEEKLY_OVERVIEW_IMAGES_DIR, filename: "bottom.png" },
    "ampracorelogo.png":      { dir: CLOCK_IN_IMAGES_DIR, filename: "ampracorelogo.png" },
    "mail-outline.png":       { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "mail-white.png" },
    "icon-web.png":           { dir: CLOCK_IN_IMAGES_DIR, filename: "social-web.png" },
    "icon-phone.png":         { dir: CLOCK_IN_IMAGES_DIR, filename: "icon-phone.png" },
    "icon-pin.png":           { dir: CLOCK_IN_IMAGES_DIR, filename: "icon-pin.png" },
    "ref-job.png":            { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "biz-header.png" },
    "ref-po.png":             { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "po-icon.png" },
    "ref-cr.png":             { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "quote-icon.png" },
    "ref-so.png":             { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "so-icon.png" },
    "row-priority.png":       { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "profit-header.png" },
    "employee-breakdown.png": { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "attendance-header.png" },
    "TotalEmployees.png":     { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "clock-in.png" },
    "totalovertimehours.png": { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "clock-out.png" },
    "employeeovertime.png":   { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "overtime.png" },
    "employeeabsent.png":     { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "on-leave.png" },
    "sparkline.png":          { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "sparkline.png" },
    "po-sparkline.png":       { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "po-sparkline.png" },
    "quote-sparkline.png":    { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "quote-sparkline.png" },
    "so-sparkline.png":       { dir: WEEKLY_OVERVIEW_ICONS_DIR, filename: "so-sparkline.png" },
    "strategic-watermark.png":{ dir: CLOCK_IN_IMAGES_DIR, filename: "SI-Watermark.png" },
    "dotted-watermark.png":   { dir: CLOCK_IN_IMAGES_DIR, filename: "dotted-watermark.png" },
  };

  const imageAssets: Record<string, string> = {};
  const attachments: Array<{
    filename: string;
    content: Buffer;
    cid?: string;
    contentDisposition?: "inline" | "attachment";
    contentType?: string;
  }> = [];

  for (const [key, spec] of Object.entries(imageMap)) {
    const filePath = path.join(spec.dir, spec.filename);
    const ext = (spec.filename.split(".").pop() || "png").toLowerCase();
    const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png";

    if (useHostedAssets) {
      // Production: public HTTPS URL
      let subPath = "clock-in-email/images";
      if (spec.dir === WEEKLY_OVERVIEW_IMAGES_DIR) subPath = "emails/weekly-overview";
      if (spec.dir === WEEKLY_OVERVIEW_ICONS_DIR) subPath = "emails/weekly-overview/icons";
      if (spec.dir === NEW_TASK_IMAGES_DIR) subPath = "emails/new-task";
      imageAssets[key] = `${assetBase}/assets/${subPath}/${encodeURIComponent(spec.filename)}`;
    } else {
      // CID inline attachment: works reliably across Gmail, Outlook, Thunderbird, Apple Mail
      const cid = "img_" + spec.filename.replace(/[^a-z0-9]/gi, "_");
      imageAssets[key] = `cid:${cid}`;
      if (fs.existsSync(filePath)) {
        attachments.push({
          filename: spec.filename,
          content: fs.readFileSync(filePath),
          cid,
          contentDisposition: "inline",
          contentType: mime,
        });
      } else {
        imageAssets[key] = "";
      }
    }
  }

  const props: WeeklyOverviewEmailProps = {
    dateRangeLabel: data.dateRangeLabel,
    revDate: data.revDate,
    purchaseOrdersKpi: data.purchaseOrdersKpi,
    quotationsKpi: data.quotationsKpi,
    salesOrdersKpi: data.salesOrdersKpi,
    profitOverview: data.profitOverview,
    attendanceSummary: data.attendanceSummary,
    attendanceRows: data.attendanceRows,
    imageAssets,
    dashboardUrl: "https://strategic.ampracore.com/app/dashboard",
    websiteUrl: COMPANY_WEBSITE,
  };

  const html = renderWeeklyOverviewEmailHtml(props);
  // All inline CID images remain properly mapped for email clients
  return { html, attachments: pruneUnusedCidAttachments(html, attachments) };
}


export async function sendWeeklyOverviewReport(
  targetDate: Date = new Date(),
  recipientEmail: string = "tabinnoor2@gmail.com"
): Promise<boolean> {
  const data = await fetchWeeklyOverviewData(targetDate);
  const { html, attachments } = await buildReactWeeklyOverviewEmail(data, recipientEmail);

  return sendMailSafe(
    {
      to: recipientEmail,
      subject: `MRP Weekly Overview Report (${data.dateRangeLabel})`,
      html,
      attachments,
    },
    "weekly_overview"
  );
}
