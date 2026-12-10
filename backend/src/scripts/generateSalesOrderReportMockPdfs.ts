/**
 * Offline sample PDFs (no database). Writes to backend/test-output/sales-order-reports/
 * Usage: npx ts-node --transpile-only src/scripts/generateSalesOrderReportMockPdfs.ts
 */
import fs from "fs";
import path from "path";
import { addDays, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import puppeteer from "puppeteer";
import { aggregateSalesOrderReport } from "../services/salesOrderReport.service";
import type { ReportSalesOrderRow } from "../services/salesOrderReportAggregation.service";
import {
  formatComparisonPeriodLabel,
  formatGeneratedAtLondon,
  formatReportPeriodLabel,
  previousPeriodDates,
  todayLondonDateString,
} from "../services/salesOrderReportDateRange";
import { generateSalesOrderReportHTML } from "../utils/salesOrderReportHtml";
import { getTemplateSafe } from "../utils/pdfGenerator";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../pdf/siPdfPageMargins";

const UK_TZ = "Europe/London";

function shiftLondon(dateStr: string, days: number): string {
  return formatInTimeZone(addDays(parseISO(dateStr), days), UK_TZ, "yyyy-MM-dd");
}

function mockOrders(today: string): ReportSalesOrderRow[] {
  const rows: ReportSalesOrderRow[] = [];
  for (let i = 0; i < 35; i++) {
    const day = shiftLondon(today, -(i % 40));
    rows.push({
      id: 11000 + i,
      sales_order_number: `SO-${11000 + i}`,
      customer_name:
        i % 3 === 0 ? "Acme Manufacturing" : i % 3 === 1 ? "Beta Components" : "Gamma Aerospace",
      created_at: `${day}T14:30:00.000Z`,
      total_amount: 1200 + i * 47.5,
      status:
        i % 7 === 0 ? "cancelled" : i % 5 === 0 ? "draft" : i % 4 === 0 ? "completed" : "in progress",
      payment_status: i % 2 === 0 ? "paid" : "unpaid",
      shipped_status: i % 3 === 0 ? "shipped" : i % 3 === 1 ? "partial" : "not_shipped",
    });
  }
  return rows;
}

async function main() {
  const today = todayLondonDateString();
  const orders = mockOrders(today);
  const scenarios = [
    { name: "3-days", start: shiftLondon(today, -2), end: today },
    { name: "7-days", start: shiftLondon(today, -6), end: today },
    { name: "14-days", start: shiftLondon(today, -13), end: today },
    { name: "this-month", start: `${today.slice(0, 7)}-01`, end: today },
    { name: "empty-period", start: "2020-01-01", end: "2020-01-03" },
    { name: "30plus-orders", start: shiftLondon(today, -29), end: today },
  ];

  const template = await getTemplateSafe("sales_order");
  const outDir = path.resolve(__dirname, "../../test-output/sales-order-reports");
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox"] });

  for (const s of scenarios) {
    const agg = aggregateSalesOrderReport(orders, s.start, s.end);
    const { prevStart, prevEnd } = previousPeriodDates(s.start, s.end);
    const html = generateSalesOrderReportHTML(agg, {
      periodLabel: formatReportPeriodLabel(s.start, s.end),
      generatedAt: formatGeneratedAtLondon(),
      comparisonLabel: formatComparisonPeriodLabel(prevStart, prevEnd),
      template,
      startDate: s.start,
      endDate: s.end,
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      scale: 0.96,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: renderPdfHeaderTemplate("SO-REPORT", "01", template),
      footerTemplate: renderPdfFooterTemplate(formatGeneratedAtLondon().split(",")[0], "01", template),
      margin: { ...siPdfReportPageMargins },
    });
    await page.close();
    const file = path.join(outDir, `mock_${s.name}_${s.start}_to_${s.end}.pdf`);
    fs.writeFileSync(file, Buffer.from(pdf));
    console.log(`Wrote ${file} (${pdf.length} bytes)`);
  }

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
