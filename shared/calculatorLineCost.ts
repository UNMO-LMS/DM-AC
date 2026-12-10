/**
 * Single source of truth for calculator quotation / sales-order line costing.
 * Synced to backend/src/shared via scripts/sync-shared.js on build.
 */

export type CalculatorLineBreakdown = {
  setupCost?: number | null;
  firstOffCost?: number | null;
  unitRuntimeCost?: number | null;
  /**
   * BOM £ per one parent unit (sum of component price × qty_per_unit).
   * Use for legacy / linear BOM explosion.
   */
  bomCostPerUnit?: number | null;
  /**
   * Total BOM £ for the whole line quantity (formula / nesting — not bomPerUnit × qty).
   * When set, bomCostPerUnit must not be added again for the BOM portion.
   */
  bomCostTotal?: number | null;
  /**
   * Extra £/unit from the quotation "manual cost" field on add-row (QuotationItemsCanvas basePrice).
   * Not from BOM or routing; optional add-on per unit.
   */
  manualCostPerUnit?: number | null;
};

export function roundMoney2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/** Legacy BOM line: included components always price × quantity_per_unit (any inventory category). */
export function legacyBomUnitCostPerParent(
  unitPrice: number,
  quantityPerUnit: number,
  includeCostInBom: boolean
): number {
  if (!includeCostInBom) return 0;
  const price = Number(unitPrice) || 0;
  const qpu = Number(quantityPerUnit) || 0;
  return price * qpu;
}

/**
 * Unrounded line total before display rounding.
 * setup + firstOff are one-time; runtime and manual scale with qty.
 * BOM: either bomCostTotal (once) OR bomCostPerUnit × qty.
 */
export function computeCalculatorLineRawTotal(
  quantity: number,
  breakdown: CalculatorLineBreakdown
): number {
  const qty = Math.max(0, Number(quantity) || 0);
  const setup = Number(breakdown.setupCost) || 0;
  const firstOff = Number(breakdown.firstOffCost) || 0;
  const unitRuntime = Number(breakdown.unitRuntimeCost) || 0;
  const manual = Number(breakdown.manualCostPerUnit) || 0;
  const bomTotal =
    breakdown.bomCostTotal != null && Number.isFinite(Number(breakdown.bomCostTotal))
      ? Number(breakdown.bomCostTotal)
      : null;
  const bomPerUnit = Number(breakdown.bomCostPerUnit) || 0;

  const routingAndManual = (unitRuntime + manual) * qty;
  if (bomTotal != null) {
    return setup + firstOff + routingAndManual + bomTotal;
  }
  return setup + firstOff + routingAndManual + bomPerUnit * qty;
}

/**
 * Align calculator line amounts so that Unit Price (2dp) × Quantity strictly equals Total.
 * Rounds unit price to 2 decimal places first, then total = round(unitPrice * quantity).
 */
export function alignCalculatorLineAmounts(
  rawTotal: number,
  quantity: number
): { unitPrice: number; total: number } {
  const qty = Math.max(0, Number(quantity) || 0);
  const raw = Number(rawTotal) || 0;
  if (qty <= 0) return { unitPrice: 0, total: roundMoney2(raw) };
  const unitPrice = roundMoney2(raw / qty);
  const total = roundMoney2(unitPrice * qty);
  return { unitPrice, total };
}

export function computeCalculatorLineAmounts(
  quantity: number,
  breakdown: CalculatorLineBreakdown
): { unitPrice: number; total: number; rawTotal: number } {
  const rawTotal = computeCalculatorLineRawTotal(quantity, breakdown);
  const { unitPrice, total } = alignCalculatorLineAmounts(rawTotal, quantity);
  return { unitPrice, total, rawTotal };
}
