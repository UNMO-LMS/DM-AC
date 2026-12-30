# change3.ps1 - Slider: stock graphs fixed + project status slides (frontend only). Run from Code2, after change2.
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$dash = Join-Path $root "frontend\src\components\dashboard"
$drift = Join-Path $dash "DriftTop.tsx"
$card = Join-Path $dash "LowStockCard.tsx"
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---------- Step 0: checks ----------
if (-not (Test-Path $card)) { throw "LowStockCard.tsx not found. Run change2.ps1 first, from the Code2 folder." }
$code = [System.IO.File]::ReadAllText($drift)
$old = 'note={p.sub ?? ""}'
$new = 'note={p.sub ?? ""} pills={work.map((w) => ({ label: SHORT[w.p.label], value: w.value }))} kpis={figures}'
$patched = $code.Contains($new)
if (-not $patched -and -not $code.Contains($old)) { throw "DriftTop.tsx is different. Run change2.ps1 first." }

# ---------- Step 1: backup ----------
$backup = Join-Path $root ".change-backups\change3"
if (-not $patched) {
    New-Item -ItemType Directory -Force $backup | Out-Null
    Copy-Item $drift, $card $backup -Force
}

# ---------- Step 2: slider card ----------
$text = @'
import { useEffect, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { itemService } from "../../api/itemService";
import { Count } from "./DriftTop";
import MorphingPageDots from "./MorphingPageDots";
import "./lowStockCard.css";

const EVERY_MS = 3000;
const COLOR = "#8b5cf6";

type Low = { name: string; category: string; have: number; min: number };
type Point = { name: string; tick: string; value: number };
type Slide = { value: number; title: string; note: string; unit: string; chart: "line" | "bar"; data: Point[]; link?: { to: string; name: string } };
type Pill = { label: string; value: number };
type Figure = { title: string; value: number | string; trend?: { value: number; month?: string }[] };

function useLowItems() {
  const [rows, setRows] = useState<Low[] | null>(null);
  useEffect(() => {
    let live = true;
    itemService.getAllWithInventory().then((items) => {
      // same rule the dashboard uses to count low stock
      const low = items.flatMap((it) => {
        const raw = it as unknown as { isGroup?: boolean | number; status?: string };
        if (raw.isGroup || /^(archived|deleted|inactive)$/i.test(raw.status ?? "")) return [];
        const level = Number(it.minimum_stock_level ?? it.minStockOnHand ?? 0);
        const onHand = Number(it.inventory?.quantityOnHand ?? 0);
        const available = Number(it.inventory?.quantityAvailable ?? 0);
        const min = level > 0 ? level : 5;
        const have = level > 0 ? onHand : available;
        if (level > 0 ? have >= level : have > 5) return [];
        return [{ name: String(it.itemName || it.itemTitle || it.itemId || "-"), category: String(it.inventory_category || "No category"), have, min }];
      });
      if (live) setRows(low);
    }).catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, []);
  return rows;
}

const cut = (s: string) => (s.length > 9 ? `${s.slice(0, 8)}...` : s);

function buildSlides(total: number, note: string, rows: Low[]): Slide[] {
  const bands: [string, (r: number) => boolean][] = [
    ["Empty", (r) => r <= 0],
    ["<25%", (r) => r > 0 && r < 0.25],
    ["25-50%", (r) => r >= 0.25 && r < 0.5],
    ["50-75%", (r) => r >= 0.5 && r < 0.75],
    ["75%+", (r) => r >= 0.75],
  ];
  const level = bands.map(([tick, test]) => ({ tick, name: `${tick} of minimum`, value: rows.filter((r) => test(r.have / r.min)).length }));

  const groups = new Map<string, number>();
  rows.forEach((r) => groups.set(r.category, (groups.get(r.category) ?? 0) + 1));
  const categories = [...groups].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, value]) => ({ name, tick: cut(name), value }));

  const gaps = rows.map((r) => ({ name: r.name, gap: r.min - r.have })).sort((a, b) => b.gap - a.gap);
  const biggest = gaps.slice(0, 10).map((g, i) => ({ name: g.name, tick: `${i + 1}`, value: Math.round(g.gap) }));

  const first: Slide = { value: total, title: "items low on stock", note, unit: "items", chart: "line", data: level };
  if (!rows.length) return [{ ...first, data: [] }];
  return [
    first,
    { value: level[0].value, title: "items out of stock", note: "Low items by category", unit: "items", chart: "bar", data: categories },
    { value: Math.round(gaps.reduce((s, g) => s + g.gap, 0)), title: "units short of minimum", note: "Top 10 biggest shortfalls", unit: "units short", chart: "line", data: biggest },
  ];
}

const PAGES: Record<string, { to: string; name: string }> = {
  "Sales Orders": { to: "/sales-orders", name: "Sale orders" },
  "Purchase Orders": { to: "/purchase-orders", name: "Purchase orders" },
  "Open Jobs": { to: "/jobs", name: "Jobs" },
  "Total Quotations": { to: "/quotations", name: "Quotations" },
  "Total Customers": { to: "/customers", name: "Customers" },
};

/** Project status from the dashboard itself, so there is always a graph. */
function statusSlides(pills: Pill[], figures: Figure[]): Slide[] {
  const waiting: Slide = {
    value: pills.reduce((s, p) => s + p.value, 0), title: "things waiting", note: "Across the project", unit: "open", chart: "bar",
    data: pills.map((p) => ({ name: p.label, tick: cut(p.label.split(" ")[0]), value: p.value })),
  };
  const trends = figures.flatMap((f): Slide[] => {
    const link = PAGES[f.title];
    const points = f.trend ?? [];
    if (!link || points.length < 2) return [];
    return [{
      value: Number(f.value) || 0, title: f.title.toLowerCase(), note: "Monthly trend", unit: f.title.toLowerCase(), chart: "line", link,
      data: points.map((p, i) => ({ name: p.month || `Point ${i + 1}`, tick: p.month?.slice(0, 3) || `${i + 1}`, value: p.value })),
    }];
  });
  return [waiting, ...trends];
}

function Chart({ slide }: { slide: Slide }) {
  const axis = <XAxis dataKey="tick" interval={0} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#64748b" }} />;
  const grid = <CartesianGrid strokeDasharray="4 8" vertical={false} stroke="rgba(100,116,139,.3)" />;
  const tip = (
    <Tooltip cursor={{ stroke: "#94a3b8", strokeDasharray: "3 3", fill: "rgba(139,92,246,.08)" }}
      content={({ active, payload }) => {
        const d = active ? (payload?.[0]?.payload as Point | undefined) : undefined;
        return d ? <div className="ls-tip"><span>{d.name}</span><strong>{d.value.toLocaleString("en-GB")} {slide.unit}</strong></div> : null;
      }} />
  );
  const margin = { top: 8, right: 14, bottom: 0, left: 14 };
  return (
    <ResponsiveContainer width="100%" height="100%">
      {slide.chart === "line" ? (
        <AreaChart data={slide.data} margin={margin}>
          {grid}{axis}{tip}
          <Area type="monotone" dataKey="value" stroke={COLOR} strokeWidth={2.5} fill={COLOR} fillOpacity={0.12} dot={{ r: 3, fill: COLOR }} animationDuration={900} />
        </AreaChart>
      ) : (
        <BarChart data={slide.data} margin={margin}>
          {grid}{axis}{tip}
          <Bar dataKey="value" fill={COLOR} radius={[6, 6, 0, 0]} maxBarSize={36} animationDuration={900} />
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}

const rise = (delay: number) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.35 } });

type Props = {
  value: number; percent: number; note: string; to: string; className: string; style: CSSProperties;
  pills: Pill[]; kpis: Figure[];
  go: ReactNode; onOpen: (e: MouseEvent<HTMLAnchorElement>) => void;
};

export function LowStockCard({ value, percent, note, to, className, style, pills, kpis, go, onOpen }: Props) {
  const rows = useLowItems();
  const [stock, ...more] = buildSlides(value, note, rows ?? []);
  const status = statusSlides(pills, kpis);
  // until the item list gives a stock graph, show pending work under the stock count
  if (!stock.data.length) Object.assign(stock, { data: status[0].data, chart: "bar", unit: "open", note: "Graph: pending work" });
  const slides = [stock, ...more, ...status];
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);
  const current = Math.min(page, slides.length - 1);
  const slide = slides[current];
  const count = slides.length;

  // restarts after every change, so a clicked dot also gets the full 3 seconds
  useEffect(() => {
    if (paused || count < 2) return;
    const id = window.setTimeout(() => setPage((current + 1) % count), EVERY_MS);
    return () => window.clearTimeout(id);
  }, [current, paused, count]);

  return (
    <div className={`${className} ls-card`} style={style}>
      {!slide.link && <em>{percent}%</em>}
      <Link to={slide.link?.to ?? to} onClick={slide.link ? undefined : onOpen} className="ls-body">
        <div className="ls-chart" key={`chart-${current}`} onPointerEnter={(e) => { if (e.pointerType === "mouse") setPaused(true); }} onPointerLeave={() => setPaused(false)}>
          {slide.data.length > 0 ? <Chart slide={slide} /> : <p>Loading chart...</p>}
        </div>
        <div className="ls-text" key={`text-${current}`}>
          <motion.b {...rise(0)}><Count value={slide.value} /></motion.b>
          <motion.span {...rise(0.08)}>{slide.title}</motion.span>
          <motion.small {...rise(0.16)}>{slide.note}</motion.small>
        </div>
        <span className="dr-go">{slide.link?.name ?? go}</span>
      </Link>
      {count > 1 && <MorphingPageDots total={count} page={current} onChange={setPage} />}
    </div>
  );
}
'@
[System.IO.File]::WriteAllText($card, $text + "`n", $utf8)
Write-Host "Step 2 done: LowStockCard.tsx" -ForegroundColor Green

# ---------- Step 3: give the card the dashboard status data ----------
if (-not $patched) { [System.IO.File]::WriteAllText($drift, $code.Replace($old, $new), $utf8) }
Write-Host "Step 3 done: DriftTop.tsx" -ForegroundColor Green
Write-Host "Finished. Refresh the dashboard with Ctrl+F5." -ForegroundColor Cyan