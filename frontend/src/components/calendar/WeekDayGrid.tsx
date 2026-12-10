import React, { useCallback, useEffect, useRef, useState } from "react";
import { DAY_END_HOUR, DAY_START_HOUR, HOUR_HEIGHT } from "../../lib/calendarTheme";
import {
  eventOccursOnDay,
  eventTopAndHeight,
  formatDateKey,
  isSameDay,
  isToday,
  minutesSinceMidnight,
} from "../../lib/calendarUtils";
import type { CalendarEvent } from "../../types/calendar.types";
import { CalendarEventBlock } from "./CalendarEventBlock";

interface Props {
  days: Date[];
  events: CalendarEvent[];
  singleColumn?: boolean;
  onSlotClick: (day: Date, startMin: number, endMin: number, rect: DOMRect) => void;
  onEventClick: (ev: CalendarEvent) => void;
  onEventHover: (ev: CalendarEvent | null, rect?: DOMRect) => void;
  onEventMove: (ev: CalendarEvent, day: Date, startMin: number) => void;
  onEventResize: (ev: CalendarEvent, endMin: number) => void;
}

interface EventPosition {
  ev: CalendarEvent;
  pos: { top: number; height: number };
  startMin: number;
  endMin: number;
  colIndex: number;
  totalCols: number;
}

function computeDayEventPositions(dayEvents: CalendarEvent[], day: Date): EventPosition[] {
  const items: { ev: CalendarEvent; pos: { top: number; height: number }; startMin: number; endMin: number }[] = [];

  dayEvents.forEach((ev) => {
    const pos = eventTopAndHeight(ev, day);
    if (!pos) return;
    const start = new Date(ev.startAt);
    const end = new Date(ev.endAt);
    let startMin = isSameDay(start, day) ? minutesSinceMidnight(start) : 0;
    let endMin = isSameDay(end, day) ? minutesSinceMidnight(end) : 24 * 60;
    if (endMin <= startMin) endMin = startMin + 60;
    items.push({ ev, pos, startMin, endMin });
  });

  // Sort by startMin ascending, then by duration descending
  items.sort((a, b) => a.startMin - b.startMin || (b.endMin - b.startMin) - (a.endMin - a.startMin));

  // Group into overlapping clusters
  const clusters: (typeof items)[] = [];
  let currentCluster: typeof items = [];
  let clusterMaxEnd = -1;

  items.forEach((item) => {
    if (currentCluster.length === 0) {
      currentCluster.push(item);
      clusterMaxEnd = item.endMin;
    } else if (item.startMin < clusterMaxEnd) {
      currentCluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.endMin;
    }
  });
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const results: EventPosition[] = [];

  clusters.forEach((cluster) => {
    const columns: number[] = [];
    const clusterResults: { item: (typeof items)[0]; colIndex: number }[] = [];

    cluster.forEach((item) => {
      let assignedCol = -1;
      for (let i = 0; i < columns.length; i++) {
        if (columns[i] <= item.startMin) {
          assignedCol = i;
          columns[i] = item.endMin;
          break;
        }
      }
      if (assignedCol === -1) {
        assignedCol = columns.length;
        columns.push(item.endMin);
      }
      clusterResults.push({ item, colIndex: assignedCol });
    });

    const totalCols = columns.length;
    clusterResults.forEach(({ item, colIndex }) => {
      results.push({
        ev: item.ev,
        pos: item.pos,
        startMin: item.startMin,
        endMin: item.endMin,
        colIndex,
        totalCols,
      });
    });
  });

  return results;
}

export function WeekDayGrid({
  days,
  events,
  singleColumn,
  onSlotClick,
  onEventClick,
  onEventHover,
  onEventMove: _onEventMove,
  onEventResize: _onEventResize,
}: Props) {
  const [now, setNow] = useState(new Date());
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    mode: "create" | "move" | "resize";
    event?: CalendarEvent;
    day?: Date;
    startY?: number;
    startMin?: number;
  } | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  // Auto-scroll to daytime hours (~7:00 AM) on mount
  useEffect(() => {
    if (containerRef.current) {
      const scrollHour = Math.max(0, Math.min(new Date().getHours() - 1, 7));
      containerRef.current.scrollTop = scrollHour * HOUR_HEIGHT;
    }
  }, []);

  const hours = Array.from({ length: DAY_END_HOUR - DAY_START_HOUR }, (_, i) => DAY_START_HOUR + i);
  const gridHeight = hours.length * HOUR_HEIGHT;

  const yToMinutes = (y: number) => {
    const raw = (y / HOUR_HEIGHT) * 60;
    return Math.round(raw / 15) * 15;
  };

  const handleGridMouseDown = (day: Date, e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("[data-event-block]")) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const y = e.clientY - rect.top;
    const startMin = yToMinutes(y);
    dragRef.current = { mode: "create", day, startY: e.clientY, startMin };
  };

  const handleGridMouseUp = useCallback(
    (day: Date, e: React.MouseEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.mode !== "create" || !drag.startMin) return;
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const y = e.clientY - rect.top;
      let endMin = yToMinutes(y);
      if (endMin <= drag.startMin) endMin = drag.startMin + 60;
      onSlotClick(day, drag.startMin, endMin, rect);
      dragRef.current = null;
    },
    [onSlotClick]
  );

  const currentTimeTop = (day: Date) => {
    if (!isToday(day)) return null;
    return (minutesSinceMidnight(now) / 60) * HOUR_HEIGHT;
  };

  const hasAnyAllDayEvents = days.some((day) =>
    events.some((e) => eventOccursOnDay(e, day) && e.allDay)
  );

  const colCountClass = singleColumn ? "grid-cols-1" : days.length === 7 ? "grid-cols-7" : `grid-cols-${days.length}`;

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = 7.5 * HOUR_HEIGHT;
    }
  }, []);

  return (
    <div
      ref={containerRef}
      className="flex-1 min-w-0 bg-white rounded-[24px] border border-[#EEEEEF] overflow-y-auto overflow-x-auto shadow-sm h-[calc(100vh-250px)] min-h-[320px] sm:min-h-[500px] max-h-[640px] custom-red-scrollbar"
    >
      <div className="min-w-[700px] flex flex-col">
        {/* Sticky Header: Date Titles & All-Day Row */}
        <div className="sticky top-0 z-30 bg-white border-b border-[#EEEEEF] shadow-[0_2px_4px_rgba(0,0,0,0.02)]">
          {/* Day Headers Row */}
          <div className="flex">
            <div className="w-14 shrink-0 border-r border-[#EEEEEF] bg-white" />
            <div className={`grid ${colCountClass} flex-1 min-w-0`}>
              {days.map((day) => {
                const weekend = day.getDay() === 0 || day.getDay() === 6;
                const today = isToday(day);
                return (
                  <div
                    key={`header-${formatDateKey(day)}`}
                    className={`min-w-0 border-r border-[#EEEEEF] py-2 text-center text-sm ${
                      weekend ? "bg-[#FAFAFA]" : "bg-white"
                    } ${today ? "text-[#A00000] font-bold" : "text-gray-700"}`}
                  >
                    <div className="text-xs text-gray-400 font-medium truncate">
                      {day.toLocaleDateString("en-GB", { weekday: "short" })}
                    </div>
                    <div
                      className={`inline-flex w-8 h-8 items-center justify-center rounded-full mt-0.5 font-bold ${
                        today ? "bg-[#A00000] text-white shadow-sm" : ""
                      }`}
                    >
                      {day.getDate()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* All-Day Events Section Row */}
          {hasAnyAllDayEvents && (
            <div className="flex border-t border-[#F3F4F6] bg-[#FAFAFA]/50">
              <div className="w-14 shrink-0 border-r border-[#EEEEEF] flex items-center justify-end pr-2 text-[9px] font-extrabold text-gray-400 uppercase tracking-wider select-none">
                all-day
              </div>
              <div className={`grid ${colCountClass} flex-1 min-w-0`}>
                {days.map((day) => {
                  const weekend = day.getDay() === 0 || day.getDay() === 6;
                  const allDayEvents = events.filter(
                    (e) => eventOccursOnDay(e, day) && e.allDay
                  );

                  return (
                    <div
                      key={`allday-${formatDateKey(day)}`}
                      className={`min-w-0 border-r border-[#EEEEEF] p-1.5 min-h-[42px] overflow-hidden ${
                        weekend ? "bg-[#FAFAFA]" : "bg-white"
                      }`}
                    >
                      <div className="space-y-1">
                        {allDayEvents.map((ev) => (
                          <CalendarEventBlock
                            key={`allday-ev-${ev.id}-${formatDateKey(day)}`}
                            event={ev}
                            variant="pill"
                            onClick={() => onEventClick(ev)}
                            onMouseEnter={(e) =>
                              onEventHover(ev, (e.currentTarget as HTMLElement).getBoundingClientRect())
                            }
                            onMouseLeave={() => onEventHover(null)}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Timed Hour Grid Body */}
        <div className="flex">
          {/* Y-Axis Hour Labels */}
          <div className="w-14 shrink-0 border-r border-[#EEEEEF] bg-white select-none">
            {hours.map((h) => (
              <div
                key={h}
                className={`text-[10px] text-gray-400 text-right pr-2 font-medium ${
                  h === 0 ? "pt-1" : "-mt-2.5"
                }`}
                style={{ height: HOUR_HEIGHT }}
              >
                {h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`}
              </div>
            ))}
          </div>

          {/* Day Columns Grid */}
          <div className={`grid ${colCountClass} flex-1 min-w-0`}>
            {days.map((day) => {
              const weekend = day.getDay() === 0 || day.getDay() === 6;
              const dayTimedEvents = events.filter(
                (e) => eventOccursOnDay(e, day) && !e.allDay
              );
              const eventPositions = computeDayEventPositions(dayTimedEvents, day);
              const timeTop = currentTimeTop(day);

              return (
                <div
                  key={formatDateKey(day)}
                  className={`min-w-0 border-r border-[#EEEEEF] ${
                    weekend ? "bg-[#FAFAFA]/50" : "bg-white"
                  }`}
                >
                  <div
                    className="relative"
                    style={{ height: gridHeight }}
                    onMouseDown={(e) => handleGridMouseDown(day, e)}
                    onMouseUp={(e) => handleGridMouseUp(day, e)}
                  >
                    {/* Hour Lines */}
                    {hours.map((h) => (
                      <div
                        key={h}
                        className="border-b border-[#F3F4F6]"
                        style={{ height: HOUR_HEIGHT }}
                      />
                    ))}

                    {/* Current Time Red Indicator */}
                    {timeTop != null && (
                      <div
                        className="absolute left-0 right-0 flex items-center z-20 pointer-events-none"
                        style={{ top: timeTop }}
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-[#A00000] -ml-1 shrink-0 shadow-sm" />
                        <div className="flex-1 h-[2px] bg-[#A00000]" />
                      </div>
                    )}

                    {/* Timed Event Blocks */}
                    {eventPositions.map(({ ev, pos, colIndex, totalCols }) => {
                      const leftPct = (colIndex / totalCols) * 100;
                      const widthPct = (1 / totalCols) * 100;

                      return (
                        <div
                          key={`timed-${ev.id}-${formatDateKey(day)}`}
                          data-event-block
                          className="absolute z-10"
                          style={{
                            top: pos.top,
                            height: pos.height,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                          }}
                        >
                          <CalendarEventBlock
                            event={ev}
                            variant="block"
                            className="relative h-full !static"
                            style={{ height: "100%" }}
                            onClick={() => onEventClick(ev)}
                            onMouseEnter={(e) =>
                              onEventHover(ev, (e.currentTarget as HTMLElement).getBoundingClientRect())
                            }
                            onMouseLeave={() => onEventHover(null)}
                            draggable
                            onDragStart={() => {
                              dragRef.current = { mode: "move", event: ev, day };
                            }}
                          />
                          <div
                            className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize"
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              dragRef.current = { mode: "resize", event: ev, day };
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
