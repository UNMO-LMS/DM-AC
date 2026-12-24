import { addDays, eventOccursOnDay, formatDateKey, isToday, startOfWeek } from "../../lib/calendarUtils";
import type { CalendarEvent } from "../../types/calendar.types";

interface Props {
  anchor: Date;
  events: CalendarEvent[];
  onSelectDay: (d: Date) => void;
}

export function YearView({ anchor, events, onSelectDay }: Props) {
  const year = anchor.getFullYear();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 p-2">
      {Array.from({ length: 12 }, (_, month) => {
        const first = new Date(year, month, 1);
        const start = startOfWeek(first);
        return (
          <section key={month}>
            <h3 className="mb-2 text-sm font-semibold text-gray-800">{first.toLocaleDateString("en-GB", { month: "long" })}</h3>
            <div className="grid grid-cols-7 text-center text-xs">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <span key={i} className="py-1 text-gray-600">{d}</span>
              ))}
              {Array.from({ length: 42 }, (_, i) => {
                const day = addDays(start, i);
                if (day.getMonth() !== month) return <span key={i} />;
                const count = events.filter((e) => eventOccursOnDay(e, day)).length;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`${formatDateKey(day)}, ${count} items`}
                    onClick={() => onSelectDay(day)}
                    className={`mx-auto w-7 h-7 rounded-full ${isToday(day) ? "bg-primary text-white" : count ? "bg-primary/10 text-primary font-semibold" : "text-gray-700 hover:bg-gray-100"}`}
                  >
                    {day.getDate()}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}