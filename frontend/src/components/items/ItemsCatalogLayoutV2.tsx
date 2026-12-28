import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Tag } from "lucide-react";
import { Plus, RefreshCw } from "lucide-react";
import { DashboardLayout } from "../layout/DashboardLayout";
import { NotificationBellButton } from "../notifications/NotificationBellButton";
import { DataTable, type ColumnDef } from "../ui/DataTable";
import { StatusBadge } from "../ui/StatusBadge";
import { useItemsCatalog } from "../../hooks/useItems";
import { ItemsSummaryCards } from "./ItemsSummaryCards";
import { ItemsKpiCards } from "./ItemsKpiCards";
import { InventoryKpiCards } from "./InventoryKpiCards";
import { ThumbHoverPreview } from "./ThumbHoverPreview";
import { ItemsSkeleton } from "./ItemsSkeleton";
import { ItemDetailPanelV2 } from "./ItemDetailPanelV2";
import {
  getCatalogItemPreview,
  getItemImageSrc,
} from "../../lib/itemDetailUtils";
import { PdfThumbnail } from "../shared/PdfThumbnail";
import { ItemRowMenuV2 } from "./ItemRowMenuV2";
import { CreateItemModal } from "./CreateItemModal";
import { CreateItemModalV2 } from "./CreateItemModalV2";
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
import { CatalogV2ToolbarSelect } from "./CatalogV2ToolbarSelect";
import { buildItemsV2CatalogColumns } from "./itemsV2CatalogColumns";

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

export const ItemsCatalogLayoutV2: React.FC<Props> = ({
  mode,
  summaryHighlight = "all",
}: Props) => {
  const navigate = useNavigate();
  const { loading, error, items, summary, refetch } = useItemsCatalog(mode);
  useEffect(() => {
    const onRefresh = () => { refetch(); };
    window.addEventListener("items:refresh", onRefresh);
    return () => window.removeEventListener("items:refresh", onRefresh);
  }, [refetch]);
  // Entrance animation sirf pehli dafa; filter/sort/refresh par dobara nahi
  const [entering, setEntering] = useState(true);
  const hasData = Boolean(summary);
  useEffect(() => {
    if (!hasData) return;
    const timer = window.setTimeout(() => setEntering(false), 1200);
    return () => window.clearTimeout(timer);
  }, [hasData]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [panelAnim, setPanelAnim] = useState<"opening" | "closing" | null>(null);
  useEffect(() => {
    if (!panelAnim) return;
    const timer = window.setTimeout(
      () => {
        if (panelAnim === "closing") setSelectedId(null);
        setPanelAnim(null);
      },
      panelAnim === "closing" ? 240 : 340
    );
    return () => window.clearTimeout(timer);
  }, [panelAnim]);
  const closePanel = () => setPanelAnim("closing");
  const toggleItem = (id: number) => {
    if (selectedId === id) return closePanel();
    setPanelAnim(selectedId == null ? "opening" : null);
    setSelectedId(id);
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeFilter, setActiveFilter] = useState(searchParams.get("status") || (mode === "items-v2" ? "make" : "all"));
  const [activeSort, setActiveSort] = useState("recent");
  const [createOpen, setCreateOpen] = useState(searchParams.get("create") === "1");
  const [piecesView, setPiecesView] = useState<"all" | "warehouse" | "free_issue">("all");

  useEffect(() => {
    setCreateOpen(searchParams.get("create") === "1");
  }, [searchParams]);

  const addSizeParentId = (() => {
    const raw = searchParams.get("parentId");
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  })();

  const createPresetMaterialGrade = searchParams.get("materialGrade")?.trim() || null;
  const createPresetMaterialForm = searchParams.get("materialForm")?.trim() || null;

  const closeCreateModal = () => {
    setCreateOpen(false);
    if (
      searchParams.get("create") === "1" ||
      searchParams.get("parentId") ||
      searchParams.get("materialGrade") ||
      searchParams.get("materialForm")
    ) {
      const next = new URLSearchParams(searchParams);
      next.delete("create");
      next.delete("parentId");
      next.delete("materialGrade");
      next.delete("materialForm");
      setSearchParams(next, { replace: true });
    }
  };

  const selectedItem = useMemo(
    () => (selectedId != null ? items.find((i) => i.id === selectedId) ?? null : null),
    [items, selectedId]
  );

  const isInventoryList = mode === "inventory" || mode === "inventory-v2";
  const isCatalogV2List = mode === "inventory-v2" || mode === "items-v2";
  const isModernCatalog = mode === "items-v2" || isInventoryList;
  const catalogMode =
    mode === "inventory-v2"
      ? "inventory-v2"
      : mode === "items-v2"
        ? "items-v2"
        : mode === "inventory"
          ? "inventory"
          : "items";

  const itemsV2Columns = useMemo(
    () =>
      buildItemsV2CatalogColumns({
        catalogMode,
        piecesView: isInventoryList ? piecesView : undefined,
        onItemDeleted: (itemId) => {
          if (selectedId === itemId) setSelectedId(null);
          refetch();
        },
      }),
    [catalogMode, isInventoryList, piecesView, refetch, selectedId]
  );

  const legacyColumns: ColumnDef<CatalogItem>[] = [
    {
      header: isInventoryList ? "Inventory Name" : "Item Name",
      className: "w-[260px] max-w-[260px] text-left",
      truncateCell: false,
      cell: (item) => (
        <div className="flex items-center gap-3 min-w-0 text-left">
          <div className="item-row-avatar group relative w-10 h-10 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 shrink-0 overflow-hidden transition-all duration-150 hover:border-[#A00000] hover:shadow-sm">
            {(() => {
              const preview = isInventoryList ? null : getCatalogItemPreview(item);
              const resolvedImg =
                preview?.variant === "image" ? getItemImageSrc(preview.path) || preview.path : null;
              if (resolvedImg) {
                return (
                  <img
                    src={resolvedImg}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                );
              }
              if (preview?.variant === "pdf") {
                return (
                  <PdfThumbnail
                    url={preview.path}
                    width={40}
                    height={40}
                    fit="cover"
                    className="w-full h-full"
                  />
                );
              }
              if (!isInventoryList && item.cadThumbnailUrl) {
                return <img src={item.cadThumbnailUrl} alt="" className="w-full h-full object-cover" />;
              }
              return (
                <span className="text-xs font-bold text-gray-500">
                  {itemDisplayName(item).slice(0, 2).toUpperCase()}
                </span>
              );
            })()}
          </div>
          <div className="min-w-0 flex items-start gap-2">
            <div className="min-w-0">
              <div className="font-semibold text-gray-900 flex items-center gap-1.5 min-w-0">
                {isInventoryList && hasInventoryCategory(item) && (
                  <img
                    src={starFilledIcon}
                    alt=""
                    className="w-4 h-4 shrink-0"
                    title={resolveInventoryCategoryLabel(item) || "Categorized"}
                  />
                )}
                <span className="truncate min-w-0 flex-1">{itemDisplayName(item)}</span>
                {isInventoryList && isLowStock(item) && (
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
    ...(isInventoryList
      ? [
          {
            header: mode === "inventory-v2" ? "Category" : "Vendor",
            className: "w-[150px] text-center",
            cell: (item: CatalogItem) => (
              <span className="text-gray-700 truncate block text-center">
                {mode === "inventory-v2"
                  ? resolveInventoryCategoryLabel(item) || "—"
                  : item.primaryVendorName || item.vendorName || "—"}
              </span>
            ),
          },
        ]
      : []),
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
      header: isInventoryList ? "Available" : "Expected Supply",
      className: "w-[140px] text-center",
      cell: (item) => {
        if (isInventoryList) {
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
          <ItemRowMenuV2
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

  const columns = isModernCatalog ? itemsV2Columns : legacyColumns;

  if (loading && isModernCatalog && !summary) {
    return (
      <DashboardLayout>
        <ItemsSkeleton />
      </DashboardLayout>
    );
  }

  if (loading && !isModernCatalog) {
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

  const piecesToolbar =
    isInventoryList && isModernCatalog ? (
      <CatalogV2ToolbarSelect
        id="inventory-pieces-view"
        ariaLabel="Pieces view"
        prefix="Pieces"
        value={piecesView}
        onChange={(v) => setPiecesView(v as typeof piecesView)}
        options={[
          { label: "All Pieces", value: "all" },
          { label: "Warehouse Pieces", value: "warehouse" },
          { label: "Free-Issue Pieces", value: "free_issue" },
        ]}
      />
    ) : null;

  return (
        <DashboardLayout hideHeader>
      <div
        data-inventory-list={isInventoryList ? "true" : undefined}
        className={`flex flex-col min-h-0 h-full w-full max-w-[1920px] mx-auto ${isModernCatalog ? "items-fp" : ""} ${isModernCatalog && entering ? "items-enter" : ""}`}
      >
        <div className="px-4 sm:px-6 md:px-8 pt-5 pb-3 w-full min-w-0 shrink-0 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
              {isInventoryList ? "Inventory Management" : "Items Management"}
            </h1>
          </div>
          <div className="items-head-actions flex items-center gap-3 flex-wrap justify-end">
            <button
              type="button"
              onClick={() => refetch()}
              className="flex items-center shrink-0 whitespace-nowrap px-5 py-2.5 bg-white border border-gray-300 text-gray-800 rounded-lg text-[14px] font-semibold hover:bg-gray-50 transition-colors"
            >
              <RefreshCw className="w-4 h-4 mr-2" strokeWidth={2.5} />
              Refresh Data
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex items-center justify-center shrink-0 whitespace-nowrap px-6 py-2.5 bg-[#A00000] text-white rounded-lg text-[14px] font-semibold hover:bg-[#8A0E1A] transition-colors shadow-[inset_4px_4px_12px_5px_#FF000096]"
            >
              <Plus className="w-4 h-4 mr-2" strokeWidth={2.5} />
              {isInventoryList ? "Create Inventory" : "Create Item"}
            </button>
            <NotificationBellButton />
          </div>
        </div>
        <div className="px-4 sm:px-6 md:px-8 pb-4 w-full min-w-0 shrink-0">
          {/* kpi5:start */}{mode === "items-v2" ? (
            <ItemsKpiCards summary={summary} items={items} activeId={activeFilter} onSelect={setActiveFilter} />
          ) : isInventoryList ? (
            <InventoryKpiCards items={items} activeId={activeFilter} onSelect={setActiveFilter} />
          ) : (
<ItemsSummaryCards
            summary={summary}
            highlight={summaryHighlight}
            useInventoryIcons={isCatalogV2List}
            showAmounts={false}
          />
          )}{/* kpi5:end */}
        </div>

        {isModernCatalog && activeFilter !== "all" && (
          <div className="fp-chip-row shrink-0">
            <button type="button" className="fp-chip" onClick={() => setActiveFilter("all")}>{activeFilter} &times;</button>
          </div>
        )}

        <div
          className={`flex flex-1 min-h-0 px-4 sm:px-6 md:px-8 pb-4 w-full items-stretch ${
            isModernCatalog || isCatalogV2List ? "" : "border-t border-gray-200"
          } ${(isModernCatalog || isCatalogV2List) && selectedItem ? "gap-0" : "gap-4"}`}
        >
          {isModernCatalog ? (
            <div
              className={
                selectedItem
                  ? `fp-split ${panelAnim ? `fp-panel-${panelAnim}` : ""} flex flex-1 min-w-0 min-h-0 w-full border border-[#E8E8E8] rounded-[10px] overflow-hidden bg-white items-stretch`
                  : "flex flex-1 min-w-0 min-h-0 w-full"
              }
            >
              <ThumbHoverPreview />
              <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden fp-list">
                <DataTable
                  visualVariant="catalog-v2"
                  compactToolbar={Boolean(selectedItem)}
                  connectedDetailPanel={Boolean(selectedItem)}
                  catalogSplitEmbedded={Boolean(selectedItem)}
                  toolbarAfterExport={piecesToolbar}
                  title={
                    isInventoryList ? "Inventory List" : "Item List"
                  }
                  description={`${items.length} entries`}
                  data={items}
                  columns={columns}
                  onRowClick={(item) => toggleItem(item.id)}
                  activeRowId={selectedId} boxedPagination={isModernCatalog}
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
                    if (f === "low stock") return isLowStock(item);
                    if (
                      f === "raw material" ||
                      f === "tooling" ||
                      f === "consumables & hardware" ||
                      f === "assemblies component"
                    ) {
                      return String(resolveInventoryCategoryLabel(item) || "").toLowerCase() === f;
                    }
                    if (f === "buy lot tracked" || f === "make sell") return String(item.item_type || "").toLowerCase() === f;
                    if (f === "make" || f === "buy" || f === "sell") return String(item.item_type || "").toLowerCase().includes(f);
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
                    if (isInventoryList) {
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
                  selectable={false}
                />
              </div>
              {selectedItem && (
                <ItemDetailPanelV2
                  key={selectedItem.id}
                  item={selectedItem}
                  mode={catalogMode}
                  catalogV2Chrome
                  catalogSplitEmbedded
                  onClose={closePanel}
                />
              )}
            </div>
          ) : isCatalogV2List && selectedItem ? (
            <div
              className="fp-split flex flex-1 min-w-0 min-h-0 w-full border border-[#E8E8E8] rounded-[10px] overflow-hidden bg-white items-stretch"
            >
              <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden fp-list">
                <DataTable
                  visualVariant="catalog-v2"
                  compactToolbar
                  connectedDetailPanel
                  catalogSplitEmbedded
                  toolbarAfterExport={piecesToolbar}
                  title={
                    mode === "inventory-v2" ? "Inventory List" : "Item List"
                  }
                  description={`${items.length} entries`}
                  data={items}
                  columns={columns}
                  onRowClick={(item) => setSelectedId((prev) => (prev === item.id ? null : item.id))}
                  activeRowId={selectedId} boxedPagination={mode === "items-v2"}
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
                    if (f === "buy lot tracked" || f === "make sell") return String(item.item_type || "").toLowerCase() === f; if (f === "make" || f === "buy" || f === "sell") return String(item.item_type || "").toLowerCase().includes(f); return (item.status || "active").toLowerCase() === f;
                  }}
                  sortOptions={[
                    { label: "Most Recent", value: "recent" },
                    { label: "Name A → Z", value: "name" },
                    { label: "Stock High → Low", value: "stock" },
                  ]}
                  activeSort={activeSort}
                  onSortChange={setActiveSort}
                  sortPredicate={(a, b, sortValue) => {
                    if (isInventoryList) {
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
                  selectable={false}
                />
              </div>
              <ItemDetailPanelV2
                key={selectedItem.id}
                item={selectedItem}
                mode={catalogMode}
                catalogV2Chrome
                catalogSplitEmbedded
                onClose={() => setSelectedId(null)}
              />
            </div>
          ) : (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden w-full fp-list">
            {isInventoryList && !isCatalogV2List && (
              <div className="mb-3 flex items-center justify-end gap-2 shrink-0">
                <label htmlFor="inventory-pieces-view-legacy" className="text-xs font-semibold text-gray-500">
                  Pieces
                </label>
                <select
                  id="inventory-pieces-view-legacy"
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
              visualVariant={isCatalogV2List ? "catalog-v2" : "default"}
              compactToolbar={isCatalogV2List && selectedItem != null}
              connectedDetailPanel={isCatalogV2List && selectedItem != null}
              toolbarAfterExport={piecesToolbar}
              title={isInventoryList ? "Inventory List" : "Item List"}
              description={`${items.length} entries`}
              data={items}
              columns={columns}
              onRowClick={(item) => setSelectedId((prev) => (prev === item.id ? null : item.id))}
              activeRowId={selectedId} boxedPagination={isModernCatalog}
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
                if (f === "buy lot tracked" || f === "make sell") return String(item.item_type || "").toLowerCase() === f; if (f === "make" || f === "buy" || f === "sell") return String(item.item_type || "").toLowerCase().includes(f); return (item.status || "active").toLowerCase() === f;
              }}
              sortOptions={[
                { label: "Most Recent", value: "recent" },
                { label: "Name A → Z", value: "name" },
                { label: "Stock High → Low", value: "stock" },
              ]}
              activeSort={activeSort}
              onSortChange={setActiveSort}
              sortPredicate={(a, b, sortValue) => {
                if (isInventoryList) {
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
              selectable={false}
            />
          </div>
          )}
        </div>
      </div>

      {mode === "inventory" ? (
        <CreateItemModal
          open={createOpen}
          mode="inventory"
          onClose={closeCreateModal}
          onCreated={() => {
            refetch();
          }}
        />
      ) : (
        <CreateItemModalV2
          open={createOpen}
          mode={catalogMode}
          addSizeParentId={mode === "inventory-v2" ? addSizeParentId : null}
          presetMaterialGrade={mode === "inventory-v2" ? createPresetMaterialGrade : null}
          presetMaterialForm={mode === "inventory-v2" ? createPresetMaterialForm : null}
          onClose={closeCreateModal}
          onCreated={(created) => {
            refetch();
            if (mode === "items-v2") {
              const newId = Number(created?.id ?? created?.itemId);
              if (Number.isFinite(newId) && newId > 0) {
                navigate(`/items-v2/view/${newId}`);
              }
            }
            if (mode === "inventory-v2") {
              const parentId = Number(
                created?.parent?.id ?? created?.parentId ?? created?.id ?? created?.itemId
              );
              const grade = String(created?.parent?.material_grade ?? created?.material_grade ?? "").trim();
              if (Number.isFinite(parentId) && parentId > 0) {
                const q = grade ? `?grade=${encodeURIComponent(grade)}` : "";
                navigate(`/inventory-v2/view/${parentId}${q}`);
              }
            }
          }}
        />
      )}
    </DashboardLayout>
  );
};
