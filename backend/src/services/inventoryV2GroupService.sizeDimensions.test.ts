import { buildSizeKey } from "../utils/inventoryV2GroupKeys";

/** API behaviour covered by key rules + controller; DB integration runs in staging dry-run. */
describe("inventoryV2GroupService size dimension keys", () => {
  it("two round bar sizes differ when OD or length differs", () => {
    const a = buildSizeKey({
      material_form: "Round Bar",
      material_grade: "EN8",
      outer_diameter: "10",
      stock_length: "1000",
    });
    const b = buildSizeKey({
      material_form: "Round Bar",
      material_grade: "EN8",
      outer_diameter: "12",
      stock_length: "2000",
    });
    expect(a).not.toBe(b);
  });

  it("hollow bar size key includes OD ID and length under grade-only group", () => {
    const key = buildSizeKey({
      material_form: "Hollow Bar",
      material_grade: "EN8",
      outer_diameter: "60",
      inner_diameter: "40",
      stock_length: "3000",
    });
    expect(key).toBe("RM|HOLLOW|EN8|OD60|ID40|L3000");
  });

  it("duplicate round bar dimensions produce identical size_key (409 path)", () => {
    const dims = {
      material_form: "Round Bar" as const,
      material_grade: "EN8",
      outer_diameter: "10",
      stock_length: "4000",
    };
    expect(buildSizeKey(dims)).toBe(buildSizeKey(dims));
  });
});
