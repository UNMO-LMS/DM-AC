import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, PenLine, Plus } from "lucide-react";
import {
  addDays,
  addMonths,
  canNavigateToMonth,
  eventOccursOnDay,
  formatCalendarNavRangeLabel,
  formatDateKey,
  isSameDay,
  isToday,
  isWithinCalendarNavBounds,
  startOfMonth,
  startOfWeek,
} from "../../lib/calendarUtils";
import { layerColor } from "../../lib/calendarTheme";
import type { CalendarEvent, CalendarEventType } from "../../types/calendar.types";
import "./glassCalendar.css";

interface Props {
  anchor: Date;
  selected: Date;
  events: CalendarEvent[];
  onSelectDay: (d: Date) => void;
  onMonthChange: (d: Date) => void;
  /** Footer actions show only when this is given. */
  onCreate?: (type: CalendarEventType) => void;
}

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

export function GlassCalendar({ anchor, selected, events, onSelectDay, onMonthChange, onCreate }: Props) {
  const [mode, setMode] = useState<"days" | "month">("month");
  const stripRef = useRef<HTMLDivElement>(null);
  const [showNext, setShowNext] = useState(false);

  const monthStart = startOfMonth(anchor);
  const monthKey = formatDateKey(monthStart);
  const selectedKey = formatDateKey(selected);
  const daysInMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const cells =
    mode === "month"
      ? Array.from({ length: 42 }, (_, i) => addDays(startOfWeek(monthStart), i))
      : Array.from({ length: daysInMonth }, (_, i) => addDays(monthStart, i));

  const canGoPrev = canNavigateToMonth(addMonths(anchor, -1));
  const canGoNext = canNavigateToMonth(addMonths(anchor, 1));

  // Keep the selected day (or else the 1st) in the middle of the strip.
  // Only the strip scrolls, never the page.
  useEffect(() => {
    const strip = stripRef.current;
    if (mode !== "days" || !strip) return;
    const target =
      strip.querySelector<HTMLElement>(`[data-day="${selectedKey}"]`) ??
      strip.querySelector<HTMLElement>("[data-day]");
    if (!target) return;
    const offset = target.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollLeft += offset - (strip.clientWidth - target.clientWidth) / 2;
  }, [mode, monthKey, selectedKey]);

  // A mouse wheel scrolls the strip sideways.
  useEffect(() => {
    const strip = stripRef.current;
    if (mode !== "days" || !strip) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = strip.scrollWidth - strip.clientWidth;
      const atEnd = e.deltaY < 0 ? strip.scrollLeft <= 0 : strip.scrollLeft >= max - 1;
      if (atEnd) return;
      e.preventDefault();
      strip.scrollLeft += e.deltaY;
    };
    strip.addEventListener("wheel", onWheel, { passive: false });
    return () => strip.removeEventListener("wheel", onWheel);
  }, [mode]);

  const renderDay = (day: Date) => {
    const inRange = isWithinCalendarNavBounds(day);
    const isSelected = isSameDay(day, selected);
    const dayEvents = events.filter((e) => eventOccursOnDay(e, day));
    const dots = [...new Set(dayEvents.map((e) => (e.linkedPO ? "po" : e.type)))]
      .slice(0, 3)
      .map((t) => (t === "po" ? layerColor("event", true).main : layerColor(t as CalendarEventType).main));
    const classes = [
      "gcal__day",
      isSelected && "is-selected",
      isSameDay(startOfWeek(day), startOfWeek(selected)) && "in-week",
      isToday(day) && "is-today",
      day.getMonth() !== anchor.getMonth() && "is-outside",
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <button
        type="button"
        className={classes}
        disabled={!inRange}
        aria-pressed={isSelected}
        aria-label={`${day.toDateString()}, ${dayEvents.length} items`}
        onClick={() => inRange && onSelectDay(day)}
      >
        {day.getDate()}
        <span className="gcal__dots" aria-hidden>
          {dots.map((c, i) => (
            <i key={i} style={{ background: isSelected ? "#fff" : c }} />
          ))}
        </span>
      </button>
    );
  };

  return (
    <div className="gcal">
      <div className="gcal__glass">
        <div className="gcal__tabs" role="group" aria-label="Mini calendar layout">
          {(["days", "month"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
              {m === "days" ? "Days" : "Month"}
            </button>
          ))}
        </div>

        <div className="gcal__head">
          <p key={monthKey}>
            {anchor.toLocaleDateString("en-GB", { month: "long" })}
            <span>{anchor.getFullYear()}</span>
          </p>
          <div>
            <button
              type="button"
              aria-label="Previous month"
              disabled={!canGoPrev}
              onClick={() => canGoPrev && onMonthChange(addMonths(anchor, -1))}
            >
              <ArrowUp aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Next month"
              disabled={!canGoNext}
              onClick={() => canGoNext && onMonthChange(addMonths(anchor, 1))}
            >
              <ArrowDown aria-hidden />
            </button>
          </div>
        </div>
        <small className="gcal__range">{formatCalendarNavRangeLabel()}</small>

        {mode === "days" ? (
          <div className="gcal__strip" ref={stripRef}>
            {cells.map((day) => (
              <div key={formatDateKey(day)} data-day={formatDateKey(day)} className="gcal__col">
                <span aria-hidden>{WEEKDAYS[(day.getDay() + 6) % 7]}</span>
                {renderDay(day)}
              </div>
            ))}
          </div>
        ) : (
          <div className="gcal__grid">
            {WEEKDAYS.map((d, i) => (
              <span key={i} aria-hidden>{d}</span>
            ))}
            {cells.map((day) => (
              <div key={formatDateKey(day)}>{showNext && day > monthStart && day.getMonth() !== anchor.getMonth() ? null : renderDay(day)}</div>
            ))}
          </div>
        )}

        {mode === "month" && showNext && (() => {
          const next = addMonths(monthStart, 1);
          return (
            <div className="gcal__next">
              <p>{next.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
              <div className="gcal__grid">
                {WEEKDAYS.map((d, i) => (
                  <span key={i} aria-hidden>{d}</span>
                ))}
                {Array.from({ length: 42 }, (_, i) => addDays(startOfWeek(next), i)).map((day) => (
                  <div key={formatDateKey(day)}>{day.getMonth() === next.getMonth() ? renderDay(day) : null}</div>
                ))}
              </div>
            </div>
          );
        })()}

        {mode === "month" && (
          <button type="button" className="gcal__more" aria-expanded={showNext} aria-label={showNext ? "Hide next month" : "Show next month"} onClick={() => setShowNext((v) => !v)}>
            {showNext ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
          </button>
        )}

        {onCreate && (
          <div className="gcal__foot">
            <button type="button" onClick={() => onCreate("reminder")}>
              <PenLine aria-hidden />
              Add reminder
            </button>
            <button type="button" className="gcal__new" onClick={() => onCreate("event")}>
              <Plus aria-hidden />
              New event
            </button>
          </div>
        )}
      </div>
    </div>
  );
}