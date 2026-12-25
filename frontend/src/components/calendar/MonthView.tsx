import {
  addDays,
  addMonths,
  eventOccursOnDay,
  formatCalendarNavRangeLabel,
  formatDateKey,
  isSameDay,
  isToday,
  canNavigateToMonth,
  isWithinCalendarNavBounds,
  startOfMonth,
  startOfWeek,
} from "../../lib/calendarUtils";
import { layerColor } from "../../lib/calendarTheme";
import type { CalendarEvent } from "../../types/calendar.types";
import { Check } from "lucide-react";
import { Fragment } from "react";
import "./monthView.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface MiniCalProps {
  anchor: Date;
  selected: Date;
  events: CalendarEvent[];
  onSelectDay: (d: Date) => void;
  onMonthChange: (d: Date) => void;
}

export function MiniCalendar({ anchor, selected, events, onSelectDay, onMonthChange }: MiniCalProps) {
  const monthStart = startOfMonth(anchor);
  const gridStart = startOfWeek(monthStart);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));

  const canGoPrev = canNavigateToMonth(addMonths(anchor, -1));
  const canGoNext = canNavigateToMonth(addMonths(anchor, 1));

  const dotsForDay = (day: Date) => {
    const dayEvents = events.filter((e) => eventOccursOnDay(e, day));
    const types = [...new Set(dayEvents.map((e) => (e.linkedPO ? "po" : e.type)))].slice(0, 3);
    return types.map((t) => {
      if (t === "po") return layerColor("event", true).main;
      return layerColor(t as CalendarEvent["type"]).main;
    });
  };

  return (
    <div className="bg-white rounded-[24px] border border-[#EEEEEF] p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <button
          type="button"
          onClick={() => canGoPrev && onMonthChange(addMonths(anchor, -1))}
          disabled={!canGoPrev}
          className="w-8 h-8 rounded-full hover:bg-[#FCEAEA] text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          ‹
        </button>
        <span className="text-sm font-bold text-gray-900 text-center leading-tight">
          {anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
          <span className="block text-[10px] font-medium text-gray-400">{formatCalendarNavRangeLabel()}</span>
        </span>
        <button
          type="button"
          onClick={() => canGoNext && onMonthChange(addMonths(anchor, 1))}
          disabled={!canGoNext}
          className="w-8 h-8 rounded-full hover:bg-[#FCEAEA] text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-gray-400 mb-1 min-w-0">
        {WEEKDAYS.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1 min-w-0">
        {cells.map((day) => {
          const inMonth = day.getMonth() === anchor.getMonth();
          const selectedDay = isSameDay(day, selected);
          const today = isToday(day);
          const inNavRange = isWithinCalendarNavBounds(day);
          const dots = dotsForDay(day);
          return (
            <button
              key={formatDateKey(day)}
              type="button"
              disabled={!inNavRange}
              onClick={() => inNavRange && onSelectDay(day)}
              className={`w-9 h-9 mx-auto rounded-full flex flex-col items-center justify-center text-sm transition-colors ${
                selectedDay ? "bg-[#A00000] text-white font-semibold" : today ? "bg-[#FCEAEA] font-semibold text-[#A00000]" : "hover:bg-[#FCEAEA] text-gray-700"
              } ${!inMonth ? "opacity-40" : ""} ${!inNavRange ? "opacity-25 cursor-not-allowed hover:bg-transparent" : ""}`}
            >
              {day.getDate()}
              {dots.length > 0 && (
                <span className="flex gap-0.5 mt-0.5">
                  {dots.map((c, i) => (
                    <span key={i} className="w-1 h-1 rounded-full" style={{ background: selectedDay ? "#fff" : c }} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const chipTitle = (ev: CalendarEvent) => ev.linkedPO?.itemName || ev.title;

function EventChip({ ev, onClick, onHover }: { ev: CalendarEvent; onClick: () => void; onHover?: (ev: CalendarEvent | null, rect?: DOMRect) => void }) {
  const color = layerColor(ev.type, Boolean(ev.linkedPO)).main;
  const done = ev.isCompleted || ev.status === "completed";
  const time = ev.allDay ? "" : new Date(ev.startAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return (
    <button
      type="button"
      className={`cal-chip${done ? " is-done" : ""}${ev.status === "overdue" && !done ? " is-overdue" : ""}`}
      style={{ "--tone": color } as React.CSSProperties}
      aria-label={`${ev.type}: ${chipTitle(ev)}`}
      onClick={onClick}
      onMouseEnter={(e) => onHover?.(ev, e.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => onHover?.(null)}
    >
      {done ? <Check aria-hidden /> : <i aria-hidden />}
      <span>
        {time && <b>{time} </b>}
        {chipTitle(ev)}
      </span>
    </button>
  );
}

const isoWeek = (d: Date) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
};

export function MonthGrid({
  anchor,
  selected,
  events,
  onSelectDay,
  onEventClick,
  onEventHover,
  onMoreClick,
}: {
  anchor: Date;
  selected: Date;
  events: CalendarEvent[];
  onSelectDay: (d: Date) => void;
  onEventClick: (ev: CalendarEvent) => void;
  onEventHover: (ev: CalendarEvent | null, rect?: DOMRect) => void;
  onMoreClick: (day: Date, evs: CalendarEvent[], rect: DOMRect) => void;
}) {
  const gridStart = startOfWeek(startOfMonth(anchor));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const counts = cells.map((day) =>
    day.getMonth() === anchor.getMonth() ? events.filter((e) => eventOccursOnDay(e, day)).length : 0,
  );
  const peak = Math.max(0, ...counts);
  const peakIndex = peak > 0 ? counts.indexOf(peak) : -1;
  const weekTotals = Array.from({ length: 6 }, (_, w) => counts.slice(w * 7, w * 7 + 7).reduce((a, b) => a + b, 0));
  const dayTotals = WEEKDAYS.map((_, d) => counts.filter((_, i) => i % 7 === d).reduce((a, b) => a + b, 0));
  const monthTotal = counts.reduce((a, b) => a + b, 0);

  return (
    <div className="cal-month cal-month--framed cal-month--days">
      <div className="cal-strip" aria-hidden>
        {cells.map((day, i) =>
          day.getMonth() === anchor.getMonth() ? (
            <i key={i} className={i === peakIndex ? "is-peak" : counts[i] ? "is-busy" : ""} />
          ) : null,
        )}
      </div>
      <div className="cal-month__week">
        <div className="cal-side">Week</div>
        {WEEKDAYS.map((d) => (
          <div key={d}>{d}</div>
        ))}
        <div className="cal-days">Days</div>
      </div>
      <div className="cal-month__grid" key={formatDateKey(startOfMonth(anchor))}>
        {cells.map((day, index) => {
          const inNavRange = isWithinCalendarNavBounds(day);
          const dayEvents = events.filter((e) => eventOccursOnDay(e, day));
          const visible = dayEvents.slice(0, 3);
          const more = dayEvents.length - visible.length;
          const classes = [
            "cal-day",
            (day.getDay() === 0 || day.getDay() === 6) && "is-weekend",
            day.getMonth() !== anchor.getMonth() && "is-outside",
            isToday(day) && "is-today",
            isSameDay(day, selected) && "is-selected",
            dayEvents.length > 0 && "has-items",
            index === peakIndex && "is-peak",
          ].filter(Boolean).join(" ");
                  const tones = [...new Set(dayEvents.map((e) => layerColor(e.type, Boolean(e.linkedPO)).main))];
          const week = Math.floor(index / 7);
          return (
            <Fragment key={formatDateKey(day)}>
            {index % 7 === 0 && (
              <div className="cal-side">
                <b>W{isoWeek(cells[index + 3])}</b>
                <span>{weekTotals[week] ? `${weekTotals[week]} items` : "-"}</span>
              </div>
            )}
            <div className={classes} style={{ "--a": tones[0], "--b": tones[1] ?? tones[0] } as React.CSSProperties} onClick={() => inNavRange && onSelectDay(day)}>
              <button
                type="button"
                className="cal-day__num"
                disabled={!inNavRange}
                aria-label={`${day.toDateString()}, ${dayEvents.length} items`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDay(day);
                }}
              >
                {day.getDate()}
              </button>
              <div className="cal-day__list" onClick={(e) => e.stopPropagation()}>
                {visible.map((ev) => (
                  <EventChip key={ev.id} ev={ev} onClick={() => onEventClick(ev)} onHover={onEventHover} />
                ))}
                {more > 0 && (
                  <button type="button" className="cal-more" onClick={(e) => onMoreClick(day, dayEvents, e.currentTarget.getBoundingClientRect())}>
                    +{more} more
                  </button>
                )}
              </div>
            </div>
            {index % 7 === 6 && (
              <div className="cal-days">
                {cells.slice(index - 6, index + 1).map((d, i) =>
                  d.getMonth() === anchor.getMonth() ? (
                    <button key={i} type="button" disabled={!isWithinCalendarNavBounds(d)} className={isToday(d) ? "is-today" : ""} title={`${d.toDateString()} - ${counts[index - 6 + i]} items`} aria-label={`${d.toDateString()}, ${counts[index - 6 + i]} items`} onClick={() => onSelectDay(d)}>
                      {d.getDate()}
                    </button>
                  ) : null,
                )}
              </div>
            )}
            </Fragment>
          );
        })}
      </div>
      <div className="cal-foot">
        <div className="cal-side">
          <b>Total</b>
          <span>{monthTotal} items</span>
        </div>
        {WEEKDAYS.map((d, i) => (
          <div key={d}>
            <b>{d}</b>
            <span>{dayTotals[i] ? `${dayTotals[i]} items` : "-"}</span>
          </div>
        ))}
        <div className="cal-days">
          <b>Month</b>
          <span>{new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()}</span>
        </div>
      </div>
    </div>
  );
}

export function DayMorePopover({
  day,
  events,
  anchor,
  onClose,
  onEventClick,
}: {
  day: Date;
  events: CalendarEvent[];
  anchor: DOMRect;
  onClose: () => void;
  onEventClick: (ev: CalendarEvent) => void;
}) {
  const height = 320;
  const fitsBelow = anchor.bottom + height + 8 < window.innerHeight;
  const top = fitsBelow ? anchor.bottom + 4 : Math.max(8, anchor.top - height - 4);

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="cal-pop" style={{ top, left: Math.max(8, Math.min(anchor.left, window.innerWidth - 336)) }}>
        <p>
          {day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}
          <span>{events.length} items</span>
        </p>
        <div>
          {events.map((ev) => (
            <EventChip key={ev.id} ev={ev} onClick={() => onEventClick(ev)} />
          ))}
        </div>
      </div>
    </>
  );
}