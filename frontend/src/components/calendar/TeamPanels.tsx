import React, { useEffect, useRef, useState } from "react";
import { animate, AnimatePresence, motion } from "framer-motion";
import { Activity, Eye, EyeOff, Layers, Search, Users, X } from "lucide-react";
import { CAL_COLORS, layerColor } from "../../lib/calendarTheme";
import type { CalendarEventType } from "../../types/calendar.types";
import type { Employee } from "../../types/employee.types";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import "./teamPanels.css";
import { SectionSkeleton } from "./InsightsSkeletons";

type Status = "available" | "meeting" | "busy" | "leave";
type Detail = { status: Status; title: string; list: Employee[] };

export type TeamSection = "categories" | "availability" | "people";

interface Props {
  only?: TeamSection;
  loading: boolean;
  types: CalendarEventType[];
  layers: Record<CalendarEventType, boolean>;
  onLayersChange: (l: Record<CalendarEventType, boolean>) => void;
  getCategoryCount: (t: CalendarEventType) => number;
  groups: Record<Status, Employee[]>;
  people: Employee[];
  peopleSearch: string;
  onPeopleSearch: (s: string) => void;
  detailModal: Detail | null;
  setDetailModal: (d: Detail | null) => void;
  getDetail: (id: number, s: "meeting" | "busy" | "leave") => { detail: string; span: string } | null;
  resolveAvatarUrl: (e: Employee) => string | null;
  renderAvatarStack: (list: Employee[]) => React.ReactNode;
  onOpenEmployee: (id: number) => void;
}

const STATUSES: [Status, string, string, string][] = [
  ["available", "Available", "Available Employees", "#22c55e"],
  ["meeting", "In Meetings", "Employees in Meetings", "#ef4444"],
  ["busy", "Busy", "Busy Employees", "#eab308"],
  ["leave", "On Leave", "Employees on Leave", "#9ca3af"],
];

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const current = useRef(0);
  useEffect(() => {
    const c = animate(current.current, value, {
      duration: 0.8,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        current.current = v;
        setShown(v);
      },
    });
    return () => c.stop();
  }, [value]);
  return <>{Math.round(shown)}</>;
}

function Panel({ title, note, icon, loading, children }: { title: string; note: string; icon: React.ReactNode; loading: boolean; children: React.ReactNode }) {
  if (loading) {
    return (
      <section className="tp-card">
        <SectionSkeleton label={title} avatar={title === "People"} />
      </section>
    );
  }
  return (
    <section className="tp-card">
      <header className="tp-head">
        <span className="tp-icon">{icon}</span>
        <div className="min-w-0">
          <h3>{title}</h3>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p key={note} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
              {note}
            </motion.p>
          </AnimatePresence>
        </div>
      </header>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>{children}</motion.div>
    </section>
  );
}

export function TeamPanels(p: Props) {
  const counts = p.types.map((t) => p.getCategoryCount(t));
  const total = counts.reduce((a, b) => a + b, 0);
  const shownTypes = p.types.filter((t) => p.layers[t]).length;
  const teamTotal = STATUSES.reduce((n, [s]) => n + p.groups[s].length, 0);
  const d = p.detailModal;

  return (
    <aside className="tp-grid">
      {(!p.only || p.only === "categories") && (
      <Panel title="Categories" note={`${shownTypes} of ${p.types.length} shown`} icon={<Layers />} loading={p.loading}>
        <div className="space-y-1">
          {p.types.map((t, i) => {
            const on = p.layers[t];
            return (
              <button key={t} type="button" aria-pressed={on} className={`tp-cat${on ? "" : " is-off"}`} onClick={() => p.onLayersChange({ ...p.layers, [t]: !on })}>
                <i style={{ background: on ? layerColor(t).main : "#d4d4d8" }} />
                <span className="tp-label">{CAL_COLORS[t].label}</span>
                <b><CountUp value={counts[i]} /></b>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={String(on)} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: 0.12 }}>
                    {on ? <Eye /> : <EyeOff />}
                  </motion.span>
                </AnimatePresence>
                <span className="tp-bar">
                  <motion.span style={{ background: layerColor(t).main }} initial={{ width: 0 }} animate={{ width: `${on && total ? (counts[i] / total) * 100 : 0}%` }} transition={{ duration: 0.6 }} />
                </span>
              </button>
            );
          })}
        </div>
      </Panel>

      )}

      {(!p.only || p.only === "availability") && (
      <Panel title="Team Availability" note={`${p.groups.available.length} of ${teamTotal} free now`} icon={<Activity />} loading={p.loading}>
        <div className="grid grid-cols-2 gap-2">
          {STATUSES.map(([status, label, title, color], i) => (
            <motion.button
              key={status}
              type="button"
              className="tp-tile"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => p.setDetailModal({ status, title, list: p.groups[status] })}
            >
              <span className="tp-tile-label"><i style={{ background: color }} />{label}</span>
              <b><CountUp value={p.groups[status].length} /></b>
              <span className="tp-stack">{p.renderAvatarStack(p.groups[status])}</span>
            </motion.button>
          ))}
        </div>
      </Panel>

      )}

      {(!p.only || p.only === "people") && (
      <Panel title="People" note={p.people.length === 1 ? "1 teammate" : `${p.people.length} teammates`} icon={<Users />} loading={p.loading}>
        <label className="tp-search">
          <Search />
          <input type="text" aria-label="Search teammates" value={p.peopleSearch} onChange={(e) => p.onPeopleSearch(e.target.value)} placeholder="Search teammates..." />
        </label>
        <div className="tp-people">
          {p.people.length === 0 && <p className="tp-empty">No teammates found</p>}
          <AnimatePresence initial={false}>
            {p.people.map((emp) => {
              const online = emp.lastActivityAt ? Date.now() - new Date(emp.lastActivityAt).getTime() < 45 * 1000 : false;
              return (
                <motion.button key={emp.id} type="button" className="tp-person" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2 }} onClick={() => p.onOpenEmployee(emp.id)}>
                  <span className="tp-avatar">
                    <EmployeeAvatar name={emp.fullName || "?"} avatarUrl={p.resolveAvatarUrl(emp) ?? undefined} avatarPresetId={emp.avatarPresetId} size="sm" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong>{emp.fullName}</strong>
                    <small>{emp.designation || emp.role || "Staff"}</small>
                  </span>
                  <i style={{ background: online ? "#22c55e" : "#d4d4d8" }} title={online ? "Online" : "Offline"} />
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
      </Panel>
      )}

      <AnimatePresence>
        {d && (
          <motion.div className="fixed inset-0 z-[350] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="bg-white rounded-3xl shadow-xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden" initial={{ scale: 0.95, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 12 }}>
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <h3 className="text-sm font-semibold text-gray-900">{d.title}</h3>
                <button type="button" aria-label="Close" onClick={() => p.setDetailModal(null)} className="p-1 rounded-full hover:bg-gray-100 text-gray-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
                {d.list.length === 0 && <p className="tp-empty">No employees currently under this status.</p>}
                {d.list.map((emp) => {
                  const ev = d.status !== "available" ? p.getDetail(emp.id, d.status) : null;
                  return (
                    <button key={emp.id} type="button" className="tp-person" onClick={() => { p.setDetailModal(null); p.onOpenEmployee(emp.id); }}>
                      <span className="tp-avatar">
                        <EmployeeAvatar name={emp.fullName || "?"} avatarUrl={p.resolveAvatarUrl(emp) ?? undefined} avatarPresetId={emp.avatarPresetId} size="sm" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong>{emp.fullName}</strong>
                        <small>{emp.designation || emp.role || "Staff"}</small>
                        {ev && <small className="text-[#A00000]">{ev.detail}</small>}
                      </span>
                      {ev?.span && <small>{ev.span}</small>}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}