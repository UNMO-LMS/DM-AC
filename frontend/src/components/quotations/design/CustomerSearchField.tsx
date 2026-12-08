import React, { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, LoaderCircle, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "../../../lib/api";
import { quotationService } from "../../../api/quotationService";
import type { QuotationCustomerLite } from "../../../types/quotation.types";
import { QuotationAnchoredMenu } from "../QuotationAnchoredMenu";

type Props = {
  customerName: string;
  selectedId?: number;
  disabled?: boolean;
  hasError?: boolean;
  onSelect: (customer: QuotationCustomerLite) => void;
};

async function loadCustomers(term: string): Promise<QuotationCustomerLite[]> {
  if (term) return quotationService.searchCustomers(term);
  const res = await api.get("/api/customers/search?q=&recent=1");
  return Array.isArray(res.data) ? res.data : [];
}

export const CustomerSearchField: React.FC<Props> = ({
  customerName,
  selectedId,
  disabled = false,
  hasError = false,
  onSelect,
}) => {
  const id = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null); // null = not typing
  const [options, setOptions] = useState<QuotationCustomerLite[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const term = (query ?? "").trim();

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setFailed(false);
    const timer = window.setTimeout(
      () => {
        loadCustomers(term)
          .then((list) => active && setOptions(list))
          .catch(() => {
            if (!active) return;
            setOptions([]);
            setFailed(true);
          })
          .finally(() => {
            if (!active) return;
            setHighlight(0);
            setLoading(false);
          });
      },
      term ? 250 : 0,
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, term]);

  const close = () => {
    setOpen(false);
    setQuery(null);
  };

  const pick = (customer: QuotationCustomerLite) => {
    onSelect(customer);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape" || e.key === "Tab") return close();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setHighlight((h) => Math.max(0, Math.min(options.length - 1, h + step)));
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (open && !loading && options[highlight]) pick(options[highlight]);
    }
  };

  return (
    <div>
      <div ref={anchorRef} className="relative">
        <Label
          htmlFor="q-details-customer"
          className={`pointer-events-none absolute z-10 -translate-y-1/2 px-1 transition-all duration-200 ${
            open || (query ?? customerName)
              ? "start-2 top-0 bg-white text-[10px] font-medium text-[#A00000]"
              : "start-8 top-1/2 text-xs font-normal text-slate-400"
          }`}
        >
          Customer
        </Label>
        <Input
          id="q-details-customer"
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={id}
          autoComplete="off"
          placeholder=""
          disabled={disabled}
          value={query ?? customerName}
          onFocus={(e) => {
            e.target.select();
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          className={`h-[44px] pe-9 ps-9 text-xs ${hasError ? "border-red-600 ring-[3px] ring-red-600/10" : ""}`}
        />
        <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-slate-400">
          {open && loading ? (
            <LoaderCircle className="animate-spin" size={16} role="status" aria-label="Loading..." />
          ) : (
            <Search size={16} aria-hidden="true" />
          )}
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </div>

      <QuotationAnchoredMenu anchorRef={anchorRef} isOpen={open && !disabled} onClose={close} maxHeight={260}>
        <div id={id} role="listbox" className="q-anchored-menu__list">
          {options.length === 0 ? (
            <div className="q-anchored-menu__state">
              {loading
                ? "Loading customers..."
                : failed
                  ? "Could not load customers"
                  : term
                    ? `No customers found matching "${term}"`
                    : "No customers yet"}
            </div>
          ) : (
            options.map((c, i) => (
              <button
                key={c.id}
                type="button"
                role="option"
                aria-selected={c.id === selectedId}
                className={`q-anchored-menu__option q-anchored-menu__option--multiline ${
                  c.id === selectedId ? "q-anchored-menu__option--selected" : ""
                } ${i === highlight ? "q-anchored-menu__option--highlight" : ""}`}
                onMouseEnter={() => setHighlight(i)}
                onClick={() => pick(c)}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-[#A00000]">
                  {(c.customerName || "?").charAt(0).toUpperCase()}
                </span>
                <span className="q-anchored-menu__option-stack min-w-0 flex-1">
                  <span className="q-anchored-menu__option-title">{c.customerName}</span>
                  <span className="q-anchored-menu__option-sub">{c.company || c.emailAddress}</span>
                </span>
                {c.id === selectedId ? <Check className="q-anchored-menu__option-check" aria-hidden /> : null}
              </button>
            ))
          )}
        </div>
      </QuotationAnchoredMenu>
    </div>
  );
};
