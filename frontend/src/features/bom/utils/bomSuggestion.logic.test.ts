import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  buildRoundBarBreakpointQtyTable,
  buildRoundBarHeadlineRecommendation,
  buildRoundBarQtyTable,
  compareRoundBarStockLengths,
  filterRoundBarLengthSiblings,
  findCostedUnitLocalMinima,
  findPhysicalLeftoverMinima,
  highestQtyOnCheapestUnitPlateau,
  roundBarFormulaAtQty,
} from "./bomSuggestion.logic";
import { computeRoundBarFormula, roundDisplay, roundMoney2 } from "./materialFormulaCost";

const vectorsPath = path.resolve(
  __dirname,
  "../../../../../shared/materialFormulaCost.vectors.json"
);
const vectors = JSON.parse(fs.readFileSync(vectorsPath, "utf8"));

describe("bomSuggestion.logic", () => {
  const base = {
    odMm: 20,
    lengthPerPieceMm: 120,
    kerfMm: 3,
    facingMm: 2,
    densityGcm3: 7.85,
    pricePerKg: 2.5,
    minReusableMm: 300,
  };

  it("computes pieces per bar for 3000 mm stock", () => {
    const r = roundBarFormulaAtQty(3000, base, 24);
    expect(r.cutLengthMm).toBe(125);
    expect(r.scrap.piecesPerBar).toBe(24);
    expect(r.scrapCost).toBe(0);
  });

  it("flags scrap when leftover below 300 mm", () => {
    const table = buildRoundBarQtyTable(3000, base, 30);
    const q23 = table.find((r) => r.qty === 23);
    expect(q23?.classification).toBe("scrap");
    expect((q23?.scrapLengthMm ?? 0) > 0).toBe(true);
  });

  it("compares 3000 vs 6000 stock at qty 100", () => {
    const cmp = compareRoundBarStockLengths(
      [{ stockLengthMm: 3000 }, { stockLengthMm: 6000 }],
      base,
      100
    );
    expect(cmp[0].piecesPerBar).toBe(24);
    expect(cmp[1].piecesPerBar).toBe(48);
    expect(cmp[0].bars).toBeGreaterThan(cmp[1].bars);
  });

  it("filters length siblings to same OD", () => {
    const filtered = filterRoundBarLengthSiblings(
      [
        { stockLengthMm: 4000, odMm: 10 },
        { stockLengthMm: 1000, odMm: 20 },
      ],
      10
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0].stockLengthMm).toBe(4000);
  });

  it("reprices alternate stock lengths with their own OD", () => {
    const cmp = compareRoundBarStockLengths(
      [
        { stockLengthMm: 4000, odMm: 10, sizeLabel: "Ø10" },
        { stockLengthMm: 4000, odMm: 20, sizeLabel: "Ø20" },
      ],
      { ...base, odMm: 10, lengthPerPieceMm: 100, kerfMm: 3, facingMm: 2 },
      1
    );
    expect(cmp[0].unitPrice).toBeLessThan(cmp[1].unitPrice);
  });

  it("breakpoint table omits long flat runs and includes neighbours", () => {
    const en8 = {
      odMm: 10,
      lengthPerPieceMm: 100,
      kerfMm: 3,
      facingMm: 2,
      densityGcm3: 7.85,
      pricePerKg: 10,
      minReusableMm: 300,
    };
    const rows = buildRoundBarBreakpointQtyTable(4000, en8, 36, 45, 25);
    const qtys = rows.map((r) => r.qty);
    expect(qtys).not.toContain(8);
    expect(qtys).not.toContain(10);
    expect(qtys).toContain(36);
    expect(qtys).toContain(35);
    expect(qtys.length).toBeLessThanOrEqual(25);
  });

  it("costed unit plateau free-up-to is 35 for EN8 Ø10×4000", () => {
    const en8 = {
      odMm: 10,
      lengthPerPieceMm: 100,
      kerfMm: 3,
      facingMm: 2,
      densityGcm3: 7.85,
      pricePerKg: 10,
      minReusableMm: 300,
    };
    const table = buildRoundBarQtyTable(4000, en8, 45);
    expect(highestQtyOnCheapestUnitPlateau(table, 45)).toBe(35);
    expect(findCostedUnitLocalMinima(4000, en8, 45)).not.toContain(37);
  });

  it("shared EN8 Ø10 total-cost vectors", () => {
    for (const key of [
      "roundEn8Od10Qty35",
      "roundEn8Od10Qty36",
      "roundEn8Od10Qty37",
      "roundEn8Od10Qty38",
    ] as const) {
      const v = vectors[key];
      const r = computeRoundBarFormula(v.input);
      expect(r.scrap.scrapLengthMm).toBe(v.expect.scrapLengthMm);
      expect(roundDisplay(r.unitPrice, v.expect.unitPriceDp ?? 4)).toBe(v.expect.unitPrice);
      const dp = v.expect.lineCostDp ?? 2;
      expect(roundMoney2(r.lineCost)).toBe(v.expect.lineCost);
      expect(roundDisplay(r.lineCost, dp)).toBe(v.expect.lineCost);
    }
    const r35 = computeRoundBarFormula(vectors.roundEn8Od10Qty35.input);
    const r36 = computeRoundBarFormula(vectors.roundEn8Od10Qty36.input);
    expect(roundMoney2(r36.lineCost - r35.lineCost)).toBe(vectors.roundEn8Od10Qty36.expect.marginalFrom35);
  });

  it("headline includes expensive-band and flat-total examples at qty 36", () => {
    const en8 = {
      odMm: 10,
      lengthPerPieceMm: 100,
      kerfMm: 3,
      facingMm: 2,
      densityGcm3: 7.85,
      pricePerKg: 10,
      minReusableMm: 300,
    };
    const advice = buildRoundBarHeadlineRecommendation(4000, en8, 36, 45);
    expect(advice.recommendedQty).toBe(38);
    const joined = [advice.headline, ...advice.supportingLines].join(" ");
    expect(joined).toMatch(/expensive band/i);
    expect(joined).toMatch(/38 instead of 36/i);
    expect(joined).toMatch(/24\.66/);
  });

  it("physical leftover minima per bar count exclude misleading qty 48 (EN8 Ø10×4000)", () => {
    const en8 = {
      odMm: 10,
      lengthPerPieceMm: 100,
      kerfMm: 3,
      facingMm: 2,
      densityGcm3: 7.85,
      pricePerKg: 10,
      minReusableMm: 300,
    };
    const minima = findPhysicalLeftoverMinima(4000, en8, 80);
    expect(minima).not.toContain(48);
    expect(minima).toContain(38);
    expect(minima).toContain(76);
  });

  it("headline at qty 35 mentions expensive band vs 36", () => {
    const en8 = {
      odMm: 10,
      lengthPerPieceMm: 100,
      kerfMm: 3,
      facingMm: 2,
      densityGcm3: 7.85,
      pricePerKg: 10,
      minReusableMm: 300,
    };
    const advice = buildRoundBarHeadlineRecommendation(4000, en8, 35, 45);
    const joined = advice.supportingLines.join(" ");
    expect(joined).toMatch(/36 and 37/i);
    expect(joined).toMatch(/about 2\.00/i);
  });
});
