import { useEffect, useRef } from "react";
import { ManagementKpiCards, type ManagementKpiCardItem } from "../dashboard/ManagementKpiCards";
import { formatMoney } from "../../lib/quotationMath";
import { calculateTrendData } from "../../lib/trendUtils";
import { isLowStock, resolveInventoryCategoryLabel } from "../../lib/itemFilters";
import {
  ASSEMBLIES_COMPONENT_CATEGORY,
  CONSUMABLES_HARDWARE_CATEGORY,
  RAW_MATERIAL_CATEGORY,
  TOOLING_CATEGORY,
  type CatalogItem,
} from "../../types/item.types";
import hammerIcon from "../../assets/inventory/hammer.svg";
import buyIcon from "../../assets/inventory/buy.svg";
import sellIcon from "../../assets/inventory/sell.svg";
import draftIcon from "../../assets/inventory/draft.svg";
import archivedIcon from "../../assets/inventory/archieved.svg";

const CARDS = [
  {
    key: RAW_MATERIAL_CATEGORY.toLowerCase(),
    label: RAW_MATERIAL_CATEGORY,
    icon: hammerIcon,
    color: "#0E7490",
    active: "linear-gradient(135deg, #1889A5 0%, #0E7490 100%)",
  },
  {
    key: TOOLING_CATEGORY.toLowerCase(),
    label: TOOLING_CATEGORY,
    icon: buyIcon,
    color: "#292675",
    active: "linear-gradient(135deg, #3730A3 0%, #292675 100%)",
  },
  {
    key: CONSUMABLES_HARDWARE_CATEGORY.toLowerCase(),
    label: CONSUMABLES_HARDWARE_CATEGORY,
    icon: sellIcon,
    color: "#86329E",
    active: "linear-gradient(135deg, #963CB0 0%, #7A2C91 100%)",
  },
  {
    key: ASSEMBLIES_COMPONENT_CATEGORY.toLowerCase(),
    label: ASSEMBLIES_COMPONENT_CATEGORY,
    icon: draftIcon,
    color: "#6D55C4",
    active: "linear-gradient(135deg, #8468D6 0%, #6D55C4 100%)",
  },
  {
    key: "low stock",
    label: "Low Stock",
    icon: archivedIcon,
    color: "#B91C1C",
    active: "linear-gradient(135deg, #DC2626 0%, #991B1B 100%)",
  },
] as const;

interface Props {
  items: CatalogItem[];
  activeId: string;
  onSelect: (id: string) => void;
}

function matchesInventoryCard(item: CatalogItem, key: string): boolean {
  if (key === "low stock") return isLowStock(item);
  return String(resolveInventoryCategoryLabel(item) || "").toLowerCase() === key;
}

function inventoryCardSummary(items: CatalogItem[], key: string) {
  const list = items.filter((item) => matchesInventoryCard(item, key));
  const value = list.reduce(
    (sum, item) =>
      sum +
      (Number(item.inventory?.quantityOnHand) || 0) *
        (Number(item.default_unit_price ?? item.perUnitPrice) || 0),
    0
  );
  return { count: list.length, value };
}

export function InventoryKpiCards({ items, activeId, onSelect }: Props) {
  const rows = items.map((item) => ({
    item,
    date: item.createdAt || (item as { created_at?: string }).created_at,
  }));
  const hasDates = rows.some((row) => row.date);

  const cards: ManagementKpiCardItem[] = CARDS.map(({ key, label, icon, color, active }) => {
    const data = inventoryCardSummary(items, key);
    const trend = calculateTrendData(rows, "date", undefined, ({ item }) =>
      matchesInventoryCard(item, key)
    );
    return {
      id: key,
      label,
      iconSrc: icon,
      peak: true,
      count: data.count,
      amount: formatMoney(Number(data.value) || 0),
      changePercent: hasDates ? trend.percentage : null,
      sparklineData: trend.sparklineData,
      accentColor: color,
      activeBackground: active,
    };
  });

  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const swap = (next: string) => {
    timers.current.forEach((t) => window.clearTimeout(t));
    const list = document.querySelector(".items-fp .fp-list");
    list?.classList.remove("kpi-in");
    list?.classList.add("kpi-loading");
    onSelect(next);
    timers.current = [
      window.setTimeout(() => {
        list?.classList.remove("kpi-loading");
        list?.classList.add("kpi-in");
      }, 500),
      window.setTimeout(() => list?.classList.remove("kpi-in"), 1200),
    ];
  };

  return (
    <ManagementKpiCards
      cards={cards}
      activeId={activeId}
      onSelect={(id) => swap(id === activeId ? "all" : id)}
    />
  );
}
