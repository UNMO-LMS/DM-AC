import { describe, expect, it } from "vitest";
import {
  formatCustomerFacingLineNotes,
  isTemporaryCatalogBoilerplate,
  isTemporaryCustomerLineRow,
  sanitizeQuotationLineSubtitle,
  shouldOmitTemporaryCatalogBoilerplate,
  stripTemporaryCatalogBoilerplate,
  TEMPORARY_CATALOG_ITEM_DESCRIPTION,
} from "./temporaryCatalogItemNotes";

describe("temporaryCatalogItemNotes", () => {
  it("detects boilerplate case-insensitively", () => {
    expect(isTemporaryCatalogBoilerplate(TEMPORARY_CATALOG_ITEM_DESCRIPTION)).toBe(true);
    expect(isTemporaryCatalogBoilerplate(TEMPORARY_CATALOG_ITEM_DESCRIPTION.toUpperCase())).toBe(true);
    expect(isTemporaryCatalogBoilerplate("Custom note")).toBe(false);
  });

  it("omits boilerplate for Draft and Active catalog items alike", () => {
    expect(shouldOmitTemporaryCatalogBoilerplate("Active", TEMPORARY_CATALOG_ITEM_DESCRIPTION)).toBe(
      true
    );
    expect(shouldOmitTemporaryCatalogBoilerplate("Draft", TEMPORARY_CATALOG_ITEM_DESCRIPTION)).toBe(
      true
    );
    expect(shouldOmitTemporaryCatalogBoilerplate(null, TEMPORARY_CATALOG_ITEM_DESCRIPTION)).toBe(true);
  });

  it("sanitizes Draft temporary boilerplate from quotation line subtitles", () => {
    expect(sanitizeQuotationLineSubtitle(TEMPORARY_CATALOG_ITEM_DESCRIPTION, "Draft")).toBe("");
  });

  it("sanitizes Active temporary boilerplate from quotation line subtitles", () => {
    expect(sanitizeQuotationLineSubtitle(TEMPORARY_CATALOG_ITEM_DESCRIPTION, "Active")).toBe("");
    expect(stripTemporaryCatalogBoilerplate(TEMPORARY_CATALOG_ITEM_DESCRIPTION)).toBe("");
  });

  it("keeps user-written descriptions including similar wording", () => {
    const similar =
      "Temporary item created from a manual quotation or sales order line — with extra notes";
    expect(sanitizeQuotationLineSubtitle(similar, "Draft")).toBe(similar);
    expect(sanitizeQuotationLineSubtitle("Real machining spec for flange", "Active")).toBe(
      "Real machining spec for flange"
    );
    expect(
      sanitizeQuotationLineSubtitle("Customer wants temporary finish until coating", "Draft")
    ).toBe("Customer wants temporary finish until coating");
  });

  it("treats pricingMode temporary lines like other temporary rows for notes", () => {
    expect(
      formatCustomerFacingLineNotes(
        { pricingMode: "temporary", itemId: null },
        "User line note only"
      )
    ).toBe("User line note only");
    expect(
      sanitizeQuotationLineSubtitle(TEMPORARY_CATALOG_ITEM_DESCRIPTION, "Draft")
    ).toBe("");
  });

  it("formats customer-facing line notes from user input only", () => {
    expect(
      formatCustomerFacingLineNotes({ pricing_mode: "manual", itemId: 5 }, "Customer detail")
    ).toBe("Customer detail");
    expect(
      formatCustomerFacingLineNotes({ itemId: 10, item: { status: "Active" } }, "Only this")
    ).toBe("Only this");
    expect(isTemporaryCustomerLineRow({ itemId: 3, item: { status: "Draft" } })).toBe(true);
  });
});
