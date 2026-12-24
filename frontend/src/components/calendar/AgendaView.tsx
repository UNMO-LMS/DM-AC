import { useEffect, useRef } from "react";
import { formatDateKey, formatTimeRange } from "../../lib/calendarUtils";
import { layerColor } from "../../lib/calendarTheme";
import type { CalendarEvent } from "../../types/calendar.types";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";

interface Props {
  anchor?: Date;
  events: CalendarEvent[];
  onEventClick: (ev: CalendarEvent) => void;
}

export function AgendaView({ anchor = new Date(), events, onEventClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const todayKey = formatDateKey(new Date());

  const targetYear = anchor.getFullYear();
  const targetMonth = anchor.getMonth();

  const monthEvents = events.filter((ev) => {
    const d = new Date(ev.startAt);
    return d.getFullYear() === targetYear && d.getMonth() === targetMonth;
  });

  const sorted = [...monthEvents].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  const grouped = new Map<string, CalendarEvent[]>();
  sorted.forEach((ev) => {
    const key = formatDateKey(new Date(ev.startAt));
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(ev);
  });

  useEffect(() => {
    const todayEl = containerRef.current?.querySelector("#agenda-today");
    if (todayEl) {
      todayEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [anchor]);

  const monthName = anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  if (grouped.size === 0) {
    return (
      <div className="flex-1 bg-white rounded-[24px] border border-[#EEEEEF] p-12 text-center text-gray-500 shadow-sm flex flex-col items-center justify-center min-h-[360px]">
        <p className="text-base font-semibold text-gray-700">No events or tasks scheduled for {monthName}.</p>
        <p className="text-xs text-gray-400 mt-1">Use the navigation controls to switch months or add a new event.</p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="cal-agenda flex-1 bg-white rounded-[24px] border border-[#EEEEEF] overflow-auto shadow-sm p-6 space-y-6 max-h-[700px]">
      {[...grouped.entries()].map(([dateKey, evs]) => {
        const isToday = dateKey === todayKey;
        return (
          <div key={dateKey} id={isToday ? "agenda-today" : undefined} className="scroll-mt-4">
            <h3 className="text-sm font-bold text-gray-900 mb-3 sticky top-0 bg-white/95 backdrop-blur-sm py-1.5 border-b border-gray-100 flex items-center gap-2">
              <span>
                {new Date(dateKey + "T12:00:00").toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
              {isToday && (
                <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide bg-[#A00000] text-white rounded-full">
                  Today
                </span>
              )}
            </h3>
            <div className="space-y-2 pt-1">
              {evs.map((ev) => {
                const colors = layerColor(ev.type, Boolean(ev.linkedPO));
                const name = ev.assignedUser?.fullName || "—";
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onEventClick(ev)}
                    className={`cal-agenda__item w-full flex items-center gap-4 p-3 rounded-xl border text-left transition-all ${
                      isToday ? "border-[#A00000]/30 bg-red-50/20 hover:bg-red-50/50 shadow-xs" : "border-[#EEEEEF] hover:bg-[#FAFAFA]"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colors.main }} />
                    <span className="text-sm text-[#6B7280] w-28 shrink-0">{formatTimeRange(ev)}</span>
                    <span className="text-sm font-semibold text-[#1A1A1A] flex-1 truncate">{ev.title}</span>
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                      style={{ background: getAvatarColor(name) }}
                    >
                      {initialsOf(name)}
                    </div>
                    <span className="text-xs text-[#6B7280] capitalize shrink-0">{ev.type}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
