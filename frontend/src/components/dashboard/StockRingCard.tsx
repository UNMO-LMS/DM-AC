import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { animate, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Boxes } from "lucide-react";
import type { CatalogItem } from "../../types/item.types";

// Design: Storage Usage Ring (21st.dev, @emiralbayrak038), data: asal inventory items
const SIZE = 156;
const STROKE = 13;
const R = (SIZE - STROKE) / 2 - 4;
const C = 2 * Math.PI * R;
const GAP = 4;

const GROUPS = [
  { key: "healthy", label: "Healthy", stroke: "stroke-emerald-400", dot: "bg-emerald-400" },
  { key: "low", label: "Low stock", stroke: "stroke-amber-400", dot: "bg-amber-400" },
  { key: "out", label: "Out of stock", stroke: "stroke-rose-400", dot: "bg-rose-400" },
  { key: "none", label: "No minimum set", stroke: "stroke-zinc-300", dot: "bg-zinc-300" },
] as const;

type GroupKey = (typeof GROUPS)[number]["key"];

function groupOf(item: CatalogItem): GroupKey {
  const onHand = Number(item.inventory?.quantityOnHand ?? 0);
  const min = Number(item.minStockOnHand ?? item.minimum_stock_level ?? 0);
  if (!(min > 0)) return "none";
  if (onHand <= 0) return "out";
  return onHand < min ? "low" : "healthy";
}

function useCountUp(value: number) {
  const [display, setDisplay] = useState(0);
  const current = useRef(0);
  const still = useReducedMotion();
  useEffect(() => {
    const controls = animate(current.current, value, {
      duration: still ? 0 : 1,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        current.current = v;
        setDisplay(v);
      },
    });
    return () => controls.stop();
  }, [value, still]);
  return Math.round(display);
}

const fmt = (n: number) => n.toLocaleString("en-GB");

/** items: null = load ho raha hai */
export function StockRingCard({ items, failed }: { items: CatalogItem[] | null; failed: boolean }) {
  const [hover, setHover] = useState<GroupKey | null>(null);
  const [pinned, setPinned] = useState<GroupKey | null>(null);

  const total = items?.length ?? 0;
  const groups = GROUPS.map((g) => ({ ...g, count: 0, units: 0 }));
  for (const item of items ?? []) {
    const group = groups.find((g) => g.key === groupOf(item))!;
    group.count += 1;
    group.units += Number(item.inventory?.quantityOnHand ?? 0) || 0;
  }
  const [healthy, low, out] = groups;
  const tracked = healthy.count + low.count + out.count;
  const reorder = low.count + out.count;
  const ratio = tracked ? reorder / tracked : 0;
  const activeKey = hover ?? pinned;
  const active = groups.find((g) => g.key === activeKey) ?? null;
  const center = useCountUp(active ? active.count : total);

  const shownArcs = groups.filter((g) => g.count > 0);
  let offset = 0;
  const arcs = shownArcs.map((g) => {
    const len = (g.count / total) * C;
    const start = offset + (GAP + STROKE) / 2;
    offset += len;
    return { ...g, start, dash: Math.max(len - GAP - STROKE, 0.001) };
  });

  const health = !items
    ? { label: failed ? "Unavailable" : "Loading", cls: "bg-zinc-100 text-zinc-500" }
    : !tracked
      ? { label: "No minimums set", cls: "bg-zinc-100 text-zinc-500" }
      : ratio >= 0.5
        ? { label: "Restock needed", cls: "bg-rose-50 text-rose-600" }
        : ratio >= 0.2
          ? { label: "Watch stock", cls: "bg-amber-50 text-amber-600" }
          : { label: "Well stocked", cls: "bg-emerald-50 text-emerald-600" };

  const toggle = (key: GroupKey) => setPinned((k) => (k === key ? null : key));

  return (
    <section
      aria-label="Stock health"
      className="rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)]"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl border border-zinc-200 bg-zinc-50">
            <Boxes className="h-5 w-5 text-zinc-700" />
          </div>
          <div>
            <h3 className="m-0 text-lg font-semibold leading-tight tracking-tight text-zinc-900">Stock health</h3>
            <p className="m-0 text-xs text-zinc-500">{items ? `${fmt(total)} inventory items` : "Inventory items"}</p>
          </div>
        </div>
        <span className={`rounded-lg px-2.5 py-1 text-xs font-medium ${health.cls}`}>{health.label}</span>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-6">
        <div className="flex min-w-[280px] flex-1 flex-wrap items-center gap-4">
          <div className="relative mx-auto shrink-0" style={{ width: SIZE, height: SIZE }}>
            <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90" role="img"
              aria-label={`${reorder} of ${tracked} tracked items need reorder`}>
              <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" strokeWidth={STROKE} className="stroke-zinc-100" />
              {arcs.map((a, i) => (
                <motion.circle
                  key={a.key}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  fill="none"
                  strokeLinecap="round"
                  className={`cursor-pointer outline-none ${a.stroke}`}
                  initial={{ strokeDasharray: `0 ${C}`, strokeDashoffset: -a.start, strokeWidth: STROKE }}
                  animate={{
                    strokeDasharray: `${a.dash} ${C}`,
                    strokeDashoffset: -a.start,
                    strokeWidth: activeKey === a.key ? STROKE + 4 : STROKE,
                    opacity: activeKey && activeKey !== a.key ? 0.3 : 1,
                  }}
                  transition={{ duration: 0.6, delay: hover || pinned ? 0 : i * 0.12, ease: [0.16, 1, 0.3, 1] }}
                  onMouseEnter={() => setHover(a.key)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => toggle(a.key)}
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="m-0 text-[22px] font-semibold leading-none tracking-tight tabular-nums text-zinc-900">{fmt(center)}</p>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={active?.key ?? "total"}
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.15 }}
                    className="m-0 mt-1.5 max-w-[100px] text-[11px] text-zinc-500"
                  >
                    {active ? `${active.label} \u00b7 ${total ? Math.round((active.count / total) * 100) : 0}%` : "items"}
                  </motion.p>
                </AnimatePresence>
              </div>
            </div>
          </div>

          <ul className="m-0 min-w-[200px] max-w-xs flex-1 list-none space-y-0.5 p-0">
            {groups.map((g) => (
              <li key={g.key}>
                <button
                  type="button"
                  aria-pressed={pinned === g.key}
                  onMouseEnter={() => setHover(g.key)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(g.key)}
                  onBlur={() => setHover(null)}
                  onClick={() => toggle(g.key)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-[background-color,opacity] duration-200 hover:bg-zinc-50 ${activeKey === g.key ? "bg-zinc-50" : ""} ${activeKey && activeKey !== g.key ? "opacity-50" : ""}`}
                >
                  <span className={`h-2 w-2 shrink-0 rounded-full ${g.dot}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-zinc-800">{g.label}</span>
                    <span className="block text-[10px] leading-3 text-zinc-400">{fmt(Math.round(g.units))} units on hand</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-zinc-500">{fmt(g.count)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-[260px] flex-1 rounded-2xl border border-zinc-200/70 bg-zinc-50/70 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500">
              <span className="font-semibold tabular-nums text-zinc-900">{fmt(reorder)}</span> need reorder
            </span>
            <span className="tabular-nums text-zinc-400">{Math.round(ratio * 100)}% of tracked</span>
          </div>
          <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-zinc-200/70">
            {shownArcs.map((g) => (
              <motion.span
                key={g.key}
                className={`h-full ${g.dot} ${activeKey && activeKey !== g.key ? "opacity-30" : ""}`}
                initial={{ width: 0 }}
                animate={{ width: `${(g.count / total) * 100}%` }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              />
            ))}
          </div>
          <Link to="/inventory"
            className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 text-sm font-medium text-white no-underline transition-colors hover:bg-zinc-800 hover:text-white">
            View inventory
            <ArrowUpRight className="h-4 w-4 opacity-60" />
          </Link>
        </div>
      </div>
    </section>
  );
}
