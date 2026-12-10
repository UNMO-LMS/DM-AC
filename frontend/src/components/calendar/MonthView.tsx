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
import { CalendarEventBlock } from "./CalendarEventBlock";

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
  const monthStart = startOfMonth(anchor);
  const gridStart = startOfWeek(monthStart);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));

  return (
    <div className="flex-1 min-w-0 bg-white rounded-[24px] border border-[#EEEEEF] overflow-hidden shadow-sm flex flex-col min-h-[600px]">
      <div className="grid grid-cols-7 border-b border-[#EEEEEF] bg-[#FAFAFA] min-w-0">
        {WEEKDAYS.map((d, i) => (
          <div key={d} className={`py-2 px-0.5 text-center text-[10px] sm:text-xs font-semibold text-gray-500 truncate min-w-0 ${i >= 5 ? "bg-[#FAFAFA]" : ""}`}>
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 flex-1 auto-rows-fr min-w-0">
        {cells.map((day) => {
          const inMonth = day.getMonth() === anchor.getMonth();
          const inNavRange = isWithinCalendarNavBounds(day);
          const dayEvents = events.filter((e) => eventOccursOnDay(e, day));
          const visible = dayEvents.slice(0, 3);
          const more = dayEvents.length - visible.length;
          const weekend = day.getDay() === 0 || day.getDay() === 6;
          return (
            <div
              key={formatDateKey(day)}
              className={`min-h-[100px] min-w-0 border-b border-r border-[#EEEEEF] p-1 sm:p-1.5 ${weekend ? "bg-[#FAFAFA]" : "bg-white"} ${
                !inMonth ? "opacity-50" : ""
              } ${!inNavRange ? "opacity-30" : ""}`}
              onClick={() => inNavRange && onSelectDay(day)}
            >
              <button
                type="button"
                disabled={!inNavRange}
                onClick={(e) => {
                  e.stopPropagation();
                  if (inNavRange) onSelectDay(day);
                }}
                className={`w-7 h-7 rounded-full text-sm font-medium mb-1 flex items-center justify-center ${
                  isToday(day) ? "bg-[#A00000] text-white" : isSameDay(day, selected) ? "ring-2 ring-[#A00000] text-[#A00000]" : "text-gray-700 hover:bg-gray-100"
                } ${!inNavRange ? "cursor-not-allowed opacity-40" : ""}`}
              >
                {day.getDate()}
              </button>
              <div className="space-y-0.5" onClick={(e) => e.stopPropagation()}>
                {visible.map((ev) => (
                  <CalendarEventBlock
                    key={ev.id}
                    event={ev}
                    variant="pill"
                    onClick={() => onEventClick(ev)}
                    onMouseEnter={(e) => onEventHover(ev, (e.currentTarget as HTMLElement).getBoundingClientRect())}
                    onMouseLeave={() => onEventHover(null)}
                  />
                ))}
                {more > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoreClick(day, dayEvents, (e.currentTarget as HTMLElement).getBoundingClientRect());
                    }}
                    className="w-full text-center py-1 mt-1 text-[10px] font-bold text-[#A00000] hover:text-white bg-[#FCEAEA] hover:bg-[#A00000] rounded-md transition-colors"
                  >
                    Show All ({more})
                  </button>
                )}
              </div>
            </div>
          );
        })}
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
  const popoverHeight = 256; // matches max-h-64
  const fitsBelow = anchor.bottom + popoverHeight + 8 < window.innerHeight;
  const top = fitsBelow ? anchor.bottom + 4 : Math.max(8, anchor.top - popoverHeight - 4);

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        className="fixed z-50 w-64 bg-white rounded-xl shadow-lg border border-[#EEEEEF] p-3 max-h-64 overflow-y-auto"
        style={{ top, left: Math.min(anchor.left, window.innerWidth - 280) }}
      >
        <p className="text-sm font-bold text-gray-900 mb-2">
          {day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}
        </p>
        <div className="space-y-1">
          {events.map((ev) => (
            <CalendarEventBlock key={ev.id} event={ev} variant="pill" onClick={() => onEventClick(ev)} />
          ))}
        </div>
      </div>
    </>
  );
}
