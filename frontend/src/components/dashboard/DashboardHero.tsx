// Top nav bar ki cheezein ab Top dashboard ke andar (desktop). Mobile par purana header rehta hai.
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bell, Download, RefreshCw, Search } from "lucide-react";
import { api } from "../../lib/api";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useChatOptional } from "../../contexts/ChatContext";
import { openNotificationFromBell, viewAllNotificationsHref } from "../../lib/openNotificationFromBell";
import { NotificationDropdownPanel } from "../notifications/NotificationDropdownPanel";
import { ProfileDropdown } from "../layout/ProfileDropdown";
import { DashboardReportDownloadButton } from "../reports/DashboardReportDownloadButton";
import { CutReveal, ProximityText } from "./GreetingText";
import { DashboardCommand } from "./DashboardCommand";
import { ProgressAction, type ProgressActionState } from "./ProgressAction";
import { PebblesTop, type PebblesData } from "./PebblesTop";
import { DriftTop } from "./DriftTop";
import { BalancedTop } from "./BalancedTop";
import { FreeLayout } from "./freeLayout";

type Props = {
  name: string;
  today: string;
  updatedAt: Date;
  refreshState: ProgressActionState;
  onRefresh: () => void;
  onRefreshReset: () => void;
  /** diya ho to "Pebbles" free layout banta hai */
  pebbles?: PebblesData;
};

const HINTS = ["Search anything...", "Find a sales order", "Look up a customer", "Check stock for an item", "Open a job"];

function SearchHint() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => setI((n) => (n + 1) % HINTS.length), 3000);
    return () => window.clearInterval(id);
  }, [reduce]);
  return (
    <span className="dx-hint">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={i} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.25 }}>
          {HINTS[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Bellbox() {
  const navigate = useNavigate();
  const chat = useChatOptional();
  const { user } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const anchor = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api.get("/api/notifications")
      .then((res) => {
        if (res.data?.notifications) {
          setList(res.data.notifications);
          setUnread(res.data.unreadCount || 0);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 30000);
    return () => window.clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    load();
    const outside = (e: MouseEvent) => {
      const target = e.target as Element;
      if (!anchor.current?.contains(target) && !target.closest?.("[data-notif-panel]")) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open, load]);

  return (
    <div ref={anchor}>
      <button type="button" className="dx-icon" aria-label="Notifications" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bell className="h-5 w-5" />
        {unread > 0 && <em>{unread > 9 ? "9+" : unread}</em>}
      </button>
      {open && (
        <NotificationDropdownPanel
          anchorRef={anchor}
          notifications={list}
          unreadCount={unread}
          onMarkAllRead={() => {
            api.post("/api/notifications/mark-all-read", {})
              .then(() => { setList((l) => l.map((n) => ({ ...n, isRead: true }))); setUnread(0); })
              .catch(() => undefined);
          }}
          onSelect={(notif) =>
            openNotificationFromBell({
              notif, userRole: user?.role, navigate, chat,
              onClose: () => setOpen(false), setNotifications: setList, setUnreadCount: setUnread,
            })
          }
          onViewAll={() => { setOpen(false); window.location.href = viewAllNotificationsHref(user?.role); }}
        />
      )}
    </div>
  );
}

export function DashboardHero({ name, today, updatedAt, refreshState, onRefresh, onRefreshReset, pebbles }: Props) {
  const [searching, setSearching] = useState(false);
  const layout = useContext(FreeLayout);
  const Free = layout === "balanced" ? BalancedTop : layout === "drift" ? DriftTop : PebblesTop;
  const time = updatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const greeting = <h1><CutReveal text={`Hello ${name || "there"}`} /></h1>;
  const search = (
        <button type="button" className="dx-search" onClick={() => setSearching(true)}>
          <Search className="h-4 w-4" /> <SearchHint />
        </button>
  );
  const tools = (
    <>
        <ProgressAction
          state={refreshState}
          onClick={onRefresh}
          onReset={onRefreshReset}
          icon={RefreshCw}
          title={`Updated ${time}`}
          labels={{ idle: "Refresh", working: "Refreshing", done: "Updated", error: "Failed, retry" }}
        />
        <div className="dx-desktop">
          <DashboardReportDownloadButton
            renderTrigger={({ onClick, busy }) => (
              <ProgressAction
                state={busy ? "working" : "idle"}
                onClick={onClick}
                icon={Download}
                labels={{ idle: "Export", working: "Exporting", done: "Exported", error: "Failed" }}
              />
            )}
          />
        </div>
        <div className="dx-desktop"><Bellbox /></div>
        <div className="dx-desktop dx-profile"><ProfileDropdown /></div>
    </>
  );
  const command = <DashboardCommand open={searching} onOpenChange={setSearching} />;

  if (pebbles) {
    return (
      <>
        <Free {...pebbles} greeting={greeting} today={today} search={search} tools={tools} />
        {command}
      </>
    );
  }

  return (
    <header className="dx-hero">
      <div className="dx-hero-text">
        <p className="dx-crumb">System / Dashboard</p>
        {greeting}
        <p><ProximityText text="Here's what's happening across your portfolio today." /></p>
        <p className="dx-date">{today}</p>
      </div>

      <div className="dx-hero-actions">
        {search}
        {tools}
      </div>

      {command}
    </header>
  );
}
