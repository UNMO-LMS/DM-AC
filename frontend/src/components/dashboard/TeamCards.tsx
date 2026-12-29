import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { jobService } from "../../api/jobService";
import { employeeService } from "../../api/employeeService";
import { machineChatService } from "../../api/machineChatService";
import { clockService } from "../../api/clockService";
import { ListBones } from "./CardSkeleton";

const DONE = /complete|shipped|closed|cancel/i;
const ONLINE_MS = 5 * 60 * 1000;

function useLoad<T>(load: () => Promise<T[]>) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const run = () =>
      load()
        .then((r) => { if (alive) { setRows(r); setFailed(false); } })
        .catch(() => { if (alive) setFailed(true); });
    run();
    const id = window.setInterval(run, 60000);
    return () => { alive = false; window.clearInterval(id); };
  }, [load]);
  return { rows, failed };
}

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const loadJobs = () => jobService.getAll();
const loadTeam = () => employeeService.getAll();
const loadRooms = () => machineChatService.getRooms();
const loadClock = () => clockService.getRecords({ from: day(new Date()), to: day(new Date()) });

function Shell({ title, note, to, state, empty, children }: {
  title: string; note: string; to: string; state: { rows: unknown[] | null; failed: boolean }; empty: string; children: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex h-full flex-col rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-gray-900">{title}</h3>
          {state.rows && <p className="text-xs text-gray-500">{note}</p>}
        </div>
        <Link to={to} className="text-xs font-semibold text-[#A00000] hover:underline">View all</Link>
      </header>
      {!state.rows ? (
        state.failed ? <p className="py-8 text-center text-sm text-gray-500">Could not load. Retrying in a minute.</p> : <ListBones />
      ) : state.rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">{empty}</p>
      ) : (
        <ul className="space-y-1">{children}</ul>
      )}
    </section>
  );
}

function Row({ to, lead, title, sub, end }: { to: string; lead: string; title: string; sub: ReactNode; end: ReactNode }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 rounded-2xl p-2 no-underline hover:bg-gray-50">
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-xs font-bold text-slate-800">{lead}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-gray-900">{title}</span>
          <span className="block truncate text-xs text-gray-500">{sub}</span>
        </span>
        <span className="shrink-0 text-right text-xs text-gray-500">{end}</span>
      </Link>
    </li>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

export function JobsCard() {
  const state = useLoad(loadJobs);
  const today = day(new Date());
  const open = (state.rows ?? []).filter((j) => !DONE.test(j.status ?? ""));
  const late = (due?: string | null) => Boolean(due && due.slice(0, 10) < today);
  const sorted = [...open].sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  return (
    <Shell title="Jobs" to="/jobs" state={{ ...state, rows: state.rows && open }} empty="No open jobs."
      note={`${open.length} open, ${open.filter((j) => late(j.due_date)).length} overdue`}>
      {sorted.slice(0, 5).map((j) => {
        const done = j.ordered_qty ? Math.min(100, Math.round(((j.produced_qty ?? 0) / j.ordered_qty) * 100)) : 0;
        return (
          <Row key={j.id} to={`/jobs/edit/${j.id}`} lead={`${done}%`} title={j.job_number || `Job ${j.id}`} sub={j.status || "No status"}
            end={j.due_date ? <span className={late(j.due_date) ? "font-semibold text-red-700" : ""}>{late(j.due_date) ? "Late " : "Due "}{shortDate(j.due_date)}</span> : "No due date"} />
        );
      })}
    </Shell>
  );
}

export function EmployeesCard() {
  const state = useLoad(loadTeam);
  const online = (at?: string | null) => Boolean(at && Date.now() - new Date(at).getTime() < ONLINE_MS);
  const sorted = [...(state.rows ?? [])].sort((a, b) => (b.lastActivityAt || "").localeCompare(a.lastActivityAt || ""));
  return (
    <Shell title="Employees" to="/employees" state={state} empty="No employees yet."
      note={`${sorted.length} people, ${sorted.filter((e) => online(e.lastActivityAt)).length} active now`}>
      {sorted.slice(0, 5).map((e) => (
        <Row key={e.id} to="/employees" lead={initials(e.fullName)} title={e.fullName} sub={e.designation || String(e.role).replace(/_/g, " ")}
          end={online(e.lastActivityAt) ? <span className="font-semibold text-emerald-700">Active now</span> : e.lastActivityAt ? shortDate(e.lastActivityAt) : ""} />
      ))}
    </Shell>
  );
}

export function MessagesCard() {
  const state = useLoad(loadRooms);
  const rooms = (state.rows ?? []).filter((r) => r.lastMessage);
  const sorted = [...rooms].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <Shell title="Latest messages" to="/chat" state={{ ...state, rows: state.rows && rooms }} empty="No messages yet."
      note={`${rooms.reduce((s, r) => s + r.unreadCount, 0)} unread`}>
      {sorted.slice(0, 5).map((r) => (
        <Row key={r.id} to={`/chat?roomId=${r.id}`} lead={initials(r.displayName)} title={r.displayName}
          sub={`${r.lastMessage!.senderName}: ${r.lastMessage!.body || "Attachment"}`}
          end={<>{shortDate(r.updatedAt)}{r.unreadCount > 0 && <span className="ml-2 rounded-full bg-[#A00000] px-2 py-0.5 font-bold text-white">{r.unreadCount}</span>}</>} />
      ))}
    </Shell>
  );
}

export function ClockCard() {
  const state = useLoad(loadClock);
  const sorted = [...(state.rows ?? [])].sort((a, b) => (b.clockInAt || "").localeCompare(a.clockInAt || ""));
  return (
    <Shell title="Clock-ins today" to="/employees/attendance" state={state} empty="Nobody has clocked in today."
      note={`${sorted.filter((r) => !r.clockOutAt).length} still clocked in`}>
      {sorted.slice(0, 5).map((r) => (
        <Row key={r.id} to="/employees/attendance" lead={initials(r.fullName)} title={r.fullName || "Unknown"}
          sub={r.clockInAt ? `In at ${time(r.clockInAt)}` : "No time recorded"}
          end={r.clockOutAt ? `Out ${time(r.clockOutAt)}` : <span className="font-semibold text-emerald-700">On site</span>} />
      ))}
    </Shell>
  );
}