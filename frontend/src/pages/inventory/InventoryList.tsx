import React from "react";
import { ItemsCatalogLayout } from "../../components/items/ItemsCatalogLayout";

export const InventoryList: React.FC = () => (
  <ItemsCatalogLayout
    mode="inventory"
    summaryHighlight="buy"
  />
);
