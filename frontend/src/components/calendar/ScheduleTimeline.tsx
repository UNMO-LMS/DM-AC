import React from "react";
import { motion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarEvent } from "../../types/calendar.types";
import { addDays, eventOccursOnDay, formatDateKey, isSameDay, startOfWeek } from "../../lib/calendarUtils";
import { layerColor } from "../../lib/calendarTheme";
import "./scheduleTimeline.css";

const HOUR = 48;
const tone = (ev: CalendarEvent) => ({ "--tone": layerColor(ev.type, Boolean(ev.linkedPO)).main }) as React.CSSProperties;
const isDone = (ev: CalendarEvent) => ev.isCompleted || ev.status === "completed";
const minutes = (iso: string) => new Date(iso).getHours() * 60 + new Date(iso).getMinutes();
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

export const ScheduleTimeline: React.FC<{
  selectedDate: Date;
  events: CalendarEvent[];
  onSelectDay: (d: Date) => void;
  onEventClick: (ev: CalendarEvent) => void;
  onViewAll: () => void;
}> = ({ selectedDate, events, onSelectDay, onEventClick, onViewAll }) => {
  const weekStart = startOfWeek(selectedDate);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const list = events.filter((e) => eventOccursOnDay(e, selectedDate));
  const allDay = list.filter((e) => e.allDay);
  const timed = list.filter((e) => !e.allDay).sort((a, b) => minutes(a.startAt) - minutes(b.startAt));

  // Overlap wale events alag lanes mein
  const laneEnds: number[] = [];
  const placed = timed.map((ev) => {
    const start = minutes(ev.startAt);
    const length = (new Date(ev.endAt).getTime() - new Date(ev.startAt).getTime()) / 60000;
    const end = Math.min(1440, start + Math.max(length || 30, 30));
    let lane = laneEnds.findIndex((e) => e <= start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = end;
    return { ev, start, end, lane };
  });
  const lanes = Math.max(1, laneEnds.length);
  const first = Math.min(8, ...placed.map((p) => Math.floor(p.start / 60)));
  const last = Math.max(18, ...placed.map((p) => Math.ceil(p.end / 60)));
  const y = (min: number) => ((min - first * 60) / 60) * HOUR + 8;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNow = isSameDay(selectedDate, now) && nowMin >= first * 60 && nowMin <= last * 60;

  return (
    <div className="tl">
      <div className="tl__head">
        <div>
          <h3>{isSameDay(selectedDate, now) ? "Today's Schedule" : "Schedule"}</h3>
          <p>
            {selectedDate.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}, {list.length} items
          </p>
        </div>
        <div>
          <button type="button" aria-label="Previous week" onClick={() => onSelectDay(addDays(selectedDate, -7))}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" aria-label="Next week" onClick={() => onSelectDay(addDays(selectedDate, 7))}>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="tl__week">
        {days.map((d) => {
          const active = isSameDay(d, selectedDate);
          return (
            <button key={formatDateKey(d)} type="button" aria-pressed={active} className={isSameDay(d, now) ? "is-today" : ""} onClick={() => onSelectDay(d)}>
              {active && <motion.i layoutId="tl-day" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <small>{d.toLocaleDateString("en-GB", { weekday: "short" })}</small>
              <b>{d.getDate()}</b>
              <em className={events.some((e) => eventOccursOnDay(e, d)) ? "has" : ""} />
            </button>
          );
        })}
      </div>

      <motion.div key={formatDateKey(selectedDate)} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22 }}>
        {list.length === 0 && <p className="tl__empty">Nothing planned for this day.</p>}
        {allDay.length > 0 && (
          <div className="tl__allday">
            <h4>Full day ({allDay.length})</h4>
            {allDay.map((ev) => (
              <button key={ev.id} type="button" style={tone(ev)} className={isDone(ev) ? "tl__row is-done" : "tl__row"} onClick={() => onEventClick(ev)}>
                <i>{isDone(ev) && <Check className="w-2.5 h-2.5" />}</i>
                <span title={ev.title}>{ev.title}</span>
                <small>{ev.type}</small>
              </button>
            ))}
          </div>
        )}
        {placed.length > 0 && (
          <div className="tl__scroll">
            <div style={{ position: "relative", height: (last - first) * HOUR + 16 }}>
              {Array.from({ length: last - first + 1 }, (_, i) => (
                <div key={i} className="tl__hour" style={{ top: y((first + i) * 60) }}>
                  <span>{String((first + i) % 24).padStart(2, "0")}:00</span>
                </div>
              ))}
              <div className="tl__events">
                {placed.map((p) => (
                  <button
                    key={p.ev.id}
                    type="button"
                    className={isDone(p.ev) ? "tl__block is-done" : "tl__block"}
                    style={{ ...tone(p.ev), top: y(p.start), height: y(p.end) - y(p.start) - 2, left: `${(p.lane / lanes) * 100}%`, width: `${100 / lanes}%` }}
                    title={p.ev.title}
                    onClick={() => onEventClick(p.ev)}
                  >
                    <span>{p.ev.title}</span>
                    <small>{clock(p.ev.startAt)}</small>
                  </button>
                ))}
              </div>
              {showNow && <div className="tl__now" style={{ top: y(nowMin) }} />}
            </div>
          </div>
        )}
      </motion.div>

      <button type="button" className="tl__all" onClick={onViewAll}>
        View full schedule
      </button>
    </div>
  );
};