import { useState } from "react";
import { Button, ConfigProvider, Dropdown, Popover } from "antd";
import { ArrowDown, ArrowUp, CalendarPlus, ChevronDown, ChevronUp, PenLine } from "lucide-react";
import {
  addDays,
  addMonths,
  canNavigateToMonth,
  formatDateKey,
  isSameDay,
  isToday,
  isWithinCalendarNavBounds,
  startOfMonth,
  startOfWeek,
} from "../../lib/calendarUtils";
import { CAL_COLORS } from "../../lib/calendarTheme";
import type { CalendarEvent, CalendarEventType } from "../../types/calendar.types";
import "./miniCalendar.css";

interface Props {
  anchor: Date;
  selected: Date;
  events: CalendarEvent[];
  onSelectDay: (d: Date) => void;
  onMonthChange: (d: Date) => void;
  /** "Add reminder" shows only when this is given. */
  onCreate?: (type: CalendarEventType) => void;
  /** "Add calendar" shows only when both are given. */
  layers?: Record<CalendarEventType, boolean>;
  onLayersChange?: (next: Record<CalendarEventType, boolean>) => void;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function MonthGrid({ month, selected, onSelectDay }: { month: Date; selected: Date; onSelectDay: (d: Date) => void }) {
  const first = startOfWeek(month, 0);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const total = Math.ceil((month.getDay() + days) / 7) * 7;

  return (
    <div className="mcal__grid">
      {WEEKDAYS.map((d, i) => (
        <span key={i} className="mcal__weekday" aria-hidden>{d}</span>
      ))}
      {Array.from({ length: total }, (_, i) => addDays(first, i)).map((day) => {
        const outside = day.getMonth() !== month.getMonth();
        const isSelected = !outside && isSameDay(day, selected);
        const classes = ["mcal__day", outside && "is-outside", isSelected && "is-selected", !outside && isToday(day) && "is-today"]
          .filter(Boolean)
          .join(" ");
        return (
          <button
            key={formatDateKey(day)}
            type="button"
            className={classes}
            disabled={!isWithinCalendarNavBounds(day)}
            aria-pressed={isSelected}
            aria-label={day.toDateString()}
            onClick={() => onSelectDay(day)}
          >
            <span>{day.getDate()}</span>
          </button>
        );
      })}
    </div>
  );
}

export function GlassCalendar({ anchor, selected, onSelectDay, onMonthChange, onCreate, layers, onLayersChange }: Props) {
  const [showNext, setShowNext] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(anchor.getFullYear());

  const month = startOfMonth(anchor);
  const next = addMonths(month, 1);
  const canGoPrev = canNavigateToMonth(addMonths(month, -1));
  const canGoNext = canNavigateToMonth(next);
  const monthName = (d: Date) => d.toLocaleDateString("en-GB", { month: "long" });

  const picker = (
    <div className="mcal-picker">
      <div className="mcal-picker__year">
        <Button type="text" size="small" aria-label="Previous year" onClick={() => setPickerYear((y) => y - 1)}>{"\u2039"}</Button>
        <strong>{pickerYear}</strong>
        <Button type="text" size="small" aria-label="Next year" onClick={() => setPickerYear((y) => y + 1)}>{"\u203a"}</Button>
      </div>
      <div className="mcal-picker__months">
        {MONTHS.map((label, i) => {
          const target = new Date(pickerYear, i, 1);
          const active = i === month.getMonth() && pickerYear === month.getFullYear();
          return (
            <Button
              key={label}
              type={active ? "primary" : "text"}
              size="small"
              disabled={!canNavigateToMonth(target)}
              onClick={() => { onMonthChange(target); setPickerOpen(false); }}
            >
              {label}
            </Button>
          );
        })}
      </div>
    </div>
  );

  return (
    <ConfigProvider theme={{ token: { colorPrimary: "#1976D2" } }}>
      <div className="mcal">
        <div className="mcal__head">
          <Popover
            trigger="click"
            placement="bottomLeft"
            content={picker}
            open={pickerOpen}
            onOpenChange={(open) => { setPickerOpen(open); if (open) setPickerYear(month.getFullYear()); }}
          >
            <button type="button" className="mcal__title" aria-label="Choose month and year">
              <ChevronDown aria-hidden />
              <strong>{monthName(month)}</strong>
              <span>{month.getFullYear()}</span>
            </button>
          </Popover>
          <div className="mcal__nav">
            <button type="button" aria-label="Previous month" disabled={!canGoPrev} onClick={() => onMonthChange(addMonths(month, -1))}>
              <ArrowUp aria-hidden />
            </button>
            <button type="button" aria-label="Next month" disabled={!canGoNext} onClick={() => onMonthChange(next)}>
              <ArrowDown aria-hidden />
            </button>
          </div>
        </div>

        <div key={formatDateKey(month)} className="mcal__fade">
          <MonthGrid month={month} selected={selected} onSelectDay={onSelectDay} />
        </div>

        <div className={`mcal__collapse ${showNext ? "is-open" : ""}`}>
          <div>
            <div key={formatDateKey(next)} className="mcal__fade">
              <p className="mcal__next-title">{monthName(next)} {next.getFullYear()}</p>
              <MonthGrid month={next} selected={selected} onSelectDay={onSelectDay} />
            </div>
          </div>
        </div>

        <button
          type="button"
          className="mcal__divider"
          aria-expanded={showNext}
          aria-label={showNext ? "Hide next month" : "Show next month"}
          onClick={() => setShowNext((v) => !v)}
        >
          {showNext ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
        </button>

        {layers && onLayersChange && (
          <Dropdown
            trigger={["click"]}
            menu={{
              multiple: true,
              selectable: true,
              selectedKeys: (Object.keys(layers) as CalendarEventType[]).filter((t) => layers[t]),
              items: (Object.keys(layers) as CalendarEventType[]).map((t) => ({
                key: t,
                label: `${layers[t] ? "\u2713 " : ""}${CAL_COLORS[t]?.label ?? t}`,
              })),
              onClick: ({ key }) => {
                const t = key as CalendarEventType;
                onLayersChange({ ...layers, [t]: !layers[t] });
              },
            }}
          >
            <button type="button" className="mcal__action">
              <CalendarPlus aria-hidden />
              Add calendar
            </button>
          </Dropdown>
        )}

        {onCreate && (
          <button type="button" className="mcal__action" onClick={() => onCreate("reminder")}>
            <PenLine aria-hidden />
            Add reminder
          </button>
        )}
      </div>
    </ConfigProvider>
  );
}
