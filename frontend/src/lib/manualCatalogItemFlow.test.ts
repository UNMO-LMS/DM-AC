import { describe, expect, it } from "vitest";
import { isTemporaryQuotationLine, isTemporarySalesOrderLine } from "./manualCatalogItemFlow";
import { isTemporaryQuotationCanvasLine } from "./quotationCatalogLine";

describe("isTemporarySalesOrderLine / canvas", () => {
  it("does not treat Active catalog + sticky temporary pricing_mode as temporary", () => {
    expect(
      isTemporarySalesOrderLine({
        itemId: 1450,
        pricing_mode: "temporary",
        item: { status: "Active" },
      })
    ).toBe(false);
    expect(
      isTemporaryQuotationCanvasLine({
        key: "1",
        item_title: "TemporaryBatteryItem",
        itemId: 1450,
        quantity: 1,
        price: 10,
        total: 10,
        pricingMode: "temporary",
        isTemporary: true,
        item: { status: "Active" } as any,
      } as any)
    ).toBe(false);
  });

  it("keeps Draft catalog items temporary", () => {
    expect(
      isTemporarySalesOrderLine({
        itemId: 99,
        pricing_mode: "temporary",
        item: { status: "Draft" },
      })
    ).toBe(true);
  });
});

describe("isTemporaryQuotationLine", () => {
  it("treats manual lines linked to Active catalog items as permanent", () => {
    expect(
      isTemporaryQuotationLine({
        itemId: 42,
        pricing_mode: "manual",
        item: { status: "Active" },
        isWon: true,
      })
    ).toBe(false);
  });

  it("still flags Draft catalog items as temporary", () => {
    expect(
      isTemporaryQuotationLine({
        itemId: 42,
        pricing_mode: "manual",
        item: { status: "Draft" },
        isWon: true,
      })
    ).toBe(true);
  });

  it("flags lines with no catalog link as temporary", () => {
    expect(
      isTemporaryQuotationLine({
        itemId: null,
        pricing_mode: "manual",
        isWon: true,
      })
    ).toBe(true);
  });

  it("does not treat unwon lines as temporary for materialize prompts", () => {
    expect(
      isTemporaryQuotationLine({
        itemId: 42,
        pricing_mode: "manual",
        item: { status: "Draft" },
        isWon: false,
      })
    ).toBe(false);
  });

  it("does not treat lines without explicit isWon true as temporary", () => {
    expect(
      isTemporaryQuotationLine({
        itemId: 42,
        pricing_mode: "manual",
        item: { status: "Draft" },
      })
    ).toBe(false);
  });
});
