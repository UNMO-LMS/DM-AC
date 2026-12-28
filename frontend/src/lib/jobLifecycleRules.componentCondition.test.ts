import { describe, it, expect } from "vitest";
import {
  getJobLifecycleRules,
  hasOnlyAssemblyOrRawMaterialBom,
  isAssemblyCategory,
  isRawMaterialCategory,
  isAssemblyOrRawMaterialCategory,
  isComponentAssemblyOrRawMaterial,
  isVendorSourcedSubcontractJob,
} from "./jobLifecycleRules";

describe("Job Lifecycle Rules - Component Condition Hiding", () => {
  describe("Category Detection Helpers", () => {
    it("correctly identifies Assembly categories", () => {
      expect(isAssemblyCategory("Assemblies Component")).toBe(true);
      expect(isAssemblyCategory("assemblies component")).toBe(true);
      expect(isAssemblyCategory("Assemblies")).toBe(true);
      expect(isAssemblyCategory("Assembly")).toBe(true);
      expect(isAssemblyCategory("Assembly Component")).toBe(true);
      expect(isAssemblyCategory("Sub-Assembly")).toBe(true);

      expect(isAssemblyCategory("Tooling")).toBe(false);
      expect(isAssemblyCategory("Consumables & Hardware")).toBe(false);
      expect(isAssemblyCategory("Raw Material")).toBe(false);
      expect(isAssemblyCategory(null)).toBe(false);
      expect(isAssemblyCategory(undefined)).toBe(false);
    });

    it("correctly identifies Raw Material categories", () => {
      expect(isRawMaterialCategory("Raw Material")).toBe(true);
      expect(isRawMaterialCategory("raw material")).toBe(true);
      expect(isRawMaterialCategory("Raw Materials")).toBe(true);
      expect(isRawMaterialCategory("Material")).toBe(true);

      expect(isRawMaterialCategory("Tooling")).toBe(false);
      expect(isRawMaterialCategory("Consumables & Hardware")).toBe(false);
      expect(isRawMaterialCategory("Assemblies Component")).toBe(false);
    });

    it("correctly identifies either Assembly or Raw Material", () => {
      expect(isAssemblyOrRawMaterialCategory("Assemblies Component")).toBe(true);
      expect(isAssemblyOrRawMaterialCategory("Raw Material")).toBe(true);
      expect(isAssemblyOrRawMaterialCategory("Tooling")).toBe(false);
      expect(isAssemblyOrRawMaterialCategory("Consumables & Hardware")).toBe(false);
    });

    it("resolves component category from component properties", () => {
      expect(
        isComponentAssemblyOrRawMaterial({
          inventoryCategory: "Assemblies Component",
        })
      ).toBe(true);
      expect(
        isComponentAssemblyOrRawMaterial({
          inventoryCategory: "Raw Material",
        })
      ).toBe(true);
      expect(
        isComponentAssemblyOrRawMaterial({
          itemCategory: "Raw Material",
        })
      ).toBe(true);
      expect(
        isComponentAssemblyOrRawMaterial({
          tags: ["Material"],
        })
      ).toBe(true);
      expect(
        isComponentAssemblyOrRawMaterial({
          tags: ["Tools"],
        })
      ).toBe(false);
      expect(
        isComponentAssemblyOrRawMaterial({
          inventoryCategory: "Tooling",
        })
      ).toBe(false);
      expect(
        isComponentAssemblyOrRawMaterial({
          inventoryCategory: "Consumables & Hardware",
        })
      ).toBe(false);
    });
  });

  describe("hasOnlyAssemblyOrRawMaterialBom", () => {
    it("returns true when BOM only contains Assemblies Component", () => {
      const components = [
        {
          componentItemId: 1,
          componentItemName: "Assembly 1",
          inventoryCategory: "Assemblies Component",
        },
      ];
      expect(hasOnlyAssemblyOrRawMaterialBom(components)).toBe(true);
    });

    it("returns true when BOM only contains Raw Material", () => {
      const components = [
        {
          componentItemId: 2,
          componentItemName: "Steel Bar",
          inventoryCategory: "Raw Material",
        },
      ];
      expect(hasOnlyAssemblyOrRawMaterialBom(components)).toBe(true);
    });

    it("returns true when BOM contains both Assemblies Component and Raw Material", () => {
      const components = [
        {
          componentItemId: 1,
          componentItemName: "Sub-Assembly A",
          inventoryCategory: "Assemblies Component",
        },
        {
          componentItemId: 2,
          componentItemName: "Steel Round Bar",
          inventoryCategory: "Raw Material",
        },
      ];
      expect(hasOnlyAssemblyOrRawMaterialBom(components)).toBe(true);
    });

    it("returns false when BOM contains Tooling", () => {
      const components = [
        {
          componentItemId: 1,
          componentItemName: "Sub-Assembly A",
          inventoryCategory: "Assemblies Component",
        },
        {
          componentItemId: 3,
          componentItemName: "End Mill 10mm",
          inventoryCategory: "Tooling",
        },
      ];
      expect(hasOnlyAssemblyOrRawMaterialBom(components)).toBe(false);
    });

    it("returns false when BOM contains Consumables & Hardware", () => {
      const components = [
        {
          componentItemId: 2,
          componentItemName: "Raw Plate",
          inventoryCategory: "Raw Material",
        },
        {
          componentItemId: 4,
          componentItemName: "M5 Bolt",
          inventoryCategory: "Consumables & Hardware",
        },
      ];
      expect(hasOnlyAssemblyOrRawMaterialBom(components)).toBe(false);
    });

    it("returns false when components list is empty and allocations are empty", () => {
      expect(hasOnlyAssemblyOrRawMaterialBom([], [])).toBe(false);
      expect(hasOnlyAssemblyOrRawMaterialBom(null, null)).toBe(false);
    });

    it("checks allocations fallback when component_breakdown is empty", () => {
      const allocations = [
        {
          itemId: 10,
          item: { inventory_category: "Assemblies Component" },
        },
      ];
      expect(hasOnlyAssemblyOrRawMaterialBom([], allocations)).toBe(true);
    });
  });

  describe("getJobLifecycleRules hideComponentCondition integration", () => {
    it("hides Component Condition when job BOM has only assembly components", () => {
      const job = {
        id: 501,
        status: "Active",
        component_breakdown: [
          {
            componentItemId: 11,
            componentItemName: "Gear Sub-Assembly",
            inventoryCategory: "Assemblies Component",
          },
        ],
      };

      const rules = getJobLifecycleRules(job);
      expect(rules.hideComponentCondition).toBe(true);
    });

    it("hides Component Condition when job BOM has only raw material", () => {
      const job = {
        id: 502,
        status: "Active",
        component_breakdown: [
          {
            componentItemId: 12,
            componentItemName: "Aluminum Block",
            inventoryCategory: "Raw Material",
          },
        ],
      };

      const rules = getJobLifecycleRules(job);
      expect(rules.hideComponentCondition).toBe(true);
    });

    it("hides Component Condition when job BOM has only assembly and raw material", () => {
      const job = {
        id: 503,
        status: "Active",
        component_breakdown: [
          {
            componentItemId: 11,
            componentItemName: "Gear Sub-Assembly",
            inventoryCategory: "Assemblies Component",
          },
          {
            componentItemId: 12,
            componentItemName: "Aluminum Block",
            inventoryCategory: "Raw Material",
          },
        ],
      };

      const rules = getJobLifecycleRules(job);
      expect(rules.hideComponentCondition).toBe(true);
    });

    it("does NOT hide Component Condition when job BOM has Tooling", () => {
      const job = {
        id: 504,
        status: "Active",
        component_breakdown: [
          {
            componentItemId: 11,
            componentItemName: "Gear Sub-Assembly",
            inventoryCategory: "Assemblies Component",
          },
          {
            componentItemId: 13,
            componentItemName: "CNC Drill Bit",
            inventoryCategory: "Tooling",
          },
        ],
      };

      const rules = getJobLifecycleRules(job);
      expect(rules.hideComponentCondition).toBe(false);
    });

    it("does NOT hide Component Condition when job BOM has Consumables & Hardware", () => {
      const job = {
        id: 505,
        status: "Active",
        component_breakdown: [
          {
            componentItemId: 12,
            componentItemName: "Aluminum Block",
            inventoryCategory: "Raw Material",
          },
          {
            componentItemId: 14,
            componentItemName: "Rivets Pack",
            inventoryCategory: "Consumables & Hardware",
          },
        ],
      };

      const rules = getJobLifecycleRules(job);
      expect(rules.hideComponentCondition).toBe(false);
    });

    it("still hides Component Condition for fully subcontracted and free issue jobs regardless of BOM", () => {
      const subconJob = {
        id: 506,
        is_fully_subcontracted: true,
        component_breakdown: [
          {
            componentItemId: 13,
            inventoryCategory: "Tooling",
          },
        ],
      };
      expect(getJobLifecycleRules(subconJob).hideComponentCondition).toBe(true);

      const freeIssueJob = {
        id: 507,
        sourceType: "free_issue" as const,
        component_breakdown: [
          {
            componentItemId: 13,
            inventoryCategory: "Tooling",
          },
        ],
      };
      expect(getJobLifecycleRules(freeIssueJob).hideComponentCondition).toBe(true);
    });
  });
});

describe("Vendor-sourced subcontract GRN mode", () => {
  it("treats a warehouse-reserved remainder subcontract job as vendor-sourced", () => {
    const job = {
      sourceType: "reserved_partial" as const,
      is_fully_subcontracted: false,
      subcontractMaterialProvided: false,
      job_notes:
        "2 units reserved from warehouse. 8 units to be subcontracted.\n\nThis job is fully subcontracted with no items sourced from the customer or company to the vendor — the vendor sources their own material.",
      units_completed_full_routing_sequence: 8,
      item: {
        is_subcontracted: true,
        fulfillment_mode: "PARTIAL_STOCK",
        reserve_qty: 2,
        quantity: 10,
      },
    };
    expect(isVendorSourcedSubcontractJob(job)).toBe(true);
    const rules = getJobLifecycleRules(job);
    expect(rules.isPureVendorSubcontract).toBe(true);
    expect(rules.hideBomTab).toBe(true);
  });

  it("keeps in-house remainder jobs on the warehouse BOM path", () => {
    const job = {
      sourceType: "reserved_partial" as const,
      subcontractMaterialProvided: false,
      job_notes: "2 units reserved from warehouse. 8 units to be produced internally.",
      item: {
        fulfillment_mode: "PARTIAL_STOCK",
        reserve_qty: 2,
        quantity: 10,
      },
    };
    expect(isVendorSourcedSubcontractJob(job)).toBe(false);
    expect(getJobLifecycleRules(job).hideBomTab).toBe(false);
  });

  it("does not treat company-supplied subcontract material as vendor-sourced", () => {
    expect(
      isVendorSourcedSubcontractJob({
        is_fully_subcontracted: true,
        subcontractMaterialProvided: true,
        job_notes: "Company material to vendor",
      })
    ).toBe(false);
  });
});
