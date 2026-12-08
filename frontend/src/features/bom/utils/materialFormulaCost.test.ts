import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeBilletFormula,
  computeHexBarFormula,
  computeHollowBarFormula,
  computeRoundBarFormula,
  computeSheetFormula,
  type SheetFormulaInput,
  formatMoney2,
  formatUnitPrice,
  formatWeightKg,
  isCatalogPricePerKg,
  lineCost,
  roundDisplay,
  roundMoney2,
  storeUnitPrice,
} from "./materialFormulaCost";
import { lookupDensityByGrade } from "../config/materialDensity";

const vectorsPath = path.resolve(
  __dirname,
  "../../../../../shared/materialFormulaCost.vectors.json"
);
const vectors = JSON.parse(fs.readFileSync(vectorsPath, "utf8")) as {
  roundQty12: {
    input: Parameters<typeof computeRoundBarFormula>[0];
    expect: { cutLengthMm: number; piecesPerBar: number; scrapLengthMm: number; unitPrice: number; unitPriceDp: number };
  };
  roundQty8Cut300NoScrap: {
    input: Parameters<typeof computeRoundBarFormula>[0];
    expect: {
      cutLengthMm: number;
      piecesPerBar: number;
      lastBarParts: number;
      leftoverLastBarMm: number;
      scrapLengthMm: number;
      scrapCost: number;
    };
  };
  hollowOd60Id40: {
    input: Parameters<typeof computeHollowBarFormula>[0];
    expect: { cutLengthMm: number; materialPerPieceMoney2: number };
  };
  billetPerBillet15P3: {
    input: Omit<Parameters<typeof computeBilletFormula>[0], "qty">;
    expect: {
      qty3UnitPrice: number;
      qty4UnitPrice: number;
      qty1UnitPrice: number;
      qty4BilletsNeeded: number;
    };
  };
  billetPerKg320x60x50: {
    input: Parameters<typeof computeBilletFormula>[0];
    expect: { billetCost: number; partsPerBillet: number };
  };
  round500PiecesNotBars: {
    input: Parameters<typeof computeRoundBarFormula>[0];
    expect: { piecesPerBar: number; pricedOnPieces: number; barsIfStockUtil: number };
  };
  hexAf24BarScrap: {
    input: Omit<Parameters<typeof computeHexBarFormula>[0], "qty">;
    expect: {
      qty1UnitPrice: number;
      qty54UnitPrice: number;
      qty500UnitPrice: number;
      unitPriceDp: number;
      tolerance: number;
    };
  };
  mixedQuoteHexRoundHollow: {
    hex: Omit<Parameters<typeof computeHexBarFormula>[0], "qty">;
    roundBar: Parameters<typeof computeRoundBarFormula>[0];
    hollowBar: Parameters<typeof computeHollowBarFormula>[0];
    expect: { parentQty1: number; parentQty3: number; parentQty12: number; unitPriceDp: number };
  };
  billetCutModeUnitPrices: {
    input: Omit<Parameters<typeof computeBilletFormula>[0], "qty">;
    expect: {
      billetCost: number;
      qty1UnitPrice: number;
      qty3UnitPrice: number;
      qty4UnitPrice: number;
      qty12UnitPrice: number;
    };
  };
  mixedQuotePerParent: {
    billet: Record<string, unknown>;
    roundBar: Record<string, unknown>;
    hollowBar: Record<string, unknown>;
    expect: {
      parentQty1: number;
      parentQty3: number;
      parentQty12: number;
      unitPriceDp: number;
    };
  };
};

describe("shared materialFormulaCost vectors", () => {
  it("Round Qty 12 → unit price £18.4958", () => {
    const r = computeRoundBarFormula(vectors.roundQty12.input);
    const e = vectors.roundQty12.expect;
    expect(r.cutLengthMm).toBe(e.cutLengthMm);
    expect(r.scrap.piecesPerBar).toBe(e.piecesPerBar);
    expect(r.scrap.scrapLengthMm).toBe(e.scrapLengthMm);
    expect(roundDisplay(r.unitPrice, e.unitPriceDp)).toBe(e.unitPrice);
    expect(formatUnitPrice(r.unitPrice)).toBe(e.unitPrice.toFixed(e.unitPriceDp));
  });

  it("Round Qty 8 at cut 300 → no scrap", () => {
    const r = computeRoundBarFormula(vectors.roundQty8Cut300NoScrap.input);
    const e = vectors.roundQty8Cut300NoScrap.expect;
    expect(r.cutLengthMm).toBe(e.cutLengthMm);
    expect(r.scrap.piecesPerBar).toBe(e.piecesPerBar);
    expect(r.scrap.lastBarParts).toBe(e.lastBarParts);
    expect(r.scrap.leftoverLastBarMm).toBe(e.leftoverLastBarMm);
    expect(r.scrap.scrapLengthMm).toBe(e.scrapLengthMm);
    expect(r.scrapCost).toBe(e.scrapCost);
    expect(r.unitPrice).toBe(r.materialPerPiece);
  });

  it("Hollow OD 60/ID 40 → £6.60 material", () => {
    const r = computeHollowBarFormula(vectors.hollowOd60Id40.input);
    expect(r.cutLengthMm).toBe(vectors.hollowOd60Id40.expect.cutLengthMm);
    expect(formatWeightKg(r.weightKg)).toBe("1.31947");
    expect(Number(formatMoney2(r.materialPerPiece))).toBe(
      vectors.hollowOd60Id40.expect.materialPerPieceMoney2
    );
  });

  it("Billet £15/3 parts: Qty 3/4/1 unit prices", () => {
    const base = vectors.billetPerBillet15P3.input;
    const e = vectors.billetPerBillet15P3.expect;
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 3 }).unitPrice)).toBe(
      e.qty3UnitPrice.toFixed(4)
    );
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 4 }).unitPrice)).toBe(
      e.qty4UnitPrice.toFixed(4)
    );
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 1 }).unitPrice)).toBe(
      e.qty1UnitPrice.toFixed(4)
    );
    expect(computeBilletFormula({ ...base, qty: 4 }).billetsNeeded).toBe(e.qty4BilletsNeeded);
  });

  it("billet per kg 320×60×50 → £15.072 billet cost", () => {
    const r = computeBilletFormula(vectors.billetPerKg320x60x50.input);
    expect(r.billetCost).toBeCloseTo(vectors.billetPerKg320x60x50.expect.billetCost, 6);
    expect(r.partsPerBillet).toBe(vectors.billetPerKg320x60x50.expect.partsPerBillet);
  });

  it("Hex A/F 24 bar scrap → unit prices qty 1 / 54 / 500", () => {
    const base = vectors.hexAf24BarScrap.input;
    const e = vectors.hexAf24BarScrap.expect;
    const within = (actual: number, expected: number) =>
      Math.abs(actual - expected) <= e.tolerance;
    const u1 = computeHexBarFormula({ ...base, qty: 1 }).unitPrice;
    const u54 = computeHexBarFormula({ ...base, qty: 54 }).unitPrice;
    const u500 = computeHexBarFormula({ ...base, qty: 500 }).unitPrice;
    expect(within(u1, e.qty1UnitPrice)).toBe(true);
    expect(within(u54, e.qty54UnitPrice)).toBe(true);
    expect(within(u500, e.qty500UnitPrice)).toBe(true);
    expect(roundDisplay(u1, e.unitPriceDp)).toBe(e.qty1UnitPrice);
    expect(roundDisplay(u54, e.unitPriceDp)).toBe(e.qty54UnitPrice);
    expect(roundDisplay(u500, e.unitPriceDp)).toBe(e.qty500UnitPrice);
  });

  it("Round Bar 500 pieces → priced on 500 pieces, not bar count", () => {
    const r = computeRoundBarFormula(vectors.round500PiecesNotBars.input);
    const e = vectors.round500PiecesNotBars.expect;
    expect(r.scrap.piecesPerBar).toBe(e.piecesPerBar);
    expect(Math.ceil(e.pricedOnPieces / e.piecesPerBar)).toBe(e.barsIfStockUtil);
    // Formula qty is pieces; scrap share uses 500, not bar count.
    expect(r.scrap.scrapSharePerPiece).toBeCloseTo(r.scrapCost / e.pricedOnPieces, 10);
    expect(r.lineCost).toBeCloseTo(r.unitPrice * e.pricedOnPieces, 10);
    expect(r.lineCost).not.toBeCloseTo(r.unitPrice * e.barsIfStockUtil, 2);
  });
});

describe("computeHexBarFormula", () => {
  it("blocks descriptive A/F without section area", () => {
    const r = computeHexBarFormula({
      numericAfMm: "IPE 100",
      lengthPerPieceMm: 50,
      facingMm: 2,
      kerfMm: 3,
      densityGcm3: 7.85,
      pricePerKg: 2.5,
      stockLengthMm: 3000,
      qty: 1,
    });
    expect(r.blocked).toBe(true);
    expect(r.blockReason).toMatch(/Section area/i);
  });
});

describe("computeRoundBarFormula edge cases", () => {
  it("blocks when cut > stock (P < 1)", () => {
    const r = computeRoundBarFormula({
      odMm: 50,
      lengthPerPieceMm: 3100,
      allowanceMm: 0,
      densityGcm3: 7.85,
      pricePerKg: 4.8,
      stockLengthMm: 3000,
      qty: 1,
    });
    expect(r.blocked).toBe(true);
    expect(r.scrap.piecesPerBar).toBe(0);
  });
});

describe("computeHollowBarFormula", () => {
  it("ID = 0 matches Round Bar solid", () => {
    const solid = computeRoundBarFormula({
      odMm: 50,
      lengthPerPieceMm: 100,
      allowanceMm: 5,
      densityGcm3: 7.85,
      pricePerKg: 4.8,
      stockLengthMm: 3000,
      qty: 1,
    });
    const hollow = computeHollowBarFormula({
      odMm: 50,
      idMm: 0,
      lengthPerPieceMm: 100,
      allowanceMm: 5,
      densityGcm3: 7.85,
      pricePerKg: 4.8,
      stockLengthMm: 3000,
      qty: 1,
    });
    expect(hollow.weightKg).toBeCloseTo(solid.weightKg, 10);
    expect(hollow.materialPerPiece).toBeCloseTo(solid.materialPerPiece, 10);
  });
});

describe("computeBilletFormula discrete", () => {
  it("discrete mode forces parts per billet = 1", () => {
    const r = computeBilletFormula({
      xMm: 320,
      yMm: 60,
      zMm: 50,
      finishedLengthMm: 100,
      cleanupAllowanceMm: 3,
      densityGcm3: 7.85,
      price: 15,
      priceBasis: "per_billet",
      qty: 3,
      partsPerBilletOverride: 3,
      blockMode: "discrete",
    });
    expect(r.partsPerBillet).toBe(1);
    expect(formatUnitPrice(r.unitPrice)).toBe("15.0000");
  });
});

function mixedQuoteUnitPerParent(
  parentQty: number,
  spec: {
    billet: Record<string, unknown>;
    roundBar: Record<string, unknown>;
    hollowBar: Record<string, unknown>;
  }
): number {
  const b = computeBilletFormula({
    ...(spec.billet as unknown as Parameters<typeof computeBilletFormula>[0]),
    qty: parentQty,
  });
  const r = computeRoundBarFormula({
    ...(spec.roundBar as unknown as Parameters<typeof computeRoundBarFormula>[0]),
    qty: parentQty,
  });
  const h = computeHollowBarFormula({
    ...(spec.hollowBar as unknown as Parameters<typeof computeHollowBarFormula>[0]),
    qty: parentQty,
  });
  return b.unitPrice + r.unitPrice + h.unitPrice;
}

describe("shared vectors — billet cut + mixed quote", () => {
  it("billet cut mode £15.072 billet → unit prices qty 1/3/4/12", () => {
    const v = vectors.billetCutModeUnitPrices;
    const base = v.input;
    expect(computeBilletFormula({ ...base, qty: 1 }).billetCost).toBeCloseTo(v.expect.billetCost, 6);
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 1 }).unitPrice)).toBe(
      v.expect.qty1UnitPrice.toFixed(4)
    );
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 3 }).unitPrice)).toBe(
      v.expect.qty3UnitPrice.toFixed(4)
    );
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 4 }).unitPrice)).toBe(
      v.expect.qty4UnitPrice.toFixed(4)
    );
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 12 }).unitPrice)).toBe(
      v.expect.qty12UnitPrice.toFixed(4)
    );
  });

  it("mixed BOM per parent qty 1/3/12", () => {
    const m = vectors.mixedQuotePerParent;
    const dp = m.expect.unitPriceDp;
    expect(roundDisplay(mixedQuoteUnitPerParent(1, m), dp)).toBe(m.expect.parentQty1);
    expect(roundDisplay(mixedQuoteUnitPerParent(3, m), dp)).toBe(m.expect.parentQty3);
    expect(roundDisplay(mixedQuoteUnitPerParent(12, m), dp)).toBe(m.expect.parentQty12);
  });

  it("mixed hex + round + hollow per parent qty 1/3/12", () => {
    const m = vectors.mixedQuoteHexRoundHollow;
    const perParent = (q: number) => {
      const h = computeHexBarFormula({ ...m.hex, qty: q });
      const r = computeRoundBarFormula({ ...m.roundBar, qty: q });
      const hb = computeHollowBarFormula({ ...m.hollowBar, qty: q });
      return h.unitPrice + r.unitPrice + hb.unitPrice;
    };
    const dp = m.expect.unitPriceDp;
    expect(roundDisplay(perParent(1), dp)).toBe(m.expect.parentQty1);
    expect(roundDisplay(perParent(3), dp)).toBe(m.expect.parentQty3);
    expect(roundDisplay(perParent(12), dp)).toBe(m.expect.parentQty12);
  });
});

describe("computeBilletFormula cut mode unit prices", () => {
  it("X 320 finished 100 clean-up 3 dens 7.85 £2/kg → Qty 1/3/4", () => {
    const base = {
      xMm: 320,
      yMm: 60,
      zMm: 50,
      finishedLengthMm: 100,
      cleanupAllowanceMm: 3,
      densityGcm3: 7.85,
      price: 2,
      priceBasis: "per_kg" as const,
      blockMode: "cut" as const,
    };
    expect(computeBilletFormula({ ...base, qty: 1 }).partsPerBillet).toBe(3);
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 1 }).unitPrice)).toBe("15.0720");
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 3 }).unitPrice)).toBe("5.0240");
    expect(formatUnitPrice(computeBilletFormula({ ...base, qty: 4 }).unitPrice)).toBe("7.5360");
  });
});

describe("computeSheetFormula shared vectors", () => {
  const raw = JSON.parse(fs.readFileSync(vectorsPath, "utf8")) as Record<
    string,
    { input: SheetFormulaInput; expect: Record<string, number> }
  >;

  const assertSheet = (key: string, fields: string[]) => {
    const v = raw[key];
    const r = computeSheetFormula(v.input);
    const dp = v.expect.unitPriceDp ?? 4;
    for (const f of fields) {
      if (f === "unitPrice") {
        expect(roundDisplay(r.unitPrice, dp)).toBeCloseTo(v.expect.unitPrice, 3);
      } else {
        expect((r as any)[f]).toBeCloseTo(v.expect[f], 3);
      }
    }
  };

  it("zero allowances qty 12", () => {
    assertSheet("sheetZeroAllowancesQty12", [
      "partsPerSheet",
      "gridFit",
      "skeletonScrapMm2",
      "unitPrice",
    ]);
  });

  it("defaults qty 11", () => {
    assertSheet("sheetDefaultsQty11", [
      "partsPerSheet",
      "gridFit",
      "skeletonScrapMm2",
      "unitPrice",
    ]);
  });

  it("defaults qty 12", () => {
    assertSheet("sheetDefaultsQty12", ["partsPerSheet", "unitPrice"]);
  });

  it("override 8 qty 8/9", () => {
    assertSheet("sheetOverride8Qty8", ["partsPerSheet", "unitPrice"]);
    assertSheet("sheetOverride8Qty9", ["partsPerSheet", "unitPrice"]);
  });

  it("per kg defaults qty 11", () => {
    assertSheet("sheetPerKgDefaultsQty11", ["partsPerSheet", "unitPrice"]);
  });
});

describe("lineCost helpers", () => {
  it("roundMoney2 line examples", () => {
    expect(roundMoney2(lineCost(0.0452, 1))).toBe(0.05);
    expect(roundMoney2(lineCost(0.0452, 100))).toBe(4.52);
  });
  it("storeUnitPrice keeps 4 dp", () => {
    expect(storeUnitPrice(18.49584)).toBe(18.4958);
  });
});

describe("catalog UOM + density seeds", () => {
  it("isCatalogPricePerKg", () => {
    expect(isCatalogPricePerKg("Kg")).toBe(true);
    expect(isCatalogPricePerKg("Pieces")).toBe(false);
  });
  it("density seeds", () => {
    expect(lookupDensityByGrade("EN8")).toBe(7.85);
    expect(lookupDensityByGrade("316L")).toBe(8.0);
  });
});
