import { describe, expect, it } from "vitest";
import {
  filterByMode,
  isManufacturedCatalogItem,
  isInventoryCatalogItem,
} from "./itemFilters";
import type { CatalogItem } from "../types/item.types";

const base = (overrides: Partial<CatalogItem>): CatalogItem =>
  ({
    id: 1,
    itemName: "Test",
    item_type: "Make Sell",
    status: "Active",
    ...overrides,
  }) as CatalogItem;

describe("catalog separation: inventory vs items", () => {
  it("excludes non-assembly inventory categories from Items and Items 2", () => {
    const categories = ["Raw Material", "Tooling", "Consumables & Hardware"] as const;
    for (const inventory_category of categories) {
      const row = base({ item_type: "Buy Sell", inventory_category });
      expect(isManufacturedCatalogItem(row)).toBe(false);
      expect(filterByMode([row], "items")).toHaveLength(0);
      expect(filterByMode([row], "items-v2")).toHaveLength(0);
      expect(isInventoryCatalogItem(row)).toBe(true);
    }
  });

  it("dual-lists Inventory v2 assemblies on Items", () => {
    const row = base({
      item_type: "Buy Sell",
      inventory_category: "Assemblies Component",
      inventory_v2_listed: true,
    });
    expect(filterByMode([row], "items-v2")).toHaveLength(1);
    expect(filterByMode([row], "items")).toHaveLength(1);
    expect(isInventoryCatalogItem(row)).toBe(true);
  });

  it("includes classic Make rows without inventory category in unified Items", () => {
    const row = base({ item_type: "Make Only" });
    expect(isManufacturedCatalogItem(row)).toBe(true);
    expect(filterByMode([row], "items")).toHaveLength(1);
    expect(filterByMode([row], "items-v2")).toHaveLength(1);
  });

  it("includes Items v2 flagged make rows in unified Items", () => {
    const row = base({ item_type: "Make Only", items_v2_listed: true });
    expect(filterByMode([row], "items-v2")).toHaveLength(1);
    expect(filterByMode([row], "items")).toHaveLength(1);
  });

  it("accepts API camelCase itemsV2Listed on unified Items rows", () => {
    const row = base({ item_type: "Make Sell", itemsV2Listed: true });
    expect(filterByMode([row], "items-v2")).toHaveLength(1);
    expect(filterByMode([row], "items")).toHaveLength(1);
  });

  it("keeps Items rows on the list after type changes to Buy Only", () => {
    const row = base({
      item_type: "Buy Only",
      items_v2_listed: true,
      inventory_category: null,
    });
    expect(isManufacturedCatalogItem(row)).toBe(true);
    expect(filterByMode([row], "items")).toHaveLength(1);
    expect(filterByMode([row], "items-v2")).toHaveLength(1);
    expect(isInventoryCatalogItem(row)).toBe(true);
  });
});
