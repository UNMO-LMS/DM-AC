import { describe, expect, it } from "vitest";
import path from "path";
import { readFileSync } from "fs";
import { createPdfViewport, pdfPointToViewport, viewportPointToPdf } from "./pdfUserSpace";

const golden = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../../test-fixtures/pdf-viewport-golden.json"), "utf8")
) as {
  rotated90: {
    viewBox: [number, number, number, number];
    scale: number;
    rotationDeg: number;
    userUnit: number;
    viewportPointFraction: { x: number; y: number };
    inversePdfPointMin: { x: number; y: number };
    finiteInverse: boolean;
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

describe("pdfUserSpace golden points (shared fixture)", () => {
  it("rotated 90: inverse round-trip within envelope", () => {
    const g = golden.rotated90;
    const vp = createPdfViewport({
      viewBox: g.viewBox,
      scale: g.scale,
      rotationDeg: g.rotationDeg,
      userUnit: g.userUnit,
    });
    const vx = vp.width * g.viewportPointFraction.x;
    const vy = vp.height * g.viewportPointFraction.y;
    const back = viewportPointToPdf(vx, vy, vp);
    expect(g.finiteInverse).toBe(true);
    expect(Number.isFinite(back.x)).toBe(true);
    expect(Number.isFinite(back.y)).toBe(true);
    expect(back.x).toBeGreaterThanOrEqual(g.inversePdfPointMin.x);
    expect(back.y).toBeGreaterThanOrEqual(g.inversePdfPointMin.y);
  });

  it("non-zero viewBox: forward mapping stays above origin", () => {
    const g = golden.nonZeroViewBox;
    const vp = createPdfViewport({
      viewBox: g.viewBox,
      scale: g.scale,
      rotationDeg: g.rotationDeg,
      userUnit: g.userUnit,
    });
    const p = pdfPointToViewport(g.pdfPoint.x, g.pdfPoint.y, vp);
    expect(p.x).toBeGreaterThan(g.viewportPointMin.x);
    expect(p.y).toBeGreaterThan(g.viewportPointMin.y);
  });
});
