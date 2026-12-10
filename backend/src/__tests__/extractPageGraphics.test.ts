import type { PdfCircleLikePath, PdfPageGraphicsResult } from "../shared/pdf/extractPageGraphics";
import { extractPageGraphics } from "../shared/pdf/extractPageGraphics";
import { detectVectorBalloonsOnPage } from "../services/dimensionalInspection/extraction/balloonVectorDetection";
import type { PdfTextItem } from "../shared/pdf/types";
import fs from "fs";
import path from "path";

const FIXTURE_DIR = path.resolve(__dirname, "fixtures/pdf-viewport");
const BALLOON_PDF = path.resolve(__dirname, "fixtures/balloon-drawings/balloon_drawings_all_6.pdf");

function item(str: string, x: number, y: number, page = 1): PdfTextItem {
  return { str, x, y, width: 8, height: 10, rotationDeg: 0, page };
}

function fakeGraphics(circle: PdfCircleLikePath): PdfPageGraphicsResult {
  return {
    page: 1,
    pageMeta: { page: 1, viewBox: [0, 0, 612, 792], rotationDeg: 0, userUnit: 1 },
    circleLikePaths: [circle],
    lineSegments: [],
    stats: {
      constructPathSeen: 1,
      constructPathProcessed: 1,
      capped: false,
      strokeMinMax: 1,
      bezierPaths: 1,
      lineHeavyPaths: 0,
      circleLike: 1,
      thinLines: 0,
    },
  };
}

describe("extractPageGraphics (6a)", () => {
  const rotatedPath = path.join(FIXTURE_DIR, "rotated-90.pdf");
  const viewBoxPath = path.join(FIXTURE_DIR, "nonzero-viewbox.pdf");

  it("runs on rotated-90 fixture without error", async () => {
    if (!fs.existsSync(rotatedPath)) return;
    const g = await extractPageGraphics(rotatedPath, 1);
    expect(g.pageMeta.rotationDeg).toBe(90);
    expect(g.stats.constructPathProcessed).toBeGreaterThanOrEqual(0);
  });

  it("runs on non-zero viewBox fixture", async () => {
    if (!fs.existsSync(viewBoxPath)) return;
    const g = await extractPageGraphics(viewBoxPath, 1);
    expect(g.pageMeta.viewBox[0]).toBe(100);
    expect(g.pageMeta.viewBox[1]).toBe(50);
  });
});

describe("balloonVectorDetection unit (6b)", () => {
  const circle: PdfCircleLikePath = {
    page: 1,
    bbox: { x: 290, y: 240, width: 18, height: 18 },
    centerX: 299,
    centerY: 249,
    radius: 9,
    drawStyle: "bezier_stroke_path",
    usesBezier: true,
    usesLineSegments: false,
  };

  it("accepts digit whose center is inside bezier-stroked circle", () => {
    const g = fakeGraphics(circle);
    const res = detectVectorBalloonsOnPage(g, [item("3", 297, 247)], undefined);
    expect(res.detected).toHaveLength(1);
    expect(res.detected[0].number).toBe(3);
    expect(res.detected[0].drawStyle).toBe("bezier_stroke_path");
  });

  it("accepts digit inside near-circular path built from line segments", () => {
    const lineCircle: PdfCircleLikePath = {
      ...circle,
      drawStyle: "line_stroke_path",
      usesBezier: false,
      usesLineSegments: true,
    };
    const g = fakeGraphics(lineCircle);
    const res = detectVectorBalloonsOnPage(g, [item("7", 297, 247)], undefined);
    expect(res.detected).toHaveLength(1);
    expect(res.detected[0].number).toBe(7);
  });

  it("rejects digit outside circle", () => {
    const g = fakeGraphics(circle);
    const res = detectVectorBalloonsOnPage(g, [item("3", 50, 50)], undefined);
    expect(res.detected).toHaveLength(0);
    expect(res.orphanCircles).toHaveLength(1);
  });

  it("rejects table-region digit via exclusion", () => {
    const g = fakeGraphics(circle);
    const digit = item("2", 298, 248);
    const regions = [{ page: 1, x0: 200, y0: 200, x1: 400, y1: 400, label: "table" }];
    const res = detectVectorBalloonsOnPage(g, [digit], regions);
    expect(res.detected).toHaveLength(0);
  });

  it("rejects lone 4X count token as balloon digit", () => {
    const g = fakeGraphics(circle);
    const res = detectVectorBalloonsOnPage(g, [item("4X", 297, 247)], undefined);
    expect(res.detected).toHaveLength(0);
  });
  it("rejects wide rectangle (not passed as circle candidate)", () => {
    const rect: PdfCircleLikePath = {
      ...circle,
      bbox: { x: 0, y: 0, width: 100, height: 8 },
      radius: 50,
    };
    const g = fakeGraphics(rect);
    expect(g.circleLikePaths[0].bbox.width).toBeGreaterThan(g.circleLikePaths[0].bbox.height * 3);
    const res = detectVectorBalloonsOnPage(g, [item("1", 299, 249)], undefined);
    expect(res.detected).toHaveLength(0);
  });
});
