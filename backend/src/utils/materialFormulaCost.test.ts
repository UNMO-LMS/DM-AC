import fs from "fs";
import path from "path";
import {
  computeBilletFormula,
  computeHexBarFormula,
  computeHollowBarFormula,
  computeRoundBarFormula,
  computeSheetFormula,
  type SheetFormulaInput,
  formatMoney2,
  formatUnitPrice,
  roundDisplay,
  roundMoney2,
} from "./materialFormulaCost";

const vectorsPath = path.resolve(__dirname, "../../../shared/materialFormulaCost.vectors.json");
const vectors = JSON.parse(fs.readFileSync(vectorsPath, "utf8"));

describe("shared materialFormulaCost vectors (backend)", () => {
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
  });

  it("Hollow OD 60/ID 40 → £6.60 material", () => {
    const r = computeHollowBarFormula(vectors.hollowOd60Id40.input);
    expect(r.cutLengthMm).toBe(vectors.hollowOd60Id40.expect.cutLengthMm);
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
    expect(within(computeHexBarFormula({ ...base, qty: 1 }).unitPrice, e.qty1UnitPrice)).toBe(
      true
    );
    expect(within(computeHexBarFormula({ ...base, qty: 54 }).unitPrice, e.qty54UnitPrice)).toBe(
      true
    );
    expect(within(computeHexBarFormula({ ...base, qty: 500 }).unitPrice, e.qty500UnitPrice)).toBe(
      true
    );
    expect(roundDisplay(computeHexBarFormula({ ...base, qty: 1 }).unitPrice, e.unitPriceDp)).toBe(
      e.qty1UnitPrice
    );
    expect(roundDisplay(computeHexBarFormula({ ...base, qty: 54 }).unitPrice, e.unitPriceDp)).toBe(
      e.qty54UnitPrice
    );
    expect(
      roundDisplay(computeHexBarFormula({ ...base, qty: 500 }).unitPrice, e.unitPriceDp)
    ).toBe(e.qty500UnitPrice);
  });

  it("Round Bar 500 pieces → priced on 500 pieces, not bar count", () => {
    const r = computeRoundBarFormula(vectors.round500PiecesNotBars.input);
    const e = vectors.round500PiecesNotBars.expect;
    expect(r.scrap.piecesPerBar).toBe(e.piecesPerBar);
    expect(Math.ceil(e.pricedOnPieces / e.piecesPerBar)).toBe(e.barsIfStockUtil);
    expect(r.scrap.scrapSharePerPiece).toBeCloseTo(r.scrapCost / e.pricedOnPieces, 10);
    expect(r.lineCost).toBeCloseTo(r.unitPrice * e.pricedOnPieces, 10);
    expect(r.lineCost).not.toBeCloseTo(r.unitPrice * e.barsIfStockUtil, 2);
  });

  it("billet cut mode unit prices qty 1/3/4/12 from shared vectors", () => {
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

  it("mixed hex + round + hollow per parent from shared vectors", () => {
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

  it("mixed quote per parent from shared vectors", () => {
    const m = vectors.mixedQuotePerParent;
    const perParent = (q: number) => {
      const b = computeBilletFormula({ ...m.billet, qty: q });
      const r = computeRoundBarFormula({ ...m.roundBar, qty: q });
      const h = computeHollowBarFormula({ ...m.hollowBar, qty: q });
      return b.unitPrice + r.unitPrice + h.unitPrice;
    };
    const round4 = (n: number) => Math.round(n * 1e4) / 1e4;
    expect(round4(perParent(1))).toBe(m.expect.parentQty1);
    expect(round4(perParent(3))).toBe(m.expect.parentQty3);
    expect(round4(perParent(12))).toBe(m.expect.parentQty12);
  });

  it("discrete billet forces parts per billet = 1", () => {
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

describe("computeSheetFormula shared vectors (backend)", () => {
  const raw = JSON.parse(fs.readFileSync(vectorsPath, "utf8")) as Record<
    string,
    { input: SheetFormulaInput; expect: Record<string, number> }
  >;

  it("EN8 Ø10×4000 scrap ladder totals", () => {
    const raw = JSON.parse(fs.readFileSync(vectorsPath, "utf8")) as Record<string, any>;
    for (const key of [
      "roundEn8Od10Qty35",
      "roundEn8Od10Qty36",
      "roundEn8Od10Qty37",
      "roundEn8Od10Qty38",
    ]) {
      const v = raw[key];
      const r = computeRoundBarFormula(v.input);
      expect(r.scrap.scrapLengthMm).toBe(v.expect.scrapLengthMm);
      expect(roundDisplay(r.unitPrice, v.expect.unitPriceDp ?? 4)).toBe(v.expect.unitPrice);
      expect(roundMoney2(r.lineCost)).toBe(v.expect.lineCost);
    }
    const r35 = computeRoundBarFormula(raw.roundEn8Od10Qty35.input);
    const r36 = computeRoundBarFormula(raw.roundEn8Od10Qty36.input);
    expect(roundMoney2(r36.lineCost - r35.lineCost)).toBe(raw.roundEn8Od10Qty36.expect.marginalFrom35);
  });

  it("sheet vector suite", () => {
    const cases: Array<{ key: string; fields: string[] }> = [
      { key: "sheetZeroAllowancesQty12", fields: ["partsPerSheet", "gridFit", "skeletonScrapMm2", "unitPrice"] },
      { key: "sheetDefaultsQty11", fields: ["partsPerSheet", "gridFit", "skeletonScrapMm2", "unitPrice"] },
      { key: "sheetDefaultsQty12", fields: ["partsPerSheet", "unitPrice"] },
      { key: "sheetOverride8Qty8", fields: ["partsPerSheet", "unitPrice"] },
      { key: "sheetOverride8Qty9", fields: ["partsPerSheet", "unitPrice"] },
      { key: "sheetPerKgDefaultsQty11", fields: ["partsPerSheet", "unitPrice"] },
    ];
    for (const { key, fields } of cases) {
      const v = raw[key];
      const r = computeSheetFormula(v.input);
      const dp = v.expect.unitPriceDp ?? 4;
      for (const f of fields) {
        if (f === "unitPrice") {
          expect(roundDisplay(r.unitPrice, dp)).toBeCloseTo(v.expect.unitPrice, 3);
        } else if (f === "partsPerSheet" || f === "gridFit") {
          expect((r as any)[f]).toBe(v.expect[f]);
        } else {
          expect((r as any)[f]).toBeCloseTo(v.expect[f], 2);
        }
      }
    }
  });
});
