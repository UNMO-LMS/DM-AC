import { extractSymmetricPmProposals } from "../services/dimensionalInspection/extraction/symmetricPmRule";
import { SYMMETRIC_PM_FORMAT_RULE } from "../services/dimensionalInspection/extraction/symmetricPmRule";
import type { PdfTextItem } from "../shared/pdf/types";

function item(str: string, x: number, y: number, w = 40): PdfTextItem {
  return { str, x, y, width: w, height: 10, rotationDeg: 0, page: 1 };
}

describe("symmetricPmRule (R1)", () => {
  it("parses single-item Ø200.00 ±0.10", () => {
    const items = [item("Ø200.00 ±0.10", 100, 200)];
    const { proposals } = extractSymmetricPmProposals(items, new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].extractionMetaJson.formatRule).toBe(SYMMETRIC_PM_FORMAT_RULE);
    expect(proposals[0].minValue).toBe("199.90");
    expect(proposals[0].maxValue).toBe("200.10");
    expect(proposals[0].extractionMetaJson.symbol).toBe("Ø");
    expect(proposals[0].source).toBe("printed");
    expect(proposals[0].confidence).toBe("high");
  });

  it("parses 1–3 decimal places", () => {
    for (const s of ["20.00 ±0.05", "99.0 ±0.1", "440.0 ±0.5"]) {
      const { proposals } = extractSymmetricPmProposals([item(s, 10, 10)], new Set());
      expect(proposals.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("parses split nominal + tolerance on one baseline", () => {
    const items = [item("Ø140.00", 80, 200, 50), item("±0.10", 135, 200, 28)];
    const { proposals, usedItems } = extractSymmetricPmProposals(items, new Set());
    expect(proposals).toHaveLength(1);
    expect(usedItems.size).toBe(2);
    expect(Number(proposals[0].minValue)).toBeCloseTo(139.9, 2);
  });

  it("rejects bilateral +0.03/-0.00", () => {
    const { proposals } = extractSymmetricPmProposals([item("Ø60.00 +0.03/-0.00", 10, 10)], new Set());
    expect(proposals).toHaveLength(0);
  });

  it("rejects lone 1–3 digit tokens", () => {
    const { proposals } = extractSymmetricPmProposals([item("5", 10, 10, 8)], new Set());
    expect(proposals).toHaveLength(0);
  });

  it("does not emit a row for tolerance-only item without nominal neighbor", () => {
    const { proposals } = extractSymmetricPmProposals([item("±0.10", 200, 200)], new Set());
    expect(proposals).toHaveLength(0);
  });

  it("accepts +/- spelling", () => {
    const { proposals } = extractSymmetricPmProposals([item("2.0 +/- 0.2", 10, 10)], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].minValue).toBe("1.8");
    expect(proposals[0].maxValue).toBe("2.2");
  });
});
