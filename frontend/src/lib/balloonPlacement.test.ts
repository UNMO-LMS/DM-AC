import { describe, expect, it } from "vitest";
import {
  ensureBalloonCircleOnMeta,
  renumberRowsInsertShift,
  rowUserBbox,
  shouldWhiteoutPrintedBalloon,
} from "./balloonPlacement";

describe("balloonPlacement", () => {
  it("derives bbox from text-layer x/y when bbox missing", () => {
    const b = rowUserBbox({ x: 100, y: 200, page: 1 });
    expect(b).toEqual({ x0: 100, y0: 200, x1: 112, y1: 210 });
  });

  it("generates balloonCircle from x/y so auto balloons appear", () => {
    const meta = ensureBalloonCircleOnMeta({ x: 100, y: 200, page: 1 });
    expect(meta?.balloonGenerated).toBe(true);
    expect(meta?.balloonCircle).toMatchObject({
      centerX: 100 - 14 - 12,
      centerY: 205,
    });
  });

  it("insert-shifts refs contiguously", () => {
    const rows = [
      { id: 1, ref: 1 },
      { id: 2, ref: 2 },
      { id: 3, ref: 3 },
    ];
    const next = renumberRowsInsertShift(rows, 3, 1);
    expect(next.map((r) => r.id)).toEqual([3, 1, 2]);
    expect(next.map((r) => r.ref)).toEqual([1, 2, 3]);
  });

  it("whiteouts printed balloon when renumbered", () => {
    expect(
      shouldWhiteoutPrintedBalloon(
        {
          balloonCirclePrinted: { centerX: 10, centerY: 20, radius: 12 },
          balloonPrintedRef: 5,
          balloonCircle: { centerX: 10, centerY: 20, radius: 12 },
        },
        2
      )
    ).toBe(true);
  });

  it("whiteouts printed balloon when moved", () => {
    expect(
      shouldWhiteoutPrintedBalloon(
        {
          balloonUserMoved: true,
          balloonCirclePrinted: { centerX: 10, centerY: 20, radius: 12 },
          balloonCircle: { centerX: 40, centerY: 50, radius: 12 },
        },
        5
      )
    ).toBe(true);
  });
});
