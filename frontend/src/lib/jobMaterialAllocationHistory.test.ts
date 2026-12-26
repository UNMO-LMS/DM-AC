import { describe, expect, it } from "vitest";
import {
  completedJobComponentSatisfied,
  jobComponentAllocationHistory,
} from "./jobMaterialAllocationHistory";

describe("jobComponentAllocationHistory", () => {
  it("counts returned tooling as used after warehouse return zeros on-job qty", () => {
    const hist = jobComponentAllocationHistory(
      [
        {
          itemId: 11,
          quantityAllocated: 0,
          originalQuantityAllocated: 4,
          quantityReused: 4,
          quantityDestroyed: 0,
        },
      ],
      11
    );
    expect(hist.onJob).toBe(0);
    expect(hist.used).toBe(4);
    expect(hist.returned).toBe(4);
    expect(hist.broken).toBe(0);
    expect(completedJobComponentSatisfied(4, hist.used)).toBe(true);
  });

  it("reports broken qty separately from returned reusable qty", () => {
    const hist = jobComponentAllocationHistory(
      [
        {
          itemId: 7,
          quantityAllocated: 0,
          originalQuantityAllocated: 8,
          quantityReused: 6,
          quantityDestroyed: 2,
        },
      ],
      7
    );
    expect(hist.used).toBe(8);
    expect(hist.returned).toBe(6);
    expect(hist.broken).toBe(2);
  });
});
