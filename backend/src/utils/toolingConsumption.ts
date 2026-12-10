/**
 * Tooling length / min-regrind consumption helpers.
 *
 * Usable length per rod = floor(stockLength / minRegrind) * minRegrind.
 * Remainder below min regrind is wasted. Leftover >= min regrind stays usable.
 */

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

export function wastedLengthPerRod(
  stockLength: number,
  minRegrind: number | null | undefined
): number {
  const length = Number(stockLength) || 0;
  return Math.max(0, length - usableLengthPerRod(length, minRegrind));
}

export interface ToolingRodRequirement {
  rodsRequired: number;
  usablePerRod: number;
  wastedPerFullRod: number;
  /** Length consumed from the last rod (0 if exact). */
  lengthUsedOnLastRod: number;
  /** Leftover on last rod after the cut (kept if >= min regrind). */
  leftoverOnLastRod: number;
}

/**
 * How many stock rods are needed to supply `requiredLength` of usable cut length.
 *
 * Example: required=30, stock=10, min=3 → usable/rod=9 → 4 rods;
 * last rod uses 3, leftover 7.
 */
export function rodsRequiredForLength(
  requiredLength: number,
  stockLength: number,
  minRegrind: number | null | undefined
): ToolingRodRequirement {
  const need = Math.max(0, Number(requiredLength) || 0);
  const stock = Number(stockLength) || 0;
  const min = Number(minRegrind) || 0;
  const usablePerRod = usableLengthPerRod(stock, min);
  const wastedPerFullRod = wastedLengthPerRod(stock, min);

  if (need <= 0 || usablePerRod <= 0) {
    return {
      rodsRequired: 0,
      usablePerRod,
      wastedPerFullRod,
      lengthUsedOnLastRod: 0,
      leftoverOnLastRod: stock,
    };
  }

  const fullRods = Math.floor(need / usablePerRod);
  const remainder = need - fullRods * usablePerRod;

  if (remainder <= 0) {
    return {
      rodsRequired: fullRods,
      usablePerRod,
      wastedPerFullRod,
      lengthUsedOnLastRod: 0,
      leftoverOnLastRod: 0,
    };
  }

  // One more rod for the remainder cut.
  const lengthUsedOnLastRod = remainder;
  const leftoverOnLastRod = Math.max(0, stock - remainder);
  return {
    rodsRequired: fullRods + 1,
    usablePerRod,
    wastedPerFullRod,
    lengthUsedOnLastRod,
    leftoverOnLastRod,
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

export interface ToolingDemandInput {
  inventoryCategory?: string | null;
  toolingRegrindable?: boolean | null;
  quantityPerUnit: number;
  parentQuantity: number;
  /** Effective stock length: BOM.toolLength ?? Item.tooling_length */
  stockLength?: number | null;
  /** Effective min regrind length: BOM override ?? Item */
  minRegrind?: number | null;
}

/**
 * Stock units to deduct / reserve / plan for a BOM line.
 *
 * For regrindable Tooling with stock length + min regrind set,
 * `quantityPerUnit` is treated as required cut length per parent unit
 * and converted via rodsRequiredForLength.
 * Otherwise returns quantityPerUnit × parentQuantity.
 */
export function resolveToolingStockDemand(input: ToolingDemandInput): number {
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
  // Unusable stock (e.g. min regrind > rod length) — fall back to length×qty so demand is not silently zero.
  if (usablePerRod <= 0 && rawDemand > 0) {
    return rawDemand;
  }
  return rodsRequired;
}
