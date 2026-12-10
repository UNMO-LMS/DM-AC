import type { PdfCircleLikePath } from "../shared/pdf/extractPageGraphics";
import type { PdfTextItem } from "../shared/pdf/types";
import type { DimensionalRowProposal } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  hungarianMinAssignment,
  minCostBalloonAssignment,
} from "../services/dimensionalInspection/extraction/balloonAssignment";
import type { VectorBalloonDetection } from "../services/dimensionalInspection/extraction/balloonVectorDetection";

function balloon(n: number, x: number, y: number): VectorBalloonDetection {
  const circle: PdfCircleLikePath = {
    page: 1,
    bbox: { x: x - 9, y: y - 9, width: 18, height: 18 },
    centerX: x,
    centerY: y,
    radius: 9,
    drawStyle: "bezier_stroke_path",
    usesBezier: true,
    usesLineSegments: false,
  };
  const digit: PdfTextItem = {
    str: String(n),
    x: x - 2,
    y: y - 4,
    width: 4,
    height: 8,
    rotationDeg: 0,
    page: 1,
  };
  return { number: n, circle, digitItem: digit, digitBbox: circle.bbox, drawStyle: "bezier_stroke_path" };
}

function proposal(key: string, x: number, y: number): DimensionalRowProposal {
  return {
    key,
    dimensionText: key,
    minValue: "1",
    maxValue: "2",
    source: "printed",
    confidence: "high",
    extractionMetaJson: {
      bbox: { x, y, width: 40, height: 10 },
      items: [{ str: key, x, y, width: 40, height: 10 }],
    },
  };
}

describe("balloonAssignment (Hungarian)", () => {
  it("hungarianMinAssignment solves a 3×3 toy matrix", () => {
    const cost = [
      [4, 2, 8],
      [3, 9, 1],
      [7, 5, 6],
    ];
    const cols = hungarianMinAssignment(cost);
    expect(cols).toHaveLength(3);
    const usedCols = new Set(cols);
    expect(usedCols.size).toBe(3);
    const total = cols.reduce((s, j, i) => s + cost[i][j], 0);
    expect(total).toBeLessThanOrEqual(12);
    expect(total).toBeGreaterThan(0);
  });

  it("assigns 40 balloons to 40 proposals in under 1 second", () => {
    const balloons: VectorBalloonDetection[] = [];
    const proposals: DimensionalRowProposal[] = [];
    for (let i = 0; i < 40; i++) {
      balloons.push(balloon(i + 1, i * 20, 100 + (i % 7) * 5));
      proposals.push(proposal(`p${i}`, i * 20 + 2, 100 + (i % 7) * 5));
    }
    const t0 = performance.now();
    const pairs = minCostBalloonAssignment(balloons, proposals, (b, p) => {
      const bb = p.extractionMetaJson.bbox as { x: number; y: number; width: number; height: number };
      const dx = b.circle.centerX - (bb.x + bb.width / 2);
      const dy = b.circle.centerY - (bb.y + bb.height / 2);
      return { cost: Math.hypot(dx, dy), method: "nearest" as const };
    });
    const elapsed = performance.now() - t0;
    expect(pairs).toHaveLength(40);
    expect(elapsed).toBeLessThan(1000);
  });

  it("handles more balloons than proposals", () => {
    const balloons = [1, 2, 3, 4, 5].map((n) => balloon(n, n * 30, 200));
    const proposals = [proposal("a", 30, 200), proposal("b", 60, 200), proposal("c", 120, 200)];
    const pairs = minCostBalloonAssignment(balloons, proposals, (b, p) => {
      const bb = p.extractionMetaJson.bbox as { x: number; y: number; width: number; height: number };
      const dx = b.circle.centerX - bb.x;
      return { cost: Math.abs(dx), method: "nearest" };
    });
    expect(pairs).toHaveLength(3);
    const keys = pairs.map((p) => p.proposal.key).sort();
    expect(keys).toEqual(["a", "b", "c"]);
  });

  it("handles more proposals than balloons", () => {
    const balloons = [1, 2].map((n) => balloon(n, n * 50, 300));
    const proposals = ["a", "b", "c", "d", "e"].map((k, i) => proposal(k, (i + 1) * 50, 300));
    const pairs = minCostBalloonAssignment(balloons, proposals, (b, p) => {
      const bb = p.extractionMetaJson.bbox as { x: number; y: number };
      return { cost: Math.abs(b.circle.centerX - bb.x), method: "nearest" };
    });
    expect(pairs).toHaveLength(2);
    expect(pairs.map((p) => p.balloon.number).sort()).toEqual([1, 2]);
  });
});
