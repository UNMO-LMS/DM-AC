import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Search } from "lucide-react";
import { quotationService } from "../../api/quotationService";
import { salesOrderService } from "../../api/salesOrderService";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import type { QuotationCustomerLite } from "../../types/quotation.types";
import type { Vendor } from "../../types/vendor.types";
import { sortBySearchRelevance, type SearchFieldInput } from "../../utils/searchRelevance";

export type PartySearchVariant = "inline" | "field";

type PartySearchComboboxProps<T extends { id: number }> = {
  variant?: PartySearchVariant;
  className?: string;
  inlinePlaceholder?: string;
  fieldPlaceholder?: string;
  emptyMessage?: string;
  onSelect: (item: T) => void | Promise<void>;
  search: (query: string) => Promise<T[]>;
  relevance: (item: T, query: string) => SearchFieldInput[];
  getPrimaryLabel: (item: T) => string;
  getSecondaryLabel: (item: T) => string;
  getAvatarUrl?: (item: T) => string | null | undefined;
  getInitials: (item: T) => string;
};

const PANEL_WIDTH = 340;

function PartySearchCombobox<T extends { id: number }>({
  variant = "inline",
  className = "",
  inlinePlaceholder = "Select…",
  fieldPlaceholder = "Search by name…",
  emptyMessage = "No results found.",
  onSelect,
  search,
  relevance,
  getPrimaryLabel,
  getSecondaryLabel,
  getAvatarUrl,
  getInitials,
}: PartySearchComboboxProps<T>) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<T[]>([]);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: PANEL_WIDTH });

  const updatePosition = useCallback(() => {
    const rect = inputRef.current?.getBoundingClientRect();
    if (!rect) return;
    let left = rect.left + window.scrollX;
    const width = Math.min(PANEL_WIDTH, window.innerWidth - 24);
    if (left + width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - width - 12);
    }
    setCoords({
      top: rect.bottom + window.scrollY + 6,
      left,
      width,
    });
  }, []);

  const trimmedQuery = query.trim();
  const showPanel = open && trimmedQuery.length > 0;

  useEffect(() => {
    if (!showPanel) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const rows = await search(trimmedQuery);
        setResults(sortBySearchRelevance(rows, trimmedQuery, (item) => relevance(item, trimmedQuery)));
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [trimmedQuery, showPanel, search, relevance]);

  useLayoutEffect(() => {
    if (!showPanel) return;
    updatePosition();
  }, [showPanel, trimmedQuery, results.length, loading, updatePosition]);

  useEffect(() => {
    if (!showPanel) return;
    const onScrollOrResize = () => updatePosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [showPanel, updatePosition]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target)) return;
      if (portalRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const inputClassName =
    variant === "field"
      ? "w-full pl-9 pr-3 py-2 rounded-lg border border-[#e6e4e2] text-[13px] font-medium text-[#1c1c1e] bg-white focus:outline-none focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/10 cursor-text"
      : "block w-full text-[13px] font-semibold text-gray-800 placeholder:text-[#6b6b70] bg-transparent border-0 outline-none focus:ring-0 p-0 m-0 leading-snug cursor-text caret-[#A00000]";

  const listPanel =
    showPanel &&
    createPortal(
      <div
        ref={portalRef}
        role="listbox"
        style={{
          position: "absolute",
          top: coords.top,
          left: coords.left,
          width: coords.width,
          zIndex: 9999,
        }}
        className="rounded-xl border border-[#e6e4e2] bg-white shadow-lg overflow-hidden"
      >
        <div className="max-h-56 overflow-y-auto">
          {loading ? (
            <div className="flex items-center gap-2 px-3 py-3 text-[13px] text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" /> Searching…
            </div>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-[13px] text-gray-400 m-0">{emptyMessage}</p>
          ) : (
            results.map((item) => {
              const avatar = getAvatarUrl?.(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setOpen(false);
                    setQuery("");
                    inputRef.current?.blur();
                    void Promise.resolve(onSelect(item));
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-gray-50 border-b border-gray-50 last:border-0 flex items-center gap-2.5"
                >
                  <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-600 shrink-0 overflow-hidden border border-gray-200">
                    {avatar ? (
                      <img src={avatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                      getInitials(item)
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-gray-900 truncate m-0">{getPrimaryLabel(item)}</p>
                    <p className="text-[11px] text-gray-500 truncate m-0">{getSecondaryLabel(item)}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>,
      document.body
    );

  return (
    <>
      <div
        ref={wrapRef}
        className={`relative ${variant === "field" ? "w-full max-w-none" : "max-w-[min(100%,320px)]"} ${className}`}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {variant === "field" ? (
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        ) : null}
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            updatePosition();
          }}
          onFocus={() => setOpen(true)}
          placeholder={variant === "field" ? fieldPlaceholder : inlinePlaceholder}
          className={inputClassName}
          aria-autocomplete="list"
          aria-expanded={showPanel}
        />
      </div>
      {listPanel}
    </>
  );
}

const customerRelevance = (c: QuotationCustomerLite) => [
  { text: c.customerName, weight: 1.0 },
  { text: (c as { customerCode?: string }).customerCode, weight: 0.9 },
  { text: c.company, weight: 0.8 },
  { text: c.industry, weight: 0.75 },
  { text: c.emailAddress, weight: 0.5 },
];

type CustomerPickProps = {
  onSelect: (customer: QuotationCustomerLite) => void | Promise<void>;
  variant?: PartySearchVariant;
  className?: string;
  searchCustomers?: (query: string) => Promise<QuotationCustomerLite[]>;
};

export function CustomerSearchCombobox({
  onSelect,
  variant = "inline",
  className = "",
  searchCustomers = (q) => salesOrderService.searchCustomers(q),
}: CustomerPickProps) {
  return (
    <PartySearchCombobox
      variant={variant}
      className={className}
      inlinePlaceholder="Select customer"
      fieldPlaceholder="Search customer by name…"
      emptyMessage="No customers found."
      onSelect={onSelect}
      search={searchCustomers}
      relevance={(c) => customerRelevance(c)}
      getPrimaryLabel={(c) => c.customerName}
      getSecondaryLabel={(c) => c.company || c.emailAddress || c.phoneNo || "—"}
      getAvatarUrl={(c) => c.profilePicture ?? null}
      getInitials={(c) => c.customerName?.substring(0, 2).toUpperCase() || "C"}
    />
  );
}

/** @deprecated Import CustomerSearchCombobox from PartySearchCombobox */
export const SalesOrderCustomerPickCombobox = CustomerSearchCombobox;

export function QuotationCustomerSearchCombobox(props: Omit<CustomerPickProps, "searchCustomers">) {
  return (
    <CustomerSearchCombobox {...props} searchCustomers={(q) => quotationService.searchCustomers(q)} />
  );
}

type VendorPickProps = {
  onSelect: (vendor: Vendor) => void | Promise<void>;
  variant?: PartySearchVariant;
  className?: string;
};

export function VendorSearchCombobox({ onSelect, variant = "inline", className = "" }: VendorPickProps) {
  return (
    <PartySearchCombobox
      variant={variant}
      className={className}
      inlinePlaceholder="Select vendor"
      fieldPlaceholder="Search vendor by name…"
      emptyMessage="No vendors found."
      onSelect={onSelect}
      search={(q) => purchaseOrderService.searchVendors(q)}
      relevance={(v) => [
        { text: v.vendorName, weight: 1.0 },
        { text: v.vendorCode, weight: 0.9 },
        { text: v.speciality, weight: 0.7 },
        { text: v.emailAddress, weight: 0.5 },
      ]}
      getPrimaryLabel={(v) => v.vendorName}
      getSecondaryLabel={(v) => v.speciality || v.emailAddress || v.phoneNo || "—"}
      getAvatarUrl={(v) => v.profilePicture ?? null}
      getInitials={(v) => v.vendorName?.substring(0, 2).toUpperCase() || "V"}
    />
  );
}
