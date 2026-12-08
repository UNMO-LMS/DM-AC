/**
 * Keep Sales Order / Quotation "Sub-Contract" pricing mode aligned with
 * the is_subcontracted flag. Historically pricing_mode could be "subcon"
 * while is_subcontracted stayed false, so jobs were created as normal manufacture.
 */

export type PricingModeValue = "calculator" | "manual" | "subcon" | "temporary" | null;

export function normalizePricingMode(raw: unknown): PricingModeValue {
  const mode = String(raw ?? "").toLowerCase().trim();
  if (mode === "manual" || mode === "subcon" || mode === "calculator" || mode === "temporary") {
    return mode;
  }
  return null;
}

/** True when the line is (or must be treated as) fully subcontracted. */
export function isLineSubcontracted(input: {
  is_subcontracted?: boolean | null;
  pricing_mode?: string | null;
  pricingMode?: string | null;
  item_type?: string | null;
}): boolean {
  const mode = normalizePricingMode(input.pricing_mode ?? input.pricingMode);
  if (mode === "subcon") return true;
  if (input.is_subcontracted === true) return true;
  if (String(input.item_type || "") === "Buy/Outsource (Subcontract)") return true;
  return false;
}

/**
 * Resolve flags for persistence: subcon mode always sets is_subcontracted,
 * and a true is_subcontracted flag always persists pricing_mode "subcon".
 */
export function resolveSubcontractPersistence(input: {
  is_subcontracted?: boolean | null;
  pricing_mode?: string | null;
  pricingMode?: string | null;
  item_type?: string | null;
}): { is_subcontracted: boolean; pricing_mode: PricingModeValue } {
  const mode = normalizePricingMode(input.pricing_mode ?? input.pricingMode);
  const is_subcontracted = isLineSubcontracted(input);
  if (is_subcontracted) {
    return { is_subcontracted: true, pricing_mode: "subcon" };
  }
  if (mode === "manual" || mode === "calculator" || mode === "temporary") {
    return { is_subcontracted: false, pricing_mode: mode };
  }
  return { is_subcontracted: false, pricing_mode: null };
}
