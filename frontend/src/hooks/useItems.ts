import { useCallback, useEffect, useMemo, useState } from "react";
import { itemService } from "../api/itemService";
import { filterByMode, isBuyItem, isMakeItem, type CatalogMode } from "../lib/itemFilters";
import { aggregateInventoryV2CatalogByGrade } from "../lib/inventoryV2GradeCatalog";
import type { CatalogItem, ItemsSummary } from "../types/item.types";

export function computeLocalSummary(items: CatalogItem[]): ItemsSummary {
  const makeItems = items.filter(isMakeItem);
  const buyItems = items.filter(isBuyItem);
  const sellItems = items.filter(
    (i) => i.item_type === "Make Sell" || i.item_type === "Buy Sell"
  );
  const valOf = (list: CatalogItem[]) =>
    list.reduce((s, i) => {
      const qty = Number(i.inventory?.quantityOnHand) || 0;
      const price = Number(i.default_unit_price ?? i.perUnitPrice) || 0;
      return s + qty * price;
    }, 0);

  return {
    make: { count: makeItems.length, value: valOf(makeItems) },
    buy: { count: buyItems.length, value: valOf(buyItems) },
    sell: { count: sellItems.length, value: valOf(sellItems) },
    draft: { count: items.filter((i) => i.status === "Draft").length },
    archived: { count: items.filter((i) => i.status === "Archived").length },
  };
}

export function useItemsCatalog(mode: CatalogMode) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [allItems, setAllItems] = useState<CatalogItem[]>([]);
  const [summary, setSummary] = useState<ItemsSummary | null>(null);

  const items = useMemo(() => {
    const scoped = filterByMode(allItems, mode);
    return mode === "inventory-v2" ? aggregateInventoryV2CatalogByGrade(scoped) : scoped;
  }, [allItems, mode]);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const isInv2 = mode === "inventory-v2";
      const isItems2 = mode === "items-v2";
      const useScopedSummary = mode === "items" || mode === "items-v2" || isInv2;
      const catalogParam = isInv2 ? "inventory-v2" : isItems2 ? "items-v2" : undefined;
      const [list, apiSummary] = await Promise.all([
        itemService.getAllWithInventory(catalogParam),
        useScopedSummary ? Promise.resolve(null) : itemService.getSummary().catch(() => null),
      ]);
      setAllItems(list);
      const scoped = filterByMode(list, mode);
      const displayScoped =
        mode === "inventory-v2" ? aggregateInventoryV2CatalogByGrade(scoped) : scoped;
      setSummary(
        useScopedSummary
          ? computeLocalSummary(displayScoped)
          : apiSummary ?? computeLocalSummary(displayScoped)
      );
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load items");
      setAllItems([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { loading, error, items, allItems, summary, refetch };
}
