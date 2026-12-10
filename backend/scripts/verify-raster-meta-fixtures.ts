/**
 * PR-B verification: meta dimensions vs rasterizePdfPage for local fixtures.
 * Usage: npx ts-node --transpile-only scripts/verify-raster-meta-fixtures.ts
 */
import fs from "fs";
import path from "path";
import { openPdfDocument, readPdfPageRasterMeta, rasterizePdfPage, normalizePageRotation } from "../src/shared/pdf";

const FIXTURES = {
  vector: "/Users/prom2/Downloads/TEST-TUBE-001_vector.pdf",
  scan: "/Users/prom2/Downloads/TEST-TUBE-001_scan.pdf",
  knlRfq: "/Users/prom2/Downloads/KNL0036 rfq.pdf",
  knlInsp: "/Users/prom2/Downloads/Insp Report KNL0036 Rev1.pdf",
};

function assertEq(a: number, b: number, label: string) {
  if (a !== b) throw new Error(`${label}: meta width/height mismatch meta=${a} raster=${b}`);
}

async function pageRotations(pdfPath: string): Promise<Array<{ page: number; rotate: number; view: number[] }>> {
  const buf = fs.readFileSync(pdfPath);
  const doc = await openPdfDocument(buf);
  const out: Array<{ page: number; rotate: number; view: number[] }> = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      out.push({
        page: p,
        rotate: normalizePageRotation(Number(page.rotate) || 0),
        view: Array.isArray(page.view) ? [...page.view] : [],
      });
    }
  } finally {
    await doc.destroy?.().catch(() => undefined);
  }
  return out;
}

async function verifyFile(label: string, pdfPath: string, page = 1) {
  if (!fs.existsSync(pdfPath)) {
    console.log(`[SKIP] ${label}: missing ${pdfPath}`);
    return null;
  }
  const meta = await readPdfPageRasterMeta(pdfPath, { page, dpi: 300 });
  const cacheDir = fs.mkdtempSync(path.join(require("os").tmpdir(), "meta-verify-"));
  try {
    const raster = await rasterizePdfPage(pdfPath, { dpi: 300, page, cacheDir, useCache: false });
    assertEq(meta.width, raster.width, `${label} width`);
    assertEq(meta.height, raster.height, `${label} height`);
    assertEq(meta.scale, raster.scale, `${label} scale`);
    const row = {
      label,
      page,
      meta: {
        width: meta.width,
        height: meta.height,
        viewBox: meta.viewBox,
        rotationDeg: meta.rotationDeg,
        userUnit: meta.userUnit,
        scale: meta.scale,
      },
      raster: { width: raster.width, height: raster.height, fromCache: raster.fromCache },
      match: true,
    };
    console.log(JSON.stringify(row, null, 2));
    return row;
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
}

async function main() {
  console.log("=== Page rotation / viewBox survey ===\n");
  for (const [name, p] of Object.entries(FIXTURES)) {
    if (!fs.existsSync(p)) continue;
    const pages = await pageRotations(p);
    console.log(name, JSON.stringify(pages));
  }

  console.log("\n=== Meta vs raster dimension checks @ 300 DPI ===\n");
  await verifyFile("TEST-TUBE-001_vector", FIXTURES.vector, 1);
  await verifyFile("TEST-TUBE-001_scan", FIXTURES.scan, 1);
  await verifyFile("KNL0036 rfq", FIXTURES.knlRfq, 1);
  await verifyFile("Insp Report KNL0036 Rev1", FIXTURES.knlInsp, 1);

  console.log("\nDone.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
