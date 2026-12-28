import type { PointerEvent, ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Bell, CalendarDays, CheckSquare, Eye, EyeOff, UserRoundX, Users } from "lucide-react";
import { CAL_COLORS, layerColor } from "../../lib/calendarTheme";
import type { CalendarEventType } from "../../types/calendar.types";
import { Shimmer } from "./InsightsSkeletons";
import "./categoryCards.css";

const INFO: Record<CalendarEventType, { icon: typeof Bell; text: string }> = {
  event: { icon: CalendarDays, text: "Meetings, visits and planned work" },
  task: { icon: CheckSquare, text: "To-dos with deadlines" },
  appointment: { icon: Users, text: "Booked time with people" },
  absence: { icon: UserRoundX, text: "Leave and time off" },
  reminder: { icon: Bell, text: "Nudges so nothing is missed" },
};

/** Spotlight ki jagah CSS variables se, taake mouse move par React re-render na ho. */
const follow = (e: PointerEvent<HTMLButtonElement>) => {
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--x", `${e.clientX - box.left}px`);
  e.currentTarget.style.setProperty("--y", `${e.clientY - box.top}px`);
};

interface Props {
  types: CalendarEventType[];
  layers: Record<CalendarEventType, boolean>;
  counts: number[];
  onToggle: (t: CalendarEventType) => void;
  renderCount: (value: number) => ReactNode;
}

export function CategoryCards({ types, layers, counts, onToggle, renderCount }: Props) {
  const reduced = useReducedMotion();
  const total = counts.reduce((a, b) => a + b, 0);

  return (
    <div className="cc-grid">
      {types.map((t, i) => {
        const on = layers[t];
        const { icon: Icon, text } = INFO[t];
        const color = layerColor(t).main;
        const share = total ? Math.round((counts[i] / total) * 100) : 0;
        return (
          <motion.div key={t} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: i * 0.06 }}>
            <button type="button" aria-pressed={on} className={`cc-card${on ? "" : " is-off"}`} onPointerMove={follow} onClick={() => onToggle(t)}>
              <span aria-hidden className="cc-spot" />
              <span aria-hidden className="cc-face" />
              <span className="cc-body">
                <span className="cc-stage">
                  <span className="cc-icon" style={{ color, background: `color-mix(in srgb, ${color} 12%, white)` }}><Icon /></span>
                  <span className="cc-count">{renderCount(counts[i])}</span>
                  <span className="cc-bar">
                    <motion.span style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${share}%` }} transition={{ duration: 0.7 }} />
                  </span>
                  <span className="cc-share">{share}% of all items</span>
                </span>
                <span className="cc-foot">
                  <span className="min-w-0 flex-1">
                    <span className="cc-title">{CAL_COLORS[t].label}</span>
                    <span className="cc-desc">{text}</span>
                  </span>
                  <span className="cc-eye">
                    {on ? <Eye /> : <EyeOff />}
                    {on ? "Shown" : "Hidden"}
                  </span>
                </span>
              </span>
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}

export function CategorySkeleton() {
  return (
    <div className="cc-grid" role="status" aria-label="Loading categories">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="rounded-[20px] border border-gray-200 p-2">
          <Shimmer className="h-32 !rounded-[15px]" />
          <div className="space-y-2 px-3 py-3">
            <Shimmer className="h-4 w-1/3" />
            <Shimmer className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
