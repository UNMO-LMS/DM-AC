import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import {
  TIMELINE_DATE_PICKER_OPEN_EVENT,
  broadcastTimelineDatePickerOpen,
} from "../../lib/timelineDatePickerExclusive";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const PANEL_MIN_WIDTH = 252;
const PANEL_MAX_WIDTH = 300;
const PANEL_EST_HEIGHT = 310;

function parseYmd(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
}

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function addMonths(d: Date, delta: number) {
  return new Date(d.getFullYear(), d.getMonth() + delta, 1);
}

function monthMatrix(view: Date): (Date | null)[][] {
  const first = startOfMonth(view);
  const startPad = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startPad; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(view.getFullYear(), view.getMonth(), d));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

function formatDisplay(ymd: string): string {
  const d = parseYmd(ymd);
  if (!d) return "";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}

type PanelCoords = {
  top: number;
  left: number;
  width: number;
  placement: "below" | "above";
};

type Props = {
  label: string;
  value: string;
  onChange: (ymd: string) => void;
  required?: boolean;
  disabled?: boolean;
  compact?: boolean;
  /** Figma inspector / deliverable date tile (sales order line card). */
  inspectorField?: boolean;
};

export const TimelineDatePicker: React.FC<Props> = ({
  label,
  value,
  onChange,
  required,
  disabled,
  compact,
  inspectorField = false,
}) => {
  const [open, setOpen] = useState(false);
  const instanceId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<PanelCoords | null>(null);
  const selected = parseYmd(value);
  const todayYmd = useMemo(() => toYmd(new Date()), []);
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(selected ?? new Date()));

  const togglePicker = useCallback(() => {
    if (disabled) return;
    setOpen((wasOpen) => {
      if (wasOpen) return false;
      broadcastTimelineDatePickerOpen(instanceId);
      return true;
    });
  }, [disabled, instanceId]);

  useEffect(() => {
    const onOtherOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ instanceId?: string }>).detail;
      if (detail?.instanceId && detail.instanceId !== instanceId) {
        setOpen(false);
      }
    };
    window.addEventListener(TIMELINE_DATE_PICKER_OPEN_EVENT, onOtherOpen);
    return () => window.removeEventListener(TIMELINE_DATE_PICKER_OPEN_EVENT, onOtherOpen);
  }, [instanceId]);

  const updateCoords = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(PANEL_MAX_WIDTH, Math.max(PANEL_MIN_WIDTH, rect.width), vw - 16);
    let left = rect.left;
    if (left + width > vw - 8) left = Math.max(8, vw - width - 8);
    if (left < 8) left = 8;
    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;
    const placement: "below" | "above" =
      spaceBelow < PANEL_EST_HEIGHT && spaceAbove > spaceBelow ? "above" : "below";
    const top = placement === "below" ? rect.bottom + 4 : rect.top - 4;
    setCoords({ top, left, width, placement });
  }, []);

  useEffect(() => {
    if (!open) return;
    setViewMonth(startOfMonth(selected ?? new Date()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updateCoords();
    const onReposition = () => updateCoords();
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrapRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const rows = useMemo(() => monthMatrix(viewMonth), [viewMonth]);
  const monthLabel = viewMonth.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  const fieldBtn = compact
    ? "w-full px-2.5 py-2 rounded-lg border border-[#e6e4e2] text-[13px] bg-white text-left flex items-center justify-between gap-2 min-w-0"
    : "w-full px-4 py-2.5 rounded-lg border-2 border-gray-200 text-sm bg-white text-left flex items-center justify-between gap-2 min-w-0";

  const calendarPanel =
    open && !disabled && coords ? (
      <div
        ref={panelRef}
        role="dialog"
        aria-label={`${label} calendar`}
        className="rounded-xl border border-[#e6e4e2] bg-white shadow-[0_12px_32px_rgba(0,0,0,0.14)] p-2.5 sm:p-3"
        style={{
          position: "fixed",
          zIndex: 10050,
          top: coords.top,
          left: coords.left,
          width: coords.width,
          transform: coords.placement === "above" ? "translateY(-100%)" : undefined,
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-1 mb-2">
          <button
            type="button"
            className="p-1 rounded-md hover:bg-gray-100 shrink-0"
            aria-label="Previous month"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setViewMonth((m) => addMonths(m, -1))}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[12px] sm:text-[13px] font-semibold text-[#1c1c1e] text-center truncate px-1">
            {monthLabel}
          </span>
          <button
            type="button"
            className="p-1 rounded-md hover:bg-gray-100 shrink-0"
            aria-label="Next month"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setViewMonth((m) => addMonths(m, 1))}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center text-[9px] sm:text-[10px] font-semibold text-gray-500 mb-1">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-0.5">{w}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {rows.flat().map((day, idx) => {
            if (!day) return <div key={`e-${idx}`} className="h-7 sm:h-8" />;
            const ymd = toYmd(day);
            const isSel = value === ymd;
            const isToday = ymd === todayYmd;
            return (
              <button
                key={ymd}
                type="button"
                className={`h-7 sm:h-8 rounded-md text-[11px] sm:text-[12px] ${
                  isSel
                    ? "bg-[#A00000] text-white font-bold"
                    : isToday
                      ? "border-2 border-[#A00000] text-[#1c1c1e] font-semibold hover:bg-red-50"
                      : "hover:bg-red-50 text-gray-800"
                }`}
                onClick={() => {
                  onChange(ymd);
                  setOpen(false);
                }}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
        {value ? (
          <button
            type="button"
            className="mt-2 w-full text-[11px] text-gray-500 hover:text-[#A00000]"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
          >
            Clear
          </button>
        ) : null}
      </div>
    ) : null;

  if (inspectorField) {
    return (
      <div className="q-timeline-date min-w-0" ref={wrapRef}>
        <button
          ref={anchorRef}
          type="button"
          disabled={disabled}
          className={`q-timeline-date__box ${value ? "q-timeline-date__box--filled" : "q-timeline-date__box--empty"} ${
            disabled ? "q-timeline-date__box--disabled" : ""
          } ${open && !disabled ? "q-timeline-date__box--open" : ""}`}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={togglePicker}
        >
          <span className="q-timeline-date__text">
            <span className="q-timeline-date__label">
              {label}
              {required ? <span className="text-red-500"> *</span> : null}
            </span>
            <span className={`q-timeline-date__value ${value ? "" : "q-timeline-date__value--placeholder"}`}>
              {value ? formatDisplay(value) : "dd/mm/yyyy"}
            </span>
          </span>
          <Calendar className="q-timeline-date__icon" aria-hidden />
        </button>
        {calendarPanel ? createPortal(calendarPanel, document.body) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 min-w-0" ref={wrapRef}>
      <span className="text-[11.5px] font-bold text-[#1c1c1e] leading-tight">
        {label}
        {required ? <span className="text-red-500"> *</span> : null}
      </span>
      <button
        ref={anchorRef}
        type="button"
        disabled={disabled}
        className={`${fieldBtn} ${disabled ? "opacity-60 cursor-not-allowed bg-gray-50" : "hover:border-[#A00000]/40 focus:outline-none focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/10"} ${open && !disabled ? "border-[#A00000] ring-2 ring-[#A00000]/10" : ""}`}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={togglePicker}
      >
        <span className={`truncate ${value ? "text-[#1c1c1e]" : "text-gray-400"}`}>
          {value ? formatDisplay(value) : "dd/mm/yyyy"}
        </span>
        <Calendar className="w-4 h-4 text-gray-500 shrink-0" />
      </button>
      {calendarPanel ? createPortal(calendarPanel, document.body) : null}
    </div>
  );
};
