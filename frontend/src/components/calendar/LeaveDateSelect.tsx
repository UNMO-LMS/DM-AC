import React, { useEffect, useRef } from "react";
import { Calendar as CalendarIcon } from "lucide-react";
import { clampLeaveDateKey } from "../../lib/calendarUtils";

type Props = {
  label: string;
  value: string;
  min: string;
  max: string;
  onChange: (value: string) => void;
};

export const LeaveDateSelect: React.FC<Props> = ({ label, value, min, max, onChange }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const maxYear = max.slice(0, 4);
  const safeValue = value && value >= min && value <= max ? value : min;

  useEffect(() => {
    const clamped = clampLeaveDateKey(value, min, max);
    if (clamped !== value) onChange(clamped);
  }, [value, min, max, onChange]);

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
        return;
      } catch {
        /* showPicker can throw if not user-gesture in some browsers */
      }
    }
    el.focus();
    el.click();
  };

  return (
    <div className="min-w-[240px] flex-1">
      <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">{label}</label>
      <div className="flex gap-2 rounded-xl border border-[#E8E8EA] p-3 items-center bg-gray-50/50">
        <button
          type="button"
          onClick={openPicker}
          className="shrink-0 rounded-lg p-1.5 hover:bg-white border border-transparent hover:border-[#E8E8EA] text-gray-500 hover:text-[#A00000] transition-colors"
          aria-label={`Open calendar for ${label}`}
          title={`Pick a date (through ${maxYear})`}
        >
          <CalendarIcon className="w-4 h-4" />
        </button>
        <input
          ref={inputRef}
          type="date"
          value={safeValue}
          min={min}
          max={max}
          onChange={(e) => {
            const next = e.target.value;
            if (next) onChange(clampLeaveDateKey(next, min, max));
          }}
          className="flex-1 min-w-0 bg-transparent text-xs font-semibold outline-none cursor-pointer [color-scheme:light]"
          aria-label={label}
        />
      </div>
      <p className="text-[10px] text-gray-400 mt-1">Calendar available through 31 Dec {maxYear}</p>
    </div>
  );
};
