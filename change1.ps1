# change2.ps1 - new Drift layout with live clock (frontend only). Run from Code2.
$ErrorActionPreference = "Stop"
$dir = Join-Path (Get-Location).Path "frontend\src\components\dashboard"
if (-not (Test-Path (Join-Path $dir "DriftTop.tsx"))) { throw "DriftTop.tsx not found. Run this from the Code2 folder." }
$utf8 = New-Object System.Text.UTF8Encoding($false)

$tsx = @'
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
'@

$css = @'
.dr { --soft: 0 1px 2px rgba(15, 23, 42, .03), 0 14px 32px -26px rgba(15, 23, 42, .3); --ink: #17203a; --muted: #64748b; container-type: inline-size; padding-bottom: 1rem; color: var(--ink); font-family: Inter, system-ui, sans-serif; }
.dr a { text-decoration: none; color: inherit; }
.dr a:focus-visible, .dr select:focus-visible { outline: 2px solid #6366f1; outline-offset: 2px; }

.dr-head { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 1rem; margin-bottom: 1.5rem; }
.dr-hello h1 { margin: 0; font-size: 36px; line-height: 1.15; font-weight: 700; letter-spacing: -.035em; color: inherit; }
.dr-hello p { margin-top: 6px; font-size: 13px; color: var(--muted); }
.dr-search .dx-search { display: inline-flex; width: 100%; height: 2.75rem; border-color: transparent; box-shadow: var(--soft); font-size: 13px; }
.dr-tools { display: flex; align-items: center; gap: .5rem; }
.dr-tools .dx-action { min-width: 0; width: 2.5rem; height: 2.5rem; padding: 0; }
.dr-tools .dx-action span { font-size: 0; gap: 0; }

.dr-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: .75rem; }

.dr-clock { display: flex; flex-direction: column; justify-content: center; gap: .5rem; min-width: 0; padding: 1.5rem; border-radius: 1.75rem; background: var(--ink); color: #fff; }
.dr-clock time { font-size: 56px; line-height: 1; font-weight: 700; letter-spacing: -.045em; font-variant-numeric: tabular-nums; }
.dr-clock small { margin-left: .35rem; font-size: 18px; font-weight: 600; letter-spacing: 0; color: var(--accent); }
.dr-clock p { margin: 0; font-size: 14px; color: #cbd5e1; }
.dr-clock select { width: 100%; margin-top: 1rem; padding: .5rem 2rem .5rem .75rem; border: 1px solid rgba(255, 255, 255, .18); border-radius: .75rem; background-color: rgba(255, 255, 255, .08); color: #fff; font-size: 12px; }
.dr-clock option { color: var(--ink); background: #fff; }

.dr-map { position: relative; min-width: 0; height: 19rem; }
.dr-cell { position: absolute; display: flex; flex-direction: column; justify-content: flex-end; gap: 4px; overflow: hidden; padding: .75rem .875rem; border: 3px solid transparent; border-radius: 1.25rem; background-clip: padding-box; transition: filter .2s ease; }
.dr-cell:hover { filter: brightness(.96); }
.dr-cell b { font-size: 26px; line-height: 1; font-weight: 700; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.dr-cell:first-child b { font-size: 48px; }
.dr-cell span { font-size: 12px; line-height: 1.25; font-weight: 500; color: var(--muted); }
.dr-tint0 { background-color: var(--t2); }
.dr-tint1 { background-color: var(--t3); }
.dr-tint2 { background-color: var(--t1); }
.dr-tint3 { background-color: var(--t0); }

.dr-shop { display: flex; flex-direction: column; justify-content: space-between; gap: 1rem; min-width: 0; padding: 1.25rem; border-radius: 1.75rem; background: var(--card); box-shadow: var(--soft); }
.dr-shop-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.dr-shop h2 { margin: 0; font-size: 18px; font-weight: 700; color: inherit; }
.dr-score { flex: none; display: grid; place-items: center; width: 6rem; height: 6rem; border-radius: 50%; }
.dr-score > span { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 5rem; height: 5rem; border-radius: 50%; background: #fff; color: var(--ink); }
.dr-score b { font-size: 22px; line-height: 1.1; }
.dr-score small { font-size: 10px; color: var(--muted); }
.dr-shop ul { margin: 0; padding: 0; list-style: none; }
.dr-shop li + li { border-top: 1px solid rgba(148, 163, 184, .25); }
.dr-shop li a { display: flex; align-items: baseline; gap: .5rem; padding: .625rem 0; font-size: 13px; font-weight: 500; }
.dr-shop li b { min-width: 2rem; font-size: 18px; font-variant-numeric: tabular-nums; }

.dr-strip { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: .75rem; padding: .5rem; border-radius: 1.75rem; background: #fff; box-shadow: var(--soft); }
.dr-strip a { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: .875rem 1rem; border-radius: 1.25rem; }
.dr-strip a:hover { background: var(--t0); }
.dr-strip b { font-size: 24px; line-height: 1; font-weight: 700; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.dr-strip span { font-size: 12px; color: var(--muted); }

@container (min-width: 40rem) {
  .dr-head { grid-template-columns: minmax(0, 1fr) auto; }
  .dr-search { grid-area: 2 / 1 / 3 / 3; }
  .dr-body { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dr-map { grid-area: 2 / 1 / 3 / 3; }
  .dr-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container (min-width: 60rem) {
  .dr-head { grid-template-columns: 16rem minmax(0, 22rem) auto; justify-content: space-between; }
  .dr-search { grid-area: auto; }
  .dr-body { grid-template-columns: 15rem minmax(0, 1fr) 16rem; }
  .dr-map { grid-area: auto; }
  .dr-strip { grid-template-columns: 1.4fr repeat(5, minmax(0, 1fr)); }
}

.dash-widget[data-tone="solid"] .dr :is(.dr-cell, .dr-shop) { background-color: var(--solid); color: #fff; }
.dash-widget[data-tone="solid"] .dr .dr-cell span { color: #e2e8f0; }

@media (prefers-reduced-motion: reduce) { .dr * { transition: none !important; } }
'@

[IO.File]::WriteAllText((Join-Path $dir "DriftTop.tsx"), $tsx, $utf8)
[IO.File]::WriteAllText((Join-Path $dir "drift.css"), $css, $utf8)
Write-Host "Done: DriftTop.tsx and drift.css updated." -ForegroundColor Green