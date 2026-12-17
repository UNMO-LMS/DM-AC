import { isTitleBlockNoiseText, proposalLooksLikeTitleBlockNoise } from "../services/dimensionalInspection/extraction/titleBlockExclusion";
import type { PdfTextItem } from "../shared/pdf/types";

describe("titleBlockExclusion", () => {
  it("flags TOLERANCES header as noise", () => {
    expect(isTitleBlockNoiseText("TOLERANCES")).toBe(true);
    expect(isTitleBlockNoiseText("TOLERANCES:")).toBe(true);
  });

  it("drops proposals whose text is the tolerances header", () => {
    const proposal = {
      key: "tb-1",
      dimensionText: "TOLERANCES",
      minValue: null,
      maxValue: null,
      source: "limit_stack" as const,
      confidence: "medium" as const,
      extractionMetaJson: { page: 1, x: 410, y: 55 },
    };
    expect(proposalLooksLikeTitleBlockNoise(proposal, [])).toBe(true);
  });
});