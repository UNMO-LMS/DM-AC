import type { PdfTextItem } from "../shared/pdf/types";
import { extractBilateralProposals } from "../services/dimensionalInspection/extraction/bilateralRule";
import { BILATERAL_FORMAT_RULE, UNILATERAL_FORMAT_RULE } from "../services/dimensionalInspection/extraction/bilateralRule";

function item(str: string, x = 100, y = 200): PdfTextItem {
  return { str, x, y, width: 40, height: 8, rotationDeg: 0, page: 1 };
}

describe("bilateralRule (R2)", () => {
  it("parses single-item bilateral with Ø", () => {
    const { proposals } = extractBilateralProposals([item("Ø60.00 +0.03/-0.00")], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].dimensionText).toBe("Ø60.00 +0.03/-0.00");
    expect(proposals[0].minValue).toBe("60.00");
    expect(proposals[0].maxValue).toBe("60.03");
    expect(proposals[0].extractionMetaJson.count).toBeNull();
    expect(proposals[0].extractionMetaJson.symbol).toBe("Ø");
    expect(proposals[0].extractionMetaJson.formatRule).toBe(UNILATERAL_FORMAT_RULE);
  });

  it("parses 3-decimal nominal and zero plus leg", () => {
    const { proposals } = extractBilateralProposals([item("Ø25.000 +0.000/-0.013")], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].minValue).toBe("24.987");
    expect(proposals[0].maxValue).toBe("25.000");
  });

  it("parses quantity prefix 4x", () => {
    const { proposals } = extractBilateralProposals([item("4x Ø14.00 +0.10/-0.00")], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].dimensionText).toContain("4x");
  });

  it("rejects symmetric ±", () => {
    const { proposals } = extractBilateralProposals([item("20.00 ±0.05")], new Set());
    expect(proposals).toHaveLength(0);
  });

  it("rejects lone balloon digit", () => {
    const { proposals } = extractBilateralProposals([item("6")], new Set());
    expect(proposals).toHaveLength(0);
  });

  it("parses split nominal + tol on baseline", () => {
    const nom = item("Ø80.00", 50, 300);
    const tol = item("+0.03/-0.00", 95, 300);
    const { proposals, usedItems } = extractBilateralProposals([nom, tol], new Set());
    expect(proposals).toHaveLength(1);
    expect(usedItems.has(nom)).toBe(true);
    expect(usedItems.has(tol)).toBe(true);
  });

  it("parses unilateral +a/0", () => {
    const { proposals } = extractBilateralProposals([item("50.0 +0.1/0")], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].extractionMetaJson.formatRule).toBe(UNILATERAL_FORMAT_RULE);
    expect(proposals[0].maxValue).toBe("50.1");
    expect(proposals[0].minValue).toBe("50.0");
  });

  it("parses unilateral 0/-b", () => {
    const { proposals } = extractBilateralProposals([item("Ø16.00 0/-0.05")], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].minValue).toBe("15.95");
    expect(proposals[0].maxValue).toBe("16.00");
  });

  it("parses vertical stacked plus/minus", () => {
    const nom = item("Ø22.00", 80, 400);
    const plus = item("+0.00", 130, 408);
    const minus = item("-0.02", 130, 398);
    const { proposals } = extractBilateralProposals([nom, plus, minus], new Set());
    expect(proposals).toHaveLength(1);
    expect(proposals[0].minValue).toBe("21.98");
    expect(proposals[0].maxValue).toBe("22.00");
  });
});
