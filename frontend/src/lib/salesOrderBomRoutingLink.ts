import { itemDetailHref } from "./itemDetailUtils";

export type BomRoutingTargetTab = "bom" | "routing";

/**
 * Determine whether the deep link from a Sales Order missing-BOM/routing prompt
 * should open the BOM tab or the Routing tab on the item detail page.
 */
export function resolveBomRoutingTargetTab(
  apiMessage: string,
  missingStep?: "bom" | "routing" | null
): BomRoutingTargetTab {
  if (missingStep === "routing") return "routing";
  if (missingStep === "bom") return "bom";

  const msg = String(apiMessage || "");
  if (/routing/i.test(msg) && !/\bbom\b/i.test(msg)) {
    return "routing";
  }
  return "bom";
}

/**
 * Build the browser URL for configuring BOM or Routing on a catalog item.
 */
export function buildBomRoutingItemHref(
  catalogItemId: number,
  apiMessage: string,
  missingStep?: "bom" | "routing" | null
): string {
  return itemDetailHref(catalogItemId, {
    tab: resolveBomRoutingTargetTab(apiMessage, missingStep),
  });
}

/**
 * True when the catalog item's item_type is a Buy variant that hides BOM/Routing
 * until switched to a Make type.
 */
export function isNonMakeCatalogItemType(itemType?: string | null): boolean {
  const normalized = String(itemType || "").trim();
  return (
    normalized === "Buy Sell" ||
    normalized === "Buy Only" ||
    normalized === "Buy Lot Tracked"
  );
}
