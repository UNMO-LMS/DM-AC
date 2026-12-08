import { extractStackedLimitProposals, STACKED_LIMIT_FORMAT_RULE } from "../services/dimensionalInspection/extraction/stackedLimitRule";
import type { PdfTextItem } from "../shared/pdf/types";

describe("R0 stackedLimitRule (frozen)", () => {
  it("pairs horizontal stacks and sets formatRule", () => {
    const items: PdfTextItem[] = [
      { str: "0.745", x: 100, y: 200, width: 24, height: 8, rotationDeg: 0, page: 1 },
      { str: "0.755", x: 102, y: 180, width: 24, height: 8, rotationDeg: 0, page: 1 },
    ];
    const { horizStacks, rotatedStacks, usedItems } = extractStackedLimitProposals(items);
    expect(rotatedStacks).toHaveLength(0);
    expect(horizStacks).toHaveLength(1);
    expect(horizStacks[0].extractionMetaJson.formatRule).toBe(STACKED_LIMIT_FORMAT_RULE);
    expect(usedItems.size).toBe(2);
  });
});
