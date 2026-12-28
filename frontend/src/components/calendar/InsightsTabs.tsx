import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import "./insightsTabs.css";

export type InsightsTab = "activity" | "deadlines" | "categories" | "availability" | "people" | "heatmap";
/** Ek group ke tabs ek hi component share karte hain, taake data dobara fetch na ho. */
export type InsightsGroup = "activity" | "deadlines" | "team" | "heatmap";

const TABS: { value: InsightsTab; label: string; group: InsightsGroup }[] = [
  { value: "activity", label: "Team Activity", group: "activity" },
  { value: "deadlines", label: "Upcoming Deadlines", group: "deadlines" },
  { value: "categories", label: "Categories", group: "team" },
  { value: "availability", label: "Team Availability", group: "team" },
  { value: "people", label: "People", group: "team" },
  { value: "heatmap", label: "Yearly Activity", group: "heatmap" },
];

const STORE = "calendar.insightsTab";
const SPRING = { type: "spring", stiffness: 620, damping: 42, mass: 0.35 } as const;

const readTab = (): InsightsTab => {
  try {
    const saved = sessionStorage.getItem(STORE);
    return TABS.find((t) => t.value === saved)?.value ?? "activity";
  } catch {
    return "activity";
  }
};

export function InsightsTabs({ renderPanel }: { renderPanel: (group: InsightsGroup, tab: InsightsTab) => React.ReactNode }) {
  const base = useId();
  const reduced = useReducedMotion();
  const [value, setValue] = useState<InsightsTab>(readTab);
  const active = TABS.find((t) => t.value === value)!;
  // Jo group ek dafa khul gaya woh mounted rehta hai (hidden), us ka aakhri tab yaad rakh kar.
  const [seen, setSeen] = useState<Partial<Record<InsightsGroup, InsightsTab>>>(() => ({ [active.group]: active.value }));
  const nodes = useRef<(HTMLButtonElement | null)[]>([]);
  const panels = useRef<Partial<Record<InsightsGroup, HTMLDivElement | null>>>({});
  const direction = useRef(0);

  const select = (next: InsightsTab) => {
    if (next === value) return;
    const to = TABS.findIndex((t) => t.value === next);
    direction.current = to < TABS.findIndex((t) => t.value === value) ? -1 : 1;
    setSeen((s) => ({ ...s, [TABS[to].group]: next }));
    setValue(next);
  };

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, value);
    } catch {
      /* storage band ho to bhi tabs chalte rahein */
    }
  }, [value]);

  useLayoutEffect(() => {
    const el = panels.current[active.group];
    if (!el || reduced || !direction.current) return;
    const anim = el.animate(
      [{ opacity: 0, transform: `translateX(${direction.current * 14}px)` }, { opacity: 1, transform: "none" }],
      { duration: 240, easing: "cubic-bezier(.22, 1, .36, 1)" }
    );
    return () => anim.cancel();
  }, [value, active.group, reduced]);

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const n = TABS.length;
    const to =
      e.key === "ArrowRight" ? (index + 1) % n
      : e.key === "ArrowLeft" ? (index - 1 + n) % n
      : e.key === "Home" ? 0
      : e.key === "End" ? n - 1
      : -1;
    if (to < 0) return;
    // Calendar ke global arrow shortcuts na chalein
    e.preventDefault();
    e.stopPropagation();
    nodes.current[to]?.focus();
    select(TABS[to].value);
  };

  return (
    <div className="ins">
      <div role="tablist" aria-label="Insights sections" className="ins-list">
        {TABS.map((tab, index) => {
          const selected = tab.value === value;
          return (
            <button
              key={tab.value}
              ref={(node) => {
                nodes.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${tab.value}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${tab.group}`}
              tabIndex={selected ? 0 : -1}
              className="ins-tab"
              onClick={() => select(tab.value)}
              onKeyDown={(e) => onKeyDown(e, index)}
            >
              {selected && <motion.span layoutId={`${base}-plateau`} aria-hidden className="ins-plateau" transition={reduced ? { duration: 0 } : SPRING} />}
              <span className="ins-label">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {(Object.keys(seen) as InsightsGroup[]).map((group) => (
        <div
          key={group}
          ref={(node) => {
            panels.current[group] = node;
          }}
          role="tabpanel"
          id={`${base}-panel-${group}`}
          aria-labelledby={`${base}-tab-${seen[group]}`}
          hidden={group !== active.group}
          className="ins-panel"
        >
          {renderPanel(group, seen[group]!)}
        </div>
      ))}
    </div>
  );
}
