import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import type { DimensionalRowProposal } from "../services/dimensionalInspection/dimensionalExtractionEngine";
import {
  buildDraftRowsFromExtraction,
  computeMergedRowsForDraft,
} from "../services/dimensionalInspection/dimensionalExtractionService";

/**
 * Mirrors applyExtractionToDraftVersion row replace (after UI "Replace rows" confirm):
 * remove all unlocked existing, insert proposals (skip duplicates of locked only).
 */
function rowsAfterExtractionReplace(
  existingRows: JobDimensionalPlanRow[],
  proposals: DimensionalRowProposal[]
): JobDimensionalPlanRow[] {
  const { lockedKept, proposalsToInsert } = computeMergedRowsForDraft(existingRows, proposals);
  return buildDraftRowsFromExtraction(lockedKept, proposalsToInsert);
}

function row(partial: Partial<JobDimensionalPlanRow> & { id: number }): JobDimensionalPlanRow {
  return Object.assign(new JobDimensionalPlanRow(), {
    planVersionId: 99,
    sortIndex: 0,
    ref: 1,
    dimensionText: "",
    locked: false,
    source: "printed",
    confidence: "high",
    extractionMetaJson: null,
    ...partial,
  });
}

function proposal(key: string, text: string): DimensionalRowProposal {
  return {
    key,
    dimensionText: text,
    minValue: "1",
    maxValue: "2",
    source: "printed",
    confidence: "high",
    extractionMetaJson: {},
  };
}

describe("extraction replace on draft (post-confirm re-run)", () => {
  it("replaces unlocked rows with new extraction only; locked manual row survives", () => {
    const lockedManual = row({
      id: 1,
      ref: 1,
      sortIndex: 0,
      locked: true,
      dimensionText: "USER EDIT",
      source: "manual",
      confidence: "manual",
    });
    const oldExtracted = row({
      id: 2,
      ref: 2,
      sortIndex: 1,
      locked: false,
      dimensionText: "OLD Ø50.00",
      extractionMetaJson: { proposalKey: "old-a" },
    });
    const oldExtracted2 = row({
      id: 3,
      ref: 3,
      sortIndex: 2,
      locked: false,
      dimensionText: "OLD junk",
    });

    const newProposals = [
      proposal("new-1", "Ø200.00 ±0.10"),
      proposal("new-2", "Ø60.00 +0.03/-0.00"),
      proposal("new-3", "Ø140.00 ±0.10"),
    ];

    const merge = computeMergedRowsForDraft(
      [lockedManual, oldExtracted, oldExtracted2],
      newProposals
    );
    expect(merge.unlockedToRemove.map((r) => r.id)).toEqual([2, 3]);
    expect(merge.lockedKept.map((r) => r.id)).toEqual([1]);
    expect(merge.proposalsToInsert).toHaveLength(3);

    const after = rowsAfterExtractionReplace(
      [lockedManual, oldExtracted, oldExtracted2],
      newProposals
    );
    expect(after).toHaveLength(4);
    expect(after[0].dimensionText).toBe("USER EDIT");
    expect(after[0].locked).toBe(true);
    expect(after.map((r) => r.dimensionText)).not.toContain("OLD Ø50.00");
    expect(after.map((r) => r.dimensionText)).not.toContain("OLD junk");
    expect(after.filter((r) => !r.locked).map((r) => r.dimensionText)).toEqual([
      "Ø200.00 ±0.10",
      "Ø60.00 +0.03/-0.00",
      "Ø140.00 ±0.10",
    ]);
  });
});
