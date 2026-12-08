/** Mirror of backend tooling length / min-regrind consumption math. */

export function usableLengthPerRod(
  stockLength: number,
  minRegrind: number | null | undefined
): number {
  const length = Number(stockLength) || 0;
  const min = Number(minRegrind) || 0;
  if (length <= 0) return 0;
  if (min <= 0) return length;
  return Math.floor(length / min) * min;
}

export function rodsRequiredForLength(
  requiredLength: number,
  stockLength: number,
  minRegrind: number | null | undefined
): {
  rodsRequired: number;
  usablePerRod: number;
  lengthUsedOnLastRod: number;
  leftoverOnLastRod: number;
} {
  const need = Math.max(0, Number(requiredLength) || 0);
  const stock = Number(stockLength) || 0;
  const usablePerRod = usableLengthPerRod(stock, minRegrind);
  if (need <= 0 || usablePerRod <= 0) {
    return { rodsRequired: 0, usablePerRod, lengthUsedOnLastRod: 0, leftoverOnLastRod: stock };
  }
  const fullRods = Math.floor(need / usablePerRod);
  const remainder = need - fullRods * usablePerRod;
  if (remainder <= 0) {
    return { rodsRequired: fullRods, usablePerRod, lengthUsedOnLastRod: 0, leftoverOnLastRod: 0 };
  }
  return {
    rodsRequired: fullRods + 1,
    usablePerRod,
    lengthUsedOnLastRod: remainder,
    leftoverOnLastRod: Math.max(0, stock - remainder),
  };
}

export function effectiveToolingStockLength(
  bomToolLength: number | null | undefined,
  itemToolingLength: number | null | undefined
): number | null {
  if (bomToolLength != null && Number(bomToolLength) > 0) return Number(bomToolLength);
  if (itemToolingLength != null && Number(itemToolingLength) > 0) return Number(itemToolingLength);
  return null;
}

export function effectiveToolingMinRegrind(
  bomMin: number | null | undefined,
  itemMin: number | null | undefined
): number | null {
  if (bomMin != null && Number(bomMin) > 0) return Number(bomMin);
  if (itemMin != null && Number(itemMin) > 0) return Number(itemMin);
  return null;
}

/** Stock units for a tooling BOM line (mirrors backend resolveToolingStockDemand). */
export function resolveToolingStockDemand(input: {
  inventoryCategory?: string | null;
  toolingRegrindable?: boolean | null;
  quantityPerUnit: number;
  parentQuantity: number;
  stockLength?: number | null;
  minRegrind?: number | null;
}): number {
  const qtyPer = Number(input.quantityPerUnit) || 0;
  const parentQty = Number(input.parentQuantity) || 0;
  const rawDemand = qtyPer * parentQty;

  if (String(input.inventoryCategory || "").trim() !== "Tooling") {
    return rawDemand;
  }
  if (!input.toolingRegrindable) {
    return rawDemand;
  }

  const stock = Number(input.stockLength) || 0;
  const min = Number(input.minRegrind) || 0;
  if (stock <= 0 || min <= 0) {
    return rawDemand;
  }

  const { rodsRequired, usablePerRod } = rodsRequiredForLength(rawDemand, stock, min);
  if (usablePerRod <= 0 && rawDemand > 0) {
    return rawDemand;
  }
  return rodsRequired;
}
