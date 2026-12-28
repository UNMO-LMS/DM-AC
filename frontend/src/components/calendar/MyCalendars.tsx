import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { startTransition, useEffect, useId, useRef, useState } from "react";

import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { CAL_COLORS, layerColor } from "../../lib/calendarTheme";
import type { CalendarEventType } from "../../types/calendar.types";
import type { Layers } from "./CalendarMenus";

export function MyCalendars({ layers, onLayers }: { layers: Layers; onLayers: (next: Layers) => void }) {
  const [open, setOpen] = useState(true);
  const panelId = useId();

  // Checkbox ke andar progress: jab tak calendar naya filter draw na kar le
  const [busy, setBusy] = useState<{ type: CalendarEventType; next: boolean } | null>(null);
  const startedAt = useRef(0);

  useEffect(() => {
    if (!busy || layers[busy.type] !== busy.next) return;
    // kam az kam 700ms, warna progress nazar hi nahi aata
    const timer = window.setTimeout(() => setBusy(null), Math.max(0, 700 - (performance.now() - startedAt.current)));
    return () => window.clearTimeout(timer);
  }, [busy, layers]);

  const toggle = (type: CalendarEventType) => {
    if (busy) return;
    const next = !layers[type];
    startedAt.current = performance.now();
    setBusy({ type, next });
    startTransition(() => onLayers({ ...layers, [type]: next }));
  };

  return (
    <div className="gc-cals">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-md border-0 bg-transparent px-1 py-1.5 text-left text-sm font-semibold text-slate-900 hover:bg-slate-200/60"
      >
        My calendars
        <motion.span aria-hidden className="inline-flex text-slate-500" initial={false} animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.25 }}>
          <ChevronDown className="size-4" />
        </motion.span>
      </button>

      <div id={panelId}>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              className="overflow-hidden"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              {(Object.keys(layers) as CalendarEventType[]).map((type) => {
                const loading = busy?.type === type;
                const checked = loading ? busy.next : layers[type];
                const color = layerColor(type).main;
                return (
                  <label key={type} aria-busy={loading}>
                    <span className="relative inline-flex size-4 shrink-0 items-center justify-center">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(type)}
                        className="peer absolute inset-0 m-0 cursor-pointer opacity-0"
                      />
                      {loading ? (
                        <span style={{ color }}><LoadingIndicator size="xs" className="text-inherit" /></span>
                      ) : (
                        <span
                          aria-hidden
                          className="pointer-events-none flex size-4 items-center justify-center rounded border-2 border-solid text-white transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-slate-900/30"
                          style={{ borderColor: color, backgroundColor: checked ? color : "#fff" }}
                        >
                          {checked && <Check className="size-3" strokeWidth={3.5} />}
                        </span>
                      )}
                    </span>
                    {CAL_COLORS[type]?.label ?? type}
                  </label>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
