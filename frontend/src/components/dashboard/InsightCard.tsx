import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion, useSpring, useTransform } from "motion/react";
import { CheckCircle2, Clock, FileText, PackageOpen, Truck, XCircle, type LucideIcon } from "lucide-react";

// Design: Weather Widget (21st.dev) ka andaaz, data dashboard ka asal
export type InsightRow = {
  key: string;
  name: string;
  onNameClick: () => void;
  detail?: string;
  detailHref?: string;
  refNo: string;
  refHref?: string;
  date: string;
  value: number;
  status: string;
};

type Look = { icon: LucideIcon; sky: string; tint: string };

function lookFor(status: string): Look {
  const s = status.toLowerCase();
  if (s.includes("cancel")) return { icon: XCircle, sky: "from-slate-600 via-slate-500 to-zinc-400", tint: "text-slate-400" };
  if (s.includes("partial")) return { icon: PackageOpen, sky: "from-indigo-900 via-indigo-700 to-violet-500", tint: "text-violet-500" };
  if (s.includes("receiv") || s.includes("complet") || s.includes("approv") || s.includes("deliver"))
    return { icon: CheckCircle2, sky: "from-emerald-800 via-emerald-600 to-teal-400", tint: "text-emerald-500" };
  if (s.includes("pending") || s.includes("draft")) return { icon: Clock, sky: "from-orange-700 via-amber-600 to-amber-400", tint: "text-amber-500" };
  if (s.includes("order") || s.includes("sent") || s.includes("progress") || s.includes("confirm"))
    return { icon: Truck, sky: "from-sky-800 via-sky-600 to-indigo-400", tint: "text-sky-500" };
  return { icon: FileText, sky: "from-rose-950 via-rose-800 to-rose-500", tint: "text-rose-500" };
}

const label = (status: string) => {
  const s = status.replace(/_/g, " ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "-";
};

function AnimatedValue({ value, format }: { value: number; format: (n: number) => string }) {
  const still = useReducedMotion();
  const spring = useSpring(value, { stiffness: 90, damping: 18, mass: 0.8 });
  const text = useTransform(spring, (v) => format(Math.round(v)));
  useEffect(() => {
    if (still) spring.jump(value);
    else spring.set(value);
  }, [spring, value, still]);
  return <motion.span>{text}</motion.span>;
}

type Props = {
  title: string;
  viewAll: string;
  unit: string;
  rows: InsightRow[];
  format: (n: number) => string;
  emptyMessage: string;
};

export function InsightCard({ title, viewAll, unit, rows, format, emptyMessage }: Props) {
  const uid = useId();
  const still = useReducedMotion();
  const [filter, setFilter] = useState("All");
  const [sort, setSort] = useState<"New" | "Top">("New");
  const [picked, setPicked] = useState<string | null>(null);

  const statuses = [...new Set(rows.map((r) => r.status))];
  const tabs = ["All", ...statuses.slice(0, 3)];
  const active = tabs.includes(filter) ? filter : "All";
  const list = rows.filter((r) => active === "All" || r.status === active);
  if (sort === "Top") list.sort((a, b) => b.value - a.value);
  const selected = list.find((r) => r.key === picked) ?? list[0];
  const max = Math.max(...list.map((r) => r.value), 1);
  const total = list.reduce((sum, r) => sum + r.value, 0);
  const look = lookFor(selected?.status ?? "");
  const Icon = look.icon;

  const pill = (on: boolean, id: string) =>
    on && (
      <motion.span layoutId={`${uid}-${id}`} className="absolute inset-0 rounded-full bg-white shadow-sm" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
    );

  return (
    <section aria-label={title} className="h-full rounded-3xl border border-zinc-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)]">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="m-0 text-base font-semibold text-zinc-900">{title}</h2>
        <Link to={viewAll} className="shrink-0 text-xs font-semibold text-[#A00000] hover:underline">View All</Link>
      </div>

      {!selected ? (
        <p className="m-0 py-16 text-center text-sm text-zinc-500">{emptyMessage}</p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap rounded-full bg-zinc-100 p-0.5">
              {tabs.map((t) => (
                <button key={t} type="button" aria-pressed={active === t} onClick={() => setFilter(t)}
                  className={`relative rounded-full px-2.5 py-1 text-xs font-medium ${active === t ? "text-zinc-900" : "text-zinc-500 hover:text-zinc-700"}`}>
                  {pill(active === t, "tab")}
                  <span className="relative">{t === "All" ? t : label(t)}</span>
                </button>
              ))}
            </div>
            <div className="flex rounded-full border border-zinc-200 p-0.5">
              {(["New", "Top"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={sort === s} onClick={() => { setSort(s); setPicked(null); }}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${sort === s ? "bg-zinc-900 text-white" : "text-zinc-500"}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="relative mt-3 overflow-hidden rounded-2xl text-white">
            <AnimatePresence initial={false}>
              <motion.div key={look.sky} className={`absolute inset-0 bg-gradient-to-br ${look.sky}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }} />
            </AnimatePresence>
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/20 blur-2xl" />

            <div className="relative flex items-start justify-between gap-3 p-4 pb-3">
              <div className="min-w-0">
                <button type="button" onClick={selected.onNameClick} className="block max-w-full truncate text-left text-xs font-medium text-white/90 hover:underline">
                  {selected.name}
                </button>
                <p className="m-0 mt-1 text-4xl font-semibold leading-none tracking-tighter tabular-nums">
                  <AnimatedValue value={selected.value} format={format} />
                  <span className="ml-1.5 text-sm font-medium tracking-normal text-white/80">{unit}</span>
                </p>
                <p className="m-0 mt-1.5 truncate text-sm font-medium">
                  {selected.detail &&
                    (selected.detailHref ? <Link to={selected.detailHref} className="text-white hover:text-white hover:underline">{selected.detail}</Link> : selected.detail)}
                  {!selected.detail && label(selected.status)}
                </p>
              </div>
              <motion.div aria-hidden="true" animate={still ? undefined : { y: [0, -6, 0] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
                <Icon className="h-14 w-14 drop-shadow-[0_8px_16px_rgba(0,0,0,0.18)]" strokeWidth={1.5} />
              </motion.div>
            </div>

            <div className="relative flex gap-1.5 px-3 pb-3">
              {[
                { name: "Order", node: selected.refHref ? <Link to={selected.refHref} className="text-white hover:text-white hover:underline">{selected.refNo}</Link> : selected.refNo },
                { name: "Date", node: selected.date },
                { name: "Status", node: label(selected.status) },
              ].map((chip) => (
                <div key={chip.name} className="min-w-0 flex-1 rounded-xl bg-white/15 px-2 py-1.5 leading-tight ring-1 ring-inset ring-white/20">
                  <p className="m-0 text-[10px] text-white/70">{chip.name}</p>
                  <p className="m-0 truncate text-xs font-semibold tabular-nums">{chip.node}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 flex gap-1 overflow-x-auto pb-1">
            {list.map((r) => {
              const tile = lookFor(r.status);
              const TileIcon = tile.icon;
              const on = r.key === selected.key;
              return (
                <button key={r.key} type="button" aria-pressed={on} onClick={() => setPicked(r.key)} title={r.name}
                  className={`flex min-w-16 flex-1 flex-col items-center gap-1 rounded-xl border py-1.5 ${on ? "border-zinc-200 bg-zinc-50" : "border-transparent hover:bg-zinc-50"}`}>
                  <span className="text-[10px] font-medium text-zinc-400">{r.date.slice(0, 5)}</span>
                  <TileIcon className={`h-4 w-4 ${tile.tint}`} />
                  <span className="text-xs font-semibold tabular-nums text-zinc-800">{format(r.value)}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 rounded-2xl border border-zinc-200/80 bg-zinc-50/60 px-3 py-1.5">
            <ul className="m-0 list-none p-0">
              {list.map((r) => (
                <li key={r.key}>
                  <button type="button" onClick={() => setPicked(r.key)} className="flex w-full items-center gap-2 py-[3px] text-left text-xs">
                    <span className={`w-2/5 truncate ${r.key === selected.key ? "font-semibold text-zinc-900" : "font-medium text-zinc-600"}`}>{r.name}</span>
                    <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200/80">
                      <motion.span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-sky-400 via-emerald-300 to-amber-400"
                        initial={{ width: 0 }} animate={{ width: `${(r.value / max) * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
                    </span>
                    <span className="min-w-14 text-right font-medium tabular-nums text-zinc-800">{format(r.value)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="m-0 flex justify-between border-t border-zinc-200/80 pt-1.5 text-xs text-zinc-500">
              <span>Total ({list.length})</span>
              <span className="font-semibold tabular-nums text-zinc-900">{format(total)}</span>
            </p>
          </div>
        </>
      )}
    </section>
  );
}
