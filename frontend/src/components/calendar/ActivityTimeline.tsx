import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "motion/react";
import { Activity, Bell, Check, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { Shimmer } from "./InsightsSkeletons";

export interface ActivityItem {
  id: string | number;
  userName: string;
  action: string;
  timeAgo: string;
  profileImage?: string;
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
  rawNotif?: any;
  href?: string | null;
}

type Kind = "updated" | "created" | "done" | "removed" | "other";

const KINDS: Record<Kind, { label: string; icon: typeof Bell; tone: string }> = {
  updated: { label: "Updated", icon: Pencil, tone: "bg-blue-50 text-blue-600" },
  created: { label: "Created", icon: Plus, tone: "bg-violet-50 text-violet-600" },
  done: { label: "Approved / Done", icon: Check, tone: "bg-emerald-50 text-emerald-600" },
  removed: { label: "Cancelled / Removed", icon: Trash2, tone: "bg-red-50 text-red-600" },
  other: { label: "Other", icon: Bell, tone: "bg-amber-50 text-amber-600" },
};

/** Shuru ke emoji hata do: action ka icon alag dikhaya jata hai. */
const clean = (text: string) => text.replace(/^[^\p{L}\p{N}"'(]+/u, "").trim();

const kindOf = (text: string): Kind => {
  if (/\b(cancel|cancell?ed|reject|rejected|declined|deleted|removed)\b/i.test(text)) return "removed";
  if (/\b(approved|completed|resolved|passed)\b/i.test(text)) return "done";
  if (/\b(created|added|scheduled|new)\b/i.test(text)) return "created";
  if (/\b(updated|edited|changed)\b/i.test(text)) return "updated";
  return "other";
};

/** "Sales order updated by Admin: SO-1" ko Admin ke naam ke saath "updated sales order SO-1" banata hai. */
const sentence = (item: ActivityItem) => {
  const text = clean(item.action);
  const m = text.match(/^(.+?) (updated|created|deleted|approved|completed|cancelled|rejected) by (.+?): (.+)$/i);
  if (!m || m[3].trim().toLowerCase() !== item.userName.trim().toLowerCase()) return text;
  return `${m[2].toLowerCase()} ${m[1].toLowerCase()} ${m[4]}`;
};

/** SO-11113, PO-204 jaise codes aur dates ko bold karta hai. */
const highlight = (text: string) =>
  text.split(/(\b[A-Z]{1,5}-\d+\b|\b\d{4}-\d{2}-\d{2}\b)/g).map((part, i) =>
    i % 2 ? <span key={i} className="whitespace-nowrap font-semibold text-gray-900">{part}</span> : part
  );

const createdAt = (item: ActivityItem) => (item.rawNotif?.createdAt ? new Date(item.rawNotif.createdAt) : null);

const dayLabel = (date: Date | null) => {
  if (!date || Number.isNaN(date.getTime())) return "Recent";
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "Today";
  today.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export interface ActivityRow {
  item: ActivityItem;
  text: string;
  kind: Kind;
  day: string;
  count: number;
}

/** Ek hi din ke lagataar bilkul same updates ek row (x3) ban jate hain. */
export function toRows(items: ActivityItem[]): ActivityRow[] {
  const rows: ActivityRow[] = [];
  items.forEach((item) => {
    const text = sentence(item);
    const day = dayLabel(createdAt(item));
    const last = rows[rows.length - 1];
    if (last && last.day === day && last.text === text && last.item.userName === item.userName) {
      last.count += 1;
      return;
    }
    rows.push({ item, text, day, kind: kindOf(clean(item.action)), count: 1 });
  });
  return rows;
}

export function ActivityTimeline({ rows, onSelect, sticky = false }: { rows: ActivityRow[]; onSelect: (item: ActivityItem) => void; sticky?: boolean }) {
  const reduced = useReducedMotion();
  const groups: { day: string; rows: ActivityRow[] }[] = [];
  rows.forEach((row) => {
    const last = groups[groups.length - 1];
    if (last?.day === row.day) last.rows.push(row);
    else groups.push({ day: row.day, rows: [row] });
  });

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.day}>
          <div className={`flex items-center gap-3 py-1.5 ${sticky ? "sticky top-0 z-10 bg-white" : ""}`}>
            <span className="h-px flex-1 bg-gray-200" />
            <span className="text-xs font-semibold text-gray-500">{group.day}</span>
            <span className="h-px flex-1 bg-gray-200" />
          </div>
          <ol className="relative mt-1">
            <span aria-hidden className="absolute bottom-6 left-[26px] top-6 w-px bg-gray-200" />
            {group.rows.map(({ item, text, kind, count }, i) => {
              const { icon: Icon, tone } = KINDS[kind];
              const date = createdAt(item);
              return (
                <motion.li key={item.id} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: Math.min(i, 8) * 0.03 }}>
                  <button type="button" onClick={() => onSelect(item)} className="group relative flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left outline-none transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-[#A00000]">
                    <span className="relative shrink-0">
                      <EmployeeAvatar
                        name={item.userName || "User"}
                        avatarUrl={item.profileImage || item.avatarUrl || undefined}
                        avatarPresetId={item.avatarPresetId != null ? String(item.avatarPresetId) : null}
                        size="sm"
                        className="!h-9 !w-9 overflow-hidden rounded-full border border-gray-200"
                      />
                      <span aria-hidden className={`absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full ring-2 ring-white ${tone}`}>
                        <Icon className="h-2.5 w-2.5" />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 break-words text-sm leading-relaxed text-gray-600">
                      <span className="font-semibold text-gray-900">{item.userName}</span> {highlight(text)}
                      {count > 1 && <span className="ml-2 inline-block rounded-full bg-gray-100 px-2 text-[11px] font-semibold text-gray-600">{count} times</span>}
                    </span>
                    <span className="shrink-0 text-right text-xs tabular-nums text-gray-500" title={date?.toLocaleString("en-GB")}>
                      <span className="block">{item.timeAgo}</span>
                      {date && <span className="block text-[11px] text-gray-400">{date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>}
                    </span>
                  </button>
                </motion.li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

export function ActivitySkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" role="status" aria-label="Loading team activity">
      <Shimmer className="mx-auto h-3 w-16" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-2.5">
          <Shimmer className="h-9 w-9 shrink-0 !rounded-full" />
          <Shimmer className="h-3.5" style={{ width: `${[52, 44, 61, 38, 49][i % 5]}%` }} />
          <Shimmer className="ml-auto h-3 w-12 shrink-0" />
        </div>
      ))}
    </div>
  );
}

const PAGE = 40;

export function ActivityModal({ items, onClose, onSelect }: { items: ActivityItem[]; onClose: () => void; onSelect: (item: ActivityItem) => void }) {
  const reduced = useReducedMotion();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Kind | "all">("all");
  const [limit, setLimit] = useState(PAGE);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    input.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  const counts = useMemo(() => {
    const c: Partial<Record<Kind, number>> = {};
    items.forEach((a) => {
      const k = kindOf(clean(a.action));
      c[k] = (c[k] ?? 0) + 1;
    });
    return c;
  }, [items]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return toRows(
      items.filter(
        (a) =>
          (filter === "all" || kindOf(clean(a.action)) === filter) &&
          (!q || `${a.userName} ${a.action} ${sentence(a)}`.toLowerCase().includes(q))
      )
    );
  }, [items, search, filter]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    // Calendar ke global shortcuts popup ke peeche na chalein
    e.stopPropagation();
    if (e.key === "Escape") return onClose();
    if (e.key !== "Tab" || !panel.current) return;
    const list = panel.current.querySelectorAll<HTMLElement>("button, input");
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const chips: (Kind | "all")[] = ["all", ...(Object.keys(KINDS) as Kind[]).filter((k) => counts[k])];

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[400] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={onKeyDown}
    >
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Team Activity Feed"
        tabIndex={-1}
        className="flex h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        initial={reduced ? false : { scale: 0.96, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#A00000]"><Activity className="h-5 w-5" /></span>
            <div>
              <h3 className="text-base font-bold text-gray-900">Team Activity Feed</h3>
              <p className="text-xs text-gray-500">{items.length} total activities</p>
            </div>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-3 border-b border-gray-100 px-5 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              ref={input}
              type="text"
              aria-label="Search team activities"
              placeholder="Search by name, order number or action..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }}
              className="h-10 w-full rounded-xl border border-gray-200 bg-gray-50 pl-9 pr-4 text-sm outline-none focus:border-[#A00000] focus:bg-white"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {chips.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => { setFilter(k); setLimit(PAGE); }}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${filter === k ? "border-[#A00000] bg-[#A00000] text-white" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
              >
                {k === "all" ? "All" : KINDS[k].label} <span className="opacity-70">{k === "all" ? items.length : counts[k]}</span>
              </button>
            ))}
          </div>
        </div>

        <div key={filter} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
          {rows.length === 0 ? (
            <p className="py-12 text-center text-sm text-gray-500">No activities found</p>
          ) : (
            <>
              <ActivityTimeline rows={rows.slice(0, limit)} onSelect={onSelect} sticky />
              {rows.length > limit && (
                <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="mt-3 w-full rounded-xl border border-gray-200 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                  Load more ({rows.length - limit} left)
                </button>
              )}
            </>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}
