import React, { useEffect, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarEvent } from "../../types/calendar.types";
import { addDays, addMonths, eventOccursOnDay, formatDateKey, startOfWeek } from "../../lib/calendarUtils";

const HOUR = 44;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const fromKey = (key: string) => {
  const d = new Date(`${key}T00:00:00`);
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const hourLabel = (h: number) => (h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`);

export function DatePicker({ value, min, max, onPick, onClose }: { value: string; min: string; max: string; onPick: (key: string) => void; onClose: () => void }) {
  const [view, setView] = useState(() => fromKey(value));
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const outside = (e: MouseEvent) => {
      if (!ref.current?.parentElement?.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Sirf picker band ho, poora modal nahi
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("mousedown", outside);
    window.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("mousedown", outside);
      window.removeEventListener("keydown", esc, true);
    };
  }, [onClose]);

  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const today = formatDateKey(new Date());
  const allowed = (key: string) => key >= min && key <= max;
  const choose = (key: string) => {
    if (!allowed(key)) return;
    onPick(key);
    setView(fromKey(key));
  };
  const goMonth = (year: number, month: number) => {
    const day = Math.min(fromKey(value).getDate(), new Date(year, month + 1, 0).getDate());
    const key = formatDateKey(new Date(year, month, day));
    setView(fromKey(key));
    if (allowed(key)) onPick(key);
  };

  return (
    <div ref={ref} className="evm-picker" role="dialog" aria-label="Choose date">
      <section>
        <header>
          <b>{view.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</b>
          <span>
            <button type="button" aria-label="Previous month" onClick={() => setView(addMonths(first, -1))}><ChevronLeft /></button>
            <button type="button" aria-label="Next month" onClick={() => setView(addMonths(first, 1))}><ChevronRight /></button>
          </span>
        </header>
        <div className="evm-picker__days">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <i key={i}>{d}</i>)}
          {Array.from({ length: 42 }, (_, i) => addDays(startOfWeek(first), i)).map((d) => {
            const key = formatDateKey(d);
            return (
              <button
                key={key}
                type="button"
                disabled={!allowed(key)}
                aria-pressed={key === value}
                className={`${d.getMonth() !== view.getMonth() ? "is-outside" : ""} ${key === today ? "is-today" : ""}`}
                onClick={() => choose(key)}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </section>
      <section>
        <header>
          <b>{view.getFullYear()}</b>
          <span>
            <button type="button" aria-label="Previous year" onClick={() => setView(addMonths(first, -12))}><ChevronLeft /></button>
            <button type="button" aria-label="Next year" onClick={() => setView(addMonths(first, 12))}><ChevronRight /></button>
          </span>
        </header>
        <div className="evm-picker__months">
          {MONTHS.map((m, i) => (
            <button key={m} type="button" aria-pressed={view.getMonth() === i} onClick={() => goMonth(view.getFullYear(), i)}>{m}</button>
          ))}
        </div>
        <button type="button" className="evm-picker__today" disabled={!allowed(today)} onClick={() => choose(today)}>Today</button>
      </section>
    </div>
  );
}

export function DayPreview({ date, min, max, start, end, timed, title, events, editId, onDate, onTimes }: {
  date: string;
  min: string;
  max: string;
  start: string;
  end: string;
  /** false = poore din wali cheez (leave) */
  timed: boolean;
  title: string;
  events: CalendarEvent[];
  editId?: string;
  onDate: (key: string) => void;
  onTimes?: (start: string, end: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const day = fromKey(date);
  const step = (n: number) => {
    const key = formatDateKey(addDays(day, n));
    if (key >= min && key <= max) onDate(key);
  };

  useEffect(() => {
    if (body.current) body.current.scrollTop = Math.max(0, (toMin(start) / 60 - 1) * HOUR);
  }, [date]);

  const from = toMin(start);
  const to = Math.max(toMin(end), from + 15);
  const others = events.filter((e) => e.id !== editId && !e.allDay && eventOccursOnDay(e, day));

  const drag = (edge: "start" | "end") => (e: React.PointerEvent) => {
    if (!onTimes) return;
    e.preventDefault();
    const y = e.clientY;
    const origin = edge === "start" ? from : to;
    const move = (ev: PointerEvent) => {
      const next = Math.round((origin + ((ev.clientY - y) / HOUR) * 60) / 15) * 15;
      if (edge === "start") onTimes(toTime(Math.max(0, Math.min(next, to - 15))), end);
      else onTimes(start, toTime(Math.min(23 * 60 + 45, Math.max(next, from + 15))));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <aside className="evm-card evm-preview">
      <div className="evm-preview__head">
        <button type="button" aria-label="Previous day" onClick={() => step(-1)}><ChevronLeft /></button>
        <CalendarIcon aria-hidden />
        <button type="button" aria-label="Next day" onClick={() => step(1)}><ChevronRight /></button>
        <div className="evm-anchor">
          <button type="button" className="evm-preview__date" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>
            {day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" })}
            <ChevronDown aria-hidden />
          </button>
          {picking && <DatePicker value={date} min={min} max={max} onPick={onDate} onClose={() => setPicking(false)} />}
        </div>
      </div>
      {!timed && <div className="evm-allday">{title || "Leave"} (all day)</div>}
      <div className="evm-preview__body" ref={body}>
        <div className="evm-timeline" style={{ height: 24 * HOUR }}>
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="evm-hour" style={{ height: HOUR }}><span>{hourLabel(h)}</span></div>
          ))}
          {others.map((e) => {
            const s = new Date(e.startAt);
            const f = new Date(e.endAt);
            const top = s.getHours() * 60 + s.getMinutes();
            const mins = Math.max(30, (f.getTime() - s.getTime()) / 60000);
            return <div key={e.id} className="evm-block evm-block--other" style={{ top: (top / 60) * HOUR, height: (mins / 60) * HOUR }}>{e.title}</div>;
          })}
          {timed && (
            <div className="evm-block" style={{ top: (from / 60) * HOUR, height: ((to - from) / 60) * HOUR }}>
              {onTimes && <i className="evm-handle evm-handle--start" onPointerDown={drag("start")} />}
              {title || "(No title)"}
              {onTimes && <i className="evm-handle evm-handle--end" onPointerDown={drag("end")} />}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
