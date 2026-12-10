import React, { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  X,
  ShoppingCart,
  FileText,
  Package,
  Boxes,
  Warehouse,
  Users,
  Truck,
  Briefcase,
  Loader2,
  CornerDownLeft,
} from "lucide-react";
import {
  dashboardService,
  type DashboardSearchGroup,
  type DashboardSearchResult,
} from "../../api/dashboardService";
import { sortBySearchRelevance } from "../../utils/searchRelevance";

const TYPE_META: Record<
  string,
  { icon: React.ElementType; color: string; bg: string }
> = {
  sales_order: { icon: ShoppingCart, color: "#059669", bg: "#ECFDF5" },
  quotation: { icon: FileText, color: "#DB2777", bg: "#FCE7F3" },
  purchase_order: { icon: Package, color: "#DC2626", bg: "#FEF2F2" },
  item: { icon: Boxes, color: "#7C3AED", bg: "#F3E8FF" },
  inventory: { icon: Warehouse, color: "#2563EB", bg: "#EFF6FF" },
  customer: { icon: Users, color: "#A00000", bg: "#FDF4F6" },
  vendor: { icon: Truck, color: "#D97706", bg: "#FFFBEB" },
  job: { icon: Briefcase, color: "#0F766E", bg: "#F0FDFA" },
};

type FlatResult = DashboardSearchResult & { type: string; label: string };

function flatten(groups: DashboardSearchGroup[]): FlatResult[] {
  return groups.flatMap((g) =>
    g.results.map((r) => ({ ...r, type: g.type, label: g.label }))
  );
}

export const DashboardGlobalSearch: React.FC<{ variant?: "page" | "header" }> = ({
  variant = "page",
}) => {
  const navigate = useNavigate();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<DashboardSearchGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const debounceRef = useRef<number | null>(null);
  const reqRef = useRef(0);

  const flat = flatten(groups);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onHotkey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        if (query.trim()) setOpen(true);
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onHotkey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onHotkey);
    };
  }, [query]);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);

    const q = query.trim();
    if (q.length < 1) {
      setGroups([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setOpen(true);
    const reqId = ++reqRef.current;

    debounceRef.current = window.setTimeout(() => {
      dashboardService
        .search(q)
        .then((res) => {
          if (reqId !== reqRef.current) return;
          const rawGroups = res.groups || [];
          const sortedGroups = rawGroups.map((g) => ({
            ...g,
            results: sortBySearchRelevance(g.results || [], q, (r) => [
              { text: r.title, weight: 1.0 },
              { text: r.subtitle, weight: 0.7 },
            ]),
          }));
          setGroups(sortedGroups);
          setActiveIndex(0);
        })
        .catch(() => {
          if (reqId !== reqRef.current) return;
          setGroups([]);
        })
        .finally(() => {
          if (reqId === reqRef.current) setLoading(false);
        });
    }, 220);

    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query]);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    setGroups([]);
    navigate(href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter") && query.trim()) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (flat.length ? (i + 1) % flat.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hit = flat[activeIndex];
      if (hit) go(hit.href);
    } else if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  let flatCursor = -1;
  const isHeader = variant === "header";

  return (
    <div ref={rootRef} className={`relative w-full ${isHeader ? "max-w-[600px]" : "max-w-xl"}`}>
      <div
        className={[
          "group flex items-center gap-3 bg-white transition-all",
          isHeader
            ? `rounded-full border-none shadow-[0_2px_8px_rgba(0,0,0,0.08)] pl-5 pr-4 py-2.5 ${
                open ? "ring-2 ring-gray-200" : ""
              }`
            : [
                "rounded-2xl border backdrop-blur-sm px-4 py-3 shadow-sm",
                open
                  ? "border-[#A00000]/40 shadow-[0_12px_40px_-12px_rgba(160,0,0,0.25)] ring-2 ring-[#A00000]/10"
                  : "border-gray-200 hover:border-gray-300 hover:shadow-md",
              ].join(" "),
        ].join(" ")}
      >
        {!isHeader && (
          <span className="h-9 w-9 rounded-xl bg-[#FDF4F6] flex items-center justify-center shrink-0">
            {loading ? (
              <Loader2 className="w-4 h-4 text-[#A00000] animate-spin" />
            ) : (
              <Search className="w-4 h-4 text-[#A00000]" />
            )}
          </span>
        )}
        <div className="flex-1 min-w-0">
          <label htmlFor={`dashboard-global-search-${variant}`} className="sr-only">
            Search portfolio
          </label>
          <input
            id={`dashboard-global-search-${variant}`}
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => {
              if (query.trim()) setOpen(true);
            }}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            placeholder={
              isHeader
                ? "Search SO, quotations, items, inventory…"
                : "Search SO, quotations, items, inventory, POs…"
            }
            className={`w-full bg-transparent text-gray-900 placeholder:text-gray-400 outline-none font-medium ${
              isHeader ? "text-[14px]" : "text-sm"
            }`}
            autoComplete="off"
          />
          {!isHeader && (
            <p className="text-[11px] text-gray-400 mt-0.5 truncate">
              Customers · Vendors · Jobs · everything in one place
            </p>
          )}
        </div>
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setGroups([]);
              setOpen(false);
              inputRef.current?.focus();
            }}
            className="h-8 w-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        ) : isHeader ? (
          loading ? (
            <Loader2 className="h-[18px] w-[18px] text-gray-400 animate-spin shrink-0" />
          ) : (
            <Search className="h-[18px] w-[18px] text-gray-400 shrink-0" strokeWidth={2.5} />
          )
        ) : (
          <kbd className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 bg-gray-50 text-[10px] font-semibold text-gray-400">
            ⌘K
          </kbd>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <div
          id={listId}
          role="listbox"
          className="absolute z-50 left-0 right-0 mt-2 rounded-2xl border border-gray-200 bg-white shadow-[0_24px_60px_-20px_rgba(15,23,42,0.35)] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="max-h-[min(420px,60vh)] overflow-y-auto custom-scrollbar">
            {loading && flat.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <Loader2 className="w-5 h-5 text-[#A00000] animate-spin mx-auto mb-2" />
                <p className="text-sm text-gray-500">Searching your portfolio…</p>
              </div>
            ) : flat.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-semibold text-gray-800">No matches for “{query.trim()}”</p>
                <p className="text-xs text-gray-400 mt-1">Try a SO number, item name, customer, or PO</p>
              </div>
            ) : (
              groups.map((group) => {
                const meta = TYPE_META[group.type] || TYPE_META.item;
                const Icon = meta.icon;
                return (
                  <div key={group.type} className="border-b border-gray-100 last:border-0">
                    <div className="sticky top-0 z-10 px-4 py-2 bg-gray-50/95 backdrop-blur-sm flex items-center gap-2">
                      <span
                        className="h-6 w-6 rounded-lg flex items-center justify-center"
                        style={{ background: meta.bg }}
                      >
                        <Icon className="w-3.5 h-3.5" style={{ color: meta.color }} />
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
                        {group.label}
                      </span>
                      <span className="ml-auto text-[10px] font-semibold text-gray-400">
                        {group.results.length}
                      </span>
                    </div>
                    <ul className="py-1">
                      {group.results.map((r) => {
                        flatCursor += 1;
                        const idx = flatCursor;
                        const active = idx === activeIndex;
                        return (
                          <li key={`${group.type}-${r.id}`}>
                            <button
                              type="button"
                              role="option"
                              aria-selected={active}
                              onMouseEnter={() => setActiveIndex(idx)}
                              onClick={() => go(r.href)}
                              className={[
                                "w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors",
                                active ? "bg-[#FDF4F6]" : "hover:bg-gray-50",
                              ].join(" ")}
                            >
                              <span
                                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                                style={{ background: meta.bg }}
                              >
                                <Icon className="w-4 h-4" style={{ color: meta.color }} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-gray-900 truncate">{r.title}</p>
                                <p className="text-xs text-gray-500 truncate">{r.subtitle}</p>
                              </div>
                              <div className="shrink-0 flex items-center gap-2">
                                {r.status ? (
                                  <span className="hidden sm:inline text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 capitalize">
                                    {r.status}
                                  </span>
                                ) : null}
                                {active ? (
                                  <CornerDownLeft className="w-3.5 h-3.5 text-[#A00000]" />
                                ) : null}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })
            )}
          </div>
          {flat.length > 0 && (
            <div className="px-4 py-2 border-t border-gray-100 bg-gray-50 flex items-center justify-between text-[10px] text-gray-400 font-medium">
              <span>↑↓ navigate · Enter open · Esc close</span>
              <span>{flat.length} result{flat.length === 1 ? "" : "s"}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
