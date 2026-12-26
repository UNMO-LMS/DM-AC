import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ExternalLink,
  Package,
  Store,
  AlignLeft,
  User,
  MapPin,
  Ruler,
  Calendar,
  CalendarClock,
  Settings,
  Home,
  FileText,
  GitBranch,
  X,
} from "lucide-react";
import { itemService } from "../../api/itemService";
import { getCatalogItemPreview, getItemImageSrc, graphMonthLabel } from "../../lib/itemDetailUtils";
import { PdfThumbnail } from "../shared/PdfThumbnail";
import { CatalogItemCoverEmblem } from "./CatalogItemCoverEmblem";
import { isBuyItem, isMakeItem, itemDisplayName } from "../../lib/itemFilters";
import basicInfoIcon from "../../assets/inventory/basic-info.svg";
import calendarSectionIcon from "../../assets/inventory/calendar.svg";
import supplySummaryIcon from "../../assets/inventory/summary.svg";
import {
  CatalogV2DetailInfoCard,
  CatalogV2DetailTabBar,
  CatalogV2SupplyEmptyState,
  CatalogV2SupplyTableHead,
  CatalogV2ViewDetailsButton,
  InventoryV2DetailHeaderMeta,
  inv2DetailPoppins,
} from "./inventoryV2DetailPanelUi";
import type { CatalogItem } from "../../types/item.types";
import { Card } from "../ui/Card";
import { StatusBadge } from "../ui/StatusBadge";
import { ItemSummaryCard } from "../ui/item-summary-card";

type TabId = "details" | "inventory" | "supply" | "vendors";
type SupplySubTab = "source" | "grn";

interface Props {
  item: CatalogItem;
  mode: "items" | "items-v2" | "inventory" | "inventory-v2";
  /** Match catalog list chrome (border, tabs) when opened beside v2 table. */
  catalogV2Chrome?: boolean;
  /** Render inside catalog split shell (no separate outer border). */
  catalogSplitEmbedded?: boolean;
  onClose: () => void;
}

interface SourceRow {
  source: string;
  change: number;
  status: string;
  date: string | null;
  type: "PO" | "Job" | "SO";
  sourceId?: number;
  expectedOnHand?: number;
}

function getFallbackInventory(item: CatalogItem) {
  const inv = item.inventory;
  return {
    quantityOnHand: Number(inv?.quantityOnHand ?? 0),
    quantityAvailable: Number(inv?.quantityAvailable ?? 0),
    quantityReserved: Number(inv?.quantityReserved ?? 0),
    quantityIncoming: Number(inv?.quantityIncoming ?? 0),
    reorderLevel: Number((inv as any)?.reorderLevel ?? item.minimum_stock_level ?? item.minStockOnHand ?? 0),
    restockLevel: Number((inv as any)?.restockLevel ?? item.maximum_stock_level ?? 0),
  };
}

export const ItemDetailPanelV2: React.FC<Props> = ({
  item,
  mode,
  catalogV2Chrome = false,
  catalogSplitEmbedded = false,
  onClose,
}) => {
  const inventoryLike = mode === "inventory" || mode === "inventory-v2";
  const isModernPanel = mode === "items-v2" || inventoryLike;
  const [tab, setTab] = useState<TabId>(inventoryLike ? "inventory" : "supply");
  const [supplySubTab, setSupplySubTab] = useState<SupplySubTab>("source");
  const [showGraph, setShowGraph] = useState(true);
  const [sourceQuery, setSourceQuery] = useState("");
  const [supplySort, setSupplySort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  // Click: ascending -> descending -> normal order
  const toggleSupplySort = (key: string) =>
    setSupplySort((prev) =>
      prev?.key !== key ? { key, dir: "asc" } : prev.dir === "asc" ? { key, dir: "desc" } : null
    );
  const compareSources = (a: SourceRow, b: SourceRow) => {
    if (!supplySort) return 0;
    const value = (row: SourceRow): string | number => {
      if (supplySort.key === "change") return row.change || 0;
      if (supplySort.key === "expected") return row.expectedOnHand ?? 0;
      if (supplySort.key === "date") return row.date ? new Date(row.date).getTime() : 0;
      return String((supplySort.key === "status" ? row.status : row.source) || "");
    };
    const x = value(a);
    const y = value(b);
    const diff =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
    return supplySort.dir === "asc" ? diff : -diff;
  };
  const [loading, setLoading] = useState(false);
  const [inventory, setInventory] = useState<any>(() => getFallbackInventory(item));
  const [supply, setSupply] = useState<any>(null);
  const [history, setHistory] = useState<any>(null);
  const [vendors, setVendors] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  const catalogItemsMode = mode === "items" || mode === "items-v2";

  useEffect(() => {
    setTab(
      catalogV2Chrome
        ? catalogItemsMode
          ? mode === "items-v2" ? "supply" : "inventory"
          : "details"
        : inventoryLike
          ? "inventory"
          : "supply"
    );
    setSupplySubTab("source");
    setInventory(getFallbackInventory(item));
    setSupply(null);
    setHistory(null);
    setVendors([]);
    setQuotations([]);
  }, [item.id, mode, catalogV2Chrome, inventoryLike, catalogItemsMode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        if (tab === "inventory") {
          const payload = await itemService.getInventory(item.id);
          const record =
            payload?.inventory && typeof payload.inventory === "object"
              ? payload.inventory
              : payload?.quantityOnHand != null
                ? payload
                : null;
          if (!cancelled) {
            setInventory(
              record
                ? {
                    ...record,
                    quantityOnHand: Number(record.quantityOnHand ?? item.inventory?.quantityOnHand ?? 0),
                    quantityAvailable: Number(record.quantityAvailable ?? item.inventory?.quantityAvailable ?? 0),
                    quantityReserved: Number(record.quantityReserved ?? item.inventory?.quantityReserved ?? 0),
                    quantityIncoming: Number(record.quantityIncoming ?? item.inventory?.quantityIncoming ?? 0),
                    reorderLevel:
                      record.reorderLevel ?? item.minimum_stock_level ?? item.minStockOnHand ?? 0,
                    restockLevel: record.restockLevel ?? item.maximum_stock_level ?? 0,
                  }
                : getFallbackInventory(item)
            );
          }
        } else if (tab === "supply") {
          const [s, h] = await Promise.all([
            itemService.getExpectedSupply(item.id),
            itemService.getHistory(item.id),
          ]);
          if (!cancelled) {
            setSupply(s);
            setHistory(h);
          }
        } else if (tab === "vendors") {
          const [v, q, h] = await Promise.all([
            itemService.getVendors(item.id),
            itemService.getQuotations(item.id),
            itemService.getHistory(item.id),
          ]);
          if (!cancelled) {
            setVendors(v);
            setQuotations(q);
            setHistory(h);
          }
        }
      } catch {
        if (!cancelled && tab === "inventory") {
          setInventory(getFallbackInventory(item));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.id, tab]);

  const sourceTableWithExpected = useMemo(() => {
    const sourceTable: SourceRow[] = history?.sourceTable ?? [];
    let running = supply?.onHand ?? item.inventory?.quantityOnHand ?? 0;
    return sourceTable.map((src) => {
      running += src.change;
      return { ...src, expectedOnHand: Math.max(0, running) };
    });
  }, [history, supply, item]);

  const poCount = (history?.sourceTable ?? []).filter((s: SourceRow) => s.type === "PO").length;
  const demandCount = (history?.sourceTable ?? []).filter(
    (s: SourceRow) => s.type === "SO" || s.type === "Job"
  ).length;
  const grnTable = history?.grnTable ?? [];

  const chartData = useMemo(() => {
    const pts = supply?.graphData ?? [];
    return pts.map((p: { date: string; quantity: number }) => ({
      label: graphMonthLabel(p.date),
      quantity: p.quantity,
    }));
  }, [supply]);

  const tabs: { id: TabId; label: string }[] = [];
  if (!catalogItemsMode || mode === "items-v2") {
    tabs.push({ id: "details", label: "Details" });
  }
  tabs.push({ id: "inventory", label: "Inventory" }, { id: "supply", label: isModernPanel ? "Expected Supply" : "Supply" });
  if (!catalogItemsMode) {
    tabs.push({ id: "vendors", label: "Vendors" });
  }

  const viewPath =
    mode === "inventory-v2"
      ? item.v2GradeHub?.materialGrade
        ? `/inventory-v2/view/${item.id}?grade=${encodeURIComponent(item.v2GradeHub.materialGrade)}`
        : `/inventory-v2/view/${item.id}`
      : mode === "items-v2"
        ? `/items-v2/view/${item.id}`
        : `/items/view/${item.id}${mode === "inventory" ? "?from=inventory" : ""}`;

  const panelTitle = itemDisplayName(item);
  const itemPreview = inventoryLike ? null : getCatalogItemPreview(item);

  const createdOnLabel = item.createdAt
    ? new Date(item.createdAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
  const updatedOnLabel = item.updatedAt
    ? new Date(item.updatedAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
  const statusLabel = String(item.status || "Active")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div
      ref={panelRef}
      data-panel={isModernPanel ? "fp-panel" : undefined}
      className={
        catalogSplitEmbedded
          ? "w-full min-w-[280px] max-w-[420px] sm:w-[min(420px,38vw)] lg:w-[420px] shrink-0 bg-white flex flex-col overflow-hidden min-h-0 self-stretch border-l border-[#E8E8E8]"
          : catalogV2Chrome
            ? "w-full min-w-0 sm:min-w-[280px] sm:max-w-[420px] sm:w-[38%] lg:w-[420px] shrink-0 bg-white border border-[#E8E8E8] rounded-[10px] rounded-l-none flex flex-col overflow-hidden min-h-0 self-stretch"
            : "w-full sm:w-[420px] max-w-full shrink-0 bg-white rounded-2xl border-2 border-gray-300 shadow-md flex flex-col overflow-hidden"
      }
    >
      {catalogV2Chrome ? (
        <>
          <div className={`relative px-4 sm:px-5 pt-3 pb-2 bg-white min-w-0 ${inv2DetailPoppins}`}>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="absolute right-3 top-3 z-10 rounded-lg p-1 text-[#858585] hover:bg-black/5 hover:text-[#363636] transition-colors"
            >
              <X className="h-5 w-5" strokeWidth={2} />
            </button>
            <div className="flex items-center gap-3 min-w-0 flex-1 pr-8">
              <CatalogItemCoverEmblem
                item={item}
                label={panelTitle}
                inventoryLike={inventoryLike}
                interactive={!inventoryLike}
              />
              <div className="min-w-0 flex-1 flex flex-col justify-center">
                <h2 className="text-[18px] font-bold leading-tight text-black truncate">{panelTitle}</h2>
                {mode === "inventory-v2" && <InventoryV2DetailHeaderMeta item={item} />}
                {(mode === "items-v2" || mode === "inventory") && (
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    {item.revision ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                        Rev {item.revision}
                      </span>
                    ) : null}
                    {item.itemSubtitle?.trim() ? (
                      <p className={`${inv2DetailPoppins} text-[12px] font-medium text-[#727272] truncate`}>
                        {item.itemSubtitle.trim()}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="px-4 sm:px-5 pb-2 shrink-0">
            <CatalogV2DetailTabBar
              tabs={tabs}
              activeId={tab}
              onChange={(id) => setTab(id as TabId)}
            />
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-3 sm:py-4 border-b border-gray-100 bg-white min-w-0">
            <div className="min-w-0">
              <div className="text-lg font-semibold text-[#1F192F] truncate">{panelTitle}</div>
              <div className="text-sm text-gray-500 truncate mt-0.5">
                {item.itemSubtitle?.trim() || ""}
              </div>
            </div>
            <button type="button" onClick={onClose} className="text-sm font-semibold text-gray-400 hover:text-gray-700">
              Close
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 sm:gap-2 px-6 py-2.5 sm:py-3 border-b border-gray-200">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center justify-center px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors shrink-0 ${
                  tab === t.id
                    ? "bg-[#A00000] text-white shadow-sm"
                    : "bg-white text-gray-600 border border-gray-200 hover:border-gray-300 hover:text-gray-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </>
      )}

      <div
        className={`flex-1 overflow-y-auto text-sm text-gray-700 min-h-0 ${
          catalogV2Chrome ? "px-4 sm:px-5 pt-2 pb-3" : "p-6"
        }`}
      >
        {tab === "details" && (
          <div className="space-y-4">
            {isModernPanel && catalogV2Chrome ? (
              <ItemSummaryCard
                name={panelTitle}
                description={item.itemSubtitle || item.description || ""}
                status={statusLabel}
                unit={item.unit_of_measure || "Pieces"}
                media={
                  itemPreview?.variant === "pdf" ? (
                    <PdfThumbnail url={itemPreview.path} width={96} height={96} fit="cover" className="w-full h-full" />
                  ) : itemPreview?.variant === "image" || (!inventoryLike && item.cadThumbnailUrl) ? (
                    <img
                      src={
                        itemPreview?.variant === "image"
                          ? getItemImageSrc(itemPreview.path) || itemPreview.path
                          : item.cadThumbnailUrl || undefined
                      }
                      alt={panelTitle}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-xl font-bold text-gray-400">{panelTitle.slice(0, 2).toUpperCase()}</span>
                  )
                }
                stock={{
                  onHand: Number(inventory?.quantityOnHand ?? 0),
                  available: Number(inventory?.quantityAvailable ?? 0),
                  reserved: Number(inventory?.quantityReserved ?? 0),
                  incoming: Number(inventory?.quantityIncoming ?? 0),
                }}
                details={[
                  { icon: <GitBranch size={13} />, label: "Revision", value: String(item.revision || "\u2014") },
                  { icon: <MapPin size={13} />, label: "Location", value: String(item.location || "\u2014") },
                  { icon: <User size={13} />, label: "Vendor", value: String(item.primaryVendorName || item.vendorName || "\u2014") },
                  { icon: <Ruler size={13} />, label: "Unit Type", value: String(item.unit_of_measure || "Pieces") },
                  { icon: <Calendar size={13} />, label: "Created On", value: createdOnLabel },
                  { icon: <CalendarClock size={13} />, label: "Last Updated", value: updatedOnLabel },
                ]}
              />
            ) : catalogV2Chrome ? (
              <>
                <CatalogV2DetailInfoCard
                  title="Basic Information"
                  icon={<img src={basicInfoIcon} alt="" className="h-4 w-4" />}
                  rows={[
                    { label: "Name", value: panelTitle },
                    { label: "Revision", value: item.revision || "—" },
                    {
                      label: "Description",
                      value: item.itemSubtitle || item.description || "—",
                    },
                    { label: "Location", value: item.location || "—" },
                    { label: "Unit Type", value: item.unit_of_measure || "Pieces" },
                    {
                      label: "Vendor",
                      value: item.primaryVendorName || item.vendorName || "—",
                    },
                  ]}
                />
                <CatalogV2DetailInfoCard
                  title="Dates & Status"
                  icon={<img src={calendarSectionIcon} alt="" className="h-4 w-4" />}
                  rows={[
                    { label: "Created On", value: createdOnLabel },
                    { label: "Last Updated", value: updatedOnLabel },
                    { label: "Status", value: statusLabel },
                  ]}
                />
              </>
            ) : (
              <>
                <div className="flex justify-center mb-4">
                  {(() => {
                    if (itemPreview?.variant === "image") {
                      return (
                        <img
                          src={getItemImageSrc(itemPreview.path) || itemPreview.path}
                          alt={panelTitle}
                          className="w-[120px] h-[120px] object-cover border border-gray-200 rounded-xl"
                        />
                      );
                    }
                    if (itemPreview?.variant === "pdf") {
                      return (
                        <div className="w-[120px] h-[120px] border border-gray-200 rounded-xl overflow-hidden flex items-center justify-center bg-white">
                          <PdfThumbnail
                            url={itemPreview.path}
                            width={120}
                            height={120}
                            fit="cover"
                            className="w-full h-full"
                          />
                        </div>
                      );
                    }
                    if (!inventoryLike && item.cadThumbnailUrl) {
                      return (
                        <img
                          src={item.cadThumbnailUrl}
                          alt={panelTitle}
                          className="w-[120px] h-[120px] object-cover border border-gray-200 rounded-xl"
                        />
                      );
                    }
                    return (
                      <div className="w-[120px] h-[120px] bg-gray-50 flex items-center justify-center text-gray-400 border border-gray-200 select-none rounded-xl">
                        <span className="text-xl font-bold text-gray-500">
                          {panelTitle.slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                    );
                  })()}
                </div>
                <Card padding="none" className="overflow-hidden shadow-sm">
                  <DetailsRow icon={<FileText className="w-4 h-4" />} label="Name" value={panelTitle} />
                  <DetailsRow
                    icon={<GitBranch className="w-4 h-4" />}
                    label="Revision"
                    value={item.revision || "—"}
                  />
                  <DetailsRow
                    icon={<AlignLeft className="w-4 h-4" />}
                    label="Description"
                    value={item.itemSubtitle || item.description || "—"}
                  />
                  {inventoryLike && mode !== "inventory-v2" && (
                    <DetailsRow
                      icon={<User className="w-4 h-4" />}
                      label="Vendor"
                      value={item.primaryVendorName || item.vendorName || "—"}
                    />
                  )}
                  {inventoryLike && mode === "inventory-v2" && (item.primaryVendorName || item.vendorName) && (
                    <DetailsRow
                      icon={<User className="w-4 h-4" />}
                      label="Vendor"
                      value={item.primaryVendorName || item.vendorName || "—"}
                    />
                  )}
                  <DetailsRow icon={<MapPin className="w-4 h-4" />} label="Location" value={item.location || "—"} />
                  <DetailsRow icon={<Ruler className="w-4 h-4" />} label="Unit Type" value={item.unit_of_measure || "—"} />
                  <DetailsRow icon={<Calendar className="w-4 h-4" />} label="Created On" value={createdOnLabel} />
                  <DetailsRow icon={<CalendarClock className="w-4 h-4" />} label="Last Updated" value={updatedOnLabel} />
                  <DetailsRow
                    icon={<Settings className="w-4 h-4" />}
                    label="Status"
                    value={<StatusBadge status={item.status || "Active"} />}
                  />
                </Card>
              </>
            )}

            {!catalogV2Chrome && (
              <div className="pt-2 flex flex-col sm:flex-row flex-wrap gap-2 w-full min-w-0">
                <Link
                  to={viewPath}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#BF0B1B] text-white text-xs font-semibold hover:bg-[#9A0917] w-full sm:w-auto"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" /> View full details
                </Link>
                <Link
                  to={`/items/edit/${item.id}`}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 w-full sm:w-auto"
                >
                  Edit {inventoryLike ? "inventory" : "item"}
                </Link>
                {inventoryLike && (
                  <Link
                    to={`/inventory/adjust?itemId=${item.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    <Package className="w-3.5 h-3.5" /> Adjust stock
                  </Link>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "inventory" && (
          <div className="space-y-2.5">
            {(() => {
              const inv = inventory ?? getFallbackInventory(item);
              if (isModernPanel) {
                const rows: [string, React.ReactNode][] = [
                  ["On Hand", inv.quantityOnHand ?? 0],
                  ["Available", inv.quantityAvailable ?? 0],
                  ["Reserved", inv.quantityReserved ?? 0],
                  ["On Order", inv.quantityIncoming ?? 0],
                  ["Reorder Level", inv.reorderLevel ?? 0],
                  ["Restock", inv.restockLevel ?? 0],
                ];
                return (
                  <dl className="fp-invlist">
                    {rows.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                );
              }
              return (
                <>
                  <InventoryCard icon={<Home className="w-5 h-5 text-purple-600" />} iconBg="bg-purple-100" label="On Hand" value={inv.quantityOnHand ?? 0} />
                  <InventoryCard icon={<Package className="w-5 h-5 text-orange-600" />} iconBg="bg-orange-100" label="Available" value={inv.quantityAvailable ?? 0} />
                  <InventoryCard icon={<AlignLeft className="w-5 h-5 text-teal-600" />} iconBg="bg-teal-100" label="Reserved" value={inv.quantityReserved ?? 0} />
                  <InventoryCard icon={<ExternalLink className="w-5 h-5 text-red-600" />} iconBg="bg-red-100" label="On Order" value={inv.quantityIncoming ?? 0} />
                  <InventoryCard icon={<CalendarClock className="w-5 h-5 text-pink-600" />} iconBg="bg-pink-100" label="Reorder Level" value={inv.reorderLevel ?? 0} />
                  <InventoryCard icon={<Calendar className="w-5 h-5 text-green-600" />} iconBg="bg-green-100" label="Restock" value={inv.restockLevel ?? 0} />
                </>
              );
            })()}
          </div>
        )}

        {tab === "supply" && (
          loading ? (
            <p className="text-gray-400 text-center py-8">Loading supply data…</p>
          ) : (
          <div className="flex flex-col min-h-0 gap-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-[#1F192F]">Expected On Hand Supply</h3>
                <button type="button" onClick={() => setShowGraph((v) => !v)} className="text-xs font-medium text-gray-500 hover:text-gray-900">
                  {showGraph ? "Hide Graph" : "Show Graph"}
                </button>
              </div>
              <Card padding="sm" className={showGraph ? "fp-graph h-[170px] bg-white flex items-center justify-center" : "hidden"}>
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6B7280" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#6B7280" }} allowDecimals={false} domain={[0, (dataMax: number) => Math.max(4, dataMax + 2)]} />
                      <Tooltip />
                      <Area
                        type={isModernPanel ? "stepAfter" : "monotone"}
                        dataKey="quantity"
                        stroke={isModernPanel ? "#76C8F4" : "#BF0B1B"}
                        strokeWidth={2}
                        fill="#76C8F4"
                        fillOpacity={isModernPanel ? 0.85 : 0}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="text-xs text-gray-400">
                    No forecast data
                  </div>
                )}
              </Card>
            </div>

            <div className="fp-metrics grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5">
              <MetricCard
                label="On Hand"
                value={supply?.onHand ?? item.inventory?.quantityOnHand ?? 0}
                sub={`${supply?.available ?? item.inventory?.quantityAvailable ?? 0} Available`}
              />
              <MetricCard
                label="Incoming"
                value={supply?.incoming ?? 0}
                sub={`${poCount} POs`}
                accent="green"
              />
              <MetricCard
                label="Demand"
                value={supply?.demand ?? 0}
                sub={`${demandCount} Jobs/SOs`}
                accent="red"
              />
            </div>

            <div className="flex flex-col min-h-0 flex-1">
              <div className="flex gap-4 border-b border-gray-200 mb-2.5">
                <button
                  type="button"
                  onClick={() => setSupplySubTab("source")}
                  className={`pb-2 text-sm border-b-2 -mb-px ${supplySubTab === "source"
                    ? "border-[#BF0B1B] text-[#BF0B1B] font-semibold"
                    : "border-transparent text-gray-500 font-medium"
                    }`}
                >
                  Source
                </button>
                <button
                  type="button"
                  onClick={() => setSupplySubTab("grn")}
                  className={`pb-2 text-sm border-b-2 -mb-px ${supplySubTab === "grn"
                    ? "border-[#BF0B1B] text-[#BF0B1B] font-semibold"
                    : "border-transparent text-gray-500 font-medium"
                    }`}
                >
                  GRN
                </button>
              </div>

              {supplySubTab === "source" ? (
                <div className="flex flex-col min-h-0">
                  <h3
                    className={`text-sm font-semibold text-[#1F192F] mb-3 ${
                      catalogV2Chrome ? inv2DetailPoppins : ""
                    }`}
                  >
                    Expected supply sources
                  </h3>
                  <input
                    type="text"
                    value={sourceQuery}
                    onChange={(e) => setSourceQuery(e.target.value)}
                    placeholder="Search"
                    className="w-full h-9 mb-2 px-3 rounded-md border border-[#E5E7E9] text-xs"
                  />
                  <div
                    className={
                      catalogV2Chrome
                        ? "border border-[#E8E8E8] rounded-[10px] overflow-auto flex-1 max-h-[280px] bg-white"
                        : "border border-gray-200 rounded-lg overflow-auto flex-1 max-h-[280px]"
                    }
                  >
                    <table className="w-full min-w-0 text-xs border-collapse">
                      {catalogV2Chrome ? (
                        <CatalogV2SupplyTableHead
                          sort={supplySort}
                          onSort={isModernPanel ? toggleSupplySort : undefined}
                          columns={[
                            { key: "source", label: "Source" },
                            { key: "change", label: "Qty Change" },
                            { key: "status", label: "Status" },
                            { key: "date", label: "Order Date" },
                            { key: "expected", label: "Expected" },
                          ]}
                        />
                      ) : (
                        <thead className="sticky top-0 bg-white shadow-sm z-10">
                          <tr className="border-b-2 border-gray-200">
                            <th className="text-left px-4 py-3 text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
                              Source
                            </th>
                            <th className="text-left px-4 py-3 text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
                              Change
                            </th>
                            <th className="text-left px-4 py-3 text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
                              Status
                            </th>
                            <th className="text-left px-4 py-3 text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
                              Date
                            </th>
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {sourceTableWithExpected.length > 0 ? (
                          sourceTableWithExpected
                          .filter((s) => `${s.source} ${s.status} ${String(s.status).replace(/_/g, " ")}`.toLowerCase().includes(sourceQuery.toLowerCase()))
                          .sort(compareSources)
                          .map((src, idx) => (
                            <tr
                              key={idx}
                              className={
                                catalogV2Chrome
                                  ? "border-b border-[#E8E8E8] hover:bg-[#FAFAFA]"
                                  : "border-b border-gray-100 hover:bg-gray-50"
                              }
                            >
                              <td
                                className={`px-3 py-2.5 font-medium text-[#363636] whitespace-nowrap ${
                                  catalogV2Chrome ? inv2DetailPoppins : "px-4 py-3 text-[#1F192F]"
                                }`}
                              >
                                <span className="fp-src">{String(src.source || "N/A").split(" / ").concat(isModernPanel && !String(src.source || "").includes(" / ") && item.itemId ? [String(item.itemId)] : []).map((part, i) => <span key={i}>{part}</span>)}</span>
                              </td>
                              <td className={catalogV2Chrome ? "px-3 py-2.5" : "px-4 py-3 whitespace-nowrap"}>
                                <span
                                  className={`font-medium ${src.change > 0 ? "text-green-600" : "text-red-500"}`}
                                >
                                  {src.change <= 0 && <i className="fp-edit" aria-hidden="true" />}<i className={`fp-qty ${src.change > 0 ? "fp-qty-up" : "fp-qty-down"}`}>{src.change > 0 ? "↑" : "↓"}</i> {Math.abs(src.change || 0)}
                                </span>
                              </td>
                              <td className={catalogV2Chrome ? "px-3 py-2.5" : "px-4 py-3 whitespace-nowrap"}>
                                <span className={`fp-st ${/progress/i.test(src.status) ? "fp-st-prog" : /sched/i.test(src.status) ? "fp-st-sched" : ""}`}>{String(src.status || "").replace(/_/g, " ")}</span>
                              </td>
                              <td
                                className={
                                  catalogV2Chrome
                                    ? `px-3 py-2.5 whitespace-nowrap text-[#858585] text-xs font-medium ${inv2DetailPoppins}`
                                    : "px-4 py-3 whitespace-nowrap text-gray-500 text-xs font-medium"
                                }
                              >
                                {src.date
                                  ? new Date(src.date).toLocaleDateString(isModernPanel ? "en-US" : "en-GB", {
                                      day: "2-digit",
                                      month: "2-digit",
                                      year: "2-digit",
                                    })
                                  : "—"}
                              </td>
                              <td className="px-3 py-2.5 text-right font-semibold">{src.expectedOnHand}</td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="p-0">
                              {catalogV2Chrome ? (
                                <CatalogV2SupplyEmptyState
                                  iconSrc={supplySummaryIcon}
                                  message={
                                    isBuyItem(item)
                                      ? "No purchase orders or jobs found for this item"
                                      : isMakeItem(item)
                                        ? "No sales orders or production jobs found for this item"
                                        : "No history found for this item"
                                  }
                                />
                              ) : (
                                <div className="text-center py-8 text-gray-500 text-xs">
                                  {isBuyItem(item)
                                    ? "No purchase orders or jobs found for this item"
                                    : isMakeItem(item)
                                      ? "No sales orders or production jobs found for this item"
                                      : "No history found for this item"}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col min-h-0">
                  <h3
                    className={`text-sm font-semibold text-[#1F192F] mb-2 ${
                      catalogV2Chrome ? inv2DetailPoppins : ""
                    }`}
                  >
                    Goods receipts (GRN)
                  </h3>
                  {!catalogV2Chrome && (
                    <p className="text-xs text-gray-500 mb-2.5">
                      Receipts where this item was received on a PO.
                    </p>
                  )}
                  <div
                    className={
                      catalogV2Chrome
                        ? "border border-[#E8E8E8] rounded-[10px] overflow-auto flex-1 max-h-[280px] bg-white"
                        : "border border-gray-200 rounded-lg overflow-auto flex-1 max-h-[280px]"
                    }
                  >
                    <table className="w-full min-w-0 text-xs border-collapse">
                      {catalogV2Chrome ? (
                        <CatalogV2SupplyTableHead
                          columns={[
                            { key: "grn", label: "GRN" },
                            { key: "qty", label: "Qty" },
                            { key: "status", label: "Status" },
                          ]}
                        />
                      ) : (
                        <thead className="sticky top-0 bg-white shadow-sm z-10">
                          <tr className="border-b-2 border-gray-200">
                            <th className="text-left px-4 py-3 text-[11px] font-semibold text-gray-500 uppercase">
                              GRN
                            </th>
                            <th className="text-left px-4 py-3 text-[11px] font-semibold text-gray-500 uppercase">
                              Qty
                            </th>
                            <th className="text-left px-4 py-3 text-[11px] font-semibold text-gray-500 uppercase">
                              Status
                            </th>
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {grnTable.length > 0 ? (
                          grnTable.map((row: any, idx: number) => (
                            <tr
                              key={idx}
                              className={
                                catalogV2Chrome ? "border-b border-[#E8E8E8]" : "border-b border-gray-100"
                              }
                            >
                              <td className={catalogV2Chrome ? "px-3 py-2.5" : "px-4 py-3"}>
                                <Link
                                  to={`/goods-received/edit/${row.grnId}`}
                                  className="text-blue-600 font-semibold underline"
                                >
                                  {(row.lotNumber ? `${row.lotNumber} · ` : "") + (row.grnNumber || "GRN")}
                                </Link>
                              </td>
                              <td className={catalogV2Chrome ? "px-3 py-2.5 font-medium" : "px-4 py-3 font-medium"}>
                                {Number(row.receivedQty) || 0}
                              </td>
                              <td className={catalogV2Chrome ? "px-3 py-2.5" : "px-4 py-3"}>
                                <StatusBadge status={row.status || "Received"} />
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={3} className="p-0">
                              {catalogV2Chrome ? (
                                <CatalogV2SupplyEmptyState
                                  iconSrc={supplySummaryIcon}
                                  message="No goods receipts (GRN) recorded for this item yet."
                                />
                              ) : (
                                <div className="text-center py-8 text-gray-500 text-xs px-4">
                                  No goods receipts (GRN) recorded for this item yet.
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
          )
        )}

        {tab === "vendors" && (
          loading ? (
            <p className="text-gray-400 text-center py-8">Loading vendors…</p>
          ) : (
          <div className="space-y-6">
            {!isBuyItem(item) ? (
              <div className="flex flex-col items-center justify-center text-center py-10 border border-gray-200 rounded-xl bg-white shadow-sm mt-2">
                <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mb-4">
                  <Home className="w-8 h-8 text-[#BF0B1B]" />
                </div>
                <p className="text-gray-900 font-semibold mb-1">Vendor management is only available for "Buy" type items.</p>
                <p className="text-gray-500 text-sm">This Item is of {item.item_type || "Make/Sell"}.</p>
              </div>
            ) : vendors.length === 0 ? (
              <p className="text-gray-400 flex items-center gap-2 pt-2">
                <Store className="w-4 h-4" /> No linked vendors
              </p>
            ) : (
              <div className="space-y-3 pt-2">
                {vendors.map((v) => (
                  <Card key={v.id || v.vendorId} padding="sm">
                    <div className="font-semibold text-gray-900">
                      {v.vendorName || v.vendor?.vendorName || `Vendor #${v.vendorId}`}
                      {v.isPrimary && (
                        <span className="ml-2 text-[10px] uppercase bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded">
                          Primary
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      £{Number(v.unitPrice || 0).toFixed(2)} per unit
                    </div>
                  </Card>
                ))}
              </div>
            )}

            <div className="pt-2">
              <h3 className="text-[#1F192F] font-semibold mb-3">Vendor Summary</h3>
              <div className="grid grid-cols-2 gap-3">
                <Card padding="sm">
                  <div className="text-xs text-gray-500 mb-1.5 font-medium">Preferred Vendor</div>
                  <div className="text-xl font-bold text-orange-500">
                    {vendors.filter((v: any) => v.isPrimary).length}
                  </div>
                </Card>
                <Card padding="sm">
                  <div className="text-xs text-gray-500 mb-1.5 font-medium">Active Vendors</div>
                  <div className="text-xl font-bold text-blue-500">{vendors.length}</div>
                </Card>
                <Card padding="sm">
                  <div className="text-xs text-gray-500 mb-1.5 font-medium">Total Quotations</div>
                  <div className="text-xl font-bold text-green-500">{quotations.length}</div>
                </Card>
                <Card padding="sm">
                  <div className="text-xs text-gray-500 mb-1.5 font-medium">Last Purchase</div>
                  <div className="text-xl font-bold text-gray-900">
                    {(() => {
                      const po = (history?.sourceTable ?? []).find((s: SourceRow) => s.type === "PO" && s.date);
                      return po?.date ? new Date(po.date).toLocaleDateString() : "—";
                    })()}
                  </div>
                </Card>
              </div>
            </div>
          </div>
          )
        )}

        {catalogV2Chrome && (
          <div className={`fp-viewbtn pt-4 mt-2 ${inv2DetailPoppins}`}>
            <CatalogV2ViewDetailsButton href={viewPath} />
          </div>
        )}
      </div>
    </div>
  );
};

const DetailsRow = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) => (
  <div className="flex items-center px-4 py-3 border-b border-gray-100 last:border-0 hover:bg-gray-50">
    <div className="w-8 flex-shrink-0 text-gray-400">{icon}</div>
    <div className="w-32 flex-shrink-0 text-gray-600 font-medium text-sm">{label}</div>
    <div className="flex-1 text-gray-900 font-medium text-sm">{value}</div>
  </div>
);

const InventoryCard = ({ icon, iconBg, label, value }: { icon: React.ReactNode; iconBg: string; label: string; value: React.ReactNode }) => (
  <Card padding="sm" className="flex items-center gap-4">
    <div className={`w-11 h-11 flex items-center justify-center rounded-xl ${iconBg}`}>
      {icon}
    </div>
    <div>
      <div className="text-gray-500 text-[11px] font-semibold uppercase tracking-wider mb-0.5">{label}</div>
      <div className="text-[#1F192F] font-bold text-[17px]">{value}</div>
    </div>
  </Card>
);

const MetricCard = ({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: number;
  sub: string;
  accent?: "green" | "red";
}) => (
  <Card padding="sm" className={`fp-metric fp-metric-${accent ?? "hand"} bg-gray-50`}>
    <div className="text-xs text-gray-500 mb-1.5">
      {accent === "green" && <span className="text-green-600">↑ </span>}
      {accent === "red" && <span className="text-red-500">↓ </span>}
      {label}
    </div>
    <div className="text-xl font-semibold text-[#1F192F]">{value}</div>
    <div className="text-[11px] text-gray-500 mt-1">{sub}</div>
  </Card>
);

