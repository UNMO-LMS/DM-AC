import fs from "fs";
import os from "os";
import path from "path";
import {
  cleanupRasterCache,
  createPdfViewport,
  extractTextItems,
  extractToleranceSnippets,
  normalizePageRotation,
  ocrPageFile,
  openPdfDocument,
  pairStackedLimits,
  parseTesseractTsv,
  pdfPointToViewport,
  pdfRectToViewportRect,
  rasterizePdfPage,
  resolveBundledTessdataDir,
  rotationFromTransform,
  viewportPointToPdf,
  viewportRectToPdfRect,
  PdfTextItem,
  PdfViewBox,
} from "../shared/pdf";

/** Local spike fixture PDFs (optional). Tests skip explicitly when files are absent. */
export const DIMENSIONAL_FIXTURE_PDFS = {
  vector: "/Users/prom2/Downloads/TEST-TUBE-001_vector.pdf",
  scan: "/Users/prom2/Downloads/TEST-TUBE-001_scan.pdf",
  knl: "/Users/prom2/Downloads/KNL0036 rfq.pdf",
} as const;

function fixtureExists(p: string): boolean {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

const testWithFixture = (filePath: string, run: typeof test) =>
  fixtureExists(filePath) ? run : test.skip;

describe("shared/pdf — pdfUserSpace (viewBox origins & /Rotate 0/90/180/270)", () => {
  const viewBoxes: Array<{ label: string; viewBox: PdfViewBox }> = [
    { label: "standard zero origin", viewBox: [0, 0, 1190.55, 841.89] },
    { label: "positive non-zero origin", viewBox: [36, 72, 648, 864] },
    { label: "negative non-zero origin", viewBox: [-50, -100, 750, 500] },
  ];

  const rotations: Array<0 | 90 | 180 | 270> = [0, 90, 180, 270];
  const scales = [1, 300 / 72, 400 / 72];
  const userUnits = [1, 2];

  test("normalizePageRotation normalizes positive/negative multiples of 90 and rejects others", () => {
    expect(normalizePageRotation(0)).toBe(0);
    expect(normalizePageRotation(90)).toBe(90);
    expect(normalizePageRotation(180)).toBe(180);
    expect(normalizePageRotation(270)).toBe(270);
    expect(normalizePageRotation(360)).toBe(0);
    expect(normalizePageRotation(-90)).toBe(270);
    expect(normalizePageRotation(-180)).toBe(180);
    expect(() => normalizePageRotation(45)).toThrow(/multiple of 90/i);
  });

  for (const { label, viewBox } of viewBoxes) {
    for (const rotationDeg of rotations) {
      for (const scale of scales) {
        for (const userUnit of userUnits) {
          test(`point & rect round-trip [${label}, rot=${rotationDeg}°, scale=${scale.toFixed(2)}, userUnit=${userUnit}]`, () => {
            const vp = createPdfViewport({ viewBox, scale, rotationDeg, userUnit });

            const rawW = (viewBox[2] - viewBox[0]) * scale * userUnit;
            const rawH = (viewBox[3] - viewBox[1]) * scale * userUnit;
            if (rotationDeg === 90 || rotationDeg === 270) {
              expect(vp.width).toBeCloseTo(rawH, 6);
              expect(vp.height).toBeCloseTo(rawW, 6);
            } else {
              expect(vp.width).toBeCloseTo(rawW, 6);
              expect(vp.height).toBeCloseTo(rawH, 6);
            }

            // Test corners and interior points
            const samplePoints = [
              { x: viewBox[0], y: viewBox[1] },
              { x: viewBox[2], y: viewBox[3] },
              { x: (viewBox[0] + viewBox[2]) / 2, y: (viewBox[1] + viewBox[3]) / 2 },
              { x: viewBox[0] + 123.45, y: viewBox[1] + 234.56 },
            ];

            for (const pt of samplePoints) {
              const vpPt = pdfPointToViewport(pt.x, pt.y, vp);
              // Corners must map within [0, width] x [0, height]
              expect(vpPt.x).toBeGreaterThanOrEqual(-1e-6);
              expect(vpPt.x).toBeLessThanOrEqual(vp.width + 1e-6);
              expect(vpPt.y).toBeGreaterThanOrEqual(-1e-6);
              expect(vpPt.y).toBeLessThanOrEqual(vp.height + 1e-6);

              const back = viewportPointToPdf(vpPt.x, vpPt.y, vp);
              expect(back.x).toBeCloseTo(pt.x, 6);
              expect(back.y).toBeCloseTo(pt.y, 6);
            }

            // Rect round-trip: PDF user space -> viewport rect -> PDF user space
            const pdfRect = {
              x: viewBox[0] + 80,
              y: viewBox[1] + 110,
              width: 160,
              height: 95,
            };
            const vpRect = pdfRectToViewportRect(pdfRect, vp);
            expect(vpRect.width).toBeGreaterThan(0);
            expect(vpRect.height).toBeGreaterThan(0);

            const roundTrip = viewportRectToPdfRect(vpRect, vp);
            expect(roundTrip.x).toBeCloseTo(pdfRect.x, 6);
            expect(roundTrip.y).toBeCloseTo(pdfRect.y, 6);
            expect(roundTrip.width).toBeCloseTo(pdfRect.width, 6);
            expect(roundTrip.height).toBeCloseTo(pdfRect.height, 6);
          });
        }
      }
    }
  }

  testWithFixture(
    DIMENSIONAL_FIXTURE_PDFS.vector,
    test
  )(
    "matches pdfjs-dist native PageViewport transform across rotations 0, 90, 180, 270",
    async () => {
    const vectorPath = DIMENSIONAL_FIXTURE_PDFS.vector;

    const doc = await openPdfDocument(vectorPath);
    try {
      const page = await doc.getPage(1);
      const viewBox = page.view as PdfViewBox;
      for (const rot of rotations) {
        const nativeVp = page.getViewport({ scale: 300 / 72, rotation: rot });
        const ourVp = createPdfViewport({
          viewBox,
          scale: 300 / 72,
          rotationDeg: rot,
          userUnit: page.userUnit || 1,
        });

        expect(ourVp.width).toBeCloseTo(nativeVp.width, 6);
        expect(ourVp.height).toBeCloseTo(nativeVp.height, 6);
        for (let i = 0; i < 6; i++) {
          expect(ourVp.transform[i]).toBeCloseTo(nativeVp.transform[i], 6);
        }

        const nativePt = nativeVp.convertToViewportPoint(288, 622.94);
        const ourPt = pdfPointToViewport(288, 622.94, ourVp);
        expect(ourPt.x).toBeCloseTo(nativePt[0], 6);
        expect(ourPt.y).toBeCloseTo(nativePt[1], 6);
      }
    } finally {
      if (typeof doc?.destroy === "function") {
        await doc.destroy();
      }
    }
  }
  );
});

describe("shared/pdf — stack pairing, rotation & tolerance helpers", () => {
  test("rotationFromTransform extracts baseline degrees from PDF matrix", () => {
    expect(rotationFromTransform([1, 0, 0, 1, 100, 200])).toBe(0);
    expect(rotationFromTransform([0, 1, -1, 0, 100, 200])).toBe(90);
    expect(rotationFromTransform([0, -1, 1, 0, 100, 200])).toBe(-90);
    const cos60 = Math.cos((60 * Math.PI) / 180);
    const sin60 = Math.sin((60 * Math.PI) / 180);
    expect(rotationFromTransform([cos60, sin60, -sin60, cos60, 0, 0])).toBe(60);
  });

  test("pairStackedLimits pairs horizontal stacks and 90°-rotated stacks on the same page only", () => {
    const items: PdfTextItem[] = [
      { str: "0.755", x: 288, y: 622.94, width: 30, height: 10, rotationDeg: 0, page: 1 },
      { str: "0.745", x: 288, y: 611.94, width: 30, height: 10, rotationDeg: 0, page: 1 },
      // Far away decoy on same page
      { str: "0.745", x: 900, y: 100, width: 30, height: 10, rotationDeg: 0, page: 1 },
      // Same coords on page 2 (must not pair with page 1)
      { str: "0.745", x: 288, y: 611.94, width: 30, height: 10, rotationDeg: 0, page: 2 },
      // Rotated 90° vertical wall callout (same y, small dx)
      { str: "0.075", x: 628, y: 510.94, width: 28, height: 10, rotationDeg: 90, page: 1 },
      { str: "0.065", x: 639, y: 510.94, width: 28, height: 10, rotationDeg: 90, page: 1 },
    ];

    const diamPairs = pairStackedLimits(items, /0\.755/, /0\.745/);
    expect(diamPairs).toHaveLength(1);
    expect(diamPairs[0].high.str).toBe("0.755");
    expect(diamPairs[0].low.str).toBe("0.745");
    expect(diamPairs[0].dx).toBe(0);
    expect(diamPairs[0].dy).toBeCloseTo(11, 2);

    const wallPairs = pairStackedLimits(items, /0\.075/, /0\.065/);
    expect(wallPairs).toHaveLength(1);
    expect(wallPairs[0].dx).toBeCloseTo(11, 2);
    expect(wallPairs[0].dy).toBe(0);
    expect(wallPairs[0].high.rotationDeg).toBe(90);
  });

  test("extractToleranceSnippets finds X.XX, X.XXX, and UNLESS OTHERWISE SPECIFIED", () => {
    const items: PdfTextItem[] = [
      { str: "UNLESS OTHERWISE SPECIFIED", x: 725, y: 120, width: 120, height: 8, rotationDeg: 0, page: 1 },
      { str: "X.XX +/- 0.010", x: 725, y: 96, width: 80, height: 8, rotationDeg: 0, page: 1 },
      { str: "X.XXX +/- 0.005", x: 725, y: 84, width: 80, height: 8, rotationDeg: 0, page: 1 },
    ];
    const snippets = extractToleranceSnippets(items);
    expect(snippets.some((s) => s.includes("UNLESS OTHERWISE SPECIFIED"))).toBe(true);
    expect(snippets.some((s) => s.includes("X.XX"))).toBe(true);
    expect(snippets.some((s) => s.includes("X.XXX"))).toBe(true);
  });
});

describe("shared/pdf — raster cache cleanup & bundled Tesseract data", () => {
  test("cleanupRasterCache evicts expired files by TTL and enforces maxFiles", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-cache-test-"));
    try {
      const now = Date.now();
      const createDummy = (name: string, ageMs: number) => {
        const png = path.join(tmpDir, `${name}.png`);
        const meta = `${png}.meta.json`;
        fs.writeFileSync(png, "png");
        fs.writeFileSync(meta, "{}");
        const mtime = new Date(now - ageMs);
        fs.utimesSync(png, mtime, mtime);
        fs.utimesSync(meta, mtime, mtime);
      };

      createDummy("expired", 48 * 3600 * 1000); // 48h old
      createDummy("keep_old", 2 * 3600 * 1000); // 2h old
      createDummy("keep_mid", 1 * 3600 * 1000); // 1h old
      createDummy("keep_new", 10 * 1000); // 10s old

      const res = cleanupRasterCache({
        cacheDir: tmpDir,
        maxAgeMs: 24 * 3600 * 1000,
        maxFiles: 2,
        nowMs: now,
      });

      expect(res.removedFiles).toBe(2); // 1 expired + 1 over maxFiles cap
      expect(res.remainingFiles).toBe(2);
      expect(fs.existsSync(path.join(tmpDir, "expired.png"))).toBe(false);
      expect(fs.existsSync(path.join(tmpDir, "keep_old.png"))).toBe(false);
      expect(fs.existsSync(path.join(tmpDir, "keep_mid.png"))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, "keep_new.png"))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("resolveBundledTessdataDir locates local eng.traineddata", () => {
    const dir = resolveBundledTessdataDir();
    expect(fs.existsSync(path.join(dir, "eng.traineddata"))).toBe(true);
  });

  test("parseTesseractTsv extracts level-5 words with bounding boxes and confidences", () => {
    const sampleTsv = [
      "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
      "1\t1\t0\t0\t0\t0\t0\t0\t1000\t1000\t-1\t",
      "5\t1\t1\t1\t1\t1\t2813\t1947\t100\t31\t91.5\t2.280",
      "5\t1\t1\t1\t1\t2\t842\t2953\t229\t42\t96.0\t0.005/0.010",
    ].join("\n");
    const words = parseTesseractTsv(sampleTsv);
    expect(words).toEqual([
      { text: "2.280", x0: 2813, y0: 1947, x1: 2913, y1: 1978, confidence: 91.5 },
      { text: "0.005/0.010", x0: 842, y0: 2953, x1: 1071, y1: 2995, confidence: 96.0 },
    ]);
  });
});

describe("shared/pdf — local fixture integration (TEST-TUBE vector/scan & KNL0036)", () => {
  const { vector: vectorPdf, scan: scanPdf, knl: knlPdf } = DIMENSIONAL_FIXTURE_PDFS;

  testWithFixture(vectorPdf, test)(
    "TEST-TUBE-001_vector.pdf text layer extracts 31 items, stack pairs, rotated items, and tolerances",
    async () => {
    const { pages, items, pageMetas } = await extractTextItems(vectorPdf);
    expect(pages).toBe(1);
    expect(items.length).toBe(31);
    expect(pageMetas[0].rotationDeg).toBe(0);

    const stack1 = pairStackedLimits(items, /0\.755/, /0\.745/);
    expect(stack1.length).toBeGreaterThanOrEqual(1);

    const stack3 = pairStackedLimits(items, /0\.075/, /0\.065/);
    expect(stack3.length).toBeGreaterThanOrEqual(1);
    expect(Math.abs(stack3[0].high.rotationDeg)).toBe(90);

    const angleItem = items.find((i) => /56°40'/.test(i.str));
    expect(angleItem).toBeDefined();
    expect(angleItem?.rotationDeg).toBe(60);
  },
  30000);

  const scanKnlFixturesReady = fixtureExists(scanPdf) && fixtureExists(knlPdf);
  (scanKnlFixturesReady ? test : test.skip)(
    "TEST-TUBE-001_scan.pdf & KNL0036 rfq.pdf rasterize at 300 DPI + cache hit + bundled OCR",
    async () => {
    const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-raster-fixture-"));
    try {
      const scanRaster1 = await rasterizePdfPage(scanPdf, { dpi: 300, page: 1, cacheDir });
      expect(scanRaster1.fromCache).toBe(false);
      expect(scanRaster1.width).toBeGreaterThan(4000);

      const scanRaster2 = await rasterizePdfPage(scanPdf, { dpi: 300, page: 1, cacheDir });
      expect(scanRaster2.fromCache).toBe(true);

      const scanOcr = await ocrPageFile(scanRaster1.pngPath);
      expect(scanOcr.words.length).toBeGreaterThan(50);
      expect(scanOcr.fullText).toMatch(/2\.280/);
      expect(scanOcr.fullText).toMatch(/0\.005\/0\.010/);

      const knlRaster = await rasterizePdfPage(knlPdf, { dpi: 300, page: 1, cacheDir });
      const knlOcr = await ocrPageFile(knlRaster.pngPath);
      expect(knlOcr.words.length).toBeGreaterThan(80);
      expect(knlOcr.fullText).toMatch(/2\.280/);
    } finally {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    }
  },
  60000);
});
