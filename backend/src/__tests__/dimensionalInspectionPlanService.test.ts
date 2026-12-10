import { renumberRowsInPlace, assertContiguousRefs } from "../services/dimensionalInspection/dimensionalInspectionPlanService";
import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";

describe("dimensionalInspectionPlanService helpers", () => {
  function row(partial: Partial<JobDimensionalPlanRow> & { id: number }): JobDimensionalPlanRow {
    return Object.assign(new JobDimensionalPlanRow(), {
      planVersionId: 1,
      dimensionText: "",
      locked: false,
      source: "manual",
      confidence: "manual",
      sortIndex: 0,
      ref: 1,
      ...partial,
    });
  }

  it("renumberRowsInPlace orders by sortIndex and assigns refs 1..n", () => {
    const rows = [row({ id: 2, sortIndex: 2, ref: 9 }), row({ id: 1, sortIndex: 0, ref: 8 })];
    renumberRowsInPlace(rows);
    expect(rows.find((r) => r.id === 1)?.ref).toBe(1);
    expect(rows.find((r) => r.id === 2)?.ref).toBe(2);
    expect(rows.find((r) => r.id === 1)?.sortIndex).toBe(0);
  });

  it("assertContiguousRefs rejects gaps", () => {
    expect(() => assertContiguousRefs([row({ id: 1, ref: 1 }), row({ id: 2, ref: 3 })])).toThrow(
      /contiguous/i
    );
  });
});
