import { Brackets } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import {
  buildJobReportAggregation,
  buildTrendPoints,
  filterJobsByLondonCreatedRange,
  isProductionJobRow,
  resolveTrendMode,
  type ReportJobRow,
} from "./jobReportAggregation.service";
import {
  formatComparisonPeriodLabel,
  formatGeneratedAtLondon,
  formatReportPeriodLabel,
  previousPeriodDates,
} from "./salesOrderReportDateRange";
import { generateJobReportHTML } from "../utils/jobReportHtml";
import { getTemplateSafe } from "../utils/pdfGenerator";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../pdf/siPdfPageMargins";
import puppeteer from "puppeteer";

const REPORT_DOC_CODE = "JOB-REPORT";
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

function mapJobToReportRow(job: SalesOrderItemJob): ReportJobRow {
  const qty = Number(job.item?.quantity || 0);
  const price = Number(job.item?.price || 0);
  const itemCost = qty * price;
  const isOperation =
    job.job_type === "Scheduling" && (job.job_notes || "").includes("Operation:");

  return {
    id: job.id,
    job_number: job.job_number,
    status: job.status,
    created_at: job.created_at,
    job_type: job.job_type,
    job_notes: job.job_notes,
    is_operation: isOperation,
    item_cost: itemCost,
    item_title: job.item?.itemTitle || null,
    customer_name:
      job.item?.salesOrder?.customer_name ||
      job.item?.salesOrder?.customer?.customerName ||
      null,
    sales_order_number: job.item?.salesOrder?.sales_order_number || null,
  };
}

export async function loadJobsForReport(): Promise<ReportJobRow[]> {
  const repo = AppDataSource.getRepository(SalesOrderItemJob);
  const jobs = await repo
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .leftJoinAndSelect("item.salesOrder", "order")
    .leftJoinAndSelect("order.customer", "customer")
    .where("job.job_type = :prodType", { prodType: "Production" })
    .andWhere(
      new Brackets((qb) => {
        qb.where("job.job_notes IS NULL").orWhere("job.job_notes NOT LIKE :opLike", {
          opLike: "%Operation:%",
        });
      })
    )
    .orderBy("job.created_at", "DESC")
    .getMany();

  return jobs.filter((j) => isProductionJobRow(mapJobToReportRow(j))).map(mapJobToReportRow);
}

export function aggregateJobReport(allJobs: ReportJobRow[], startDate: string, endDate: string) {
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const trendMode = resolveTrendMode(startDate, endDate);
  const periodJobs = filterJobsByLondonCreatedRange(allJobs, startDate, endDate);
  const trend = buildTrendPoints(periodJobs, startDate, endDate, trendMode);
  return buildJobReportAggregation(allJobs, startDate, endDate, prevStart, prevEnd, trendMode, trend);
}

export async function generateJobReportPdfBuffer(startDate: string, endDate: string): Promise<Buffer> {
  const allJobs = await loadJobsForReport();
  const agg = aggregateJobReport(allJobs, startDate, endDate);
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const comparisonLabel = formatComparisonPeriodLabel(prevStart, prevEnd);
  const periodLabel = formatReportPeriodLabel(startDate, endDate);
  const generatedAt = formatGeneratedAtLondon();

  const template = await getTemplateSafe("job_traveler");
  const html = generateJobReportHTML(agg, {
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
  return `Job-Report_${startDate}_to_${endDate}.pdf`;
}
