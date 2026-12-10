import React, { useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2, Check, Search, X } from "lucide-react";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
} from "./quotationFieldUtils";
import { QuotationAnchoredMenu } from "./QuotationAnchoredMenu";
import {
  getVendorDisplayName,
  type VendorOption,
} from "../shared/SearchableVendorSelect";

type Props = {
  vendors: VendorOption[];
  value: number | null;
  onChange: (vendorId: number | null, vendor?: VendorOption | null) => void;
  required?: boolean;
  disabled?: boolean;
};

/** Vendor pick — type/search in the field (same pattern as Customer / Item Name). */
export const QuotationVendorFieldSelect: React.FC<Props> = ({
  vendors,
  value,
  onChange,
  required,
  disabled,
}) => {
  const fieldRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () => vendors.find((v) => Number(v.id) === Number(value)) ?? null,
    [vendors, value]
  );

  const displayLabel = selected ? getVendorDisplayName(selected) : "";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((v) => {
      const name = getVendorDisplayName(v).toLowerCase();
      const company = (v.companyName || v.company || "").toLowerCase();
      const email = (v.emailAddress || v.email || "").toLowerCase();
      return name.includes(q) || company.includes(q) || email.includes(q);
    });
  }, [vendors, query]);

  const closeMenu = () => {
    setOpen(false);
    setTyping(false);
    if (selected) setQuery(displayLabel);
    else setQuery("");
  };

  const handleSelect = (v: VendorOption) => {
    onChange(Number(v.id) || null, v);
    setQuery(getVendorDisplayName(v));
    setTyping(false);
    setOpen(false);
  };

  const fillValue = value != null ? String(value) : typing ? query : "";

  return (
    <div>
      <div
        ref={fieldRef}
        className={`q-field-box relative ${getQuotationFieldFillClass(fillValue)} ${
          open && !disabled ? "q-field-box--open" : ""
        } ${disabled ? "q-field-box--readonly" : ""}`}
        onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
      >
        <label className="q-field-label" htmlFor="q-vendor-field">
          Vendor {required ? <span className="text-red-500">*</span> : null}
        </label>
        <input
          id="q-vendor-field"
          type="text"
          disabled={disabled}
          value={open && typing ? query : displayLabel}
          placeholder={displayLabel ? undefined : "Search vendor"}
          onChange={(e) => {
            setTyping(true);
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onFocus={() => {
            if (disabled) return;
            setOpen(true);
            if (selected && !typing) {
              setQuery(displayLabel);
              setTyping(true);
            }
          }}
          onBlur={() => {
            window.setTimeout(() => closeMenu(), 150);
          }}
          className="w-full q-field-input bg-transparent outline-none pl-5 pr-12"
        />
        <Search className="q-vendor-search" strokeWidth={2} aria-hidden />
        {!disabled && (displayLabel || (typing && query)) ? (
          <button
            type="button"
            aria-label="Clear vendor"
            className="q-vendor-clear"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onChange(null, null);
              setQuery("");
              setTyping(true);
              setOpen(true);
            }}
          >
            <X size={12} strokeWidth={2} />
          </button>
        ) : null}
        <ChevronDown
          className={`q-field-chevron pointer-events-none transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          strokeWidth={2}
          aria-hidden
        />

        <QuotationAnchoredMenu
          anchorRef={fieldRef}
          isOpen={open && !disabled}
          onClose={closeMenu}
          maxHeight={240}
          minPanelWidth={280}
        >
          {vendors.length === 0 ? (
            <div className="q-anchored-menu__state flex items-center justify-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B0000]" />
              <span>Loading vendors…</span>
            </div>
          ) : filtered.length > 0 ? (
            <div className="q-anchored-menu__list" role="listbox">
              {filtered.map((v) => {
                const isSelected = Number(v.id) === Number(value);
                return (
                  <button
                    key={String(v.id)}
                    type="button"
                    role="option"
                    className={`q-anchored-menu__option q-anchored-menu__option--multiline ${
                      isSelected ? "q-anchored-menu__option--selected" : ""
                    }`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelect(v)}
                  >
                    <span className="q-anchored-menu__option-stack">
                      <span className="q-anchored-menu__option-title">
                        {getVendorDisplayName(v)}
                      </span>
                      {(v.emailAddress || v.email) && (
                        <span className="q-anchored-menu__option-sub">
                          {v.emailAddress || v.email}
                        </span>
                      )}
                    </span>
                    {isSelected ? (
                      <Check className="q-anchored-menu__option-check" aria-hidden />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="q-anchored-menu__state">No vendors found</div>
          )}
        </QuotationAnchoredMenu>
      </div>
    </div>
  );
};