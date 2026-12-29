// "Drift": clock, pending-work treemap, shop floor, key numbers
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { animate, useReducedMotion } from "motion/react";
import { Skeleton } from "@/components/ui/v-skeleton-8-utils/skeleton";
import type { PebblesData } from "./PebblesTop";
import "./drift.css";

type Props = PebblesData & { greeting: ReactNode; today: string; search: ReactNode; tools: ReactNode };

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
    { to: "/jobs", value: shop.overdueJobs, text: `of ${num(shop.openJobs)} jobs overdue` },
    { to: "/scheduling", value: shop.running, text: `of ${num(shop.machines)} machines running` },
    { to: "/scheduling", value: Math.max(shop.machines - shop.running - shop.idle, 0), text: "machines without a job" },
  ];

  const work = pills
    .filter((p) => SHORT[p.label])
    .map((p) => ({ p, value: Number(p.value) || 0 }))
    .sort((a, b) => b.value - a.value);
  // square root + floor, so small counts stay readable next to big ones
  const top = Math.sqrt(work[0]?.value || 1);
  const boxes = treemap(work.map((w) => Math.max(Math.sqrt(w.value), top * 0.28)), { x: 0, y: 0, w: 620, h: 300 });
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
            return (
              <Link key={p.label} to={p.to} onClick={(e) => onPill(p, e)} title={p.sub} className={`dr-cell dr-tint${i % 4}`}
                style={{ left: `${b.x / 6.2}%`, top: `${b.y / 3}%`, width: `${b.w / 6.2}%`, height: `${b.h / 3}%` }}>
                <b><Count value={value} /></b>
                <span>{SHORT[p.label]}</span>
              </Link>
            );
          })}
        </section>

        <section className="dr-shop" aria-label="Shop floor">
          <div className="dr-shop-head">
            <h2>Shop floor</h2>
            <Link to="/scheduling" className="dr-score" style={{ background: `conic-gradient(#10b981 ${onTime}%, rgba(148, 163, 184, .25) 0)` }}>
              <span><b><Count value={onTime} />%</b><small>on time</small></span>
            </Link>
          </div>
          <ul>
            {stats.map((r) => (
              <li key={r.text}><Link to={r.to}><b><Count value={r.value} /></b>{r.text}</Link></li>
            ))}
          </ul>
        </section>
      </div>

      <nav className="dr-strip" aria-label="Key numbers">
        {figures.map((k) => (
          <Link key={k.title} to={k.href ?? "#"}>
            <b><Count value={k.value} prefix={k.prefix} /></b>
            <span>{k.title.toLowerCase()}</span>
          </Link>
        ))}
      </nav>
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