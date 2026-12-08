import {
  rodsRequiredForLength,
  resolveToolingStockDemand,
  usableLengthPerRod,
} from "../utils/toolingConsumption";

describe("toolingConsumption", () => {
  it("usable length floors to min-regrind multiples", () => {
    expect(usableLengthPerRod(10, 3)).toBe(9);
    expect(usableLengthPerRod(10, 5)).toBe(10);
    expect(usableLengthPerRod(10, 0)).toBe(10);
  });

  it("rodsRequiredForLength matches Miro example (need 30, stock 10, min 3 → 4 rods)", () => {
    const result = rodsRequiredForLength(30, 10, 3);
    expect(result.usablePerRod).toBe(9);
    expect(result.rodsRequired).toBe(4);
    expect(result.lengthUsedOnLastRod).toBe(3);
    expect(result.leftoverOnLastRod).toBe(7);
  });

  it("resolveToolingStockDemand converts regrindable Tooling length to rods", () => {
    expect(
      resolveToolingStockDemand({
        inventoryCategory: "Tooling",
        toolingRegrindable: true,
        quantityPerUnit: 30,
        parentQuantity: 1,
        stockLength: 10,
        minRegrind: 3,
      })
    ).toBe(4);
  });

  it("resolveToolingStockDemand scales with parent quantity", () => {
    // 30 length × 2 parents = 60 need → usable 9/rod → 7 rods
    expect(
      resolveToolingStockDemand({
        inventoryCategory: "Tooling",
        toolingRegrindable: true,
        quantityPerUnit: 30,
        parentQuantity: 2,
        stockLength: 10,
        minRegrind: 3,
      })
    ).toBe(7);
  });

  it("resolveToolingStockDemand leaves non-tooling and non-regrindable as piece qty", () => {
    expect(
      resolveToolingStockDemand({
        inventoryCategory: "Raw Material",
        toolingRegrindable: true,
        quantityPerUnit: 30,
        parentQuantity: 1,
        stockLength: 10,
        minRegrind: 3,
      })
    ).toBe(30);

    expect(
      resolveToolingStockDemand({
        inventoryCategory: "Tooling",
        toolingRegrindable: false,
        quantityPerUnit: 2,
        parentQuantity: 5,
        stockLength: 10,
        minRegrind: 3,
      })
    ).toBe(10);
  });

  it("resolveToolingStockDemand falls back when length/min missing", () => {
    expect(
      resolveToolingStockDemand({
        inventoryCategory: "Tooling",
        toolingRegrindable: true,
        quantityPerUnit: 2,
        parentQuantity: 3,
        stockLength: null,
        minRegrind: 3,
      })
    ).toBe(6);
  });
});
