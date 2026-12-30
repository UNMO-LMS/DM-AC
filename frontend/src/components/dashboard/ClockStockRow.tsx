// Calendar + slider card, shared by every dashboard layout
import type { MouseEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { Clock, SHORT } from "./DriftTop";
import { LowStockCard } from "./LowStockCard";
import { jumpTo } from "./BentoCards";
import type { PebblesData } from "./PebblesTop";
import "./drift.css";
import "./clockStockRow.css";

export type StockRowData = Pick<PebblesData, "pills" | "onPill" | "kpis">;

export function ClockStockRow({ pills, onPill, kpis }: StockRowData) {
  const stock = pills.find((p) => p.label === "Low Stock Alert");
  const work = pills.filter((p) => SHORT[p.label]);
  const total = work.reduce((sum, p) => sum + (Number(p.value) || 0), 0) || 1;
  const value = Number(stock?.value) || 0;
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (stock && !jumpTo("gate", e)) onPill(stock, e);
  };
  return (
    <section className="dr dr-shared" aria-label="Calendar and stock">
      <Clock />
      {stock && (
        <div className="dr-map">
          <LowStockCard value={value} percent={Math.round((value / total) * 100)} note={stock.sub ?? ""} to={stock.to}
            className="dr-cell dr-tint0" style={{ inset: 0 }} onOpen={open} kpis={kpis}
            pills={work.map((p) => ({ label: SHORT[p.label], value: Number(p.value) || 0 }))}
            go={<><AlertTriangle size={12} aria-hidden="true" />Stock</>} />
        </div>
      )}
    </section>
  );
}
