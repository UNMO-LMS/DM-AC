import React from "react";
import type { CatalogItem } from "../../../types/item.types";
import { InventoryV2DetailsSizesSection } from "../../../pages/inventory-v2/components/InventoryV2DetailsSizesSection";

type Props = {
  item: CatalogItem;
};

/** @deprecated Inventory 2 uses Sizes on the Details tab. Kept for any legacy routes. */
export const ItemDetailSizesTab: React.FC<Props> = ({ item }) => (
  <InventoryV2DetailsSizesSection item={item} />
);
