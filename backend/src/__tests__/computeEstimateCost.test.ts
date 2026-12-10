import {
  computeEstimateCost,
  listMissingEstimatePrices,
} from "../services/estimation/computeEstimateCost";

describe("computeEstimateCost", () => {
  it("matches quotation calculator formula", () => {
    const result = computeEstimateCost({
      quantity: 10,
      bom: [{ name: "Duplex bar", qtyPerUnit: 1.2, unitPrice: 5, isMaterial: true }],
      routing: [
        {
          operationName: "Turn",
          setupTimeMinutes: 60,
          runtimePerUnitMinutes: 6,
          hourlyCostPerHour: 30,
          firstOffRequired: true,
          firstOffDurationMinutes: 30,
        },
      ],
    });
    // setup = 60/60*30 = 30
    // FO = 30/60*30 = 15
    // unitRuntime = 6/60*30 = 3
    // unitBom = 5*1.2 = 6
    // total = 30+15+(3+6)*10 = 45+90 = 135
    expect(result.setupCost).toBe(30);
    expect(result.firstOffCost).toBe(15);
    expect(result.unitRuntimeCost).toBe(3);
    expect(result.unitBomCost).toBe(6);
    expect(result.totalCost).toBe(135);
  });

  it("is deterministic for same inputs", () => {
    const input = {
      quantity: 20,
      bom: [{ name: "Stock", qtyPerUnit: 1, unitPrice: 10, isMaterial: true }],
      routing: [
        {
          operationName: "Mill",
          setupTimeMinutes: 30,
          runtimePerUnitMinutes: 3,
          hourlyCostPerHour: 40,
        },
      ],
    };
    expect(computeEstimateCost(input)).toEqual(computeEstimateCost(input));
  });

  it("lists missing prices and confirmation", () => {
    const missing = listMissingEstimatePrices({
      extractionConfirmed: false,
      bom: [{ name: "Stock", qtyPerUnit: 1, unitPrice: 0, isMaterial: true }],
      routing: [
        {
          operationName: "Turn",
          setupTimeMinutes: 10,
          runtimePerUnitMinutes: 1,
          hourlyCostPerHour: 0,
        },
      ],
    });
    expect(missing.some((m) => m.field === "extraction_confirmation")).toBe(true);
    expect(missing.some((m) => m.field.startsWith("bom"))).toBe(true);
    expect(missing.some((m) => m.field.startsWith("routing"))).toBe(true);
  });
});
