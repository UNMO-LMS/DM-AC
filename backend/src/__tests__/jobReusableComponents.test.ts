import {
  isJobReusableEligible,
  isJobDestructionEligible,
  isReportableBreakageItem,
  isToolingCategory,
  isRawMaterialCategory,
  isConsumablesHardware,
} from "../constants/inventoryCategories";

describe("Job Component Condition Eligibility", () => {
  describe("isJobReusableEligible", () => {
    it("returns true for Tooling when Reusable = Yes (tooling_regrindable: true)", () => {
      expect(
        isJobReusableEligible({
          inventory_category: "Tooling",
          tooling_regrindable: true,
        })
      ).toBe(true);
    });

    it("returns false for Tooling when Reusable = No (tooling_regrindable: false)", () => {
      expect(
        isJobReusableEligible({
          inventory_category: "Tooling",
          tooling_regrindable: false,
        })
      ).toBe(false);
    });

    it("returns true for Consumables & Hardware when Reorder = Yes (consumables_reorderable: true or default true)", () => {
      expect(
        isJobReusableEligible({
          inventory_category: "Consumables & Hardware",
          consumables_reorderable: true,
        })
      ).toBe(true);

      // Default (not explicitly set to false) is also reorderable
      expect(
        isJobReusableEligible({
          inventory_category: "Consumables & Hardware",
        })
      ).toBe(true);
    });

    it("returns false for Consumables & Hardware when Reorder = No (consumables_reorderable: false)", () => {
      expect(
        isJobReusableEligible({
          inventory_category: "Consumables & Hardware",
          consumables_reorderable: false,
        })
      ).toBe(false);
    });

    it("returns false for Raw Material regardless of flags", () => {
      expect(
        isJobReusableEligible({
          inventory_category: "Raw Material",
          tooling_regrindable: true,
          consumables_reorderable: true,
        })
      ).toBe(false);
    });

    it("returns false for Assemblies Component", () => {
      expect(
        isJobReusableEligible({
          inventory_category: "Assemblies Component",
          tooling_regrindable: true,
        })
      ).toBe(false);
    });

    it("returns false for null/undefined", () => {
      expect(isJobReusableEligible(null)).toBe(false);
      expect(isJobReusableEligible(undefined)).toBe(false);
    });
  });

  describe("isJobDestructionEligible", () => {
    it("returns true for Tooling category", () => {
      expect(
        isJobDestructionEligible({
          inventory_category: "Tooling",
        })
      ).toBe(true);
    });

    it("returns true for Consumables & Hardware", () => {
      expect(
        isJobDestructionEligible({
          inventory_category: "Consumables & Hardware",
        })
      ).toBe(true);
    });

    it("returns false for Raw Material", () => {
      expect(
        isJobDestructionEligible({
          inventory_category: "Raw Material",
        })
      ).toBe(false);
    });

    it("returns false for Assemblies Component", () => {
      expect(
        isJobDestructionEligible({
          inventory_category: "Assemblies Component",
        })
      ).toBe(false);
    });

    it("returns false for null/undefined", () => {
      expect(isJobDestructionEligible(null)).toBe(false);
      expect(isJobDestructionEligible(undefined)).toBe(false);
    });
  });

  describe("isReportableBreakageItem", () => {
    it("returns true for Tooling", () => {
      expect(
        isReportableBreakageItem({
          inventory_category: "Tooling",
        })
      ).toBe(true);
    });

    it("returns true for Consumables & Hardware", () => {
      expect(
        isReportableBreakageItem({
          inventory_category: "Consumables & Hardware",
        })
      ).toBe(true);
    });

    it("returns false for Raw Material", () => {
      expect(
        isReportableBreakageItem({
          inventory_category: "Raw Material",
        })
      ).toBe(false);
    });

    it("returns false for Assemblies Component", () => {
      expect(
        isReportableBreakageItem({
          inventory_category: "Assemblies Component",
        })
      ).toBe(false);
    });

    it("falls back to tags when category is not set", () => {
      expect(isReportableBreakageItem({}, ["Drill Tool"])).toBe(true);
      expect(isReportableBreakageItem({}, ["Screws Hardware"])).toBe(true);
      expect(isReportableBreakageItem({}, ["Steel Sheet"])).toBe(false);
    });
  });
});
