import type { PlanningFilter } from "../../types/purchasePlanning.types";

export interface PlanningKpi {
  id: PlanningFilter;
  label: string;
  count: number;
  meta: string;
  tone: "primary" | "purchase" | "manufacture" | "action" | "batch";
}

const TONES: Record<PlanningKpi["tone"], { card: string; value: string; title: string }> = {
  primary: { card: "bg-[#A90000] ring-[#A90000]", value: "text-white", title: "text-white/90" },
  purchase: { card: "bg-[#EFF6FF] ring-[#2563EB]", value: "text-[#2563EB]", title: "text-[#315AA8]" },
  manufacture: { card: "bg-[#F5F3FF] ring-[#7C3AED]", value: "text-[#7C3AED]", title: "text-[#7041B9]" },
  action: { card: "bg-[#FEF2F2] ring-[#DC2626]", value: "text-[#DC2626]", title: "text-[#B91C1C]" },
  batch: { card: "bg-[#FFFBEB] ring-[#B45309]", value: "text-[#B45309]", title: "text-[#A16207]" },
};

export function PlanningKpiCards({
  cards,
  activeId,
  onSelect,
}: {
  cards: PlanningKpi[];
  activeId: PlanningFilter;
  onSelect: (id: PlanningFilter) => void;
}) {
  return (
    <div data-tutorial="pp-stats" className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-5 gap-2">
      {cards.map((card) => {
        const tone = TONES[card.tone];
        const active = card.id === activeId;
        return (
          <button
            key={card.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(card.id)}
            className={`flex items-start justify-between gap-2 min-h-[66px] rounded-[9px] px-3 py-2 text-left cursor-pointer transition hover:brightness-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${tone.card} ${
              active ? "ring-2 ring-offset-1" : ""
            }`}
          >
            <span className="min-w-0">
              <span className={`block text-[11px] font-semibold leading-[14px] ${tone.title}`}>{card.label}</span>
              <span className={`block mt-0.5 text-[20px] font-bold leading-[25px] tracking-[-0.5px] tabular-nums ${tone.value}`}>
                {card.count.toLocaleString("en-GB")}
              </span>
            </span>
            <span
              className={`shrink-0 text-right text-[11px] font-medium leading-[14px] tabular-nums ${
                card.tone === "primary" ? "text-white" : "text-[#555B66]"
              }`}
            >
              {card.meta}
            </span>
          </button>
        );
      })}
    </div>
  );
}
