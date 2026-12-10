import React, { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { catalogV2ToolbarButtonClass } from "./catalogV2ToolbarStyles";

export type CatalogV2ToolbarSelectOption = { label: string; value: string };

type Props = {
  id?: string;
  ariaLabel: string;
  /** Shown on the button before the value, e.g. "Pieces". */
  prefix?: string;
  value: string;
  options: CatalogV2ToolbarSelectOption[];
  onChange: (value: string) => void;
};

export const CatalogV2ToolbarSelect: React.FC<Props> = ({
  id,
  ariaLabel,
  prefix,
  value,
  options,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div className="relative shrink-0" ref={rootRef}>
      <button
        type="button"
        id={id}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={catalogV2ToolbarButtonClass}
      >
        <span className="truncate max-w-[140px] sm:max-w-none">
          {prefix ? `${prefix}: ` : ""}
          {selected?.label ?? "—"}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          className="absolute right-0 mt-2 min-w-[200px] bg-white border border-[#E8E8E8] rounded-xl shadow-lg z-50 overflow-hidden flex flex-col"
          role="listbox"
        >
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={opt.value === value}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors ${
                opt.value === value ? "text-[#A00000] font-semibold bg-red-50/40" : "text-gray-700"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
