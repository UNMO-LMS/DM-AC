import { describe, expect, it } from "vitest";
import type { DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import type { DimensionalRasterViewportMeta } from "../../../../api/jobDimensionalInspectionApi";
import { buildOverlayBalloons, leaderAnchorOnUserBbox } from "./balloonOverlayLayout";
import type { BalloonViewport } from "./useBalloonViewport";
import { createPdfViewport, viewportPointToPdf } from "../../../../lib/pdfUserSpace";

const MOCK_META: DimensionalRasterViewportMeta = {
  page: 1,
  dpi: 200,
  scale: 200 / 72,
  width: 1700,
  height: 2200,
  viewBox: [0, 0, 612, 792],
  rotationDeg: 0,
  userUnit: 1,
  drawingFileSha256: null,
};

function mockViewport(): BalloonViewport {
  const vp = createPdfViewport({
    viewBox: MOCK_META.viewBox,
    scale: MOCK_META.scale,
    rotationDeg: MOCK_META.rotationDeg,
    userUnit: MOCK_META.userUnit,
  });
  return {
    vp,
    meta: MOCK_META,
    pdfToRaster: (x, y) => {
      const m = vp.transform;
      return { x: x * m[0] + y * m[2] + m[4], y: x * m[1] + y * m[3] + m[5] };
    },
    rasterToPdf: (x, y) => viewportPointToPdf(x, y, vp),
    userRectToRaster: () => ({ x: 0, y: 0, width: 10, height: 10 }),
    pageUserWidth: 612,
    pageUserHeight: 792,
  };
}

describe("balloonOverlayLayout", () => {
  it("anchors leader on measurement block center (fixed pivot)", () => {
    const bbox = { x0: 300, y0: 400, x1: 360, y1: 420 };
    const pivot = { x: 330, y: 410 };
    expect(leaderAnchorOnUserBbox(100, 410, bbox)).toEqual(pivot);
    expect(leaderAnchorOnUserBbox(100, 600, bbox)).toEqual(pivot);
    expect(leaderAnchorOnUserBbox(330, 350, bbox)).toEqual(pivot);
    expect(leaderAnchorOnUserBbox(330, 500, bbox)).toEqual(pivot);
  });

  it("renders printed balloon at vector circle center", () => {
    const rows: DimensionalPlanRow[] = [
      {
        id: 1,
        ref: 3,
        sortIndex: 0,
        dimensionText: "Ø200",
        minValue: "1",
        maxValue: "2",
        source: "printed",
        confidence: "high",
        locked: false,
        extractionMetaJson: {
          balloonRef: 3,
          balloonCircle: { centerX: 200, centerY: 400, radius: 14 },
          bbox: { x0: 180, y0: 390, x1: 220, y1: 410 },
        },
      },
    ];
    const balloons = buildOverlayBalloons(rows, mockViewport(), true);
    expect(balloons).toHaveLength(1);
    expect(balloons[0].ref).toBe(3);
    expect(balloons[0].printed).toBe(true);
    expect(balloons[0].generated).toBe(false);
  });

  it("uses dashed generated balloons when version has no linked balloons", () => {
    const rows: DimensionalPlanRow[] = [
      {
        id: 2,
        ref: 1,
        sortIndex: 0,
        dimensionText: "10.0",
        minValue: "9.9",
        maxValue: "10.1",
        source: "printed",
        confidence: "high",
        locked: false,
        extractionMetaJson: {
          bbox: { x0: 300, y0: 400, x1: 360, y1: 420 },
        },
      },
    ];
    const balloons = buildOverlayBalloons(rows, mockViewport(), false);
    expect(balloons).toHaveLength(1);
    expect(balloons[0].generated).toBe(true);
    expect(balloons[0].printed).toBe(false);
  });

  it("generates balloons from text-layer x/y when bbox is absent", () => {
    const rows: DimensionalPlanRow[] = [
      {
        id: 3,
        ref: 1,
        sortIndex: 0,
        dimensionText: "2.280",
        minValue: null,
        maxValue: null,
        source: "printed",
        confidence: "high",
        locked: false,
        extractionMetaJson: { method: "text_layer", x: 300, y: 400, page: 1 },
      },
    ];
    const balloons = buildOverlayBalloons(rows, mockViewport());
    expect(balloons).toHaveLength(1);
    expect(balloons[0].generated).toBe(true);
  });

  it("whiteouts original printed circle when balloon was moved", () => {
    const rows: DimensionalPlanRow[] = [
      {
        id: 4,
        ref: 3,
        sortIndex: 0,
        dimensionText: "Ø200",
        minValue: "1",
        maxValue: "2",
        source: "printed",
        confidence: "high",
        locked: false,
        extractionMetaJson: {
          balloonRef: 3,
          balloonPrintedRef: 3,
          balloonUserMoved: true,
          balloonCirclePrinted: { centerX: 200, centerY: 400, radius: 14 },
          balloonCircle: { centerX: 250, centerY: 450, radius: 14 },
          bbox: { x0: 180, y0: 390, x1: 220, y1: 410 },
        },
      },
    ];
    const balloons = buildOverlayBalloons(rows, mockViewport());
    expect(balloons).toHaveLength(1);
    expect(balloons[0].whiteout).toBeTruthy();
    expect(balloons[0].ref).toBe(3);
  });
});
