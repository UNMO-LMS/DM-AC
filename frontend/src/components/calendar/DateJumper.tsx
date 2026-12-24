import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  addDays, addMonths, canNavigateToMonth, eventOccursOnDay, formatDateKey, getCalendarNavBounds,
  isSameDay, isToday, isWithinCalendarNavBounds, startOfWeek,
} from "../../lib/calendarUtils";
import type { CalendarEvent } from "../../types/calendar.types";

interface Props {
  title: string;
  selected: Date;
  events: CalendarEvent[];
  onOpenDay: (d: Date) => void;
  onEventClick: (ev: CalendarEvent) => void;
}

const firstOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const short = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function DateJumper({ title, selected, events, onOpenDay, onEventClick }: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => firstOfMonth(selected));
  const [from, setFrom] = useState(selected);
  const [to, setTo] = useState<Date | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { minYear, maxYear } = getCalendarNavBounds();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      setMonth(firstOfMonth(selected));
      setFrom(selected);
      setTo(null);
    }
    setOpen(!open);
  };

  // First click starts a range, second click ends it.
  const pick = (day: Date) => {
    if (to || day < from) {
      setFrom(day);
      setTo(null);
    } else if (!isSameDay(day, from)) {
      setTo(day);
    }
  };

  const end = to ?? from;
  const rangeDays: Date[] = [];
  if (open) for (let d = from; d <= end; d = addDays(d, 1)) rangeDays.push(d);
  const found = events
    .filter((e) => rangeDays.some((d) => eventOccursOnDay(e, d)))
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const move = (n: number) => {
    const next = addMonths(month, n);
    if (canNavigateToMonth(next)) setMonth(firstOfMonth(next));
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-expanded={open} onClick={toggle} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xl text-gray-800 hover:bg-gray-100">
        <span key={title} className="calx-fade">{title}</span> <ChevronDown className="w-4 h-4" />
      </button>

      {open && (
        <div role="dialog" aria-label="Choose dates" className="absolute left-0 top-full z-40 mt-2 w-[18rem] md:w-[34rem] max-w-[92vw] rounded-xl border border-gray-200 bg-white p-3 shadow-xl">
          <div className="flex items-center justify-between gap-2 mb-2">
            <button type="button" aria-label="Previous month" onClick={() => move(-1)} className="p-1 rounded-full hover:bg-gray-100"><ChevronLeft className="w-4 h-4" /></button>
            <div className="flex gap-2">
              <select aria-label="Month" value={month.getMonth()} onChange={(e) => setMonth(new Date(month.getFullYear(), Number(e.target.value), 1))} className="rounded-lg border border-gray-200 px-2 py-1 text-sm">
                {Array.from({ length: 12 }, (_, m) => (
                  <option key={m} value={m}>{new Date(2026, m, 1).toLocaleDateString("en-GB", { month: "long" })}</option>
                ))}
              </select>
              <select aria-label="Year" value={month.getFullYear()} onChange={(e) => setMonth(new Date(Number(e.target.value), month.getMonth(), 1))} className="rounded-lg border border-gray-200 px-2 py-1 text-sm">
                {Array.from({ length: maxYear - minYear + 1 }, (_, i) => (
                  <option key={i} value={minYear + i}>{minYear + i}</option>
                ))}
              </select>
            </div>
            <button type="button" aria-label="Next month" onClick={() => move(1)} className="p-1 rounded-full hover:bg-gray-100"><ChevronRight className="w-4 h-4" /></button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {[0, 1].map((offset) => {
              const first = firstOfMonth(addMonths(month, offset));
              const start = startOfWeek(first);
              return (
                <div key={offset} className={offset ? "hidden md:block" : ""}>
                  <p className="text-center text-sm font-medium mb-1">{first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
                  <div className="grid grid-cols-7 text-center text-xs">
                    {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="py-1 text-gray-600">{d}</span>)}
                    {Array.from({ length: 42 }, (_, i) => {
                      const day = addDays(start, i);
                      if (day.getMonth() !== first.getMonth()) return <span key={i} />;
                      const edge = isSameDay(day, from) || isSameDay(day, end);
                      const inside = day > from && day < end;
                      const busy = events.some((e) => eventOccursOnDay(e, day));
                      return (
                        <button
                          key={i}
                          type="button"
                          aria-label={formatDateKey(day)}
                          aria-pressed={edge || inside}
                          disabled={!isWithinCalendarNavBounds(day)}
                          onClick={() => pick(day)}
                          className={`relative h-8 disabled:opacity-30 ${edge ? "rounded-lg bg-primary text-white" : inside ? "bg-primary/10" : "rounded-lg hover:bg-gray-100"} ${isToday(day) && !edge ? "font-bold text-primary" : ""}`}
                        >
                          {day.getDate()}
                          {busy && <span className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${edge ? "bg-white" : "bg-primary"}`} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 border-t border-gray-100 pt-2">
            <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
              <span>{short(from)}{to ? ` to ${short(to)}` : ""} ({found.length} items)</span>
              <button type="button" onClick={() => { onOpenDay(from); setOpen(false); }} className="rounded-full bg-primary px-3 py-1.5 font-semibold text-white">Open day</button>
            </div>
            <ul className="mt-2 max-h-40 overflow-y-auto">
              {found.map((ev) => (
                <li key={ev.id}>
                  <button type="button" onClick={() => { setOpen(false); onEventClick(ev); }} className="flex w-full justify-between gap-3 rounded px-2 py-1 text-left text-sm hover:bg-gray-100">
                    <span className="truncate">{ev.linkedPO?.itemName || ev.title}</span>
                    <span className="shrink-0 text-xs text-gray-600">{short(new Date(ev.startAt))}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}