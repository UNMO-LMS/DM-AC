import type { AdditionalCost, ItemCostResponse, LinePricingInput, QuotationLineItem } from "../types/quotation.types";
import { inferPricingMode, resolveLineUnitPrice } from "../types/quotation.types";
import {
  alignCalculatorLineAmounts,
  computeCalculatorLineRawTotal,
  roundMoney2,
} from "./calculatorLineCost";
import {
  formatItemCalculationExpression,
  formatPerUnitAfterMarkupSuffix,
  computeInlineMarkupLineDisplay,
  type LineMarkupDisplay,
} from "./lineMarkupDisplay";
import {
  normalizeShippingCostMode,
  resolveShippingTotal,
  type ShippingCostMode,
} from "./shippingCostMode";
import {
  normalizeCertificationCostMode,
  resolveCertificationTotal,
  type CertificationCostMode,
} from "./certificationCostMode";

export const TAX_RATE = 0.2;

export type CalculatorCostBreakdown = {
  setupCost?: number | null;
  firstOffCost?: number | null;
  unitRuntimeCost?: number | null;
  unitBomCost?: number | null;
  /** Extra per-unit amount added on top of BOM/routing (manual cost field on add row). */
  manualCostPerUnit?: number | null;
};

export type PriceBreakTierLike = {
  minQty?: number | null;
  unitPrice?: number | null;
  leadTime?: string | null;
  /** When true, keep the edited unit price instead of recomputing from setup/runtime/BOM. */
  unitPriceLocked?: boolean | null;
};

/** Fixed setup + first-off + per-unit (runtime + BOM + manual) × qty. Setup is never × qty. */
export function computeCalculatorLineTotal(qty: number, breakdown: CalculatorCostBreakdown): number {
  return computeCalculatorLineRawTotal(qty, {
    setupCost: breakdown.setupCost,
    firstOffCost: breakdown.firstOffCost,
    unitRuntimeCost: breakdown.unitRuntimeCost,
    bomCostPerUnit: breakdown.unitBomCost,
    manualCostPerUnit: breakdown.manualCostPerUnit,
  });
}

/** Round GBP to 2dp. */
export function roundMoney(n?: number | null): number {
  return roundMoney2(n ?? 0);
}

/** @deprecated Calculator lines use alignCalculatorLineAmounts (total-first). */
export function alignDisplayedLineAmounts(
  rawTotal: number,
  qty: number
): { unitPrice: number; total: number } {
  return alignCalculatorLineAmounts(rawTotal, qty);
}

/** Total-first alignment (shared with backend). */
export function alignLineTotalFromFullPrecision(
  rawTotal: number,
  qty: number
): { unitPrice: number; total: number } {
  return alignCalculatorLineAmounts(rawTotal, qty);
}

/**
 * Price-break unit + total for a tier qty.
 * Calculator lines with a cost breakdown always amortize setup over the break qty
 * (same rule as the main line — unit price is not manually editable).
 * Manual / subcontract lines may lock a custom unit via unitPriceLocked.
 */
export function resolvePriceBreakAmounts(
  item: LinePricingInput,
  tier: PriceBreakTierLike
): { unitPrice: number; total: number } {
  const qty = Math.max(1, Math.floor(Number(tier.minQty) || 1));
  const storedUnit = Number(tier.unitPrice);
  const isCalculator = inferPricingMode(item) === "calculator" && lineHasCalculatorBreakdown(item);

  if (isCalculator) {
    const raw = computeCalculatorLineTotal(qty, calculatorBreakdownFromLine(item));
    return alignCalculatorLineAmounts(raw, qty);
  }

  const locked =
    Boolean(tier.unitPriceLocked) && Number.isFinite(storedUnit) && storedUnit >= 0;

  if (locked) {
    const unit = roundMoney(storedUnit);
    return { unitPrice: unit, total: roundMoney(unit * qty) };
  }

  const lineUnit = resolveLineUnitPrice(item);
  const unit = roundMoney(Number.isFinite(storedUnit) && storedUnit > 0 ? storedUnit : lineUnit);
  return { unitPrice: unit, total: roundMoney(unit * qty) };
}

/** Refresh unlocked tier unit prices from the line cost breakdown / formula. */
export function refreshPriceTierUnitPrices(item: QuotationLineItem): QuotationLineItem {
  const tiers = item.priceTiers;
  if (!tiers?.length) return item;
  const isCalculator =
    inferPricingMode(item) === "calculator" && lineHasCalculatorBreakdown(item);
  let changed = false;
  const next = tiers.map((tier) => {
    // Calculator tiers always follow the formula (never keep a manual lock).
    if (!isCalculator && tier.unitPriceLocked) return tier;
    const { unitPrice } = resolvePriceBreakAmounts(item, {
      ...tier,
      unitPriceLocked: isCalculator ? false : tier.unitPriceLocked,
    });
    const clearLock = isCalculator && tier.unitPriceLocked;
    if (roundMoney(Number(tier.unitPrice) || 0) === unitPrice && !clearLock) return tier;
    changed = true;
    return {
      ...tier,
      unitPrice,
      ...(isCalculator ? { unitPriceLocked: false } : null),
    };
  });
  return changed ? { ...item, priceTiers: next } : item;
}

export function lineFieldsFromItemCost(
  cost: ItemCostResponse,
  quantity: number,
  manualCostPerUnit = 0
): Pick<
  QuotationLineItem,
  | "setupCost"
  | "firstOffCost"
  | "unitRuntimeCost"
  | "unitBomCost"
  | "manualCostPerUnit"
  | "price"
  | "total"
> {
  const breakdown: CalculatorCostBreakdown = {
    setupCost: Number(cost.setupCost) || 0,
    firstOffCost: Number(cost.firstOffCost) || 0,
    unitRuntimeCost: Number(cost.unitRuntimeCost) || 0,
    unitBomCost: Number(cost.unitBomCost) || 0,
    manualCostPerUnit: Number(manualCostPerUnit) || 0,
  };
  const qty = Math.max(1, Number(quantity) || 1);
  const raw =
    Number(cost.totalCost) > 0
      ? Number(cost.totalCost)
      : computeCalculatorLineTotal(qty, breakdown);
  const aligned = alignCalculatorLineAmounts(raw, qty);
  return {
    setupCost: roundMoney(breakdown.setupCost),
    firstOffCost: roundMoney(breakdown.firstOffCost ?? 0),
    unitRuntimeCost: roundMoney(breakdown.unitRuntimeCost),
    unitBomCost: breakdown.unitBomCost,
    manualCostPerUnit,
    total: aligned.total,
    price: aligned.unitPrice,
  };
}

export function calculatorBreakdownFromItemCost(cost: ItemCostResponse): CalculatorCostBreakdown {
  return {
    setupCost: Number(cost.setupCost) || 0,
    firstOffCost: Number(cost.firstOffCost) || 0,
    unitRuntimeCost: Number(cost.unitRuntimeCost) || 0,
    unitBomCost: Number(cost.unitBomCost) || 0,
  };
}

/** Amortized calculator unit price for display (setup ÷ qty + per-unit runtime/BOM/manual). */
export function calculatorAmortizedUnitPrice(
  qty: number,
  breakdown: CalculatorCostBreakdown
): number {
  const q = Math.max(1, Number(qty) || 1);
  const setup = Number(breakdown.setupCost) || 0;
  const firstOff = Number(breakdown.firstOffCost) || 0;
  const unitRuntime = Number(breakdown.unitRuntimeCost) || 0;
  const unitBom = Number(breakdown.unitBomCost) || 0;
  const manual = Number(breakdown.manualCostPerUnit) || 0;
  return setup / q + firstOff / q + unitRuntime + unitBom + manual;
}

export function calculatorBreakdownFromLine(item: LinePricingInput): CalculatorCostBreakdown {
  return {
    setupCost: item.setupCost,
    firstOffCost: item.firstOffCost,
    unitRuntimeCost: item.unitRuntimeCost,
    unitBomCost: item.unitBomCost,
    manualCostPerUnit: item.manualCostPerUnit,
  };
}

export function lineHasCalculatorBreakdown(item: LinePricingInput): boolean {
  return (
    item.setupCost != null ||
    item.unitRuntimeCost != null ||
    item.unitBomCost != null ||
    item.firstOffCost != null
  );
}

/** Raw line total before markup — respects setup/runtime/BOM for calculator lines. */
export function resolveLineRawTotal(item: LinePricingInput): number {
  const mode = inferPricingMode(item);
  const qty = Number(item.quantity) || 0;
  const unit = roundMoney(Number(item.price) || 0);
  if (mode === "calculator" && lineHasCalculatorBreakdown(item)) {
    const raw = computeCalculatorLineTotal(qty, calculatorBreakdownFromLine(item));
    const aligned = alignCalculatorLineAmounts(raw, qty).total;
    if (unit > 0 && Math.abs(aligned - unit * qty) > 0.05) {
      return roundMoney(unit * qty);
    }
    return aligned;
  }
  if (unit > 0 && qty > 0) return roundMoney(unit * qty);
  const storedTotal = Number(item.total);
  if (storedTotal > 0) return roundMoney(storedTotal);
  return 0;
}

export type CalculatorLineSyncOptions = {
  /** @deprecated Total-first alignment applies to all calculator lines. */
  materialFormulaPricing?: boolean;
};

/** Recompute price/total on a calculator line after qty or breakdown changes. */
export function syncCalculatorLineTotals(
  item: QuotationLineItem,
  _opts?: CalculatorLineSyncOptions
): QuotationLineItem {
  const qty = Number(item.quantity) || 0;
  if (inferPricingMode(item) === "calculator" && lineHasCalculatorBreakdown(item)) {
    const raw = computeCalculatorLineTotal(qty, calculatorBreakdownFromLine(item));
    const aligned = alignCalculatorLineAmounts(raw, qty);
    return refreshPriceTierUnitPrices({
      ...item,
      total: aligned.total,
      price: aligned.unitPrice,
    });
  }
  const catalogId = Number(item.itemId ?? 0);
  if (inferPricingMode(item) === "calculator" && catalogId > 0) {
    // Breakdown not loaded yet — avoid unit×qty until item-cost API fills setup/runtime/BOM.
    return refreshPriceTierUnitPrices(item);
  }
  const unit = roundMoney(Number(item.price) || 0);
  return refreshPriceTierUnitPrices({ ...item, price: unit, total: roundMoney(unit * qty) });
}

export type DiscountType = "amount" | "percent";

/** Max discount percent allowed (100% → £0 line subtotal contribution). */
export const MAX_DISCOUNT_PERCENT = 100;

/** Resolve user-entered discount (GBP or %) against a subtotal base into a GBP amount. */
export function resolveDiscountAmount(
  base: number,
  type: DiscountType | string | null | undefined,
  value: number | string | null | undefined
): number {
  const v = Math.max(0, Number(value) || 0);
  if (v <= 0) return 0;
  const b = Math.max(0, Number(base) || 0);
  if (String(type || "amount").toLowerCase() === "percent") {
    const pct = Math.min(MAX_DISCOUNT_PERCENT, v);
    return Math.round(b * (pct / 100) * 100) / 100;
  }
  // Amount discounts cannot exceed the base (equivalent to 100%).
  return Math.round(Math.min(v, b) * 100) / 100;
}

export interface QuotationFinancials {
  itemsSubtotal: number;
  additionalTotal: number;
  totalBeforeMarkup: number;
  markupPct: number;
  markupAmount: number;
  subtotalWithMarkup: number;
  includeTax: boolean;
  tax: number;
  /** Taxable base used for VAT: subtotal (+ shipping + cert − discount). */
  taxableBase: number;
  grandTotal: number;
  totalShipping: number;
  totalCertification: number;
  finalTotal: number;
}

interface LineMarkupLike {
  quantity?: number;
  price?: number;
  total?: number;
  markup_pct?: number | null;
}

function resolveLineMarkup(item: LineMarkupLike, fallbackPct: number): number {
  const raw = (item as any).markup_pct ?? (item as any).markupPct ?? (item as any).markup_percent;
  if (raw !== undefined && raw !== null && raw !== "") {
    const explicit = Number(raw);
    if (Number.isFinite(explicit) && explicit >= 0) return explicit;
  }
  return Number(fallbackPct) || 0;
}

export interface QuotationFinancialExtras {
  shippingCost?: number;
  shippingCostMode?: ShippingCostMode;
  certificationCharge?: number;
  certificationCostMode?: CertificationCostMode;
  /** Resolved GBP discount already subtracted from the taxable base. */
  discountAmount?: number;
}

/**
 * Single source of truth for quotation totals — mirrors the legacy
 * `computeQuotationFinancials`: markup applies to (items + additional costs),
 * and tax (20%) applies to (markup-inclusive subtotal + shipping + certification − discount)
 * when enabled.
 */
export function computeQuotationFinancials(
  items: QuotationLineItem[],
  additionalCosts: AdditionalCost[],
  markupPct: number,
  includeTax: boolean,
  extras?: QuotationFinancialExtras
): QuotationFinancials {
  const itemsSubtotal = items.reduce((sum, i) => sum + resolveLineRawTotal(i), 0);
  const additionalTotal = additionalCosts.reduce((s, a) => s + (Number(a.amount) || 0), 0);
  const totalBeforeMarkup = itemsSubtotal + additionalTotal;
  const fallbackPct = Number(markupPct) || 0;
  const lineMarkupAmount = items.reduce((sum, item) => {
    const totalBeforeLineMarkup = resolveLineRawTotal(item);
    const pct = resolveLineMarkup(item, fallbackPct);
    return sum + totalBeforeLineMarkup * (pct / 100);
  }, 0);
  const markupAmount = lineMarkupAmount + additionalTotal * (fallbackPct / 100);
  const subtotalWithMarkup = totalBeforeMarkup + markupAmount;
  const lineCount = (items || []).length;
  const shippingRate = Math.max(0, Number(extras?.shippingCost) || 0);
  const certRate = Math.max(0, Number(extras?.certificationCharge) || 0);
  const shipMode = normalizeShippingCostMode(extras?.shippingCostMode);
  const totalShipping = resolveShippingTotal(shippingRate, lineCount, shipMode);
  const certMode = normalizeCertificationCostMode(extras?.certificationCostMode);
  const totalCertification = resolveCertificationTotal(certRate, lineCount, certMode);
  const discount = Math.max(0, Number(extras?.discountAmount) || 0);
  const taxableBase = Math.max(0, subtotalWithMarkup + totalShipping + totalCertification - discount);
  const tax = includeTax ? taxableBase * TAX_RATE : 0;
  const grandTotal = subtotalWithMarkup + tax;
  // Same floor as Summary UI — never persist a negative total when discount exceeds base.
  const finalTotal = taxableBase + tax;
  return {
    itemsSubtotal,
    additionalTotal,
    totalBeforeMarkup,
    markupPct: fallbackPct,
    markupAmount,
    subtotalWithMarkup,
    includeTax,
    tax,
    taxableBase,
    grandTotal,
    totalShipping,
    totalCertification,
    finalTotal,
  };
}

export const getCurrencySymbol = (currency?: string): string => {
  if (!currency) return "£";
  const upper = String(currency).trim().toUpperCase();
  if (upper === "GBP" || upper === "£") return "£";
  if (upper === "USD" || upper === "$") return "$";
  if (upper === "CAD") return "CA$";
  if (upper === "AUD") return "AU$";
  if (upper === "EUR" || upper === "€") return "€";
  return "£";
};

export const formatMoney = (n: number, currency = "GBP"): string => {
  const sym = getCurrencySymbol(currency);
  return `${sym}${(Number(n) || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatCalcOperand = (n: number): string =>
  (Number(n) || 0).toLocaleString("en-GB", { maximumFractionDigits: 2 });

/** e.g. 20.74 x 1 = 20.74 · with markup: 20.74 x 1 + 15% = 23.85 · 1 qty = £23.85 */
export const formatItemCalculation = (
  price: number,
  quantity: number,
  total: number,
  markupPct = 0,
  display?: LineMarkupDisplay
): string =>
  formatItemCalculationExpression(price, quantity, total, markupPct, display);

export type { LineMarkupDisplay };

/** Calculator line: show formula when setup/first-off exist; else avg unit × qty. */
export function formatCalculatorItemCalculation(
  item: QuotationLineItem,
  markupPct = 0,
  display?: LineMarkupDisplay
): string {
  const qty = Number(item.quantity) || 0;
  const total = resolveLineRawTotal(item);
  const unit = qty > 0 ? roundMoney(total / qty) : roundMoney(Number(item.price) || 0);
  const pct = Number(markupPct) || 0;
  const appendMarkup = (base: string, rawLineTotal: number) => {
    if (pct <= 0 && !display) {
      return base;
    }
    const resolved =
      display ?? computeInlineMarkupLineDisplay(rawLineTotal, qty, pct);
    if (pct > 0) {
      return `${base} + ${formatCalcOperand(pct)}% = ${formatCalcOperand(resolved.lineTotalAfterMarkup)}${formatPerUnitAfterMarkupSuffix(resolved.unitAfterMarkup)}`;
    }
    return `${base} = ${formatCalcOperand(resolved.lineTotalAfterMarkup)}${formatPerUnitAfterMarkupSuffix(resolved.unitAfterMarkup)}`;
  };
  if (inferPricingMode(item) === "calculator" && lineHasCalculatorBreakdown(item)) {
    const b = calculatorBreakdownFromLine(item);
    const setup = Number(b.setupCost) || 0;
    const firstOff = Number(b.firstOffCost) || 0;
    const perUnit =
      (Number(b.unitRuntimeCost) || 0) +
      (Number(b.unitBomCost) || 0) +
      (Number(b.manualCostPerUnit) || 0);
    if (setup > 0 || firstOff > 0) {
      const fixed = roundMoney(setup + firstOff);
      const variable = roundMoney(perUnit * qty);
      const rawLineTotal = roundMoney(fixed + variable);
      const base = `${formatCalcOperand(fixed)} + ${formatCalcOperand(perUnit)} x ${formatCalcOperand(qty)} = ${formatCalcOperand(rawLineTotal)}`;
      return appendMarkup(base, rawLineTotal);
    }
  }
  return formatItemCalculation(unit, qty, total, markupPct, display);
}
