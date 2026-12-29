import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { NotificationRow } from "../../components/notifications/NotificationRow";
import { NotificationBrandIcon } from "../../components/notifications/NotificationBrandIcon";
import { api } from "../../lib/api";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { resolveNotificationHref } from "../../lib/notificationHref";
import {
  detectNotificationCategory,
  type NotificationItemLike,
} from "../../lib/notificationPresentation";

export type { NotificationItemLike, CategoryInfo } from "../../lib/notificationPresentation";
export { detectNotificationCategory } from "../../lib/notificationPresentation";

const STANDARD_TAB_ORDER = [
  "all",
  "quotations",
  "sales_orders",
  "dispatch_notes",
  "purchase_orders",
  "jobs",
  "contracts",
  "quality_control",
  "customers",
  "vendors",
  "invoices",
  "rfqs",
  "goods_received",
  "items",
  "scheduling",
  "employees",
  "chat",
];

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const jobOnly = searchParams.get("jobOnly") === "true";
  const { user } = useCurrentUser();
  const [notifications, setNotifications] = useState<NotificationItemLike[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeCategory, setActiveCategory] = useState<string>("all");

  useEffect(() => {
    setLoading(true);
    api
      .get(`/api/notifications?limit=1000${jobOnly ? "&jobOnly=true" : ""}`)
      .then((res) => {
        const list = Array.isArray(res.data?.notifications) ? res.data.notifications : [];
        setNotifications(list);
        setUnreadCount(
          res.data?.unreadCount ??
            (Array.isArray(list) ? (list as NotificationItemLike[]).filter((item) => !item.isRead).length : 0)
        );
      })
      .catch((err) => {
        console.error(err);
        setError("Unable to load notifications");
      })
      .finally(() => setLoading(false));
  }, [jobOnly]);

  const dynamicTabs = useMemo(() => {
    const countsMap = new Map<string, { id: string; label: string; count: number }>();
    const unreadTotal = notifications.filter((n) => !n.isRead).length;
    countsMap.set("all", { id: "all", label: "All", count: unreadTotal });

    notifications.forEach((n) => {
      const cat = detectNotificationCategory(n);
      if (!countsMap.has(cat.id)) {
        countsMap.set(cat.id, { id: cat.id, label: cat.label, count: 0 });
      }
      if (!n.isRead) {
        const current = countsMap.get(cat.id)!;
        current.count += 1;
      }
    });

    const tabs = Array.from(countsMap.values());
    tabs.sort((a, b) => {
      const idxA = STANDARD_TAB_ORDER.indexOf(a.id);
      const idxB = STANDARD_TAB_ORDER.indexOf(b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.label.localeCompare(b.label);
    });

    const handoffUnread = notifications.filter(
      (n) => !n.isRead && ["handoff", "your_turn", "workflow_task", "section_ready"].includes(String(n.type || ""))
    ).length;
    const overrideUnread = notifications.filter(
      (n) => !n.isRead && String(n.type || "") === "tag_violation"
    ).length;

    tabs.splice(
      1,
      0,
      { id: "workflow_handoffs", label: "Handoffs", count: handoffUnread },
      { id: "workflow_overrides", label: "Tag Overrides", count: overrideUnread }
    );

    return tabs;
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    if (activeCategory === "all") return notifications;
    if (activeCategory === "workflow_handoffs") {
      return notifications.filter((n) =>
        ["handoff", "your_turn", "workflow_task", "section_ready"].includes(String(n.type || ""))
      );
    }
    if (activeCategory === "workflow_overrides") {
      return notifications.filter((n) => String(n.type || "") === "tag_violation");
    }
    return notifications.filter((n) => detectNotificationCategory(n).id === activeCategory);
  }, [notifications, activeCategory]);

  const handleMarkAllRead = async () => {
    try {
      await api.post("/api/notifications/mark-all-read", {});
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error(err);
      setError("Unable to mark all notifications as read");
    }
  };

  const handleNotificationClick = (notif: NotificationItemLike) => {
    if (!notif.isRead) {
      api.post("/api/notifications/mark-read", { ids: [notif.id] }).catch((err) => {
        console.error("Error marking notification as read:", err);
      });
      setNotifications((prev) =>
        prev.map((item) => (item.id === notif.id ? { ...item, isRead: true } : item))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }

    const url = resolveNotificationHref(notif, user?.role);
    if (url) {
      if (url.startsWith("/app")) {
        const routePath = url.substring(4) || "/dashboard";
        navigate(routePath);
      } else {
        window.location.href = url;
      }
    }
  };

  return (
    <DashboardLayout hideHeader>
      <div className="min-h-[calc(100vh-96px)] p-6 lg:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#A00000]">Notifications</p>
            <div className="flex items-center gap-3 mt-1">
              <h1 className="text-3xl font-bold text-[#0F172A] tracking-[-0.4px]">All notifications</h1>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[52px] px-2 py-0.5 rounded-full bg-[#A00000] text-[10px] font-semibold text-white">
                  {unreadCount} new
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-[#64748b] max-w-2xl">
              Review your recent notifications and open the related item or activity where available.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#f1f5f9] px-4 py-2 text-sm font-semibold text-[#475569]">
              <NotificationBrandIcon size="sm" />
              {unreadCount} unread
            </div>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="rounded-lg px-4 py-2 text-sm font-medium text-[#64748b] hover:text-[#475569] hover:bg-[#f1f5f9] transition-colors"
            >
              Mark all as read
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6 border-b border-[#f1f5f9] no-scrollbar">
          {dynamicTabs.map((tab) => {
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-colors shrink-0 whitespace-nowrap ${
                  isActive
                    ? "bg-[#0F172A] text-white shadow-sm"
                    : "bg-[#f1f5f9] text-[#64748b] hover:bg-[#e2e8f0]"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      isActive ? "bg-white/20 text-white" : "bg-white text-[#475569]"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-[rgba(226,232,240,0.8)] bg-white shadow-sm overflow-hidden">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="animate-pulse border-b border-[#f1f5f9] px-5 py-8 h-24" />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-700">{error}</div>
        ) : filteredNotifications.length === 0 ? (
          <div className="rounded-2xl border border-[rgba(226,232,240,0.8)] bg-white p-10 text-center text-sm text-[#64748b] shadow-sm">
            No notifications found{" "}
            {activeCategory !== "all"
              ? `in ${dynamicTabs.find((t) => t.id === activeCategory)?.label || activeCategory}`
              : ""}
            .
          </div>
        ) : (
          <div className="rounded-2xl border border-[rgba(226,232,240,0.8)] bg-white shadow-[0px_20px_40px_-15px_rgba(0,0,0,0.08),0px_0px_0px_1px_rgba(0,0,0,0.04)] overflow-hidden">
            {filteredNotifications.map((notif) => (
              <NotificationRow key={notif.id} notif={notif} onClick={() => handleNotificationClick(notif)} />
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};
