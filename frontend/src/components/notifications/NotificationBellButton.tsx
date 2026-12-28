import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { api } from "../../lib/api";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useChatOptional } from "../../contexts/ChatContext";
import { NotificationDropdownPanel } from "./NotificationDropdownPanel";
import {
  openNotificationFromBell,
  viewAllNotificationsHref,
} from "../../lib/openNotificationFromBell";

export const NotificationBellButton: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const chat = useChatOptional();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await api.get("/api/notifications");
      if (res.data?.notifications) {
        setNotifications(res.data.notifications);
        setUnreadCount(res.data.unreadCount ?? 0);
      }
    } catch {
      /* ignore silent polling error */
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const interval = window.setInterval(async () => {
      try {
        const res = await api.get("/api/notifications/unread");
        if (Array.isArray(res.data?.notifications)) {
          setUnreadCount(res.data.unreadCount ?? res.data.notifications.length);
        }
      } catch {
        /* ignore */
      }
    }, 25000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (target instanceof Element && target.closest('[data-notif-panel="true"]')) {
        return;
      }
      if (containerRef.current && !containerRef.current.contains(target)) {
        setIsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  const handleMarkAllRead = async () => {
    try {
      await api.post("/api/notifications/mark-all-read", {});
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      /* ignore */
    }
  };

  const viewAllHref = viewAllNotificationsHref(user?.role);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next) void loadNotifications();
        }}
        aria-label="Notifications"
        title="Notifications"
        className="relative inline-flex items-center justify-center h-9 w-9 rounded-lg bg-white border border-gray-200 text-[#9E0000] hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)] cursor-pointer"
      >
        <Bell className="w-4 h-4" strokeWidth={2.2} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center h-[16px] min-w-[16px] px-1 rounded-full bg-[#9E0000] text-[10px] font-bold text-white ring-2 ring-white tabular-nums">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <NotificationDropdownPanel
          anchorRef={containerRef}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkAllRead={() => void handleMarkAllRead()}
          onSelect={(notif) =>
            openNotificationFromBell({
              notif,
              userRole: user?.role,
              navigate,
              chat,
              onClose: () => setIsOpen(false),
              setNotifications,
              setUnreadCount,
            })
          }
          onViewAll={() => {
            setIsOpen(false);
            window.location.href = viewAllHref;
          }}
        />
      )}
    </div>
  );
};
