import { IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { ClockSession } from "../entity/ClockSession";
import {
  buildEmployeeReportAggregation,
  buildTrendPoints,
  filterSessionsByLondonClockInRange,
  resolveTrendMode,
  type ReportClockSessionRow,
  type ReportEmployeeRow,
} from "./employeeReportAggregation.service";
import {
  formatComparisonPeriodLabel,
  formatGeneratedAtLondon,
  formatReportPeriodLabel,
  previousPeriodDates,
} from "./salesOrderReportDateRange";
import { generateEmployeeReportHTML } from "../utils/employeeReportHtml";
import { getTemplateSafe } from "../utils/pdfGenerator";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../pdf/siPdfPageMargins";
import puppeteer from "puppeteer";

const REPORT_DOC_CODE = "EMP-REPORT";
const REPORT_REVISION = "01";

const launchBrowser = async () => {
  const args = ["--no-sandbox", "--disable-setuid-sandbox"];
  const attempts: Parameters<typeof puppeteer.launch>[0][] = [];
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    attempts.push({ headless: true, args, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH });
  }
  attempts.push({ headless: true, args });
  attempts.push({ headless: true, args, channel: "chrome" });

  let lastErr: unknown;
  for (const opts of attempts) {
    try {
      return await puppeteer.launch(opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
};

function mapUser(row: User): ReportEmployeeRow {
  return {
    id: row.id,
    fullName: row.fullName,
    role: row.role,
    designation: row.designation,
    approvalStatus: row.approvalStatus,
    createdAt: row.createdAt,
  };
}

function mapSession(s: ClockSession): ReportClockSessionRow {
  return {
    id: s.id,
    userId: s.userId,
    fullName: s.user?.fullName || `Employee ${s.userId}`,
    clockInAt: s.clockInAt,
    clockOutAt: s.clockOutAt,
    entryType: s.entryType,
  };
}

export async function loadEmployeesForReport(): Promise<ReportEmployeeRow[]> {
  const repo = AppDataSource.getRepository(User);
  const users = await repo.find({
    select: ["id", "fullName", "role", "designation", "approvalStatus", "createdAt"],
    order: { fullName: "ASC" },
  });
  return users.map(mapUser);
}

export async function loadClockSessionsForReport(): Promise<ReportClockSessionRow[]> {
  const repo = AppDataSource.getRepository(ClockSession);
  const sessions = await repo
    .createQueryBuilder("s")
    .leftJoinAndSelect("s.user", "user")
    .where("s.entry_type = :t", { t: "attendance" })
    .orderBy("s.clock_in_at", "DESC")
    .getMany();
  return sessions.map(mapSession);
}

export async function countActiveClockIns(): Promise<number> {
  const repo = AppDataSource.getRepository(ClockSession);
  return repo.count({
    where: { clockOutAt: IsNull(), entryType: "attendance" },
  });
}

export async function aggregateEmployeeReport(
  employees: ReportEmployeeRow[],
  sessions: ReportClockSessionRow[],
  startDate: string,
  endDate: string
) {
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const trendMode = resolveTrendMode(startDate, endDate);
  const periodSessions = filterSessionsByLondonClockInRange(sessions, startDate, endDate);
  const trend = buildTrendPoints(periodSessions, startDate, endDate, trendMode);
  const agg = buildEmployeeReportAggregation(
    employees,
    sessions,
    startDate,
    endDate,
    prevStart,
    prevEnd,
    trendMode,
    trend
  );
  agg.activeNowCount = await countActiveClockIns();
  return agg;
}

export async function generateEmployeeReportPdfBuffer(startDate: string, endDate: string): Promise<Buffer> {
  const [employees, sessions] = await Promise.all([loadEmployeesForReport(), loadClockSessionsForReport()]);
  const agg = await aggregateEmployeeReport(employees, sessions, startDate, endDate);
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const comparisonLabel = formatComparisonPeriodLabel(prevStart, prevEnd);
  const periodLabel = formatReportPeriodLabel(startDate, endDate);
  const generatedAt = formatGeneratedAtLondon();

  const template = await getTemplateSafe("sales_order");
  const html = generateEmployeeReportHTML(agg, {
    periodLabel,
    generatedAt,
    comparisonLabel,
    template,
    startDate,
    endDate,
  });

  const issuedFooter = formatGeneratedAtLondon().split(",")[0];
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    const a4Px = { width: Math.round((210 * 96) / 25.4), height: Math.round((297 * 96) / 25.4) };
    await page.setViewport(a4Px as any);
    await page.setContent(html, { waitUntil: "load" });

    const pdfBuffer = await page.pdf({
      format: "A4",
      scale: 1,
      preferCSSPageSize: false,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: renderPdfHeaderTemplate(REPORT_DOC_CODE, REPORT_REVISION, template),
      footerTemplate: renderPdfFooterTemplate(issuedFooter, REPORT_REVISION, template),
      margin: { ...siPdfReportPageMargins },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
}

export function reportPdfFilename(startDate: string, endDate: string): string {
  return `Employee-Report_${startDate}_to_${endDate}.pdf`;
}
