import {
  ensureBalloonCircleOnMeta,
  nudgeOverlappingGeneratedCircles,
  rowUserBbox,
} from "../services/dimensionalInspection/balloonPlacement";

describe("balloonPlacement", () => {
  it("builds circle from text-layer x/y", () => {
    const meta = ensureBalloonCircleOnMeta({ x: 50, y: 80, page: 1, method: "text_layer" });
    expect(meta.balloonGenerated).toBe(true);
    expect(meta.balloonCircle).toEqual({
      centerX: 50 - 10 - 12,
      centerY: 85,
      radius: 12,
    });
    expect(rowUserBbox(meta)).toMatchObject({ x0: 50, y0: 80 });
  });

  it("snapshots printed circle and leaves it in place", () => {
    const meta = ensureBalloonCircleOnMeta({
      balloonRef: 3,
      balloonCircle: { centerX: 200, centerY: 300, radius: 14 },
    });
    expect(meta.balloonGenerated).toBeUndefined();
    expect(meta.balloonCirclePrinted).toEqual({ centerX: 200, centerY: 300, radius: 14 });
    expect(meta.balloonPrintedRef).toBe(3);
  });

  it("nudges overlapping generated circles", () => {
    const a = ensureBalloonCircleOnMeta({ bbox: { x0: 100, y0: 100, x1: 120, y1: 110 } });
    const b = ensureBalloonCircleOnMeta({ bbox: { x0: 100, y0: 100, x1: 120, y1: 110 } });
    const nudged = nudgeOverlappingGeneratedCircles([a, b]);
    expect(nudged[0].balloonCircle).toEqual(a.balloonCircle);
    expect((nudged[1].balloonCircle as { centerY: number }).centerY).not.toBe(
      (a.balloonCircle as { centerY: number }).centerY
    );
  });
});
