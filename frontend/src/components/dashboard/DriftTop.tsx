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
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, ...o }).format(now);
  const options = zones.includes(zone) ? zones : [zone, ...zones];
  const offset = fmt({ timeZoneName: "shortOffset" } as unknown as Intl.DateTimeFormatOptions).split(" ").pop();
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(now).split("-").map(Number);
  const dayOfYear = (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000 + 1;
  const thursday = new Date(Date.UTC(y, m - 1, d));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const week = Math.ceil(((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  const dayDone = Math.round(((Number(fmt({ hour: "2-digit", hourCycle: "h23" })) * 60 + Number(fmt({ minute: "2-digit" }))) / 1440) * 100);
  return (
    <section className="dr-clock" aria-label="Current time">
      <time dateTime={now.toISOString()}>
        {fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
        <small>{fmt({ second: "2-digit" }).padStart(2, "0")}</small>
      </time>
      <p>{fmt({ weekday: "long", day: "numeric", month: "long" })}</p>
      <select aria-label="Time zone" value={zone} onChange={(e) => pick(e.target.value)}>
        {options.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
      </select>
      <dl className="dr-facts">
        <div><dt>Offset</dt><dd>{offset}</dd></div>
        <div><dt>Week</dt><dd>{week}</dd></div>
        <div><dt>Day of year</dt><dd>{dayOfYear}</dd></div>
      </dl>
      <div className="dr-day"><i style={{ width: `${dayDone}%` }} /></div>
      <p className="dr-daytext">{dayDone}% of the day gone</p>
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