import type { PdfCircleLikePath, PdfLineSegment, PdfPageGraphicsResult } from "../shared/pdf/extractPageGraphics";
import type { PdfTextItem, PdfUserSpaceRect } from "../shared/pdf/types";
import type { DimensionalRowProposal } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import { linkBalloonsToProposals } from "../services/dimensionalInspection/extraction/balloonLinking";
import type { VectorBalloonDetection } from "../services/dimensionalInspection/extraction/balloonVectorDetection";
import fs from "fs";
import path from "path";
import { extractDimensionalProposalsFromPdf } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  exclusionRegionsForBalloonFixture,
  type BalloonGroundTruthFile,
} from "../services/dimensionalInspection/extraction/dimensionalExtractionHarness";

function balloon(cx: number, cy: number, n: number): VectorBalloonDetection {
  const circle: PdfCircleLikePath = {
    page: 1,
    bbox: { x: cx - 9, y: cy - 9, width: 18, height: 18 },
    centerX: cx,
    centerY: cy,
    radius: 9,
    drawStyle: "bezier_stroke_path",
    usesBezier: true,
    usesLineSegments: false,
  };
  const digit: PdfTextItem = { str: String(n), x: cx - 2, y: cy - 4, width: 4, height: 8, rotationDeg: 0, page: 1 };
  return {
    number: n,
    circle,
    digitItem: digit,
    digitBbox: { x: cx - 2, y: cy - 4, width: 4, height: 8 },
    drawStyle: "bezier_stroke_path",
  };
}

function line(x0: number, y0: number, x1: number, y1: number): PdfLineSegment {
  const bbox: PdfUserSpaceRect =
    x0 <= x1
      ? { x: x0, y: Math.min(y0, y1) - 0.5, width: x1 - x0, height: 1 }
      : { x: Math.min(x0, x1), y: y0, width: 1, height: Math.abs(y1 - y0) };
  return { page: 1, bbox, drawStyle: "thin_line", length: Math.max(x1 - x0, Math.abs(y1 - y0)) };
}

function proposal(key: string, bbox: PdfUserSpaceRect, text: string): DimensionalRowProposal {
  return {
    key,
    dimensionText: text,
    minValue: "1.0",
    maxValue: "2.0",
    source: "printed",
    confidence: "high",
    extractionMetaJson: {
      bbox,
      items: [{ str: text, x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height }],
    },
  };
}

describe("balloonLinking (6d)", () => {
  it("leader link beats nearer decoy dimension", () => {
    const bal = balloon(100, 200, 1);
    const target = proposal("target", { x: 280, y: 198, width: 40, height: 10 }, "Ø50.00 ±0.1");
    const decoy = proposal("decoy", { x: 150, y: 198, width: 30, height: 10 }, "10.0 ±0.2");
    const leader = line(109, 200, 280, 200);
    const res = linkBalloonsToProposals({
      proposals: [decoy, target],
      balloons: [bal],
      lineSegments: [leader],
    });
    expect(res.stats.leader).toBe(1);
    const linked = res.proposals.find((p) => p.key === "target");
    expect(linked?.extractionMetaJson.balloonRef).toBe(1);
    expect(linked?.extractionMetaJson.linkMethod).toBe("leader");
    expect(res.proposals.find((p) => p.key === "decoy")?.extractionMetaJson.balloonRef).toBeUndefined();
  });

  it("flags ambiguous when two nearest targets tie on baseline and distance", () => {
    const bal = balloon(50, 100, 2);
    const a = proposal("a", { x: 80, y: 95, width: 20, height: 10 }, "A");
    const b = proposal("b", { x: 80, y: 95, width: 20, height: 10 }, "B");
    b.key = "b";
    const res = linkBalloonsToProposals({
      proposals: [a, b],
      balloons: [bal],
      lineSegments: [],
    });
    expect(res.stats.unlinked).toBe(1);
    expect(res.stats.ambiguous).toBe(1);
    expect(res.proposals.find((p) => p.key === "a")?.extractionMetaJson.warnings).toContain("ambiguous_link");
    expect(res.proposals.find((p) => p.key === "b")?.extractionMetaJson.warnings).toContain("ambiguous_link");
    expect(res.proposals.every((p) => p.extractionMetaJson.balloonRef == null)).toBe(true);
  });

  const FIXTURE_DIR = path.resolve(__dirname, "fixtures/balloon-drawings");
  const BALLOON_PDF = path.join(FIXTURE_DIR, "balloon_drawings_all_6.pdf");
  const GROUND_TRUTH = path.join(FIXTURE_DIR, "balloon_drawings_ground_truth.json");
  const hasFixture = fs.existsSync(BALLOON_PDF) && fs.existsSync(GROUND_TRUTH);

  (hasFixture ? it : it.skip)("page 5 table-edge callout uses nearest link (x≈538)", async () => {
    const gt = JSON.parse(fs.readFileSync(GROUND_TRUTH, "utf8")) as BalloonGroundTruthFile;
    const regions = exclusionRegionsForBalloonFixture(gt);
    const res = await extractDimensionalProposalsFromPdf(BALLOON_PDF, { page: 5, exclusionRegions: regions });
    const ref4 = res.proposals.find((p) => p.extractionMetaJson.balloonRef === 4);
    expect(ref4).toBeDefined();
    expect(ref4?.extractionMetaJson.linkMethod).toBe("nearest");
    const items = ref4?.extractionMetaJson.items as { x?: number }[] | undefined;
    const minX = items?.reduce((m, it) => Math.min(m, it.x ?? 1e9), 1e9);
    expect(minX).toBeGreaterThan(500);
  });
});
