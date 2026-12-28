import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import { Search } from "lucide-react";
import type { Employee } from "../../types/employee.types";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { Shimmer } from "./InsightsSkeletons";
import "./peopleDirectory.css";

const COLORS = [
  "linear-gradient(135deg,#FB7185,#9F1239)",
  "linear-gradient(135deg,#FDBA74,#C2410C)",
  "linear-gradient(135deg,#FACC15,#A16207)",
  "linear-gradient(135deg,#4ADE80,#047857)",
  "linear-gradient(135deg,#38BDF8,#0369A1)",
  "linear-gradient(135deg,#A78BFA,#6D28D9)",
  "linear-gradient(135deg,#94A3B8,#475569)",
];

const isOnline = (e: Employee) => (e.lastActivityAt ? Date.now() - new Date(e.lastActivityAt).getTime() < 45 * 1000 : false);
const roleOf = (e: Employee) => (e.designation || e.role || "Staff").trim();

/** Har digit apni patti par ghoom kar naye number par aata hai. */
function Ticker({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const digits = String(shown).padStart(String(value).length, "0").split("");

  return (
    <span className="pd-ticker" role="img" aria-label={String(value)}>
      {digits.map((d, i) => (
        <span key={digits.length - i} aria-hidden className="pd-digit">
          <motion.span initial={false} animate={{ y: `-${Number(d)}em` }} transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 18 }}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <span key={n}>{n}</span>)}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

interface TileProps {
  emp: Employee;
  mouseX: MotionValue<number>;
  avatarUrl: string | null;
  onOpen: (id: number) => void;
}

/** Dock jaisa magnify: sirf pointer ke neeche wala tile bara hota hai. */
function Tile({ emp, mouseX, avatarUrl, onOpen }: TileProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLButtonElement>(null);
  const distance = useTransform(mouseX, (x) => {
    const box = ref.current?.getBoundingClientRect();
    return box ? x - (box.x + box.width / 2) : 9999;
  });
  const scale = useSpring(useTransform(distance, [-70, 0, 70], [1, reduced ? 1 : 1.18, 1], { clamp: true }), { stiffness: 320, damping: 28, mass: 0.5 });
  const online = isOnline(emp);

  return (
    <motion.button
      ref={ref}
      layout
      type="button"
      className="pd-tile"
      style={{ scale }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      title={`${emp.fullName} (${online ? "Online" : "Offline"})`}
      onClick={() => onOpen(emp.id)}
    >
      <span className="pd-face">
        <span className="pd-avatar">
          <EmployeeAvatar name={emp.fullName || "?"} avatarUrl={avatarUrl ?? undefined} avatarPresetId={emp.avatarPresetId} size="sm" />
        </span>
        <i className={online ? "is-online" : ""} />
      </span>
      <span className="pd-name">{emp.fullName}</span>
    </motion.button>
  );
}

/** Har row ka apna pointer, taake hover sirf usi row ke tile ko bara kare. */
function Tiles({ members, resolveAvatarUrl, onOpen }: { members: Employee[]; resolveAvatarUrl: (e: Employee) => string | null; onOpen: (id: number) => void }) {
  const mouseX = useMotionValue(Number.POSITIVE_INFINITY);
  return (
    <div className="pd-tiles" onMouseMove={(e) => mouseX.set(e.clientX)} onMouseLeave={() => mouseX.set(Number.POSITIVE_INFINITY)}>
      <AnimatePresence initial={false} mode="popLayout">
        {members.map((emp) => <Tile key={emp.id} emp={emp} mouseX={mouseX} avatarUrl={resolveAvatarUrl(emp)} onOpen={onOpen} />)}
      </AnimatePresence>
    </div>
  );
}

interface Props {
  everyone: Employee[];
  people: Employee[];
  search: string;
  onSearch: (s: string) => void;
  resolveAvatarUrl: (e: Employee) => string | null;
  onOpenEmployee: (id: number) => void;
}

export function PeopleDirectory({ everyone, people, search, onSearch, resolveAvatarUrl, onOpenEmployee }: Props) {
  const online = everyone.filter(isOnline).length;

  // Rows hamesha poori team se banti hain, taake search karne par kisi role ka rang na badle.
  const roles = new Map<string, string>();
  everyone.forEach((e) => {
    const key = roleOf(e).toLowerCase();
    if (!roles.has(key)) roles.set(key, roleOf(e));
  });
  const rows = [...roles.keys()]
    .sort()
    .map((key, i) => ({ key, label: roles.get(key)!, color: COLORS[i % COLORS.length], members: people.filter((e) => roleOf(e).toLowerCase() === key) }))
    .filter((row) => row.members.length);

  return (
    <div className="pd">
      <div className="pd-hero">
        <Ticker value={everyone.length} />
        <div className="pd-stack">
          <span className="flex -space-x-3">
            {everyone.slice(0, 5).map((e) => (
              <span key={e.id} className="pd-mini">
                <EmployeeAvatar name={e.fullName || "?"} avatarUrl={resolveAvatarUrl(e) ?? undefined} avatarPresetId={e.avatarPresetId} size="sm" />
              </span>
            ))}
          </span>
          <span>{everyone.length === 1 ? "person" : "people"} on the team, {online} online now</span>
        </div>
      </div>

      <label className="pd-search">
        <Search />
        <input type="text" aria-label="Search teammates" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search teammates..." />
      </label>

      {rows.length === 0 ? (
        <p className="pd-empty">No teammates found</p>
      ) : (
        <div className="pd-board">
          {rows.map((row) => (
            <section key={row.key} className="pd-row" aria-label={row.label}>
              <h4 style={{ background: row.color }}>
                {row.label}
                <span>{row.members.length}</span>
              </h4>
              <Tiles members={row.members} resolveAvatarUrl={resolveAvatarUrl} onOpen={onOpenEmployee} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function PeopleSkeleton() {
  return (
    <div className="pd" role="status" aria-label="Loading people">
      <div className="pd-hero">
        <Shimmer className="h-12 w-24" />
        <Shimmer className="h-8 w-56 !rounded-full" />
      </div>
      <Shimmer className="h-10 !rounded-xl" />
      <div className="pd-board">
        {[0, 1, 2].map((i) => (
          <div key={i} className="pd-row">
            <Shimmer className="w-24 shrink-0 !rounded-none" />
            <div className="pd-tiles">
              {[0, 1, 2, 3].map((n) => <Shimmer key={n} className="h-[72px] w-16 !rounded-2xl" />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
