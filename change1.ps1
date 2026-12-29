# change8.ps1 - Top aur Bottom dashboard: alag layouts, alag edit (pencil). Frontend only, change7 ke baad
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root 'frontend/src/components/dashboard'
$pagePath = Join-Path $root 'frontend/src/pages/dashboard/DashboardOverview.tsx'
if (-not (Test-Path (Join-Path $dir 'boardThemes.css'))) { throw 'Pehle change7.ps1 chalayein, aur change8.ps1 ko Code2 mein rakhein.' }
function Read-Text($p) { [IO.File]::ReadAllText($p).Replace("`r`n", "`n") }

$page = Read-Text $pagePath
if ($page.Contains('dash-hello')) { Write-Host 'change8 pehle se laga hua hai.'; return }

$board = @'
import React, { createContext, useContext, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { Check, ChevronLeft, ChevronRight, EyeOff, MoveHorizontal, Pencil, Plus, RotateCcw, Shuffle, Wand2 } from "lucide-react";
import "./dashboardBoard.css";
import "./softTheme.css";
import "./boardThemes.css";

const KEY = "ampra.dashboard.zones.v1";
const NAMES: Record<string, string> = {
  hello: "Hello card", shop: "Shop floor", attention: "Needs attention", kpis: "Key numbers", ordervalue: "Order value", waves: "Orders and quotations",
  revenue: "Business trend", sales: "Sales insight", flow: "Sales vs purchases", customers: "Sales by customer", season: "Seasonality",
  quotes: "Status overview", invoices: "Money owed", jobs: "Jobs", due: "Due soon", machines: "Machines", clock: "Clock-ins",
  team: "Employees", messages: "Messages", activity: "Recent activity", tasks: "Tasks", po: "PO review", arriving: "Arriving",
  gate: "Reorder gate", stock: "Stock", currency: "Currency", heatmap: "Activity heatmap", reveal: "Reveal cards", feedback: "Customer feedback",
};
const ALL = Object.keys(NAMES);
const TOP = ["hello", "shop", "attention", "kpis"];

const PALETTES = [
  { name: "Lavender", tints: ["#eef2ff", "#f5f3ff", "#eff6ff", "#fdf4ff"], accent: "#818cf8" },
  { name: "Mint", tints: ["#ecfdf5", "#f0fdfa", "#f7fee7", "#ecfeff"], accent: "#34d399" },
  { name: "Peach", tints: ["#fff7ed", "#fffbeb", "#fff1f2", "#fefce8"], accent: "#fb923c" },
  { name: "Sky", tints: ["#f0f9ff", "#ecfeff", "#eff6ff", "#f8fafc"], accent: "#38bdf8" },
  { name: "Rose", tints: ["#fff1f2", "#fdf2f8", "#faf5ff", "#fff7ed"], accent: "#fb7185" },
  { name: "Mixed", tints: ["#eef2ff", "#ecfdf5", "#fffbeb", "#fdf2f8"], accent: "#a78bfa" },
  { name: "White", tints: ["#ffffff", "#ffffff", "#ffffff", "#ffffff"], accent: "#cbd5e1" },
];

type Zone = "top" | "bottom";
type Item = [string, number];
type Template = { id: string; name: string; palette: number; rows: number[][]; wide: string[]; first: string[]; fixed?: Item[] };

const top = (id: string, name: string, palette: number, fixed: Item[]): Template =>
  ({ id, name, palette, fixed, rows: [[6, 6]], wide: ["attention", "kpis"], first: [] });
const BIG = ["attention", "kpis", "gate", "stock", "heatmap", "reveal", "feedback", "hello"];

const TEMPLATES: Record<Zone, Template[]> = {
  top: [
    top("stacked", "Stacked", 0, [["hello", 12], ["shop", 12], ["attention", 12], ["kpis", 12]]),
    top("split", "Side by side", 3, [["hello", 4], ["shop", 8], ["attention", 12], ["kpis", 12]]),
    top("mirror", "Shop first", 1, [["shop", 8], ["hello", 4], ["kpis", 12], ["attention", 12]]),
    top("halves", "Halves", 5, [["hello", 6], ["shop", 6], ["attention", 12], ["kpis", 12]]),
    top("alerts", "Alerts first", 2, [["hello", 12], ["attention", 8], ["shop", 4], ["kpis", 12]]),
  ],
  bottom: [
    { id: "classic", name: "Classic", palette: 6, rows: [[6, 6]], wide: [...BIG, "currency", "flow"], first: [] },
    { id: "columns", name: "Three columns", palette: 0, rows: [[4, 4, 4]], wide: ["heatmap", "gate", "hello"], first: ["ordervalue", "jobs", "activity"] },
    { id: "sidebar", name: "Main and side", palette: 3, rows: [[8, 4], [8, 4], [4, 8]], wide: ["feedback", "hello"], first: ["flow", "due", "revenue"] },
    { id: "mosaic", name: "Mosaic", palette: 5, rows: [[7, 5], [4, 4, 4], [5, 7], [6, 6]], wide: ["feedback", "hello"], first: ["ordervalue", "customers", "season"] },
    { id: "compact", name: "Compact", palette: 1, rows: [[3, 3, 3, 3], [6, 3, 3], [3, 3, 6]], wide: ["heatmap", "hello"], first: ["clock", "team", "machines", "po", "jobs"] },
    { id: "story", name: "Showcase", palette: 4, rows: [[6, 6], [12], [4, 8], [8, 4]], wide: ["flow", "heatmap", "hello"], first: ["flow", "customers", "season", "waves"] },
  ],
};

function pack(ids: string[], t: Template): Item[] {
  const out: Item[] = (t.fixed ?? []).filter(([id]) => ids.includes(id)).map(([id, s]): Item => [id, s]);
  const used = out.map(([id]) => id);
  const queue = [...t.first.filter((id) => ids.includes(id)), ...ALL.filter((id) => ids.includes(id) && !t.first.includes(id))].filter((id) => !used.includes(id));
  let row = 0;
  while (queue.length) {
    const id = queue.shift()!;
    if (t.wide.includes(id)) { out.push([id, 12]); continue; }
    const widths = t.rows[row++ % t.rows.length];
    const group = [id];
    while (group.length < widths.length) {
      const next = queue.findIndex((x) => !t.wide.includes(x));
      if (next < 0) break;
      group.push(queue.splice(next, 1)[0]);
    }
    group.forEach((x, i) => out.push([x, group.length === widths.length ? widths[i] : 12 / group.length]));
  }
  return out;
}

type Mode = "auto" | "single" | "random";
type Config = { template: string; items: Item[]; palette: number; mode: Mode; seed: number; cards: Record<string, string> };
type Saved = Record<Zone, Config>;

function fresh(zone: Zone, ids: string[]): Config {
  const t = TEMPLATES[zone][0];
  return { template: t.id, items: pack(ids, t), palette: t.palette, mode: "auto", seed: 1, cards: {} };
}
function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s?.top?.items && s?.bottom?.items) return s;
  } catch { /* storage blocked or bad data */ }
  return { top: fresh("top", TOP), bottom: fresh("bottom", ALL.filter((id) => !TOP.includes(id))) };
}

type Board = {
  saved: Saved;
  editing: Zone | null;
  swap: (zone: Zone, a: string, b: string) => void;
  change: (zone: Zone, next: Partial<Config>) => void;
};
const BoardContext = createContext<Board | null>(null);

export function DashboardBoard({ children }: { children: React.ReactNode }) {
  const [saved, setSaved] = useState(load);
  const [editing, setEditing] = useState<Zone | null>(null);

  const store = (next: Saved) => {
    setSaved(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  const change = (zone: Zone, next: Partial<Config>) => store({ ...saved, [zone]: { ...saved[zone], ...next } });
  const swap = (zone: Zone, a: string, b: string) => {
    const items = saved[zone].items;
    const i = items.findIndex(([id]) => id === a);
    const j = items.findIndex(([id]) => id === b);
    if (i < 0 || j < 0 || i === j) return;
    const next = items.map(([id, s]): Item => [id, s]);
    next[i][0] = b;
    next[j][0] = a;
    change(zone, { items: next });
  };
  // Card ko ek zone mein lao aur doosre se hata do
  const add = (zone: Zone, ids: string[]) => {
    const other: Zone = zone === "top" ? "bottom" : "top";
    const mine = saved[zone];
    const fresh = ids.filter((id) => !mine.items.some(([x]) => x === id));
    store({
      ...saved,
      [zone]: { ...mine, items: [...mine.items, ...fresh.map((id): Item => [id, id === "attention" || id === "kpis" ? 12 : 6])] },
      [other]: { ...saved[other], items: saved[other].items.filter(([x]) => !ids.includes(x)) },
    });
  };

  const header = (zone: Zone) => {
    const config = saved[zone];
    const template = TEMPLATES[zone].find((t) => t.id === config.template) ?? TEMPLATES[zone][0];
    const open = editing === zone;
    const mine = config.items.map(([id]) => id);
    const other = saved[zone === "top" ? "bottom" : "top"].items.map(([id]) => id);
    const home = ALL.filter((id) => (zone === "top" ? TOP.includes(id) : !TOP.includes(id)) && !other.includes(id));
    const title = zone === "top" ? "Top dashboard" : "Bottom dashboard";
    return (
      <div className="dash-zone" style={{ order: zone === "top" ? 0 : 1000 }}>
        <div className="dash-zone-head">
          <span>{title}</span>
          <button type="button" aria-expanded={open} aria-label={`Edit ${title}`} title={`Edit ${title}`} onClick={() => setEditing(open ? null : zone)}>
            {open ? <Check size={15} /> : <Pencil size={15} />}
          </button>
        </div>
        {open && (
          <motion.div className="dash-panel" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="dash-row">
              <b>Layout</b>
              {TEMPLATES[zone].map((t) => (
                <button key={t.id} type="button" aria-pressed={t === template} onClick={() => change(zone, { template: t.id, items: pack(mine, t), palette: t.palette, cards: {} })}>{t.name}</button>
              ))}
            </div>
            <div className="dash-row">
              <b>Colors</b>
              {PALETTES.map((p, i) => (
                <button key={p.name} type="button" aria-pressed={i === config.palette} onClick={() => change(zone, { palette: i, cards: {} })}>
                  <i style={{ background: `linear-gradient(135deg, ${p.accent} 50%, ${p.tints[1]} 50%)` }} /> {p.name}
                </button>
              ))}
            </div>
            <div className="dash-row">
              <b>Fill</b>
              <button type="button" aria-pressed={config.mode === "auto"} onClick={() => change(zone, { mode: "auto", cards: {} })}><Wand2 size={12} /> Auto color</button>
              <button type="button" aria-pressed={config.mode === "single"} onClick={() => change(zone, { mode: "single", cards: {} })}>Same on all</button>
              <button type="button" aria-pressed={config.mode === "random"} onClick={() => change(zone, { mode: "random", seed: 1 + Math.floor(Math.random() * 996), cards: {} })}><Shuffle size={12} /> Random</button>
              <button type="button" onClick={() => change(zone, { palette: template.palette, mode: "auto", cards: {} })}>Default colors</button>
            </div>
            <div className="dash-row">
              <b>Cards</b>
              <button type="button" onClick={() => add(zone, home)}><Plus size={12} /> Show all</button>
              <button type="button" onClick={() => change(zone, { items: pack(mine, template) })}><Wand2 size={12} /> Auto align</button>
              <button type="button" onClick={() => change(zone, { items: pack(home, template), palette: template.palette, mode: "auto", cards: {} })}><RotateCcw size={12} /> Reset layout</button>
              {ALL.filter((id) => !mine.includes(id)).map((id) => (
                <button key={id} type="button" className="dash-add" title={other.includes(id) ? "Move here from the other dashboard" : "Add"} onClick={() => add(zone, [id])}><Plus size={12} /> {NAMES[id]}</button>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    );
  };

  return (
    <BoardContext.Provider value={{ saved, editing, swap, change }}>
      <MotionConfig reducedMotion="user">
        <div className="dash-board">
          {header("top")}
          {header("bottom")}
          {children}
        </div>
      </MotionConfig>
    </BoardContext.Provider>
  );
}

export function DashWidget({ id, children }: { id: string; span: 3 | 4 | 6 | 12; children: React.ReactNode }) {
  const board = useContext(BoardContext);
  const [over, setOver] = useState(false);
  const [dragging, setDragging] = useState(false);
  if (!board) return <>{children}</>;
  const { saved, swap, change } = board;
  const zone: Zone | null = saved.top.items.some(([x]) => x === id) ? "top" : saved.bottom.items.some(([x]) => x === id) ? "bottom" : null;
  if (!zone) return null;
  const config = saved[zone];
  const items = config.items;
  const index = items.findIndex(([x]) => x === id);
  const editing = board.editing === zone;
  const palette = PALETTES[config.palette] ?? PALETTES[0];
  const own = config.cards[id];
  const at = config.mode === "single" ? 0 : config.mode === "random" ? (ALL.indexOf(id) + 1) * config.seed : index;
  const style = {
    order: (zone === "top" ? 1 : 1001) + index,
    "--card": own ? `color-mix(in srgb, ${own} 16%, white)` : palette.tints[(at % 997) % palette.tints.length],
    "--accent": own ?? palette.accent,
    "--t0": palette.tints[0], "--t1": palette.tints[1], "--t2": palette.tints[2], "--t3": palette.tints[3],
  } as React.ComponentProps<typeof motion.div>["style"];

  const step = (dir: -1 | 1) => {
    let i = index + dir;
    while (items[i] && !document.querySelector(`[data-wid="${items[i][0]}"]`)) i += dir;
    if (items[i]) swap(zone, id, items[i][0]);
  };
  const resize = () => {
    const sizes = [3, 4, 6, 8, 12];
    change(zone, { items: items.map(([x, s]): Item => [x, x === id ? sizes.find((n) => n > s) ?? 3 : s]) });
  };

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", visualDuration: 0.35, bounce: 0.12 }}
      className={`dash-widget span-${items[index][1]}${editing ? " is-edit" : ""}${over ? " is-over" : ""}${dragging ? " is-dragging" : ""}`}
      style={style}
      data-wid={id}
      data-tpl={config.template}
      data-plain={palette.name === "White" ? "yes" : "no"}
    >
      <div
        className="dash-widget-drag"
        draggable={editing}
        onDragStart={(e) => { e.dataTransfer.setData("text/plain", id); setDragging(true); }}
        onDragEnd={() => setDragging(false)}
        onDragOver={(e) => { if (editing) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); swap(zone, e.dataTransfer.getData("text/plain"), id); }}
      >
        {editing && (
          <div className="dash-widget-tools">
            <button type="button" aria-label="Move earlier" onClick={() => step(-1)}><ChevronLeft size={14} /></button>
            <button type="button" aria-label="Move later" onClick={() => step(1)}><ChevronRight size={14} /></button>
            <button type="button" aria-label="Change width" title="Change width" onClick={resize}><MoveHorizontal size={14} /></button>
            <input type="color" aria-label="Card color" title="Card color" defaultValue="#818cf8" onChange={(e) => change(zone, { cards: { ...config.cards, [id]: e.target.value } })} />
            <button type="button" aria-label="Hide card" title="Hide card" onClick={() => change(zone, { items: items.filter(([x]) => x !== id) })}><EyeOff size={14} /></button>
          </div>
        )}
        <div className="dash-widget-body" inert={editing}>{children}</div>
      </div>
    </motion.div>
  );
}
'@

$css = @'
@media (min-width: 1024px) {
  .dash-soft .dash-widget.span-5 { grid-column: span 5; }
  .dash-soft .dash-widget.span-7 { grid-column: span 7; }
}
.dash-soft .dash-widget { --accent: #cbd5e1; --radius: 1rem; }
.dash-soft .dash-widget-body > section:not(.rg-gate),
.dash-soft .dash-widget-body > div:not(.grid):not(.dash-hello):not(:has(> section)),
.dash-soft .dash-widget-body > div > section:not(.rg-gate),
.dash-soft .dash-widget[data-wid="kpis"] .dash-widget-body .grid > a {
  height: 100%; background: var(--card) !important; border-radius: var(--radius) !important;
  border: 1px solid color-mix(in srgb, var(--accent) 35%, white); border-top: 3px solid var(--accent);
}
.dash-soft .dash-widget[data-wid="attention"] .dash-widget-body > section { padding: .9rem; }
.dash-soft .dash-widget[data-wid="attention"][data-plain="no"] a:nth-child(4n+1) { background: var(--t0) !important; }
.dash-soft .dash-widget[data-wid="attention"][data-plain="no"] a:nth-child(4n+2) { background: var(--t1) !important; }
.dash-soft .dash-widget[data-wid="attention"][data-plain="no"] a:nth-child(4n+3) { background: var(--t2) !important; }
.dash-soft .dash-widget[data-wid="attention"][data-plain="no"] a:nth-child(4n+4) { background: var(--t3) !important; }
.dash-soft .dash-widget .dash-hello { height: 100%; align-content: center; background: var(--card); border: 1px solid color-mix(in srgb, var(--accent) 40%, white); border-radius: var(--radius); }
.dash-soft .dash-widget .dash-hello::before { background: var(--accent); opacity: .35; }

.dash-soft .dash-widget[data-tpl="columns"] { --radius: 1.5rem; }
.dash-soft .dash-widget:is([data-tpl="sidebar"], [data-tpl="split"]) { --radius: .5rem; }
.dash-soft .dash-widget:is([data-tpl="mosaic"], [data-tpl="halves"]) { --radius: 1.75rem; }
.dash-soft .dash-widget[data-tpl="compact"] { --radius: .75rem; }
.dash-soft .dash-widget[data-tpl="story"] { --radius: 1.25rem; }
.dash-soft .dash-widget[data-tpl="sidebar"] .dash-widget-body > section:not(.rg-gate) { border-top-width: 1px; border-left: 4px solid var(--accent); }

.dash-zone { grid-column: 1 / -1; min-width: 0; }
.dash-zone-head { display: flex; align-items: center; gap: .6rem; font-size: .75rem; font-weight: 600; color: #64748b; }
.dash-zone-head::after { content: ""; flex: 1; height: 1px; background: #e2e8f0; order: 1; }
.dash-zone-head button { order: 2; display: grid; place-items: center; width: 2rem; height: 2rem; border: 1px solid #e2e8f0; border-radius: 999px; background: #fff; color: #475569; }
.dash-zone-head button:hover, .dash-zone-head button[aria-expanded="true"] { background: #eef2ff; border-color: #a5b4fc; color: #3730a3; }
.dash-zone .dash-panel { margin: .6rem 0 0; }

.dash-soft .dash-widget-drag { transition: transform .2s ease, opacity .2s ease, outline-color .2s ease; }
.dash-soft .dash-widget.is-edit .dash-widget-drag { cursor: grab; border-radius: 1rem; outline: 2px dashed #cbd5e1; outline-offset: 4px; }
.dash-soft .dash-widget.is-edit .dash-widget-body { pointer-events: none; user-select: none; }
.dash-soft .dash-widget.is-dragging .dash-widget-drag { opacity: .45; transform: scale(.97); }
.dash-soft .dash-widget.is-over .dash-widget-drag { outline: 3px solid var(--accent); transform: scale(1.015); }
.dash-widget-tools input[type="color"] { width: 18px; height: 18px; padding: 0; border: 0; background: none; cursor: pointer; }
.dash-panel { display: grid; gap: .5rem; padding: .75rem; border: 1px solid #e2e8f0; border-radius: 1rem; background: #fff; font-size: .75rem; }
.dash-row { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
.dash-row b { width: 3.5rem; color: #475569; }
.dash-row button { display: inline-flex; align-items: center; gap: .3rem; padding: .3rem .7rem; border: 1px solid #e2e8f0; border-radius: 999px; background: #fff; color: #334155; }
.dash-row button[aria-pressed="true"] { border-color: #6366f1; background: #eef2ff; }
.dash-row button.dash-add { border-style: dashed; }
.dash-row i { width: .8rem; height: .8rem; border-radius: 999px; }
'@

# Hello Admin card ko Top dashboard ka widget banana
$open = '<div className="flex flex-wrap items-start justify-between gap-3">'
$a = $page.IndexOf($open)
$b = $page.IndexOf('<DashboardBoard>')
if ($a -lt 0 -or $b -lt $a) { throw 'Page anchor nahi mila. Koi file change nahi hui.' }
$hello = $page.Substring($a, $b - $a).TrimEnd().Replace($open, '<div className="dash-hello flex flex-wrap items-start justify-between gap-3">')
$page = $page.Remove($a, $b - $a)
$page = $page.Replace("<DashboardBoard>`n", "<DashboardBoard>`n<DashWidget id=`"hello`" span={12}>`n        $hello`n</DashWidget>`n")

# Purani banner CSS ab .dash-hello par lage
$pattern = '(\.dash-page-root(?:\.dash-soft)?) > div:first-child'
$out = @{}
foreach ($f in 'dashboardBoard.css', 'softTheme.css') {
  $p = Join-Path $dir $f
  $out[$p] = [regex]::Replace((Read-Text $p), $pattern, '$1 .dash-hello')
}
$out[(Join-Path $dir 'DashboardBoard.tsx')] = $board
$out[(Join-Path $dir 'boardThemes.css')] = $css
$out[$pagePath] = $page
foreach ($k in $out.Keys) { [IO.File]::WriteAllText($k, $out[$k], $utf8) }
Write-Host 'change8 lag gaya: Top aur Bottom dashboard, dono ka apna pencil.'