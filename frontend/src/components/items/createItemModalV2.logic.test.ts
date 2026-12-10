import { describe, expect, it } from "vitest";
import {
  buildV2GroupCheckParams,
  buildV2SizeCheckParams,
  buildV2ToolingSizeCheckParams,
  inventoryV2FlatDuplicateMessage,
  isInventoryNameRequired,
  isMaterialGradeRequired,
  rawMaterialFormOptionLabel,
  rawMaterialGroupExistsHint,
  rawMaterialVisibleDimensionFields,
  resolveSubmitItemName,
  showInventoryNameField,
} from "./createItemModalV2.logic";
import { RAW_MATERIAL_CATEGORY } from "../../types/item.types";

describe("createItemModalV2.logic", () => {
  it("shows inventory name except for Raw Material in v2", () => {
    expect(showInventoryNameField(true, "")).toBe(false);
    expect(showInventoryNameField(true, RAW_MATERIAL_CATEGORY)).toBe(false);
    expect(showInventoryNameField(true, "Tooling")).toBe(true);
    expect(showInventoryNameField(false, RAW_MATERIAL_CATEGORY)).toBe(true);
  });

  it("requires material grade for Raw Material in v2 only", () => {
    expect(isMaterialGradeRequired(true, RAW_MATERIAL_CATEGORY)).toBe(true);
    expect(isMaterialGradeRequired(true, "Tooling")).toBe(false);
    expect(isMaterialGradeRequired(false, RAW_MATERIAL_CATEGORY)).toBe(false);
  });

  it("resolves submit itemName from grade for v2 Raw Material", () => {
    expect(
      resolveSubmitItemName(true, RAW_MATERIAL_CATEGORY, "ignored", " 316L ")
    ).toBe("316L");
    expect(resolveSubmitItemName(true, "Tooling", "End Mill", "316L")).toBe("End Mill");
    expect(resolveSubmitItemName(false, RAW_MATERIAL_CATEGORY, "Bar", "316L")).toBe("Bar");
  });

  it("labels Block as Billet in v2 UI only", () => {
    expect(rawMaterialFormOptionLabel("Block", true)).toBe("Billet");
    expect(rawMaterialFormOptionLabel("Block", false)).toBe("Block");
    expect(rawMaterialFormOptionLabel("Round Bar", true)).toBe("Round Bar");
  });

  it("maps dimension fields per material form", () => {
    expect(rawMaterialVisibleDimensionFields("Round Bar")).toEqual([
      "outerDiameter",
      "stockLength",
    ]);
    expect(rawMaterialVisibleDimensionFields("Block")).toEqual(["length", "height", "width"]);
    expect(rawMaterialVisibleDimensionFields("")).toEqual([]);
  });

  it("aligns name required flag with visibility", () => {
    expect(isInventoryNameRequired(true, RAW_MATERIAL_CATEGORY)).toBe(false);
    expect(isInventoryNameRequired(true, "Consumables & Hardware")).toBe(true);
  });

  it("checks material group by grade and form only (dims on size rows)", () => {
    const emptyDims = {
      outerDiameter: "",
      innerDiameter: "",
      stockLength: "",
      thickness: "",
      width: "",
      length: "",
      height: "",
      sectionProfile: "",
    };
    expect(
      buildV2GroupCheckParams({
        materialForm: "Round Bar",
        materialGrade: "EN8",
        ...emptyDims,
      })
    ).toEqual({ material_form: "Round Bar", material_grade: "EN8" });
    expect(
      buildV2GroupCheckParams({
        materialForm: "Hollow Bar",
        materialGrade: "EN8",
        ...emptyDims,
      })
    ).toEqual({ material_form: "Hollow Bar", material_grade: "EN8" });
    expect(
      buildV2SizeCheckParams({
        materialForm: "Hollow Bar",
        materialGrade: "EN8",
        outerDiameter: "50",
        innerDiameter: "20",
        stockLength: "3000",
        thickness: "",
        width: "",
        length: "",
        height: "",
        sectionProfile: "",
      })
    ).toEqual({
      material_form: "Hollow Bar",
      material_grade: "EN8",
      outer_diameter: "50",
      inner_diameter: "20",
      stock_length: "3000",
    });
  });

  it("sheet size includes thickness, width, and length", () => {
    const emptyDims = {
      outerDiameter: "",
      innerDiameter: "",
      stockLength: "",
      sectionProfile: "",
      height: "",
    };
    expect(
      buildV2GroupCheckParams({
        materialForm: "Sheet",
        materialGrade: "S275",
        thickness: "2",
        width: "1000",
        length: "2000",
        ...emptyDims,
      })
    ).toEqual({
      material_form: "Sheet",
      material_grade: "S275",
    });
    expect(
      buildV2SizeCheckParams({
        materialForm: "Sheet",
        materialGrade: "S275",
        thickness: "2",
        width: "1000",
        length: "2000",
        ...emptyDims,
      })
    ).toEqual({
      material_form: "Sheet",
      material_grade: "S275",
      thickness: "2",
      width: "1000",
      length: "2000",
    });
    expect(
      buildV2SizeCheckParams({
        materialForm: "Sheet",
        materialGrade: "S275",
        thickness: "2",
        width: "1000",
        length: "3000",
        ...emptyDims,
      })
    ).toEqual({
      material_form: "Sheet",
      material_grade: "S275",
      thickness: "2",
      width: "1000",
      length: "3000",
    });
  });

  it("billet group is grade-only; size is length+width+height", () => {
    const emptyDims = {
      outerDiameter: "",
      innerDiameter: "",
      stockLength: "",
      sectionProfile: "",
      thickness: "",
    };
    expect(
      buildV2GroupCheckParams({
        materialForm: "Block",
        materialGrade: "EN8",
        length: "100",
        width: "50",
        height: "25",
        ...emptyDims,
      })
    ).toEqual({ material_form: "Block", material_grade: "EN8" });
    expect(
      buildV2SizeCheckParams({
        materialForm: "Block",
        materialGrade: "EN8",
        length: "100",
        width: "50",
        height: "25",
        ...emptyDims,
      })
    ).toEqual({
      material_form: "Block",
      material_grade: "EN8",
      length: "100",
      width: "50",
      height: "25",
    });
  });

  it("tooling size dimensions are all optional", () => {
    const base = {
      toolId: "20",
      toolingSubtype: "Turning",
      toolingSubtypeOther: "",
      toolingRegrindable: "yes",
      toolingLength: "",
      toolingDiameter: "",
      toolingRadius: "",
    };
    expect(buildV2ToolingSizeCheckParams(base, "tooling Test")).toEqual({
      inventory_category: "Tooling",
      tool_id: "20",
      tooling_subtype: "Turning",
      tooling_regrindable: "true",
    });
    expect(
      buildV2ToolingSizeCheckParams(
        { ...base, toolingLength: "40", toolingRadius: "50", toolingDiameter: "30" },
        "tooling Test"
      )
    ).toEqual({
      inventory_category: "Tooling",
      tool_id: "20",
      tooling_subtype: "Turning",
      tooling_length: "40",
      tooling_diameter: "30",
      tooling_radius: "50",
      tooling_regrindable: "true",
    });
  });

  it("uses flat duplicate copy for non-group inventory", () => {
    expect(inventoryV2FlatDuplicateMessage()).toBe("This item already exists.");
    expect(rawMaterialGroupExistsHint("Round Bar")).toContain("Round Bar");
    expect(rawMaterialGroupExistsHint("Hollow Bar")).toContain("hollow bar");
  });
});
