import * as fs from "fs";
import * as path from "path";
import {
  alignCalculatorLineAmounts,
  computeCalculatorLineAmounts,
  computeCalculatorLineRawTotal,
  legacyBomUnitCostPerParent,
  roundMoney2,
} from "../shared/calculatorLineCost";

describe("calculatorLineCost — shared sync", () => {
  it("repo-root shared/calculatorLineCost.ts matches backend/src/shared copy", () => {
    const root = path.resolve(__dirname, "../../../shared/calculatorLineCost.ts");
    const copy = path.resolve(__dirname, "../shared/calculatorLineCost.ts");
    expect(fs.existsSync(root)).toBe(true);
    expect(fs.existsSync(copy)).toBe(true);
    expect(fs.readFileSync(root, "utf8")).toBe(fs.readFileSync(copy, "utf8"));
  });
});

describe("calculatorLineCost — golden totals (setup 332.50 / run 6.54 / BOM 0.68)", () => {
  const breakdown = {
    setupCost: 332.5,
    firstOffCost: 0,
    unitRuntimeCost: 6.54,
    bomCostPerUnit: 0.68,
    manualCostPerUnit: 0,
  };

  it("qty 1 → 339.72", () => {
    expect(computeCalculatorLineAmounts(1, breakdown).total).toBe(339.72);
  });

  it("qty 3 → 354.15 (unit-first: 118.05 x 3)", () => {
    expect(computeCalculatorLineAmounts(3, breakdown).total).toBe(354.15);
  });

  it("qty 20 → 477.00 (unit-first: 23.85 x 20)", () => {
    expect(computeCalculatorLineAmounts(20, breakdown).total).toBe(477);
    expect(roundMoney2(computeCalculatorLineRawTotal(20, breakdown))).toBe(476.9);
  });
});

describe("calculatorLineCost — tbattery-style BOM (non-Material qty_per_unit)", () => {
  const routing = { setupCost: 0.75, firstOffCost: 0, unitRuntimeCost: 0.75 };
  const bomPerUnit =
    legacyBomUnitCostPerParent(10, 1, true) + legacyBomUnitCostPerParent(10, 100, true);

  it("bom per parent unit is 1010", () => {
    expect(bomPerUnit).toBe(1010);
  });

  it("qty 1 → 1011.50", () => {
    const { total } = computeCalculatorLineAmounts(1, { ...routing, bomCostPerUnit: bomPerUnit });
    expect(total).toBe(1011.5);
  });

  it("qty 10 → 10108.30 (unit-first: 1010.83 x 10)", () => {
    const { total } = computeCalculatorLineAmounts(10, { ...routing, bomCostPerUnit: bomPerUnit });
    expect(total).toBe(10108.3);
  });

  it("qty 100 → 101076.00 (unit-first: 1010.76 x 100)", () => {
    const { total } = computeCalculatorLineAmounts(100, { ...routing, bomCostPerUnit: bomPerUnit });
    expect(total).toBe(101076);
  });
});

describe("calculatorLineCost — bomCostTotal (formula qty)", () => {
  it("uses bom total once, not × qty", () => {
    const raw = computeCalculatorLineRawTotal(5, {
      setupCost: 0,
      firstOffCost: 0,
      unitRuntimeCost: 0,
      bomCostTotal: 30.14,
      bomCostPerUnit: 0,
    });
    expect(roundMoney2(raw)).toBe(30.14);
  });
});

describe("alignCalculatorLineAmounts — strict unit × qty consistency", () => {
  it("total strictly equals unitPrice (2dp) × qty without mismatch", () => {
    const raw = computeCalculatorLineRawTotal(20, {
      setupCost: 332.5,
      firstOffCost: 0,
      unitRuntimeCost: 6.54,
      bomCostPerUnit: 0.68,
    });
    const { total, unitPrice } = alignCalculatorLineAmounts(raw, 20);
    expect(unitPrice).toBe(23.85);
    expect(total).toBe(477);
    expect(roundMoney2(unitPrice * 20)).toBe(total);
  });
});
