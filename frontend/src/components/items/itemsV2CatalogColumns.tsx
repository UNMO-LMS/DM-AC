import { AlertTriangle, Tag } from "lucide-react";
import type { ColumnDef } from "../ui/DataTable";
import type { CatalogItem } from "../../types/item.types";
import {
  expectedSupplyDelta,
  getAvailableQty,
  getMinimumStock,
  isLowStock,
  itemDisplayName,
} from "../../lib/itemFilters";
import {
  getCatalogItemPreview,
  getItemImageSrc,
} from "../../lib/itemDetailUtils";
import { PdfThumbnail } from "../shared/PdfThumbnail";
import { StatusBadge } from "../ui/StatusBadge";
import { ItemRowMenuV2 } from "./ItemRowMenuV2";
import {
  InventoryV2QuantityCell,
  catalogItemOnHandTotal,
  inventoryV2TypePill,
} from "../../lib/inventoryV2ListUi";

const nameFont = "font-[Poppins,Inter,sans-serif] font-medium text-[13px] text-black";

type BuildOpts = {
  catalogMode: "items" | "items-v2" | "inventory" | "inventory-v2";
  onItemDeleted: (itemId: number) => void;
};

export function buildItemsV2CatalogColumns({
  catalogMode,
  onItemDeleted,
}: BuildOpts): ColumnDef<CatalogItem>[] {
  return [
    {
      header: "Item Name",
      className: "w-[220px] max-w-[260px] text-left",
      truncateCell: false,
      cell: (item) => {
        const preview =
          catalogMode === "inventory-v2" || catalogMode === "inventory"
            ? null
            : getCatalogItemPreview(item);
        const resolvedImg =
          preview?.variant === "image" ? getItemImageSrc(preview.path) || preview.path : null;
        return (
          <div className="flex items-center gap-2.5 min-w-0 text-left">
            <div
              className="w-[58px] h-9 rounded bg-white border border-[#E7E8E9] flex items-center justify-center text-gray-400 shrink-0 overflow-hidden"
              aria-hidden
            >
              {resolvedImg ? (
                <img src={resolvedImg} alt="" className="w-full h-full object-contain" />
              ) : preview?.variant === "pdf" ? (
                <PdfThumbnail
                  url={preview.path}
                  width={58}
                  height={36}
                  fit="cover"
                  className="w-full h-full"
                />
              ) : item.cadThumbnailUrl ? (
                <img src={item.cadThumbnailUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-[10px] font-bold text-gray-500">
                  {itemDisplayName(item).slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className={`${nameFont} flex items-center gap-1 min-w-0`}>
                <span className="truncate">{itemDisplayName(item)}</span>
                {isLowStock(item) && (
                  <span
                    className="inline-flex shrink-0"
                    title={`Low stock: available ${getAvailableQty(item)} below minimum ${getMinimumStock(item)}`}
                  >
                    <AlertTriangle
                      className="w-3.5 h-3.5 text-red-500 animate-low-stock-blink"
                      strokeWidth={2.25}
                    />
                  </span>
                )}
              </div>
              {item.itemSubtitle?.trim() ? (
                <div className="text-[11px] text-[#727272] truncate mt-0.5">{item.itemSubtitle.trim()}</div>
              ) : null}
              {(item.cadModelCount ?? 0) > 0 ? (
                <div className="text-[10px] text-[#A00000] font-semibold mt-0.5">3D ({item.cadModelCount})</div>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      header: "Revision",
      className: "w-[80px] text-center",
      cell: (item) => (
        <span className="font-[Poppins,Inter,sans-serif] text-[13px] text-gray-700">
          {item.revision || "—"}
        </span>
      ),
    },
    {
      header: "Type",
      className: "w-[110px] text-center",
      cell: (item) => (
        <div className="flex flex-wrap justify-center gap-1">
          {(["make", "buy", "sell"] as const).some((w) => String(item.item_type || "").toLowerCase().includes(w))
            ? (["make", "buy", "sell"] as const)
                .filter((w) => String(item.item_type || "").toLowerCase().includes(w))
                .map((w) => (
                  <span key={w} className={`fp-type fp-type-${w}`}>{w}</span>
                ))
            : inventoryV2TypePill(item.item_type)}
        </div>
      ),
    },
    {
      header: "Inventory",
      className: "w-[130px] text-center",
      cell: (item) => {
        const reserved = Number(item.inventory?.quantityReserved ?? 0);
        const onHand = catalogItemOnHandTotal(item);
        const available = Number(
          item.inventory?.quantityAvailable ?? Math.max(0, onHand - reserved)
        );
        return (
          <InventoryV2QuantityCell
            onHand={onHand}
            reserved={reserved}
            available={available}
            unit={item.unit_of_measure || "Pcs"}
            showLow={isLowStock(item)}
            minStock={getMinimumStock(item)}
          />
        );
      },
    },
    {
      header: "Expected Supply",
      className: "w-[110px] text-center",
      cell: (item) => {
        const delta = expectedSupplyDelta(item);
        const color = delta > 0 ? "text-[#1F9852]" : delta < 0 ? "text-[#CF2727]" : "text-[#727272]";
        const icon = delta > 0 ? "↑ " : delta < 0 ? "↓ " : "= ";
        return (
          <span className={`font-[Poppins,Inter,sans-serif] font-medium text-[13px] ${color}`}>
            {icon}
            {Math.abs(delta)}
          </span>
        );
      },
    },
    {
      header: "Status",
      className: "w-[110px] text-center",
      cell: (item) => (
        <div className="flex justify-center">
          <StatusBadge status={item.status || "Active"} fallbackLabel={item.status || "Active"} />
        </div>
      ),
    },
    {
      header: "Tags",
      className: "w-[120px] text-center",
      cell: (item) => (
        <div className="flex flex-wrap gap-1 justify-center max-w-[120px] mx-auto">
          {(item.tags || []).slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#EFEFEF] text-[10px] font-semibold text-[#474747]"
            >
              <Tag className="w-2.5 h-2.5 shrink-0" />
              {tag}
            </span>
          ))}
          {!item.tags?.length && <span className="text-[#9CA3AF] text-sm">—</span>}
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
