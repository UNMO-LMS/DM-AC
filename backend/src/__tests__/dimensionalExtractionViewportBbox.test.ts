import fs from "fs";
import path from "path";
const GOLDEN_PATH = path.resolve(__dirname, "../../../test-fixtures/pdf-viewport-golden.json");
const golden = JSON.parse(fs.readFileSync(GOLDEN_PATH, "utf8")) as {
  rotated90: {
    viewBox: [number, number, number, number];
    scale: number;
    rotationDeg: number;
    userUnit: number;
    viewportPointFraction: { x: number; y: number };
    inversePdfPointMin: { x: number; y: number };
  };
  nonZeroViewBox: {
    viewBox: [number, number, number, number];
    scale: number;
    rotationDeg: number;
    userUnit: number;
    pdfPoint: { x: number; y: number };
    viewportPointMin: { x: number; y: number };
  };
};
import { extractTextItems } from "../shared/pdf/extractTextItems";
import { createPdfViewport, pdfPointToViewport, viewportPointToPdf } from "../shared/pdf/pdfUserSpace";
import {
  bboxInsideEnvelope,
  pageContentEnvelope,
  textItemUserSpaceBbox,
} from "../services/dimensionalInspection/extraction/textItemUserSpaceBbox";
import {
  extractDimensionalProposalsFromPdf,
  extractProposalsFromTextItems,
} from "../services/dimensionalInspection/dimensionalExtractionEngine";
import { STACKED_LIMIT_FORMAT_RULE } from "../services/dimensionalInspection/extraction/stackedLimitRule";

const FIXTURE_DIR = path.resolve(__dirname, "fixtures/pdf-viewport");

describe("PDF user-space text bboxes (PR-0 viewport fixtures)", () => {
  const rotatedPath = path.join(FIXTURE_DIR, "rotated-90.pdf");
  const viewBoxPath = path.join(FIXTURE_DIR, "nonzero-viewbox.pdf");

  it("rotated /Rotate 90 page: text bboxes sit inside viewBox envelope", async () => {
    expect(fs.existsSync(rotatedPath)).toBe(true);
    const result = await extractTextItems(rotatedPath);
    const meta = result.pageMetas[0];
    expect(meta.rotationDeg).toBe(90);
    expect(meta.viewBox).toEqual([0, 0, 612, 792]);

    const marker = result.items.find((i) => i.str.includes("VIEWPORT_MARKER_90"));
    expect(marker).toBeDefined();
    const bbox = textItemUserSpaceBbox(marker!);
    const envelope = pageContentEnvelope(meta);
    expect(bboxInsideEnvelope(bbox, envelope)).toBe(true);

    const g = golden.rotated90;
    const vp = createPdfViewport({
      viewBox: g.viewBox,
      scale: g.scale,
      rotationDeg: g.rotationDeg,
      userUnit: g.userUnit,
    });
    const back = viewportPointToPdf(
      vp.width * g.viewportPointFraction.x,
      vp.height * g.viewportPointFraction.y,
      vp
    );
    expect(Number.isFinite(back.x)).toBe(true);
    expect(Number.isFinite(back.y)).toBe(true);
    expect(back.x).toBeGreaterThanOrEqual(g.inversePdfPointMin.x);
    expect(back.y).toBeGreaterThanOrEqual(g.inversePdfPointMin.y);
  });

  it("non-zero viewBox: text bboxes respect MediaBox origin", async () => {
    expect(fs.existsSync(viewBoxPath)).toBe(true);
    const result = await extractTextItems(viewBoxPath);
    const meta = result.pageMetas[0];
    const g = golden.nonZeroViewBox;
    expect(meta.viewBox[0]).toBe(g.viewBox[0]);
    expect(meta.viewBox[1]).toBe(g.viewBox[1]);

    const marker = result.items.find((i) => i.str.includes("VIEWPORT_MARKER_VB"));
    expect(marker).toBeDefined();
    const bbox = textItemUserSpaceBbox(marker!);
    const vp = createPdfViewport({
      viewBox: g.viewBox,
      scale: g.scale,
      rotationDeg: g.rotationDeg,
      userUnit: g.userUnit,
    });
    const p = pdfPointToViewport(g.pdfPoint.x, g.pdfPoint.y, vp);
    expect(p.x).toBeGreaterThan(g.viewportPointMin.x);
    expect(p.y).toBeGreaterThan(g.viewportPointMin.y);
    expect(bbox.x).toBeGreaterThanOrEqual(g.viewBox[0]);
    expect(bbox.y).toBeGreaterThanOrEqual(g.viewBox[1]);
    expect(bboxInsideEnvelope(bbox, pageContentEnvelope(meta))).toBe(true);
  });

  it("stacked limit rule tags formatRule on R0 proposals (nonzero viewBox)", async () => {
    const result = await extractTextItems(viewBoxPath);
    const { proposals } = extractProposalsFromTextItems(result.items, 1);
    const stack = proposals.find((p) => p.source === "limit_stack");
    expect(stack).toBeDefined();
    expect(stack?.extractionMetaJson?.formatRule).toBe(STACKED_LIMIT_FORMAT_RULE);
    expect(Number(stack?.minValue)).toBeCloseTo(1.25, 3);
    expect(Number(stack?.maxValue)).toBeCloseTo(1.255, 3);
  });
});
