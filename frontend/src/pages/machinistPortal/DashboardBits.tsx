import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Check } from "lucide-react";

/** Messages ek ke baad ek fade in / out hote hain */
export const FadeTicker: React.FC<{ items: string[] }> = ({ items }) => {
  const [i, setI] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => setI((n) => n + 1), 3500);
    return () => clearInterval(id);
  }, [reduced]);
  const text = items[i % items.length];
  return (
    <AnimatePresence mode="wait">
      <motion.p key={i % items.length} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
        {text}
      </motion.p>
    </AnimatePresence>
  );
};

export const RowsMenu: React.FC<{ value: number; onChange: (n: number) => void }> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div className="mp-menu" ref={box}>
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        {value} / page <ChevronDown className="w-3.5 h-3.5" style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.96 }} transition={{ duration: 0.15 }}>
            {[7, 10, 25, 50].map((n) => (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(n);
                    setOpen(false);
                  }}
                >
                  {n} / page {n === value && <Check className="w-3.5 h-3.5" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
};

export const QueueMix: React.FC<{ running: number; ready: number; pending: number; complete: number }> = (c) => {
  const parts = [
    { label: "Running", n: c.running, color: "#0284c7" },
    { label: "Ready", n: c.ready, color: "#7c3aed" },
    { label: "Pending", n: c.pending, color: "#d97706" },
    { label: "Completed", n: c.complete, color: "#059669" },
  ];
  const total = parts.reduce((s, p) => s + p.n, 0);
  if (!total) return null;
  return (
    <div className="mp-mix">
      <div className="mp-mix__bar" aria-hidden>
        {parts.map((p) => (
          <span key={p.label} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul>
        {parts.map((p) => (
          <li key={p.label}>
            <i style={{ background: p.color }} />
            {p.label} <b>{p.n}</b>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const TableShimmer: React.FC = () => (
  <div className="mp-shimmer" role="status" aria-label="Loading jobs">
    {Array.from({ length: 6 }, (_, r) => (
      <div key={r}>
        {[14, 22, 12, 10, 18, 8].map((w, i) => (
          <span key={i} style={{ width: `${w}%` }} />
        ))}
      </div>
    ))}
  </div>
);