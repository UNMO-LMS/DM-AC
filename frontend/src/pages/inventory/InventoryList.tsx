import React from "react";
import { ItemsCatalogLayoutV2 } from "../../components/items/ItemsCatalogLayoutV2";

export const InventoryList: React.FC = () => (
  <ItemsCatalogLayoutV2
    mode="inventory"
    summaryHighlight="buy"
  />
);
