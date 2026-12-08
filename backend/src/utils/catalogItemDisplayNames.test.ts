import { describe, expect, it } from "vitest";
import { resolveCatalogItemDisplayName } from "./catalogItemDisplayNames";
import type { Item } from "../entity/Item";

function partialItem(overrides: Partial<Item>): Item {
  return overrides as Item;
}

describe("resolveCatalogItemDisplayName", () => {
  it("includes round bar dimensions for v2 size rows", () => {
    const size = partialItem({
      id: 10,
      isGroup: false,
      inventory_category: "Raw Material",
      material_grade: "EN8",
      material_form: "Round Bar",
      itemName: "EN8 Round Bar",
      outer_diameter: 25,
      stock_length: 3000,
      sizeLabel: "Ø25 × 3000mm",
    });
    expect(resolveCatalogItemDisplayName(size)).toBe("EN8 Round Bar Ø25 × 3000mm");
  });

  it("falls back to sizeLabel when dimensions are missing", () => {
    const size = partialItem({
      id: 11,
      isGroup: false,
      inventory_category: "Raw Material",
      material_grade: "EN8",
      material_form: "Round Bar",
      itemName: "EN8 Round Bar",
      sizeLabel: "Ø25 × 3000mm",
    });
    expect(resolveCatalogItemDisplayName(size)).toContain("Ø25");
  });

  it("uses tooling sizeLabel when itemName is the parent catalog name", () => {
    const size = partialItem({
      id: 12,
      parentItemId: 99,
      isGroup: false,
      inventory_category: "Tooling",
      itemName: "HSS Drill Bit 8mm",
      sizeLabel: "Threading Ø8 × 10mm R0.2mm",
    });
    expect(resolveCatalogItemDisplayName(size)).toBe("Threading Ø8 × 10mm R0.2mm");
  });
});
