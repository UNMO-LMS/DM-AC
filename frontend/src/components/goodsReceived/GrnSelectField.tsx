import { useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { AppAnchoredPanel } from "../ui/anchored-select";

export const GRN_FIELD_CLASS =
  "w-full flex items-center justify-between gap-2 rounded-lg border-2 border-gray-300 bg-white px-4 py-2.5 text-left text-sm text-gray-900 transition-shadow focus:outline-none focus:border-[#A00000] focus:ring-4 focus:ring-[#A00000]/20 disabled:bg-gray-50 disabled:cursor-not-allowed";

interface Props {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  compact?: boolean;
  ariaLabel?: string;
}

export function GrnSelectField({ value, options, onChange, disabled, placeholder = "Select...", compact, ariaLabel }: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={compact ? `${GRN_FIELD_CLASS} !h-9 !px-3 !py-1` : GRN_FIELD_CLASS}
      >
        <span className={`truncate ${selected ? "" : "text-gray-400"}`}>{selected?.label ?? (value || placeholder)}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <AppAnchoredPanel anchorRef={ref} isOpen={open && !disabled} onClose={() => setOpen(false)}>
        <div className="q-anchored-menu__list">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className={`q-anchored-menu__option ${o.value === value ? "q-anchored-menu__option--selected" : ""}`}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
            >
              <span className="q-anchored-menu__option-label">{o.label}</span>
              {o.value === value ? <Check className="q-anchored-menu__option-check shrink-0" /> : null}
            </button>
          ))}
        </div>
      </AppAnchoredPanel>
    </>
  );
}