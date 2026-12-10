import {
  formatComparisonPeriodLabel,
  formatGeneratedAtLondon,
  formatReportPeriodLabel,
  previousPeriodDates,
  startOfCurrentMonthLondon,
  todayLondonDateString,
} from "./salesOrderReportDateRange";
import { aggregateSalesOrderReport, loadSalesOrdersForReport } from "./salesOrderReport.service";
import { aggregatePurchaseOrderReport, loadPurchaseOrdersForReport } from "./purchaseOrderReport.service";
import { aggregateJobReport, loadJobsForReport } from "./jobReport.service";
import { aggregateQuotationReport, loadQuotationsForReport } from "./quotationReport.service";
import { pctChangeLabel } from "./quotationReportAggregation.service";
import { loadDashboardReportSnapshot, type DashboardMonthlyPoint, type DashboardReportSnapshot } from "./dashboardReportData.service";
import { generateExecutiveDashboardReportHTML } from "../utils/executiveDashboardReportHtml";
import { getTemplateSafe } from "../utils/pdfGenerator";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../pdf/siPdfPageMargins";
import puppeteer from "puppeteer";

const REPORT_DOC_CODE = "EXEC-DASH";
const REPORT_REVISION = "02";

export type ExecutiveModuleRow = {
  label: string;
  count: number;
  totalValue: number;
  highlight: string;
  countChange: string;
  valueChange: string;
};

export type SalesVsProductionComparison = {
  salesOrdersCount: number;
  salesTotalValue: number;
  salesValueChange: string;
  salesCompletedCount: number;
  salesDraftCount: number;
  jobsCount: number;
  jobsTotalValue: number;
  jobsValueChange: string;
  jobsCompletedCount: number;
  jobsInProgressCount: number;
  jobsPendingCount: number;
  coverageRatioPct: string;
  fulfillmentStatus: string;
};

export type ExecutiveDashboardAggregation = {
  modules: ExecutiveModuleRow[];
  periodLabel: string;
  comparisonLabel: string;
  pipelineValue: number;
  pipelineChange: string;
  snapshot: DashboardReportSnapshot;
  monthly: DashboardMonthlyPoint[];
  salesVsProduction: SalesVsProductionComparison;
};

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

export async function buildExecutiveDashboardAggregation(
  startDate: string,
  endDate: string
): Promise<ExecutiveDashboardAggregation> {
  const { prevStart, prevEnd } = previousPeriodDates(startDate, endDate);
  const comparisonLabel = formatComparisonPeriodLabel(prevStart, prevEnd);

  const [soAll, poAll, jobAll, qtAll, snapshot] = await Promise.all([
    loadSalesOrdersForReport(),
    loadPurchaseOrdersForReport(),
    loadJobsForReport(),
    loadQuotationsForReport(),
    loadDashboardReportSnapshot(),
  ]);

  const so = aggregateSalesOrderReport(soAll, startDate, endDate);
  const po = aggregatePurchaseOrderReport(poAll, startDate, endDate);
  const jobs = aggregateJobReport(jobAll, startDate, endDate);
  const qt = aggregateQuotationReport(qtAll, startDate, endDate);

  const modules: ExecutiveModuleRow[] = [
    {
      label: "Quotations",
      count: qt.quotationCount,
      totalValue: qt.totalValue,
      highlight: `${qt.pendingCount} pending · ${qt.submittedCount} submitted`,
      countChange: pctChangeLabel(qt.quotationCount, qt.previous.quotationCount, comparisonLabel),
      valueChange: pctChangeLabel(qt.totalValue, qt.previous.totalValue, comparisonLabel),
    },
    {
      label: "Sales orders",
      count: so.orderCount,
      totalValue: so.totalValue,
      highlight: `${so.completedCount} completed · ${so.draftCount} draft`,
      countChange: pctChangeLabel(so.orderCount, so.previous.orderCount, comparisonLabel),
      valueChange: pctChangeLabel(so.totalValue, so.previous.totalValue, comparisonLabel),
    },
    {
      label: "Purchase orders",
      count: po.orderCount,
      totalValue: po.totalValue,
      highlight: `${po.receivedCount} received · ${po.draftCount} draft`,
      countChange: pctChangeLabel(po.orderCount, po.previous.orderCount, comparisonLabel),
      valueChange: pctChangeLabel(po.totalValue, po.previous.totalValue, comparisonLabel),
    },
    {
      label: "Production jobs",
      count: jobs.jobCount,
      totalValue: jobs.totalValue,
      highlight: `${jobs.completedCount} completed · ${jobs.pendingCount} pending`,
      countChange: pctChangeLabel(jobs.jobCount, jobs.previous.jobCount, comparisonLabel),
      valueChange: pctChangeLabel(jobs.totalValue, jobs.previous.totalValue, comparisonLabel),
    },
  ];

  const pipelineValue = modules.reduce((s, m) => s + m.totalValue, 0);
  const prevPipeline =
    qt.previous.totalValue +
    so.previous.totalValue +
    po.previous.totalValue +
    jobs.previous.totalValue;

  const coverageRatio =
    so.totalValue > 0 ? (jobs.totalValue / so.totalValue) * 100 : 100;
  const coverageRatioPct = `${coverageRatio.toFixed(1)}%`;
  const fulfillmentStatus =
    coverageRatio >= 100
      ? "Fully Covered by Production"
      : coverageRatio >= 75
        ? "Moderately Covered"
        : "Production Deficit vs Sales";

  const salesVsProduction: SalesVsProductionComparison = {
    salesOrdersCount: so.orderCount,
    salesTotalValue: so.totalValue,
    salesValueChange: pctChangeLabel(so.totalValue, so.previous.totalValue, comparisonLabel),
    salesCompletedCount: so.completedCount,
    salesDraftCount: so.draftCount,
    jobsCount: jobs.jobCount,
    jobsTotalValue: jobs.totalValue,
    jobsValueChange: pctChangeLabel(jobs.totalValue, jobs.previous.totalValue, comparisonLabel),
    jobsCompletedCount: jobs.completedCount,
    jobsInProgressCount: jobs.inProgressCount,
    jobsPendingCount: jobs.pendingCount,
    coverageRatioPct,
    fulfillmentStatus,
  };

  return {
    modules,
    periodLabel: formatReportPeriodLabel(startDate, endDate),
    comparisonLabel,
    pipelineValue,
    pipelineChange: pctChangeLabel(pipelineValue, prevPipeline, comparisonLabel),
    snapshot,
    monthly: snapshot.monthly,
    salesVsProduction,
  };
}

export async function generateExecutiveDashboardPdfBuffer(
  customStartDate?: string,
  customEndDate?: string
): Promise<Buffer> {
  const startDate = customStartDate || startOfCurrentMonthLondon();
  const endDate = customEndDate || todayLondonDateString();
  const agg = await buildExecutiveDashboardAggregation(startDate, endDate);
  const generatedAt = formatGeneratedAtLondon();
  const template = await getTemplateSafe("sales_order");
  const html = generateExecutiveDashboardReportHTML(agg, { generatedAt, template, startDate, endDate });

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

export function executiveDashboardPdfFilename(customStartDate?: string, customEndDate?: string): string {
  const start = customStartDate || startOfCurrentMonthLondon();
  const end = customEndDate || todayLondonDateString();
  return `Executive-Dashboard_${start}_to_${end}.pdf`;
}
