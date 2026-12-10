/**
 * Generate SI-QC-043 sample from TEST-TUBE-001_vector extraction (no DB).
 */
import fs from "fs";
import path from "path";
import { extractDimensionalProposalsFromPdf } from "../src/services/dimensionalInspection/dimensionalExtractionEngine";
import { buildReportSheets, DIMENSIONAL_REPORT_FORM_LABEL } from "../src/services/dimensionalInspection/dimensionalReportPdfService";
import type { DimensionalReportHeaderModel } from "../src/services/dimensionalInspection/dimensionalReportPdfTypes";
import { JobDimensionalPlanRow } from "../src/entity/JobDimensionalPlanRow";
import { mapRowForReport } from "../src/services/dimensionalInspection/dimensionalReportPdfFormat";
import { registerPdfBrowserShutdownHooks } from "../src/pdf/pdfBrowserPool";
import { buildDimensionalInspectionReportHtml } from "../src/services/dimensionalInspection/dimensionalReportPdfHtml";
import { withPdfPage } from "../src/pdf/pdfBrowserPool";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../src/pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../src/pdf/siPdfPageMargins";

const VECTOR = "/Users/prom2/Downloads/TEST-TUBE-001_vector.pdf";
const OUT_DIR = path.resolve(__dirname, "../../tmp/qc043-samples");

registerPdfBrowserShutdownHooks();

async function main() {
  if (!fs.existsSync(VECTOR)) throw new Error(`Missing ${VECTOR}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const extracted = await extractDimensionalProposalsFromPdf(VECTOR, { page: 1, ocrDpi: 300 });
  const rows: JobDimensionalPlanRow[] = extracted.proposals.map((p, idx) =>
    Object.assign(new JobDimensionalPlanRow(), {
      id: idx + 1,
      planVersionId: 1,
      sortIndex: idx,
      ref: idx + 1,
      dimensionText: p.dimensionText,
      minValue: p.minValue,
      maxValue: p.maxValue,
      source: p.source,
      confidence: p.confidence,
      locked: false,
      extractionMetaJson: p.extractionMetaJson,
    })
  );

  const header: DimensionalReportHeaderModel = {
    formCode: DIMENSIONAL_REPORT_FORM_LABEL,
    reportRef: "KNL0036-SAMPLE",
    customer: "Sample Customer",
    partNumber: extracted.header.drawingNo || "TEST-TUBE-001",
    partDescription: extracted.header.title || "Test tube",
    jobNumber: "SAMPLE-521",
    salesOrderNumber: "—",
    drawingNumber: extracted.header.drawingNo || "TEST-TUBE-001",
    drawingRevision: extracted.header.revision || "—",
    quantity: 3,
    units: extracted.header.units || "IN",
    material: extracted.header.material || "—",
    hardness: extracted.header.hardness || "—",
    inspectionDate: new Date().toLocaleDateString("en-GB"),
  };

  const qtyScenarios = [
    { name: "qty3-rows5", qty: 3, rowCount: 5 },
    { name: "qty3-rows25", qty: 3, rowCount: 25 },
    { name: "qty30-rows5", qty: 30, rowCount: 5 },
  ];

  for (const sc of qtyScenarios) {
    const slice = rows.slice(0, Math.min(sc.rowCount, rows.length));
    while (slice.length < sc.rowCount) {
      const i = slice.length;
      slice.push(
        Object.assign(new JobDimensionalPlanRow(), {
          id: 1000 + i,
          planVersionId: 1,
          sortIndex: i,
          ref: i + 1,
          dimensionText: `${(2.1 + i * 0.01).toFixed(3)}`,
          minValue: String(2.1 + i * 0.01 - 0.005),
          maxValue: String(2.1 + i * 0.01 + 0.005),
          source: "manual",
          confidence: "manual",
          locked: false,
          extractionMetaJson: null,
        })
      );
    }
    const h = { ...header, quantity: sc.qty };
    const sheets = buildReportSheets(h, slice, sc.qty, "IN");
    const html = buildDimensionalInspectionReportHtml(sheets, 1);
    const landscape = sc.qty > 6;
    const buf = await withPdfPage(async (page) => {
      await page.setContent(html, { waitUntil: "load" });
      const pdf = await page.pdf({
        format: "A4",
        landscape,
        scale: 0.92,
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: renderPdfHeaderTemplate("QC-043", 1),
        footerTemplate: renderPdfFooterTemplate(header.inspectionDate, 1),
        margin: siPdfReportPageMargins,
      });
      return Buffer.from(pdf);
    });
    const out = path.join(OUT_DIR, `SI-QC-043-TEST-TUBE-${sc.name}.pdf`);
    fs.writeFileSync(out, buf);
    console.log("Wrote", out, "sheets=", sheets.length, "rows=", slice.length, "serialCols=", sc.qty);
  }

  // Default 5-row / job qty 3 full pipeline sample
  const fullBuf = await (async () => {
    // reuse service path by writing temp - simpler: use buildReportSheets only above
    return fs.readFileSync(path.join(OUT_DIR, "SI-QC-043-TEST-TUBE-qty3-rows5.pdf"));
  })();
  const mainOut = path.join(OUT_DIR, "SI-QC-043-TEST-TUBE-extraction-sample.pdf");
  fs.copyFileSync(path.join(OUT_DIR, "SI-QC-043-TEST-TUBE-qty3-rows5.pdf"), mainOut);
  console.log("Main sample:", mainOut);

  console.log("\nExtracted rows for mapping:");
  rows.forEach((r) => {
    console.log(
      JSON.stringify({
        ref: r.ref,
        dimensionText: r.dimensionText,
        min: r.minValue,
        max: r.maxValue,
        source: r.source,
        confidence: r.confidence,
        pdf: mapRowForReport(r, "IN"),
      })
    );
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
