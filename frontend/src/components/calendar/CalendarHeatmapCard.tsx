import { useMemo } from "react";
import { ActivityHeatmap } from "./ActivityHeatmap";
import { formatDateKey } from "../../lib/calendarUtils";
import type { CalendarEvent } from "../../types/calendar.types";
import "./activityHeatmap.css";

export function CalendarHeatmapCard({ events, anchor, loading }: { events: CalendarEvent[]; anchor: Date; loading: boolean }) {
  const year = anchor.getFullYear();
  const data = useMemo(() => {
    const counts = new Map<string, number>();
    events.forEach((ev) => {
      const d = new Date(ev.startAt);
      if (Number.isNaN(d.getTime())) return;
      const key = formatDateKey(d);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return [...counts].map(([date, value]) => ({ date, value }));
  }, [events]);
  const days = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;

  return (
    <section className="hm-card">
      <h3>Activity in {year}</h3>
      {loading ? (
        <div className="hm-skel" role="status" aria-label="Loading activity" />
      ) : (
        <ActivityHeatmap data={data} days={days} endDate={`${year}-12-31`} unit="events" />
      )}
    </section>
  );
}