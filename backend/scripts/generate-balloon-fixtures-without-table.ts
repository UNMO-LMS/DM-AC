/**
 * Vector no-inspection-table fixture PDFs (table paths + table text removed; drawing vectors preserved).
 * npm run generate:balloon-fixtures-no-table
 */
import fs from "fs";
import path from "path";
import { PDFDocument } from "pdf-lib";
import { extractTextItems, extractPageGraphics } from "../src/shared/pdf";
import { extractDimensionalProposalsFromPdf } from "../src/services/dimensionalInspection/dimensionalExtractionEngine";
import { detectVectorBalloonsOnPage } from "../src/services/dimensionalInspection/extraction/balloonVectorDetection";
import { textItemMostlyInsideExclusion } from "../src/services/dimensionalInspection/extraction/exclusionRegions";
import { rebuildPdfPageWithoutTableRegion } from "./lib/rebuildPdfPageWithoutTableRegion";

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src/__tests__/fixtures/balloon-drawings/balloon_drawings_all_6.pdf");
const OUT_DIR = path.join(ROOT, "src/__tests__/fixtures/balloon-drawings/no-inspection-table");
const GT_PATH = path.join(ROOT, "src/__tests__/fixtures/balloon-drawings/balloon_drawings_ground_truth.json");

const TABLE_MASK = { x0: 540, y0: 330, x1: 900, y1: 580, label: "inspection-table" };

async function reportPage(pageNo: number, pdfPath: string) {
  const graphics = await extractPageGraphics(pdfPath, 1);
  const text = await extractTextItems(pdfPath);
  const items = text.items.filter((i) => i.page === 1);
  const region = { page: pageNo, ...TABLE_MASK };
  const tableText = items.filter((i) => textItemMostlyInsideExclusion(i, [region]));
  const vector = detectVectorBalloonsOnPage(graphics, items, undefined);
  const res = await extractDimensionalProposalsFromPdf(pdfPath, { page: 1 });
  const detected = vector.detected.map((d) => d.number).sort((a, b) => a - b);
  console.log(
    [
      `page ${pageNo}:`,
      `circleLike=${graphics.stats.circleLike}`,
      `constructPathSeen=${graphics.stats.constructPathSeen}`,
      `balloons=[${detected.join(",")}]`,
      `rows=${res.proposals.length}`,
      `tableTextLeft=${tableText.length}${tableText.length ? ` (${tableText.map((t) => JSON.stringify(t.str.slice(0, 20))).join("; ")})` : ""}`,
    ].join(" ")
  );
}

async function main() {
  if (!fs.existsSync(SRC)) throw new Error(`Missing ${SRC}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const gt = JSON.parse(fs.readFileSync(GT_PATH, "utf8")) as { pages: { page: number }[] };

  for (const pg of gt.pages) {
    const region = { page: pg.page, ...TABLE_MASK };
    const bytes = await rebuildPdfPageWithoutTableRegion(SRC, pg.page, region);
    const out = path.join(OUT_DIR, `balloon_drawings_page_${pg.page}_no_table.pdf`);
    fs.writeFileSync(out, bytes);
    console.log("wrote", out);
    await reportPage(pg.page, out);
  }

  const combined = await PDFDocument.create();
  for (const pg of gt.pages) {
    const single = path.join(OUT_DIR, `balloon_drawings_page_${pg.page}_no_table.pdf`);
    const sub = await PDFDocument.load(fs.readFileSync(single));
    const [copied] = await combined.copyPages(sub, [0]);
    combined.addPage(copied);
  }
  const allOut = path.join(OUT_DIR, "balloon_drawings_all_6_no_table.pdf");
  fs.writeFileSync(allOut, await combined.save());
  console.log("wrote", allOut);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
