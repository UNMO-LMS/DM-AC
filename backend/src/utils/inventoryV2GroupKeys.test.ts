import {
  buildGroupKey,
  buildGroupLockedDimSummary,
  buildGroupParentItemName,
  buildSizeKey,
  buildSizeLabel,
  buildSizeSuffix,
  normGrade,
  validateRawMaterialGroupDims,
  validateRawMaterialDimsForV2,
} from "./inventoryV2GroupKeys";

describe("inventoryV2GroupKeys", () => {
  it("normalises grade", () => {
    expect(normGrade("  en8  ")).toBe("EN8");
  });

  it("rejects pipe in grade", () => {
    expect(() => normGrade("EN8|X")).toThrow();
  });

  it("validates group dims without stock length (all forms)", () => {
    const groupOnly = {
      material_form: "Round Bar" as const,
      material_grade: "EN8",
    };
    expect(() => validateRawMaterialGroupDims(groupOnly)).not.toThrow();
    expect(() => validateRawMaterialDimsForV2(groupOnly)).toThrow();
  });

  it("parent name is grade + form only", () => {
    const dims = {
      material_form: "Round Bar" as const,
      material_grade: "TEST-EN8",
      outer_diameter: "10",
      stock_length: "3000",
    };
    expect(buildGroupParentItemName(dims)).toBe("TEST-EN8 Round Bar");
    expect(buildGroupLockedDimSummary(dims)).toBe("Round Bar");
  });

  it("round bar keys", () => {
    const dims = {
      material_form: "Round Bar" as const,
      material_grade: "EN8",
      outer_diameter: "25",
      stock_length: "3000",
    };
    expect(buildGroupKey(dims)).toBe("RM|ROUND|EN8");
    expect(buildSizeSuffix(dims)).toBe("OD25|L3000");
    expect(buildSizeKey(dims)).toBe("RM|ROUND|EN8|OD25|L3000");
    expect(buildSizeLabel(dims)).toBe("Ø25 × 3000mm");
  });

  it("hollow bar — grade-only group, OD/ID/length on size", () => {
    const dims = {
      material_form: "Hollow Bar" as const,
      material_grade: "EN8",
      outer_diameter: "60",
      inner_diameter: "40",
      stock_length: "3000",
    };
    expect(buildGroupKey(dims)).toBe("RM|HOLLOW|EN8");
    expect(buildSizeKey(dims)).toBe("RM|HOLLOW|EN8|OD60|ID40|L3000");
  });

  it("hex — grade-only group, AF and length on size", () => {
    const dims = {
      material_form: "Hex" as const,
      material_grade: "EN8",
      section_profile: "24",
      stock_length: "1000",
    };
    expect(buildGroupKey(dims)).toBe("RM|HEX|EN8");
    expect(buildSizeKey(dims)).toBe("RM|HEX|EN8|AF24|L1000");
  });

  it("sheet — grade-only group, thickness/width/length on size", () => {
    const dims = {
      material_form: "Sheet" as const,
      material_grade: "S275",
      thickness: "2",
      width: "1000",
      length: "2000",
    };
    expect(buildGroupKey(dims)).toBe("RM|SHEET|S275");
    expect(buildSizeKey(dims)).toBe("RM|SHEET|S275|T2|W1000|L2000");
  });

  it("billet — grade-only group, L/W/H on size", () => {
    const dims = {
      material_form: "Block" as const,
      material_grade: "EN8",
      length: "320",
      width: "60",
      height: "50",
    };
    expect(buildGroupKey(dims)).toBe("RM|BILLET|EN8");
    expect(buildSizeKey(dims)).toBe("RM|BILLET|EN8|L320|W60|H50");
  });
});
