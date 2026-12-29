import { useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { NotificationItemLike } from "../../lib/notificationPresentation";
import { NotificationRow } from "./NotificationRow";

type WorkflowFilter = "all" | "handoffs" | "overrides";

const HANDOFF_TYPES = new Set(["handoff", "your_turn", "workflow_task", "section_ready"]);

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

/** Notification dropdown panel — header, workflow filter pills, scroll list, footer link. */
export function NotificationDropdownPanel({
  notifications,
  unreadCount,
  onMarkAllRead,
  onSelect,
  onViewAll,
  className = "",
  anchorRef,
}: Props) {
  const [filter, setFilter] = useState<WorkflowFilter>("all");

  const handoffCount = useMemo(
    () => notifications.filter((n) => HANDOFF_TYPES.has(String(n.type || ""))).length,
    [notifications]
  );
  const overrideCount = useMemo(
    () => notifications.filter((n) => String(n.type || "") === "tag_violation").length,
    [notifications]
  );

  const visible = useMemo(() => {
    if (filter === "handoffs") {
      return notifications.filter((n) => HANDOFF_TYPES.has(String(n.type || "")));
    }
    if (filter === "overrides") {
      return notifications.filter((n) => String(n.type || "") === "tag_violation");
    }
    return notifications;
  }, [notifications, filter]);


  const [coords, setCoords] = useState<{ top: number; right: number } | null>(null);

  useLayoutEffect(() => {
    if (!anchorRef) {
      setCoords(null);
      return;
    }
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
      style={
        anchorRef && coords
          ? { position: "fixed", top: coords.top, right: coords.right, zIndex: 9999 }
          : undefined
      }
      className={`${anchorRef ? "" : "absolute right-0 mt-2 z-50 "}w-[min(100vw-24px,380px)] bg-white rounded-2xl border border-[rgba(226,232,240,0.8)] shadow-[0px_20px_40px_-15px_rgba(0,0,0,0.08),0px_0px_0px_1px_rgba(0,0,0,0.04)] overflow-hidden origin-top-right animate-in fade-in zoom-in-95 duration-200 ${className}`}
    >
      <div className="border-b border-[#f1f5f9] px-5 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h3 className="font-semibold text-[#0f172a] text-base tracking-[-0.4px]">
              Notifications
            </h3>
            {unreadCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[52px] px-1.5 py-0.5 rounded-full bg-[#A00000] text-[9px] font-semibold text-white tracking-wide">
                {unreadCount} new
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onMarkAllRead}
            className="text-xs font-medium text-[#64748b] hover:text-[#475569] px-1.5 py-1 rounded"
          >
            Mark all as read
          </button>
        </div>

        {/* Workflow Filter Pills */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
              filter === "all"
                ? "bg-[#0B0B0B] text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("handoffs")}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
              filter === "handoffs"
                ? "bg-[#A00000] text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            Handoffs ({handoffCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("overrides")}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
              filter === "overrides"
                ? "bg-amber-600 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            Overrides ({overrideCount})
          </button>
        </div>
      </div>

      <div className="max-h-[min(420px,60vh)] overflow-y-auto custom-scrollbar">
        {visible.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-[#94a3b8]">
            No notifications
          </div>
        ) : (
          visible.map((notif) => (
            <NotificationRow
              key={notif.id}
              notif={notif}
              compact
              onClick={() => onSelect(notif)}
            />
          ))
        )}
      </div>

      <div className="border-t border-[#f1f5f9] bg-[rgba(248,250,252,0.6)] px-3 py-3">
        <button
          type="button"
          onClick={onViewAll}
          className="w-full py-2 text-center text-xs font-medium text-[#475569] hover:text-[#0f172a] rounded-lg hover:bg-white/80 transition-colors"
        >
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
