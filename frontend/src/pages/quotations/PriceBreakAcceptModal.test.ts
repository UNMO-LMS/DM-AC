import { describe, expect, it } from "vitest";
import {
  actualOptionKey,
  applyAcceptedPriceBreaks,
  buildSelectedTierIndexes,
  initialPriceBreakSelection,
  togglePriceBreakSelection,
} from "./PriceBreakAcceptModal";
import type { QuotationLineItem } from "../../types/quotation.types";

const baseLine = (): QuotationLineItem => ({
  key: "line-a",
  item_title: "Battery",
  item_subtitle: "Spec",
  itemId: 1,
  is_subcontracted: false,
  vendor_id: null,
  quantity: 10,
  price: 32.98,
  total: 329.8,
  quotationItemId: 100,
  priceTiers: [
    { minQty: 1, unitPrice: 35.42 },
    { minQty: 7, unitPrice: 33.1 },
    { minQty: 10, unitPrice: 32.98 },
  ],
});

describe("applyAcceptedPriceBreaks", () => {
  it("leaves lines unchanged when no selection for that key", () => {
    const other: QuotationLineItem = {
      ...baseLine(),
      key: "line-b",
      item_title: "Widget",
      quotationItemId: 101,
      priceTiers: undefined,
      quantity: 5,
      price: 10,
      total: 50,
    };
    const items = [baseLine(), other];
    const next = applyAcceptedPriceBreaks(items, { "line-a": [2] });
    expect(next).toHaveLength(2);
    expect(next[1]).toEqual(other);
  });

  it("splits multiple selected tiers into separate quotation lines", () => {
    const items = [baseLine()];
    const next = applyAcceptedPriceBreaks(items, { "line-a": [1, 2] });
    expect(next).toHaveLength(2);
    expect(next[0].quantity).toBe(7);
    expect(next[0].priceTiers).toEqual([]);
    expect(next[0].quotationItemId).toBe(100);
    expect(next[1].quantity).toBe(10);
    expect(next[1].priceTiers).toEqual([]);
    expect(next[1].quotationItemId).toBeNull();
    expect(next[0].key).toBe("line-a");
    expect(next[1].key).not.toBe("line-a");
  });

  it("updates a single selected tier on the same line", () => {
    const items = [baseLine()];
    const next = applyAcceptedPriceBreaks(items, { "line-a": [0] });
    expect(next).toHaveLength(1);
    expect(next[0].quantity).toBe(1);
    expect(next[0].quotationItemId).toBe(100);
  });

  it("defaults selection to quoted line quantity per item", () => {
    const items = [baseLine()];
    const sel = initialPriceBreakSelection(items);
    expect(sel[actualOptionKey("line-a")]).toBe(true);
    expect(buildSelectedTierIndexes(sel)).toEqual({});
  });

  it("tier toggle clears actual option for that line", () => {
    let sel = initialPriceBreakSelection([baseLine()]);
    sel = togglePriceBreakSelection(sel, "line-a:1");
    expect(sel[actualOptionKey("line-a")]).toBe(false);
    expect(sel["line-a:1"]).toBe(true);
    expect(buildSelectedTierIndexes(sel)).toEqual({ "line-a": [1] });
  });
});
