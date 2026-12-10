export type ShippingCostMode = "per_shipment" | "overall";

export function normalizeShippingCostMode(raw?: string | null): ShippingCostMode {
  return raw === "overall" ? "overall" : "per_shipment";
}

export function resolveShippingTotal(
  rate: number,
  lineCount: number,
  mode: ShippingCostMode
): number {
  const r = Math.max(0, Number(rate) || 0);
  if (mode === "overall") return r;
  return r * Math.max(0, lineCount);
}