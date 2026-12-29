import { useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AtSign, Bell, CalendarDays, CheckCheck, FileText, MessageSquare, Package, ShoppingCart, TriangleAlert, Wrench } from "lucide-react";
import {
  formatNotificationTimeAgo,
  getNotificationMessageParts,
  getNotificationPill,
  type NotificationItemLike,
  type NotificationPillVariant,
} from "../../lib/notificationPresentation";
import { NotificationBrandIcon } from "./NotificationBrandIcon";

type Tab = "all" | "unread" | "handoffs" | "overrides";
const TABS: [Tab, string][] = [["all", "All"], ["unread", "Unread"], ["handoffs", "Handoffs"], ["overrides", "Overrides"]];
const HANDOFF_TYPES = new Set(["handoff", "your_turn", "workflow_task", "section_ready"]);
const MATCH: Record<Tab, (n: NotificationItemLike) => boolean> = {
  all: () => true,
  unread: (n) => !n.isRead,
  handoffs: (n) => HANDOFF_TYPES.has(String(n.type || "")),
  overrides: (n) => String(n.type || "") === "tag_violation",
};

/** small badge on the avatar: icon + colour per kind */
function kind(variant: NotificationPillVariant, type: string): [typeof Bell, string] {
  if (type === "mention") return [AtSign, "bg-violet-500"];
  if (type === "comment" || variant === "chat") return [MessageSquare, "bg-blue-500"];
  if (variant === "sales_order" || variant === "purchase_order") return [ShoppingCart, "bg-emerald-500"];
  if (variant === "scheduling" || variant === "employee") return [CalendarDays, "bg-sky-500"];
  if (variant === "urgency" || variant === "quality") return [TriangleAlert, "bg-rose-500"];
  if (variant === "job") return [Wrench, "bg-amber-500"];
  if (variant === "item" || variant === "goods" || variant === "dispatch") return [Package, "bg-teal-500"];
  return [FileText, "bg-neutral-700"];
}

type Props = {
  notifications: NotificationItemLike[];
  unreadCount: number;
  onMarkAllRead: () => void;
  onSelect: (notif: NotificationItemLike) => void;
  onViewAll: () => void;
  className?: string;
  /** When provided, portals the panel to document.body so ancestor CSS zoom does not shrink fonts. */
  anchorRef?: React.RefObject<HTMLElement | null>;
};

export function NotificationDropdownPanel({
  notifications,
  unreadCount,
  onMarkAllRead,
  onSelect,
  onViewAll,
  className = "",
  anchorRef,
}: Props) {
  const [tab, setTab] = useState<Tab>("all");
  const [coords, setCoords] = useState<{ top: number; right: number } | null>(null);

  // identical repeats become one row with a count
  const groups = useMemo(() => {
    const map = new Map<string, NotificationItemLike[]>();
    for (const n of notifications.filter(MATCH[tab])) {
      const key = `${n.type || ""}|${n.actionUrl || ""}|${n.message}`;
      const list = map.get(key);
      if (list) list.push(n);
      else map.set(key, [n]);
    }
    return [...map.entries()];
  }, [notifications, tab]);

  useLayoutEffect(() => {
    if (!anchorRef) return;
    const update = () => {
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setCoords({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [anchorRef]);

  const panel = (
    <div
      data-notif-panel="true"
      style={anchorRef && coords ? { position: "fixed", top: coords.top, right: coords.right, zIndex: 9999 } : undefined}
      className={`${anchorRef ? "" : "absolute right-0 mt-2 z-50 "}w-[min(100vw-24px,440px)] overflow-hidden rounded-[18px] border border-black/[0.07] bg-white text-left shadow-[0_24px_60px_-18px_rgb(0_0_0/0.18)] origin-top-right animate-in fade-in zoom-in-95 duration-200 ${className}`}
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-0.5">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-neutral-900">Notifications</h3>
        <button
          type="button"
          onClick={onMarkAllRead}
          disabled={unreadCount === 0}
          className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[12.5px] font-medium text-neutral-600 hover:text-neutral-900 disabled:opacity-40"
        >
          <CheckCheck className="h-3.5 w-3.5" />
          Mark all as read
        </button>
      </div>

      <div className="flex items-center gap-0.5 overflow-x-auto border-b border-black/[0.06] px-3">
        {TABS.map(([id, label]) => {
          const count = id === "all" ? 0 : id === "unread" ? unreadCount : notifications.filter(MATCH[id]).length;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={`relative flex shrink-0 items-center gap-1.5 px-2 py-2.5 text-[13px] font-medium ${tab === id ? "text-neutral-900" : "text-neutral-500 hover:text-neutral-800"}`}
            >
              {label}
              {count > 0 && <span className="rounded-full bg-[#A00000] px-1.5 text-[10.5px] font-semibold text-white">{count}</span>}
              {tab === id && <span className="absolute inset-x-1.5 bottom-0 h-[3px] rounded-full bg-neutral-900" />}
            </button>
          );
        })}
      </div>

      <div className="max-h-[min(420px,60vh)] divide-y divide-black/[0.05] overflow-y-auto custom-scrollbar">
        {groups.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-100 text-neutral-400">
              <Bell className="h-[18px] w-[18px]" />
            </span>
            <p className="text-[13px] font-medium text-neutral-700">You are all caught up</p>
            <p className="text-[12.5px] text-neutral-500">New activity will show up here.</p>
          </div>
        ) : (
          groups.map(([key, list]) => {
            const notif = list.find((n) => !n.isRead) ?? list[0];
            const unread = !notif.isRead;
            const pill = getNotificationPill(notif);
            const { primaryHtml, secondary } = getNotificationMessageParts(notif);
            const [Icon, tint] = kind(pill.variant, String(notif.type || ""));
            const time = formatNotificationTimeAgo(list[0].createdAt);
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelect(notif)}
                className={`flex w-full gap-3 px-4 py-3 text-left transition-colors ${unread ? "bg-neutral-50 hover:bg-neutral-100/70" : "hover:bg-black/[0.02]"}`}
              >
                <span className="relative h-8 w-8 shrink-0">
                  <NotificationBrandIcon size="md" className="!size-8" />
                  <span className={`absolute -bottom-0.5 -right-0.5 grid h-[15px] w-[15px] place-items-center rounded-full text-white ring-2 ring-white ${tint}`}>
                    <Icon className="h-[9px] w-[9px]" />
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-[13px] leading-[1.45] [&_b]:font-semibold [&_strong]:font-semibold ${unread ? "text-neutral-900" : "text-neutral-600"}`}
                    dangerouslySetInnerHTML={{ __html: primaryHtml }}
                  />
                  <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px] text-neutral-500">
                    {time && <span>{time}</span>}
                    {time && <span aria-hidden className="text-neutral-300">&middot;</span>}
                    <span>{pill.label}</span>
                    {list.length > 1 && (
                      <span className="rounded-full bg-black/[0.06] px-1.5 py-px text-[10.5px] font-medium text-neutral-600">{list.length} updates</span>
                    )}
                  </span>
                  {secondary && secondary !== "Tap to open the related record." && (
                    <span className="mt-2 block rounded-[10px] bg-black/[0.03] px-2.5 py-1.5 text-[12.5px] text-neutral-600">{secondary}</span>
                  )}
                </span>
                <span aria-label={unread ? "Unread" : undefined} className={`mt-2 h-[7px] w-[7px] shrink-0 rounded-full ${unread ? "bg-blue-500" : ""}`} />
              </button>
            );
          })
        )}
      </div>

      <div className="border-t border-black/[0.06] px-3 py-2">
        <button type="button" onClick={onViewAll} className="w-full rounded-lg py-2 text-center text-xs font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900">
          View all notifications
        </button>
      </div>
    </div>
  );

  if (anchorRef && typeof document !== "undefined") {
    return coords ? createPortal(panel, document.body) : null;
  }
  return panel;
}