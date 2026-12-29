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