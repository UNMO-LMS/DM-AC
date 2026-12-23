import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { CardItem, View } from "./types";
import { motion } from "motion/react";
import { Menu, X } from "lucide-react";
import ampracoreLogo from "../../../assets/ampra-white.png";
import { APP_SUBTITLE, STATUS_LABEL } from "./data";

const VIEWS: { key: View; label: string; href: string }[] = [
  { key: "machines", label: "Machines", href: "#/machines" },
  { key: "processes", label: "Processes", href: "#/processes" },
];

const MAX_RESULTS = 3;

function rank(item: CardItem, q: string): number {
  const name = item.name.toLowerCase();
  if (name.startsWith(q)) return 0;
  if (name.split(/\s+/).some((w) => w.startsWith(q))) return 1;
  if (name.includes(q)) return 2;
  if (item.subtitle.toLowerCase().includes(q)) return 3;
  return -1;
}

interface SearchProps {
  items: CardItem[];
  placeholder: string;
  onSelect: (id: string) => void;
  onClear?: () => void;
}

function ItemSearch({ items, placeholder, onSelect, onClear }: SearchProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  // Ctrl+K (Mac par Cmd+K) se search focus ho
  useEffect(() => {
    const onShortcut = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  const clear = () => {
    setQuery("");
    setOpen(false);
    setActive(0);
    onClear?.();
  };

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) return [];
    return items
      .map((item) => ({ item, r: rank(item, q) }))
      .filter((x) => x.r >= 0)
      .sort((a, b) => a.r - b.r)
      .slice(0, MAX_RESULTS)
      .map((x) => x.item);
  }, [items, q]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const choose = (item: CardItem) => {
    onSelect(item.id);
    setQuery("");
    setOpen(false);
    setActive(0);
  };

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      clear();
      return;
    }
    if (!results.length) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a - 1 + results.length) % results.length);
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      choose(results[active]);
    }
  };

  const showList = open && q.length > 0;

  return (
    <div className="search" ref={wrapRef}>
      <svg
        className="search__icon"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>

      <input
        ref={inputRef}
        className="search__input"
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={placeholder}
        placeholder={placeholder}
        value={query}
        autoComplete="off"
        onChange={(e) => {
          const value = e.target.value;
          setQuery(value);
          setActive(0);
          setOpen(true);
          if (!value.trim()) onClear?.();
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKey}
      />

      {query ? (
        <button
          type="button"
          className="search__clear"
          aria-label="Clear search"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            clear();
            inputRef.current?.focus();
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      ) : (
        <kbd className="search__kbd" aria-hidden="true">Ctrl K</kbd>
      )}

      {showList && (
        <ul className="search__list" id={listId} role="listbox">
          {results.length === 0 ? (
            <li className="search__empty">No results found</li>
          ) : (
            results.map((item, i) => (
              <li
                key={item.id}
                role="option"
                aria-selected={i === active}
                className={`search__opt${i === active ? " is-active" : ""}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(item)}
              >
                <span className={`legend__dot legend__dot--${item.status}`} aria-hidden="true" />
                <span className="search__text">
                  <span className="search__name">
                    {item.name.toLowerCase().includes(q) ? (
                      <>
                        {item.name.slice(0, item.name.toLowerCase().indexOf(q))}
                        <mark className="search__mark">
                          {item.name.slice(item.name.toLowerCase().indexOf(q), item.name.toLowerCase().indexOf(q) + q.length)}
                        </mark>
                        {item.name.slice(item.name.toLowerCase().indexOf(q) + q.length)}
                      </>
                    ) : (
                      item.name
                    )}
                  </span>
                  <span className="search__sub">{item.subtitle}</span>
                </span>
                <span className="search__status">{STATUS_LABEL[item.status]}</span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

interface Props {
  view: View;
  items: CardItem[];
  onSelect: (id: string) => void;
  onClearSearch?: () => void;
}

export function Header({ view, items, onSelect, onClearSearch }: Props) {
  const placeholder = view === "machines" ? "Search machines..." : "Search processes...";
  const [compact, setCompact] = useState(false);
  const [hovered, setHovered] = useState<View | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  // Desktop par .floor scroll hota hai, mobile par window.
  useEffect(() => {
    const onScroll = () => {
      const top = Math.max(navRef.current?.parentElement?.scrollTop ?? 0, window.scrollY);
      setCompact((was) => (was ? top > 16 : top > 56));
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    onScroll();
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  useEffect(() => setMenuOpen(false), [view]);

  const pill = hovered ?? view;

  return (
    <header ref={navRef} className={`mpnav${compact ? " mpnav--compact" : ""}`}>
      <div className="mpnav__brand">
        <img className="mpnav__logo" src={ampracoreLogo} alt="Ampracore" draggable={false} />
        <p className="mpnav__sub">{APP_SUBTITLE}</p>
      </div>

      <nav
        className={`mpnav__links${menuOpen ? " is-open" : ""}`}
        aria-label="Switch view"
        onMouseLeave={() => setHovered(null)}
      >
        {VIEWS.map((v) => (
          <a
            key={v.key}
            href={v.href}
            className={`mpnav__link${view === v.key ? " is-active" : ""}`}
            aria-current={view === v.key ? "page" : undefined}
            onMouseEnter={() => setHovered(v.key)}
            onClick={() => setMenuOpen(false)}
          >
            {pill === v.key && (
              <motion.span
                layoutId="mpnav-pill"
                className="mpnav__pill"
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
              />
            )}
            <span className="mpnav__text">{v.label}</span>
          </a>
        ))}
      </nav>

      <ItemSearch
        key={view}
        items={items}
        placeholder={placeholder}
        onSelect={onSelect}
        onClear={onClearSearch}
      />

      <button
        type="button"
        className="mpnav__burger"
        aria-label={menuOpen ? "Close menu" : "Open menu"}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((o) => !o)}
      >
        {menuOpen ? <X size={20} /> : <Menu size={20} />}
      </button>
    </header>
  );
}
