import { describe, expect, it } from "vitest";
import {
  laborUnitsCompletedFromElapsed,
  plannedRunPieceDivisor,
  resolveRuntimePerUnitMinutes,
} from "./schedulingUtils";

describe("plannedRunPieceDivisor", () => {
  it("FO rule: qty 2 plans against 1 run piece", () => {
    expect(plannedRunPieceDivisor(2, true)).toBe(1);
  });

  it("legacy: divide stored total by full qty", () => {
    expect(plannedRunPieceDivisor(2, false)).toBe(2);
  });
});

describe("resolveRuntimePerUnitMinutes with FO stored total", () => {
  it("qty 2, stored 1 min, FO divisor 1 → 1 min/pc", () => {
    expect(resolveRuntimePerUnitMinutes(1, plannedRunPieceDivisor(2, true))).toBe(1);
  });
});

describe("laborUnitsCompletedFromElapsed", () => {
  it("qty 2 after setup credit: last unit stays open until 60s of 1 min/pc", () => {
    expect(
      laborUnitsCompletedFromElapsed({
        elapsedSec: 30,
        perUnitSec: 60,
        alreadyOnCard: 1,
        cardQty: 2,
      })
    ).toBe(1);
    expect(
      laborUnitsCompletedFromElapsed({
        elapsedSec: 59,
        perUnitSec: 60,
        alreadyOnCard: 1,
        cardQty: 2,
      })
    ).toBe(1);
    expect(
      laborUnitsCompletedFromElapsed({
        elapsedSec: 60,
        perUnitSec: 60,
        alreadyOnCard: 1,
        cardQty: 2,
      })
    ).toBe(2);
  });

  it("legacy qty 2 with no setup credit finishes both units at 120s", () => {
    expect(
      laborUnitsCompletedFromElapsed({
        elapsedSec: 60,
        perUnitSec: 60,
        alreadyOnCard: 0,
        cardQty: 2,
      })
    ).toBe(1);
    expect(
      laborUnitsCompletedFromElapsed({
        elapsedSec: 120,
        perUnitSec: 60,
        alreadyOnCard: 0,
        cardQty: 2,
      })
    ).toBe(2);
  });
});
