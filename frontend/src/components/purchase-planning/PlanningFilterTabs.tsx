import { motion, useReducedMotion } from "framer-motion";
import type { PlanningFilter } from "../../types/purchasePlanning.types";

interface Tab {
  id: PlanningFilter;
  label: string;
  count: number;
}

/** Segmented control: selected pill ek tab se doosre tab tak slide karti hai. */
export function PlanningFilterTabs({
  tabs,
  active,
  onSelect,
}: {
  tabs: Tab[];
  active: PlanningFilter;
  onSelect: (id: PlanningFilter) => void;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <div data-tutorial="pp-filters" className="flex max-w-full overflow-x-auto gap-1 p-1 rounded-xl bg-[#EEEEF1] border border-[#E4E5E9]">
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            data-tutorial={tab.id === "batchable" ? "pp-batchable" : undefined}
            aria-pressed={selected}
            onClick={() => onSelect(tab.id)}
            className={`relative h-8 px-3 rounded-lg whitespace-nowrap text-[12px] font-semibold cursor-pointer transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A90000]/50 ${
              selected ? "text-white" : "text-[#555B66] hover:text-[#A90000] hover:bg-[#FCE8E8]"
            }`}
          >
            {selected ? (
              <motion.span
                layoutId="pp-filter-pill"
                className="absolute inset-0 rounded-lg bg-gradient-to-b from-[#C01414] to-[#970000] shadow-[0_2px_8px_rgba(169,0,0,0.28)]"
                transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {tab.label}
              <span
                className={`min-w-[20px] h-[18px] px-1.5 inline-flex items-center justify-center rounded-full text-[10.5px] tabular-nums ${
                  selected ? "bg-white/20 text-white" : "bg-white text-[#626772]"
                }`}
              >
                {tab.count}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
