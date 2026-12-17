import {
  evaluateBalloonDropNeedsRerun,
  BALLOON_NUDGE_MAX_PT,
} from "../services/dimensionalInspection/balloonPlacement";

describe("evaluateBalloonDropNeedsRerun", () => {
  const ownMeta = {
    bbox: { x0: 100, y0: 100, x1: 140, y1: 120 },
    balloonCircle: { centerX: 78, centerY: 110, radius: 12 },
  };

  it("does not mark on small nudge", () => {
    const prev = { centerX: 78, centerY: 110, radius: 12 };
    const next = { centerX: 78 + BALLOON_NUDGE_MAX_PT - 2, centerY: 110, radius: 12 };
    const meta = evaluateBalloonDropNeedsRerun(ownMeta, next, prev, [
      { meta: { bbox: { x0: 200, y0: 100, x1: 240, y1: 120 } } },
    ]);
    expect(meta.needsMeasurementRerun).toBeUndefined();
  });

  it("marks when dropped near another dimension", () => {
    const prev = { centerX: 78, centerY: 110, radius: 12 };
    const next = { centerX: 205, centerY: 110, radius: 12 };
    const meta = evaluateBalloonDropNeedsRerun(ownMeta, next, prev, [
      { meta: { bbox: { x0: 200, y0: 100, x1: 240, y1: 120 } } },
    ]);
    expect(meta.needsMeasurementRerun).toBe(true);
  });
});
