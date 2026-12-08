import { describe, expect, it } from "vitest";
import {
  formatInventoryV2RawMaterialSizeLabel,
  formatInventoryV2ToolingSizeLabel,
} from "./inventoryV2SizeInventoryLabel";

describe("inventoryV2SizeInventoryLabel", () => {
  it("formats round bar raw material size", () => {
    expect(
      formatInventoryV2RawMaterialSizeLabel(
        { material_grade: "EN8", material_form: "Round Bar" },
        { material_form: "Round Bar", outer_diameter: 25, stock_length: 3000 }
      )
    ).toBe("EN8 Round Bar Ø25 × 3000mm");
  });

  it("formats hollow bar raw material size", () => {
    expect(
      formatInventoryV2RawMaterialSizeLabel(
        { material_grade: "EN8", material_form: "Hollow Bar" },
        {
          material_form: "Hollow Bar",
          outer_diameter: 50,
          inner_diameter: 20,
          stock_length: 2000,
        }
      )
    ).toBe("EN8 Hollow Bar Ø50 × ID20 × 2000mm");
  });

  it("formats tooling size with radius", () => {
    expect(
      formatInventoryV2ToolingSizeLabel(
        { tooling_subtype: "End Mill" },
        { tooling_diameter: 10, tooling_length: 75, tooling_radius: 5 }
      )
    ).toBe("End Mill Ø10 × 75mm R5mm");
  });

  it("omits radius when zero", () => {
    expect(
      formatInventoryV2ToolingSizeLabel(
        { tooling_subtype: "End Mill" },
        { tooling_diameter: 10, tooling_length: 75, tooling_radius: 0 }
      )
    ).toBe("End Mill Ø10 × 75mm");
  });
});
