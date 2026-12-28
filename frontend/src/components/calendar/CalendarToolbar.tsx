import React from "react";
import { Calendar, CalendarDays, ChevronLeft, ChevronRight, Clock, Filter, Grid3x3, List, Search } from "lucide-react";
import type { CalendarViewMode } from "../../types/calendar.types";
import { addDays, formatPeriodLabel, startOfWeek } from "../../lib/calendarUtils";

interface Props {
  view: CalendarViewMode;
  anchor: Date;
  onToday: () => void;
  onPrev: () => void;
  onNext: () => void;
  canGoPrev?: boolean;
  canGoNext?: boolean;
  onViewChange: (v: CalendarViewMode) => void;
  workWeek: boolean;
  onNew?: () => void;
  onWorkWeek: () => void;
  search: string;
  onSearchChange: (s: string) => void;
  showFilters: boolean;
  onToggleFilters: () => void;
  renderTitle: (title: string) => React.ReactNode;
}

const VIEWS: [CalendarViewMode, string][] = [
  ["day", "Day (D)"],
  ["week", "Week (W)"],
  ["month", "Month (M)"],
  ["year", "Year (Y)"],
  ["agenda", "Schedule (A)"],
];

const VIEW_ICONS = { day: Clock, week: Grid3x3, month: Calendar, year: CalendarDays, agenda: List };

const ICON = "w-9 h-9 grid place-items-center rounded-full text-gray-700 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed";

export const CalendarToolbar: React.FC<Props> = (p) => {
  const month = p.anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const weekStart = startOfWeek(p.anchor);
  const long = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const title =
    p.view === "week" ? `${long(weekStart)} - ${long(addDays(weekStart, p.workWeek ? 4 : 6))}`
    : p.view === "year" ? String(p.anchor.getFullYear())
    : p.view === "day" ? formatPeriodLabel(p.view, p.anchor).primary
    : month;

  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <button type="button" onClick={p.onToday} className="h-9 px-4 rounded-full border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-100">
          <Calendar className="w-4 h-4" />
          Today
        </button>
        <button type="button" aria-label="Previous" onClick={p.onPrev} disabled={p.canGoPrev === false} className={ICON}>
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button type="button" aria-label="Next" onClick={p.onNext} disabled={p.canGoNext === false} className={ICON}>
          <ChevronRight className="w-5 h-5" />
        </button>
        {p.renderTitle(title)}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {p.onNew && (
          <button type="button" className="ol-new" onClick={p.onNew} title="New event (N)">
            <CalendarDays className="w-4 h-4" />
            New event
          </button>
        )}
        <label className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="search"
            aria-label="Search events"
            value={p.search}
            onChange={(e) => p.onSearchChange(e.target.value)}
            placeholder="Search"
            className="h-9 w-44 pl-9 pr-3 rounded-full border border-gray-300 text-sm"
          />
        </label>
        <button type="button" aria-label="Filters" aria-pressed={p.showFilters} onClick={p.onToggleFilters} className={`${ICON} ${p.showFilters ? "bg-gray-100" : ""}`}>
          <Filter className="w-4 h-4" />
          <span className="ol-label">Filter</span>
        </button>
        <div className="cal-views hidden sm:flex" role="group" aria-label="Calendar view">
          {VIEWS.map(([value, label]) => {
            const Icon = VIEW_ICONS[value as keyof typeof VIEW_ICONS];
            return (
              <React.Fragment key={value}>
                {value === "week" && (
                  <button type="button" title="Work week (Mon-Fri)" aria-pressed={p.view === "week" && p.workWeek} onClick={p.onWorkWeek}>
                    <CalendarDays className="w-4 h-4" />
                    <span>Work week</span>
                  </button>
                )}
                <button type="button" title={label} aria-pressed={p.view === value && !(value === "week" && p.workWeek)} onClick={() => p.onViewChange(value)}>
                  <Icon className="w-4 h-4" />
                  <span>{label.split(" ")[0]}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
        <select
          aria-label="Calendar view"
          value={p.view}
          onChange={(e) => {
            p.onViewChange(e.target.value as CalendarViewMode);
            e.target.blur();
          }}
          className="sm:hidden h-9 px-3 rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-700 cursor-pointer"
        >
          {VIEWS.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
    </header>
  );
};