# change7.ps1 - 6 distinct layouts with every card, Auto align, Show all, color themes (frontend only, after change6)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root 'frontend/src/components/dashboard'
$pagePath = Join-Path $root 'frontend/src/pages/dashboard/DashboardOverview.tsx'
if (-not (Test-Path (Join-Path $dir 'softTheme.css'))) { throw 'Pehle change6.ps1 chalayein, aur change7.ps1 ko Code2 mein rakhein.' }
if (Test-Path (Join-Path $dir 'boardThemes.css')) { Write-Host 'change7 pehle se laga hua hai.'; return }
function Read-Text($p) { [IO.File]::ReadAllText($p).Replace("`r`n", "`n") }

$board = @'
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { ChevronLeft, ChevronRight, EyeOff, LayoutGrid, MoveHorizontal, Plus, RotateCcw, Shuffle, Wand2 } from "lucide-react";
import "./dashboardBoard.css";
import "./softTheme.css";
import "./boardThemes.css";

const KEY = "ampra.dashboard.templates.v2";
const NAMES: Record<string, string> = {
  shop: "Shop floor", attention: "Needs attention", kpis: "Key numbers", ordervalue: "Order value", waves: "Orders and quotations",
  revenue: "Business trend", sales: "Sales insight", flow: "Sales vs purchases", customers: "Sales by customer", season: "Seasonality",
  quotes: "Status overview", invoices: "Money owed", jobs: "Jobs", due: "Due soon", machines: "Machines", clock: "Clock-ins",
  team: "Employees", messages: "Messages", activity: "Recent activity", tasks: "Tasks", po: "PO review", arriving: "Arriving",
  gate: "Reorder gate", stock: "Stock", currency: "Currency", heatmap: "Activity heatmap", reveal: "Reveal cards", feedback: "Customer feedback",
};
const ALL = Object.keys(NAMES);

const PALETTES = [
  { name: "Lavender", tints: ["#eef2ff", "#f5f3ff", "#eff6ff", "#fdf4ff"], accent: "#818cf8" },
  { name: "Mint", tints: ["#ecfdf5", "#f0fdfa", "#f7fee7", "#ecfeff"], accent: "#34d399" },
  { name: "Peach", tints: ["#fff7ed", "#fffbeb", "#fff1f2", "#fefce8"], accent: "#fb923c" },
  { name: "Sky", tints: ["#f0f9ff", "#ecfeff", "#eff6ff", "#f8fafc"], accent: "#38bdf8" },
  { name: "Rose", tints: ["#fff1f2", "#fdf2f8", "#faf5ff", "#fff7ed"], accent: "#fb7185" },
  { name: "Mixed", tints: ["#eef2ff", "#ecfdf5", "#fffbeb", "#fdf2f8"], accent: "#a78bfa" },
  { name: "White", tints: ["#ffffff", "#ffffff", "#ffffff", "#ffffff"], accent: "#cbd5e1" },
];

type Item = [string, number];
type Template = { id: string; name: string; palette: number; rows: number[][]; wide: string[]; first: string[] };
const BIG = ["attention", "kpis", "gate", "stock", "heatmap", "reveal", "feedback"];
const TEMPLATES: Template[] = [
  { id: "classic", name: "Classic", palette: 6, rows: [[6, 6]], wide: [...BIG, "shop", "currency", "flow"], first: ["shop", "attention", "kpis"] },
  { id: "columns", name: "Three columns", palette: 0, rows: [[4, 4, 4]], wide: ["shop", "attention", "heatmap", "gate"], first: ["shop", "attention", "ordervalue", "jobs", "activity"] },
  { id: "sidebar", name: "Main and side", palette: 3, rows: [[8, 4], [8, 4], [4, 8]], wide: ["shop", "kpis", "feedback"], first: ["shop", "kpis", "flow", "due", "revenue", "attention"] },
  { id: "mosaic", name: "Mosaic", palette: 5, rows: [[7, 5], [4, 4, 4], [5, 7], [6, 6]], wide: ["attention", "kpis", "feedback"], first: ["ordervalue", "shop", "attention", "customers", "season"] },
  { id: "compact", name: "Compact", palette: 1, rows: [[3, 3, 3, 3], [6, 3, 3], [3, 3, 6]], wide: ["attention", "heatmap"], first: ["attention", "clock", "team", "machines", "po", "jobs"] },
  { id: "story", name: "Showcase", palette: 4, rows: [[6, 6], [12], [4, 8], [8, 4]], wide: ["shop", "flow", "attention", "heatmap"], first: ["flow", "customers", "season", "shop", "waves"] },
];

/** Har row poori 12 columns bharti hai, is liye khali jagah nahi rehti */
function pack(ids: string[], t: Template): Item[] {
  const sequence = [...t.first.filter((id) => ids.includes(id)), ...ALL.filter((id) => ids.includes(id) && !t.first.includes(id))];
  const out: Item[] = [];
  const queue = [...sequence];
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
type Prefs = { items?: Item[]; palette?: number; mode?: Mode; seed?: number; cards?: Record<string, string> };
type Saved = { active: string; prefs: Record<string, Prefs> };
function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s && typeof s.active === "string" && s.prefs) return s;
  } catch { /* storage blocked or bad data */ }
  return { active: "classic", prefs: {} };
}

type Board = {
  items: Item[];
  editing: boolean;
  colorOf: (id: string) => string;
  swap: (a: string, b: string) => void;
  step: (id: string, dir: -1 | 1) => void;
  resize: (id: string) => void;
  hide: (id: string) => void;
  paint: (id: string, color: string) => void;
};
const BoardContext = createContext<Board | null>(null);

export function DashboardBoard({ children }: { children: React.ReactNode }) {
  const [saved, setSaved] = useState(load);
  const [editing, setEditing] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const template = TEMPLATES.find((t) => t.id === saved.active) ?? TEMPLATES[0];
  const prefs = saved.prefs[template.id] ?? {};
  const items = (prefs.items ?? pack(ALL, template)).filter(([id]) => id in NAMES);
  const palette = PALETTES[prefs.palette ?? template.palette] ?? PALETTES[0];
  const mode = prefs.mode ?? "auto";

  // Hello Admin card aur attention tiles bhi theme ke rang lein
  useEffect(() => {
    const page = anchor.current?.parentElement;
    if (!page) return;
    palette.tints.forEach((c, i) => page.style.setProperty(`--t${i}`, c));
    page.style.setProperty("--accent", palette.accent);
    page.dataset.template = template.id;
    page.dataset.plain = palette.name === "White" ? "yes" : "no";
  }, [palette, template.id]);

  const store = (next: Saved) => {
    setSaved(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  const update = (change: Prefs) => store({ ...saved, prefs: { ...saved.prefs, [template.id]: { ...prefs, ...change } } });

  const colorOf = (id: string) => {
    const own = prefs.cards?.[id];
    if (own) return `color-mix(in srgb, ${own} 16%, white)`;
    if (mode === "single") return palette.tints[0];
    const at = mode === "random" ? (ALL.indexOf(id) + 1) * (prefs.seed ?? 1) : items.findIndex(([x]) => x === id);
    return palette.tints[Math.abs(at % 997) % palette.tints.length];
  };
  // Cards apni jagah badalte hain, slot ki width wahi rehti hai
  const swap = (a: string, b: string) => {
    const i = items.findIndex(([id]) => id === a);
    const j = items.findIndex(([id]) => id === b);
    if (i < 0 || j < 0 || i === j) return;
    const next = items.map(([id, s]): Item => [id, s]);
    next[i][0] = b;
    next[j][0] = a;
    update({ items: next });
  };
  const step = (id: string, dir: -1 | 1) => {
    let i = items.findIndex(([x]) => x === id) + dir;
    while (items[i] && !document.querySelector(`[data-wid="${items[i][0]}"]`)) i += dir;
    if (items[i]) swap(id, items[i][0]);
  };
  const resize = (id: string) => {
    const sizes = [3, 4, 6, 8, 12];
    update({ items: items.map(([x, s]): Item => [x, x === id ? sizes.find((n) => n > s) ?? 3 : s]) });
  };
  const hide = (id: string) => update({ items: items.filter(([x]) => x !== id) });
  const paint = (id: string, color: string) => update({ cards: { ...prefs.cards, [id]: color } });
  const hidden = ALL.filter((id) => !items.some(([x]) => x === id));
  const autoAlign = () => update({ items: pack(items.map(([id]) => id), template) });
  const showAll = () => update({ items: pack(ALL, template) });
  const reset = () => update({ items: undefined });

  return (
    <BoardContext.Provider value={{ items, editing, colorOf, swap, step, resize, hide, paint }}>
      <MotionConfig reducedMotion="user">
        <div ref={anchor} className="dash-board-bar">
          <div className="dash-templates" role="group" aria-label="Layout template">
            {TEMPLATES.map((t) => (
              <button key={t.id} type="button" className="dash-template" aria-pressed={t.id === template.id} onClick={() => store({ ...saved, active: t.id })}>
                {t.id === template.id && <motion.span layoutId="dash-template-pill" className="dash-template-pill" />}
                <span>{t.name}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={autoAlign}><Wand2 size={14} /> Auto align</button>
          <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>
            <LayoutGrid size={14} /> {editing ? "Done" : "Customize"}
          </button>
        </div>
        {editing && (
          <motion.div className="dash-panel" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="dash-row">
              <b>Colors</b>
              {PALETTES.map((p, i) => (
                <button key={p.name} type="button" aria-pressed={p === palette} onClick={() => update({ palette: i, cards: {} })}>
                  <i style={{ background: `linear-gradient(135deg, ${p.accent} 50%, ${p.tints[1]} 50%)` }} /> {p.name}
                </button>
              ))}
            </div>
            <div className="dash-row">
              <b>Fill</b>
              <button type="button" aria-pressed={mode === "auto"} onClick={() => update({ mode: "auto", cards: {} })}><Wand2 size={12} /> Auto color</button>
              <button type="button" aria-pressed={mode === "single"} onClick={() => update({ mode: "single", cards: {} })}>Same on all</button>
              <button type="button" aria-pressed={mode === "random"} onClick={() => update({ mode: "random", seed: 1 + Math.floor(Math.random() * 996), cards: {} })}><Shuffle size={12} /> Random</button>
              <button type="button" onClick={() => update({ palette: undefined, mode: undefined, cards: {} })}>Default colors</button>
            </div>
            <div className="dash-row">
              <b>Cards</b>
              <button type="button" onClick={showAll}><Plus size={12} /> Show all</button>
              <button type="button" onClick={autoAlign}><Wand2 size={12} /> Auto align</button>
              <button type="button" onClick={reset}><RotateCcw size={12} /> Reset layout</button>
              {hidden.map((id) => (
                <button key={id} type="button" className="dash-add" onClick={() => update({ items: [...items, [id, 6]] })}><Plus size={12} /> {NAMES[id]}</button>
              ))}
            </div>
          </motion.div>
        )}
        <div className={`dash-board${editing ? " is-editing" : ""}`}>{children}</div>
      </MotionConfig>
    </BoardContext.Provider>
  );
}

export function DashWidget({ id, children }: { id: string; span: 3 | 4 | 6 | 12; children: React.ReactNode }) {
  const board = useContext(BoardContext);
  const [over, setOver] = useState(false);
  const [dragging, setDragging] = useState(false);
  if (!board) return <>{children}</>;
  const { items, editing, colorOf, swap, step, resize, hide, paint } = board;
  const index = items.findIndex(([x]) => x === id);
  if (index < 0) return null;

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", visualDuration: 0.35, bounce: 0.12 }}
      className={`dash-widget span-${items[index][1]}${over ? " is-over" : ""}${dragging ? " is-dragging" : ""}`}
      style={{ order: index, "--card": colorOf(id) } as React.ComponentProps<typeof motion.div>["style"]}
      data-wid={id}
    >
      <div
        className="dash-widget-drag"
        draggable={editing}
        onDragStart={(e) => { e.dataTransfer.setData("text/plain", id); setDragging(true); }}
        onDragEnd={() => setDragging(false)}
        onDragOver={(e) => { if (editing) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); swap(e.dataTransfer.getData("text/plain"), id); }}
      >
        {editing && (
          <div className="dash-widget-tools">
            <button type="button" aria-label="Move earlier" onClick={() => step(id, -1)}><ChevronLeft size={14} /></button>
            <button type="button" aria-label="Move later" onClick={() => step(id, 1)}><ChevronRight size={14} /></button>
            <button type="button" aria-label="Change width" title="Change width" onClick={() => resize(id)}><MoveHorizontal size={14} /></button>
            <input type="color" aria-label="Card color" title="Card color" defaultValue="#818cf8" onChange={(e) => paint(id, e.target.value)} />
            <button type="button" aria-label="Hide card" title="Hide card" onClick={() => hide(id)}><EyeOff size={14} /></button>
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
.dash-soft { --accent: #cbd5e1; --radius: 1rem; }
.dash-soft .dash-widget-body > section:not(.rg-gate),
.dash-soft .dash-widget-body > div:not(.grid):not(:has(> section)),
.dash-soft .dash-widget-body > div > section:not(.rg-gate),
.dash-soft .dash-widget[data-wid="kpis"] .dash-widget-body .grid > a {
  height: 100%; background: var(--card) !important; border-radius: var(--radius) !important;
  border: 1px solid color-mix(in srgb, var(--accent) 35%, white); border-top: 3px solid var(--accent);
}
.dash-soft .dash-widget[data-wid="attention"] .dash-widget-body > section { padding: .9rem; }
.dash-soft[data-plain="no"] .dash-widget[data-wid="attention"] a:nth-child(4n+1) { background: var(--t0) !important; }
.dash-soft[data-plain="no"] .dash-widget[data-wid="attention"] a:nth-child(4n+2) { background: var(--t1) !important; }
.dash-soft[data-plain="no"] .dash-widget[data-wid="attention"] a:nth-child(4n+3) { background: var(--t2) !important; }
.dash-soft[data-plain="no"] .dash-widget[data-wid="attention"] a:nth-child(4n+4) { background: var(--t3) !important; }
.dash-page-root.dash-soft > div:first-child { border-color: color-mix(in srgb, var(--accent) 40%, white); border-radius: var(--radius); }
.dash-page-root.dash-soft > div:first-child::before { background: var(--accent); opacity: .35; }

/* Har template ka apna andaaz */
.dash-soft[data-template="columns"] { --radius: 1.5rem; }
.dash-soft[data-template="columns"] > div:first-child { justify-content: center; text-align: center; }
.dash-soft[data-template="sidebar"] { --radius: .5rem; }
.dash-soft[data-template="sidebar"] .dash-widget-body > section:not(.rg-gate) { border-top-width: 1px; border-left: 4px solid var(--accent); }
.dash-soft[data-template="sidebar"] > div:first-child { border-left: 6px solid var(--accent); }
.dash-soft[data-template="mosaic"] { --radius: 1.75rem; }
.dash-soft[data-template="mosaic"] .dash-board { gap: .5rem; }
.dash-soft[data-template="mosaic"] > div:first-child { padding: 2rem 1.75rem; }
.dash-soft[data-template="compact"] { --radius: .75rem; }
.dash-soft[data-template="compact"] .dash-board { gap: .5rem; }
.dash-soft[data-template="compact"] > div:first-child { padding: .5rem 1rem; }
.dash-soft[data-template="compact"] > div:first-child h1 { font-size: 1.5rem; }
.dash-soft[data-template="story"] { --radius: 1.25rem; max-width: 1320px; }
.dash-soft[data-template="story"] .dash-board { gap: 1.5rem; }
.dash-soft[data-template="story"] > div:first-child { padding: 2.5rem 2rem; }

.dash-soft .dash-widget-drag { transition: transform .2s ease, opacity .2s ease, outline-color .2s ease; }
.dash-soft .dash-widget.is-dragging .dash-widget-drag { opacity: .45; transform: scale(.97); }
.dash-soft .dash-widget.is-over .dash-widget-drag { outline: 3px solid var(--accent); transform: scale(1.015); }
.dash-widget-tools input[type="color"] { width: 18px; height: 18px; padding: 0; border: 0; background: none; cursor: pointer; }
.dash-panel { display: grid; gap: .5rem; margin-bottom: 1.25rem; padding: .75rem; border: 1px solid #e2e8f0; border-radius: 1rem; background: #fff; font-size: .75rem; }
.dash-row { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
.dash-row b { width: 3.5rem; color: #475569; }
.dash-row button { display: inline-flex; align-items: center; gap: .3rem; padding: .3rem .7rem; border: 1px solid #e2e8f0; border-radius: 999px; background: #fff; color: #334155; }
.dash-row button[aria-pressed="true"] { border-color: #6366f1; background: #eef2ff; }
.dash-row button.dash-add { border-style: dashed; }
.dash-row i { width: .8rem; height: .8rem; border-radius: 999px; }
'@

# Shop floor card ko board ke andar widget banana (layout Hello Admin ke baad se shuru ho)
$page = Read-Text $pagePath
$m = [regex]::Match($page, '[ \t]*<ShopFloorCard\b[\s\S]*?/>\n')
if (-not $m.Success -or -not $page.Contains("<DashboardBoard>`n")) { throw 'Page anchor nahi mila. Koi file change nahi hui.' }
$page = $page.Remove($m.Index, $m.Length)
$page = $page.Replace("<DashboardBoard>`n", "<DashboardBoard>`n<DashWidget id=`"shop`" span={12}>`n" + $m.Value + "</DashWidget>`n")

[IO.File]::WriteAllText((Join-Path $dir 'DashboardBoard.tsx'), $board, $utf8)
[IO.File]::WriteAllText((Join-Path $dir 'boardThemes.css'), $css, $utf8)
[IO.File]::WriteAllText($pagePath, $page, $utf8)
Write-Host 'change7 lag gaya: 6 layouts, Auto align, Show all, color themes.'