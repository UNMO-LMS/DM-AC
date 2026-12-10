import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import {
  buildPurchaseOrderReportAggregation,
  buildTrendPoints,
  filterOrdersByLondonCreatedRange,
  resolveTrendMode,
  type ReportPurchaseOrderRow,
} from "./purchaseOrderReportAggregation.service";
import {
  formatComparisonPeriodLabel,
  formatGeneratedAtLondon,
  formatReportPeriodLabel,
  previousPeriodDates,
} from "./salesOrderReportDateRange";
import { generatePurchaseOrderReportHTML } from "../utils/purchaseOrderReportHtml";
import { getTemplateSafe } from "../utils/pdfGenerator";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../pdf/siPdfPageMargins";
import puppeteer from "puppeteer";

const REPORT_DOC_CODE = "PO-REPORT";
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

export async function loadPurchaseOrdersForReport(): Promise<ReportPurchaseOrderRow[]> {
  const repo = AppDataSource.getRepository(PurchaseOrder);
  const orders = await repo.find({
    relations: ["vendor", "customer", "items"],
    order: { createdDate: "DESC" },
  });
  return orders as ReportPurchaseOrderRow[];
}

export function aggregatePurchaseOrderReport(
  allOrders: ReportPurchaseOrderRow[],
  startDate: string,
  endDate: string
) {
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const trendMode = resolveTrendMode(startDate, endDate);
  const periodOrders = filterOrdersByLondonCreatedRange(allOrders, startDate, endDate);
  const trend = buildTrendPoints(periodOrders, startDate, endDate, trendMode);
  return buildPurchaseOrderReportAggregation(
    allOrders,
    startDate,
    endDate,
    prevStart,
    prevEnd,
    trendMode,
    trend
  );
}

export async function generatePurchaseOrderReportPdfBuffer(
  startDate: string,
  endDate: string
): Promise<Buffer> {
  const allOrders = await loadPurchaseOrdersForReport();
  const agg = aggregatePurchaseOrderReport(allOrders, startDate, endDate);
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const comparisonLabel = formatComparisonPeriodLabel(prevStart, prevEnd);
  const periodLabel = formatReportPeriodLabel(startDate, endDate);
  const generatedAt = formatGeneratedAtLondon();

  const template = await getTemplateSafe("purchase_order");
  const html = generatePurchaseOrderReportHTML(agg, {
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
  return `Purchase-Order-Report_${startDate}_to_${endDate}.pdf`;
}
