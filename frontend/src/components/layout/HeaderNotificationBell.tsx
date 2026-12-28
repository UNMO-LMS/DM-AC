import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useChatOptional } from "../../contexts/ChatContext";
import { openNotificationFromBell, viewAllNotificationsHref } from "../../lib/openNotificationFromBell";
import { NotificationDropdownPanel } from "../notifications/NotificationDropdownPanel";
import type { NotificationItemLike } from "../../lib/notificationPresentation";

export function HeaderNotificationBell() {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const chat = useChatOptional();
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItemLike[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchNotifs = async () => {
      try {
        const res = await api.get("/api/notifications").catch(() => ({ data: {} }));
        if (cancelled) return;
        if (res.data?.notifications) {
          setNotifications(res.data.notifications);
          setUnreadCount(res.data.unreadCount || 0);
        }
      } catch (err) {
        console.error("Failed to fetch notifications", err);
      }
    };

    fetchNotifs();
    const interval = window.setInterval(() => {
      api
        .get("/api/notifications/unread")
        .then((res) => {
          if (cancelled) return;
          if (Array.isArray(res.data?.notifications)) {
            setUnreadCount(res.data.unreadCount ?? res.data.notifications.length);
          }
        })
        .catch(() => undefined);
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!isNotifOpen) return;
    api
      .get("/api/notifications")
      .then((res) => {
        if (res.data?.notifications) {
          setNotifications(res.data.notifications);
          setUnreadCount(res.data.unreadCount || 0);
        }
      })
      .catch(() => {});
  }, [isNotifOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target instanceof Element && target.closest('[data-notif-panel="true"]')) {
        return;
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await api.post("/api/notifications/mark-all-read");
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      console.error("Failed to mark notifications as read", err);
    }
  };

  const viewAllHref = viewAllNotificationsHref(user?.role);

  return (
    <div className="relative z-50" ref={notifRef}>
      <button
        type="button"
        onClick={() => setIsNotifOpen(!isNotifOpen)}
        className="relative p-2 text-white/90 hover:text-white bg-black/40 hover:bg-black/60 border border-gray-700 backdrop-blur-md rounded-full transition-colors flex items-center justify-center cursor-pointer shadow-lg"
        aria-label="Open notifications"
      >
        <span className="sr-only">Notifications</span>
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          aria-hidden
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-[#A00000] text-[10px] font-bold text-white ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isNotifOpen && (
        <NotificationDropdownPanel
          anchorRef={notifRef}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkAllRead={() => void handleMarkAllRead()}
          onSelect={(notif) =>
            openNotificationFromBell({
              notif,
              userRole: user?.role,
              navigate,
              chat,
              onClose: () => setIsNotifOpen(false),
              setNotifications,
              setUnreadCount,
            })
          }
          onViewAll={() => {
            setIsNotifOpen(false);
            if (viewAllHref.startsWith("/app")) {
              navigate(viewAllHref.substring(4) || "/notifications");
            } else {
              window.location.href = viewAllHref;
            }
          }}
        />
      )}
    </div>
  );
}
