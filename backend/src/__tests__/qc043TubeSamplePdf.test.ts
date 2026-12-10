/**
 * One-shot sample PDF generator (local fixtures). Run:
 *   GENERATE_QC043_SAMPLES=1 npx jest src/__tests__/qc043TubeSamplePdf.test.ts
 */
import fs from "fs";
import path from "path";
import { extractDimensionalProposalsFromPdf } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  buildReportSheets,
  DIMENSIONAL_REPORT_FORM_LABEL,
  reportUsesLandscape,
} from "../services/dimensionalInspection/dimensionalReportPdfService";
import type { DimensionalReportHeaderModel } from "../services/dimensionalInspection/dimensionalReportPdfTypes";
import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import { registerPdfBrowserShutdownHooks, withPdfPage } from "../pdf/pdfBrowserPool";
import { buildDimensionalInspectionReportHtml } from "../services/dimensionalInspection/dimensionalReportPdfHtml";
import { renderPdfFooterTemplate, renderPdfHeaderTemplate } from "../pdf/siPdfChrome";
import { siPdfReportPageMargins } from "../pdf/siPdfPageMargins";

const run = process.env.GENERATE_QC043_SAMPLES === "1";
const VECTOR = "/Users/prom2/Downloads/TEST-TUBE-001_vector.pdf";
const OUT_DIR = path.resolve(__dirname, "../../tmp/qc043-samples");

registerPdfBrowserShutdownHooks();

(run && fs.existsSync(VECTOR) ? describe : describe.skip)("QC-043 TEST-TUBE sample PDFs", () => {
  jest.setTimeout(300_000);

  it("writes sample PDFs for qty/row scenarios", async () => {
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
      { name: "qty30-rows25", qty: 30, rowCount: 25 },
    ];

    const sheetCounts: Record<string, number> = {};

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
      sheetCounts[sc.name] = sheets.length;
      const html = buildDimensionalInspectionReportHtml(sheets, 1);
      const landscape = reportUsesLandscape(sc.qty);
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
    }

    fs.copyFileSync(
      path.join(OUT_DIR, "SI-QC-043-TEST-TUBE-qty3-rows5.pdf"),
      path.join(OUT_DIR, "SI-QC-043-TEST-TUBE-extraction-sample.pdf")
    );

    console.log("OUT_DIR", OUT_DIR);
    console.log("sheetCounts", JSON.stringify(sheetCounts));
    console.log("extractedRows", rows.length);
    expect(sheetCounts["qty3-rows5"]).toBe(1);
    expect(sheetCounts["qty3-rows25"]).toBe(2);
    expect(sheetCounts["qty30-rows5"]).toBe(3);
    expect(sheetCounts["qty30-rows25"]).toBe(6);
  });
});
