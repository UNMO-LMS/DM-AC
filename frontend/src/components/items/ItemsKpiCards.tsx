import { useEffect, useRef } from "react";
import { ManagementKpiCards, type ManagementKpiCardItem } from "../dashboard/ManagementKpiCards";
import { formatMoney } from "../../lib/quotationMath";
import { calculateTrendData } from "../../lib/trendUtils";
import type { CatalogItem, ItemsSummary } from "../../types/item.types";
import hammerIcon from "../../assets/inventory/hammer.svg";
import buyIcon from "../../assets/inventory/buy.svg";
import sellIcon from "../../assets/inventory/sell.svg";
import draftIcon from "../../assets/inventory/draft.svg";

const CARDS = [
  { key: "make", label: "Make", icon: hammerIcon, color: "#0E7490", active: "linear-gradient(135deg, #1889A5 0%, #0E7490 100%)" },
  { key: "buy", label: "Buy", icon: buyIcon, color: "#292675", active: "linear-gradient(135deg, #3730A3 0%, #292675 100%)" },
  { key: "sell", label: "Sell", icon: sellIcon, color: "#86329E", active: "linear-gradient(135deg, #963CB0 0%, #7A2C91 100%)" },
  { key: "buy lot tracked", label: "Buy Lot Tracked", icon: draftIcon, color: "#6D55C4", active: "linear-gradient(135deg, #8468D6 0%, #6D55C4 100%)" },
  { key: "make sell", label: "Make Sell", icon: sellIcon, color: "#107038", active: "linear-gradient(135deg, #15904A 0%, #107038 100%)" },
] as const;

interface Props {
  summary: ItemsSummary;
  items: CatalogItem[];
  activeId: string;
  onSelect: (id: string) => void;
}

function lotSummary(items: CatalogItem[], type = "Buy Lot Tracked") {
  const list = items.filter((i) => i.item_type === type);
  const value = list.reduce(
    (s, i) => s + (Number(i.inventory?.quantityOnHand) || 0) * (Number(i.default_unit_price ?? i.perUnitPrice) || 0),
    0
  );
  return { count: list.length, value };
}

export function ItemsKpiCards({ summary, items, activeId, onSelect }: Props) {
  const rows = items.map((item) => ({
    item,
    date: item.createdAt || (item as { created_at?: string }).created_at,
  }));
  const hasDates = rows.some((row) => row.date);

  const cards: ManagementKpiCardItem[] = CARDS.map(({ key, label, icon, color, active }) => {
    const data = key === "buy lot tracked" ? lotSummary(items) : key === "make sell" ? lotSummary(items, "Make Sell") : summary[key];
    const trend = calculateTrendData(rows, "date", undefined, ({ item }) =>
      key === "make sell" ? item.item_type === "Make Sell" : key === "buy lot tracked"
        ? item.item_type === "Buy Lot Tracked"
        : String(item.item_type || "").toLowerCase().includes(key)
    );
    return {
      id: key,
      label,
      iconSrc: icon, peak: true,
      count: "count" in data ? data.count : 0,
      amount: "value" in data ? formatMoney(Number(data.value) || 0) : undefined,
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

  // Dobara click karne se filter hat jata hai
  return <ManagementKpiCards cards={cards} activeId={activeId} onSelect={(id) => swap(id === activeId ? "all" : id)} />;
}