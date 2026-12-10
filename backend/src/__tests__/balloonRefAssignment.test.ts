import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import type { DimensionalRowProposal } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  BALLOON_REF_COLLISION_WARNING,
  BALLOON_REF_LOCKED_CLASH_WARNING,
  planBalloonAwareRowRefs,
} from "../services/dimensionalInspection/extraction/balloonRefAssignment";
import {
  buildDraftRowsFromExtraction,
  computeMergedRowsForDraft,
} from "../services/dimensionalInspection/dimensionalExtractionService";

function row(partial: Partial<JobDimensionalPlanRow> & { id: number }): JobDimensionalPlanRow {
  return Object.assign(new JobDimensionalPlanRow(), {
    planVersionId: 1,
    dimensionText: "",
    locked: false,
    source: "printed",
    confidence: "high",
    sortIndex: 0,
    ref: 1,
    ...partial,
  });
}

function proposal(key: string, balloonRef?: number): DimensionalRowProposal {
  return {
    key,
    dimensionText: key,
    minValue: "1",
    maxValue: "2",
    source: "printed",
    confidence: "high",
    extractionMetaJson: balloonRef != null ? { balloonRef, linkMethod: "nearest" } : {},
  };
}

describe("balloonRefAssignment (6e)", () => {
  it("all linked keeps balloon refs", () => {
    const plans = planBalloonAwareRowRefs(
      [proposal("a", 1), proposal("b", 2), proposal("c", 3)],
      []
    )!;
    expect(plans.map((p) => p.ref).sort((a, b) => a - b)).toEqual([1, 2, 3]);
  });

  it("partial {1,3,5} fills gaps 2,4,6", () => {
    const plans = planBalloonAwareRowRefs(
      [proposal("a", 1), proposal("b"), proposal("c", 3), proposal("d"), proposal("e", 5), proposal("f")],
      []
    )!;
    const byKey = Object.fromEntries(plans.map((p) => [p.proposalKey, p.ref]));
    expect(byKey).toEqual({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 });
  });

  it("collision: second proposal takes next free ref", () => {
    const plans = planBalloonAwareRowRefs([proposal("a", 2), proposal("b", 2)], [])!;
    const byKey = Object.fromEntries(plans.map((p) => [p.proposalKey, p.ref]));
    expect(byKey.a).toBe(2);
    expect(byKey.b).toBe(3);
    const b = plans.find((p) => p.proposalKey === "b");
    expect(b?.extractionMetaJson.warnings).toContain(BALLOON_REF_COLLISION_WARNING);
  });

  it("locked row ref clash bumps balloon proposal", () => {
    const locked = [row({ id: 1, ref: 3, sortIndex: 0, locked: true, dimensionText: "LOCKED" })];
    const plans = planBalloonAwareRowRefs([proposal("x", 3)], locked)!;
    expect(plans[0].ref).toBe(4);
    expect(plans[0].extractionMetaJson.warnings).toContain(BALLOON_REF_LOCKED_CLASH_WARNING);
  });

  it("no balloon links yields legacy contiguous refs", () => {
    const locked = [row({ id: 1, ref: 1, sortIndex: 0, locked: true, dimensionText: "L" })];
    const rows = buildDraftRowsFromExtraction(locked, [proposal("p1"), proposal("p2")]);
    expect(rows.map((r) => r.ref)).toEqual([1, 2, 3]);
    expect(rows.every((r) => r.extractionMetaJson?.balloonRef == null)).toBe(true);
  });

  it("merge tests unchanged when proposals lack balloonRef", () => {
    const merged = computeMergedRowsForDraft(
      [row({ id: 1, ref: 1, locked: true, dimensionText: "2.280", extractionMetaJson: { proposalKey: "k" } })],
      [proposal("k"), proposal("other")]
    );
    expect(merged.skippedLockedCount).toBe(1);
    expect(merged.proposalsToInsert).toHaveLength(1);
  });
});
