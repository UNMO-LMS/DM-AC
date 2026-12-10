import { describe, expect, it } from "@jest/globals";
import { quotationLineLivePricingFrozen } from "../shared/quotationLineWon";

describe("quotationLineLivePricingFrozen", () => {
  it("freezes every line when quotation is won", () => {
    expect(quotationLineLivePricingFrozen("won", { isWon: false })).toBe(true);
    expect(quotationLineLivePricingFrozen("won", { isWon: true })).toBe(true);
  });

  it("freezes only accepted lines when partially won", () => {
    expect(quotationLineLivePricingFrozen("partially won", { isWon: true })).toBe(true);
    expect(quotationLineLivePricingFrozen("partially won", { isWon: false })).toBe(false);
  });

  it("draft lines follow live catalog costs", () => {
    expect(quotationLineLivePricingFrozen("draft", { isWon: false })).toBe(false);
  });
});