import { BOM } from "../entity/BOM";
import { Item } from "../entity/Item";
import { ItemVendor } from "../entity/ItemVendor";

/** Lowest £/unit per component (any vendor row). */
export function buildLowestVendorPriceByItem(
  vendorRows: ItemVendor[]
): Map<number, number> {
  const map = new Map<number, number>();
  for (const iv of vendorRows) {
    const price = Number(iv.unitPrice) || 0;
    if (price <= 0) continue;
    const existing = map.get(iv.itemId);
    if (existing == null || price < existing) {
      map.set(iv.itemId, price);
    }
  }
  return map;
}

/** Match Items → BOM tab: BOM override, else primary vendor, else lowest vendor, else catalog default. */
export function resolveBomLineUnitPrice(
  bom: BOM,
  comp: Item,
  primaryVendorMap: Map<number, ItemVendor>,
  lowestVendorPriceByItem: Map<number, number>
): number {
  if (bom.unitPrice != null && Number(bom.unitPrice) > 0) {
    return Number(bom.unitPrice);
  }
  const primary = primaryVendorMap.get(comp.id);
  const primaryPrice = primary ? Number(primary.unitPrice) || 0 : 0;
  if (primaryPrice > 0) return primaryPrice;
  const lowest = lowestVendorPriceByItem.get(comp.id);
  if (lowest != null && lowest > 0) return lowest;
  const catalog = Number(comp.default_unit_price ?? comp.perUnitPrice ?? 0) || 0;
  if (catalog > 0) return catalog;
  if (bom.baseUnitPrice != null && Number(bom.baseUnitPrice) > 0) {
    return Number(bom.baseUnitPrice);
  }
  return 0;
}
