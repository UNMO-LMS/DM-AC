import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import {
  assertFinalizeRowRefs,
  normalizeRowRefsInPlace,
  repairStagingRefsForFinalize,
  rowsHaveAnomalousStagingRefs,
  versionHasBalloonRefs,
} from "../services/dimensionalInspection/balloonRowPersist";
import { DimensionalInspectionError } from "../services/dimensionalInspection/dimensionalInspectionErrors";

/** Regression: job 521 draft v55 rows stuck at 2_000_000+ staging refs (no balloonRef in meta). */
const JOB_521_STAGING_REFS = [
  2_000_006, 2_000_012, 2_000_007, 2_000_013, 2_000_008, 2_000_009, 2_000_000, 2_000_001,
  2_000_002, 2_000_003, 2_000_004, 2_000_005, 2_000_010, 2_000_011, 2_000_014, 2_000_015,
];

function stagingRow(ref: number, sortIndex: number): JobDimensionalPlanRow {
  return Object.assign(new JobDimensionalPlanRow(), {
    id: sortIndex + 100,
    planVersionId: 55,
    ref,
    sortIndex,
    dimensionText: "x",
    locked: false,
    source: "printed",
    confidence: "high",
    extractionMetaJson: {},
  });
}

describe("balloonRowPersist (PR2.6)", () => {
  it("detects job 521 staging refs", () => {
    const rows = JOB_521_STAGING_REFS.map((ref, i) => stagingRow(ref, i));
    expect(versionHasBalloonRefs(rows)).toBe(false);
    expect(rowsHaveAnomalousStagingRefs(rows)).toBe(true);
  });

  it("repairs job 521 staging refs to contiguous 1..16 for finalize only", () => {
    const rows = JOB_521_STAGING_REFS.map((ref, i) => stagingRow(ref, i));
    expect(repairStagingRefsForFinalize(rows)).toBe(true);
    expect(rows.map((r) => r.ref)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(() => assertFinalizeRowRefs(rows)).not.toThrow();
  });

  it("finalize does not renumber valid non-balloon refs", () => {
    const rows = [stagingRow(2, 0), stagingRow(1, 1)].map((r, i) => {
      r.sortIndex = i;
      return r;
    });
    rows[0].ref = 2;
    rows[1].ref = 1;
    expect(repairStagingRefsForFinalize(rows)).toBe(false);
    expect(rows.map((r) => r.ref)).toEqual([2, 1]);
    expect(() => assertFinalizeRowRefs(rows)).toThrow();
  });

  it("allows gaps for balloon-aware versions on finalize", () => {
    const rows = [
      stagingRow(1, 0),
      Object.assign(stagingRow(3, 1), { extractionMetaJson: { balloonRef: 3 } }),
    ];
    rows[1].ref = 3;
    expect(repairStagingRefsForFinalize(rows)).toBe(false);
    expect(() => assertFinalizeRowRefs(rows)).not.toThrow();
  });

  it("non-balloon rows require contiguous 1..n after normalize (put/delete/add path)", () => {
    const rows = [
      Object.assign(stagingRow(9, 0), { id: 1 }),
      Object.assign(stagingRow(3, 1), { id: 2 }),
    ];
    normalizeRowRefsInPlace(rows);
    expect(rows.map((r) => r.ref)).toEqual([1, 2]);
    expect(() => assertFinalizeRowRefs(rows)).not.toThrow();
  });

  it("rejects duplicate refs on finalize", () => {
    const rows = [stagingRow(1, 0), stagingRow(1, 1)];
    expect(() => assertFinalizeRowRefs(rows)).toThrow(DimensionalInspectionError);
  });
});
