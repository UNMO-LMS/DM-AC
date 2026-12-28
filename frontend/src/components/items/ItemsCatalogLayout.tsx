import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Tag } from "lucide-react";
import { DashboardLayout } from "../layout/DashboardLayout";
import { DataTable, type ColumnDef } from "../ui/DataTable";
import { StatusBadge } from "../ui/StatusBadge";
import { useItemsCatalog } from "../../hooks/useItems";
import { ItemsSummaryCards } from "./ItemsSummaryCards";
import { ItemDetailPanel } from "./ItemDetailPanel";
import { getItemPreviewSource, itemDetailHref } from "../../lib/itemDetailUtils";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import { ItemRowMenu } from "./ItemRowMenu";
import { CreateItemModal } from "./CreateItemModal";
import {
  expectedSupplyDelta,
  getAvailableQty,
  getMinimumStock,
  isLowStock,
  hasInventoryCategory,
  resolveInventoryCategoryLabel,
  itemDisplayName,
  itemSearchText,
  type CatalogMode,
} from "../../lib/itemFilters";
import starFilledIcon from "../../assets/ant-design_star-filled.svg";
import type { CatalogItem } from "../../types/item.types";
import { exportToCsv } from "../../lib/exportCsv";

import toast from "react-hot-toast";

const TYPE_STYLE: Record<string, string> = {
  "Make Sell": "bg-purple-50 text-purple-700",
  "Make Only": "bg-purple-50 text-purple-700",
  "Buy Sell": "bg-blue-50 text-blue-700",
  "Buy Only": "bg-blue-50 text-blue-700",
  "Buy Lot Tracked": "bg-amber-50 text-amber-700",
};

interface Props {
  mode: CatalogMode;
  summaryHighlight?: "make" | "buy" | "all";
  children?: React.ReactNode;
}

export const ItemsCatalogLayout: React.FC<Props> = ({
  mode,
  summaryHighlight = "all",
}: Props) => {
  const { loading, error, items, summary, refetch } = useItemsCatalog(mode);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeFilter, setActiveFilter] = useState(searchParams.get("status") || "all");
  const [activeSort, setActiveSort] = useState("recent");
  const [createOpen, setCreateOpen] = useState(searchParams.get("create") === "1");
  const [piecesView, setPiecesView] = useState<"all" | "warehouse" | "free_issue">("all");

  useEffect(() => {
    setCreateOpen(searchParams.get("create") === "1");
  }, [searchParams]);

  const closeCreateModal = () => {
    setCreateOpen(false);
    if (searchParams.get("create") === "1") {
      const next = new URLSearchParams(searchParams);
      next.delete("create");
      setSearchParams(next, { replace: true });
    }
  };

  const selectedItem = useMemo(
    () => (selectedId != null ? items.find((i) => i.id === selectedId) ?? null : null),
    [items, selectedId]
  );

  const catalogMode = mode === "inventory" ? "inventory" : "items";

  const columns: ColumnDef<CatalogItem>[] = [
    {
      header: mode === "inventory" ? "Inventory Name" : "Item Name",
      className: "w-[260px] max-w-[260px] text-left",
      truncateCell: false,
      cell: (item) => (
        <div className="flex items-center gap-3 min-w-0 text-left">
          <div className="item-row-avatar group relative w-10 h-10 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 shrink-0 overflow-visible transition-all duration-150 hover:border-[#A00000] hover:shadow-sm">
            {(() => {
              const isInventoryMode = mode === "inventory";
              const previewSrc = isInventoryMode ? null : getItemPreviewSource(item as any);
              if (previewSrc) {
                return (
                  <AttachmentPreview
                    path={previewSrc}
                    name={item.itemName || itemDisplayName(item)}
                    openHref={item.id ? itemDetailHref(item.id) : null}
                    showName={false}
                    compact
                    thumbnailClassName="w-10 h-10 rounded-lg"
                    showHoverPreview={true}
                    popupZoom={true}
                  />
                );
              }
              if (!isInventoryMode && item.cadThumbnailUrl) {
                return <img src={item.cadThumbnailUrl} alt="" className="w-full h-full object-contain" />;
              }
              return <span className="text-xs font-bold">{itemDisplayName(item).slice(0, 2).toUpperCase()}</span>;
            })()}
          </div>
          <div className="min-w-0 flex items-start gap-2">
            <div className="min-w-0">
              <div className="font-semibold text-gray-900 flex items-center gap-1.5 min-w-0">
                {mode === "inventory" && hasInventoryCategory(item) && (
                  <img
                    src={starFilledIcon}
                    alt=""
                    className="w-4 h-4 shrink-0"
                    title={resolveInventoryCategoryLabel(item) || "Categorized"}
                  />
                )}
                <span className="truncate min-w-0 flex-1">{itemDisplayName(item)}</span>
                {mode === "inventory" && isLowStock(item) && (
                  <span
                    title={`Low stock: available ${getAvailableQty(item)} below minimum ${getMinimumStock(item)}`}
                    className="shrink-0 text-red-500 animate-low-stock-blink"
                  >
                    <AlertTriangle className="w-4 h-4" strokeWidth={2.25} />
                  </span>
                )}
              </div>
              <div className="text-xs text-gray-500 truncate">{item.itemSubtitle?.trim() || ""}</div>
              {(item.cadModelCount ?? 0) > 0 && (
                <div className="text-[10px] text-[#A00000] font-semibold mt-0.5">3D ({item.cadModelCount})</div>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: "Revision",
      className: "w-[90px] text-center",
      cell: (item) => <span className="text-gray-600">{item.revision || "—"}</span>,
    },
    {
      header: "Type",
      className: "w-[120px] text-center",
      cell: (item) => {
        const t = item.item_type || "—";
        const cls = TYPE_STYLE[t] ?? "bg-gray-100 text-gray-600";
        return (
          <span className={`item-type-pill inline-flex px-2 py-1 rounded-full text-[11px] font-bold ${cls}`}>{t}</span>
        );
      },
    },
    ...(mode === "inventory" ? [{
      header: "Vendor",
      className: "w-[150px] text-center",
      cell: (item: CatalogItem) => (
        <span className="text-gray-700 truncate block text-center">
          {item.primaryVendorName || item.vendorName || "—"}
        </span>
      ),
    }] : []),
    {
      header: "Inventory",
      className: "w-[140px] text-center",
      cell: (item) => {
        const onHand = piecesView === "warehouse"
          ? item.inventory?.warehousePieces ?? 0
          : piecesView === "free_issue"
            ? item.inventory?.freeIssuePieces ?? 0
            : item.inventory?.totalPieces ?? item.inventory?.quantityOnHand ?? 0;
        const reserved = item.inventory?.quantityReserved ?? 0;
        const available = item.inventory?.quantityAvailable ?? Math.max(0, onHand - reserved);
        const minStock = getMinimumStock(item);
        const low = isLowStock(item);
        return (
          <div className="flex flex-col items-center text-xs text-center">
            <span className="font-bold text-gray-900">
              {onHand} <span className="text-gray-400 font-normal">{item.unit_of_measure || "Pcs"}</span>
            </span>
            <div className="flex items-center justify-center gap-1.5 mt-0.5 text-[11px]">
              <span className="text-amber-700 font-semibold" title="Reserved for active Sales Orders">
                Res: {reserved}
              </span>
              <span className="text-gray-300">·</span>
              <span className="text-emerald-700 font-semibold" title="Available uncommitted stock">
                Avail: {available}
              </span>
            </div>
            {low && (
              <span
                className="text-[10px] font-bold text-red-500 flex items-center justify-center gap-0.5 mt-0.5 animate-low-stock-blink"
                title={`Available ${available} is below minimum ${minStock}`}
              >
                ⚠️ Low ({minStock})
              </span>
            )}
          </div>
        );
      },
    },
    {
      header: mode === "inventory" ? "Available" : "Expected Supply",
      className: "w-[140px] text-center",
      cell: (item) => {
        if (mode === "inventory") {
          const available = piecesView === "warehouse"
            ? item.inventory?.warehousePieces ?? 0
            : piecesView === "free_issue"
              ? item.inventory?.freeIssuePieces ?? 0
              : item.inventory?.totalPieces ?? item.inventory?.quantityAvailable ?? 0;
          return <span className="font-semibold text-gray-700">{available}</span>;
        }
        const delta = expectedSupplyDelta(item);
        const color = delta > 0 ? "text-green-600" : delta < 0 ? "text-red-500" : "text-gray-500";
        const icon = delta > 0 ? "↑" : delta < 0 ? "↓" : "";
        return (
          <span className={`font-bold ${color}`}>
            {icon ? `${icon} ` : ""}
            {Math.abs(delta)}
          </span>
        );
      },
    },
    {
      header: "Status",
      className: "w-[130px] text-center",
      cell: (item) => (
        <div className="flex justify-center">
          <StatusBadge status={item.status || "Active"} fallbackLabel={item.status || "Active"} />
        </div>
      ),
    },
    {
      header: "Tags",
      className: "w-[140px] text-center",
      cell: (item) => (
        <div className="flex flex-wrap gap-1 justify-center">
          {(item.tags || []).slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-gray-100 text-[10px] font-semibold text-gray-600"
            >
              <Tag className="w-2.5 h-2.5" />
              {tag}
            </span>
          ))}
          {!item.tags?.length && <span className="text-gray-400">—</span>}
        </div>
      ),
    },
    {
      header: "",
      className: "w-[50px] text-center",
      cell: (item) => (
        <div className="text-gray-900 flex justify-center [&_button]:!text-gray-900">
          <ItemRowMenu
            item={item}
            mode={catalogMode}
            onDeleted={() => {
              if (selectedId === item.id) setSelectedId(null);
              refetch();
            }}
          />
        </div>
      ),
    },
  ];

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !summary) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-full p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load catalog</p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-5 py-2.5 bg-[#A00000] text-white rounded-full text-sm font-semibold"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="flex flex-col min-h-0 h-full">
        <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
          <div className="mb-6">
            <ItemsSummaryCards summary={summary} highlight={summaryHighlight} />
          </div>
        </div>

        <div className="flex flex-1 min-h-0 border-t border-gray-200 px-4 sm:px-6 md:px-8 pt-4 sm:pt-6 pb-4 gap-6 max-w-[1920px] mx-auto w-full items-start">
          <div className="flex-1 min-w-0 overflow-auto">
            {mode === "inventory" && (
              <div className="mb-3 flex items-center justify-end gap-2">
                <label htmlFor="inventory-pieces-view" className="text-xs font-semibold text-gray-500">Pieces</label>
                <select
                  id="inventory-pieces-view"
                  value={piecesView}
                  onChange={(event) => setPiecesView(event.target.value as typeof piecesView)}
                  className="h-9 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700"
                >
                  <option value="all">All Pieces</option>
                  <option value="warehouse">Warehouse Pieces</option>
                  <option value="free_issue">Free-Issue Pieces</option>
                </select>
              </div>
            )}
            <DataTable
              title={mode === "inventory" ? "Inventory List" : "Item List"}
              description={`${items.length} entries`}
              data={items}
              columns={columns}
              onRowClick={(item) => setSelectedId((prev) => (prev === item.id ? null : item.id))}
              activeRowId={selectedId}
              searchPlaceholder="Search by name, description, location, tags, status..."
              tableLayout="fixed"
              searchPredicate={(item, term) => itemSearchText(item).includes(term.toLowerCase())}
              filterOptions={[
                { label: "All Statuses", value: "all" },
                { label: "Active", value: "active" },
                { label: "Draft", value: "draft" },
                { label: "Archived", value: "archived" },
              ]}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              filterPredicate={(item, f) => {
                if (!f || f === "all") return true;
                return (item.status || "active").toLowerCase() === f;
              }}
              sortOptions={[
                { label: "Most Recent", value: "recent" },
                { label: "Name A → Z", value: "name" },
                { label: "Stock High → Low", value: "stock" },
              ]}
              activeSort={activeSort}
              onSortChange={setActiveSort}
              sortPredicate={(a, b, sortValue) => {
                if (mode === "inventory") {
                  const lowDiff = Number(isLowStock(b)) - Number(isLowStock(a));
                  if (lowDiff !== 0) return lowDiff;
                }
                if (sortValue === "name")
                  return itemDisplayName(a).localeCompare(itemDisplayName(b));
                if (sortValue === "stock")
                  return (b.inventory?.quantityOnHand ?? 0) - (a.inventory?.quantityOnHand ?? 0);
                return b.id - a.id;
              }}
              getRowClassName={(item) =>
                isLowStock(item) ? "bg-red-50/50 hover:bg-red-50/70" : ""
              }
              onExport={(rows) =>
                exportToCsv(`${mode}-${new Date().toISOString().slice(0, 10)}`, rows, [
                  { header: "Name", value: (i) => itemDisplayName(i) },
                  { header: "Type", value: (i) => i.item_type || "" },
                  { header: "Revision", value: (i) => i.revision || "" },
                  { header: "On Hand", value: (i) => String(i.inventory?.quantityOnHand ?? "") },
                  { header: "Available", value: (i) => String(i.inventory?.quantityAvailable ?? "") },
                  { header: "Status", value: (i) => i.status || "" },
                ])
              }
              selectable
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              getItemId={(i) => i.id}
              renderBulkActions={(ids, clearSelection) => (
                <>
                  <button
                    onClick={() => {
                      toast.success(`Updated ${ids.length} Item(s) to Active`);
                      clearSelection();
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors"
                  >
                    Set Active Status
                  </button>
                  <button
                    onClick={() => {
                      const selected = items.filter((i) => ids.includes(i.id));
                      exportToCsv(
                        `${mode}-selected-${new Date().toISOString().slice(0, 10)}`,
                        selected,
                        [
                          { header: "Name", value: (i) => itemDisplayName(i) },
                          { header: "Type", value: (i) => i.item_type || "" },
                          { header: "Revision", value: (i) => i.revision || "" },
                          { header: "On Hand", value: (i) => String(i.inventory?.quantityOnHand ?? "") },
                          { header: "Available", value: (i) => String(i.inventory?.quantityAvailable ?? "") },
                          { header: "Status", value: (i) => i.status || "" },
                        ]
                      );
                      toast.success(`Exported ${selected.length} Item(s)`);
                      clearSelection();
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700 transition-colors"
                  >
                    Export Selected ({ids.length})
                  </button>
                </>
              )}
            />
          </div>

          {selectedItem && (
            <ItemDetailPanel
              key={selectedItem.id}
              item={selectedItem}
              mode={catalogMode}
              onClose={() => setSelectedId(null)}
            />
          )}
        </div>
      </div>

      <CreateItemModal
        open={createOpen}
        mode={catalogMode}
        onClose={closeCreateModal}
        onCreated={() => {
          refetch();
        }}
      />
    </DashboardLayout>
  );
};
