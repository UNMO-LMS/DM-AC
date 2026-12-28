import React, { useState } from "react";
import toast from "react-hot-toast";
import { Calendar, CalendarDays, CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, Clock, Columns2, Filter, Grid3x3, List, Printer, Search, Share2 } from "lucide-react";
import type { CalendarEventType, CalendarViewMode } from "../../types/calendar.types";
import { DayMenuItems, Dropdown, FilterMenuItems, NewMenuItems, type Layers } from "./CalendarMenus";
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
  onNew?: (type: CalendarEventType) => void;
  onWorkWeek: () => void;
  search: string;
  onSearchChange: (s: string) => void;
  dayCount: number;
  onDayCount: (n: number) => void;
  layers: Layers;
  onLayers: (next: Layers) => void;
  hidden: string[];
  onHidden: (next: string[]) => void;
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

const share = async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    toast.success("Calendar link copied");
  } catch {
    toast.error("Could not copy the link");
  }
};

export const CalendarToolbar: React.FC<Props> = (p) => {
  const [menu, setMenu] = useState<"new" | "day" | "filter" | null>(null);
  const toggle = (name: "new" | "day" | "filter") => (open: boolean) => setMenu((m) => (open ? name : m === name ? null : m));
  const filtered = p.hidden.length > 0 || Object.values(p.layers).some((v) => !v);

  const month = p.anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const weekStart = startOfWeek(p.anchor);
  const long = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const title =
    p.view === "week" ? `${long(weekStart)} - ${long(addDays(weekStart, p.workWeek ? 4 : 6))}`
    : p.view === "day" && p.dayCount > 1 ? `${long(p.anchor)} - ${long(addDays(p.anchor, p.dayCount - 1))}`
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
      </div>

      <div className="ol-strip flex items-center flex-wrap">
        {p.onNew && (
          <div className="ol-split">
            <button type="button" className="ol-new" onClick={() => p.onNew?.("event")} title="New event (N)">
              <CalendarPlus aria-hidden />
              New event
            </button>
            <Dropdown open={menu === "new"} onOpenChange={toggle("new")} label="Choose what to create" triggerClass="ol-caret" trigger={<ChevronDown aria-hidden />}>
              <NewMenuItems onEvent={() => p.onNew?.("event")} close={() => setMenu(null)} />
            </Dropdown>
          </div>
        )}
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
                <span className={value === "day" ? "ol-day" : "contents"}>
                <button type="button" title={label} aria-pressed={p.view === value && !(value === "week" && p.workWeek)} onClick={() => p.onViewChange(value)}>
                  <Icon className="w-4 h-4" />
                  <span>{label.split(" ")[0]}</span>
                </button>
                {value === "day" && (
                  <Dropdown open={menu === "day"} onOpenChange={toggle("day")} label="Choose number of days" trigger={<ChevronDown aria-hidden />}>
                    <DayMenuItems value={p.dayCount} onPick={(n) => { setMenu(null); p.onDayCount(n); }} />
                  </Dropdown>
                )}
                </span>
              </React.Fragment>
            );
          })}
        </div>
        <button type="button" className="ol-item ol-splitview" disabled title="Split view is not available yet">
          <Columns2 aria-hidden />
          <span>Split view</span>
        </button>
        <i className="ol-divider" aria-hidden />
        <Dropdown
          open={menu === "filter"}
          onOpenChange={toggle("filter")}
          label="Filters"
          triggerClass={`ol-item ${filtered ? "is-filtered" : ""}`}
          className="cal-dd--filter"
          trigger={<><Filter aria-hidden /><span>Filter</span><ChevronDown className="ol-chev" aria-hidden /></>}
        >
          <FilterMenuItems layers={p.layers} onLayers={p.onLayers} hidden={p.hidden} onHidden={p.onHidden} />
        </Dropdown>
        <i className="ol-divider" aria-hidden />
        <button type="button" className="ol-item ol-share" onClick={share} title="Copy link to this calendar">
          <Share2 aria-hidden />
          <span>Share</span>
        </button>
        <button type="button" className="ol-item" onClick={() => window.print()}>
          <Printer aria-hidden />
          <span>Print</span>
        </button>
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
