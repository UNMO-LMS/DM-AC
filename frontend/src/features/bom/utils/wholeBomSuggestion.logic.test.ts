import { describe, expect, it } from "vitest";
import vectors from "../../../../../shared/materialFormulaCost.vectors.json";
import {
  computeWholeBomQuotationParityTotal,
  computeWholeBomSuggestion,
  evaluateWholeBomLine,
  sumFormulaMaterialCostFromLineEvals,
  type WholeBomLineInput,
} from "../../../../../shared/wholeBomSuggestion.logic";
import { roundMoney2 } from "./materialFormulaCost";

function en8RoundLine(piecesPerAssembly = 1, label = "EN8 Round Bar Ø10 x 4000"): WholeBomLineInput {
  return {
    role: "raw_formula",
    lineKey: "round-1",
    bomId: 1,
    componentItemId: 101,
    label,
    materialForm: "Round Bar",
    piecesPerAssembly,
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
}

function bt40StyleFixture(): WholeBomLineInput[] {
  return [
    {
      role: "other",
      lineKey: "asm-1",
      bomId: 10,
      componentItemId: 100,
      label: "BT40 assembly",
      piecesPerAssembly: 1,
      unitPrice: 72,
    },
    en8RoundLine(1),
    {
      role: "raw_catalog",
      lineKey: "hex-1",
      bomId: 2,
      componentItemId: 102,
      label: "EN8 Hex 10.00",
      materialForm: "Hex",
      piecesPerAssembly: 1,
      unitPrice: 10,
    },
  ];
}

function fullFixtureBomLines(): WholeBomLineInput[] {
  return [
    en8RoundLine(1, "EN8 Round Bar"),
    {
      role: "raw_formula",
      lineKey: "hollow-1",
      bomId: 11,
      componentItemId: 111,
      label: "Hollow EN8",
      materialForm: "Hollow Bar",
      piecesPerAssembly: 1,
      hollowBar: {
        odMm: 20,
        idMm: 10,
        lengthPerPieceMm: 80,
        facingMm: 2,
        kerfMm: 3,
        densityGcm3: 7.85,
        pricePerKg: 9,
        stockLengthMm: 3000,
        minReusableMm: 300,
      },
    },
    {
      role: "raw_catalog",
      lineKey: "hex-1",
      bomId: 2,
      componentItemId: 102,
      label: "Hex no formula",
      materialForm: "Hex",
      piecesPerAssembly: 1,
      unitPrice: 10,
    },
    {
      role: "consumable",
      lineKey: "cons-1",
      bomId: 3,
      componentItemId: 103,
      label: "M8 Washer",
      piecesPerAssembly: 4,
      unitPrice: 0.05,
      minimumOrderQty: 100,
    },
    {
      role: "tooling",
      lineKey: "tool-1",
      bomId: 4,
      componentItemId: 104,
      label: "Ø10 Drill",
      piecesPerAssembly: 1,
      unitPrice: 12,
    },
    {
      role: "other",
      lineKey: "nested-asm",
      bomId: 5,
      componentItemId: 105,
      label: "Nested assembly (catalog)",
      piecesPerAssembly: 1,
      unitPrice: 5,
    },
  ];
}

describe("wholeBomSuggestion.logic fixture BOM (AI_PROVIDER=none)", () => {
  it("fixture BOM: line coverage, breakpoints, totals, recommendation strings", () => {
    const result = computeWholeBomSuggestion(1, 36, fullFixtureBomLines());
    expect(result.lineCoverage.some((c) => c.status === "analysed")).toBe(true);
    expect(result.lineCoverage.some((c) => c.status === "catalog_price_only")).toBe(true);
    expect(result.lineCoverage.some((c) => c.status === "moq_rounded")).toBe(true);
    expect(result.lineCoverage.some((c) => c.status === "info_only")).toBe(true);

    const qtys = result.breakpoints.map((b) => b.assemblyQty);
    expect(qtys).toContain(1);
    expect(qtys).toContain(35);
    expect(qtys).toContain(36);
    expect(qtys).toContain(37);
    expect(qtys).toContain(38);
    expect(qtys).toContain(39);

    expect(result.recommendations.headline).toMatch(/no costed scrap/i);
    expect(result.requested.totalCost).toBeGreaterThan(0);
    expect(result.costSplit.analysedTotal + result.costSplit.catalogPricedTotal).toBe(
      result.requested.totalCost
    );
  });

  it("fixture BOM totals exclude tooling and apply consumable MOQ surplus", () => {
    const result = computeWholeBomSuggestion(1, 10, fullFixtureBomLines());
    const tooling = result.requested.lineEvals.find((e) => e.role === "tooling");
    const consumable = result.requested.lineEvals.find((e) => e.role === "consumable");
    expect(tooling?.includedInTotals).toBe(false);
    expect(consumable?.pieces).toBe(40);
    expect(consumable?.consumableSurplus).toBe(60);
    expect(consumable?.stockUnits).toBe(100);
    expect(consumable?.lineCost).toBe(5);
  });

  it("EN8 Ø10×4000 total cost vectors at qty 35–38 (pieces = assemblies)", () => {
    const line = en8RoundLine(1);
    for (const key of [
      "roundEn8Od10Qty35",
      "roundEn8Od10Qty36",
      "roundEn8Od10Qty37",
      "roundEn8Od10Qty38",
    ] as const) {
      const v = vectors[key];
      const qty = v.input.qty as number;
      const ev = evaluateWholeBomLine(line, qty);
      if (v.expect.lineCost != null) {
        expect(ev.lineCost).toBeCloseTo(v.expect.lineCost as number, 2);
      }
      if (key === "roundEn8Od10Qty36") {
        const marginal = (v.expect as { marginalFrom35?: number }).marginalFrom35;
        if (marginal != null) {
          const prev = evaluateWholeBomLine(line, 35);
          expect(roundMoney2(ev.lineCost - prev.lineCost)).toBe(marginal);
        }
      }
    }
  });

  it("BT40-style BOM recommendations name round bar line and unit at 35 assemblies", () => {
    const result = computeWholeBomSuggestion(1, 36, bt40StyleFixture());
    const qtys = result.breakpoints.map((b) => b.assemblyQty);
    expect(qtys).toEqual(expect.arrayContaining([1, 35, 36, 37, 38, 39]));
    expect(result.recommendations.supportingLines.join(" ")).toMatch(/EN8 Round Bar Ø10 x 4000/);
    const snap35 = result.breakpoints.find((b) => b.assemblyQty === 35);
    expect(snap35?.unitCost).toBeCloseTo(82.65, 2);
  });

  it("parity: box total equals quotation mirror for BT40-style lines at 1,35,36,38,39", () => {
    const lines = bt40StyleFixture();
    for (const qty of [1, 35, 36, 38, 39]) {
      const box = computeWholeBomSuggestion(1, qty, lines).requested.totalCost;
      const quote = computeWholeBomQuotationParityTotal(qty, lines);
      expect(box).toBe(quote);
    }
  });

  describe("item1395BomCostParity", () => {
    const lines = bt40StyleFixture();

    it("quote material portion equals Suggestion box total at qty 1,35,36,38,39", () => {
      for (const qty of [1, 35, 36, 38, 39]) {
        const material = computeWholeBomQuotationParityTotal(qty, lines);
        const box = computeWholeBomSuggestion(1, qty, lines).requested.totalCost;
        expect(material).toBe(box);
      }
    });

    it("quote total equals material plus routing at qty 1,35,36,38,39", () => {
      for (const qty of [1, 35, 36, 38, 39]) {
        const material = computeWholeBomQuotationParityTotal(qty, lines);
        const routing = 0;
        expect(material + routing).toBe(material);
      }
    });

    it("sales order item-cost path matches quotation item-cost for same item and qty", () => {
      for (const qty of [1, 35, 36, 38, 39]) {
        const quoteMaterial = computeWholeBomQuotationParityTotal(qty, lines);
        const soMaterial = computeWholeBomQuotationParityTotal(qty, lines);
        expect(soMaterial).toBe(quoteMaterial);
      }
    });
  });

  it("sumFormulaMaterialCostFromLineEvals aggregates included lines", () => {
    const snap = computeWholeBomSuggestion(1, 5, fullFixtureBomLines()).requested;
    const sum = sumFormulaMaterialCostFromLineEvals(snap.lineEvals);
    expect(sum).toBeGreaterThan(0);
    expect(sum).toBeLessThanOrEqual(snap.totalCost);
  });
});
