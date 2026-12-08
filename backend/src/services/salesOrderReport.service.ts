import { AppDataSource } from "../config/data-source";
import { SalesOrder } from "../entity/SalesOrder";
import {
  buildSalesOrderReportAggregation,
  buildTrendPoints,
  resolveTrendMode,
  type ReportSalesOrderRow,
  type SalesOrderReportAggregation,
} from "./salesOrderReportAggregation.service";
import {
  formatComparisonPeriodLabel,
  formatGeneratedAtLondon,
  formatReportPeriodLabel,
  londonInclusiveBounds,
  previousPeriodDates,
} from "./salesOrderReportDateRange";
import { generateSalesOrderReportHTML } from "../utils/salesOrderReportHtml";
import { getTemplateSafe } from "../utils/pdfGenerator";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../pdf/siPdfPageMargins";
import puppeteer from "puppeteer";

const REPORT_DOC_CODE = "SO-REPORT";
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

export async function loadSalesOrdersForReport(): Promise<ReportSalesOrderRow[]> {
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const orders = await soRepo.find({
    relations: ["customer"],
    order: { id: "DESC" },
  });
  return orders as ReportSalesOrderRow[];
}

export function aggregateSalesOrderReport(
  allOrders: ReportSalesOrderRow[],
  startDate: string,
  endDate: string
): SalesOrderReportAggregation {
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const trendMode = resolveTrendMode(startDate, endDate);
  const periodOrders = allOrders.filter((o) => {
    if (!o.created_at) return false;
    const t = new Date(o.created_at).getTime();
    const { startUtc, endUtc } = londonInclusiveBounds(startDate, endDate);
    return t >= startUtc.getTime() && t <= endUtc.getTime();
  });
  const trend = buildTrendPoints(periodOrders, startDate, endDate, trendMode);
  return buildSalesOrderReportAggregation(allOrders, startDate, endDate, prevStart, prevEnd, trendMode, trend);
}

export async function generateSalesOrderReportPdfBuffer(
  startDate: string,
  endDate: string
): Promise<Buffer> {
  const allOrders = await loadSalesOrdersForReport();
  const agg = aggregateSalesOrderReport(allOrders, startDate, endDate);
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const comparisonLabel = formatComparisonPeriodLabel(prevStart, prevEnd);
  const periodLabel = formatReportPeriodLabel(startDate, endDate);
  const generatedAt = formatGeneratedAtLondon();

  const template = await getTemplateSafe("sales_order");
  const html = generateSalesOrderReportHTML(agg, {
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
  return `Sales-Order-Report_${startDate}_to_${endDate}.pdf`;
}
