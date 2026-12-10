import { describe, expect, it } from "@jest/globals";
import {
  buildInventoryV2PurchaseItemLabel,
  searchTokensMatchHaystack,
} from "./inventoryV2ItemSearchText";
import type { Item } from "../entity/Item";

describe("inventoryV2ItemSearchText", () => {
  it("matches multi-token raw material search", () => {
    const parent = {
      material_grade: "EN8",
      material_form: "Round Bar",
      inventory_category: "Raw Material",
    } as Item;
    const size = {
      material_form: "Round Bar",
      outer_diameter: 50,
      stock_length: 2000,
      inventory_category: "Raw Material",
      itemName: "EN8 Round Bar",
    } as Item;
    const hay = `${buildInventoryV2PurchaseItemLabel(size, parent)} en8 round bar 50 2000`.toLowerCase();
    expect(searchTokensMatchHaystack(hay, "EN8 Round bar 50")).toBe(true);
    expect(searchTokensMatchHaystack(hay, "EN8 hex")).toBe(false);
  });

  it("prefixes tooling purchase label with parent inventory name", () => {
    const parent = {
      id: 10,
      itemName: "4x4 Carbide End Mill",
      tooling_subtype: "Milling",
      inventory_category: "Tooling",
    } as Item;
    const size = {
      id: 11,
      parentItemId: 10,
      tooling_diameter: 25,
      tooling_length: 19,
      tooling_radius: 12,
      inventory_category: "Tooling",
      itemName: "Milling Ø25 × 19mm R12mm",
    } as Item;
    expect(buildInventoryV2PurchaseItemLabel(size, parent)).toBe(
      "4x4 Carbide End Mill Milling Ø25 × 19mm R12mm"
    );
  });
});
