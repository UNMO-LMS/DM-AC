import React, { createContext, useContext, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { Check, ChevronLeft, ChevronRight, EyeOff, MoveHorizontal, Pencil, Plus, RotateCcw, Shuffle, Wand2 } from "lucide-react";
import "./dashboardBoard.css";
import "./softTheme.css";
import "./boardThemes.css";
import "./dashboardPresets.css";
import { CardSkeleton } from "./CardSkeleton";
import { PebblesSkeleton } from "./PebblesTop";
import { DriftSkeleton } from "./DriftTop";
import { BalancedSkeleton } from "./BalancedTop";
import { FreeLayout } from "./freeLayout";

const KEY = "ampra.dashboard.zones.v2";
const NAMES: Record<string, string> = {
  hello: "Hello card", shop: "Shop floor", attention: "Needs attention", kpis: "Key numbers", ordervalue: "Order value", waves: "Orders and quotations",
  revenue: "Business trend", sales: "Sales insight", flow: "Sales vs purchases", customers: "Sales by customer", season: "Seasonality",
  quotes: "Status overview", invoices: "Money owed", jobs: "Jobs", due: "Due soon", machines: "Machines", clock: "Clock-ins",
  team: "Employees", messages: "Messages", activity: "Recent activity", tasks: "Tasks", po: "PO review", arriving: "Arriving",
  gate: "Reorder gate", stock: "Stock", currency: "Currency", heatmap: "Activity heatmap", reveal: "Reveal cards", feedback: "Customer feedback", calendar: "Calendar", slider: "Stock slider",
};
const ALL = Object.keys(NAMES);
const EXTRA = ["calendar", "slider"];
const EXTRA_KEY = "ampra.dashboard.extras";
// the two cards belong to the Command layout for now
const withExtras = (mine: string[], template: string, other: string[]) =>
  template === "command" ? [...mine, ...EXTRA.filter((id) => !mine.includes(id) && !other.includes(id))] : mine.filter((id) => !EXTRA.includes(id));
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
// Solid mode ke gehre rang (palette ke isi order mein)
const SOLIDS = ["#3730a3", "#065f46", "#9a3412", "#075985", "#9f1239", "#1e293b", "#7f0000"];

type Zone = "top" | "bottom";
type Item = [string, number];
type Tone = "light" | "solid";
type Extra = { rows?: number; size?: "s" | "l"; drop?: number; tilt?: number };
type Template = {
  id: string; name: string; palette: number; rows: number[][]; wide: string[]; first: string[]; fixed?: Item[];
  tone?: Tone; radius?: string; extra?: Record<string, Extra>;
};

const top = (id: string, name: string, tone: Tone, palette: number, radius: string, fixed: Item[], extra: Record<string, Extra> = {}): Template =>
  ({ id, name, tone, palette, radius, fixed, extra, rows: [[6, 6]], wide: ["attention", "kpis"], first: [] });
// Free-form layout: saari cheezein "hello" widget ke andar bikhri hoti hain
const FREE = ["pebbles", "drift", "balanced"];
const inFree = (saved: Saved, id: string) => FREE.includes(saved.top.template) && id !== "hello" && saved.top.items.some(([x]) => x === id);
const BIG = ["attention", "kpis", "gate", "stock", "heatmap", "reveal", "feedback", "hello"];

// Top dashboard ke tayyar layouts: admin ko khud set nahi karna parta
const TEMPLATES: Record<Zone, Template[]> = {
  top: [
    top("command", "Command", "light", 0, "1.25rem", [["hello", 12], ["calendar", 4], ["slider", 8], ["attention", 8], ["shop", 4], ["kpis", 12]]),
    top("bold", "Bold", "solid", 0, "1rem", [["hello", 12], ["kpis", 12], ["attention", 7], ["shop", 5]]),
    top("bento", "Bento", "light", 1, "1.75rem", [["hello", 8], ["shop", 4], ["attention", 8], ["kpis", 12]], { shop: { rows: 2 } }),
    top("tower", "Tower", "solid", 5, ".75rem", [["attention", 5], ["hello", 7], ["shop", 7], ["kpis", 12]], { attention: { rows: 2 } }),
    top("alerts", "Alerts first", "light", 2, "1rem", [["attention", 12], ["hello", 5], ["shop", 7], ["kpis", 12]], { attention: { size: "l" } }),
    top("compact", "Compact", "light", 3, ".5rem", [["hello", 12], ["attention", 7], ["shop", 5], ["kpis", 12]],
      { hello: { size: "s" }, attention: { size: "s" }, shop: { size: "s" }, kpis: { size: "s" } }),
    top("crimson", "Crimson", "solid", 6, "1.25rem", [["hello", 5], ["kpis", 7], ["shop", 5], ["attention", 12]], { kpis: { rows: 2 } }),
    top("collage", "Collage", "solid", 4, "1.75rem", [["hello", 7], ["shop", 5], ["attention", 6], ["kpis", 6]],
      { hello: { tilt: -0.6 }, shop: { drop: 2.5, tilt: 1 }, attention: { tilt: 0.5 }, kpis: { drop: 3, tilt: -0.8 } }),
    top("pebbles", "Pebbles", "light", 5, "2rem", [["hello", 12], ["shop", 12], ["attention", 12], ["kpis", 12]]),
    top("drift", "Drift", "light", 5, "2rem", [["hello", 12], ["shop", 12], ["attention", 12], ["kpis", 12]]),
    top("balanced", "Balanced Floating", "light", 5, "1.5rem", [["hello", 12], ["shop", 12], ["attention", 12], ["kpis", 12]]),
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
type Config = { template: string; items: Item[]; palette: number; mode: Mode; seed: number; cards: Record<string, string>; tone?: Tone };
type Saved = Record<Zone, Config>;

function fresh(zone: Zone, ids: string[]): Config {
  const t = TEMPLATES[zone].find((x) => x.id === "balanced") ?? TEMPLATES[zone][0];
  return { template: t.id, items: pack(ids, t), palette: t.palette, mode: "auto", seed: 1, cards: {}, tone: t.tone ?? "light" };
}
function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s?.top?.items?.some(([id]: Item) => id === "hello") && s?.bottom?.items) {
      if (!localStorage.getItem("ampra.dashboard.balanced")) {
        Object.assign(s.top, { template: "balanced", palette: 5, tone: "light", cards: {} });
        localStorage.setItem(KEY, JSON.stringify(s));
        localStorage.setItem("ampra.dashboard.balanced", "1");
      }
      if (s.top.template === "command" && !localStorage.getItem(EXTRA_KEY)) {
        const have = [...s.top.items, ...s.bottom.items].map(([id]: Item) => id);
        if (!EXTRA.some((id) => have.includes(id))) {
          s.top.items.splice(s.top.items.findIndex(([id]: Item) => id === "hello") + 1, 0, ["calendar", 4], ["slider", 8]);
        }
        localStorage.setItem(KEY, JSON.stringify(s));
        localStorage.setItem(EXTRA_KEY, "1");
      }
      return s;
    }
  } catch { /* storage blocked or bad data */ }
  return { top: fresh("top", TOP), bottom: fresh("bottom", ALL.filter((id) => !TOP.includes(id) && !EXTRA.includes(id))) };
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
  const [adding, setAdding] = useState(false);

  const store = (next: Saved) => {
    setSaved(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); localStorage.setItem(EXTRA_KEY, "1"); localStorage.setItem("ampra.dashboard.balanced", "1"); } catch { /* storage blocked */ }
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
    const added = ids.filter((id) => !mine.items.some(([x]) => x === id));
    store({
      ...saved,
      [zone]: { ...mine, items: [...mine.items, ...added.map((id): Item => [id, id === "attention" || id === "kpis" ? 12 : 6])] },
      [other]: { ...saved[other], items: saved[other].items.filter(([x]) => !ids.includes(x)) },
    });
  };

  const header = (zone: Zone) => {
    const config = saved[zone];
    const template = TEMPLATES[zone].find((t) => t.id === config.template) ?? TEMPLATES[zone][0];
    const open = editing === zone;
    const mine = config.items.map(([id]) => id);
    const other = saved[zone === "top" ? "bottom" : "top"].items.map(([id]) => id);
    const home = ALL.filter((id) => (zone === "top" ? TOP.includes(id) : !TOP.includes(id)) && !EXTRA.includes(id) && !other.includes(id));
    const title = zone === "top" ? "Top dashboard" : "Bottom dashboard";
    return (
      <div className="dash-zone" style={{ order: zone === "top" ? 0 : 1000 }}>
        <div className="dash-zone-head">
          <span>{title}</span>
          <button type="button" aria-expanded={open} aria-label={`Edit ${title}`} title={`Edit ${title}`} onClick={() => { setAdding(false); setEditing(open ? null : zone); }}>
            {open ? <Check size={15} /> : <Pencil size={15} />}
          </button>
        </div>
        {open && (
          <motion.div className="dash-panel" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="dash-row">
              <b>Layout</b>
              {TEMPLATES[zone].map((t) => (
                <button key={t.id} type="button" className={t.fixed ? (FREE.includes(t.id) ? `dx-thumb ${t.id === "balanced" ? "dx-thumb-balanced" : t.id === "drift" ? "dx-thumb-drift" : "dx-thumb-free"}` : "dx-thumb") : undefined} aria-pressed={t === template}
                  onClick={() => change(zone, { template: t.id, items: pack(zone === "top" ? withExtras(mine, t.id, other) : mine, t), palette: t.palette, tone: t.tone ?? "light", mode: "auto", cards: {} })}>
                  {t.fixed && (
                    <span aria-hidden="true">
                      {t.fixed.map(([id, w]) => (
                        <i key={id} style={{ gridColumn: `span ${w}`, gridRow: `span ${t.extra?.[id]?.rows ?? 1}`, background: t.tone === "solid" ? SOLIDS[t.palette] : PALETTES[t.palette].accent }} />
                      ))}
                    </span>
                  )}
                  {t.name}
                </button>
              ))}
            </div>
            <div className="dash-row">
              <b>Colors</b>
              {zone === "top" && (["light", "solid"] as const).map((tone) => (
                <button key={tone} type="button" aria-pressed={(config.tone ?? "light") === tone} onClick={() => change(zone, { tone, cards: {} })}>
                  {tone === "light" ? "Light" : "Solid"}
                </button>
              ))}
              {PALETTES.map((p, i) => (
                <button key={p.name} type="button" className="dx-swatch" aria-label={p.name} title={p.name} aria-pressed={i === config.palette}
                  onClick={() => change(zone, { palette: i, cards: {} })}
                  style={{ background: zone === "top" && config.tone === "solid" ? SOLIDS[i] : p.accent }} />
              ))}
              {zone === "bottom" && (
                <>
                  <button type="button" aria-pressed={config.mode === "auto"} onClick={() => change(zone, { mode: "auto", cards: {} })}><Wand2 size={12} /> Auto</button>
                  <button type="button" aria-pressed={config.mode === "random"} onClick={() => change(zone, { mode: "random", seed: 1 + Math.floor(Math.random() * 996), cards: {} })}><Shuffle size={12} /> Random</button>
                </>
              )}
            </div>
            <div className="dash-row">
              <b>Cards</b>
              <button type="button" aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus size={12} /> Add card</button>
              <button type="button" onClick={() => change(zone, fresh(zone, home))}><RotateCcw size={12} /> Reset</button>
            </div>
            {adding && (
              <motion.div className="dash-row dx-drawer" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
                <button type="button" onClick={() => add(zone, home)}><Plus size={12} /> Show all</button>
                <button type="button" onClick={() => change(zone, { items: pack(mine, template) })}><Wand2 size={12} /> Auto align</button>
                {ALL.filter((id) => !mine.includes(id) && id !== "hello").map((id) => (
                  <button key={id} type="button" className="dash-add" title={other.includes(id) ? "Move here from the other dashboard" : "Add"} onClick={() => add(zone, [id])}><Plus size={12} /> {NAMES[id]}</button>
                ))}
              </motion.div>
            )}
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

function widgetLook(zone: Zone, config: Config, id: string, index: number) {
  const palette = PALETTES[config.palette] ?? PALETTES[0];
  const own = config.cards[id];
  const at = config.mode === "single" ? 0 : config.mode === "random" ? (ALL.indexOf(id) + 1) * config.seed : index;
  const template = TEMPLATES[zone].find((t) => t.id === config.template);
  const extra = template?.extra?.[id] ?? {};
  const solid = zone === "top" && config.tone === "solid";
  const style = {
    "--radius": template?.radius,
    "--solid": own ?? SOLIDS[config.palette] ?? SOLIDS[0],
    "--rows": extra.rows ?? 1,
    "--drop": `${extra.drop ?? 0}rem`,
    "--tilt": `${extra.tilt ?? 0}deg`,
    order: (zone === "top" ? 1 : 1001) + index,
    "--card": own ? `color-mix(in srgb, ${own} 16%, white)` : palette.tints[(at % 997) % palette.tints.length],
    "--accent": own ?? palette.accent,
    "--t0": palette.tints[0], "--t1": palette.tints[1], "--t2": palette.tints[2], "--t3": palette.tints[3],
  } as React.ComponentProps<typeof motion.div>["style"];
  const data = {
    "data-wid": id,
    "data-tpl": config.template,
    "data-zone": zone,
    "data-tone": solid ? "solid" : "light",
    "data-size": extra.size ?? "m",
    "data-plain": palette.name === "White" ? "yes" : "no",
  };
  return { style, data };
}

/** Saved layout (localStorage) ke mutabiq loading skeleton */
export function DashboardBoardSkeleton() {
  const [saved] = useState(load);
  return (
    <div className="dash-board dash-skel">
      {(["top", "bottom"] as const).map((zone) => (
        <React.Fragment key={zone}>
          <div className="dash-zone" style={{ order: zone === "top" ? 0 : 1000 }}>
            <div className="dash-zone-head"><span>{zone === "top" ? "Top dashboard" : "Bottom dashboard"}</span></div>
          </div>
          {saved[zone].items.map(([id, span], index) => {
            if (inFree(saved, id)) return null;
            const isFree = id === "hello" && zone === "top" && FREE.includes(saved.top.template);
            const look = widgetLook(zone, saved[zone], id, index);
            return (
              <div key={id} {...look.data} className={`dash-widget span-${isFree ? 12 : span}`} style={look.style as React.CSSProperties}>
                <div className="dash-widget-drag">
                  <div className="dash-widget-body">{isFree ? (saved.top.template === "balanced" ? <BalancedSkeleton /> : saved.top.template === "drift" ? <DriftSkeleton /> : <PebblesSkeleton />) : <CardSkeleton id={id} />}</div>
                </div>
              </div>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
}

export function DashWidget({ id, children, free }: { id: string; span: 3 | 4 | 6 | 12; children: React.ReactNode; free?: React.ReactNode }) {
  const board = useContext(BoardContext);
  const [over, setOver] = useState(false);
  const [dragging, setDragging] = useState(false);
  if (!board) return <>{children}</>;
  const { saved, swap, change } = board;
  const zone: Zone | null = saved.top.items.some(([x]) => x === id) ? "top" : saved.bottom.items.some(([x]) => x === id) ? "bottom" : null;
  if (!zone || inFree(saved, id)) return null;
  const isFree = id === "hello" && FREE.includes(saved.top.template) && zone === "top";
  const config = saved[zone];
  const items = config.items;
  const index = items.findIndex(([x]) => x === id);
  const editing = board.editing === zone;
  const look = widgetLook(zone, config, id, index);

  const step = (dir: -1 | 1) => {
    let i = index + dir;
    while (items[i] && !document.querySelector(`[data-wid="${items[i][0]}"]`)) i += dir;
    if (items[i]) swap(zone, id, items[i][0]);
  };
  const resize = () => {
    const sizes = [3, 4, 5, 6, 7, 8, 9, 12];
    change(zone, { items: items.map(([x, s]): Item => [x, x === id ? sizes.find((n) => n > s) ?? 3 : s]) });
  };

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", visualDuration: 0.35, bounce: 0.12 }}
      {...look.data}
      className={`dash-widget span-${isFree ? 12 : items[index][1]}${editing ? " is-edit" : ""}${over ? " is-over" : ""}${dragging ? " is-dragging" : ""}`}
      style={look.style}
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
            {id !== "hello" && <button type="button" aria-label="Hide card" title="Hide card" onClick={() => change(zone, { items: items.filter(([x]) => x !== id) })}><EyeOff size={14} /></button>}
          </div>
        )}
        <div className="dash-widget-body" inert={editing}>{isFree && free ? <FreeLayout.Provider value={saved.top.template}>{free}</FreeLayout.Provider> : children}</div>
      </div>
    </motion.div>
  );
}