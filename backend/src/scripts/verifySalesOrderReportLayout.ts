/**
 * Renders the report HTML + PDF and saves PNG previews for layout checks.
 * Usage: npx ts-node --transpile-only src/scripts/verifySalesOrderReportLayout.ts
 */
import fs from "fs";
import path from "path";
import puppeteer from "puppeteer";
import { AppDataSource } from "../config/data-source";
import {
  aggregateSalesOrderReport,
  generateSalesOrderReportPdfBuffer,
  loadSalesOrdersForReport,
} from "../services/salesOrderReport.service";
import { generateSalesOrderReportHTML } from "../utils/salesOrderReportHtml";
import { getTemplateSafe } from "../utils/pdfGenerator";
import {
  formatComparisonPeriodLabel,
  formatGeneratedAtLondon,
  formatReportPeriodLabel,
  previousPeriodDates,
} from "../services/salesOrderReportDateRange";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../pdf/siPdfPageMargins";

const START = "2026-10-19";
const END = "2026-10-25";
const OUT = path.resolve(__dirname, "../../test-output/sales-order-reports/verify-layout");

async function main() {
  await AppDataSource.initialize();
  const all = await loadSalesOrdersForReport();
  const agg = aggregateSalesOrderReport(all, START, END);
  const { prevStart, prevEnd } = previousPeriodDates(START, END);
  const template = await getTemplateSafe("sales_order");
  const html = generateSalesOrderReportHTML(agg, {
    periodLabel: formatReportPeriodLabel(START, END),
    generatedAt: formatGeneratedAtLondon(),
    comparisonLabel: formatComparisonPeriodLabel(prevStart, prevEnd),
    template,
    startDate: START,
    endDate: END,
  });

  fs.mkdirSync(OUT, { recursive: true });
  const pdf = await generateSalesOrderReportPdfBuffer(START, END);
  fs.writeFileSync(path.join(OUT, "report.pdf"), pdf);

  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 794, height: 1123 });
  await page.setContent(html, { waitUntil: "load" });
  await page.emulateMediaType("print");
  await page.screenshot({ path: path.join(OUT, "body-full.png"), fullPage: true });

  const pdfPage = await browser.newPage();
  const pdfPath = path.join(OUT, "report.pdf");
  await pdfPage.goto(`file://${pdfPath}`, { waitUntil: "networkidle0" });
  await pdfPage.screenshot({ path: path.join(OUT, "pdf-page1.png"), fullPage: false });

  await browser.close();
  await AppDataSource.destroy();

  console.log("Summary orders:", agg.orderCount, "list rows:", agg.listRows.length);
  console.log("PDF margins (mm):", siPdfReportPageMargins);
  console.log("Wrote:", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
