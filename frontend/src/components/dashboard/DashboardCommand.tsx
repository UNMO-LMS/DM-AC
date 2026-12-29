// Command palette: pages + live search (Ctrl/Cmd + K)
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, FileText, Loader2, Search } from "lucide-react";
import { dashboardService, type DashboardSearchGroup } from "../../api/dashboardService";

const PAGES: [string, string][] = [
  ["Customers", "/customers"], ["Vendors", "/vendors"], ["Quotations", "/quotations"], ["Create quotation", "/quotations/add"],
  ["Sales orders", "/sales-orders"], ["Create sales order", "/sales-orders/add"], ["Invoices", "/invoices"],
  ["Purchase orders", "/purchase-orders"], ["RFQs", "/rfqs"], ["Goods received", "/goods-received"], ["Jobs", "/jobs"],
  ["Scheduling", "/scheduling"], ["Calendar", "/calendar"], ["Quality control", "/quality-control"], ["Items", "/items"],
  ["Inventory", "/inventory"], ["Employees", "/employees"], ["Chat", "/chat"],
];

type Entry = { id: string; group: string; label: string; hint?: string; href: string };

export function DashboardCommand({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<DashboardSearchGroup[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [box, setBox] = useState<{ top: number; left: number; width: number; fromLeft: number; fromWidth: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const bar = Array.from(document.querySelectorAll<HTMLElement>(".dx-search")).find((el) => el.offsetWidth > 0);
    const r = bar?.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(576, vw - 24);
    const centre = r ? r.left + r.width / 2 : vw / 2;
    const left = Math.min(Math.max(12, centre - width / 2), vw - width - 12);
    const onScreen = r && r.top > 0 && r.top < window.innerHeight * 0.4;
    setBox({
      top: onScreen ? r.top : window.innerHeight * 0.14,
      left,
      width,
      fromLeft: onScreen ? r.left : left,
      fromWidth: onScreen ? r.width : width * 0.7,
    });
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    setFound([]);
    setActive(0);
    if (!q) {
      setBusy(false);
      return;
    }
    let alive = true;
    setBusy(true);
    const id = window.setTimeout(() => {
      dashboardService
        .search(q)
        .then((res) => { if (alive) setFound(res.groups ?? []); })
        .catch(() => undefined)
        .finally(() => { if (alive) setBusy(false); });
    }, 220);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [query]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const needle = query.trim().toLowerCase();
  const entries: Entry[] = [
    ...found.flatMap((g) => g.results.map((r): Entry => ({ id: `${g.type}-${r.id}`, group: g.label, label: r.title, hint: r.subtitle, href: r.href }))),
    ...PAGES.filter(([label]) => label.toLowerCase().includes(needle)).map(([label, href]): Entry => ({ id: href, group: "Go to", label, href })),
  ];

  const go = (entry: Entry) => {
    onOpenChange(false);
    navigate(entry.href);
  };

  return createPortal(
    <AnimatePresence onExitComplete={() => setBox(null)}>
      {open && box && (
    <motion.div key="cmd" className="dx-cmd" exit={{ pointerEvents: "none" }}>
      <motion.button type="button" aria-label="Close search" className="dx-cmd-shade" onClick={() => onOpenChange(false)}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
      <motion.div
        role="dialog" aria-modal="true" aria-label="Search" className="dx-cmd-panel"
        style={{ position: "absolute", top: box.top }}
        initial={reduce ? false : { left: box.fromLeft, width: box.fromWidth, borderRadius: 28 }}
        animate={{ left: box.left, width: box.width, borderRadius: 20 }}
        exit={reduce ? { opacity: 0 } : { left: box.fromLeft, width: box.fromWidth, borderRadius: 28, opacity: 0, transition: { duration: 0.28, ease: "easeInOut", opacity: { delay: 0.18, duration: 0.1 } } }}
        transition={{ type: "spring", visualDuration: 0.32, bounce: 0.12 }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.max(0, Math.min(entries.length - 1, a + 1))); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === "Enter" && entries[active]) { e.preventDefault(); go(entries[active]); }
        }}
      >
        <div className="dx-cmd-input">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search SO, quotations, items, inventory..." />
          <kbd>ESC</kbd>
        </div>
        <motion.div style={{ overflow: "hidden" }} initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0, transition: { duration: reduce ? 0 : 0.2 } }} transition={{ delay: 0.14, duration: 0.25, ease: "easeOut" }}>
        <div ref={listRef} className="dx-cmd-list">
          {entries.length === 0 && <p className="dx-cmd-empty">{busy ? "Searching..." : "No results found."}</p>}
          {entries.map((entry, i) => (
            <div key={entry.id}>
              {entry.group !== entries[i - 1]?.group && <div className="dx-cmd-group">{entry.group}</div>}
              <button type="button" data-index={i} aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => go(entry)}>
                {entry.group === "Go to" ? <ArrowRight className="h-4 w-4 shrink-0" /> : <FileText className="h-4 w-4 shrink-0" />}
                <span>{entry.label}</span>
                {entry.hint && <small>{entry.hint}</small>}
              </button>
            </div>
          ))}
        </div>
        </motion.div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
