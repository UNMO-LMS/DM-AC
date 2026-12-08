import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { AppAnchoredPanel } from "./AppAnchoredPanel";
import {
  getQuotationFieldFillClass,
  getQuotationStatusFieldBoxClass,
  getQuotationStatusOptionClass,
  getQuotationStatusValueClass,
} from "../../quotations/quotationFieldUtils";

export type AppAnchoredSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export type AppAnchoredSelectVariant = "default" | "status" | "action" | "searchable";

export type AppAnchoredSelectProps = {
  variant?: AppAnchoredSelectVariant;
  label?: React.ReactNode;
  value: string;
  options: AppAnchoredSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  loading?: boolean;
  emptyMessage?: string;
  fieldBoxClassName?: string;
  inputClassName?: string;
  labelClassName?: string;
  tierField?: boolean;
  statusPartial?: boolean;
  /** Status list styling (no checkmark on options). */
  statusField?: boolean;
  /** Searchable: controlled filter string */
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  /** Custom trigger (action menu variant). */
  renderTrigger?: (props: {
    open: boolean;
    toggle: () => void;
    triggerRef: React.RefObject<HTMLDivElement | null>;
  }) => React.ReactNode;
  /** Action variant: panel children instead of options list */
  menuContent?: React.ReactNode;
  align?: "left" | "right";
  minPanelWidth?: number;
  maxPanelWidth?: number;
  panelRole?: "listbox" | "menu";
  maxHeight?: number;
};

export const AppAnchoredSelect: React.FC<AppAnchoredSelectProps> = ({
  variant = "default",
  label,
  value,
  options,
  onChange,
  disabled = false,
  placeholder,
  loading = false,
  emptyMessage = "No results",
  fieldBoxClassName = "",
  inputClassName = "",
  labelClassName = "",
  tierField = false,
  statusPartial = false,
  statusField = false,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search…",
  renderTrigger,
  menuContent,
  align = "left",
  minPanelWidth = 0,
  maxPanelWidth,
  panelRole = "listbox",
  maxHeight = 280,
}) => {
  const isStatus = variant === "status" || statusField;
  const isAction = variant === "action";
  const isSearchable = variant === "searchable";

  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const triggerRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const typeAheadRef = useRef("");
  const typeAheadTimerRef = useRef<number | null>(null);

  const selectableOptions = useMemo(
    () => options.filter((o) => o.value !== "" && !o.disabled),
    [options]
  );

  const filteredOptions = useMemo(() => {
    if (!isSearchable || !searchValue?.trim()) return selectableOptions;
    const q = searchValue.toLowerCase().trim();
    return selectableOptions.filter((o) => o.label.toLowerCase().includes(q));
  }, [selectableOptions, isSearchable, searchValue]);

  const display =
    selectableOptions.find((o) => o.value === value)?.label ?? (value ? value : "");

  const fillClass = getQuotationFieldFillClass(value, { tier: tierField });
  const statusBoxClass = isStatus ? getQuotationStatusFieldBoxClass(value) : "";
  const statusBox = statusBoxClass || (statusPartial ? "q-field-box--status" : "");

  const close = useCallback(() => setOpen(false), []);

  const toggle = useCallback(() => {
    if (disabled) return;
    setOpen((v) => !v);
  }, [disabled]);

  const selectAt = useCallback(
    (idx: number) => {
      const opt = filteredOptions[idx];
      if (opt) {
        onChange(opt.value);
        close();
      }
    },
    [filteredOptions, onChange, close]
  );

  const activeOptionId =
    open && filteredOptions[highlight] ? `${listId}-opt-${highlight}` : undefined;

  useEffect(() => {
    if (!open) return;
    const idx = filteredOptions.findIndex((o) => o.value === value);
    setHighlight(idx >= 0 ? idx : 0);
    typeAheadRef.current = "";
  }, [open, filteredOptions, value]);

  useEffect(() => {
    if (!open || isAction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        setHighlight(0);
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        setHighlight(Math.max(0, filteredOptions.length - 1));
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlight((h) => Math.min(filteredOptions.length - 1, h + 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => Math.max(0, h - 1));
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        selectAt(highlight);
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !isSearchable) {
        const ch = e.key.toLowerCase();
        if (/^[a-z0-9]$/i.test(ch)) {
          e.preventDefault();
          typeAheadRef.current += ch;
          if (typeAheadTimerRef.current) window.clearTimeout(typeAheadTimerRef.current);
          typeAheadTimerRef.current = window.setTimeout(() => {
            typeAheadRef.current = "";
          }, 700);
          const q = typeAheadRef.current;
          const start = highlight + 1;
          const pick =
            filteredOptions.findIndex((o, i) => i >= start && o.label.toLowerCase().startsWith(q)) >=
            0
              ? filteredOptions.findIndex((o, i) => i >= start && o.label.toLowerCase().startsWith(q))
              : filteredOptions.findIndex((o) => o.label.toLowerCase().startsWith(q));
          if (pick >= 0) setHighlight(pick);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, highlight, filteredOptions, close, selectAt, isAction, isSearchable]);

  const panelClass = isStatus ? "q-anchored-menu--status" : "";

  const listBody = (
    <>
      {isSearchable && onSearchChange ? (
        <div className="q-anchored-menu__search px-2 pt-1 pb-2 border-b border-[var(--q-menu-border)]">
          <input
            type="search"
            value={searchValue ?? ""}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full px-2 py-1.5 text-[11px] rounded-md border border-[var(--q-menu-border)] outline-none focus:ring-1 focus:ring-[var(--q-menu-brand)]"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
      {loading ? (
        <div className="q-anchored-menu__state">Loading…</div>
      ) : filteredOptions.length === 0 ? (
        <div className="q-anchored-menu__state">{emptyMessage}</div>
      ) : (
        <div id={`${listId}-listbox`} className="q-anchored-menu__list" role="listbox">
          {filteredOptions.map((opt, idx) => {
            const selected = opt.value === value;
            const isHi = idx === highlight;
            const statusOpt = isStatus ? getQuotationStatusOptionClass(opt.value) : "";
            const showCheck = !isStatus && !isAction;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                id={`${listId}-opt-${idx}`}
                className={`q-anchored-menu__option ${statusOpt} ${
                  isStatus
                    ? selected
                      ? "q-anchored-menu__option--status-current"
                      : isHi
                        ? "q-anchored-menu__option--highlight"
                        : ""
                    : `${selected ? "q-anchored-menu__option--selected" : ""} ${
                        isHi && !selected ? "q-anchored-menu__option--highlight" : ""
                      }`
                }`}
                onMouseEnter={() => setHighlight(idx)}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(opt.value);
                  close();
                }}
              >
                <span className="q-anchored-menu__option-label">{opt.label}</span>
                {showCheck && selected ? (
                  <Check className="q-anchored-menu__option-check shrink-0" aria-hidden />
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </>
  );

  if (isAction && renderTrigger) {
    return (
      <div ref={triggerRef} className="relative inline-flex">
        {renderTrigger({ open, toggle, triggerRef })}
        <AppAnchoredPanel
          anchorRef={triggerRef}
          isOpen={open}
          onClose={close}
          className={panelClass}
          align={align}
          minPanelWidth={minPanelWidth}
          maxPanelWidth={maxPanelWidth}
          panelRole={panelRole}
          maxHeight={maxHeight}
        >
          {menuContent}
        </AppAnchoredPanel>
      </div>
    );
  }

  return (
    <div
      ref={triggerRef}
      role="combobox"
      aria-expanded={open}
      aria-haspopup="listbox"
      aria-disabled={disabled}
      aria-controls={open ? `${listId}-listbox` : undefined}
      aria-activedescendant={activeOptionId}
      tabIndex={disabled ? -1 : 0}
      onClick={() => {
        if (disabled) return;
        toggle();
      }}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (!open) setOpen(true);
          else selectAt(highlight);
        }
        if (e.key === "ArrowDown" && !open) {
          e.preventDefault();
          setOpen(true);
        }
      }}
      className={`q-field-box q-field-box--select relative ${fillClass} ${statusBox} ${
        open && !disabled ? "q-field-box--open" : ""
      } ${disabled ? "q-field-box--readonly" : ""} ${fieldBoxClassName}`}
      aria-readonly={disabled || undefined}
    >
      {label != null ? <span className={`q-field-label ${labelClassName}`}>{label}</span> : null}
      <span
        className={`block w-full q-field-input truncate pr-6 ${
          isStatus ? getQuotationStatusValueClass(value) : ""
        } ${inputClassName} ${
          !value && label == null && placeholder ? "text-[#94a3b8] font-normal" : ""
        }`}
      >
        {value ? display : label != null ? "\u00a0" : placeholder || "\u00a0"}
      </span>
      <ChevronDown
        className={`q-field-chevron pointer-events-none transition-transform duration-150 ${
          open ? "rotate-180" : ""
        } ${statusPartial ? "!text-[#f19b13]" : ""}`}
        strokeWidth={2}
        aria-hidden
      />

      <AppAnchoredPanel
        anchorRef={triggerRef}
        isOpen={open}
        onClose={close}
        className={panelClass}
        align={align}
        minPanelWidth={minPanelWidth}
        maxPanelWidth={maxPanelWidth}
        maxHeight={maxHeight}
      >
        {listBody}
      </AppAnchoredPanel>
    </div>
  );
};