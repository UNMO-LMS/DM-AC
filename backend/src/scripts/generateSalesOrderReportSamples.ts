/**
 * Generates sample sales-order report PDFs into backend/test-output/sales-order-reports/
 * Usage: npx ts-node --transpile-only src/scripts/generateSalesOrderReportSamples.ts
 */
import fs from "fs";
import path from "path";
import { addDays, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { AppDataSource } from "../config/data-source";
import {
  aggregateSalesOrderReport,
  generateSalesOrderReportPdfBuffer,
  loadSalesOrdersForReport,
} from "../services/salesOrderReport.service";
import {
  filterOrdersByLondonCreatedRange,
  bucketOf,
  orderAmount,
} from "../services/salesOrderReportAggregation.service";
import { todayLondonDateString } from "../services/salesOrderReportDateRange";

const UK_TZ = "Europe/London";

function shiftLondon(dateStr: string, days: number): string {
  return formatInTimeZone(addDays(parseISO(dateStr), days), UK_TZ, "yyyy-MM-dd");
}

async function main() {
  await AppDataSource.initialize();
  const outDir = path.resolve(__dirname, "../../test-output/sales-order-reports");
  fs.mkdirSync(outDir, { recursive: true });

  const today = todayLondonDateString();
  const scenarios: Array<{ name: string; start: string; end: string }> = [
    { name: "3-days", start: shiftLondon(today, -2), end: today },
    { name: "7-days", start: shiftLondon(today, -6), end: today },
    { name: "14-days", start: shiftLondon(today, -13), end: today },
    { name: "this-month", start: `${formatInTimeZone(new Date(), UK_TZ, "yyyy-MM")}-01`, end: today },
    { name: "empty-future", start: shiftLondon(today, 30), end: shiftLondon(today, 35) },
    { name: "30-day-window", start: shiftLondon(today, -29), end: today },
  ];

  const all = await loadSalesOrdersForReport();
  console.log("── Reconciliation (report agg vs manual London filter) ──");
  for (const s of scenarios.filter((x) => x.name !== "empty-future")) {
    let end = s.end > today ? today : s.end;
    let start = s.start;
    if (start > end) continue;
    const agg = aggregateSalesOrderReport(all, start, end);
    const manual = filterOrdersByLondonCreatedRange(all, start, end);
    const manualValue = manual.reduce(
      (sum, o) => (bucketOf(o.status) === "cancelled" ? sum : sum + orderAmount(o)),
      0
    );
    const statusCounts: Record<string, number> = {};
    for (const o of manual) {
      const b = bucketOf(o.status);
      statusCounts[b] = (statusCounts[b] || 0) + 1;
    }
    const ok =
      agg.orderCount === manual.length &&
      Math.abs(agg.totalValue - manualValue) < 0.01 &&
      agg.draftCount === (statusCounts.draft || 0);
    console.log(
      `${s.name}: count=${agg.orderCount}/${manual.length} value=${agg.totalValue}/${manualValue} draft=${agg.draftCount} status=${JSON.stringify(statusCounts)} => ${ok ? "PASS" : "FAIL"}`
    );
  }

  for (const s of scenarios) {
    let start = s.start;
    let end = s.end > today ? today : s.end;
    if (start > end) {
      console.log(`Skip PDF ${s.name} (empty period after validation)`);
      try {
        const buf = await generateSalesOrderReportPdfBuffer(start, end);
        const file = path.join(outDir, `Sales-Order-Report_${start}_to_${end}_${s.name}.pdf`);
        fs.writeFileSync(file, buf);
        console.log(`Wrote ${file}`);
      } catch {
        /* expected invalid */
      }
      continue;
    }
    const buf = await generateSalesOrderReportPdfBuffer(start, end);
    const file = path.join(outDir, `Sales-Order-Report_${start}_to_${end}_${s.name}.pdf`);
    fs.writeFileSync(file, buf);
    console.log(`Wrote ${file} (${buf.length} bytes)`);
  }

  await AppDataSource.destroy();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
