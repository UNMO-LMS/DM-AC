import fs from "fs";
import os from "os";
import path from "path";
const VECTOR_PDF = "/Users/prom2/Downloads/TEST-TUBE-001_vector.pdf";
const SCAN_PDF = "/Users/prom2/Downloads/TEST-TUBE-001_scan.pdf";
import { readPdfPageRasterMeta, rasterizePdfPage } from "../shared/pdf/rasterizePdfPage";
import { openPdfDocument, normalizePageRotation } from "../shared/pdf";

const vector = VECTOR_PDF;
const scan = SCAN_PDF;
const knlInsp = "/Users/prom2/Downloads/Insp Report KNL0036 Rev1.pdf";

async function expectMetaMatchesRaster(pdfPath: string, page = 1, dpi = 300) {
  const meta = await readPdfPageRasterMeta(pdfPath, { page, dpi });
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "dim-meta-jest-"));
  try {
    const raster = await rasterizePdfPage(pdfPath, { page, dpi, cacheDir, useCache: false });
    expect(meta.width).toBe(raster.width);
    expect(meta.height).toBe(raster.height);
    expect(meta.scale).toBe(raster.scale);
    expect(meta.rotationDeg).toBe(raster.rotationDeg);
    expect(meta.viewBox).toEqual(raster.viewBox);
    expect(meta.userUnit).toBe(raster.userUnit);
    return { meta, raster };
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
}

const hasVector = fs.existsSync(vector);
const hasScan = fs.existsSync(scan);
const hasKnlInsp = fs.existsSync(knlInsp);

(hasVector ? describe : describe.skip)("readPdfPageRasterMeta — TEST-TUBE vector", () => {
  it("meta dimensions match rasterizePdfPage @ 300 DPI", async () => {
    const { meta } = await expectMetaMatchesRaster(vector, 1, 300);
    expect(meta.page).toBe(1);
    expect(meta.dpi).toBe(300);
    expect(meta.width).toBeGreaterThan(100);
  });
});

(hasScan ? describe : describe.skip)("readPdfPageRasterMeta — TEST-TUBE scan", () => {
  it("meta dimensions match rasterizePdfPage @ 300 DPI", async () => {
    const { meta } = await expectMetaMatchesRaster(scan, 1, 300);
    expect(meta.width).toBeGreaterThan(4000);
  });
});

(hasKnlInsp ? describe : describe.skip)("readPdfPageRasterMeta — non-trivial page props", () => {
  it("reports page rotation and viewBox; meta matches raster", async () => {
    const buf = fs.readFileSync(knlInsp);
    const doc = await openPdfDocument(buf);
    try {
      const page = await doc.getPage(1);
      const rotate = normalizePageRotation(Number(page.rotate) || 0);
      expect([0, 90, 180, 270]).toContain(rotate);
    } finally {
      await doc.destroy?.().catch(() => undefined);
    }
    await expectMetaMatchesRaster(knlInsp, 1, 300);
  });
});
