import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  FileText,
  Hourglass,
  Inbox,
  Layers,
  LayoutGrid,
  Loader2,
  Mail,
  Package,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Tag as TagIcon,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { workflowService, type QueueTask, type WorkflowTag } from "../../api/workflowService";
import { useCurrentUser } from "../../hooks/useCurrentUser";

type Scope = "mine" | "team" | "all" | "done";

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export type TaskGroup = { key: string; title: string; entityTypeLabel: string; tagName: string; tasks: QueueTask[] };

export function groupTasks(tasks: QueueTask[]): TaskGroup[] {
  const map = new Map<string, TaskGroup>();
  for (const t of tasks) {
    const key = `${t.entityType}|${t.sectionKey}|${t.fieldKey}`;
    const g = map.get(key) || {
      key,
      title: t.targetLabel,
      entityTypeLabel: t.entityTypeLabel,
      tagName: t.tagName,
      tasks: [],
    };
    g.tasks.push(t);
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => b.tasks.length - a.tasks.length);
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const DAY = 86_400_000;
const ageDays = (iso: string | null | undefined) => (iso ? (Date.now() - new Date(iso).getTime()) / DAY : 0);

/** How long a task has waited, as a colour: fresh, getting old, overdue. */
export function ageTone(iso: string | null | undefined) {
  const d = ageDays(iso);
  if (d < 1) return { bar: "bg-emerald-400", pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", label: "New" };
  if (d < 3) return { bar: "bg-amber-400", pill: "bg-amber-50 text-amber-700 ring-amber-200", label: "Waiting" };
  return { bar: "bg-rose-500", pill: "bg-rose-50 text-rose-700 ring-rose-200", label: "Overdue" };
}

/** One colour and icon per kind of work, so groups are easy to tell apart. */
const GROUP_STYLES = [
  { ring: "ring-sky-200", bg: "bg-sky-50", text: "text-sky-700", solid: "bg-sky-500" },
  { ring: "ring-violet-200", bg: "bg-violet-50", text: "text-violet-700", solid: "bg-violet-500" },
  { ring: "ring-amber-200", bg: "bg-amber-50", text: "text-amber-700", solid: "bg-amber-500" },
  { ring: "ring-emerald-200", bg: "bg-emerald-50", text: "text-emerald-700", solid: "bg-emerald-500" },
  { ring: "ring-rose-200", bg: "bg-rose-50", text: "text-rose-700", solid: "bg-rose-500" },
];
export const groupStyle = (i: number) => GROUP_STYLES[i % GROUP_STYLES.length];

export function groupIcon(key: string): LucideIcon {
  if (/item|summary/.test(key)) return Package;
  if (/billing|payment|account/.test(key)) return CreditCard;
  if (/bom|routing/.test(key)) return Layers;
  if (/email|mail/.test(key)) return Mail;
  if (/_full_page/.test(key)) return LayoutGrid;
  return FileText;
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const pct = total ? done / total : 0;
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative w-[76px] h-[76px] shrink-0">
      <svg viewBox="0 0 76 76" className="w-full h-full -rotate-90">
        <circle cx="38" cy="38" r={r} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="7" />
        <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke="white"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-lg font-bold">{Math.round(pct * 100)}%</span>
        <span className="text-[9px] text-white/70 mt-0.5">today</span>
      </div>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  hint?: string;
  tone: string;
}) {
  return (
    <div className="rounded-xl bg-white border border-gray-200 p-3.5 flex items-center gap-3">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${tone}`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <p className="text-lg font-bold text-gray-900 leading-none">{value}</p>
        <p className="mt-1 text-[11px] text-gray-500 truncate" title={hint}>
          {label}
        </p>
      </div>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function MyWorkPage() {
  const { user } = useCurrentUser();
  const isManager = user?.role === "admin" || user?.role === "director";
  const [params, setParams] = useSearchParams();
  const scope = (params.get("view") as Scope) || "mine";
  const setScope = (s: Scope) => setParams(s === "mine" ? {} : { view: s }, { replace: true });

  const [tasks, setTasks] = useState<QueueTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [passing, setPassing] = useState(false);
  const [counts, setCounts] = useState<{ mine: number; team: number }>({ mine: 0, team: 0 });
  const [doneToday, setDoneToday] = useState(0);
  const lastClicked = useRef<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list =
        scope === "done" ? await workflowService.queue("mine", "completed") : await workflowService.queue(scope);
      setTasks(list);
      setSelected(new Set());
      if (scope === "mine") setCounts((c) => ({ ...c, mine: list.length }));
      if (scope === "team") setCounts((c) => ({ ...c, team: list.length }));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not load your work");
      setTasks([]);
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    // Tab badges for the views not on screen.
    void workflowService.queue("mine").then((l) => setCounts((c) => ({ ...c, mine: l.length }))).catch(() => undefined);
    void workflowService.queue("team").then((l) => setCounts((c) => ({ ...c, team: l.length }))).catch(() => undefined);
  }, []);

  // Finished since midnight, for the progress ring. Refreshed whenever the list reloads.
  useEffect(() => {
    if (loading) return;
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    void workflowService
      .queue("mine", "completed")
      .then((l) => setDoneToday(l.filter((t) => t.completedAt && new Date(t.completedAt) >= midnight).length))
      .catch(() => undefined);
  }, [loading]);

  // Links from the dashboard card: /my-work#grp-quotation|quotation_items|
  useEffect(() => {
    if (loading || !window.location.hash.startsWith("#grp-")) return;
    const el = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loading]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) =>
      [t.entityLabel, t.entitySubtitle, t.targetLabel, t.tagName, t.assignee?.name].some((v) => v?.toLowerCase().includes(q))
    );
  }, [tasks, query]);
  const groups = useMemo(() => groupTasks(filtered), [filtered]);
  const flat = useMemo(() => groups.flatMap((g) => (collapsed.has(g.key) ? [] : g.tasks)), [groups, collapsed]);

  const selectedTasks = tasks.filter((t) => selected.has(t.id));

  const toggle = (t: QueueTask, shift: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (shift && lastClicked.current != null) {
        const a = flat.findIndex((x) => x.id === lastClicked.current);
        const b = flat.findIndex((x) => x.id === t.id);
        if (a >= 0 && b >= 0) {
          const on = !prev.has(t.id);
          for (const x of flat.slice(Math.min(a, b), Math.max(a, b) + 1)) {
            if (!x.canPass) continue;
            if (on) next.add(x.id);
            else next.delete(x.id);
          }
          return next;
        }
      }
      if (next.has(t.id)) next.delete(t.id);
      else next.add(t.id);
      return next;
    });
    lastClicked.current = t.id;
  };

  const selectFirst = (g: TaskGroup, n: number) => {
    const ids = g.tasks.filter((t) => t.canPass).slice(0, n).map((t) => t.id);
    setSelected((prev) => {
      const next = new Set([...prev].filter((id) => !g.tasks.some((t) => t.id === id)));
      ids.forEach((id) => next.add(id));
      return next;
    });
  };

  const setStatus = async (t: QueueTask, status: "processing" | "completed" | "pending") => {
    try {
      await workflowService.setQueueTaskStatus(t.id, status);
      if (status === "completed")
        toast.success(`${t.entityLabel}: ${t.targetLabel} ${t.toCheck?.length ? "confirmed" : "done"}`);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not update");
    }
  };

  const total = tasks.length;
  const stats = useMemo(() => {
    const oldestIso = tasks.reduce<string | null>((o, t) => (!o || t.assignedAt < o ? t.assignedAt : o), null);
    return {
      processing: tasks.filter((t) => t.status === "processing").length,
      passed: tasks.filter((t) => t.passedByName).length,
      toCheck: tasks.filter((t) => t.toCheck?.length).length,
      overdue: tasks.filter((t) => ageDays(t.assignedAt) >= 3).length,
      oldest: oldestIso ? timeAgo(oldestIso) : "–",
    };
  }, [tasks]);
  const title =
    scope === "mine" ? "Waiting for you" : scope === "team" ? "Your team’s queue" : scope === "all" ? "Everyone’s work" : "Done recently";

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 md:p-6 max-w-[1200px] mx-auto space-y-5 pb-28">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#A00000] via-[#8a0000] to-[#4d0000] text-white p-5 md:p-6 shadow-sm">
          <div className="absolute -right-10 -top-16 w-56 h-56 rounded-full bg-white/5" aria-hidden />
          <div className="absolute right-24 -bottom-20 w-40 h-40 rounded-full bg-white/5" aria-hidden />
          <div className="relative flex flex-wrap items-center gap-5">
            <ProgressRing done={doneToday} total={doneToday + counts.mine} />
            <div className="flex-1 min-w-[220px]">
              <p className="text-[11px] uppercase tracking-wider text-white/70 font-semibold">
                {greeting()}
                {user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}
              </p>
              <h1 className="mt-1 text-2xl font-bold leading-tight">
                {counts.mine === 0 ? "You’re all caught up" : `${plural(counts.mine, "task")} waiting for you`}
              </h1>
              <p className="mt-1 text-xs text-white/75">
                {doneToday > 0 ? `${plural(doneToday, "task")} finished today. ` : ""}
                Work comes from your tags, highest priority person first. Pass some on when you have too much.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="relative">
                <Search className="w-3.5 h-3.5 text-white/60 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search record, customer…"
                  className="h-9 pl-8 pr-3 w-56 rounded-lg bg-white/15 placeholder:text-white/60 text-white text-xs border border-white/20 focus:outline-none focus:bg-white/25"
                />
              </label>
              <button
                type="button"
                onClick={() => void load()}
                className="h-9 w-9 flex items-center justify-center rounded-lg bg-white/15 border border-white/20 hover:bg-white/25"
                title="Refresh"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
        </div>

        {/* At a glance */}
        {scope !== "done" && !loading && total > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatTile icon={PlayCircle} label="In progress" value={stats.processing} tone="bg-sky-50 text-sky-600" />
            <StatTile icon={Send} label="Passed to you" value={stats.passed} tone="bg-violet-50 text-violet-600" />
            <StatTile
              icon={AlertCircle}
              label="To confirm (from customer)"
              value={stats.toCheck}
              tone="bg-amber-50 text-amber-600"
            />
            <StatTile
              icon={Hourglass}
              label={stats.overdue ? `Oldest · ${plural(stats.overdue, "overdue task")}` : "Oldest waiting"}
              hint="Tasks waiting more than 3 days count as overdue"
              value={stats.oldest}
              tone={stats.overdue ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"}
            />
          </div>
        )}

        {/* Views */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-gray-100 w-fit">
            {(
              [
                { k: "mine", label: "Mine", n: counts.mine },
                { k: "team", label: "My team", n: counts.team },
                ...(isManager ? [{ k: "all", label: "Everyone" }] : []),
                { k: "done", label: "Done" },
              ] as { k: Scope; label: string; n?: number }[]
            ).map((v) => (
              <button
                key={v.k}
                type="button"
                onClick={() => setScope(v.k)}
                className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  scope === v.k ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"
                }`}
              >
                {v.label}
                {v.n ? (
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] flex items-center justify-center ${
                      scope === v.k ? "bg-[#A00000] text-white" : "bg-gray-200 text-gray-600"
                    }`}
                  >
                    {v.n}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          {scope !== "done" && !loading && groups.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {groups.map((g, i) => {
                const st = groupStyle(i);
                const Icon = groupIcon(g.key);
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() =>
                      document.getElementById(`grp-${g.key}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                    className={`inline-flex items-center gap-1.5 h-7 pl-2 pr-2.5 rounded-full text-[11px] font-semibold ring-1 ${st.ring} ${st.bg} ${st.text} hover:brightness-95`}
                  >
                    <Icon className="w-3 h-3" />
                    {new Set(groups.map((x) => x.entityTypeLabel)).size > 1 ? `${g.entityTypeLabel}: ${g.title}` : g.title}
                    <span className="opacity-70">{g.tasks.length}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <h2 className="text-sm font-bold text-gray-900">{title}</h2>

        {loading ? (
          <div className="bg-white rounded-xl border border-gray-200 p-12 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#A00000]" />
          </div>
        ) : groups.length === 0 ? (
          <EmptyState scope={scope} searching={Boolean(query.trim())} />
        ) : (
          <div className="space-y-4">
            {groups.map((g, gi) => {
              const st = groupStyle(gi);
              const GroupIcon = groupIcon(g.key);
              const isCollapsed = collapsed.has(g.key);
              const passable = g.tasks.filter((t) => t.canPass);
              const selInGroup = g.tasks.filter((t) => selected.has(t.id)).length;
              return (
                <section
                  key={g.key}
                  id={`grp-${g.key}`}
                  className="bg-white rounded-2xl border border-gray-200 overflow-hidden scroll-mt-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                >
                  <header className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-gray-100">
                    {scope !== "done" && passable.length > 0 && (
                      <input
                        type="checkbox"
                        className="w-4 h-4 accent-[#A00000]"
                        checked={selInGroup > 0 && selInGroup === passable.length}
                        ref={(el) => {
                          if (el) el.indeterminate = selInGroup > 0 && selInGroup < passable.length;
                        }}
                        onChange={() => selectFirst(g, selInGroup === passable.length ? 0 : passable.length)}
                        aria-label={`Select all ${g.title}`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsed((p) => {
                          const n = new Set(p);
                          if (n.has(g.key)) n.delete(g.key);
                          else n.add(g.key);
                          return n;
                        })
                      }
                      className="flex-1 min-w-0 flex items-center gap-2 text-left"
                    >
                      <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${st.bg} ${st.text}`}>
                        <GroupIcon className="w-4 h-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-bold text-gray-900 truncate">{g.title}</span>
                        <span className="block text-[11px] text-gray-500">
                          {plural(g.tasks.length, g.entityTypeLabel.toLowerCase())}
                          {scope === "done" ? " finished" : " waiting"}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 h-5 px-2 rounded-full bg-red-50 text-[#A00000] text-[10px] font-semibold ring-1 ring-red-100">
                        <TagIcon className="w-2.5 h-2.5" /> {g.tagName}
                      </span>
                      <ChevronDown
                        className={`ml-auto w-4 h-4 text-gray-400 transition-transform ${isCollapsed ? "-rotate-90" : ""}`}
                      />
                    </button>
                    {scope !== "done" && passable.length > 1 && (
                      <QuickPick max={passable.length} onPick={(n) => selectFirst(g, n)} />
                    )}
                  </header>
                  {!isCollapsed && (
                    <ul className="divide-y divide-gray-100">
                      {g.tasks.map((t) => (
                        <TaskRow
                          key={t.id}
                          task={t}
                          scope={scope}
                          selected={selected.has(t.id)}
                          onToggle={(shift) => toggle(t, shift)}
                          onStatus={(s) => void setStatus(t, s)}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Bulk bar */}
      {selectedTasks.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-2xl bg-[#111] text-white pl-4 pr-2 py-2 shadow-2xl animate-in slide-in-from-bottom-4 duration-200">
          <span className="text-xs font-semibold">{plural(selectedTasks.length, "task")} selected</span>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="text-[11px] text-gray-400 hover:text-white"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => setPassing(true)}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-[#A00000] hover:bg-[#8B0000] text-xs font-semibold"
          >
            <Send className="w-3.5 h-3.5" /> Pass to…
          </button>
        </div>
      )}

      {passing && (
        <PassModal
          tasks={selectedTasks}
          currentUserId={user?.id ?? null}
          onClose={() => setPassing(false)}
          onDone={async () => {
            setPassing(false);
            await load();
          }}
        />
      )}
    </DashboardLayout>
  );
}

/* ------------------------------------------------------------------ */

function QuickPick({ max, onPick }: { max: number; onPick: (n: number) => void }) {
  const [n, setN] = useState(Math.ceil(max / 2));
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
      Select first
      <input
        type="number"
        min={1}
        max={max}
        value={n}
        onChange={(e) => setN(Math.max(1, Math.min(max, Number(e.target.value) || 1)))}
        className="w-12 h-6 px-1.5 rounded-md border border-gray-200 text-[11px] text-gray-800 text-center"
      />
      <button
        type="button"
        onClick={() => onPick(n)}
        className="h-6 px-2 rounded-md bg-white border border-gray-200 font-semibold text-gray-700 hover:border-[#A00000]/40"
      >
        Select
      </button>
    </span>
  );
}

function TaskRow({
  task: t,
  scope,
  selected,
  onToggle,
  onStatus,
}: {
  task: QueueTask;
  scope: Scope;
  selected: boolean;
  onToggle: (shift: boolean) => void;
  onStatus: (s: "processing" | "completed" | "pending") => void;
}) {
  const open = t.actionUrl;
  const tone = ageTone(t.assignedAt);
  const isDone = scope === "done";
  return (
    <li
      className={`group relative flex items-center gap-3 pl-5 pr-4 py-3 transition-colors ${
        selected ? "bg-red-50/50" : "hover:bg-gray-50/60"
      }`}
    >
      <span
        className={`absolute left-0 top-2 bottom-2 w-1 rounded-r-full ${isDone ? "bg-emerald-400" : tone.bar}`}
        title={isDone ? "Done" : `${tone.label}: assigned ${timeAgo(t.assignedAt)} ago`}
        aria-hidden
      />
      {scope !== "done" && (
        <input
          type="checkbox"
          className="w-4 h-4 accent-[#A00000] disabled:opacity-30"
          checked={selected}
          disabled={!t.canPass}
          title={t.canPass ? "Select" : "Only the holder, someone above them in the tag, or the Director can pass this"}
          onChange={() => undefined}
          onClick={(e) => onToggle(e.shiftKey)}
        />
      )}
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <Link to={open} className="text-[13px] font-semibold text-gray-900 hover:text-[#A00000] truncate">
            {t.entityLabel}
          </Link>
          {t.entitySubtitle && <span className="text-xs text-gray-500 truncate">{t.entitySubtitle}</span>}
          {t.status === "processing" && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700 bg-sky-50 ring-1 ring-sky-200 px-1.5 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" /> In progress
            </span>
          )}
          {!isDone && tone.label !== "New" && (
            <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ring-1 px-1.5 py-0.5 rounded-full ${tone.pill}`}>
              <Clock className="w-2.5 h-2.5" /> {tone.label} {timeAgo(t.assignedAt)}
            </span>
          )}
          {!isDone && tone.label === "New" && (
            <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ring-1 px-1.5 py-0.5 rounded-full ${tone.pill}`}>
              <Sparkles className="w-2.5 h-2.5" /> New
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {scope !== "done" && t.toCheck?.length ? (
            <span
              className="text-[10px] font-semibold text-amber-800 bg-amber-50 ring-1 ring-amber-200 px-1.5 py-0.5 rounded"
              title="Filled from the customer by someone outside your tag. Check it and confirm."
            >
              Check from customer: {t.toCheck.join(", ")}
            </span>
          ) : null}
          {scope !== "done" &&
            t.missing.slice(0, 4).map((m) => (
              <span key={m} className="text-[10px] text-gray-600 bg-gray-50 ring-1 ring-gray-200 px-1.5 py-0.5 rounded-full">
                {m}
              </span>
            ))}
          {t.missing.length > 4 && <span className="text-[10px] text-gray-400">+{t.missing.length - 4} more</span>}
          {t.passedByName && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-violet-700 bg-violet-50 ring-1 ring-violet-200 px-1.5 py-0.5 rounded-full">
              <Send className="w-2.5 h-2.5" /> Passed by {t.passedByName}
              {t.passNote ? `: “${t.passNote}”` : ""}
            </span>
          )}
        </div>
      </div>
      {scope !== "mine" && t.assignee && (
        <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-gray-600 max-w-[160px]">
          <EmployeeAvatar name={t.assignee.name} avatarUrl={t.assignee.avatarUrl} avatarPresetId={t.assignee.avatarPresetId} size="xs" />
          <span className="truncate">{t.assignee.name}</span>
        </span>
      )}
      <span className="w-10 text-right text-[11px] text-gray-400" title={new Date(scope === "done" ? t.completedAt || t.assignedAt : t.assignedAt).toLocaleString()}>
        {timeAgo(scope === "done" ? t.completedAt : t.assignedAt)}
      </span>
      <div className="flex items-center gap-1">
        {scope === "mine" && t.status === "pending" && (
          <button
            type="button"
            onClick={() => onStatus("processing")}
            title="Start"
            className="p-1.5 rounded-md text-gray-400 hover:text-sky-700 hover:bg-sky-50"
          >
            <PlayCircle className="w-4 h-4" />
          </button>
        )}
        {scope === "mine" && (
          <button
            type="button"
            onClick={() => onStatus("completed")}
            title={t.toCheck?.length ? "Confirm details" : "Mark done"}
            className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-gray-200 text-[11px] font-semibold text-gray-600 hover:text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50"
          >
            <Check className="w-3.5 h-3.5" />
            {t.toCheck?.length ? "Confirm" : "Done"}
          </button>
        )}
        {scope === "done" && (
          <button
            type="button"
            onClick={() => onStatus("pending")}
            className="px-2 py-1 rounded-md text-[11px] font-semibold text-gray-500 hover:bg-gray-100"
          >
            Reopen
          </button>
        )}
        <Link
          to={open}
          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#A00000] text-white text-[11px] font-semibold opacity-90 group-hover:opacity-100"
        >
          Open <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
    </li>
  );
}

function EmptyState({ scope, searching }: { scope: Scope; searching: boolean }) {
  const text = searching
    ? "Nothing matches your search."
    : scope === "mine"
      ? "Nothing is waiting for you. New work from your tags will show up here."
      : scope === "team"
        ? "No one else in your tags has work waiting."
        : scope === "all"
          ? "No open tagged work. Tag screens in Workflow Tags to start the queue."
          : "Nothing finished yet.";
  return (
    <div className="bg-white rounded-xl border border-dashed border-gray-300 py-14 flex flex-col items-center text-center">
      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-50 to-emerald-100 flex items-center justify-center mb-3 ring-1 ring-emerald-200">
        {searching ? <Inbox className="w-6 h-6 text-emerald-500" /> : <Check className="w-7 h-7 text-emerald-600" />}
      </div>
      <p className="text-sm font-semibold text-gray-800">All clear</p>
      <p className="text-xs text-gray-500 mt-1 max-w-xs">{text}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function PassModal({
  tasks,
  currentUserId,
  onClose,
  onDone,
}: {
  tasks: QueueTask[];
  currentUserId: number | null;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [tags, setTags] = useState<WorkflowTag[] | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    workflowService.listTags().then(setTags).catch(() => setTags([]));
  }, []);

  const tagIds = [...new Set(tasks.map((t) => t.tagId))];
  const people = useMemo(() => {
    if (!tags) return [];
    const map = new Map<number, { id: number; name: string; avatarUrl?: string | null; avatarPresetId?: string | null; rank: number; covers: number; tagNames: string[] }>();
    for (const tag of tags.filter((x) => tagIds.includes(x.id))) {
      const members = [...tag.members].sort((a, b) => a.priorityOrder - b.priorityOrder);
      members.forEach((m, i) => {
        const id = m.employeeId;
        const p = map.get(id) || {
          id,
          name: m.employee?.name || `User #${id}`,
          avatarUrl: m.employee?.avatarUrl,
          avatarPresetId: m.employee?.avatarPresetId,
          rank: i + 1,
          covers: 0,
          tagNames: [],
        };
        p.rank = Math.min(p.rank, i + 1);
        p.covers += tasks.filter((t) => t.tagId === tag.id).length;
        p.tagNames.push(tag.name);
        map.set(id, p);
      });
    }
    // Passing work you already hold to yourself does nothing, so leave yourself out then.
    const allMine = tasks.every((t) => t.assignee?.id === currentUserId);
    return [...map.values()]
      .filter((p) => !(allMine && p.id === currentUserId))
      .sort((a, b) => b.covers - a.covers || a.rank - b.rank);
  }, [tags, tasks, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!to) return;
    setBusy(true);
    try {
      const res = await workflowService.passQueueTasks(
        tasks.map((t) => t.id),
        to,
        note.trim() || undefined
      );
      if (res.passed) toast.success(`Passed ${plural(res.passed, "task")} to ${res.toName}`);
      if (res.skipped.length) {
        const reasons = [...new Set(res.skipped.map((s) => s.reason))].join(", ");
        toast(`${plural(res.skipped.length, "task")} not passed: ${reasons}`, { icon: "⚠️", duration: 6000 });
      }
      await onDone();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not pass the tasks");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4" onMouseDown={onClose}>
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden" onMouseDown={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center">
            <Users className="w-4 h-4 text-[#A00000]" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-gray-900">Pass {plural(tasks.length, "task")}</h3>
            <p className="text-[11px] text-gray-500">Choose who takes them. They are told straight away.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-md text-gray-400 hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4 max-h-[50vh] overflow-y-auto space-y-1.5">
          {!tags ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[#A00000]" />
            </div>
          ) : people.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">No one else is in these tags.</p>
          ) : (
            people.map((p) => {
              const partial = p.covers < tasks.length;
              const on = to === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setTo(p.id)}
                  className={`w-full flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    on ? "border-[#A00000] bg-red-50/50" : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <EmployeeAvatar name={p.name} avatarUrl={p.avatarUrl} avatarPresetId={p.avatarPresetId} size="sm" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-semibold text-gray-900 truncate">
                      {p.name}
                      {p.id === currentUserId ? " (you)" : ""}
                    </span>
                    <span className="block text-[10px] text-gray-500 truncate">
                      #{p.rank} in {p.tagNames.join(", ")}
                      {partial ? ` · can take ${p.covers} of ${tasks.length}` : ""}
                    </span>
                  </span>
                  {on && <Check className="w-4 h-4 text-[#A00000]" />}
                </button>
              );
            })
          )}
        </div>
        <div className="px-5 pb-4">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="Add a note (optional)"
            className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
          />
        </div>
        <div className="px-5 py-3 border-t border-gray-100 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!to || busy}
            onClick={() => void submit()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A00000] text-white text-xs font-semibold hover:bg-[#800000] disabled:opacity-50"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Pass {plural(tasks.length, "task")}
          </button>
        </div>
      </div>
    </div>
  );
}
