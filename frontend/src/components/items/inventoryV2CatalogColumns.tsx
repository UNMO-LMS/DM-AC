import { AlertTriangle } from "lucide-react";
import type { ColumnDef } from "../ui/DataTable";
import type { CatalogItem } from "../../types/item.types";
import {
  getMinimumStock,
  hasInventoryCategory,
  isLowStock,
  itemDisplayName,
  resolveInventoryCategoryLabel,
} from "../../lib/itemFilters";
import starFilledIcon from "../../assets/ant-design_star-filled.svg";
import { StatusBadge } from "../ui/StatusBadge";
import { ItemRowMenuV2 } from "./ItemRowMenuV2";
import {
  InventoryV2QuantityCell,
  inventoryV2AvailableValue,
  inventoryV2CategoryPillForItem,
  inventoryV2OnHandValue,
  inventoryV2TypePill,
} from "../../lib/inventoryV2ListUi";

const nameFont = "font-[Poppins,Inter,sans-serif] font-medium text-[13px] text-black";

type BuildOpts = {
  piecesView: "all" | "warehouse" | "free_issue";
  catalogMode: "items" | "items-v2" | "inventory" | "inventory-v2";
  onItemDeleted: (itemId: number) => void;
};

export function buildInventoryV2CatalogColumns({
  piecesView,
  catalogMode,
  onItemDeleted,
}: BuildOpts): ColumnDef<CatalogItem>[] {
  return [
    {
      header: "Inventory Name",
      sortValue: (item) => itemDisplayName(item),
      className: "w-[220px] max-w-[240px] text-left",
      truncateCell: false,
      cell: (item) => (
        <div className="flex items-center justify-between gap-2.5 min-w-0 text-left">
          <div className="min-w-0 flex-1">
            <div className={`${nameFont} flex items-center gap-1 min-w-0`}>
              {hasInventoryCategory(item) && (
                <img
                  src={starFilledIcon}
                  alt=""
                  className="w-3.5 h-3.5 shrink-0"
                  title="Categorized"
                />
              )}
              <span className="truncate">{itemDisplayName(item)}</span>
              {isLowStock(item) && (
                <AlertTriangle
                  className="w-3.5 h-3.5 shrink-0 text-red-500 animate-low-stock-blink"
                  strokeWidth={2.25}
                />
              )}
            </div>
            {item.itemSubtitle?.trim() ? (
              <div className="text-[11px] text-[#727272] truncate mt-0.5">{item.itemSubtitle.trim()}</div>
            ) : null}
          </div>
          <div
            className="fp-thumb w-[58px] h-9 rounded bg-white border border-[#E7E8E9] flex items-center justify-center text-gray-400 shrink-0 overflow-hidden"
            aria-hidden
          >
            <span className="text-[10px] font-bold text-gray-500">
              {itemDisplayName(item).slice(0, 2).toUpperCase()}
            </span>
          </div>
        </div>
      ),
    },
    {
      header: "Category",
      sortValue: (item) => resolveInventoryCategoryLabel(item) || "",
      className: "w-[130px] text-center",
      cell: (item) => (
        <div className="flex justify-center">{inventoryV2CategoryPillForItem(item)}</div>
      ),
    },
    {
      header: "Inventory",
      sortValue: (item) => inventoryV2OnHandValue(item, piecesView),
      className: "w-[130px] text-center",
      cell: (item) => {
        const reserved = Number(item.inventory?.quantityReserved ?? 0);
        const onHand = inventoryV2OnHandValue(item, piecesView);
        const available = Number(
          item.inventory?.quantityAvailable ?? Math.max(0, onHand - reserved)
        );
        return (
          <InventoryV2QuantityCell
            onHand={onHand}
            reserved={reserved}
            available={available}
            unit={item.unit_of_measure || "Pieces"}
            showLow={isLowStock(item)}
            minStock={getMinimumStock(item)}
          />
        );
      },
    },
    {
      header: "Type",
      sortValue: (item) => String(item.item_type || ""),
      className: "w-[110px] text-center",
      cell: (item) => (
        <div className="flex justify-center">{inventoryV2TypePill(item.item_type)}</div>
      ),
    },
    {
      header: "Revision",
      sortValue: (item) => item.revision || "",
      className: "w-[80px] text-center",
      cell: (item) => (
        <span className="font-[Poppins,Inter,sans-serif] text-[13px] text-gray-700">
          {item.revision || "—"}
        </span>
      ),
    },
    {
      header: "Available",
      sortValue: (item) => inventoryV2AvailableValue(item, piecesView),
      className: "w-[90px] text-center",
      cell: (item) => (
        <span className="font-[Poppins,Inter,sans-serif] font-medium text-[13px] text-black">
          {inventoryV2AvailableValue(item, piecesView)}
        </span>
      ),
    },
    {
      header: "Status",
      sortValue: (item) => String(item.status || "Active"),
      className: "w-[110px] text-center",
      cell: (item) => (
        <div className="flex justify-center">
          <StatusBadge status={item.status || "Active"} fallbackLabel={item.status || "Active"} />
        </div>
      ),
    },
    {
      header: "",
      className: "w-[44px] text-center",
      linkable: false,
      cell: (item) => (
        <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
          <ItemRowMenuV2
            item={item}
            mode={catalogMode}
            onDeleted={() => onItemDeleted(item.id)}
          />
        </div>
      ),
    },
  ];
}
