import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import type { Employee } from "../../types/employee.types";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { Shimmer } from "./InsightsSkeletons";
import "./availabilitySlots.css";

export type Status = "available" | "meeting" | "busy" | "leave";

const SLOTS: { status: Status; label: string; heading: string; empty: string; color: string }[] = [
  { status: "available", label: "Available", heading: "Available now", empty: "Nobody is free right now", color: "#16a34a" },
  { status: "meeting", label: "In Meetings", heading: "In meetings", empty: "Nobody is in a meeting", color: "#dc2626" },
  { status: "busy", label: "Busy", heading: "Busy with tasks", empty: "Nobody is busy", color: "#ca8a04" },
  { status: "leave", label: "On Leave", heading: "On leave", empty: "Nobody is on leave", color: "#6b7280" },
];

interface Props {
  groups: Record<Status, Employee[]>;
  getDetail: (id: number, s: "meeting" | "busy" | "leave") => { detail: string; span: string } | null;
  resolveAvatarUrl: (e: Employee) => string | null;
  onOpenEmployee: (id: number) => void;
  renderCount: (value: number) => ReactNode;
}

export function AvailabilitySlots({ groups, getDetail, resolveAvatarUrl, onOpenEmployee, renderCount }: Props) {
  const reduced = useReducedMotion();
  const [selected, setSelected] = useState<Status>("available");
  const slot = SLOTS.find((s) => s.status === selected)!;
  const list = groups[selected];

  return (
    <div className="av">
      <motion.div className="av-slots" initial={reduced ? false : "hidden"} animate="visible" variants={{ visible: { transition: { staggerChildren: 0.08 } } }}>
        {SLOTS.map((s) => (
          <motion.button
            key={s.status}
            type="button"
            className="av-slot"
            aria-pressed={s.status === selected}
            variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }}
            whileHover={reduced ? undefined : { scale: 1.04 }}
            whileTap={reduced ? undefined : { scale: 0.96 }}
            onClick={() => setSelected(s.status)}
          >
            <b>{renderCount(groups[s.status].length)}</b>
            <span><i style={{ background: s.color }} />{s.label}</span>
          </motion.button>
        ))}
      </motion.div>

      <section className="av-people" aria-label={slot.heading} aria-live="polite">
        <h4>{slot.heading}<span>{list.length}</span></h4>
        <AnimatePresence mode="wait" initial={false}>
          <motion.ul key={selected} initial={reduced ? false : { opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {list.length === 0 && <li className="av-empty">{slot.empty}</li>}
            {list.map((emp) => {
              const info = selected === "available" ? null : getDetail(emp.id, selected);
              return (
                <li key={emp.id}>
                  <button type="button" className="av-person" onClick={() => onOpenEmployee(emp.id)}>
                    <span className="av-avatar">
                      <EmployeeAvatar name={emp.fullName || "?"} avatarUrl={resolveAvatarUrl(emp) ?? undefined} avatarPresetId={emp.avatarPresetId} size="sm" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong>{emp.fullName}</strong>
                      <small>{info?.detail || emp.designation || emp.role || "Staff"}</small>
                    </span>
                    {info?.span && <small className="av-span">{info.span}</small>}
                    <ArrowUpRight className="av-go" />
                  </button>
                </li>
              );
            })}
          </motion.ul>
        </AnimatePresence>
      </section>
    </div>
  );
}

export function AvailabilitySkeleton() {
  return (
    <div className="av" role="status" aria-label="Loading team availability">
      <div className="av-slots">
        {[0, 1, 2, 3].map((i) => <Shimmer key={i} className="aspect-square !rounded-xl" />)}
      </div>
      <div className="space-y-3 rounded-xl border border-gray-200 p-4">
        <Shimmer className="h-4 w-32" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Shimmer className="h-9 w-9 shrink-0 !rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Shimmer className="h-3.5 w-1/3" />
              <Shimmer className="h-3 w-1/4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
