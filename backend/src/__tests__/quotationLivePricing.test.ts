import { describe, expect, it } from "@jest/globals";
import { shouldLiveRecalculateCalculatorQuotationLines } from "../services/quotationItemCostService";

describe("shouldLiveRecalculateCalculatorQuotationLines", () => {
  it("draft without formula flag → live recalc allowed", () => {
    expect(
      shouldLiveRecalculateCalculatorQuotationLines({
        status: "Draft",
        use_material_formula_pricing: false,
      })
    ).toBe(true);
  });

  it("open quotes follow live catalog; terminal statuses keep stored totals", () => {
    for (const status of ["Sent", "Ready", "Pending", "Partially Won", "Draft"]) {
      expect(
        shouldLiveRecalculateCalculatorQuotationLines({
          status,
          use_material_formula_pricing: false,
        })
      ).toBe(true);
    }
    for (const status of ["Won", "Lost", "Completed", "Rejected"]) {
      expect(
        shouldLiveRecalculateCalculatorQuotationLines({
          status,
          use_material_formula_pricing: false,
        })
      ).toBe(false);
    }
  });

  it("formula pricing flag → never live-reprice on GET", () => {
    expect(
      shouldLiveRecalculateCalculatorQuotationLines({
        status: "Draft",
        use_material_formula_pricing: true,
      })
    ).toBe(false);
  });
});
