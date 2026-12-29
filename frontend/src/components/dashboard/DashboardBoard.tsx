import React, { createContext, useContext, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { ChevronLeft, ChevronRight, GripVertical, LayoutGrid, RotateCcw } from "lucide-react";
import "./dashboardBoard.css";

const KEY = "ampra.dashboard.layout.v2";
const DEFAULT_ORDER = ["attention", "kpis", "stock", "gate", "currency", "tasks", "jobs", "team", "messages", "clock", "activity", "revenue", "po", "machines", "flow", "ordervalue", "waves", "due", "customers", "season", "invoices", "quotes",
  "heatmap", "reveal", "arriving", "sales", "feedback"];

function loadOrder(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    const known = Array.isArray(saved) ? saved.filter((id) => DEFAULT_ORDER.includes(id)) : [];
    const next = [...known];
    DEFAULT_ORDER.forEach((id, i) => {
      if (!next.includes(id)) next.splice(i ? next.indexOf(DEFAULT_ORDER[i - 1]) + 1 : 0, 0, id);
    });
    return next;
  } catch {
    return DEFAULT_ORDER;
  }
}

type Board = {
  order: string[];
  editing: boolean;
  swap: (a: string, b: string) => void;
  step: (id: string, dir: -1 | 1) => void;
};

const BoardContext = createContext<Board | null>(null);

export function DashboardBoard({ children }: { children: React.ReactNode }) {
  const [order, setOrder] = useState(loadOrder);
  const [editing, setEditing] = useState(false);

  const save = (next: string[]) => {
    setOrder(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  const swap = (a: string, b: string) => {
    if (a === b || !order.includes(a) || !order.includes(b)) return;
    save(order.map((id) => (id === a ? b : id === b ? a : id)));
  };
  // feedback section data na ho to usay skip karo
  const step = (id: string, dir: -1 | 1) => {
    let i = order.indexOf(id) + dir;
    while (order[i] && !document.querySelector(`[data-wid="${order[i]}"]`)) i += dir;
    if (order[i]) swap(id, order[i]);
  };

  return (
    <BoardContext.Provider value={{ order, editing, swap, step }}>
      <MotionConfig reducedMotion="user">
        <div className="dash-board-bar">
          {editing && <span>Cards ko drag karke dusre card par chorein</span>}
          {editing && (
            <button type="button" onClick={() => save(DEFAULT_ORDER)}>
              <RotateCcw size={14} /> Reset
            </button>
          )}
          <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>
            <LayoutGrid size={14} /> {editing ? "Done" : "Customize"}
          </button>
        </div>
        <div className={`dash-board${editing ? " is-editing" : ""}`}>{children}</div>
      </MotionConfig>
    </BoardContext.Provider>
  );
}

export function DashWidget({ id, span, children }: { id: string; span: 3 | 4 | 6 | 12; children: React.ReactNode }) {
  const board = useContext(BoardContext);
  const [over, setOver] = useState(false);
  if (!board) return <>{children}</>;
  const { order, editing, swap, step } = board;

  return (
    <motion.div
      layout="position"
      transition={{ type: "spring", visualDuration: 0.35, bounce: 0.15 }}
      className={`dash-widget span-${span}${over ? " is-over" : ""}`}
      style={{ order: order.indexOf(id) }}
      data-wid={id}
    >
      <div
        className="dash-widget-drag"
        draggable={editing}
        onDragStart={(e) => e.dataTransfer.setData("text/plain", id)}
        onDragOver={(e) => { if (editing) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); swap(e.dataTransfer.getData("text/plain"), id); }}
      >
        {editing && (
          <div className="dash-widget-tools">
            <button type="button" aria-label="Move earlier" onClick={() => step(id, -1)}><ChevronLeft size={14} /></button>
            <GripVertical size={14} aria-hidden="true" />
            <button type="button" aria-label="Move later" onClick={() => step(id, 1)}><ChevronRight size={14} /></button>
          </div>
        )}
        <div className="dash-widget-body" inert={editing}>{children}</div>
      </div>
    </motion.div>
  );
}
