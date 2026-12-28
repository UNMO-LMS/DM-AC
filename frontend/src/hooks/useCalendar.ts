import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import toast from "react-hot-toast";
import { getCachedCalendar, loadCalendar } from "../lib/calendarCache";
import type {
  CalendarEvent,
  CalendarFilters,
  CalendarViewMode,
} from "../types/calendar.types";
import { CALENDAR_LAYER_DEFAULTS } from "../types/calendar.types";
import {
  addDays,
  addMonths,
  canNavigateToMonth,
  clampCalendarAnchor,
  isWithinCalendarNavBounds,
  startOfWeek,
} from "../lib/calendarUtils";

export function useCalendar() {
  const [loading, setLoading] = useState(() => getCachedCalendar() === null);
  const [events, setEvents] = useState<CalendarEvent[]>(() => getCachedCalendar() ?? []);
  const latestLoad = useRef(0);
  const [view, setView] = useState<CalendarViewMode>("month");
  const [anchorDate, setAnchorDateState] = useState(() => clampCalendarAnchor(new Date()));
  const [selectedDate, setSelectedDateState] = useState(() => clampCalendarAnchor(new Date()));

  const setAnchorDate = useCallback<Dispatch<SetStateAction<Date>>>((value) => {
    setAnchorDateState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      return clampCalendarAnchor(next);
    });
  }, []);

  const setSelectedDate = useCallback<Dispatch<SetStateAction<Date>>>((value) => {
    setSelectedDateState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      return clampCalendarAnchor(next);
    });
  }, []);
  const [dayCount, setDayCount] = useState(1);
  const [layers, setLayers] = useState({ ...CALENDAR_LAYER_DEFAULTS });
  const [filters, setFilters] = useState<CalendarFilters>({
    search: "",
    priority: "all",
    assignedUserId: "all",
    fullDay: "all",
  });

  // Skeleton sirf tab jab dikhane ko kuch na ho; warna purana data rehta hai aur chupke se update hota hai.
  const load = useCallback(async (force: boolean) => {
    const mine = ++latestLoad.current;
    try {
      const next = await loadCalendar(force);
      if (mine !== latestLoad.current) return;
      startTransition(() => {
        setEvents(next);
        setLoading(false);
      });
    } catch (err: any) {
      if (mine !== latestLoad.current) return;
      toast.error(err?.response?.data?.message || "Failed to load calendar");
      setLoading(false);
    }
  }, []);

  const refetch = useCallback(() => load(true), [load]);

  useEffect(() => {
    load(false);
  }, [load]);

  const visibleEvents = useMemo(() => {
    return events.filter((ev) => {
      if (!layers[ev.type]) return false;

      if (filters.search) {
        const q = filters.search.toLowerCase().trim();
        const haystack = [
          ev.title,
          ev.description,
          ev.location,
          ev.assignedUser?.fullName,
          ev.type,
          ev.linkedPO?.poNumber,
          ev.linkedPO?.itemName,
          ev.linkedEntityType,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (filters.priority !== "all" && ev.priority !== filters.priority) return false;
      // Absences (holidays/leaves) are always shown regardless of assignedUserId filter
      if (ev.type !== "absence" && filters.assignedUserId !== "all" && !ev.assignedTo.includes(filters.assignedUserId)) return false;
      if (filters.fullDay !== "all") {
        const isFull = ev.allDay ? "1" : "0";
        if (isFull !== filters.fullDay) return false;
      }
      if (filters.hidden?.length) {
        const keys = [
          `status:${ev.status}`,
          `repeat:${ev.recurrenceRule ? "yes" : "no"}`,
          `place:${ev.videoLink ? "online" : ev.location ? "inperson" : "none"}`,
          `priority:${ev.priority || "none"}`,
          `length:${ev.allDay ? "full" : "timed"}`,
        ];
        if (keys.some((k) => filters.hidden!.includes(k))) return false;
      }
      return true;
    });
  }, [events, layers, filters]);

  const goToday = useCallback(() => {
    const now = clampCalendarAnchor(new Date());
    setAnchorDate(now);
    setSelectedDate(now);
  }, [setAnchorDate, setSelectedDate]);

  const goPrev = useCallback(() => {
    setAnchorDate((d) => {
      const prev =
        view === "month" || view === "agenda" || view === "year"
          ? addMonths(d, view === "year" ? -12 : -1)
          : view === "week"
            ? addDays(d, -7)
            : addDays(d, -dayCount);
      if (view === "month" || view === "agenda" || view === "year") {
        if (!canNavigateToMonth(prev)) return d;
      } else if (!isWithinCalendarNavBounds(prev)) {
        return d;
      }
      return prev;
    });
  }, [view, dayCount, setAnchorDate]);

  const goNext = useCallback(() => {
    setAnchorDate((d) => {
      const next =
        view === "month" || view === "agenda" || view === "year"
          ? addMonths(d, view === "year" ? 12 : 1)
          : view === "week"
            ? addDays(d, 7)
            : addDays(d, dayCount);
      if (view === "month" || view === "agenda" || view === "year") {
        if (!canNavigateToMonth(next)) return d;
      } else if (!isWithinCalendarNavBounds(next)) {
        return d;
      }
      return next;
    });
  }, [view, dayCount, setAnchorDate]);

  const canGoPrev = useMemo(() => {
    if (view === "month" || view === "agenda" || view === "year") {
      return canNavigateToMonth(addMonths(anchorDate, view === "year" ? -12 : -1));
    }
    const prev =
      view === "week" ? addDays(anchorDate, -7) : addDays(anchorDate, -dayCount);
    return isWithinCalendarNavBounds(prev);
  }, [anchorDate, view, dayCount]);

  const canGoNext = useMemo(() => {
    if (view === "month" || view === "agenda" || view === "year") {
      return canNavigateToMonth(addMonths(anchorDate, view === "year" ? 12 : 1));
    }
    const next =
      view === "week" ? addDays(anchorDate, 7) : addDays(anchorDate, dayCount);
    return isWithinCalendarNavBounds(next);
  }, [anchorDate, view, dayCount]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [anchorDate]);

  const myTasks = useMemo(
    () => visibleEvents.filter((e) => e.type === "task").slice(0, 10),
    [visibleEvents]
  );

  return {
    loading,
    events: visibleEvents,
    allEvents: events,
    view,
    setView,
    anchorDate,
    setAnchorDate,
    selectedDate,
    setSelectedDate,
    layers,
    setLayers,
    filters,
    setFilters,
    refetch,
    goToday,
    goPrev,
    goNext,
    canGoPrev,
    canGoNext,
    weekDays,
    dayCount,
    setDayCount,
    myTasks,
  };
}
