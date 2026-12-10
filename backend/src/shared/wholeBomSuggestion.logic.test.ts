import {
  computeWholeBomSuggestion,
  evaluateWholeBomLine,
} from "./wholeBomSuggestion.logic";

describe("wholeBomSuggestion.logic (shared)", () => {
  it("EN8 round line at qty 35 has zero costed scrap", () => {
    const line = {
      role: "raw_formula" as const,
      lineKey: "r",
      bomId: 1,
      componentItemId: 1,
      label: "EN8",
      materialForm: "Round Bar" as const,
      piecesPerAssembly: 1,
      roundBar: {
        odMm: 10,
        lengthPerPieceMm: 100,
        facingMm: 2,
        kerfMm: 3,
        densityGcm3: 7.85,
        pricePerKg: 10,
        stockLengthMm: 4000,
        minReusableMm: 300,
      },
    };
    const ev = evaluateWholeBomLine(line, 35);
    expect(ev.costedScrap).toBe(0);
    expect(ev.lineCost).toBeCloseTo(22.66, 1);
  });

  it("whole BOM suggestion returns breakpoints capped at 25", () => {
    const line = {
      role: "raw_formula" as const,
      lineKey: "r",
      bomId: 1,
      componentItemId: 1,
      label: "EN8",
      materialForm: "Round Bar" as const,
      piecesPerAssembly: 1,
      roundBar: {
        odMm: 10,
        lengthPerPieceMm: 100,
        facingMm: 2,
        kerfMm: 3,
        densityGcm3: 7.85,
        pricePerKg: 10,
        stockLengthMm: 4000,
        minReusableMm: 300,
      },
    };
    const result = computeWholeBomSuggestion(1, 50, [line]);
    expect(result.breakpoints.length).toBeLessThanOrEqual(25);
    expect(result.breakpoints.some((b) => b.assemblyQty === 50)).toBe(true);
  });
});
