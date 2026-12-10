export type ShippingCostMode = "per_shipment" | "overall";

export function normalizeShippingCostMode(
  raw?: string | null
): ShippingCostMode {
  return raw === "overall" ? "overall" : "per_shipment";
}

/** `rate` is the stored quotation shipping_cost; multiply by line count only in per-shipment mode. */
export function resolveShippingTotal(
  rate: number,
  lineCount: number,
  mode: ShippingCostMode
): number {
  const r = Math.max(0, Number(rate) || 0);
  if (mode === "overall") return r;
  return r * Math.max(0, lineCount);
}

export function shippingQtyForDisplay(
  lineCount: number,
  mode: ShippingCostMode
): number {
  return mode === "overall" ? 1 : Math.max(0, lineCount);
}