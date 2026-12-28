import React, { useEffect, useRef, useState } from "react";
import { animate, AnimatePresence, motion } from "framer-motion";
import { Activity, Layers, Search, Users } from "lucide-react";
import type { CalendarEventType } from "../../types/calendar.types";
import type { Employee } from "../../types/employee.types";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import "./teamPanels.css";
import { AvailabilitySkeleton, AvailabilitySlots, type Status } from "./AvailabilitySlots";
import { CategoryCards, CategorySkeleton } from "./CategoryCards";
import { SectionSkeleton } from "./InsightsSkeletons";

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
  getDetail: (id: number, s: "meeting" | "busy" | "leave") => { detail: string; span: string } | null;
  resolveAvatarUrl: (e: Employee) => string | null;
  onOpenEmployee: (id: number) => void;
}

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

function Panel({ title, note, icon, loading, skeleton, children }: { title: string; note: string; icon: React.ReactNode; loading: boolean; skeleton?: React.ReactNode; children: React.ReactNode }) {
  if (loading) {
    return (
      <section className="tp-card">
        {skeleton ?? <SectionSkeleton label={title} avatar={title === "People"} />}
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
  const shownTypes = p.types.filter((t) => p.layers[t]).length;
  const teamTotal = Object.values(p.groups).reduce((n, list) => n + list.length, 0);

  return (
    <aside className="tp-grid">
      {(!p.only || p.only === "categories") && (
      <Panel title="Categories" note={`${shownTypes} of ${p.types.length} shown`} icon={<Layers />} loading={p.loading} skeleton={<CategorySkeleton />}>
        <CategoryCards
          types={p.types}
          layers={p.layers}
          counts={counts}
          onToggle={(type) => p.onLayersChange({ ...p.layers, [type]: !p.layers[type] })}
          renderCount={(value) => <CountUp value={value} />}
        />
      </Panel>

      )}

      {(!p.only || p.only === "availability") && (
      <Panel title="Team Availability" note={`${p.groups.available.length} of ${teamTotal} free now`} icon={<Activity />} loading={p.loading} skeleton={<AvailabilitySkeleton />}>
        <AvailabilitySlots
          groups={p.groups}
          getDetail={p.getDetail}
          resolveAvatarUrl={p.resolveAvatarUrl}
          onOpenEmployee={p.onOpenEmployee}
          renderCount={(value) => <CountUp value={value} />}
        />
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
    </aside>
  );
}