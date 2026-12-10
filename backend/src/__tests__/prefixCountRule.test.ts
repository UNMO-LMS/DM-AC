import type { PdfTextItem } from "../shared/pdf/types";
import { extractBilateralProposals } from "../services/dimensionalInspection/extraction/bilateralRule";
import { extractSymmetricPmProposals } from "../services/dimensionalInspection/extraction/symmetricPmRule";
import {
  isLoneCountToken,
  isLoneRadiusWithoutTolerance,
  parseNominalFragment,
} from "../services/dimensionalInspection/extraction/prefixCountRule";

function item(str: string, x = 100, y = 200): PdfTextItem {
  return { str, x, y, width: 40, height: 8, rotationDeg: 0, page: 1 };
}

describe("prefixCountRule (R3 normalizer)", () => {
  it('parses "4X Ø14.00 +0.10/-0.00" via R2', () => {
    const { proposals } = extractBilateralProposals([item("4X Ø14.00 +0.10/-0.00")], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].extractionMetaJson.rawText).toBe("4X Ø14.00 +0.10/-0.00");
    expect(proposals[0].extractionMetaJson.count).toBe(4);
    expect(proposals[0].extractionMetaJson.symbol).toBe("Ø");
    expect(proposals[0].extractionMetaJson.nominal).toBe("14");
  });

  it('parses "4x Ø16.00 +0.10/-0.00" case-insensitive count', () => {
    const { proposals } = extractBilateralProposals([item("4x Ø16.00 +0.10/-0.00")], new Set());
    expect(proposals[0].extractionMetaJson.count).toBe(4);
    expect(proposals[0].dimensionText).toBe("4x Ø16.00 +0.10/-0.00");
  });

  it('parses "2X R5.0 ±0.2" via R1', () => {
    const { proposals } = extractSymmetricPmProposals([item("2X R5.0 ±0.2")], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].extractionMetaJson.count).toBe(2);
    expect(proposals[0].extractionMetaJson.symbol).toBe("R");
    expect(proposals[0].extractionMetaJson.nominal).toBe("5.0");
  });

  it("Ø25.000 +0.000/-0.013 has no count, Ø symbol", () => {
    const { proposals } = extractBilateralProposals([item("Ø25.000 +0.000/-0.013")], new Set());
    expect(proposals[0].extractionMetaJson.count).toBeNull();
    expect(proposals[0].extractionMetaJson.symbol).toBe("Ø");
    expect(proposals[0].extractionMetaJson.nominal).toBe("25");
  });

  it("split: count on its own item", () => {
    const count = item("4X", 50, 300);
    const dim = item("Ø14.00 +0.10/-0.00", 70, 300);
    const { proposals, usedItems } = extractBilateralProposals([count, dim], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].dimensionText).toBe("4X Ø14.00 +0.10/-0.00");
    expect(usedItems.has(count)).toBe(true);
  });

  it('rejects lone "4X"', () => {
    expect(isLoneCountToken("4X")).toBe(true);
    const { proposals: b } = extractBilateralProposals([item("4X")], new Set());
    const { proposals: s } = extractSymmetricPmProposals([item("4X")], new Set());
    expect(b).toHaveLength(0);
    expect(s).toHaveLength(0);
  });

  it('rejects lone "R5"', () => {
    expect(isLoneRadiusWithoutTolerance("R5")).toBe(true);
    expect(parseNominalFragment("R5")).toBeNull();
    const { proposals } = extractSymmetricPmProposals([item("R5")], new Set());
    expect(proposals).toHaveLength(0);
  });
});
