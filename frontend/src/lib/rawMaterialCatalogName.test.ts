import { describe, expect, it } from "vitest";
import {
  buildRawMaterialCatalogName,
  rawMaterialCatalogDisplayName,
} from "./rawMaterialCatalogName";
import { RAW_MATERIAL_CATEGORY } from "../types/item.types";

describe("rawMaterialCatalogName", () => {
  it("combines grade and form for catalog display", () => {
    expect(buildRawMaterialCatalogName("EN8", "Round Bar")).toBe("EN8 Round Bar");
    expect(buildRawMaterialCatalogName("EN8", "Hollow Bar")).toBe("EN8 Hollow Bar");
    expect(buildRawMaterialCatalogName("EN8", "Sheet")).toBe("EN8 Sheet");
    expect(buildRawMaterialCatalogName("EN8", "Block")).toBe("EN8 Billet");
    expect(buildRawMaterialCatalogName("EN8", "Hex")).toBe("EN8 Hex");
    expect(buildRawMaterialCatalogName("Stainless Steel", "Round Bar")).toBe(
      "Stainless Steel Round Bar"
    );
  });

  it("does not double-append form when itemName already formatted", () => {
    expect(buildRawMaterialCatalogName("EN8", "Round Bar", "EN8 Round Bar")).toBe("EN8 Round Bar");
  });

  it("only applies to raw material category", () => {
    expect(
      rawMaterialCatalogDisplayName({
        inventory_category: RAW_MATERIAL_CATEGORY,
        material_grade: "EN8",
        material_form: "Round Bar",
        itemName: "EN8",
      })
    ).toBe("EN8 Round Bar");
    expect(
      rawMaterialCatalogDisplayName({
        inventory_category: "Tooling",
        material_grade: "EN8",
        material_form: "Round Bar",
        itemName: "EN8",
      })
    ).toBeNull();
  });
});
