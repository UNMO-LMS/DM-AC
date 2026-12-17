import { describe, expect, it } from "vitest";
import { BALLOON_NUDGE_MAX_PT, evaluateBalloonDropNeedsRerun } from "./balloonPlacement";

describe("evaluateBalloonDropNeedsRerun", () => {
  const ownMeta = {
    bbox: { x0: 100, y0: 100, x1: 140, y1: 120 },
    balloonCircle: { centerX: 78, centerY: 110, radius: 12 },
  };

  it("leaves values alone and only sets flag when near another dim", () => {
    const prev = { centerX: 78, centerY: 110, radius: 12 };
    const next = { centerX: 205, centerY: 110, radius: 12 };
    const meta = evaluateBalloonDropNeedsRerun(ownMeta, next, prev, [
      { meta: { bbox: { x0: 200, y0: 100, x1: 240, y1: 120 } } },
    ]);
    expect(meta.needsMeasurementRerun).toBe(true);
    expect(meta.balloonCircle).toEqual(next);
  });

  it("ignores nudges", () => {
    const prev = { centerX: 78, centerY: 110, radius: 12 };
    const next = { centerX: 78 + 3, centerY: 110, radius: 12 };
    expect(3 < BALLOON_NUDGE_MAX_PT).toBe(true);
    const meta = evaluateBalloonDropNeedsRerun(ownMeta, next, prev, [
      { meta: { bbox: { x0: 200, y0: 100, x1: 240, y1: 120 } } },
    ]);
    expect(meta.needsMeasurementRerun).toBeUndefined();
  });
});
