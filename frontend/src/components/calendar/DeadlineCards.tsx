import { useEffect, useId, useState } from "react";
import { animate, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, ChevronDown, Clock } from "lucide-react";
import type { CalendarEvent } from "../../types/calendar.types";
import { Shimmer } from "./InsightsSkeletons";
import "./deadlineCards.css";

const DAY = 24 * 60 * 60 * 1000;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

const timing = (due: Date) => {
  const days = Math.round((startOfDay(due) - startOfDay(new Date())) / DAY);
  if (days < 0) return { tone: "late", pill: "Overdue", when: days === -1 ? "1 day late" : `${-days} days late` };
  if (days === 0) return { tone: "today", pill: "Due today", when: "today" };
  return { tone: "soon", pill: "Upcoming", when: days === 1 ? "tomorrow" : `in ${days} days` };
};

/** Har card ka border alag (aur aahista) speed se ghoomta hai. */
const SPEEDS = [24, 30, 27, 33];

function DaysCount({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const c = animate(0, value, { duration: 1.8, ease: [0.16, 1, 0.3, 1], onUpdate: setShown });
    return () => c.stop();
  }, [value, reduced]);
  return <>{reduced ? value : Math.round(shown)}</>;
}

function DeadlineCard({ event, index, onOpen }: { event: CalendarEvent; index: number; onOpen: (ev: CalendarEvent) => void }) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const detailsId = useId();
  const due = new Date(event.startAt);
  const { tone, pill, when } = timing(due);
  const days = Math.round((startOfDay(due) - startOfDay(new Date())) / DAY);
  const details: [string, string][] = [
    ["Assigned to", event.assignedUser?.fullName || "Unassigned"],
    ["Priority", event.priority || "Not set"],
    ["Description", event.description?.trim() || "No description added"],
  ];

  return (
    <motion.li
      className={`dl dl--${tone}`}
      initial={reduced ? false : { opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, delay: index * 0.07, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="dl-card">
        <button type="button" className="dl-head" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen((o) => !o)}>
          <span aria-hidden className="dl-shine" />
          <span className="dl-icon"><Clock /></span>
          <span className="dl-text">
            <span className="dl-title" title={event.title}>{event.title}</span>
            <span className="dl-date">{due.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span>
            <span className="dl-day">{due.toLocaleDateString("en-GB", { weekday: "long" })}, {days < -1 ? <><DaysCount value={-days} /> days late</> : days > 1 ? <>in <DaysCount value={days} /> days</> : when}</span>
          </span>
          <span className="dl-side">
            <span className="dl-pill">{pill}</span>
            <ChevronDown className="dl-arrow" />
          </span>
        </button>
        <svg aria-hidden className="dl-border">
          <rect x="1" y="1" rx="16" ry="16" pathLength={1} style={{ animationDuration: `${SPEEDS[index % SPEEDS.length]}s` }} />
        </svg>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={detailsId} className="dl-fold" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: reduced ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}>
            <div className="dl-details">
              {details.map(([label, value], i) => (
                <motion.div key={label} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 + i * 0.07 }}>
                  <h4><span>{i + 1}</span>{label}</h4>
                  <p>{value}</p>
                </motion.div>
              ))}
              <button type="button" className="dl-open" onClick={() => onOpen(event)}>
                Open task <ArrowRight />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

export function DeadlineCards({ events, onOpen }: { events: CalendarEvent[]; onOpen: (ev: CalendarEvent) => void }) {
  return (
    <ul className="dl-grid">
      {events.map((ev, i) => <DeadlineCard key={ev.id} event={ev} index={i} onOpen={onOpen} />)}
    </ul>
  );
}

export function DeadlineSkeleton() {
  return (
    <div className="dl-grid" role="status" aria-label="Loading upcoming deadlines">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-gray-200 p-4">
          <Shimmer className="h-11 w-11 shrink-0 !rounded-xl" />
          <div className="flex-1 space-y-2">
            <Shimmer className="h-3 w-2/5" />
            <Shimmer className="h-5 w-3/5" />
            <Shimmer className="h-3 w-1/3" />
          </div>
          <Shimmer className="h-6 w-20 shrink-0 !rounded-full" />
        </div>
      ))}
    </div>
  );
}
