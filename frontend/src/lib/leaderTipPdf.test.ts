import { describe, expect, it } from "vitest";
import {
  expandMeasurementBlockWithTextItems,
  isMeasurementFragment,
  leaderTipOnMeasurementBlock,
  resolveLeaderMeasurementBlock,
  resolveMeasurementBlockFromMeta,
} from "@shared/balloonLeaderGeometry";
import { markBalloonMoved } from "./balloonPlacement";

describe("measurement block leaders", () => {
  it("recognizes THRU / [mm] / diameter fragments", () => {
    expect(isMeasurementFragment("THRU")).toBe(true);
    expect(isMeasurementFragment("[6.350]")).toBe(true);
    expect(isMeasurementFragment("Ø .250")).toBe(true);
    expect(isMeasurementFragment(".065 X 45°")).toBe(true);
    expect(isMeasurementFragment("NOTES")).toBe(false);
  });

  it("expands seed box with nearby THRU / mm lines", () => {
    const seed = { x0: 100, y0: 200, x1: 140, y1: 212 };
    const block = expandMeasurementBlockWithTextItems(seed, [
      { str: "Ø .250", x: 100, y: 200, width: 40, height: 12 },
      { str: "[6.350]", x: 102, y: 188, width: 36, height: 11 },
      { str: "THRU", x: 105, y: 176, width: 28, height: 11 },
      { str: "1.50", x: 400, y: 400, width: 30, height: 12 },
    ]);
    expect(block.y0).toBeLessThanOrEqual(176);
    expect(block.x1).toBeGreaterThanOrEqual(140);
    expect(block.x1).toBeLessThan(400);
  });

  it("leader tip is fixed at measurement block center regardless of balloon position", () => {
    const block = { x0: 300, y0: 400, x1: 360, y1: 420 };
    const pivot = { x: 330, y: 410 };
    expect(leaderTipOnMeasurementBlock(100, 410, block)).toEqual(pivot);
    expect(leaderTipOnMeasurementBlock(100, 600, block)).toEqual(pivot);
    expect(leaderTipOnMeasurementBlock(330, 350, block)).toEqual(pivot);
    expect(leaderTipOnMeasurementBlock(400, 500, block)).toEqual(pivot);
  });

  it("shrinks oversized seed to tight text fragments", () => {
    // Seed includes empty space under the callout (arrow stem).
    const seed = { x0: 100, y0: 100, x1: 140, y1: 220 };
    const block = expandMeasurementBlockWithTextItems(seed, [
      { str: "Ø .623", x: 100, y: 200, width: 36, height: 10 },
      { str: ".620", x: 108, y: 188, width: 28, height: 10 },
      { str: "[15.824]", x: 102, y: 176, width: 40, height: 10 },
      { str: "[15.748]", x: 102, y: 164, width: 40, height: 10 },
    ]);
    expect(block.y0).toBeGreaterThanOrEqual(164);
    expect(block.y1).toBeLessThanOrEqual(220);
    expect(block.y1 - block.y0).toBeLessThan(70);
  });

  it("clips inflated measurementBlock for leader to ink + pad", () => {
    const meta = {
      measurementBlock: { x0: 100, y0: 200, x1: 140, y1: 240 },
      bbox: { x0: 110, y0: 210, x1: 130, y1: 222 },
      items: [{ str: "1.50", x: 110, y: 210, width: 20, height: 12 }],
    };
    const leader = resolveLeaderMeasurementBlock(meta);
    expect(leader).not.toBeNull();
    expect(leader!.y1).toBeLessThanOrEqual(222 + 6);
    expect(leader!.y1).toBeGreaterThan(220);
  });

  it("prefers measurementBlock over legacy leaderTipPdf", () => {
    const tip = resolveMeasurementBlockFromMeta({
      leaderTipPdf: { x: 1, y: 2 },
      measurementBlock: { x0: 10, y0: 20, x1: 40, y1: 50 },
      bbox: { x0: 100, y0: 100, x1: 120, y1: 110 },
    });
    expect(tip).toEqual({ x0: 10, y0: 20, x1: 40, y1: 50 });
  });

  it("clears leaderTipPdf when balloon is moved", () => {
    const next = markBalloonMoved(
      {
        leaderTipPdf: { x: 1, y: 2 },
        measurementBlock: { x0: 10, y0: 20, x1: 40, y1: 50 },
        balloonCircle: { centerX: 5, centerY: 25, radius: 12 },
      },
      { centerX: 200, centerY: 200, radius: 12 }
    );
    expect(next.leaderTipPdf).toBeUndefined();
    expect(next.balloonUserMoved).toBe(true);
  });
});
