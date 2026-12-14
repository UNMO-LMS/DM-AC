import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { AnimatedChevron } from "./AnimatedChevron";
import { AnimatedSelectOpenContext } from "./selectOpenContext";
import "./animated-select.css";
import "../../ui/v-skeleton-12-utils/skeleton.css"; /* change13: select shimmer */

export type AnimatedSelectOption = {
  value: string;
  label: string;
  /** Custom row / value content (dot, tag, two-line customer ...). */
  render?: React.ReactNode;
  /** Status colour (any CSS colour). Paints the whole row and the value bar. */
  tone?: string;
  toneAlways?: boolean;
};

type Props = {
  value?: string;
  /** Shown when `value` is not inside `options` (e.g. customer picked earlier). */
  valueLabel?: string;
  options: AnimatedSelectOption[];
  onChange: (value: string, option: AnimatedSelectOption) => void;
  disabled?: boolean;
  placeholder?: string;
  error?: boolean;
  ariaLabel?: string;
  prefix?: React.ReactNode;
  searchable?: boolean;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  /** true: options filtered here by label. false: caller filters (remote search). */
  filterLocal?: boolean;
  emptyText?: React.ReactNode;
  itemHeight?: number;
  itemGap?: number;
  minPanelWidth?: number;
  onOpenChange?: (open: boolean) => void;
  /** Agar diya ho aur value selected ho, to chevron ki jagah X dikhta hai; click = unselect. */
  onClear?: () => void;
  /** change13: jab true ho aur dropdown open ho to options ki jagah shimmer rows. */
  loading?: boolean;
  /** change13: open hone par itne ms shimmer dikhao (0 = band). */
  shimmerOnOpenMs?: number;
};

type Geo = {
  left: number;
  width: number;
  top: number;
  bottom: number;
  vh: number;
  vw: number;
  below: number;
  above: number;
};

const cx = (...a: Array<string | false | null | undefined>) => a.filter(Boolean).join(" ");

const toneStyle = (tone?: string, index?: number): React.CSSProperties =>
  ({
    ...(tone ? { ["--q-tone" as string]: tone } : null),
    ...(index !== undefined ? { ["--q-i" as string]: String(index) } : null),
  }) as React.CSSProperties;

/**
 * great-ui "animated select" behaviour (same springs / stagger / arrow-to-cross),
 * rendered in a portal so cards never clip it, and it flips / scrolls to stay on screen.
 */
export function AnimatedSelect({
  value,
  valueLabel,
  options,
  onChange,
  disabled = false,
  placeholder = "Select",
  error = false,
  ariaLabel,
  prefix,
  searchable = false,
  searchValue,
  onSearchChange,
  filterLocal = true,
  emptyText = "No options",
  itemHeight = 32,
  itemGap = 3,
  minPanelWidth = 0,
  onOpenChange,
  onClear,
  loading = false,
  shimmerOnOpenMs = 0,
}: Props) {
  const [open, setOpenState] = useState(false);
  const [innerQuery, setInnerQuery] = useState("");
  const [geo, setGeo] = useState<Geo | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const query = onSearchChange ? (searchValue ?? "") : innerQuery;
  const setQuery = (v: string) => {
    setInnerQuery(v);
    onSearchChange?.(v);
  };

  const [warming, setWarming] = useState(false);
  const warmTimer = useRef<number | undefined>(undefined);
  const startShimmer = () => {
    if (!shimmerOnOpenMs) return;
    window.clearTimeout(warmTimer.current);
    setWarming(true);
    warmTimer.current = window.setTimeout(() => setWarming(false), shimmerOnOpenMs);
  };
  useEffect(() => () => window.clearTimeout(warmTimer.current), []);

  const setOpen = (next: boolean) => {
    if (disabled && next) return;
    if (next) setQuery("");
    if (next) startShimmer();
    setOpenState(next);
    onOpenChange?.(next);
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !filterLocal || !q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query, searchable, filterLocal]);

  const place = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    setGeo({
      left: r.left,
      width: r.width,
      top: r.top,
      bottom: r.bottom,
      vh,
      vw,
      below: vh - r.bottom - 12,
      above: r.top - 12,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpenState(false);
      onOpenChange?.(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenState(false);
        onOpenChange?.(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && searchable) inputRef.current?.focus();
  }, [open, searchable]);

  const showShimmer = open && (loading || warming);
  const shimmerRows = Math.min(Math.max(visible.length, 3), 5);
  const n = showShimmer ? shimmerRows : visible.length;
  const total = n ? (itemHeight + itemGap) * n + itemGap : 36;
  const vh = geo?.vh ?? 800;
  const vw = geo?.vw ?? 1200;
  const below = geo?.below ?? 300;
  const above = geo?.above ?? 0;
  const dir: "down" | "up" = below < Math.min(total, 200) && above > below ? "up" : "down";
  const avail = dir === "down" ? below : above;
  const maxH = Math.max(120, Math.min(avail, 340));
  const panelH = Math.min(total, maxH);
  const scrollable = total > maxH;
  const panelW = geo ? Math.min(Math.max(geo.width, minPanelWidth), vw - 24) : 0;
  const left = geo ? Math.min(Math.max(geo.left, 12), vw - panelW - 12) : 0;

  const selectedOpt = options.find((o) => o.value === value);
  const selectedText = selectedOpt?.label ?? valueLabel ?? "";
  const display: React.ReactNode = selectedOpt?.render ?? selectedOpt?.label ?? valueLabel ?? null;

  const pick = (opt: AnimatedSelectOption) => {
    onChange(opt.value, opt);
    setOpen(false);
  };

  const panelPos: React.CSSProperties =
    dir === "down"
      ? { top: geo ? geo.bottom - 1 : 0 }
      : { bottom: geo ? vh - geo.top - 1 : 0 };

  const panel = (
    <motion.div
      ref={panelRef}
      className={cx("q-as-panel", dir === "up" && "q-as-panel--up")}
      role="listbox"
      style={{ position: "fixed", left, width: panelW, zIndex: 1100, pointerEvents: open ? "auto" : "none", ...panelPos }}
      initial={false}
      animate={{ height: open ? panelH : 0, opacity: open ? 1 : 0 }}
      transition={{ type: "spring", stiffness: 220, damping: 28 }}
    >
      <div className="q-as-scroll" style={{ maxHeight: panelH, overflowY: scrollable ? "auto" : "visible" }}>
        <div style={{ position: "relative", height: total }}>
          {showShimmer ? (
            Array.from({ length: n }, (_, i) => (
              <div
                key={"q-sh-" + i}
                className="q-shimmer"
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: 4,
                  right: 4,
                  top: itemGap + i * (itemHeight + itemGap),
                  height: itemHeight,
                  borderRadius: 6,
                }}
              />
            ))
          ) : n === 0 ? (
            <div className="q-as-empty">{emptyText}</div>
          ) : (
            visible.map((opt, i) => {
              const rest = itemGap + i * (itemHeight + itemGap);
              const start = dir === "down" ? 0 : total - itemHeight - itemGap;
              const isSel = opt.value === value;
              return (
                <motion.button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSel}
                  tabIndex={open ? 0 : -1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(opt)}
                  initial={false}
                  animate={{ y: open ? rest : start, scale: open ? 1 : 0.8, opacity: open ? 1 : 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 220,
                    damping: 26,
                    delay: open ? Math.min(i, 10) * 0.045 : Math.min(n - 1 - i, 10) * 0.02,
                  }}
                  style={{ height: itemHeight, pointerEvents: open ? "auto" : "none", ...toneStyle(opt.tone, i) }}
                  className={cx("q-as-item", isSel && "q-as-item--selected", (isSel || opt.toneAlways) && opt.tone && "q-as-item--tone")}
                >
                  {opt.render ?? opt.label}
                </motion.button>
              );
            })
          )}
        </div>
      </div>
    </motion.div>
  );

  return (
    <AnimatedSelectOpenContext.Provider value={open}>
      <div
        ref={triggerRef}
        className={cx(
          "q-as-trigger",
          open && "is-open",
          open && dir === "up" && "is-up",
          disabled && "is-disabled",
          error && "is-error",
          selectedOpt?.tone && "q-as-trigger--tone",
        )}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-disabled={disabled}
        style={toneStyle(selectedOpt?.tone)}
        tabIndex={disabled ? -1 : 0}
        onClick={(e) => {
          if (disabled) return;
          if (open && (e.target as HTMLElement).tagName === "INPUT") return;
          setOpen(!open);
        }}
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).tagName === "INPUT") return;
          if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {prefix ? <span className="q-as-prefix">{prefix}</span> : null}
        {open && searchable ? (
          <input
            ref={inputRef}
            className="q-as-search"
            value={query}
            placeholder={selectedText || placeholder}
            autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
          />
        ) : display ? (
          <span className="q-as-value">{display}</span>
        ) : (
          <span className="q-as-value q-as-placeholder">{placeholder}</span>
        )}
        <span className="q-as-suffix">
          {onClear && value && !disabled ? (
            <button
              type="button"
              className="q-as-clear"
              aria-label="Clear selection"
              title="Clear"
              onMouseDown={(e) => e.preventDefault()}
              onKeyDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onClear();
                setOpenState(false);
                onOpenChange?.(false);
              }}
            >
              <svg
                viewBox="0 0 24 24"
                width={16}
                height={16}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M 6 6 L 18 18" />
                <path d="M 6 18 L 18 6" />
              </svg>
            </button>
          ) : (
            <AnimatedChevron isOpen={open} />
          )}
        </span>
      </div>
      {createPortal(panel, document.body)}
    </AnimatedSelectOpenContext.Provider>
  );
}
