import type { Dispatch, SetStateAction } from "react";
import type { NavigateFunction } from "react-router-dom";
import { api } from "./api";
import type { NotificationItemLike } from "./notificationPresentation";
import { resolveNotificationHref } from "./notificationHref";

type ChatContext = {
  selectConversation: (roomId: string) => void;
} | null | undefined;

type Args = {
  notif: NotificationItemLike;
  userRole?: string | null;
  navigate?: NavigateFunction;
  chat?: ChatContext;
  onClose?: () => void;
  setNotifications?: Dispatch<SetStateAction<NotificationItemLike[]>>;
  setUnreadCount?: Dispatch<SetStateAction<number>>;
};

/** Shared bell / dropdown click handler: mark read, chat shortcut, then navigate. */
export function openNotificationFromBell({
  notif,
  userRole,
  navigate,
  chat,
  onClose,
  setNotifications,
  setUnreadCount,
}: Args) {
  if (!notif.isRead) {
    api.post("/api/notifications/mark-read", { ids: [notif.id] }).catch(() => undefined);
    setNotifications?.((prev) =>
      prev.map((item) => (item.id === notif.id ? { ...item, isRead: true } : item))
    );
    setUnreadCount?.((prev) => Math.max(0, prev - 1));
  }

  const roomId = notif.meta?.roomId;
  if (notif.type === "machine_chat" && roomId) {
    onClose?.();
    chat?.selectConversation(String(roomId));
    window.dispatchEvent(new Event("mrp:open-chat"));
    return;
  }

  onClose?.();
  const url = resolveNotificationHref(notif, userRole ?? undefined);
  if (!url) return;

  if (navigate && url.startsWith("/app")) {
    navigate(url.substring(4) || "/dashboard");
    return;
  }

  window.location.href = url;
}

export function viewAllNotificationsHref(userRole?: string | null): string {
  if (userRole === "machinist") return "/app/notifications?jobOnly=true";
  return "/app/notifications";
}
