import { describe, expect, it } from "vitest";
import {
  buildLineMarkupDisplayByKey,
  computeInlineMarkupLineDisplay,
  distributeMarkupInPdfItems,
  formatItemCalculationExpression,
  roundMarkupMoney,
} from "./lineMarkupDisplay";

describe("computeInlineMarkupLineDisplay", () => {
  it("25.73 × 30 @ 50% matches PDF line subtotal and per-unit display", () => {
    const raw = roundMarkupMoney(25.73 * 30);
    expect(raw).toBe(771.9);
    const display = computeInlineMarkupLineDisplay(raw, 30, 50);
    expect(display.lineTotalAfterMarkup).toBe(1157.85);
    expect(display.unitAfterMarkup).toBe(38.6);
    expect(roundMarkupMoney(display.unitAfterMarkup * 30)).toBe(1158);
  });

  it("qty 1 with 0% markup has no markup inflation", () => {
    const display = computeInlineMarkupLineDisplay(83.33, 1, 0);
    expect(display.lineTotalAfterMarkup).toBe(83.33);
    expect(display.unitAfterMarkup).toBe(83.33);
  });

  it("handles unit prices with 3+ decimal places in raw total", () => {
    const raw = roundMarkupMoney(96.47 * 3);
    expect(raw).toBe(289.41);
    const display = computeInlineMarkupLineDisplay(raw, 3, 10);
    expect(display.lineTotalAfterMarkup).toBe(318.35);
    expect(display.unitAfterMarkup).toBe(106.12);
  });
});

describe("formatItemCalculationExpression", () => {
  it("formats footer with per-unit suffix when markup applies", () => {
    const text = formatItemCalculationExpression(25.73, 30, 771.9, 50);
    expect(text).toBe("25.73 × 30 + 50% = 1,157.85 · 1 qty = £38.60");
  });

  it("omits per-unit suffix when markup is 0%", () => {
    const text = formatItemCalculationExpression(10, 1, 10, 0);
    expect(text).toBe("10 × 1 = 10");
  });

  it("shows per-unit suffix when document markup display is passed at 0% line markup", () => {
    const text = formatItemCalculationExpression(32.98, 10, 329.8, 0, {
      lineTotalAfterMarkup: 329.8,
      unitAfterMarkup: 32.98,
    });
    expect(text).toBe("32.98 × 10 = 329.8 · 1 qty = £32.98");
  });
});

describe("global markup only (no line markup_pct)", () => {
  it("footer/PDF distribution matches for two lines at 10% document markup", () => {
    const entries = [
      { key: "a", price: 100, quantity: 1, rawSubtotal: 100, markup_pct: null as number | null },
      { key: "b", price: 200, quantity: 1, rawSubtotal: 200, markup_pct: null as number | null },
    ];
    const map = buildLineMarkupDisplayByKey(entries, 330);
    expect(map.get("a")).toEqual({ lineTotalAfterMarkup: 110, unitAfterMarkup: 110 });
    expect(map.get("b")).toEqual({ lineTotalAfterMarkup: 220, unitAfterMarkup: 220 });

    const distributed = distributeMarkupInPdfItems(
      [
        { price: 100, quantity: 1, subtotal: 100 },
        { price: 200, quantity: 1, subtotal: 200 },
      ],
      330
    );
    expect(distributed[0].subtotal).toBe(map.get("a")!.lineTotalAfterMarkup);
    expect(distributed[1].subtotal).toBe(map.get("b")!.lineTotalAfterMarkup);
  });
});
