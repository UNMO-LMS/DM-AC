import { AppDataSource } from "../config/data-source";
import { Quotation } from "../entity/Quotation";
import {
  buildQuotationReportAggregation,
  buildTrendPoints,
  filterQuotationsByLondonCreatedRange,
  resolveTrendMode,
  type ReportQuotationRow,
} from "./quotationReportAggregation.service";
import {
  formatComparisonPeriodLabel,
  formatGeneratedAtLondon,
  formatReportPeriodLabel,
  previousPeriodDates,
} from "./salesOrderReportDateRange";
import { generateQuotationReportHTML } from "../utils/quotationReportHtml";
import { getTemplateSafe } from "../utils/pdfGenerator";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../pdf/siPdfPageMargins";
import puppeteer from "puppeteer";

const REPORT_DOC_CODE = "QT-REPORT";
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

function mapQuotationToReportRow(q: Quotation): ReportQuotationRow {
  return {
    id: q.id,
    quotation_number: q.quotation_number,
    status: q.status,
    createdAt: q.createdAt,
    quoted_date: q.quoted_date,
    total_amount: q.total_amount,
    customer_name: q.customer_name,
    customer: q.customer ? { customerName: q.customer.customerName } : null,
  };
}

export async function loadQuotationsForReport(): Promise<ReportQuotationRow[]> {
  const repo = AppDataSource.getRepository(Quotation);
  const rows = await repo
    .createQueryBuilder("q")
    .leftJoinAndSelect("q.customer", "customer")
    .orderBy("q.createdAt", "DESC")
    .getMany();
  return rows.map(mapQuotationToReportRow);
}

export function aggregateQuotationReport(allQuotes: ReportQuotationRow[], startDate: string, endDate: string) {
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const trendMode = resolveTrendMode(startDate, endDate);
  const periodQuotes = filterQuotationsByLondonCreatedRange(allQuotes, startDate, endDate);
  const trend = buildTrendPoints(periodQuotes, startDate, endDate, trendMode);
  return buildQuotationReportAggregation(
    allQuotes,
    startDate,
    endDate,
    prevStart,
    prevEnd,
    trendMode,
    trend
  );
}

export async function generateQuotationReportPdfBuffer(startDate: string, endDate: string): Promise<Buffer> {
  const allQuotes = await loadQuotationsForReport();
  const agg = aggregateQuotationReport(allQuotes, startDate, endDate);
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const comparisonLabel = formatComparisonPeriodLabel(prevStart, prevEnd);
  const periodLabel = formatReportPeriodLabel(startDate, endDate);
  const generatedAt = formatGeneratedAtLondon();

  const template = await getTemplateSafe("quotation");
  const html = generateQuotationReportHTML(agg, {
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
  return `Quotation-Report_${startDate}_to_${endDate}.pdf`;
}
