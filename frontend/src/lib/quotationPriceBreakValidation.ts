import type { QuotationLineItem } from "../types/quotation.types";
import { resolvePriceBreakAmounts } from "./quotationMath";

function lineTitle(item: QuotationLineItem): string {
  return (item.item_title || "").trim() || "Untitled item";
}

/** First validation error for quotation line price breaks, or null if all tiers are valid. */
export function quotationPriceBreakValidationMessage(items: QuotationLineItem[]): string | null {
  for (const item of items) {
    const tiers = item.priceTiers;
    if (!tiers?.length) continue;
    for (let i = 0; i < tiers.length; i++) {
      const tier = tiers[i];
      const qty = Number(tier.minQty);
      if (!Number.isFinite(qty) || qty <= 0) {
        return `"${lineTitle(item)}": price break ${i + 1} quantity must be greater than zero.`;
      }
      const { unitPrice } = resolvePriceBreakAmounts(item, tier);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return `"${lineTitle(item)}": price break ${i + 1} unit price must be greater than zero.`;
      }
    }
  }
  return null;
}