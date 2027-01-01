import { ManagementKpiCards } from "../dashboard/ManagementKpiCards";
import type { DemandLine, PlanningFilter } from "../../types/purchasePlanning.types";

export interface PlanningKpi {
  id: PlanningFilter;
  label: string;
  count: number;
  meta: string;
  tone: "primary" | "purchase" | "manufacture" | "action" | "batch";
}

const ACCENTS: Record<PlanningKpi["tone"], string> = {
  primary: "#A00000",
  purchase: "#2563EB",
  manufacture: "#7C3AED",
  action: "#DC2626",
  batch: "#B45309",
};

const MATCH: Record<PlanningFilter, (l: DemandLine) => boolean> = {
  all: () => true,
  purchase: (l) => l.procurementAction === "purchase",
  manufacture: (l) => l.procurementAction === "manufacture",
  batchable: (l) => l.isBatchable && l.netRequiredQty > 0,
  shortfall: (l) => l.netRequiredQty > 0,
};

const monthsOf = (l: DemandLine) => l.linkedSalesOrders.map((o) => (o.requiredByDate ?? "").slice(0, 7)).filter(Boolean);

export function PlanningKpiCards({
  cards,
  lines,
  activeId,
  onSelect,
}: {
  cards: PlanningKpi[];
  lines: DemandLine[];
  activeId: PlanningFilter;
  onSelect: (id: PlanningFilter) => void;
}) {
  // Graph: har required-by month mein kitne materials chahiye (aakhri 6 months)
  const months = [...new Set(lines.flatMap(monthsOf))].sort().slice(-6);

  return (
    <div data-tutorial="pp-stats">
      <ManagementKpiCards
        activeId={activeId}
        onSelect={(id) => onSelect(id as PlanningFilter)}
        cards={cards.map((card) => {
          const matched = lines.filter(MATCH[card.id]);
          return {
            id: card.id,
            label: card.label,
            count: card.count,
            amount: card.meta,
            changePercent:
              card.id === "all" || lines.length === 0 ? null : `${Math.round((matched.length / lines.length) * 100)}% of total`,
            sparklineData: [0, ...months.map((m) => matched.filter((l) => monthsOf(l).includes(m)).length), 0],
            accentColor: ACCENTS[card.tone],
          };
        })}
      />
    </div>
  );
}