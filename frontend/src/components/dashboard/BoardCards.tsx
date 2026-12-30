// Calendar and stock slider as two dashboard cards, so both can be customised
import type { MouseEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { Clock, SHORT } from "./DriftTop";
import { LowStockCard } from "./LowStockCard";
import { jumpTo } from "./BentoCards";
import type { PebblesData } from "./PebblesTop";
import "./drift.css";
import "./boardCards.css";

export function CalendarCard() {
  return (
    <div className="dr dr-solo">
      <Clock />
    </div>
  );
}

export function SliderCard({ pills, onPill, kpis }: Pick<PebblesData, "pills" | "onPill" | "kpis">) {
  const stock = pills.find((p) => p.label === "Low Stock Alert");
  if (!stock) return null;
  const work = pills.filter((p) => SHORT[p.label]);
  const total = work.reduce((sum, p) => sum + (Number(p.value) || 0), 0) || 1;
  const value = Number(stock.value) || 0;
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!jumpTo("gate", e)) onPill(stock, e);
  };
  return (
    <div className="dr dr-solo">
      <div className="dr-map">
        <LowStockCard value={value} percent={Math.round((value / total) * 100)} note={stock.sub ?? ""} to={stock.to}
          className="dr-cell dr-tint0" style={{ inset: 0 }} onOpen={open} kpis={kpis}
          pills={work.map((p) => ({ label: SHORT[p.label], value: Number(p.value) || 0 }))}
          go={<><AlertTriangle size={12} aria-hidden="true" />Stock</>} />
      </div>
    </div>
  );
}
