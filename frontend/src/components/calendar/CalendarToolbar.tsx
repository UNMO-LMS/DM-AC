import React from "react";
import { Filter, List, Search } from "lucide-react";
import type { CalendarViewMode } from "../../types/calendar.types";
import { formatCalendarNavRangeLabel, formatPeriodLabel } from "../../lib/calendarUtils";

interface Props {
  view: CalendarViewMode;
  anchor: Date;
  onToday: () => void;
  onPrev: () => void;
  onNext: () => void;
  canGoPrev?: boolean;
  canGoNext?: boolean;
  onViewChange: (v: CalendarViewMode) => void;
  search: string;
  onSearchChange: (s: string) => void;
  showFilters: boolean;
  onToggleFilters: () => void;
}


export const CalendarToolbar: React.FC<Props> = ({
  view,
  anchor,
  onToday,
  onPrev,
  onNext,
  canGoPrev = true,
  canGoNext = true,
  onViewChange,
  search,
  onSearchChange,
  showFilters,
  onToggleFilters,
}) => {
  const { primary, secondary } = formatPeriodLabel(view, anchor);
  const navRange = formatCalendarNavRangeLabel();

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 mb-4">
      <div className="flex items-center gap-3 flex-wrap">
        <button type="button" onClick={onToday} className="px-4 py-2 rounded-full border border-[#E8E8EA] text-sm font-semibold text-gray-700 hover:bg-gray-50">
          Today
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrev}
            disabled={!canGoPrev}
            className="w-9 h-9 rounded-full hover:bg-[#FCEAEA] text-gray-700 font-bold disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={!canGoNext}
            className="w-9 h-9 rounded-full hover:bg-[#FCEAEA] text-gray-700 font-bold disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            ›
          </button>
        </div>
        <div>
          <h2 className="text-lg font-bold text-gray-900">{primary}</h2>
          <p className="text-xs text-gray-500">
            {secondary} · {navRange}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => onViewChange("agenda")}
          className={`p-2.5 rounded-full border ${view === "agenda" ? "bg-[#FCEAEA] border-[#A00000]/30 text-[#A00000]" : "border-[#E8E8EA] text-gray-600 hover:bg-gray-50"}`}
          title="Agenda list"
        >
          <List className="w-4 h-4" />
        </button>

        {/* Segmented Week/Month control */}
        <div className="flex bg-[#F1F3F5] p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => onViewChange("week")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
              view === "week" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-900"
            }`}
          >
            Week
          </button>
          <button
            type="button"
            onClick={() => onViewChange("month")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
              view === "month" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-900"
            }`}
          >
            Month
          </button>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search events…"
            className="pl-9 pr-3 py-2 rounded-full border border-[#E8E8EA] text-sm w-44 focus:outline-none focus:border-[#A00000]"
          />
        </div>

        <button
          type="button"
          onClick={onToggleFilters}
          className={`p-2.5 rounded-full border ${showFilters ? "bg-[#FCEAEA] border-[#A00000]/30 text-[#A00000]" : "border-[#E8E8EA] text-gray-600 hover:bg-gray-50"}`}
        >
          <Filter className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
