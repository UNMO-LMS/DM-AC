// "Drift": clock, pending-work treemap, shop floor, key numbers
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { animate, useReducedMotion } from "motion/react";
import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";
import type { PebblesData } from "./PebblesTop";
import "./drift.css";
import { AlertTriangle, ClipboardList, Clock3, FileQuestion, FileText, ShoppingCart } from "lucide-react";
import { MiniCharts, jumpTo } from "./BentoCards";

/** pending card -> bottom card id, its name, icon */
const TARGET: Record<string, { id?: string; name: string; Icon: typeof Clock3 }> = {
  "Low Stock Alert": { id: "gate", name: "Stock", Icon: AlertTriangle },
  "Pending POs": { id: "po", name: "PO review", Icon: ClipboardList },
  "Pending Sales Orders": { id: "sales", name: "Sale orders", Icon: ShoppingCart },
  "Overdue Jobs": { id: "jobs", name: "Jobs", Icon: Clock3 },
  "Pending Quotations": { id: "quotes", name: "Status", Icon: FileText },
  "Pending RFQs": { name: "RFQs", Icon: FileQuestion },
};
const KPI_TARGET: Record<string, string> = {
  "Inventory Value": "stock",
  "Sales Orders": "waves",
  "Purchase Orders": "po",
  "Open Jobs": "jobs",
  "Total Customers": "customers",
  "Total Quotations": "waves",
};
import { itemService } from "../../api/itemService";

function useLowStock() {
  const [rows, setRows] = useState<{ id: number | string; name: string; have: number; min: number }[]>([]);
  useEffect(() => {
    let live = true;
    itemService.getAllWithInventory().then((items) => {
      const low = items
        .map((it) => ({
          id: it.id,
          name: String(it.itemName || it.itemTitle || it.itemId || "-"),
          have: Number(it.inventory?.quantityOnHand ?? 0),
          min: Number(it.minStockOnHand ?? it.minimum_stock_level ?? 0),
        }))
        .filter((r) => r.min > 0 && r.have < r.min)
        .sort((a, b) => b.min - b.have - (a.min - a.have));
      if (live) setRows(low.slice(0, 3));
    }).catch(() => { /* the card still shows the count */ });
    return () => { live = false; };
  }, []);
  return rows;
}

function Spark({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const max = Math.max(...points, 1);
  const line = points.map((v, i) => `${(i / (points.length - 1)) * 100},${22 - (v / max) * 20}`).join(" ");
  return (
    <svg className="dr-spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={line} />
    </svg>
  );
}

type Kpi = PebblesData["kpis"][number] & { delta?: string; note?: string; trend?: { value: number }[] };
type Props = Omit<PebblesData, "kpis"> & { kpis: Kpi[]; greeting: ReactNode; today: string; search: ReactNode; tools: ReactNode };

const SHORT: Record<string, string> = {
  "Low Stock Alert": "items low on stock",
  "Overdue Jobs": "jobs overdue",
  "Pending Quotations": "quotations waiting",
  "Pending Sales Orders": "sales orders pending",
  "Pending POs": "POs pending",
  "Pending RFQs": "RFQs open",
};
const KPI_ORDER = ["Inventory Value", "Sales Orders", "Purchase Orders", "Open Jobs", "Total Customers", "Total Quotations"];
const TZ_KEY = "ampra.dashboard.timezone";
const num = (n: number) => Math.round(n).toLocaleString("en-GB");

export function Count({ value, prefix = "" }: { value: number; prefix?: string }) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    if (still) return;
    const run = animate(last.current, value, {
      duration: 0.9, ease: "easeOut",
      onUpdate: (v) => { last.current = v; setShown(v); },
    });
    return () => run.stop();
  }, [value, still]);
  return <>{prefix}{num(still ? value : shown)}</>;
}

const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
function allZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  return intl.supportedValuesOf?.("timeZone") ?? [localZone()];
}

function Calendar({ today }: { today: string }) {
  const [y, m] = today.split("-").map(Number);
  const [shift, setShift] = useState(0);
  const [picked, setPicked] = useState("");
  const first = new Date(Date.UTC(y, m - 1 + shift, 1));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const blanks = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const title = first.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="dr-cal">
      <div className="dr-cal-head">
        <button type="button" aria-label="Previous month" onClick={() => setShift((s) => s - 1)}>&lsaquo;</button>
        <Link to="/calendar">{title}</Link>
        <button type="button" aria-label="Next month" onClick={() => setShift((s) => s + 1)}>&rsaquo;</button>
      </div>
      <div className="dr-cal-grid">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <abbr key={d}>{d}</abbr>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
          return (
            <button key={key} type="button" aria-pressed={picked === key} aria-current={key === today ? "date" : undefined} onClick={() => setPicked(key)}>
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SHORT_NAMES: Record<string, string> = { GB: "uk britain england scotland wales", US: "usa america", AE: "uae emirates", SA: "ksa", KR: "korea" };

/** zone -> text to search: zone name plus the countries that use it */
function searchIndex(zones: string[]) {
  const text = new Map(zones.map((z) => [z, z.replace(/_/g, " ").toLowerCase()]));
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (const a of letters) {
      for (const b of letters) {
        const code = a + b;
        const country = names.of(code);
        if (!country) continue;
        const locale = new Intl.Locale(`und-${code}`) as unknown as { getTimeZones?: () => string[]; timeZones?: string[] };
        for (const z of locale.getTimeZones?.() ?? locale.timeZones ?? []) {
          const have = text.get(z);
          if (have !== undefined) text.set(z, `${have} ${country.toLowerCase()} ${SHORT_NAMES[code] ?? ""}`);
        }
      }
    }
  } catch { /* older browser: search by zone name only */ }
  const london = text.get("Europe/London");
  if (london) text.set("Europe/London", `${london} uk united kingdom britain england`);
  return text;
}

function ZonePicker({ zone, zones, onSave }: { zone: string; zones: string[]; onSave: (z: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(zone);
  const [index, setIndex] = useState<Map<string, string>>(new Map());
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const toggle = () => {
    if (!open) {
      setDraft(zone);
      setQuery("");
      if (!index.size) setIndex(searchIndex(zones));
    }
    setOpen(!open);
  };
  const save = () => {
    onSave(draft);
    setOpen(false);
  };
  const q = query.trim().toLowerCase();
  // short words like "uk" must match a whole word, not the middle of "Ukraine"
  const hit = (text: string) => (q.length <= 3 ? ` ${text.replace(/\//g, " ")} `.includes(` ${q} `) : text.includes(q));
  const exact = q ? zones.filter((z) => hit(index.get(z) ?? "")) : zones;
  const found = q && !exact.length ? zones.filter((z) => (index.get(z) ?? "").includes(q)) : exact;
  return (
    <div className="dr-zone" ref={root} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <button type="button" className="dr-zone-btn" aria-expanded={open} aria-label={`Time zone: ${zone}`} onClick={toggle}>
        <span>{zone.split("/").pop()?.replace(/_/g, " ")}</span> &#9662;
      </button>
      {open && (
        <div className="dr-zone-pop">
          <input autoFocus aria-label="Search time zone" placeholder="Search city or country" value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && found.length) { onSave(found.includes(draft) ? draft : found[0]); setOpen(false); } }} />
          <ul>
            {found.map((z) => (
              <li key={z}><button type="button" aria-pressed={z === draft} onClick={() => setDraft(z)}>{z.replace(/_/g, " ")}</button></li>
            ))}
            {!found.length && <li className="dr-zone-none">No match</li>}
          </ul>
          <button type="button" className="dr-zone-save" onClick={save}>Save {draft.split("/").pop()?.replace(/_/g, " ")}</button>
        </div>
      )}
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  const [zones] = useState(allZones);
  const [zone, setZone] = useState(() => {
    try {
      const saved = localStorage.getItem(TZ_KEY);
      if (saved) {
        new Intl.DateTimeFormat("en-GB", { timeZone: saved });
        return saved;
      }
    } catch { /* blocked or invalid */ }
    return localZone();
  });
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const pick = (next: string) => {
    setZone(next);
    try { localStorage.setItem(TZ_KEY, next); } catch { /* storage blocked */ }
  };
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const options = zones.includes(zone) ? zones : [zone, ...zones];
  return (
    <section className="dr-clock" aria-label="Time and calendar">
      <div className="dr-now">
        <time dateTime={now.toISOString()}>{time}</time>
        <ZonePicker zone={zone} zones={options} onSave={pick} />
      </div>
      <Calendar today={today} />
    </section>
  );
}

type Box = { x: number; y: number; w: number; h: number };
/** split items into two halves of similar weight, cutting the longer side */
function treemap(weights: number[], box: Box): Box[] {
  if (weights.length <= 1) return weights.map(() => box);
  const total = weights.reduce((s, v) => s + v, 0);
  let cut = 1;
  let head = weights[0];
  while (cut < weights.length - 1 && head + weights[cut] / 2 < total / 2) head += weights[cut++];
  const r = head / total;
  const wide = box.w >= box.h;
  const a = wide ? { ...box, w: box.w * r } : { ...box, h: box.h * r };
  const b = wide ? { ...box, x: box.x + a.w, w: box.w - a.w } : { ...box, y: box.y + a.h, h: box.h - a.h };
  return [...treemap(weights.slice(0, cut), a), ...treemap(weights.slice(cut), b)];
}

export function DriftTop({ greeting, today, search, tools, pills, onPill, shop, kpis }: Props) {
  const onTime = shop.openJobs > 0 ? Math.round((Math.max(shop.openJobs - shop.overdueJobs, 0) / shop.openJobs) * 100) : 0;
  const stats = [
    { to: "/jobs", value: shop.overdueJobs, total: shop.openJobs, color: "#f43f5e", text: `of ${num(shop.openJobs)} jobs overdue` },
    { to: "/scheduling", value: shop.running, total: shop.machines, color: "#10b981", text: `of ${num(shop.machines)} machines running` },
    { to: "/scheduling", value: Math.max(shop.machines - shop.running - shop.idle, 0), total: shop.machines, color: "#f59e0b", text: "machines without a job" },
  ];

  const work = pills
    .filter((p) => SHORT[p.label])
    .map((p) => ({ p, value: Number(p.value) || 0 }))
    .sort((a, b) => b.value - a.value);
  // square root + floor, so small counts stay readable next to big ones
  const top = Math.sqrt(work[0]?.value || 1);
  const boxes = treemap(work.map((w) => Math.max(Math.sqrt(w.value), top * 0.28)), { x: 0, y: 0, w: 620, h: 300 });
  const lowRows = useLowStock();
  const waiting = work.reduce((s, w) => s + w.value, 0) || 1;
  const figures = KPI_ORDER.map((t) => kpis.find((k) => k.title === t)).filter((k) => k !== undefined);

  return (
    <article className="dr">
      <header className="dr-head">
        <div className="dr-hello">
          {greeting}
          <p>{today}</p>
        </div>
        <div className="dr-search">{search}</div>
        <div className="dr-tools">{tools}</div>
      </header>

      <div className="dr-body">
        <Clock />

        <section className="dr-map" aria-label="Work waiting">
          {work.map(({ p, value }, i) => {
            const b = boxes[i];
            const target = TARGET[p.label];
            return (
              <Link key={p.label} to={p.to} onClick={(e) => { if (!jumpTo(target.id, e)) onPill(p, e); }} title={p.sub} className={`dr-cell dr-tint${i % 4}`}
                style={{ left: `${b.x / 6.2}%`, top: `${b.y / 3}%`, width: `${b.w / 6.2}%`, height: `${b.h / 3}%` }}>
                <em>{Math.round((value / waiting) * 100)}%</em>
                {p.label === "Low Stock Alert" && lowRows.length > 0 && (
                  <ul className="dr-low">
                    <li className="dr-low-head">Biggest shortfalls</li>
                    {lowRows.map((r) => <li key={r.id}><span>{r.name}</span><strong>{num(r.have)} / {num(r.min)}</strong></li>)}
                  </ul>
                )}
                <b><Count value={value} /></b>
                <span>{SHORT[p.label]}</span>
                <small>{p.sub}</small>
                <span className="dr-go"><target.Icon size={12} aria-hidden="true" />{target.name}</span>
              </Link>
            );
          })}
        </section>

        <section className="dr-shop" aria-label="Shop floor">
          <div className="dr-shop-head">
            <h2>Shop floor</h2>
            <Link to="/scheduling" onClick={(e) => jumpTo("machines", e)} className="dr-score" style={{ background: `conic-gradient(#10b981 ${onTime}%, rgba(148, 163, 184, .25) 0)` }}>
              <span><b><Count value={onTime} />%</b><small>on time</small></span>
            </Link>
          </div>
          <ul>
            {stats.map((r) => (
              <li key={r.text}><Link to={r.to} onClick={(e) => jumpTo(r.to === "/jobs" ? "jobs" : "machines", e)}><b><Count value={r.value} /></b>{r.text}<i className="dr-meter"><i style={{ width: `${r.total ? Math.min(100, (r.value / r.total) * 100) : 0}%`, background: r.color }} /></i></Link></li>
            ))}
          </ul>
        </section>
      </div>

      <nav className="dr-strip" aria-label="Key numbers">
        {figures.map((k) => (
          <Link key={k.title} to={k.href ?? "#"} onClick={(e) => jumpTo(KPI_TARGET[k.title], e)}>
            <b><Count value={k.value} prefix={k.prefix} /></b>
            <span>{k.title.toLowerCase()}</span>
            {Number.isFinite(parseFloat(k.delta ?? "")) && (
              <em className={parseFloat(k.delta ?? "") < 0 ? "dr-down" : "dr-up"}>
                {parseFloat(k.delta ?? "") < 0 ? "\u2193" : "\u2191"} {Math.abs(parseFloat(k.delta ?? ""))}%
              </em>
            )}
            {k.note && <small>{k.note}</small>}
            <Spark points={k.trend?.map((t) => t.value) ?? []} />
          </Link>
        ))}
      </nav>

      <MiniCharts />
    </article>
  );
}

export function DriftSkeleton() {
  return (
    <article className="dr" aria-hidden="true">
      <header className="dr-head">
        <Skeleton className="h-12 w-52 rounded-2xl" />
        <Skeleton className="dr-search h-11 w-full rounded-full" />
        <Skeleton className="h-10 w-32 rounded-full" />
      </header>
      <div className="dr-body">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[19rem] w-full rounded-[1.75rem]" />)}
      </div>
      <Skeleton className="mt-3 h-24 w-full rounded-[1.75rem]" />
    </article>
  );
}