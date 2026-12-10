/**
 * One-time generator for PR-0 viewport fixtures (run from backend/).
 * Commits: src/__tests__/fixtures/pdf-viewport/{rotated-90,nonzero-viewbox}.pdf
 */
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "../src/__tests__/fixtures/pdf-viewport");

const pdfLibPath = pathToFileURL(
  path.resolve(__dirname, "../../frontend/node_modules/pdf-lib/cjs/index.js")
).href;

const { PDFDocument, StandardFonts, rgb, degrees } = await import(pdfLibPath);

async function main() {
  fs.mkdirSync(outDir, { recursive: true });

  {
    const doc = await PDFDocument.create();
    const page = doc.addPage([612, 792]);
    page.setRotation(degrees(90));
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText("VIEWPORT_MARKER_90", {
      x: 120,
      y: 400,
      size: 14,
      font,
      color: rgb(0, 0, 0),
    });
    page.drawText("DECIMAL_2.500", {
      x: 120,
      y: 360,
      size: 12,
      font,
    });
    fs.writeFileSync(path.join(outDir, "rotated-90.pdf"), await doc.save());
  }

  {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.setMediaBox(100, 50, 500, 350);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText("VIEWPORT_MARKER_VB", {
      x: 120,
      y: 200,
      size: 14,
      font,
    });
    page.drawText("DECIMAL_1.250", {
      x: 120,
      y: 170,
      size: 12,
      font,
    });
    fs.writeFileSync(path.join(outDir, "nonzero-viewbox.pdf"), await doc.save());
  }

  console.log("Wrote viewport fixtures to", outDir);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
